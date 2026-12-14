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
  ctxA.fillText("IP1 (COLLISION VERTEX)", ipX - 64, ipY - 18);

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
}

const DETECTOR_LAYERS = [
  { rIn: DETECTOR_RADII_M.solenoidOut, rOut: DETECTOR_RADII_M.muonOut, fill:"rgba(168,85,247,0.07)", stroke:"#a855f7", label:"4. Outer Muon Chambers (-2.0 T)" },
  { rIn: DETECTOR_RADII_M.hcalOut, rOut: DETECTOR_RADII_M.solenoidOut, fill:"rgba(148,163,184,0.14)", stroke:"#94a3b8", label:"3.8 T Solenoid Coil" },
  { rIn: DETECTOR_RADII_M.hcalIn, rOut: DETECTOR_RADII_M.hcalOut, fill:"rgba(249,115,22,0.09)", stroke:"#f97316", label:"3. Hadron Calorimeter (HCAL)" },
  { rIn: DETECTOR_RADII_M.ecalIn, rOut: DETECTOR_RADII_M.ecalOut, fill:"rgba(34,197,94,0.10)", stroke:"#22c55e", label:"2. EM Calorimeter (ECAL)" },
  { rIn: DETECTOR_RADII_M.beampipe, rOut: DETECTOR_RADII_M.tracker, fill:"rgba(56,189,248,0.06)", stroke:"#38bdf8", label:"1. Inner Vertex Tracker (+3.8 T)" }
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

    ctx.fillStyle = L.stroke;
    ctx.font = "600 10px monospace";
    ctx.fillText(L.label, cx + 6, cy - L.rOut * pxPerM + 12);
  }
}

// Detector track geometry depends only on the collision event and the drawing scale, so it is
// solved once per event/size instead of every frame.
const detectorTrackCache = { ev: null, pxPerM: NaN, tracks: [] };
function getDetectorTracks(ev, pxPerM) {
  if (detectorTrackCache.ev !== ev || detectorTrackCache.pxPerM !== pxPerM) {
    const tracks = [];
    for (let idx = 0; idx < ev.createdList.length; idx++) {
      const item = ev.createdList[idx];
      const trk = buildDetectorTrack(item, item.def, pxPerM);
      if (trk.type === "INVISIBLE") continue;
      tracks.push({ idx, def: item.def, particle: item, trk });
    }
    detectorTrackCache.ev = ev;
    detectorTrackCache.pxPerM = pxPerM;
    detectorTrackCache.tracks = tracks;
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

// Viewport B (MODE.drawViewportB): the beams approaching IP1 on the thermal map, then the detector
function drawCollidingViewportB(tel, dt, { dpr, w, h, cx, cy }) {
  const [tr, tg, tb] = tel.thermalRGB;

  // CASE 1: COLLIDING MODE PHASE 3 — 4-LAYER CYLINDRICAL CMS DETECTOR CROSS-SECTION
  if (detectorViewActive()) {
    const maxR_px = Math.max(60, Math.min(w, h) * 0.44);
    const pxPerM = maxR_px / DETECTOR_RADII_M.muonOut;

    ctxB.drawImage(getStaticLayer("detectorB", canvasB, `${dpr}`, ctx => paintDetectorLayer(ctx, dpr, w, h, pxPerM)), 0, 0);
    ctxB.scale(dpr, dpr);

    // Expanding thermal vertex fireball (dark-blue #0a1652 to bright-red #ff2010)
    const fbRad = Math.min(maxR_px * 0.26, 12 + state.collisionTimePost * 28);
    const fbGrad = ctxB.createRadialGradient(cx, cy, 1, cx, cy, fbRad);
    fbGrad.addColorStop(0, "#ffffff");
    fbGrad.addColorStop(0.35, `rgb(${tr},${tg},${tb})`);
    fbGrad.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
    ctxB.beginPath();
    ctxB.arc(cx, cy, fbRad, 0, TWO_PI);
    ctxB.fillStyle = fbGrad;
    ctxB.fill();

    // Render all created particle tracks (curved magnetic arcs for charged, straight dashed for neutral)
    const ev = state.lastCollisionEvent;
    const animProg = Math.min(1.0, state.collisionTimePost / 0.45);
    const tracks = getDetectorTracks(ev, pxPerM);
    state.renderedDetectorTracks = tracks;
    detectorView = { cx, cy, pxPerM, animProg };

    for (const rt of tracks) {
      const trk = rt.trk;
      const isHighlighted = rt.idx === state.highlightedTrackIdx;

      if (trk.type === "NEUTRAL_RAY") {
        const xEnd = cx + trk.x1_m * pxPerM * animProg;
        const yEnd = cy - trk.y1_m * pxPerM * animProg;
        ctxB.save();
        ctxB.setLineDash(DASH_NEUTRAL_RAY);
        ctxB.beginPath();
        ctxB.moveTo(cx, cy);
        ctxB.lineTo(xEnd, yEnd);
        ctxB.strokeStyle = isHighlighted ? "#ffffff" : (trk.calLayer === "ECAL" ? "#fef08a" : "#fb923c");
        ctxB.lineWidth = isHighlighted ? 3.5 : 1.7;
        ctxB.stroke();
        ctxB.restore();
      } else if (trk.type === "CHARGED_STRAIGHT_STIFF") {
        const xEnd = cx + trk.x1_m * pxPerM * animProg;
        const yEnd = cy - trk.y1_m * pxPerM * animProg;
        ctxB.beginPath();
        ctxB.moveTo(cx, cy);
        ctxB.lineTo(xEnd, yEnd);
        ctxB.strokeStyle = isHighlighted ? "#ffffff" : (trk.isGoldFusion ? "#fde047" : (trk.charge_e > 0 ? "#38bdf8" : "#f472b6"));
        ctxB.lineWidth = isHighlighted ? 4.0 : (trk.isGoldFusion ? 3.5 : 2.1);
        ctxB.stroke();
      } else if (trk.type === "CHARGED_ARC" || trk.type === "CHARGED_CURLER") {
        const arcEnd = trk.canvasStart + (trk.canvasEnd - trk.canvasStart) * animProg;
        const acx = cx + trk.xc * pxPerM;
        const acy = cy - trk.yc * pxPerM;
        const ar = trk.r * pxPerM;
        ctxB.save();
        if (trk.isGoldFusion) {
          ctxB.shadowColor = "#f59e0b";
          ctxB.shadowBlur = Q.glow ? 12 : 0;
        }
        ctxB.beginPath();
        ctxB.arc(acx, acy, ar, trk.canvasStart, arcEnd, trk.ccw);
        ctxB.strokeStyle = isHighlighted ? "#ffffff" : (trk.isGoldFusion ? "#fde047" : (trk.charge_e > 0 ? "#38bdf8" : "#f472b6"));
        ctxB.lineWidth = isHighlighted ? 4.0 : (trk.isGoldFusion ? 3.6 : 2.1);
        ctxB.stroke();
        ctxB.restore();
      } else if (trk.type === "MUON_SCURVE") {
        const acx1 = cx + trk.inner.xc * pxPerM, acy1 = cy - trk.inner.yc * pxPerM, ar1 = trk.inner.r * pxPerM;
        const acx2 = cx + trk.outer.xc * pxPerM, acy2 = cy - trk.outer.yc * pxPerM, ar2 = trk.outer.r * pxPerM;
        ctxB.beginPath();
        ctxB.arc(acx1, acy1, ar1, trk.inner.canvasStart, trk.inner.canvasEnd, trk.inner.ccw);
        ctxB.strokeStyle = isHighlighted ? "#ffffff" : "#c084fc";
        ctxB.lineWidth = isHighlighted ? 4.0 : 2.3;
        ctxB.stroke();
        if (animProg > 0.5) {
          ctxB.beginPath();
          ctxB.arc(acx2, acy2, ar2, trk.outer.canvasStart, trk.outer.canvasEnd, trk.outer.ccw);
          ctxB.strokeStyle = isHighlighted ? "#ffffff" : "#e879f9";
          ctxB.lineWidth = isHighlighted ? 4.0 : 2.3;
          ctxB.stroke();
        }
      }

      // Calorimeter energy tower flash
      if (animProg >= 0.85 && (trk.calLayer === "ECAL" || trk.calLayer === "HCAL")) {
        const rBase = trk.calLayer === "ECAL" ? DETECTOR_RADII_M.ecalIn : DETECTOR_RADII_M.hcalIn;
        const rTop = rBase + (trk.calLayer === "ECAL" ? 0.42 : 0.95);
        const phi = -trk.hitPhi;
        const dPhi = 0.045;
        ctxB.beginPath();
        ctxB.arc(cx, cy, rTop * pxPerM, phi - dPhi, phi + dPhi);
        ctxB.arc(cx, cy, rBase * pxPerM, phi + dPhi, phi - dPhi, true);
        ctxB.closePath();
        ctxB.fillStyle = trk.calLayer === "ECAL" ? "rgba(250, 204, 21, 0.82)" : "rgba(244, 63, 94, 0.78)";
        ctxB.fill();
      }
    }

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
