// =============================================================================
// 2D SPACS — UPDATE CHECK: OPEN THE NEWEST UPLOAD WITHOUT CHANGING THE LINK (all three pages)
// =============================================================================
// GitHub Pages lets a browser keep the page for 10 minutes, and Telegram keeps a minimized Mini App
// alive, so after an upload a phone could go on showing the old version until the link was changed
// (BotFather URL ...?v=2, ?v=3, ...). Instead, the page checks for a newer copy of itself:
//   - build.js stamps every page with <meta name="spacs-build" content="…">, a fingerprint of all the
//     app's files (pages, styles, scripts and data), so a change to any file is a new build on every page;
//   - on start, and on every return to the app (at most once a minute), the page asks the server whether
//     the page has changed. That is a revalidation request: when nothing changed the server answers
//     "304 Not Modified" with no body, so it costs a few hundred bytes;
//   - if the server's copy has another fingerprint and nothing has been started or touched yet, the page
//     reloads once, straight away; otherwise a small bar offers "Reload", so a run is never thrown away.
// Opened from disk (file://) or before the first build (no fingerprint), it does nothing.
//
// It starts as soon as the page's scripts are loaded, before the simulator starts, so that even a page
// that fails to start (for example a mix of old and new files in a cache) still finds the new version.
const UPDATE_CHECK_INTERVAL_MS = 60 * 1000;
const UPDATE_CHECK_TIMEOUT_MS = 10 * 1000;
const UPDATE_RELOAD_KEY = "spacsUpdateReloadedFor"; // sessionStorage: the build a reload already went for
const BUILD_META_PATTERN = /<meta name="spacs-build" content="([0-9a-f]+)">/;

let updateCheckLastAt = -Infinity;
let updateCheckBusy = false;
let userHasInteracted = false;

function ownBuildId() {
  return document.querySelector('meta[name="spacs-build"]')?.content || "";
}

// True while a reload would lose nothing: no input yet, no popup open, and (simulator pages) no run started
function nothingToLoseByReloading() {
  return !userHasInteracted && !anyModalOpen() && pageHooks.canReloadSafely();
}

function reloadForUpdate(build) {
  try {
    sessionStorage.setItem(UPDATE_RELOAD_KEY, build);
  } catch (err) {
    // private mode: the reload still works, only the once-per-version guard is lost
  }
  location.reload();
}

function showUpdateBar(build) {
  const bar = document.getElementById("updateBar");
  if (!bar || bar.dataset.build === build) return;
  bar.dataset.build = build;
  bar.classList.remove("hidden");
}

function onNewerBuildFound(build) {
  let alreadyReloadedForIt = false;
  try {
    alreadyReloadedForIt = sessionStorage.getItem(UPDATE_RELOAD_KEY) === build;
  } catch (err) {
    alreadyReloadedForIt = false;
  }
  // A reload for this build already happened and still brought the old file (a cache in between):
  // never loop. The next start tries again.
  if (alreadyReloadedForIt) return;
  if (nothingToLoseByReloading()) reloadForUpdate(build);
  else showUpdateBar(build);
}

async function checkForUpdate() {
  const own = ownBuildId();
  if (!own || !/^https?:$/.test(location.protocol) || updateCheckBusy || typeof fetch !== "function") return;
  const now = Date.now();
  if (now - updateCheckLastAt < UPDATE_CHECK_INTERVAL_MS) return;
  updateCheckLastAt = now;
  updateCheckBusy = true;
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), UPDATE_CHECK_TIMEOUT_MS) : 0;
  try {
    // "no-cache" = ask the server before using the stored copy (and store what it sends back)
    const response = await fetch(location.href.split("#")[0], {
      cache: "no-cache",
      credentials: "same-origin",
      signal: controller ? controller.signal : undefined
    });
    if (!response.ok) return;
    const latest = BUILD_META_PATTERN.exec(await response.text())?.[1];
    if (latest && latest !== own) onNewerBuildFound(latest);
  } catch (err) {
    // offline, timed out or blocked: try again next time
  } finally {
    clearTimeout(timer);
    updateCheckBusy = false;
  }
}

function initUpdateCheck() {
  const markInteracted = () => { userHasInteracted = true; };
  window.addEventListener("pointerdown", markInteracted, { capture: true, once: true });
  window.addEventListener("keydown", markInteracted, { capture: true, once: true });
  document.getElementById("btnUpdateReload")?.addEventListener("click", () => {
    reloadForUpdate(document.getElementById("updateBar").dataset.build || "");
  });
  document.getElementById("btnUpdateLater")?.addEventListener("click", () => {
    document.getElementById("updateBar").classList.add("hidden");
  });
  // Back in the app after a while (another tab or app, phone unlocked). Telegram's "activated" is in platform.js.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkForUpdate(); });
  checkForUpdate();
}
initUpdateCheck();
