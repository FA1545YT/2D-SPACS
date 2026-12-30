// =============================================================================
// 6. UI INITIALIZATION & EVENT LISTENERS
// =============================================================================
// The controls both modes have; each mode wires its own in MODE.wireControls().

// <option>s by category for the mode's lists (MODE.populateControls): Acceleration mode lists the
// particles and the materials apart, Colliding mode both together for each projectile
function particleOptionsHtml() {
  const pCats = {};
  for (const p of PARTICLE_PRESETS) {
    if (!pCats[p.category]) pCats[p.category] = [];
    pCats[p.category].push(p);
  }
  return Object.entries(pCats).map(([cat, list]) =>
    `<optgroup label="${cat}">${list.map(p => `<option value="${p.id}">${p.symbol} — ${p.name} (${p.mass_MeV.toFixed(2)} MeV)</option>`).join("")}</optgroup>`
  ).join("");
}

function materialOptionsHtml() {
  const mCats = {};
  for (const m of MATERIAL_PRESETS) {
    if (!mCats[m.category]) mCats[m.category] = [];
    mCats[m.category].push(m);
  }
  return Object.entries(mCats).map(([cat, list]) =>
    `<optgroup label="${cat}">${list.map(m => `<option value="${m.id}">${m.symbol} — ${m.name} (${m.mass_u >= 1e5 ? m.mass_u.toExponential(2) : m.mass_u.toFixed(2)} u)</option>`).join("")}</optgroup>`
  ).join("");
}

function populateDropdowns() {
  MODE.populateControls(); // the mode's lists, and controls made from the data (Colliding: experiments, discoveries)
}

function updateSpeciesPropertiesCard() {
  MODE.updatePropertiesCard();
}

function updateGoalSpeedReadout() {
  const etaT = sliderToTargetEta(state.goalSpeedSlider);
  const k = kinematicsFromEta(etaT);
  const pctStr = k.delta < 1e-5
    ? `1 - ${k.delta.toExponential(2)} c`
    : `${(k.beta * 100).toFixed(6)}% c`;
  document.getElementById("lblGoalBeta").textContent = pctStr;
  document.getElementById("sldGoalSpeed").setAttribute("aria-valuetext", pctStr);
  document.getElementById("lblGoalGamma").textContent = `γ = ${k.gamma >= 1e4 ? k.gamma.toExponential(2) : k.gamma.toFixed(2)}`;
}

function updatePlaybackUI() {
  const btnStart = document.getElementById("btnStart");
  const btnPause = document.getElementById("btnPause");
  if (state.running) {
    btnStart.classList.remove("primary");
    btnPause.classList.add("primary");
  } else {
    btnStart.classList.add("primary");
    btnPause.classList.remove("primary");
  }
  updateExportButtonVisibility();
  requestRender(); // start/pause/reset always refresh the viewports (and wake the animation loop)
}

function wireControls() {
  // Playback buttons (the sound engine, the 🔊 button and the tap sounds: js/shared/sound.js)
  document.getElementById("btnStart").addEventListener("click", () => {
    haptic("impact", "medium");
    ensureAudioContext();
    uiSound("start");
    // A new run starts with this row, in the place of the "Initial State" that a chart opened before it has left
    if (state.simTimeSec === 0 && state.keyMoments.length === 0) {
      state.telemetryHistory = [];
      pushTelemetrySnapshot(true, "Injection (t=0)");
    }
    state.running = true;
    updatePlaybackUI();
  });
  document.getElementById("btnPause").addEventListener("click", () => {
    haptic("impact", "light");
    uiSound("pause");
    pauseSimulation(null);
  });
  document.getElementById("btnReset").addEventListener("click", () => {
    haptic("impact", "light");
    uiSound("reset");
    resetSimulationState();
  });

  // Metric × Time Chart Buttons & Modal Controls
  document.querySelectorAll(".chart-icon-btn").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      openMetricChartModal(btn.dataset.chart || "beta");
    });
  });
  registerPopup("metricChartModal", closeMetricChartModal); // Back and Escape close it the same way
  document.getElementById("btnCloseMetricChart").addEventListener("click", closeMetricChartModal);
  document.getElementById("metricChartModal").addEventListener("click", e => {
    if (e.target.id === "metricChartModal") closeMetricChartModal();
  });
  document.querySelectorAll(".chart-tab-btn[data-metric]").forEach(btn => {
    btn.addEventListener("click", () => {
      selectChartMetric(btn.dataset.metric);
    });
  });
  document.getElementById("btnChartScaleToggle").addEventListener("click", () => {
    state.chartScaleMode = state.chartScaleMode === "log" ? "linear" : "log";
    updateChartToolbarUI();
    renderMetricChartCanvas();
  });
  document.getElementById("btnToggleTempPower").addEventListener("click", () => {
    state.chartTempMode = state.chartTempMode === "temp" ? "power" : "temp";
    selectChartMetric("temp");
  });

  // Hover & Touch Crosshair Inspection on Metric × Time Canvas
  const cChart = document.getElementById("canvasMetricChart");
  const handleChartPointer = clientX => {
    const rect = cChart.getBoundingClientRect();
    state.chartHoverX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    renderMetricChartCanvas();
  };
  cChart.addEventListener("mousemove", e => handleChartPointer(e.clientX));
  cChart.addEventListener("mouseleave", () => {
    state.chartHoverX = null;
    renderMetricChartCanvas();
  });
  cChart.addEventListener("touchstart", e => {
    if (e.touches.length > 0) handleChartPointer(e.touches[0].clientX);
  }, { passive: true });
  cChart.addEventListener("touchmove", e => {
    if (e.touches.length > 0) handleChartPointer(e.touches[0].clientX);
  }, { passive: true });

  // Post-Run Export Button & Modal Actions
  document.getElementById("btnExportRun").addEventListener("click", () => {
    if (state.running) pauseSimulation(null); // what is exported stands still
    openExportRunModal();
  });
  document.getElementById("btnCloseExportModal").addEventListener("click", closeExportRunModal);
  document.getElementById("exportRunModal").addEventListener("click", e => {
    if (e.target.id === "exportRunModal") closeExportRunModal();
  });
  document.getElementById("btnSendTelegramExport").addEventListener("click", () => {
    sendExportViaTelegram();
  });
  document.getElementById("btnDownloadPNG").addEventListener("click", () => {
    exportPostRunChartsPNG();
  });
  document.getElementById("btnDownloadCSV").addEventListener("click", () => {
    exportPostRunDataCSV();
  });
  document.getElementById("btnDownloadCollision").addEventListener("click", () => {
    exportCollisionPNG();
  });

  // Ramp duration & Time scale
  const sldRamp = document.getElementById("sldRampDur");
  sldRamp.addEventListener("input", e => {
    state.rampDuration = parseFloat(e.target.value);
    document.getElementById("lblRampDur").textContent = `${state.rampDuration.toFixed(1)} s`;
  });

  const sldTime = document.getElementById("sldTimeScale");
  const updateTimeLbl = () => {
    const text = formatTimeScale(timeScaleFromSlider(state.timeScaleSlider));
    document.getElementById("lblTimeScale").textContent = text;
    sldTime.setAttribute("aria-valuetext", text);
  };
  sldTime.addEventListener("input", e => {
    state.timeScaleSlider = parseFloat(e.target.value);
    updateTimeLbl();
  });
  document.getElementById("btnSnapSlowMo").addEventListener("click", () => {
    state.timeScaleSlider = 0.5;
    sldTime.value = "0.5";
    updateTimeLbl();
  });

  // The mode's own controls (Acceleration: sub-mode, particle, material; Colliding: experiments, geometry, projectiles)
  MODE.wireControls();

  // Goal speed slider & quick pills
  const sldGoal = document.getElementById("sldGoalSpeed");
  sldGoal.addEventListener("input", e => {
    state.goalSpeedSlider = parseFloat(e.target.value);
    MODE.onGoalSpeedChanged(); // Colliding: a new target speed leaves the detector view for a new ramp
    updateGoalSpeedReadout();
  });
  document.querySelectorAll(".v-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      let eta = 0;
      if (btn.dataset.beta) {
        eta = Math.atanh(parseFloat(btn.dataset.beta));
      } else if (btn.dataset.delta) {
        eta = etaFromDelta(parseFloat(btn.dataset.delta));
      }
      state.goalSpeedSlider = etaToSlider(eta);
      sldGoal.value = state.goalSpeedSlider;
      MODE.onGoalSpeedChanged();
      updateGoalSpeedReadout();
    });
  });

  // Science Help Modal & Delegated ? Buttons
  const openActiveViewportBGuide = () => {
    openScienceHelpModal(MODE.viewportBGuideKey);
  };
  document.getElementById("btnDetectorHelp").addEventListener("click", openActiveViewportBGuide);
  const vpBGuideFooter = document.getElementById("vpBGuideFooter");
  vpBGuideFooter.addEventListener("click", openActiveViewportBGuide);
  vpBGuideFooter.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openActiveViewportBGuide();
    }
  });
  document.getElementById("btnCloseScienceHelp").addEventListener("click", closeScienceHelpModal);
  document.getElementById("scienceHelpModal").addEventListener("click", e => {
    if (e.target.id === "scienceHelpModal") closeScienceHelpModal();
  });
  document.addEventListener("click", e => {
    const qBtn = e.target.closest(".help-q-btn");
    if (qBtn && qBtn.dataset.help) {
      e.stopPropagation();
      openScienceHelpModal(qBtn.dataset.help, qBtn.dataset.discovery ? discoveryNoteHtml(qBtn.dataset.discovery) : "");
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeAllModals();
  });
}

// ---- Selections kept while the app stays open (sessionStorage) ----------------------------------------
// Switching between the modes, or going home and back, keeps the settings both modes share (ramp, time
// scale, goal speed, the chart's temperature/power choice) and each mode's own selections
// (MODE.sessionFields). Every value is checked before use: a list entry must still exist, a number must
// fit its slider.
const SESSION_KEY = "spacs.session";
const SHARED_SESSION_FIELDS = {
  rampDuration: { slider: "sldRampDur" },
  timeScaleSlider: { slider: "sldTimeScale" },
  goalSpeedSlider: { slider: "sldGoalSpeed" },
  chartTempMode: { oneOf: ["temp", "power"] }
};

function validSessionValue(spec, value) {
  if (spec.oneOf) return spec.oneOf.includes(value);
  if (spec.check) return typeof value === "string" && spec.check(value);
  if (spec.type === "boolean") return typeof value === "boolean";
  if (spec.slider) {
    const slider = document.getElementById(spec.slider);
    if (!slider || typeof value !== "number" || !Number.isFinite(value)) return false;
    if (value < Number(slider.min) || value > Number(slider.max)) return false;
    return !spec.integer || Number.isInteger(value);
  }
  return false;
}

// True when selections were restored (the controls then need syncControlsToState)
function restoreSession() {
  const saved = sessionGetJSON(SESSION_KEY);
  if (!saved || typeof saved !== "object") return false;
  const apply = (fields, values) => {
    if (!values || typeof values !== "object") return;
    for (const [name, spec] of Object.entries(fields)) {
      if (hasKey(values, name) && validSessionValue(spec, values[name])) state[name] = values[name];
    }
  };
  apply(SHARED_SESSION_FIELDS, saved.shared);
  apply(MODE.sessionFields, saved[MODE.id]);
  return true;
}

function saveSession() {
  const saved = sessionGetJSON(SESSION_KEY) || {};
  const pick = fields => Object.fromEntries(Object.keys(fields).map(name => [name, state[name]]));
  saved.shared = pick(SHARED_SESSION_FIELDS);
  saved[MODE.id] = pick(MODE.sessionFields);
  sessionSetJSON(SESSION_KEY, saved);
}

// Shows restored selections in the controls (the page's markup shows the defaults)
function syncControlsToState() {
  document.getElementById("sldRampDur").value = state.rampDuration;
  document.getElementById("lblRampDur").textContent = `${state.rampDuration.toFixed(1)} s`;
  const sldTime = document.getElementById("sldTimeScale");
  const timeText = formatTimeScale(timeScaleFromSlider(state.timeScaleSlider));
  sldTime.value = state.timeScaleSlider;
  document.getElementById("lblTimeScale").textContent = timeText;
  sldTime.setAttribute("aria-valuetext", timeText);
  document.getElementById("sldGoalSpeed").value = state.goalSpeedSlider;
  MODE.syncControlsToState();
}
