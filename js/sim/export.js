// =============================================================================
// 10B. POST-RUN EXPORT: PNG LAB REPORT, CSV TELEMETRY, COLLISION PICTURE, SEND TO TELEGRAM
// =============================================================================
// The collision picture (MODE.collisionReport, js/colliding/detector.js) is offered in Colliding Mode while the
// detector shows a collision that left tracks.

const TG_EXPORT_WORKER_URL = "https://spacs2d-app.feuacrobat1545yt.workers.dev/";
const TG_EXPORT_TIME_LIMIT_MS = 90000; // without an answer by then, the sending is given up
let sendingExport = false;             // one sending at a time; its popup may be closed and opened again meanwhile

function getPostRunSummaryStats() {
  const hist = state.telemetryHistory.length > 0 ? state.telemetryHistory : [computeCurrentSnapshotValues()];
  const maxT = Math.max(1e-9, hist[hist.length - 1].t, state.simTimeSec);
  const tU = chooseTimeUnit(maxT);
  let peakGamma = 1.0, peakEnergy = 0.0, peakTemp = 300.0, peakRad_uSv = 0.12;
  for (const pt of hist) {
    if (pt.gamma > peakGamma) peakGamma = pt.gamma;
    if (pt.energyMeV > peakEnergy) peakEnergy = pt.energyMeV;
    if (pt.tempK > peakTemp) peakTemp = pt.tempK;
    if (pt.radDoseSvPerHr * 1e6 > peakRad_uSv) peakRad_uSv = pt.radDoseSvPerHr * 1e6;
  }
  const modeLabel = MODE.runLabel();     // e.g. "Acceleration Mode (Particle Beam)"
  const spDesc = MODE.speciesSummary(); // e.g. "e⁻ (Electron)", "p⁺ + p⁺ (Head-On Collider)"
  const plainSummary = `2D SPACS Run — ${modeLabel} | Species: ${spDesc} | t_sim: ${(maxT * tU.mult).toFixed(2)} ${tU.unit} | Peak γ: ${peakGamma >= 1e4 ? peakGamma.toExponential(2) : peakGamma.toFixed(2)} | Peak Energy: ${METRIC_CONFIGS.energy.formatVal(peakEnergy)} | Peak Dose: ${METRIC_CONFIGS.rad.formatVal(peakRad_uSv)} | Key Moments: ${state.keyMoments.length}`;
  return { hist, maxT, tU, peakGamma, peakEnergy, peakTemp, peakRad_uSv, modeLabel, spDesc, plainSummary };
}

function exportHasCollision() {
  return Boolean(MODE.collisionReport && MODE.collisionReport.available());
}

function openExportRunModal() {
  const stats = getPostRunSummaryStats();
  const withCollision = exportHasCollision();

  document.getElementById("exportModalSummary").innerHTML = `
    Run Summary: <strong style="color:#38bdf8;">${stats.spDesc}</strong> •
    Simulated Time: <strong style="color:#fbbf24;">${(stats.maxT * stats.tU.mult).toFixed(2)} ${stats.tU.unit}</strong> •
    Samples: <strong style="color:#34d399;">${stats.hist.length}</strong> •
    Key Moments: <strong style="color:#fde047;">${state.keyMoments.length}</strong>${withCollision ? ` •
    Collision: <strong style="color:#fde047;">${MODE.collisionReport.summary()}</strong>` : ""}
  `;
  document.getElementById("btnDownloadCollision")?.classList.toggle("hidden", !withCollision);

  const tgBtn = document.getElementById("btnSendTelegramExport");
  const tgTitle = document.getElementById("lblSendTelegramTitle");
  const tgStatus = document.getElementById("lblSendTelegramStatus");
  if (tgBtn && tgTitle && tgStatus) {
    if (!sendingExport) {
      tgBtn.disabled = false;
      tgTitle.textContent = "✈ Send Files to My Telegram Chat";
      tgTitle.style.color = "#38bdf8";
      tgStatus.textContent = withCollision
        ? "Delivers the 1200×1400 Charts PNG, the full Telemetry CSV and the Collision PNG (the detector view) directly to your Telegram chat."
        : "Delivers both the 1200×1400 Charts PNG and full Telemetry CSV directly to your Telegram chat.";
    }
    if (window.Telegram?.WebApp?.initData) {
      tgBtn.classList.remove("hidden");
    } else {
      tgBtn.classList.add("hidden");
    }
  }

  document.getElementById("exportRunModal").classList.remove("hidden");
}

function closeExportRunModal() {
  document.getElementById("exportRunModal").classList.add("hidden");
}

function buildPostRunCSVBlob() {
  const hist = state.telemetryHistory.length > 0 ? state.telemetryHistory : [computeCurrentSnapshotValues()];
  // Map every recorded Key Moment to its nearest history snapshot index
  const momentMap = new Map();
  for (const km of state.keyMoments) {
    let bestIdx = 0, bestDiff = Infinity;
    for (let i = 0; i < hist.length; i++) {
      const d = Math.abs(hist[i].t - km.t);
      if (d < bestDiff) { bestDiff = d; bestIdx = i; }
    }
    const existing = momentMap.get(bestIdx) || hist[bestIdx].keyEvent || "";
    if (!existing.includes(km.label)) {
      momentMap.set(bestIdx, existing ? `${existing}; ${km.label}` : km.label);
    }
  }

  const lines = ["t_sim_s,beta,gamma,energy_MeV,temp_K,sync_power_W,rad_uSv_h,key_event"];
  for (let i = 0; i < hist.length; i++) {
    const pt = hist[i];
    const rad_uSv = pt.radDoseSvPerHr * 1e6;
    const evStr = (momentMap.get(i) || pt.keyEvent || "").replace(/"/g, '""');
    lines.push([
      pt.t.toExponential(6),
      pt.velocityBeta.toFixed(15), // down to 1 − 10⁻¹³
      pt.gamma.toExponential(6),
      pt.energyMeV.toExponential(6),
      pt.tempK.toExponential(5),
      pt.syncPowerW.toExponential(5),
      rad_uSv.toExponential(5),
      `"${evStr}"`
    ].join(","));
  }

  return new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
}

function exportPostRunDataCSV() {
  const blob = buildPostRunCSVBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `2d-spacs-telemetry-${Date.now()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function renderPostRunReportCanvas() {
  const W = 1200, H = 1400;
  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  const ctx = off.getContext("2d");

  // Dark scientific report background
  ctx.fillStyle = "#060a12";
  ctx.fillRect(0, 0, W, H);

  // Top Header Card
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(28, 22, W - 56, 98);
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 22, W - 56, 98);

  const stats = getPostRunSummaryStats();
  const { maxT, tU, peakGamma, peakEnergy, peakTemp, peakRad_uSv, modeLabel } = stats;
  const spLabel = MODE.speciesReportLabel(); // e.g. "e⁻ — Electron"

  ctx.fillStyle = "#38bdf8";
  ctx.font = "800 20px monospace";
  ctx.textAlign = "left";
  ctx.fillText("2D SPACS — SYNCHROTRON TELEMETRY & KEY MOMENTS REPORT", 46, 54);

  ctx.fillStyle = "#f1f5f9";
  ctx.font = "600 13px monospace";
  ctx.fillText(`Mode: ${modeLabel}   |   Species: ${spLabel}   |   Duration: ${(maxT * tU.mult).toFixed(3)} ${tU.unit}`, 46, 80);

  ctx.fillStyle = "#fbbf24";
  ctx.font = "600 12.5px monospace";
  const radFmt = METRIC_CONFIGS.rad.formatVal(peakRad_uSv);
  ctx.fillText(`Peak γ: ${peakGamma >= 1e4 ? peakGamma.toExponential(2) : peakGamma.toFixed(2)}   |   Peak Energy: ${METRIC_CONFIGS.energy.formatVal(peakEnergy)}   |   Peak Temp: ${peakTemp.toExponential(2)} K   |   Peak Dose: ${radFmt}`, 46, 104);

  // Render All 5 Metric × Time Diagrams Stacked Vertically
  const metricsOrder = ["beta", "gamma", "energy", "temp", "rad"];
  const startY = 136;
  const chartH = 204;
  const gapY = 12;

  for (let i = 0; i < metricsOrder.length; i++) {
    const mKey = metricsOrder[i];
    const cy = startY + i * (chartH + gapY);
    drawMetricGraphOnContext(ctx, 28, cy, W - 56, chartH, mKey, null, null);
    ctx.fillStyle = "#38bdf8";
    ctx.font = "700 13px monospace";
    ctx.textAlign = "left";
    ctx.fillText(`${i + 1}. ${metricShortLabel(mKey)}`, 42, cy + 17);
  }

  // Chronological Key Moments Log at Bottom
  const logY = startY + 5 * (chartH + gapY) + 4;
  const logH = H - logY - 22;
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(28, logY, W - 56, logH);
  ctx.strokeStyle = "#1e2f52";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(28, logY, W - 56, logH);

  ctx.fillStyle = "#fde047";
  ctx.font = "700 13px monospace";
  ctx.textAlign = "left";
  ctx.fillText(`CHRONOLOGICAL KEY MOMENTS LOG (${state.keyMoments.length} EVENTS RECORDED)`, 44, logY + 22);

  if (state.keyMoments.length === 0) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 12px monospace";
    ctx.fillText("No threshold or breakup/collision milestones triggered during this run.", 44, logY + 48);
  } else {
    ctx.font = "600 11.5px monospace";
    const maxCols = 3, maxRows = 5; // as many as the box holds
    const colW = (W - 96) / maxCols;
    const total = state.keyMoments.length;
    const shown = total <= maxCols * maxRows ? total : maxCols * maxRows - 1; // the last place then says how many are left out
    const place = i => [44 + (i % maxCols) * colW, logY + 46 + Math.floor(i / maxCols) * 22];
    for (let i = 0; i < shown; i++) {
      const km = state.keyMoments[i];
      const tStamp = `${(km.t * tU.mult).toFixed(2)} ${tU.unit}`;
      ctx.fillStyle = km.color || "#fbbf24";
      ctx.fillText(`• [${tStamp}] ${km.label}`, ...place(i));
    }
    if (shown < total) {
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(`… and ${total - shown} more (all of them are in the CSV)`, ...place(shown));
    }
  }

  return off;
}

function canvasToPNGBlob(canvas) {
  return new Promise(resolve => {
    canvas.toBlob(blob => resolve(blob), "image/png");
  });
}

function buildPostRunPNGBlob() {
  return canvasToPNGBlob(renderPostRunReportCanvas());
}

// 💥 Download Collision (PNG): the detector view of the collision on screen, with its particles
async function exportCollisionPNG() {
  if (!exportHasCollision()) return;
  const blob = await canvasToPNGBlob(MODE.collisionReport.render());
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `2d-spacs-collision-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function exportPostRunChartsPNG() {
  const off = renderPostRunReportCanvas();
  const dataUrl = off.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `2d-spacs-charts-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function sendExportViaTelegram() {
  const tgBtn = document.getElementById("btnSendTelegramExport");
  const tgTitle = document.getElementById("lblSendTelegramTitle");
  const tgStatus = document.getElementById("lblSendTelegramStatus");
  const initData = window.Telegram?.WebApp?.initData || "";
  if (!initData || !tgBtn || sendingExport) return;

  sendingExport = true;
  const giveUp = new AbortController();
  const timeLimit = setTimeout(() => giveUp.abort(), TG_EXPORT_TIME_LIMIT_MS);
  tgBtn.disabled = true;
  tgTitle.textContent = "Sending to Telegram...";
  tgTitle.style.color = "#fbbf24";
  const withCollision = exportHasCollision();
  tgStatus.textContent = withCollision
    ? "Generating the PNG chart report, the CSV telemetry table and the collision picture..."
    : "Generating 1200×1400 PNG chart report and CSV telemetry table...";

  try {
    const ts = Date.now();
    const [pngBlob, csvBlob, collisionBlob] = await Promise.all([
      buildPostRunPNGBlob(),
      Promise.resolve(buildPostRunCSVBlob()),
      withCollision ? canvasToPNGBlob(MODE.collisionReport.render()) : Promise.resolve(null)
    ]);
    const stats = getPostRunSummaryStats();

    const fd = new FormData();
    fd.append("initData", initData);
    fd.append("png", pngBlob, `2d-spacs-charts-${ts}.png`);
    fd.append("csv", csvBlob, `2d-spacs-telemetry-${ts}.csv`);
    if (collisionBlob) fd.append("collision", collisionBlob, `2d-spacs-collision-${ts}.png`);
    fd.append("summary", stats.plainSummary);

    let res = null, payload = null;
    try {
      res = await fetch(TG_EXPORT_WORKER_URL, {
        method: "POST",
        body: fd,
        signal: giveUp.signal
      });
      payload = await res.json();
    } catch (_) {
      if (giveUp.signal.aborted) throw new Error("The bot's server did not answer in time. Look into your chat: if no files arrive, try again.");
      if (!res) throw new Error("The bot's server could not be reached. Check the internet connection and try again.");
    }

    // Only the server's own "ok" counts: some networks answer every address with a page of their own
    if (!res.ok || !payload || payload.ok !== true) {
      const errMsg = (payload && (payload.error || payload.message)) || `The bot's server did not answer as it should (HTTP ${res.status}). Try again later.`;
      throw new Error(errMsg);
    }

    tgTitle.textContent = "✅ Sent to your Telegram chat!";
    tgTitle.style.color = "#34d399";
    // The bot's server says which files it sent; one from before December 2026 knows only the PNG and the CSV
    const sentCollision = Array.isArray(payload.sent) && payload.sent.includes("collision");
    tgStatus.textContent = sentCollision
      ? "The PNG lab report, the CSV telemetry data and the collision picture were delivered to your chat."
      : collisionBlob
        ? "The PNG lab report and CSV telemetry data were delivered. The collision picture needs the updated bot server: use 💥 Download Collision meanwhile."
        : "Both the PNG lab report and CSV telemetry data were delivered to your chat.";
  } catch (err) {
    tgTitle.textContent = "⚠ Telegram Export Failed";
    tgTitle.style.color = "#fb7185";
    tgStatus.textContent = err && err.message ? err.message : "Could not reach Telegram export worker.";
  } finally {
    clearTimeout(timeLimit);
    sendingExport = false;
    tgBtn.disabled = false;
  }
}
