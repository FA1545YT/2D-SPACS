// =============================================================================
// RARE PARTICLE & ELEMENT DISCOVERIES (data/discoveries.json)
// =============================================================================
// Found in either mode (gold made by spallation in Acceleration mode counts too). They are kept on the device
// (localStorage), so they are still there after the app is closed, and inside Telegram also in the bot's cloud
// storage, so they follow the player to their other phones. The Colliding page shows them in its tracker,
// with a hint for each ("?") and a Reset button that asks twice.
//
// What is stored: { "resetAt": time, "found": { key: time found } }, times in ms. Two copies (this device, the
// cloud, another tab) merge: the latest reset wins, then everything found after it counts. So a reset on one
// phone also clears the others, and nothing found after a reset is lost.
//
// The clocks of two phones can differ, so the order counts more than the clock: what is found now gets a time later
// than the last known reset (withFinds), and a reset a time later than every known discovery (newestTime).
const DISCOVERIES_KEY = "spacs.discoveries"; // localStorage (until v0.43beta: sessionStorage, a list of keys)
const DISCOVERIES_CLOUD_KEY = "discoveries"; // Telegram CloudStorage
const RESET_CONFIRM_MS = 4000;               // a second tap within this time resets

let discoveryRecord = { resetAt: 0, found: {} };
const findsToSend = new Set(); // found on this page, not yet merged with the cloud copy (Telegram)
let resetToSend = false;       // the same for a reset

// ---- The stored record ------------------------------------------------------------------------------
function parseDiscoveryJSON(text) {
  try {
    return JSON.parse(text || "null");
  } catch (err) {
    return null;
  }
}

// Only known discoveries with sensible times; anything else (an old format, a damaged value) counts as empty
function cleanDiscoveryRecord(raw) {
  const known = new Set(DISCOVERIES.map(d => d.key));
  const isTime = t => typeof t === "number" && t >= 0 && t < 8.64e15; // the last time a Date can hold
  const rec = { resetAt: 0, found: {} };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return rec;
  if (isTime(raw.resetAt)) rec.resetAt = raw.resetAt;
  if (raw.found && typeof raw.found === "object") {
    for (const [key, at] of Object.entries(raw.found)) {
      if (known.has(key) && isTime(at) && at > rec.resetAt) rec.found[key] = at;
    }
  }
  return rec;
}

function mergeDiscoveryRecords(a, b) {
  const resetAt = Math.max(a.resetAt, b.resetAt);
  const found = {};
  for (const rec of [a, b]) {
    for (const [key, at] of Object.entries(rec.found)) {
      if (at > resetAt && !(found[key] <= at)) found[key] = at; // the first time it was found
    }
  }
  return { resetAt, found };
}

// The record with these discoveries, found just now
function withFinds(rec, keys) {
  const at = Math.max(Date.now(), rec.resetAt + 1);
  const found = { ...rec.found };
  for (const key of keys) if (!hasKey(found, key)) found[key] = at;
  return { resetAt: rec.resetAt, found };
}

function newestTime(rec) {
  return Math.max(rec.resetAt, ...Object.values(rec.found));
}

function sameDiscoveryRecord(a, b) {
  const canonical = rec => JSON.stringify([rec.resetAt, Object.entries(rec.found).sort()]);
  return canonical(a) === canonical(b);
}

// This device's copy, with the discoveries of a visit that began before v0.45beta (kept then for the visit only)
function readStoredDiscoveries() {
  let rec = cleanDiscoveryRecord(parseDiscoveryJSON(storageGet(DISCOVERIES_KEY)));
  const oldList = sessionGetJSON(DISCOVERIES_KEY);
  if (Array.isArray(oldList)) {
    const now = Date.now();
    rec = mergeDiscoveryRecords(rec, cleanDiscoveryRecord({ found: Object.fromEntries(oldList.map(key => [key, now])) }));
    storageSet(DISCOVERIES_KEY, JSON.stringify(rec));
    try {
      sessionStorage.removeItem(DISCOVERIES_KEY);
    } catch (err) {
      // nothing more to do
    }
  }
  return rec;
}

function applyDiscoveryRecord() {
  state.discoveredSet.clear();
  for (const key of Object.keys(discoveryRecord.found)) state.discoveredSet.add(key);
}

function restoreDiscoveries() {
  discoveryRecord = readStoredDiscoveries();
  applyDiscoveryRecord();
}

// Another tab may have found or reset something since this page loaded: merge with the stored copy first
function saveNewDiscoveries(keys) {
  discoveryRecord = withFinds(mergeDiscoveryRecords(readStoredDiscoveries(), discoveryRecord), keys);
  for (const key of keys) findsToSend.add(key);
  storageSet(DISCOVERIES_KEY, JSON.stringify(discoveryRecord));
  applyDiscoveryRecord();
  syncDiscoveriesWithCloud();
}

function resetDiscoveries() {
  const known = Math.max(newestTime(readStoredDiscoveries()), newestTime(discoveryRecord));
  discoveryRecord = { resetAt: Math.max(Date.now(), known + 1), found: {} };
  findsToSend.clear();
  resetToSend = true;
  storageSet(DISCOVERIES_KEY, JSON.stringify(discoveryRecord));
  applyDiscoveryRecord();
  showDiscoveries();
  syncDiscoveriesWithCloud();
}

// ---- Telegram's cloud storage: the same discoveries on every phone of the player -------------------------
function discoveryCloud() {
  const cloud = telegramSupports("6.9") ? telegramWebApp().CloudStorage : null;
  return cloud && typeof cloud.getItem === "function" && typeof cloud.setItem === "function" ? cloud : null;
}

// Fetches the cloud copy, merges it in (showing what other phones found or reset), and sends back the result.
// Runs when Telegram's script is ready (pageHooks.telegramReady) and after every change.
function syncDiscoveriesWithCloud() {
  const cloud = discoveryCloud();
  if (!cloud) return;
  try {
    cloud.getItem(DISCOVERIES_CLOUD_KEY, (err, value) => {
      if (err) return;
      const remote = cleanDiscoveryRecord(parseDiscoveryJSON(value));
      const mine = mergeDiscoveryRecords(readStoredDiscoveries(), discoveryRecord);
      // A reset or a discovery made on this page a moment ago comes after all that the cloud has
      if (resetToSend) mine.resetAt = Math.max(mine.resetAt, newestTime(remote) + 1);
      const merged = withFinds(mergeDiscoveryRecords(mine, remote), findsToSend);
      findsToSend.clear();
      resetToSend = false;
      if (!sameDiscoveryRecord(merged, discoveryRecord)) {
        discoveryRecord = merged;
        storageSet(DISCOVERIES_KEY, JSON.stringify(merged));
        applyDiscoveryRecord();
        showDiscoveries();
      }
      if (!sameDiscoveryRecord(merged, remote)) cloud.setItem(DISCOVERIES_CLOUD_KEY, JSON.stringify(merged), () => {});
    });
  } catch (err) {
    // this Telegram app has no cloud storage: the discoveries stay on this device
  }
}

// ---- The tracker (only the Colliding page has it) -----------------------------------------------------------
function showDiscoveries() {
  for (const item of DISCOVERIES) {
    document.getElementById(`disc_${item.key}`)?.classList.toggle("unlocked", state.discoveredSet.has(item.key));
  }
  const cntEl = document.getElementById("lblDiscoveryCount");
  if (cntEl) cntEl.textContent = `${state.discoveredSet.size} / ${DISCOVERIES.length} Unlocked`;
  document.getElementById("btnResetDiscoveries")?.classList.toggle("hidden", state.discoveredSet.size === 0);
}

function updateDiscoveryTracker(producedIds) {
  const newKeys = DISCOVERIES.filter(item => item.matches.some(m => producedIds.has(m)) && !state.discoveredSet.has(item.key))
    .map(item => item.key);
  const newDiscovery = newKeys.length > 0;
  if (newDiscovery) saveNewDiscoveries(newKeys);
  showDiscoveries();
  // A buzz and a chime, after the collision's (or the break-up's) own
  if (newDiscovery) {
    setTimeout(() => {
      haptic("notification", "success");
      eventSound("discovery");
    }, 350);
  }
}

const escapeDiscoveryText = text => String(text).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Under a badge's help text: found or not, and how to find it (the "hint" of data/discoveries.json)
function discoveryNoteHtml(key) {
  const item = DISCOVERIES.find(d => d.key === key);
  if (!item) return "";
  const found = state.discoveredSet.has(key);
  const status = found
    ? `<div class="disc-note-status found">✓ Found</div>`
    : `<div class="disc-note-status">🔒 Not found yet</div>`;
  return `<div class="disc-note">${status}<div><strong>How to find it:</strong> ${escapeDiscoveryText(item.hint)}</div></div>`;
}

// The Reset button under the badges: the first tap asks, a second tap within 4 s forgets every discovery
function wireDiscoveryReset() {
  const btn = document.getElementById("btnResetDiscoveries");
  if (!btn) return;
  let armedUntil = 0;
  let timer = 0;
  const disarm = () => {
    armedUntil = 0;
    clearTimeout(timer);
    btn.classList.remove("confirm");
    btn.textContent = "Reset discoveries";
  };
  btn.addEventListener("click", () => {
    if (performance.now() < armedUntil) {
      disarm();
      resetDiscoveries();
      haptic("notification", "warning");
      uiSound("reset");
      return;
    }
    const n = state.discoveredSet.size;
    armedUntil = performance.now() + RESET_CONFIRM_MS;
    btn.classList.add("confirm");
    btn.textContent = `Tap again to forget ${n === 1 ? "1 discovery" : `all ${n} discoveries`}`;
    clearTimeout(timer);
    timer = setTimeout(disarm, RESET_CONFIRM_MS);
  });
}
