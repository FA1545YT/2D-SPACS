// =============================================================================
// 8. DUAL-VIEWPORT HTML5 CANVAS RENDERERS (VIEWPORT A & VIEWPORT B)
// =============================================================================
// The ring (Viewport A) and the frame of Viewport B are drawn here; what each mode shows in them is in
// its own files (js/acceleration/draw.js, js/colliding/detector.js) through MODE.drawRingBeams and
// MODE.drawViewportB.
// "Reduce motion" (an accessibility setting of the phone or computer) softens the collision flash
const reducedMotionQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
const canvasA = document.getElementById("canvasA");
const canvasB = document.getElementById("canvasB");
const ctxA = canvasA.getContext("2d");
const ctxB = canvasB.getContext("2d");

// Redraw scheduling: while the simulation is paused nothing on the canvases moves, so the animation
// loop goes to sleep and requestRender() wakes it (input, resize, visibility change, 1 s safety refresh).
let needsRender = true;
let framePending = false;
let loopAsleep = false;
function requestRender() {
  needsRender = true;
  scheduleFrame();
}
function scheduleFrame() {
  if (framePending) return;
  if (loopAsleep) {
    loopAsleep = false;
    lastFrameTime = performance.now(); // a woken loop starts from a fresh frame interval
  }
  framePending = true;
  requestAnimationFrame(mainLoop);
}

// Sizes both viewport canvases to their boxes at the current graphics quality's pixel ratio (quality.js)
function resizeViewportCanvases() {
  const dpr = renderPixelRatio();
  for (const [canvas, wrapId] of [[canvasA, "wrapCanvasA"], [canvasB, "wrapCanvasB"]]) {
    const rect = document.getElementById(wrapId).getBoundingClientRect();
    const cw = Math.max(10, Math.floor(rect.width * dpr));
    const ch = Math.max(10, Math.floor(rect.height * dpr));
    // Assigning width/height clears the bitmap even when the value is unchanged
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
  }
}

function setupCanvasObservers() {
  const wrapA = document.getElementById("wrapCanvasA");
  const wrapB = document.getElementById("wrapCanvasB");
  const ro = new ResizeObserver(() => {
    resizeViewportCanvases();
    restartGovernorWindow(); // frames before and after a resize cost different amounts (quality.js)
    requestRender();
    if (state.chartModalOpen) renderMetricChartCanvas();
  });
  ro.observe(wrapA);
  ro.observe(wrapB);
  ro.observe(document.getElementById("wrapMetricChartCanvas"));

  // Any interaction may change what the (paused) viewports show
  for (const type of ["input", "change", "click", "pointerdown", "pointerup", "keydown", "touchstart"]) {
    document.addEventListener(type, requestRender, { capture: true, passive: true });
  }
  window.addEventListener("resize", requestRender);
  document.addEventListener("visibilitychange", requestRender);
  setInterval(() => { if (!state.running) requestRender(); }, 1000);
}

const PHOTON_BAND_RADIO_IR = Object.freeze({ hex:"#f97316", band:"Radio / IR" });
const PHOTON_BAND_VISIBLE = Object.freeze({ hex:"#38bdf8", band:"Visible" });
const PHOTON_BAND_UV = Object.freeze({ hex:"#a855f7", band:"UV / EUV" });
const PHOTON_BAND_XRAY = Object.freeze({ hex:"#22d3ee", band:"X-Ray" });
const PHOTON_BAND_GAMMA = Object.freeze({ hex:"#fef08a", band:"Hard γ-Ray" });

function photonColorFromEpsC(eps_c_eV) {
  if (eps_c_eV < 1.65) return PHOTON_BAND_RADIO_IR;
  if (eps_c_eV < 3.10) return PHOTON_BAND_VISIBLE;
  if (eps_c_eV < 124.0) return PHOTON_BAND_UV;
  if (eps_c_eV < 100000.0) return PHOTON_BAND_XRAY;
  return PHOTON_BAND_GAMMA;
}

// Offscreen copies of the parts of a viewport that only change on resize (or a few discrete
// states). A frame starts by copying the cached bitmap instead of re-rasterizing those shapes.
const staticLayers = new Map();
function getStaticLayer(name, target, key, paint) {
  let layer = staticLayers.get(name);
  if (!layer) {
    layer = { canvas: document.createElement("canvas"), key: null };
    staticLayers.set(name, layer);
  }
  const fullKey = `${target.width}x${target.height}|${key}`;
  if (layer.key !== fullKey) {
    layer.canvas.width = target.width; // (re)allocates and clears the bitmap
    layer.canvas.height = target.height;
    paint(layer.canvas.getContext("2d"));
    layer.key = fullKey;
  }
  return layer.canvas;
}

// Viewport A background: polar grid, 8 dipole sectors, 4 RF cavities and the beam pipe
function paintRingLayer(ctx, dpr, w, h, magnetLimited) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);

  // Dark scientific background + polar coordinate grid
  ctx.fillStyle = "#060a12";
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5, cy = h * 0.5;
  const R_px = Math.max(40, Math.min(w, h) * 0.37);

  ctx.strokeStyle = "rgba(30, 47, 82, 0.45)";
  ctx.lineWidth = 1;
  for (const rFrac of [0.35, 0.7, 1.0, 1.22]) {
    ctx.beginPath();
    ctx.arc(cx, cy, R_px * rFrac, 0, TWO_PI);
    ctx.stroke();
  }
  for (let a = 0; a < 8; a++) {
    const ang = (a * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * R_px * 1.25, cy + Math.sin(ang) * R_px * 1.25);
    ctx.stroke();
  }

  // 8 Dipole Bending Magnet Sectors
  for (let k = 0; k < 8; k++) {
    const mid = (k * TWO_PI) / 8 + Math.PI / 8;
    const span = 0.24;
    ctx.beginPath();
    ctx.arc(cx, cy, R_px, mid - span, mid + span);
    ctx.strokeStyle = magnetLimited ? "#f43f5e" : "#1e3a8a";
    ctx.lineWidth = 18;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, R_px, mid - span + 0.02, mid + span - 0.02);
    ctx.strokeStyle = magnetLimited ? "#fb7185" : "#3b82f6";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // 4 RF Accelerating Cavities at cardinal points
  for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
    const rx = cx + Math.cos(ang) * R_px;
    const ry = cy + Math.sin(ang) * R_px;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(ang);
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.5;
    ctx.fillRect(-9, -11, 18, 22);
    ctx.strokeRect(-9, -11, 18, 22);
    ctx.restore();
  }

  // Main Vacuum Beam Pipe
  ctx.beginPath();
  ctx.arc(cx, cy, R_px, 0, TWO_PI);
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

// High-RPM continuous glowing plasma ring blend (a wide shadow blur: the most expensive shape here)
function paintRingGlow(ctx, w, h, glow) {
  const cx = w * 0.5, cy = h * 0.5;
  const R_px = Math.max(40, Math.min(w, h) * 0.37);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R_px, 0, TWO_PI);
  ctx.strokeStyle = glow.color;
  ctx.globalAlpha = glow.alpha;
  ctx.lineWidth = glow.width;
  ctx.shadowColor = glow.shadow;
  ctx.shadowBlur = Q.glow ? 16 : 0;
  ctx.stroke();
  ctx.restore();
}

let ringGlowPrevKey = "";
function drawViewportA(tel) {
  const dpr = renderPixelRatio();
  const w = canvasA.width / dpr;
  const h = canvasA.height / dpr;
  const magnetLimited = Boolean(tel.magnetLimited);
  const ringKey = `${dpr}|${magnetLimited}`;
  const photonCol = photonColorFromEpsC(tel.eps_c_eV);

  // The glow strength is quantized to 1/1024 (< 0.05 % in alpha and width, below one 8-bit colour
  // step) so that, once it stops changing visibly, ring and glow are cached together instead of
  // re-blurring every frame while the revolution rate creeps toward its limit.
  const blendQ = Math.round(tel.ringBlend * 1024) / 1024;
  const glow = (tel.ringBlend > 0.02 && !MODE.inDetectorPhase())
    ? { color: tel.sp.color || "#38bdf8", alpha: Math.min(0.88, blendQ * 0.85), width: 6 + 4 * blendQ, shadow: photonCol.hex }
    : null;
  const glowKey = glow ? `${glow.color}|${glow.alpha}|${glow.width}|${glow.shadow}|${Q.glow}` : "";
  const glowSettled = glow !== null && glowKey === ringGlowPrevKey;
  ringGlowPrevKey = glowKey;

  ctxA.save();
  ctxA.setTransform(1, 0, 0, 1, 0, 0);
  if (glowSettled) {
    ctxA.drawImage(getStaticLayer("ringGlowA", canvasA, `${ringKey}|${glowKey}`, ctx => {
      paintRingLayer(ctx, dpr, w, h, magnetLimited);
      paintRingGlow(ctx, w, h, glow);
    }), 0, 0);
    ctxA.scale(dpr, dpr);
  } else {
    ctxA.drawImage(getStaticLayer("ringA", canvasA, ringKey, ctx => paintRingLayer(ctx, dpr, w, h, magnetLimited)), 0, 0);
    ctxA.scale(dpr, dpr);
    if (glow) paintRingGlow(ctxA, w, h, glow);
  }

  const cx = w * 0.5, cy = h * 0.5;
  const R_px = Math.max(40, Math.min(w, h) * 0.37);

  const thetaDrawA = (state.thetaA + state.thetaSlip) % TWO_PI;

  // Motion-blur arc + Beam A particle/sphere position
  const drawBeamMarker = (theta, dirSign, colorHex, labelStr) => {
    const bx = cx + Math.cos(theta) * R_px;
    const by = cy + Math.sin(theta) * R_px;

    if (tel.kin.beta > 0.005) {
      const trailLen = Math.max(0.08, Math.min(Math.PI * 1.4, tel.arcRad));
      ctxA.save();
      ctxA.beginPath();
      if (dirSign > 0) {
        ctxA.arc(cx, cy, R_px, theta - trailLen, theta, false);
      } else {
        ctxA.arc(cx, cy, R_px, theta, theta + trailLen, false);
      }
      ctxA.strokeStyle = colorHex;
      ctxA.lineWidth = 5;
      ctxA.globalAlpha = Math.max(0.25, 1.0 - tel.ringBlend * 0.6);
      ctxA.stroke();
      ctxA.restore();
    }

    // Tangential Synchrotron Radiation Light Cone (~1/gamma)
    if (tel.kin.beta > 0.05) {
      const tx = -dirSign * Math.sin(theta);
      const ty = dirSign * Math.cos(theta);
      const tangAngle = Math.atan2(ty, tx);
      const halfCone = Math.max(0.035, 0.36 / Math.pow(tel.kin.gamma, 0.45));
      const coneLen = Math.min(w * 0.42, 48 + 30 * Math.log10(1 + tel.kin.gamma));

      const grad = ctxA.createRadialGradient(bx, by, 2, bx, by, coneLen);
      grad.addColorStop(0, photonCol.hex);
      grad.addColorStop(0.4, photonCol.hex + "88");
      grad.addColorStop(1, "rgba(0,0,0,0)");

      ctxA.save();
      ctxA.beginPath();
      ctxA.moveTo(bx, by);
      ctxA.arc(bx, by, coneLen, tangAngle - halfCone, tangAngle + halfCone);
      ctxA.closePath();
      ctxA.fillStyle = grad;
      ctxA.fill();
      ctxA.restore();
    }

    ctxA.beginPath();
    ctxA.arc(bx, by, 6.5, 0, TWO_PI);
    ctxA.fillStyle = "#ffffff";
    ctxA.shadowColor = colorHex;
    ctxA.shadowBlur = Q.glow ? 14 : 0;
    ctxA.fill();
    ctxA.shadowBlur = 0;
    ctxA.strokeStyle = colorHex;
    ctxA.lineWidth = 2.5;
    ctxA.stroke();

    ctxA.fillStyle = colorHex;
    ctxA.font = "700 11px monospace";
    ctxA.fillText(labelStr, Math.min(bx + 10, w - ctxA.measureText(labelStr).width - 4), by - 8);
  };

  // The beams: one marker (Acceleration), or beams A and B and the collision point IP1 (Colliding)
  MODE.drawRingBeams({ tel, cx, cy, R_px, thetaDrawA, drawBeamMarker });

  // Center ring telemetry HUD stamp. A line too long for the ring (phones) becomes two; if these are too long as well
  // (low windows) the letters get a little smaller.
  ctxA.font = "600 11px monospace";
  const room = 2 * (R_px - 14); // between the cavities
  const hud = [];
  for (const [color, a, join, b] of [
    ["rgba(148, 163, 184, 0.85)", "R = 4,000 m", " | ", "C = 25,132.74 m"],
    ["#38bdf8", `Sync Band: ${photonCol.band}`, " ", `(εc = ${formatPhotonEnergyEV(tel.eps_c_eV)})`]
  ]) {
    const texts = ctxA.measureText(a + join + b).width <= room ? [a + join + b] : [a, b];
    for (const text of texts) hud.push({ color, text });
  }
  const widest = Math.max(...hud.map(line => ctxA.measureText(line.text).width));
  if (widest > room) ctxA.font = `600 ${Math.max(8, 11 * room / widest)}px monospace`;
  ctxA.textAlign = "center";
  hud.forEach(({ color, text }, i) => {
    ctxA.fillStyle = color;
    ctxA.fillText(text, cx, cy + 1 + 18 * (i - (hud.length - 1) / 2));
  });

  ctxA.restore();
}

// ---- Viewport B: shared state, legends and cached layers ----

let vpBFooterKey = "";

// Title, legend footer and the mode's own buttons around Viewport B (MODE.viewportB).
// The DOM is only written when a value actually changes.
function updateViewportBChrome(viewKey) {
  setText(byId("titleVpB"), MODE.viewportB.titles[viewKey]);

  const footer = byId("vpBGuideFooter");
  if (footer && vpBFooterKey !== viewKey) {
    footer.innerHTML = MODE.viewportB.footers[viewKey];
    vpBFooterKey = viewKey;
  }

  MODE.viewportB.updateButtons(viewKey); // Colliding: Replay Impact; Acceleration: the transmutation pill
}

// Viewport B thermal backdrop (beam / material modes and the pre-collision ramp)
function paintThermalBackground(ctx, dpr, w, h, tr, tg, tb) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  const cx = w * 0.5, cy = h * 0.5;

  // SOFTENED DARK-BLUE-TO-WARM-RED THERMAL GRADIENT BACKGROUND (CAPPED AT 0.68 OPACITY OVER #090d16)
  ctx.fillStyle = "#090d16";
  ctx.fillRect(0, 0, w, h);
  const bgGrad = ctx.createRadialGradient(cx, cy, 15, cx, cy, Math.max(w, h) * 0.72);
  bgGrad.addColorStop(0, `rgba(${tr},${tg},${tb},0.68)`);
  bgGrad.addColorStop(0.62, `rgba(${Math.round(tr*0.55)},${Math.round(tg*0.55)},${Math.round(tb*0.65)},0.42)`);
  bgGrad.addColorStop(1, "rgba(9, 13, 22, 0.95)");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Horizontal reference orbit line
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(0, cy);
  ctx.lineTo(w, cy);
  ctx.stroke();
  ctx.setLineDash([]);
}

// The thermal colour changes nearly every frame while the beam heats up and is constant
// otherwise: paint it directly while it changes and switch to a cached copy once it settles.
// Either way the background is drawn at the frame's own save level and leaves the dpr transform
// set, exactly like the original code.
let thermalBgPrevKey = "";
function drawThermalBackground(dpr, w, h, tr, tg, tb) {
  const key = `${canvasB.width}x${canvasB.height}|${dpr}|${tr},${tg},${tb}`;
  const settled = key === thermalBgPrevKey;
  thermalBgPrevKey = key;
  if (settled) {
    ctxB.setTransform(1, 0, 0, 1, 0, 0);
    ctxB.drawImage(getStaticLayer("thermalB", canvasB, key, ctx => paintThermalBackground(ctx, dpr, w, h, tr, tg, tb)), 0, 0);
    ctxB.scale(dpr, dpr);
    primeFillStateAfterGradient();
  } else {
    paintThermalBackground(ctxB, dpr, w, h, tr, tg, tb);
  }
}

// Chromium keeps gradient-related paint state (dithering) on the current save level's fill once a
// gradient has been used to fill, and that state changes how later shadows are rasterized: the
// debris-shard and ramp-beam glows render with a dark rim without it. The original always filled
// the gradient background directly before those draws, so after the cached copy one invisible
// gradient fill (a single pixel at zero alpha, a no-op in every browser) restores the same state.
let fillPrimerGradient = null;
function primeFillStateAfterGradient() {
  if (!fillPrimerGradient) {
    fillPrimerGradient = ctxB.createLinearGradient(0, 0, 1, 0);
    fillPrimerGradient.addColorStop(0, "rgba(0, 0, 0, 0)");
    fillPrimerGradient.addColorStop(1, "rgba(0, 0, 0, 0)");
  }
  ctxB.globalAlpha = 0;
  ctxB.fillStyle = fillPrimerGradient;
  ctxB.fillRect(0, 0, 1, 1);
  ctxB.globalAlpha = 1;
}

function drawViewportB(tel, dt) {
  const dpr = renderPixelRatio();
  const w = canvasB.width / dpr;
  const h = canvasB.height / dpr;

  const cx = w * 0.5, cy = h * 0.5;

  // Title, legend and the mode's buttons around Viewport B
  updateViewportBChrome(MODE.viewportB.view());

  ctxB.save();
  ctxB.setTransform(1, 0, 0, 1, 0, 0);

  // The mode's own view (Acceleration: the comoving beam or material sphere; Colliding: the ramp, then the detector)
  MODE.drawViewportB(tel, dt, { dpr, w, h, cx, cy });

  ctxB.restore();
}
