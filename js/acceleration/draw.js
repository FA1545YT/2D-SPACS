// =============================================================================
// ACCELERATION MODE — DRAWING: THE BEAM ON THE RING (VIEWPORT A) & THE COMOVING VIEW (VIEWPORT B)
// =============================================================================
// Viewport A: the beam (or sphere) on the ring (MODE.drawRingBeams)
function drawAccelRingBeams({ tel, thetaDrawA, drawBeamMarker }) {
  drawBeamMarker(thetaDrawA, 1, tel.sp.color || "#38bdf8", accelLiveSymbol(tel.sp));
}

// Viewport B's title and legend (MODE.viewportB)
const ACCEL_VPB_FOOTERS = {
  accel: `
        <div class="vp-legend-items">
          <span><i class="vp-dot" style="background:#38bdf8;"></i><b style="color:#38bdf8;">γ Sync / e⁻</b></span>
          <span><i class="vp-dot" style="background:#fef08a;"></i><b style="color:#fef08a;">γ Bremsstrahlung</b></span>
          <span><i class="vp-dot" style="background:#fb7185;"></i><b style="color:#fb7185;">π± / e⁺</b></span>
          <span><i class="vp-dot" style="background:#c084fc;"></i><b style="color:#c084fc;">μ±</b></span>
          <span><i class="vp-dot" style="background:#fbbf24;"></i><b style="color:#fbbf24;">n Spallation</b></span>
          <span><i class="vp-dot" style="background:#fb923c;"></i><b style="color:#fb923c;">Fragments</b></span>
        </div>
        <span style="color:#94a3b8;">Thermal Map: <b style="color:#38bdf8;">Cool Blue</b> → <b style="color:#fb7185;">Relativistic Red</b></span>
      `
};
const ACCEL_VPB_TITLES = {
  accel: "VIEWPORT B — Comoving Beam & Thermal Map"
};

// The pill over Viewport B that names the nucleus a spallation has made
function updateAccelViewportBButtons() {
  const transmutePill = byId("transmutePillVpB");
  if (transmutePill) {
    if (state.nuclearBroken && state.transmutationInfo) {
      setText(byId("transmutePillText"), state.transmutationInfo.pillText);
      setHidden(transmutePill, false);
    } else {
      setHidden(transmutePill, true);
    }
  }
}

// Screen positions of the active beam particles (reused every frame instead of allocating)
const MAX_BEAM_PARTICLES = 1000;
const beamPosX = new Float64Array(MAX_BEAM_PARTICLES);
const beamPosY = new Float64Array(MAX_BEAM_PARTICLES);

const SHARD_STYLES = new Map([
  ["gold", { core:"#fde047", accent:"#f59e0b", glow:"rgba(250, 204, 21, 0.55)" }],
  ["platinum", { core:"#e2e8f0", accent:"#94a3b8", glow:"rgba(226, 232, 240, 0.45)" }],
  ["proton", { core:"#38bdf8", accent:"#0284c7", glow:"rgba(56, 189, 248, 0.55)" }],
  ["neutron", { core:"#34d399", accent:"#059669", glow:"rgba(52, 211, 153, 0.55)" }]
]);
const SHARD_STYLE_DEFAULT = { core:"#fb923c", accent:"#f97316", glow:"rgba(249, 115, 22, 0.55)" };

// Viewport B (MODE.drawViewportB): the comoving beam of N particles or the material sphere, with sparks
function drawAccelViewportB(tel, dt, { dpr, w, h, cx, cy }) {
  const [tr, tg, tb] = tel.thermalRGB;

  // SOFTENED DARK-BLUE-TO-WARM-RED THERMAL GRADIENT BACKGROUND + REFERENCE ORBIT LINE
  drawThermalBackground(dpr, w, h, tr, tg, tb);

  // CASE 3: ACCELERATION MODE (PARTICLE BEAM OR MATERIAL SPHERE)

  // Precompute active beam particle screen coordinates in Particle Mode so sparks originate directly from active particles
  let beamCount = 0;
  if (state.subMode === "particle_beam") {
    const N = Math.max(1, Math.min(MAX_BEAM_PARTICLES, state.particleN));
    const rawDamp = Math.sqrt(tel.eps_geom / (tel.sp.norm_emit || 2.0e-6));
    const adDamp = 1.0 / Math.sqrt(Math.max(1.0, tel.kin.u));
    // Clamp ultra-relativistic electron quantum-excitation (Sands recoil) spread to at most 22% of injection height
    const dampFactor = !tel.sp.is_hadron
      ? Math.max(0.025, Math.min(Math.max(adDamp, 0.22), rawDamp))
      : Math.max(0.02, rawDamp);
    const cloudRx = Math.min(w * 0.38, 120 * Math.pow(dampFactor, 0.35));
    const cloudRy = Math.max(1.5, Math.min(h * 0.36, 95 * dampFactor));
    const tSec = state.visClockSec;
    if (N === 1) {
      beamPosX[0] = cx;
      beamPosY[0] = cy;
    } else {
      for (let i = 0; i < N; i++) {
        const p = state.bunchParticles[i];
        beamPosX[i] = cx + p.zOff * cloudRx * Math.cos(tSec * 0.9 + p.phase);
        beamPosY[i] = cy + p.yAmp * cloudRy * Math.sin(tSec * p.freq + p.phase);
      }
    }
    beamCount = N;
  }

  // Spawn & animate visual secondary emission sparks (scaled with N in Particle Mode)
  let maxSparks = 45;
  let spawnProb = 0.0; // for a sixtieth of a second, so that every screen shows about as many
  if (state.subMode === "particle_beam") {
    const N = Math.max(1, Math.min(1000, state.particleN));
    maxSparks = N === 1 ? 3 : Math.max(3, Math.round(3 + 62 * Math.pow((N - 1) / 999, 0.6)));
    if (state.secondarySparks.length > maxSparks) {
      state.secondarySparks.splice(0, state.secondarySparks.length - maxSparks);
    }
    const baseRate = 0.045 + 0.80 * Math.pow((N - 1) / 999, 0.65);
    const speedFactor = Math.min(1.35, 0.35 + 0.45 * Math.log10(1.0 + tel.kin.u));
    spawnProb = baseRate * speedFactor;
  } else {
    maxSparks = Math.min(60, Math.max(12, Math.round(12 + 16 * Math.log10(1.0 + tel.kin.u) + 18 * tel.tidalStrain + 10 * tel.thermalIdx)));
    if (state.secondarySparks.length > maxSparks) {
      state.secondarySparks.splice(0, state.secondarySparks.length - maxSparks);
    }
    spawnProb = Math.min(0.85, 0.18 + 0.25 * Math.log10(1.0 + tel.kin.u) + 0.30 * tel.tidalStrain);
  }

  if (state.running && tel.kin.beta > 0.05 && state.secondarySparks.length < maxSparks && Math.random() < spawnProb * dt * 60) {
    const activeSet = SECONDARY_EMISSIONS.filter(e => {
      if (e.mat_only && state.subMode !== "material_sphere") return false;
      if (e.hadron_only && !tel.sp.is_hadron && state.subMode === "particle_beam") return false;
      if (e.eps_c_th && tel.eps_c_eV < e.eps_c_th) return false;
      // Spallation neutrons, pions and muons need the energy per nucleon as well (an electron at 0.9c has 0.66 MeV)
      if (HADRONIC_THRESHOLD_MEV[e.badge] && kineticPerNucleonMeV(tel.sp, tel.kin.gamma) < HADRONIC_THRESHOLD_MEV[e.badge]) return false;
      return tel.kin.beta >= (e.beta_th || 0.05) && tel.kin.gamma >= (e.gamma_th || 1.0);
    });
    if (activeSet.length > 0) {
      const pick = activeSet[Math.floor(Math.random() * activeSet.length)];
      const ang = (Math.random() - 0.5) * 1.1;
      const spd = 140 + Math.random() * 190;
      let startX = cx, startY = cy;
      if (state.subMode === "particle_beam" && beamCount > 0) {
        const origin = Math.floor(Math.random() * beamCount);
        startX = beamPosX[origin];
        startY = beamPosY[origin];
      } else if (state.subMode === "material_sphere") {
        const baseR = Math.min(w, h) * 0.14;
        const stX = 1.0 + Math.min(2.2, tel.tidalStrain * 1.4 + Math.log10(1.0 + tel.kin.u) * 0.28);
        const cmY = 1.0 / Math.sqrt(stX);
        const sAng = Math.random() * TWO_PI;
        const sRad = 0.35 + 0.65 * Math.random();
        startX = cx + Math.cos(sAng) * baseR * stX * sRad;
        startY = cy + Math.sin(sAng) * baseR * cmY * sRad;
      }
      state.secondarySparks.push({
        x: startX,
        y: startY,
        vx: Math.cos(ang) * spd * (pick.q === 0 ? 1.3 : 0.8),
        vy: Math.sin(ang) * spd + (pick.q !== 0 ? pick.q * 45 : 0),
        color: pick.color,
        life: 1.0
      });
    }
  }

  // Sparks (newest first, as before); one save/restore around the batch instead of one per spark
  ctxB.save();
  ctxB.lineWidth = 1.8;
  for (let i = state.secondarySparks.length - 1; i >= 0; i--) {
    const spk = state.secondarySparks[i];
    if (state.running) {
      spk.x += spk.vx * dt;
      spk.y += spk.vy * dt;
      spk.life -= dt * 1.3;
    }
    if (spk.life <= 0) {
      state.secondarySparks.splice(i, 1);
      continue;
    }
    ctxB.globalAlpha = Math.max(0, spk.life);
    ctxB.strokeStyle = spk.color;
    ctxB.beginPath();
    ctxB.moveTo(spk.x, spk.y);
    ctxB.lineTo(spk.x - spk.vx * 0.045, spk.y - spk.vy * 0.045);
    ctxB.stroke();
    ctxB.fillStyle = spk.color;
    ctxB.beginPath();
    ctxB.arc(spk.x, spk.y, 2.2, 0, TWO_PI);
    ctxB.fill();
  }
  ctxB.restore();

  if (state.subMode === "particle_beam") {
    // Render N particles compressing from Maxwell-Boltzmann / betatron cloud into tight single-file line
    const N = beamCount;
    const isHeBroken = state.nuclearBroken && (tel.sp.Z === 2);
    const rDot = isHeBroken ? 3.4 : (tel.sp.dot_px || 2.8);
    // One small fill per dot: Skia fast-paths small convex shapes, which beats a single 1000-contour path
    if (!isHeBroken) ctxB.fillStyle = tel.sp.color || "#38bdf8";
    for (let i = 0; i < N; i++) {
      ctxB.beginPath();
      ctxB.arc(beamPosX[i], beamPosY[i], rDot, 0, TWO_PI);
      if (isHeBroken) ctxB.fillStyle = (i % 2 === 0) ? "#38bdf8" : "#34d399";
      ctxB.fill();
    }
  } else {
    // Material Sphere Mode: Single unified horizontal oval centered at (cx, cy) before & after breakup
    const baseR = Math.min(w, h) * 0.14;
    const stretchX = 1.0 + Math.min(2.2, tel.tidalStrain * 1.4 + Math.log10(1.0 + tel.kin.u) * 0.28);
    const compressY = 1.0 / Math.sqrt(stretchX);
    const rx = baseR * stretchX;
    const ry = baseR * compressY;

    const nucStage = state.activeNuclide ? state.activeNuclide.stage : 0;
    const isGoldTransmuted = state.nuclearBroken && state.transmutationInfo && state.transmutationInfo.isGold;
    const isStage2Plat = state.nuclearBroken && nucStage === 2;
    const isStage3Frag = state.nuclearBroken && nucStage === 3;
    const isStage4Nucleon = state.nuclearBroken && nucStage === 4;

    let envStrokeColor = "#fb923c";
    if (isGoldTransmuted) envStrokeColor = "#fde047";
    else if (isStage2Plat) envStrokeColor = "#e2e8f0";
    else if (isStage3Frag) envStrokeColor = "#fb923c";
    else if (isStage4Nucleon) envStrokeColor = "#38bdf8";

    if (!state.fragmented) {
      const sphGrad = ctxB.createRadialGradient(cx - rx * 0.2, cy - ry * 0.2, 2, cx, cy, Math.max(rx, ry));
      sphGrad.addColorStop(0, "#ffffff");
      sphGrad.addColorStop(0.5, tel.sp.color || "#38bdf8");
      sphGrad.addColorStop(1, `rgb(${tr},${tg},${tb})`);

      ctxB.beginPath();
      ctxB.ellipse(cx, cy, rx, ry, 0, 0, TWO_PI);
      ctxB.fillStyle = sphGrad;
      ctxB.fill();
      ctxB.strokeStyle = "#ffffff";
      ctxB.lineWidth = 2;
      ctxB.stroke();
    } else {
      // Unified semi-transparent ionized plasma envelope at (cx, cy)
      const envGrad = ctxB.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
      envGrad.addColorStop(0, "rgba(251, 146, 60, 0.24)");
      envGrad.addColorStop(0.65, `rgba(${tr},${tg},${tb},0.18)`);
      envGrad.addColorStop(1, "rgba(9, 13, 22, 0.06)");

      ctxB.save();
      ctxB.beginPath();
      ctxB.ellipse(cx, cy, rx, ry, 0, 0, TWO_PI);
      ctxB.fillStyle = envGrad;
      ctxB.fill();
      ctxB.strokeStyle = envStrokeColor;
      ctxB.globalAlpha = 0.72;
      ctxB.lineWidth = 1.5;
      ctxB.stroke();
      ctxB.restore();

      // 30-40 minimalistic luminous reddish-orange fragments swirling inside (rx, ry)
      ctxB.save();
      ctxB.shadowBlur = Q.glow ? 6 : 0;
      ctxB.lineWidth = 1.0;
      for (let sIdx = 0; sIdx < state.debrisShards.length; sIdx++) {
        const sh = state.debrisShards[sIdx];
        const style = SHARD_STYLES.get(sh.role) || SHARD_STYLE_DEFAULT;
        ctxB.shadowColor = style.glow;
        ctxB.beginPath();
        ctxB.arc(cx + sh.dx, cy + sh.dy, Math.max(2.4, sh.r), 0, TWO_PI);
        ctxB.fillStyle = style.core;
        ctxB.fill();
        ctxB.strokeStyle = style.accent;
        ctxB.stroke();
      }
      ctxB.restore();
    }

    // Compact centered badge above the oval (Symbol | q = +Ne)
    const activeSym = accelLiveSymbol(tel.sp);
    const badgeStr = `${activeSym} | q = +${state.dynamicChargeE}e`;
    ctxB.font = "700 11.5px monospace";
    const textW = ctxB.measureText(badgeStr).width;
    const padX = 10;
    const boxW = textW + padX * 2;
    const boxH = 22;
    const boxX = cx - boxW * 0.5;
    const boxY = Math.max(8, cy - ry - 32);

    ctxB.fillStyle = "rgba(6, 10, 18, 0.82)";
    ctxB.strokeStyle = isGoldTransmuted ? "#fde047" : (tel.sp.color || "#38bdf8");
    ctxB.lineWidth = isGoldTransmuted ? 1.8 : 1.2;
    ctxB.beginPath();
    if (ctxB.roundRect) ctxB.roundRect(boxX, boxY, boxW, boxH, 6);
    else ctxB.rect(boxX, boxY, boxW, boxH); // iPhones before iOS 16
    ctxB.fill();
    ctxB.stroke();

    ctxB.fillStyle = isGoldTransmuted ? "#fde047" : "#f8fafc";
    ctxB.textAlign = "center";
    ctxB.textBaseline = "middle";
    ctxB.fillText(badgeStr, cx, boxY + boxH * 0.5);
    ctxB.textBaseline = "alphabetic";
  }
}
