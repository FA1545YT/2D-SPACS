// =============================================================================
// 14. MAIN 60 FPS ANIMATION LOOP & STARTUP
// =============================================================================
let lastFrameTime = performance.now();
let lastFrameWasRunning = false;
let lastTelemetryUITime = -Infinity;
// While running, the text readouts refresh at ~20 Hz (every 3rd frame at 60 Hz; Q.telemetryMs, settings.js);
// when paused, on every redraw

function mainLoop(now) {
  framePending = false;
  const rawDt = (now - lastFrameTime) / 1000.0;
  lastFrameTime = now;

  // Paused and nothing changed since the last redraw: canvases and readouts are already current,
  // so the loop sleeps until requestRender() wakes it.
  if (!state.running && !lastFrameWasRunning && !needsRender) {
    loopAsleep = true;
    return;
  }
  // The next frame is asked for first, so that an error while this one is drawn does not stop the run. A paused
  // frame is followed by one idle check, after which the loop sleeps.
  scheduleFrame();
  const continuousRun = state.running && lastFrameWasRunning; // frame-rate samples only from an ongoing run
  needsRender = false;
  lastFrameWasRunning = state.running;
  const workStart = performance.now();

  const frameDt = Math.min(Math.max(rawDt, 0.0), 0.05);
  const simDt = state.running ? frameDt : 0.0;

  const tel = stepPhysics(simDt);
  drawViewportA(tel);
  drawViewportB(tel, simDt);
  if (state.chartModalOpen && state.running) {
    // Drawn before this frame's DOM writes, so measuring the chart box needs no forced layout
    renderMetricChartCanvas();
  }
  if (!state.running || now - lastTelemetryUITime >= Q.telemetryMs) {
    lastTelemetryUITime = now;
    updateTelemetryUI(tel);
  }
  if (continuousRun) qualityFrameSample(rawDt * 1000.0, performance.now() - workStart);
}

// Leaving the app (another tab or app, Telegram minimized, phone locked) pauses a running simulation
// and silences the audio. It stays paused on return, with a note in the status line, so nothing runs
// on unseen. (controls.js also suspends the audio whenever the page is hidden.) Called by platform.js.
pageHooks.pauseForBackground = () => {
  if (state.running) pauseSimulation("background");
  silenceBeamHum();
  if (audioCtx && audioCtx.state === "running") audioCtx.suspend().catch(() => {});
};

// The run can be reloaded for a new version only before it has started (update-check.js)
pageHooks.canReloadSafely = () => !state.running && state.simTimeSec === 0;
// The tab of the mode already open starts it from rest, as switching modes always has
pageHooks.restartMode = resetSimulationState;

function startSimulator() {
  appStarted = true;
  document.body.classList.remove("is-loading");
  const restored = restoreSession(); // selections from the other mode or an earlier visit in this tab
  restoreDiscoveries();
  pageHooks.telegramReady = syncDiscoveriesWithCloud; // inside Telegram: the same discoveries on every phone
  populateDropdowns();
  wireControls();
  initHelp();
  if (restored) syncControlsToState();
  pageHooks.saveSession = saveSession; // from now on, leaving the page remembers the selections
  initQuality();
  initSound();
  setupCanvasObservers();
  resetSimulationState();
  updateGoalSpeedReadout();
  showDiscoveries();
  initBackgroundPause();
  watchPopupsForCloseAnimation();
  initPopupFocus();
  initNavigation();
  initTelegram();
  scheduleFrame();
}

// The page's scripts are deferred: the markup is complete here, the data files may still be on their way
loadSimulatorData().then(startSimulator, showLoadError);
