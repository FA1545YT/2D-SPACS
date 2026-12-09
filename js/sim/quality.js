// =============================================================================
// 13B. GRAPHICS QUALITY ON THE SIMULATOR PAGES: PIXEL RATIO AND THE AUTO GOVERNOR
// =============================================================================
// The choice itself and the settings popup are in js/shared/settings.js (also on the welcome page).
// Canvas pixels per CSS pixel for Viewports A and B
function renderPixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  if (Q.pixelScale === 1.0) return dpr;
  return Math.min(dpr, Math.max(1.0, dpr * Q.pixelScale));
}

// ----- Auto governor -----------------------------------------------------------------------------
const GOVERNOR = Object.freeze({
  windowFrames: 60,       // a measurement ends after this many frames …
  windowMs: 1500,         // … or this much time (very slow devices), with at least minFrames
  minFrames: 8,
  settleMs: 300,          // ignored after a level change, resize, wake-up or popup (and at least 3 frames)
  slowMs: 22.0,           // slower than ~45 fps on average: too slow
  helpedRatio: 0.85,      // a lower level must cut the frame time by at least 15 % to be kept
  fastMs: 18.5,           // ~55 fps or better …
  idleShare: 0.45,        // … with the main thread busy less than 45 % of each frame: room to go up
  fastWindowsToProbe: 4,  // that many fast windows in a row before trying one level up
  probeBackoffMs: 60000,  // after a failed try upward, wait at least this long (doubles each time, max 10 min)
  capBackoffMs: 60000     // after finding a frame-rate cap, look again only after this long (doubles likewise)
});
const governor = {
  samples: [],            // [frame interval ms, busy ms]
  windowMs: 0,
  settleUntil: 0,
  settleFrames: 3,
  trial: null,            // { fromLevel, fromMs, direction } while testing a level
  capMs: 0,               // a frame time no level could improve (a frame-rate cap): ignored unless clearly worse
  capUntil: 0,
  capBackoffMs: GOVERNOR.capBackoffMs,
  fastWindows: 0,
  nextProbeAt: 0,
  probeBackoffMs: GOVERNOR.probeBackoffMs,
  lastFps: 0
};

function restartGovernorWindow() {
  governor.samples.length = 0;
  governor.windowMs = 0;
  governor.settleUntil = performance.now() + GOVERNOR.settleMs;
  governor.settleFrames = 3;
}

function resetGovernor() {
  restartGovernorWindow();
  governor.trial = null;
  governor.capMs = 0;
  governor.capUntil = 0;
  governor.capBackoffMs = GOVERNOR.capBackoffMs;
  governor.fastWindows = 0;
  governor.nextProbeAt = 0;
  governor.probeBackoffMs = GOVERNOR.probeBackoffMs;
}

// Average of the window without its slowest 10 % (garbage collection, one-off spikes)
function trimmedMean(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const keep = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.9)));
  return keep.reduce((sum, x) => sum + x, 0) / keep.length;
}

// Called by the main loop for every frame of a running simulation
function qualityFrameSample(intervalMs, busyMs) {
  if (qualityLocked || qualityMode !== "auto") return;
  // Not representative: hidden, a popup over the viewports, or a stall (not a frame rate)
  if (document.hidden || anyModalOpen() || !(intervalMs > 0) || intervalMs > 250) {
    restartGovernorWindow();
    return;
  }
  if (governor.settleFrames > 0 || performance.now() < governor.settleUntil) {
    governor.settleFrames--;
    return;
  }
  governor.samples.push([intervalMs, busyMs]);
  governor.windowMs += intervalMs;
  const n = governor.samples.length;
  if (n < GOVERNOR.windowFrames && !(governor.windowMs >= GOVERNOR.windowMs && n >= GOVERNOR.minFrames)) return;

  const frameMs = trimmedMean(governor.samples.map(s => s[0]));
  const busyShare = trimmedMean(governor.samples.map(s => s[1])) / frameMs;
  governor.samples.length = 0;
  governor.windowMs = 0;
  governor.lastFps = 1000 / frameMs;
  updateQualityUI();
  const idx = QUALITY_LEVELS.indexOf(qualityLevel);

  // A trial in progress: keep the new level, go one further, or give up and go back
  const trial = governor.trial;
  if (trial) {
    if (trial.direction === "down") {
      if (frameMs <= trial.fromMs * GOVERNOR.helpedRatio) {
        governor.trial = null; // it helped: keep it
        storageSet(QUALITY_STORAGE_AUTO_LEVEL, qualityLevel);
      } else if (idx < QUALITY_LEVELS.length - 1) {
        applyQualityLevel(QUALITY_LEVELS[idx + 1]);
      } else {
        governor.trial = null; // no level helped: the frame rate is capped, not the drawing
        governor.capMs = trial.fromMs;
        governor.capUntil = performance.now() + governor.capBackoffMs;
        governor.capBackoffMs = Math.min(governor.capBackoffMs * 2, 10 * 60000);
        applyQualityLevel(trial.fromLevel);
      }
    } else { // up
      governor.trial = null;
      if (frameMs > GOVERNOR.slowMs) {
        applyQualityLevel(trial.fromLevel);
        governor.nextProbeAt = performance.now() + governor.probeBackoffMs;
        governor.probeBackoffMs = Math.min(governor.probeBackoffMs * 2, 10 * 60000);
      } else {
        storageSet(QUALITY_STORAGE_AUTO_LEVEL, qualityLevel);
      }
    }
    return;
  }

  // Too slow: start trying lower levels (unless this is a known frame-rate cap)
  const capped = governor.capMs > 0 && performance.now() < governor.capUntil && frameMs < governor.capMs * 1.3;
  if (frameMs > GOVERNOR.slowMs && !capped && idx < QUALITY_LEVELS.length - 1) {
    governor.fastWindows = 0;
    governor.trial = { fromLevel: qualityLevel, fromMs: frameMs, direction: "down" };
    applyQualityLevel(QUALITY_LEVELS[idx + 1]);
    return;
  }

  // Comfortably fast below High: now and then try one level up
  if (idx > 0 && frameMs < GOVERNOR.fastMs && busyShare < GOVERNOR.idleShare) {
    governor.fastWindows++;
    if (governor.fastWindows >= GOVERNOR.fastWindowsToProbe && performance.now() >= governor.nextProbeAt) {
      governor.fastWindows = 0;
      governor.trial = { fromLevel: qualityLevel, fromMs: frameMs, direction: "up" };
      applyQualityLevel(QUALITY_LEVELS[idx - 1]);
    }
  } else {
    governor.fastWindows = 0;
  }
}

// What settings.js asks of this page
qualityHooks.levelChanged = () => {
  restartGovernorWindow();
  resizeViewportCanvases(); // new pixel ratio → new canvas size; caches rebuild themselves
  requestRender();
};
qualityHooks.modeChanged = resetGovernor;
qualityHooks.lastFps = () => governor.lastFps;
