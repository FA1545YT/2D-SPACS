// =============================================================================
// 10. INTERACTIVE METRIC × TIME DIAGRAM MODAL (the post-run export is in export.js)
// =============================================================================
const METRIC_CONFIGS = {
  beta: {
    key: "beta",
    title: "Velocity (β = v/c) × Simulated Lab Time",
    shortLabel: "Velocity (β = v/c)",
    unit: "c",
    defaultLog: false,
    getValue: pt => pt.velocityBeta,
    formatVal: v => v >= 0.9999 ? `${v.toFixed(7)} c` : `${v.toFixed(5)} c`
  },
  gamma: {
    key: "gamma",
    title: "Lorentz Factor (γ) × Simulated Lab Time",
    shortLabel: "Lorentz Factor (γ)",
    unit: "γ",
    defaultLog: true,
    getValue: pt => pt.gamma,
    formatVal: v => v >= 1e4 ? v.toExponential(3) : v.toFixed(3)
  },
  energy: {
    key: "energy",
    title: "Relativistic Energy (MeV) × Simulated Lab Time",
    shortLabel: "Relativistic Energy (MeV)",
    unit: "MeV",
    defaultLog: true,
    getValue: pt => pt.energyMeV,
    formatVal: v => formatEnergyMeV(v)
  },
  temp: {
    key: "temp",
    title: "Effective Temperature (K) × Simulated Lab Time",
    shortLabel: "Temperature (K)", // or "Synchrotron Power (W)": metricShortLabel
    unit: "K",
    defaultLog: true,
    getValue: pt => state.chartTempMode === "power" ? pt.syncPowerW : pt.tempK,
    formatVal: v => state.chartTempMode === "power"
      ? `${v.toExponential(2)} W`
      : `${fmtTempK(v)} K`
  },
  rad: {
    key: "rad",
    title: "Control Room Dosimeter (RAD) × Simulated Lab Time",
    shortLabel: "Dosimeter Dose Rate (µSv/h)",
    unit: "µSv/h",
    defaultLog: true,
    getValue: pt => pt.radDoseSvPerHr * 1e6, // in µSv/h
    formatVal: v => v >= 1e6 ? `${(v / 1e6).toFixed(2)} Sv/h` : v >= 1e3 ? `${(v / 1e3).toFixed(2)} mSv/h` : `${v.toFixed(2)} µSv/h`
  }
};

// The short name of a chart, as the exported PNG titles its panel: the temperature chart shows the power
// when "Showing: Sync Power (W)" is on
function metricShortLabel(metricKey) {
  if (metricKey === "temp" && state.chartTempMode === "power") return "Synchrotron Power (W)";
  return (METRIC_CONFIGS[metricKey] || METRIC_CONFIGS.beta).shortLabel;
}

function chooseTimeUnit(maxTimeSec) {
  if (maxTimeSec <= 0 || maxTimeSec < 1e-6) return { unit: "ns", mult: 1e9 };
  if (maxTimeSec < 1e-3) return { unit: "µs", mult: 1e6 };
  if (maxTimeSec < 1.0) return { unit: "ms", mult: 1e3 };
  return { unit: "s", mult: 1.0 };
}

function shouldDefaultToLog(metricKey, dataArr) {
  const cfg = METRIC_CONFIGS[metricKey] || METRIC_CONFIGS.beta;
  if (!cfg.defaultLog || dataArr.length < 2) return false;
  let minPos = Infinity, maxVal = -Infinity;
  for (const pt of dataArr) {
    const v = cfg.getValue(pt);
    if (v > 0 && v < minPos) minPos = v;
    if (v > maxVal) maxVal = v;
  }
  if (!isFinite(minPos) || maxVal <= 0) return false;
  return (maxVal / minPos) > 100.0;
}

function selectChartMetric(metricKey) {
  state.activeChartMetric = METRIC_CONFIGS[metricKey] ? metricKey : "beta";
  const data = state.telemetryHistory.length > 0 ? state.telemetryHistory : [computeCurrentSnapshotValues()];
  state.chartScaleMode = shouldDefaultToLog(state.activeChartMetric, data) ? "log" : "linear";
  updateChartToolbarUI();
  renderMetricChartCanvas();
}

function updateChartToolbarUI() {
  const cfg = METRIC_CONFIGS[state.activeChartMetric] || METRIC_CONFIGS.beta;
  let titleStr = cfg.title;
  if (state.activeChartMetric === "temp") {
    titleStr = state.chartTempMode === "power"
      ? "Synchrotron Radiation Power (W) × Simulated Lab Time"
      : "Effective System Temperature (K) × Simulated Lab Time";
  } else if (state.activeChartMetric === "energy") {
    titleStr = MODE.energyChartTitle; // Acceleration: kinetic energy; Colliding: √s
  }
  document.getElementById("metricChartTitle").textContent = titleStr;

  document.querySelectorAll(".chart-tab-btn[data-metric]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.metric === state.activeChartMetric);
  });

  const btnTempPow = document.getElementById("btnToggleTempPower");
  if (state.activeChartMetric === "temp") {
    btnTempPow.classList.remove("hidden");
    btnTempPow.textContent = state.chartTempMode === "power" ? "Showing: Sync Power (W)" : "Showing: Temp (K)";
  } else {
    btnTempPow.classList.add("hidden");
  }

  const btnScale = document.getElementById("btnChartScaleToggle");
  btnScale.textContent = `Y-Axis: ${state.chartScaleMode === "log" ? "Log10" : "Linear"}`;
  btnScale.classList.toggle("active", state.chartScaleMode === "log");
}

function openMetricChartModal(metricKey) {
  if (state.telemetryHistory.length === 0) {
    pushTelemetrySnapshot(true, "Initial State");
  }
  state.chartModalOpen = true;
  state.chartHoverX = null;
  document.getElementById("metricChartModal").classList.remove("hidden");
  selectChartMetric(metricKey);
}

function closeMetricChartModal() {
  state.chartModalOpen = false;
  document.getElementById("metricChartModal").classList.add("hidden");
}

function drawMetricGraphOnContext(ctx, boxX, boxY, boxW, boxH, metricKey, forceScaleMode, hoverCanvasX = null) {
  const cfg = METRIC_CONFIGS[metricKey] || METRIC_CONFIGS.beta;
  const history = state.telemetryHistory.length > 0 ? state.telemetryHistory : [computeCurrentSnapshotValues()];
  const scaleMode = forceScaleMode || (shouldDefaultToLog(metricKey, history) ? "log" : "linear");

  const padL = 68, padR = 22, padT = 28, padB = 34;
  const plotX = boxX + padL;
  const plotY = boxY + padT;
  const plotW = Math.max(40, boxW - padL - padR);
  const plotH = Math.max(40, boxH - padT - padB);

  // Panel background
  ctx.fillStyle = "#060a12";
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = "#1e2f52";
  ctx.lineWidth = 1;
  ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);

  const maxT = Math.max(1e-9, history[history.length - 1].t, state.simTimeSec);
  const tUnit = chooseTimeUnit(maxT);

  // Extract metric values
  const rawVals = history.map(pt => cfg.getValue(pt));
  // A logarithmic axis has no zero, but a run starts at rest: it begins at the smallest value above zero then, at
  // most ten powers of ten below the largest
  let smallest = Infinity, largest = 0;
  for (const v of rawVals) {
    if (v > 0 && v < smallest) smallest = v;
    if (v > largest) largest = v;
  }
  let logFloor = largest > 0 ? smallest : 1e-12;
  if (rawVals.some(v => v <= 0)) logFloor = Math.max(logFloor, largest * 1e-10);
  const transVal = v => scaleMode === "log" ? Math.log10(Math.max(logFloor, v)) : v;

  let yMin = Infinity, yMax = -Infinity;
  for (const v of rawVals) {
    const tv = transVal(v);
    if (tv < yMin) yMin = tv;
    if (tv > yMax) yMax = tv;
  }
  if (!isFinite(yMin) || !isFinite(yMax)) { yMin = 0; yMax = 1; }
  if (Math.abs(yMax - yMin) < 1e-9) {
    if (scaleMode === "log") { yMin -= 0.5; yMax += 0.5; }
    else { yMin = Math.min(0, yMin); yMax = yMax + Math.max(1, Math.abs(yMax) * 0.25); }
  } else {
    const padY = (yMax - yMin) * 0.08;
    yMin = scaleMode === "log" ? yMin - padY * 0.3 : Math.max(0, yMin - padY * 0.2);
    yMax += padY;
  }

  const mapX = tSec => plotX + Math.max(0, Math.min(1, tSec / maxT)) * plotW;
  const mapY = val => {
    const tv = transVal(val);
    const norm = (tv - yMin) / Math.max(1e-12, yMax - yMin);
    return plotY + plotH - Math.max(0, Math.min(1, norm)) * plotH;
  };

  // Horizontal & Vertical Gridlines
  ctx.strokeStyle = "rgba(30, 47, 82, 0.55)";
  ctx.lineWidth = 1;
  ctx.font = "600 10px monospace";
  ctx.fillStyle = "#94a3b8";

  const yTicks = 4;
  for (let i = 0; i <= yTicks; i++) {
    const frac = i / yTicks;
    const gy = plotY + plotH - frac * plotH;
    ctx.beginPath();
    ctx.moveTo(plotX, gy);
    ctx.lineTo(plotX + plotW, gy);
    ctx.stroke();

    const tv = yMin + frac * (yMax - yMin);
    const realV = scaleMode === "log" ? Math.pow(10, tv) : tv;
    let lbl = "";
    if (Math.abs(realV) >= 1e4 || (Math.abs(realV) > 0 && Math.abs(realV) < 0.01)) {
      lbl = realV.toExponential(1);
    } else if (realV < 1.0) {
      lbl = realV.toFixed(3);
    } else {
      lbl = realV.toFixed(1);
    }
    ctx.textAlign = "right";
    ctx.fillText(lbl, plotX - 6, gy + 3);
  }

  const xTicks = Math.max(2, Math.min(5, Math.floor(plotW / 58))); // a time label is up to 48 px wide
  for (let i = 0; i <= xTicks; i++) {
    const frac = i / xTicks;
    const gx = plotX + frac * plotW;
    ctx.beginPath();
    ctx.moveTo(gx, plotY);
    ctx.lineTo(gx, plotY + plotH);
    ctx.stroke();

    const tDisp = (frac * maxT * tUnit.mult);
    const label = `${tDisp < 10 ? tDisp.toFixed(2) : tDisp.toFixed(1)} ${tUnit.unit}`;
    ctx.textAlign = "center";
    ctx.fillText(label, Math.min(gx, boxX + boxW - ctx.measureText(label).width / 2 - 1), plotY + plotH + 15);
  }

  // Axis Title Stamp
  ctx.textAlign = "right";
  ctx.fillStyle = "#64748b";
  ctx.font = "600 9.5px monospace";
  ctx.fillText(`t_sim (${tUnit.unit}) • ${scaleMode === "log" ? "Log10 Y" : "Linear Y"}`, plotX + plotW, boxY + 14);

  // Draw Key Moments Vertical Dashed Lines & Compact Pill Labels (all lines first, so that none crosses a label)
  for (let mIdx = 0; mIdx < state.keyMoments.length; mIdx++) {
    const km = state.keyMoments[mIdx];
    if (km.t > maxT * 1.02) continue;
    const kx = mapX(km.t);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = km.color || "#fbbf24";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(kx, plotY);
    ctx.lineTo(kx, plotY + plotH);
    ctx.stroke();
    ctx.restore();
  }
  const pillRows = [[], [], []]; // where each row of labels is taken: [left, right]
  for (let mIdx = 0; mIdx < state.keyMoments.length; mIdx++) {
    const km = state.keyMoments[mIdx];
    if (km.t > maxT * 1.02) continue;
    const kx = mapX(km.t);

    // Compact staggered pill label at top of plot, in a row where it covers no other (else the line stands alone)
    ctx.font = "700 9.5px monospace";
    const txt = km.label.length > 24 ? km.label.slice(0, 22) + "…" : km.label;
    const tw = ctx.measureText(txt).width + 8;
    const pillX = Math.max(plotX + 2, Math.min(plotX + plotW - tw - 2, kx - tw * 0.5));
    const row = [0, 1, 2].map(i => (mIdx + i) % 3).find(r => pillRows[r].every(([left, right]) => pillX > right + 2 || pillX + tw < left - 2));
    if (row === undefined) continue;
    pillRows[row].push([pillX, pillX + tw]);
    const pillY = plotY + 4 + row * 15;
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.fillRect(pillX, pillY, tw, 13);
    ctx.strokeStyle = km.color || "#fbbf24";
    ctx.lineWidth = 1;
    ctx.strokeRect(pillX, pillY, tw, 13);
    ctx.fillStyle = km.color || "#fbbf24";
    ctx.textAlign = "left";
    ctx.fillText(txt, pillX + 4, pillY + 10);
  }

  // Draw Subtle Cyan Area Fill Under Curve + Crisp #38bdf8 Curve
  if (history.length >= 2) {
    const areaGrad = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
    areaGrad.addColorStop(0, "rgba(56, 189, 248, 0.28)");
    areaGrad.addColorStop(1, "rgba(56, 189, 248, 0.02)");

    ctx.beginPath();
    ctx.moveTo(mapX(history[0].t), plotY + plotH);
    for (let i = 0; i < history.length; i++) {
      ctx.lineTo(mapX(history[i].t), mapY(rawVals[i]));
    }
    ctx.lineTo(mapX(history[history.length - 1].t), plotY + plotH);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < history.length; i++) {
      const px = mapX(history[i].t);
      const py = mapY(rawVals[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else if (history.length === 1) {
    const px = mapX(history[0].t), py = mapY(rawVals[0]);
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, TWO_PI);
    ctx.fillStyle = "#38bdf8";
    ctx.fill();
  }

  // Interactive Hover / Touch Crosshair Inspection
  let inspectedInfo = null;
  if (hoverCanvasX !== null && history.length > 0) {
    const targetT = Math.max(0, Math.min(1, (hoverCanvasX - plotX) / plotW)) * maxT;
    let bestIdx = 0, bestDiff = Infinity;
    for (let i = 0; i < history.length; i++) {
      const d = Math.abs(history[i].t - targetT);
      if (d < bestDiff) { bestDiff = d; bestIdx = i; }
    }
    const pt = history[bestIdx];
    const val = rawVals[bestIdx];
    const cxPt = mapX(pt.t);
    const cyPt = mapY(val);

    ctx.save();
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cxPt, plotY);
    ctx.lineTo(cxPt, plotY + plotH);
    ctx.moveTo(plotX, cyPt);
    ctx.lineTo(plotX + plotW, cyPt);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cxPt, cyPt, 4.5, 0, TWO_PI);
    ctx.fillStyle = "#38bdf8";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    const tStr = `${(pt.t * tUnit.mult).toFixed(3)} ${tUnit.unit}`;
    const vStr = cfg.formatVal(val);
    inspectedInfo = { tStr, vStr, keyEvent: pt.keyEvent };
  }

  return inspectedInfo;
}

function renderMetricChartCanvas() {
  if (!state.chartModalOpen) return;
  const cChart = document.getElementById("canvasMetricChart");
  const wrap = document.getElementById("wrapMetricChartCanvas");
  const rect = wrap.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(200, rect.width);
  const h = Math.max(150, rect.height);
  if (cChart.width !== Math.floor(w * dpr) || cChart.height !== Math.floor(h * dpr)) {
    cChart.width = Math.floor(w * dpr);
    cChart.height = Math.floor(h * dpr);
  }
  const ctx = cChart.getContext("2d");
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);

  const info = drawMetricGraphOnContext(ctx, 0, 0, w, h, state.activeChartMetric, state.chartScaleMode, state.chartHoverX);
  ctx.restore();

  const hoverEl = document.getElementById("chartHoverReadout");
  if (info) {
    const evPart = info.keyEvent ? ` • ★ ${info.keyEvent}` : "";
    hoverEl.textContent = `t_sim = ${info.tStr} → ${info.vStr}${evPart}`;
  } else {
    hoverEl.textContent = "Hover or drag across the curve to inspect exact values & timestamps.";
  }
  document.getElementById("chartSampleInfo").textContent = `${state.telemetryHistory.length} samples • ${state.keyMoments.length} Key Moments`;
}
