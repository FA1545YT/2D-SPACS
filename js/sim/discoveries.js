// =============================================================================
// RARE PARTICLE & ELEMENT DISCOVERIES (data/discoveries.json)
// =============================================================================
// Found in either mode (gold made by spallation in Acceleration mode counts too) and kept for the whole
// visit, across the pages; the Colliding page shows them in its discovery tracker.
const DISCOVERIES_KEY = "spacs.discoveries"; // sessionStorage

function restoreDiscoveries() {
  const known = new Set(DISCOVERIES.map(d => d.key));
  for (const key of sessionGetJSON(DISCOVERIES_KEY) || []) {
    if (known.has(key)) state.discoveredSet.add(key);
  }
}

function saveDiscoveries() {
  sessionSetJSON(DISCOVERIES_KEY, Array.from(state.discoveredSet));
}

// The tracker's badges and counter (only the Colliding page has them)
function showDiscoveries() {
  for (const item of DISCOVERIES) {
    if (state.discoveredSet.has(item.key)) document.getElementById(`disc_${item.key}`)?.classList.add("unlocked");
  }
  const cntEl = document.getElementById("lblDiscoveryCount");
  if (cntEl) cntEl.textContent = `${state.discoveredSet.size} / ${DISCOVERIES.length} Unlocked`;
}

function updateDiscoveryTracker(producedIds) {
  let newDiscovery = false;
  for (const item of DISCOVERIES) {
    if (item.matches.some(m => producedIds.has(m))) {
      if (!state.discoveredSet.has(item.key)) newDiscovery = true;
      state.discoveredSet.add(item.key);
    }
  }
  if (newDiscovery) saveDiscoveries();
  showDiscoveries();
  // A buzz and a chime, after the collision's (or the break-up's) own
  if (newDiscovery) {
    setTimeout(() => {
      haptic("notification", "success");
      eventSound("discovery");
    }, 350);
  }
}

