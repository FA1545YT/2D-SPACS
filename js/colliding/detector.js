// =============================================================================
// COLLIDING MODE — DRAWING: BEAMS A & B ON THE RING, THE PRE-COLLISION RAMP AND THE 4-LAYER DETECTOR
// =============================================================================
// After a collision Viewport B shows the detector cross-section; tapping a track opens its card.
// Viewport A: beams A and B and the collision point IP1 (MODE.drawRingBeams)
function drawCollidingRingBeams({ tel, cx, cy, R_px, thetaDrawA, drawBeamMarker }) {
  const spA = getSpeciesById(state.projAId);
  const spB = getSpeciesById(state.projBId);
  // Draw Top Interaction Point IP1 crosshairs
  const ipX = cx, ipY = cy - R_px;
  ctxA.strokeStyle = "#f43f5e";
  ctxA.lineWidth = 1.5;
  ctxA.beginPath();
  ctxA.arc(ipX, ipY, 12, 0, TWO_PI);
  ctxA.stroke();
  ctxA.fillStyle = "#fb7185";
  ctxA.font = "700 10.5px monospace";
  ctxA.fillText("IP1 (COLLISION VERTEX)", ipX - 64, Math.max(10, ipY - 18));

  if (state.collidePhase === "PHASE_1_RAMP") {
    drawBeamMarker(thetaDrawA, 1, "#38bdf8", `A: ${spA.symbol}`);
    const thetaDrawB = state.colliderGeo === "FIXED_TARGET"
      ? -Math.PI * 0.5
      : (state.thetaB - state.thetaSlip) % TWO_PI;
    drawBeamMarker(thetaDrawB, state.colliderGeo === "FIXED_TARGET" ? 0 : -1, "#f472b6", `B: ${spB.symbol}`);
  } else {
    // Phase 3: Expanding thermal shockwave at IP1
    const tPost = state.collisionTimePost;
    const shockR = 10 + (tPost * 65) % 95;
    const alpha = Math.max(0.0, 1.0 - ((tPost * 65) % 95) / 95);
    const [tr, tg, tb] = tel.thermalRGB;
    ctxA.beginPath();
    ctxA.arc(ipX, ipY, shockR, 0, TWO_PI);
    ctxA.strokeStyle = `rgba(${tr},${tg},${tb},${alpha.toFixed(2)})`;
    ctxA.lineWidth = 4;
    ctxA.stroke();

    ctxA.beginPath();
    ctxA.arc(ipX, ipY, 10, 0, TWO_PI);
    ctxA.fillStyle = `rgb(${tr},${tg},${tb})`;
    ctxA.fill();
  }
}

// Viewport B's titles and legends (MODE.viewportB)
const COLLIDING_VPB_FOOTERS = {
  detector: `
          <div class="vp-legend-items">
            <span><i class="vp-dot" style="background:#38bdf8;"></i><b style="color:#38bdf8;">+q Track</b> (CW)</span>
            <span><i class="vp-dot" style="background:#f472b6;"></i><b style="color:#f472b6;">−q Track</b> (CCW)</span>
            <span><i class="vp-dot" style="background:#34d399;"></i><b style="color:#34d399;">Neutral Ray</b> (Dashed)</span>
            <span><i class="vp-dot" style="background:#fde047;"></i><b style="color:#fde047;">ECAL</b></span>
            <span><i class="vp-dot" style="background:#fb923c;"></i><b style="color:#fb923c;">HCAL</b></span>
            <span><i class="vp-dot" style="background:#c084fc;"></i><b style="color:#c084fc;">Muon S-Curve</b></span>
          </div>
          <span style="color:#38bdf8;font-weight:700;">💡 Tap any track or detector ring to inspect</span>
        `,
  ramp: `
          <div class="vp-legend-items">
            <span><i class="vp-dot" style="background:#38bdf8;"></i><b style="color:#38bdf8;">Beam A (CW ↻)</b></span>
            <span><i class="vp-dot" style="background:#f472b6;"></i><b style="color:#f472b6;">Beam B (CCW ↺ / IP1)</b></span>
            <span><i class="vp-dot" style="background:#fb7185;"></i><b style="color:#fb7185;">Thermal Background:</b> 300 K (#0a1652) → Peak (#ff2010)</span>
          </div>
          <span style="color:#fbbf24;font-weight:700;">⚡ Ramping toward target collision speed</span>
        `,
};
const COLLIDING_VPB_TITLES = {
  detector: "VIEWPORT B — 4-Layer Detector Cross-Section (Tap Track or Ring)",
  ramp: "VIEWPORT B — Pre-Collision Beam Ramp & Thermal Map",
};

// True while Viewport B shows the detector after a collision
function detectorViewActive() {
  return state.collidePhase === "PHASE_3_DETECTOR" && Boolean(state.lastCollisionEvent);
}

// The Replay Impact button over the detector view
function updateCollidingViewportBButtons(viewKey) {
  setHidden(byId("btnReplayImpact"), viewKey !== "detector");
  updateExportButtonVisibility(); // the collision picture
}

const DETECTOR_LAYERS = [
  { rIn: DETECTOR_RADII_M.solenoidOut, rOut: DETECTOR_RADII_M.muonOut, fill:"rgba(168,85,247,0.07)", stroke:"#a855f7", label:"4. Outer Muon Chambers (-2.0 T)", short:"4. Muon Chambers" },
  { rIn: DETECTOR_RADII_M.hcalOut, rOut: DETECTOR_RADII_M.solenoidOut, fill:"rgba(148,163,184,0.14)", stroke:"#94a3b8", label:"3.8 T Solenoid Coil", short:"3.8 T Solenoid" },
  { rIn: DETECTOR_RADII_M.hcalIn, rOut: DETECTOR_RADII_M.hcalOut, fill:"rgba(249,115,22,0.09)", stroke:"#f97316", label:"3. Hadron Calorimeter (HCAL)", short:"3. HCAL", beside: 0.7 },
  { rIn: DETECTOR_RADII_M.ecalIn, rOut: DETECTOR_RADII_M.ecalOut, fill:"rgba(34,197,94,0.10)", stroke:"#22c55e", label:"2. EM Calorimeter (ECAL)", short:"2. ECAL", beside: 0.7 },
  { rIn: DETECTOR_RADII_M.beampipe, rOut: DETECTOR_RADII_M.tracker, fill:"rgba(56,189,248,0.06)", stroke:"#38bdf8", label:"1. Inner Vertex Tracker (+3.8 T)", short:"1. Tracker", beside: 0.35 }
];

// Viewport B detector background: the 4 cylindrical layers + solenoid with their labels
function paintDetectorLayer(ctx, dpr, w, h, pxPerM) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  const cx = w * 0.5, cy = h * 0.5;
  ctx.fillStyle = "#050811";
  ctx.fillRect(0, 0, w, h);

  for (const L of DETECTOR_LAYERS) {
    ctx.beginPath();
    ctx.arc(cx, cy, L.rOut * pxPerM, 0, TWO_PI);
    ctx.fillStyle = L.fill;
    ctx.fill();
    ctx.strokeStyle = L.stroke;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // The names stand at the top of their rings. Where they do not fit (phones) short ones are used, and those of the
  // three inner rings go beside the coil, clear of the tracks: a line leads to each ring (beside: how high it starts)
  ctx.font = "600 10px monospace";
  const fits = DETECTOR_LAYERS.every(L => cx + 6 + ctx.measureText(L.label).width <= w - 4);
  const xBeside = cx + DETECTOR_RADII_M.solenoidOut * pxPerM + 8;
  let yBeside = -Infinity;
  for (const L of DETECTOR_LAYERS) {
    const r = L.rOut * pxPerM;
    ctx.fillStyle = L.stroke;
    if (fits || !L.beside) {
      ctx.fillText(fits ? L.label : L.short, cx + 6, cy - r + 12);
      continue;
    }
    yBeside = Math.max(yBeside + 12, -L.beside * r);
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sqrt(Math.max(0, r * r - yBeside * yBeside)), cy + yBeside);
    ctx.lineTo(xBeside - 3, cy + yBeside);
    ctx.strokeStyle = L.stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1.0;
    ctx.fillText(L.short, xBeside, cy + yBeside + 3.5);
  }
}

// Detector track geometry depends only on the collision event and the drawing scale, so it is
// solved once per event/size instead of every frame.
const detectorTrackCache = { ev: null, pxPerM: NaN, tracks: [] };
function buildEventTracks(ev, pxPerM) {
  const tracks = [];
  for (let idx = 0; idx < ev.createdList.length; idx++) {
    const item = ev.createdList[idx];
    const trk = buildDetectorTrack(item, item.def, pxPerM);
    if (trk.type === "INVISIBLE") continue;
    tracks.push({ idx, def: item.def, particle: item, trk });
  }
  return tracks;
}
function getDetectorTracks(ev, pxPerM) {
  if (detectorTrackCache.ev !== ev || detectorTrackCache.pxPerM !== pxPerM) {
    detectorTrackCache.ev = ev;
    detectorTrackCache.pxPerM = pxPerM;
    detectorTrackCache.tracks = buildEventTracks(ev, pxPerM);
  }
  return detectorTrackCache.tracks;
}

// Geometry of the last drawn detector frame, used by the tap handler for hit-testing
let detectorView = null;

// Sample points along a drawn track (and its calorimeter tower) for tap hit-testing.
// Mirrors the geometry drawViewportB uses for the same animation progress.
function detectorTrackHitPoints(trk, view) {
  const pts = [];
  if (!view) return pts;
  const { cx, cy, pxPerM, animProg } = view;
  if (trk.type === "NEUTRAL_RAY" || trk.type === "CHARGED_STRAIGHT_STIFF") {
    const xEnd = cx + trk.x1_m * pxPerM * animProg;
    const yEnd = cy - trk.y1_m * pxPerM * animProg;
    for (let s = 1; s <= 10; s++) {
      const f = s / 10;
      pts.push({ x: cx + (xEnd - cx) * f, y: cy + (yEnd - cy) * f });
    }
  } else if (trk.type === "CHARGED_ARC" || trk.type === "CHARGED_CURLER") {
    const arcEnd = trk.canvasStart + (trk.canvasEnd - trk.canvasStart) * animProg;
    const acx = cx + trk.xc * pxPerM;
    const acy = cy - trk.yc * pxPerM;
    const ar = trk.r * pxPerM;
    for (let s = 1; s <= 12; s++) {
      const ang = trk.canvasStart + (arcEnd - trk.canvasStart) * (s / 12);
      pts.push({ x: acx + ar * Math.cos(ang), y: acy + ar * Math.sin(ang) });
    }
  } else if (trk.type === "MUON_SCURVE") {
    for (const arc of [trk.inner, trk.outer]) {
      const acx = cx + arc.xc * pxPerM, acy = cy - arc.yc * pxPerM, ar = arc.r * pxPerM;
      for (let s = 1; s <= 7; s++) {
        const ang = arc.canvasStart + (arc.canvasEnd - arc.canvasStart) * (s / 7);
        pts.push({ x: acx + ar * Math.cos(ang), y: acy + ar * Math.sin(ang) });
      }
    }
  }
  if (animProg >= 0.85 && (trk.calLayer === "ECAL" || trk.calLayer === "HCAL")) {
    const rBase = trk.calLayer === "ECAL" ? DETECTOR_RADII_M.ecalIn : DETECTOR_RADII_M.hcalIn;
    const rTop = rBase + (trk.calLayer === "ECAL" ? 0.42 : 0.95);
    const phi = -trk.hitPhi;
    pts.push({
      x: cx + ((rBase + rTop) * 0.5 * pxPerM) * Math.cos(phi),
      y: cy + ((rBase + rTop) * 0.5 * pxPerM) * Math.sin(phi)
    });
  }
  return pts;
}

const DASH_NEUTRAL_RAY = [5, 5];

// The collision on the detector, in CSS pixels: the vertex fireball (dark blue #0a1652 to bright red #ff2010 with
// the temperature), every track (curved arcs for charged particles, dashed lines for neutral ones, S-curves for
// muons) and the calorimeter towers. Used by the live Viewport B and by the collision picture of the export.
function drawDetectorEvent(ctx, tracks, { cx, cy, pxPerM, animProg, fireballRad, fireballRGB, highlightIdx = -1, glow = true }) {
  const [tr, tg, tb] = fireballRGB;
  const fbGrad = ctx.createRadialGradient(cx, cy, 1, cx, cy, fireballRad);
  fbGrad.addColorStop(0, "#ffffff");
  fbGrad.addColorStop(0.35, `rgb(${tr},${tg},${tb})`);
  fbGrad.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
  ctx.beginPath();
  ctx.arc(cx, cy, fireballRad, 0, TWO_PI);
  ctx.fillStyle = fbGrad;
  ctx.fill();

  for (const rt of tracks) {
    const trk = rt.trk;
    const isHighlighted = rt.idx === highlightIdx;

    if (trk.type === "NEUTRAL_RAY") {
      const xEnd = cx + trk.x1_m * pxPerM * animProg;
      const yEnd = cy - trk.y1_m * pxPerM * animProg;
      ctx.save();
      ctx.setLineDash(DASH_NEUTRAL_RAY);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(xEnd, yEnd);
      ctx.strokeStyle = isHighlighted ? "#ffffff" : (trk.calLayer === "ECAL" ? "#fef08a" : "#fb923c");
      ctx.lineWidth = isHighlighted ? 3.5 : 1.7;
      ctx.stroke();
      ctx.restore();
    } else if (trk.type === "CHARGED_STRAIGHT_STIFF") {
      const xEnd = cx + trk.x1_m * pxPerM * animProg;
      const yEnd = cy - trk.y1_m * pxPerM * animProg;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(xEnd, yEnd);
      ctx.strokeStyle = isHighlighted ? "#ffffff" : (trk.isGoldFusion ? "#fde047" : (trk.charge_e > 0 ? "#38bdf8" : "#f472b6"));
      ctx.lineWidth = isHighlighted ? 4.0 : (trk.isGoldFusion ? 3.5 : 2.1);
      ctx.stroke();
    } else if (trk.type === "CHARGED_ARC" || trk.type === "CHARGED_CURLER") {
      const arcEnd = trk.canvasStart + (trk.canvasEnd - trk.canvasStart) * animProg;
      const acx = cx + trk.xc * pxPerM;
      const acy = cy - trk.yc * pxPerM;
      const ar = trk.r * pxPerM;
      ctx.save();
      if (trk.isGoldFusion) {
        ctx.shadowColor = "#f59e0b";
        ctx.shadowBlur = glow ? 12 : 0;
      }
      ctx.beginPath();
      ctx.arc(acx, acy, ar, trk.canvasStart, arcEnd, trk.ccw);
      ctx.strokeStyle = isHighlighted ? "#ffffff" : (trk.isGoldFusion ? "#fde047" : (trk.charge_e > 0 ? "#38bdf8" : "#f472b6"));
      ctx.lineWidth = isHighlighted ? 4.0 : (trk.isGoldFusion ? 3.6 : 2.1);
      ctx.stroke();
      ctx.restore();
    } else if (trk.type === "MUON_SCURVE") {
      const acx1 = cx + trk.inner.xc * pxPerM, acy1 = cy - trk.inner.yc * pxPerM, ar1 = trk.inner.r * pxPerM;
      const acx2 = cx + trk.outer.xc * pxPerM, acy2 = cy - trk.outer.yc * pxPerM, ar2 = trk.outer.r * pxPerM;
      ctx.beginPath();
      ctx.arc(acx1, acy1, ar1, trk.inner.canvasStart, trk.inner.canvasEnd, trk.inner.ccw);
      ctx.strokeStyle = isHighlighted ? "#ffffff" : "#c084fc";
      ctx.lineWidth = isHighlighted ? 4.0 : 2.3;
      ctx.stroke();
      if (animProg > 0.5) {
        ctx.beginPath();
        ctx.arc(acx2, acy2, ar2, trk.outer.canvasStart, trk.outer.canvasEnd, trk.outer.ccw);
        ctx.strokeStyle = isHighlighted ? "#ffffff" : "#e879f9";
        ctx.lineWidth = isHighlighted ? 4.0 : 2.3;
        ctx.stroke();
      }
    }

    // Calorimeter energy tower flash
    if (animProg >= 0.85 && (trk.calLayer === "ECAL" || trk.calLayer === "HCAL")) {
      const rBase = trk.calLayer === "ECAL" ? DETECTOR_RADII_M.ecalIn : DETECTOR_RADII_M.hcalIn;
      const rTop = rBase + (trk.calLayer === "ECAL" ? 0.42 : 0.95);
      const phi = -trk.hitPhi;
      const dPhi = 0.045;
      ctx.beginPath();
      ctx.arc(cx, cy, rTop * pxPerM, phi - dPhi, phi + dPhi);
      ctx.arc(cx, cy, rBase * pxPerM, phi + dPhi, phi - dPhi, true);
      ctx.closePath();
      ctx.fillStyle = trk.calLayer === "ECAL" ? "rgba(250, 204, 21, 0.82)" : "rgba(244, 63, 94, 0.78)";
      ctx.fill();
    }
  }
}

// Viewport B (MODE.drawViewportB): the beams approaching IP1 on the thermal map, then the detector
function drawCollidingViewportB(tel, dt, { dpr, w, h, cx, cy }) {
  const [tr, tg, tb] = tel.thermalRGB;

  // CASE 1: COLLIDING MODE PHASE 3 — 4-LAYER CYLINDRICAL CMS DETECTOR CROSS-SECTION
  if (detectorViewActive()) {
    const maxR_px = Math.max(60, Math.min(w, h) * 0.44);
    const pxPerM = maxR_px / DETECTOR_RADII_M.muonOut;

    ctxB.drawImage(getStaticLayer("detectorB", canvasB, `${dpr}`, ctx => paintDetectorLayer(ctx, dpr, w, h, pxPerM)), 0, 0);
    ctxB.scale(dpr, dpr);

    // The event: vertex fireball, tracks and calorimeter towers (drawDetectorEvent, shared with the export)
    const ev = state.lastCollisionEvent;
    const animProg = Math.min(1.0, state.collisionTimePost / 0.45);
    const tracks = getDetectorTracks(ev, pxPerM);
    state.renderedDetectorTracks = tracks;
    detectorView = { cx, cy, pxPerM, animProg };
    drawDetectorEvent(ctxB, tracks, {
      cx, cy, pxPerM, animProg,
      fireballRad: Math.min(maxR_px * 0.26, 12 + state.collisionTimePost * 28),
      fireballRGB: [tr, tg, tb],
      highlightIdx: state.highlightedTrackIdx,
      glow: Q.glow
    });

    // 0.35-Second Collision Impact Flash & Shockwave Ring over the 4-layer detector diagram
    const detectorTime = state.collisionTimePost;
    if (detectorTime < 0.35) {
      const flashAlpha = Math.pow(1.0 - detectorTime / 0.35, 1.6) * (reducedMotionQuery?.matches ? 0.3 : 1.0);
      const glowRadius = 140.0 * (0.4 + detectorTime * 2.5);
      ctxB.save();
      const impactGrad = ctxB.createRadialGradient(cx, cy, 1, cx, cy, glowRadius);
      impactGrad.addColorStop(0, `rgba(255, 252, 230, ${flashAlpha.toFixed(3)})`);
      impactGrad.addColorStop(0.45, `rgba(56, 189, 248, ${(flashAlpha * 0.4).toFixed(3)})`);
      impactGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctxB.fillStyle = impactGrad;
      ctxB.beginPath();
      ctxB.arc(cx, cy, glowRadius, 0, TWO_PI);
      ctxB.fill();

      ctxB.beginPath();
      ctxB.arc(cx, cy, detectorTime * 850.0, 0, TWO_PI);
      ctxB.strokeStyle = `rgba(253, 224, 71, ${(flashAlpha * 0.85).toFixed(3)})`;
      ctxB.lineWidth = Math.max(0.5, 3.0 * flashAlpha);
      ctxB.stroke();
      ctxB.globalAlpha = 1.0;
      ctxB.restore();
    }

    return;
  }

  // CASE 2: SOFTENED DARK-BLUE-TO-WARM-RED THERMAL GRADIENT BACKGROUND + REFERENCE ORBIT LINE
  drawThermalBackground(dpr, w, h, tr, tg, tb);

  // COLLIDING MODE PHASE 1: COUNTER-PROPAGATING BEAMS APPROACHING ON THERMAL MAP
  const spA = getSpeciesById(state.projAId);
  const spB = getSpeciesById(state.projBId);
  const etaT = Math.max(0.01, sliderToTargetEta(state.goalSpeedSlider));
  const prog = Math.min(0.92, state.eta / etaT);
  const xA = w * (0.14 + 0.32 * prog);
  const xB = state.colliderGeo === "FIXED_TARGET" ? cx : w * (0.86 - 0.32 * prog);

  ctxB.beginPath();
  ctxB.arc(xA, cy, 16, 0, TWO_PI);
  ctxB.fillStyle = "#38bdf8";
  ctxB.shadowColor = "#38bdf8";
  ctxB.shadowBlur = Q.glow ? 18 : 0;
  ctxB.fill();
  ctxB.shadowBlur = 0;
  ctxB.fillStyle = "#ffffff";
  ctxB.font = "700 11.5px monospace";
  ctxB.textAlign = "center";
  ctxB.fillText(`Beam A: ${spA.symbol} →`, xA, cy - 24);

  ctxB.beginPath();
  ctxB.arc(xB, cy, 16, 0, TWO_PI);
  ctxB.fillStyle = "#f472b6";
  ctxB.shadowColor = "#f472b6";
  ctxB.shadowBlur = Q.glow ? 18 : 0;
  ctxB.fill();
  ctxB.shadowBlur = 0;
  ctxB.fillStyle = "#ffffff";
  ctxB.fillText(state.colliderGeo === "FIXED_TARGET" ? `Target B: ${spB.symbol} (IP1)` : `← Beam B: ${spB.symbol}`, xB, cy + 32);
}

// =============================================================================
// THE COLLISION AS A PICTURE (⬇ Export → 💥 Download Collision, and Send Files to My Telegram Chat)
// =============================================================================
// The detector view of the collision on screen, drawn afresh at a fixed size whatever the screen and the graphics
// quality: every track complete, no tapped track highlighted, the fireball in its colour on screen; around it the
// reaction, √s, the particles made, the decays at the vertex and the beam remnants.
function collisionReportAvailable() {
  return detectorViewActive() && state.lastCollisionEvent.multiplicity > 0;
}

function collisionReportSummary() {
  const ev = state.lastCollisionEvent;
  return `${ev.spA.symbol} + ${ev.spB.symbol} · √s ${formatEnergyMeV(ev.sqrt_s_MeV)} · ${ev.multiplicity} tracks`;
}

// Words into lines no wider than maxW (measured with ctx.font)
function wrapReportText(ctx, text, maxW) {
  const lines = [];
  let line = "";
  for (const word of String(text).split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxW) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Coloured pieces of text flowed into lines: [[{ text, color, x }, …], …]
function flowReportPieces(ctx, pieces, maxW, gap) {
  const lines = [[]];
  let x = 0;
  for (const piece of pieces) {
    const w = ctx.measureText(piece.text).width;
    if (x > 0 && x + gap + w > maxW) {
      lines.push([]);
      x = 0;
    }
    const at = x === 0 ? 0 : x + gap;
    lines[lines.length - 1].push({ ...piece, x: at });
    x = at + w;
  }
  return lines.filter(l => l.length);
}

function renderCollisionReportCanvas() {
  const ev = state.lastCollisionEvent;
  const W = 1200, M = 28, PAD = 18;
  const S = 2;                     // drawn at twice the units of the live view
  const D = W - 2 * M;             // the detector: a 1144-pixel square
  const innerW = W - 2 * M - 2 * PAD;
  const FONT_TITLE = "800 22px monospace";
  const FONT_BODY = "600 15px monospace";
  const FONT_SMALL = "600 13.5px monospace";
  const LH_BODY = 23, LH_SMALL = 21;
  const measure = document.createElement("canvas").getContext("2d");

  // ---- The text, measured first so the picture is as tall as it needs to be
  const geo = humanizeCodeText(ev.geometry);
  const gammaText = ev.beamGamma >= 1e4 ? ev.beamGamma.toExponential(2) : ev.beamGamma.toFixed(2);
  const energyBits = [`√s = ${formatEnergyMeV(ev.sqrt_s_MeV)}`];
  if (ev.sqrt_s_NN_MeV) energyBits.push(`√s_NN = ${formatEnergyMeV(ev.sqrt_s_NN_MeV)} per nucleon pair`);
  if (typeof ev.ePerU_MeV === "number") energyBits.push(`${ev.ePerU_MeV.toFixed(2)} MeV per nucleon`);
  energyBits.push(`Q = ${formatEnergyMeV(ev.Q_cm_MeV)}`);
  measure.font = FONT_BODY;
  const header = [
    { lines: [`${ev.spA.symbol} + ${ev.spB.symbol}   ·   ${geo}   ·   beam γ = ${gammaText}`], color: "#f1f5f9", font: FONT_BODY, lh: LH_BODY },
    { lines: wrapReportText(measure, energyBits.join("   ·   "), innerW), color: "#fbbf24", font: FONT_BODY, lh: LH_BODY },
    { lines: wrapReportText(measure, `Reaction: ${ev.reaction}`, innerW), color: "#34d399", font: FONT_BODY, lh: LH_BODY },
    { lines: wrapReportText(measure, `Process: ${humanizeCodeText(ev.mechanism)}   ·   ${humanizeCodeText(ev.family)}   ·   peak temperature ${ev.T_peak_K.toExponential(2)} K`, innerW), color: "#94a3b8", font: FONT_BODY, lh: LH_BODY }
  ];
  const headerH = PAD + 30 + header.reduce((h, b) => h + b.lines.length * b.lh, 0) + PAD - 6;

  // The legend under the detector: what each kind of line means
  const legend = [
    { color: "#38bdf8", text: "positive charge" },
    { color: "#f472b6", text: "negative charge" },
    { color: "#fef08a", text: "photons (ECAL)", dashed: true },
    { color: "#fb923c", text: "neutral hadrons (HCAL)", dashed: true },
    { color: "#c084fc", text: "muons" },
    { color: "#fde047", text: "fusion product" }
  ];
  measure.font = FONT_SMALL;
  const legendLines = flowReportPieces(measure, legend.map(l => ({ ...l, text: `      ${l.text}` })), innerW, 26);
  const legendH = legendLines.length * LH_SMALL + 14;

  // Particles made, each kind once with its count; those that escape unseen (neutrinos) marked
  const counts = new Map();
  for (const item of ev.createdList) counts.set(item.id, (counts.get(item.id) || 0) + 1);
  const particlePieces = [...counts].map(([id, n]) => {
    const d = CREATED_PARTICLES[id] || ev.createdList.find(c => c.id === id).def;
    const unseen = d.layer === "ESCAPES_MISSING_ET";
    return { text: `${n}× ${formatCleanSymbol(d.symbol)} ${d.name}${unseen ? " (escapes unseen)" : ""}`, color: unseen ? "#64748b" : getSymbolColorHex(id, d) };
  });
  const decayGroups = new Map();
  for (const p of ev.promptParentLog) {
    const g = decayGroups.get(p.text);
    if (g) g.n++;
    else decayGroups.set(p.text, { parentId: p.parentId, text: p.text, n: 1 });
  }
  const decayPieces = [...decayGroups.values()].map(g => ({
    text: `${g.n > 1 ? `${g.n}× ` : ""}${g.text}`,
    color: RARE_GOLD_IDS.has(g.parentId) ? "#fde047" : "#cbd5e1"
  }));
  measure.font = FONT_BODY;
  const particleLines = flowReportPieces(measure, particlePieces, innerW, 30);
  const decayLines = flowReportPieces(measure, decayPieces, innerW, 30);
  const rem = ev.remnant;
  const signed = v => (v > 0 ? `+${INT_FMT.format(v)}` : v < 0 ? `−${INT_FMT.format(-v)}` : "0");
  const remnantLines = rem
    ? wrapReportText(measure, `Beam remnants (fly on down the beam pipe, not drawn): charge ${signed(rem.charge)}, baryon number ${INT_FMT.format(rem.baryon)}, energy ${formatEnergyMeV(rem.energy_MeV)}`, innerW)
    : [];
  const sectionHead = 30;
  let listH = PAD + sectionHead + particleLines.length * LH_BODY;
  if (decayLines.length) listH += 12 + sectionHead + decayLines.length * LH_BODY;
  if (remnantLines.length) listH += 12 + remnantLines.length * LH_BODY;
  listH += PAD - 4;

  const footerH = 40;
  const H = M + headerH + 16 + D + legendH + 12 + listH + footerH;

  // ---- Drawing
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = Math.ceil(H);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#060a12";
  ctx.fillRect(0, 0, W, canvas.height);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  const card = (y, h, stroke) => {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(M, y, W - 2 * M, h);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(M, y, W - 2 * M, h);
  };

  // Header
  let y = M;
  card(y, headerH, "#38bdf8");
  ctx.fillStyle = "#38bdf8";
  ctx.font = FONT_TITLE;
  ctx.fillText("2D SPACS — COLLISION EVENT · DETECTOR VIEW (VIEWPORT B)", M + PAD, y + PAD + 18);
  let ty = y + PAD + 30 + 16;
  for (const block of header) {
    ctx.font = block.font;
    ctx.fillStyle = block.color;
    for (const line of block.lines) {
      ctx.fillText(line, M + PAD, ty);
      ty += block.lh;
    }
  }
  y += headerH + 16;

  // The detector, drawn on its own canvas at S× the live view's units
  const det = document.createElement("canvas");
  det.width = D;
  det.height = D;
  const dctx = det.getContext("2d");
  const w = D / S, h = D / S;
  const maxR_px = Math.min(w, h) * 0.44;
  const pxPerM = maxR_px / DETECTOR_RADII_M.muonOut;
  paintDetectorLayer(dctx, S, w, h, pxPerM); // leaves the canvas scaled by S
  const temperature = collidingSystemTemperature(); // the fireball as it is now, cooling after the impact
  drawDetectorEvent(dctx, buildEventTracks(ev, pxPerM), {
    cx: w / 2, cy: h / 2, pxPerM, animProg: 1.0,
    fireballRad: maxR_px * 0.26,
    fireballRGB: thermalIndexToRGB(temperature ? temperature.thermalIdx : 1.0),
    glow: true
  });
  // The layers' names once more, over the tracks, with a dark outline so they stay readable
  dctx.font = "600 10px monospace";
  dctx.lineJoin = "round";
  for (const L of DETECTOR_LAYERS) {
    const lx = w / 2 + 6, lyName = h / 2 - L.rOut * pxPerM + 12;
    dctx.strokeStyle = "rgba(5, 8, 17, 0.9)";
    dctx.lineWidth = 3;
    dctx.strokeText(L.label, lx, lyName);
    dctx.fillStyle = L.stroke;
    dctx.fillText(L.label, lx, lyName);
  }
  ctx.drawImage(det, M, y);
  ctx.strokeStyle = "#1e2f52";
  ctx.lineWidth = 2;
  ctx.strokeRect(M, y, D, D);
  y += D + 14;

  // Legend
  ctx.font = FONT_SMALL;
  for (const line of legendLines) {
    for (const piece of line) {
      const x = M + PAD + piece.x;
      ctx.save();
      ctx.strokeStyle = piece.color;
      ctx.lineWidth = 3;
      if (piece.dashed) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(x, y + 9);
      ctx.lineTo(x + 34, y + 9);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(piece.text, x, y + 14);
    }
    y += LH_SMALL;
  }
  y += 12;

  // Particles, decays, remnants
  card(y, listH, "#1e2f52");
  let ly = y + PAD + 16;
  const heading = text => {
    ctx.fillStyle = "#fde047";
    ctx.font = "700 14px monospace";
    ctx.fillText(text, M + PAD, ly);
    ly += sectionHead;
  };
  const drawPieces = lines => {
    ctx.font = FONT_BODY;
    for (const line of lines) {
      for (const piece of line) {
        ctx.fillStyle = piece.color;
        ctx.fillText(piece.text, M + PAD + piece.x, ly);
      }
      ly += LH_BODY;
    }
  };
  heading(`PARTICLES MADE: ${ev.createdList.length} (${ev.multiplicity} leave tracks)`);
  drawPieces(particleLines);
  if (decayLines.length) {
    ly += 12;
    heading(ev.fusedSummary ? "FUSION" : "DECAYS AT THE VERTEX");
    drawPieces(decayLines);
  }
  if (remnantLines.length) {
    ly += 12;
    ctx.font = FONT_BODY;
    ctx.fillStyle = "#94a3b8";
    for (const line of remnantLines) {
      ctx.fillText(line, M + PAD, ly);
      ly += LH_BODY;
    }
  }
  y += listH;

  // Footer
  ctx.fillStyle = "#64748b";
  ctx.font = "600 12.5px monospace";
  ctx.fillText(`2D SPACS · Colliding Mode · ${new Date().toLocaleString()}`, M, y + 26);
  return canvas;
}

// Tapping the detector view: a track opens its card, a detector ring its explanation
function wireDetectorTaps() {
  // Interactive Canvas Tapping on Viewport B (only in the detector view)
  const canvasInspect = document.getElementById("canvasB");
  canvasInspect.addEventListener("click", e => {
    if (!detectorViewActive()) return;

    const rect = canvasInspect.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const w = rect.width, h = rect.height;
    const cx = w * 0.5, cy = h * 0.5;

    // 1. Check if tap is within 14 px of any rendered particle track or calorimeter block
    //    (sample points are generated here, on demand, from the geometry of the last drawn frame)
    let bestIdx = -1;
    let bestDist = 14.0;
    for (let i = 0; i < state.renderedDetectorTracks.length; i++) {
      const pts = detectorTrackHitPoints(state.renderedDetectorTracks[i].trk, detectorView);
      for (const pt of pts) {
        const d = Math.hypot(clickX - pt.x, clickY - pt.y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
    }

    if (bestIdx !== -1) {
      const hit = state.renderedDetectorTracks[bestIdx];
      // Highlight by the particle's index in createdList (the drawing loop's index; invisible
      // neutrinos are skipped in renderedDetectorTracks, so the list position can differ).
      state.highlightedTrackIdx = hit.idx;
      requestRender();
      haptic("impact", "light");
      openTrackInspectionModal(hit);
      return;
    }

    // 2. Otherwise inspect whichever detector ring zone was tapped
    state.highlightedTrackIdx = -1;
    const distPx = Math.hypot(clickX - cx, clickY - cy);
    const maxR_px = Math.max(60, Math.min(w, h) * 0.44);
    const pxPerM = maxR_px / DETECTOR_RADII_M.muonOut;
    const rMeters = distPx / pxPerM;

    if (rMeters <= 0.32) {
      openScienceHelpModal("det_fireball");
    } else if (rMeters <= 1.22) {
      openScienceHelpModal("det_tracker");
    } else if (rMeters <= 1.76) {
      openScienceHelpModal("det_ecal");
    } else if (rMeters <= 3.90) {
      openScienceHelpModal("det_hcal");
    } else if (rMeters <= 7.80) {
      openScienceHelpModal("det_muon");
    }
  });
  // The cards need the explanations (data/glossary.json): start loading them as the finger goes down
  canvasInspect.addEventListener("pointerdown", () => {
    if (detectorViewActive()) loadGlossary().catch(() => {});
  }, { passive: true });
}

// A tapped track's card: energy, momentum, layer and bending, then the particle's explanation (glossary)
function openTrackInspectionModal(hit) {
  withGlossary(glossary => showTrackInspectionCard(hit, glossary));
}

function showTrackInspectionCard(hit, glossary) {
  const def = hit.def;
  const [E, px, py] = hit.particle.p4;
  const pT = Math.hypot(px, py);
  const q = typeof def.q === "number" ? def.q : 0;
  const accent = getSymbolColorHex(def.id, def);
  const baseEntry = glossary[def.id] || glossary.detector_overview;

  const bendDesc = q > 0
    ? `<strong style="color:#38bdf8;">Positively charged (+${q}e)</strong> — curves clockwise in the <strong style="color:#fbbf24;">+3.8 T</strong> inner solenoid.`
    : q < 0
    ? `<strong style="color:#f472b6;">Negatively charged (${q}e)</strong> — curves counter-clockwise in the <strong style="color:#fbbf24;">+3.8 T</strong> inner solenoid.`
    : `<strong style="color:#34d399;">Electrically neutral (0e)</strong> — travels in a straight dashed ray unaffected by magnetic fields.`;

  const eFmt = E >= 1e3 ? `${(E / 1e3).toFixed(2)} GeV` : `${E.toFixed(1)} MeV`;
  const ptFmt = pT >= 1e3 ? `${(pT / 1e3).toFixed(2)} GeV/c` : `${pT.toFixed(1)} MeV/c`;
  // Kinetic energy (E minus the rest energy), for particles with mass
  const T = Math.max(0, E - (def.mass || 0));
  const tFmt = T >= 1e3 ? `${(T / 1e3).toFixed(2)} GeV` : T >= 1 ? `${T.toFixed(2)} MeV` : T >= 1e-3 ? `${(T * 1e3).toFixed(1)} keV` : `${(T * 1e6).toFixed(0)} eV`;
  const kineticHtml = def.mass > 0 ? `<span style="color:var(--muted);font-size:10px;display:block;">kinetic ${tFmt}</span>` : "";
  const drawnNote = def.id === "fused_compound_nucleus"
    ? `<div style="margin-bottom:8px;color:var(--muted);">Drawn larger than life: a real heavy nucleus with this momentum curls up within millimetres of the vertex.</div>`
    : "";
  const layerHuman = humanizeCodeText(def.layer);

  showScienceHelpCard(
    accent,
    q > 0 ? "Tapped Track (+q)" : q < 0 ? "Tapped Track (−q)" : "Tapped Neutral Ray (q = 0)",
    `${formatCleanSymbol(def.symbol)} — ${def.name}`,
    `
    <div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:8px 10px;margin-bottom:10px;font-family:var(--mono);font-size:11.5px;display:grid;grid-template-columns:1fr 1fr;gap:6px;">
      <div><span style="color:var(--muted);font-size:10px;display:block;">Track Energy (E)</span><strong style="color:#fbbf24;">${eFmt}</strong>${kineticHtml}</div>
      <div><span style="color:var(--muted);font-size:10px;display:block;">Transverse Mom. (pT)</span><strong style="color:#38bdf8;">${ptFmt}</strong></div>
      <div style="grid-column:1/-1;"><span style="color:var(--muted);font-size:10px;display:block;">Detector Stopping / Bending Layer</span><strong style="color:#34d399;">${layerHuman}</strong></div>
    </div>
    <div style="margin-bottom:8px;">${bendDesc}</div>
    ${drawnNote}
    <div>${baseEntry.body.replace(/\n/g, "<br>")}</div>
  `);
}
