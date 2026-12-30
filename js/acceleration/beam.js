// =============================================================================
// ACCELERATION MODE — PARTICLE BEAM, MATERIAL SPHERE & NUCLEAR SPALLATION (acceleration.html)
// =============================================================================
// A beam of N particles or one material sphere is accelerated round the ring. A sphere can reach the 16 T
// dipole limit, lose electrons, heat up and break apart; heavy nuclei spallate in four stages (even to gold).
// The mode plugs into the shared simulator (js/sim/) through MODE (mode.js).
// Acceleration mode's own state (the state both modes share is in js/sim/state.js)
Object.assign(state, {
  subMode: "particle_beam", // "particle_beam" | "material_sphere"
  // Selections
  particleId: "electron",
  particleN: 120,
  materialId: "au197_ion",  // the Material Sphere starts as gold-197 (¹⁹⁷Au³²⁺)
  useCustomMass: false,
  customMassSlider: 0.191,  // the custom-mass slider starts at gold's mass: 10^(12 × 0.191) ≈ 196 u
  enforceDipoleLimit: false,
  // The beam or sphere as it changes during a run
  dynamicChargeE: 1,
  fragmented: false,
  debrisShards: [],
  nuclearBroken: false,
  transmutationInfo: null,
  activeNuclide: { z: 0, a: 0, sym: "", name: "", stage: 0, fragments: "" },
  bunchParticles: [],
  secondarySparks: []
});
// Initialize 1000 normalized comoving particle slots for Viewport B
for (let i = 0; i < 1000; i++) {
  state.bunchParticles.push({
    zOff: (Math.random() - 0.5) * 2.0,
    yAmp: (Math.random() - 0.5) * 2.0,
    phase: Math.random() * TWO_PI,
    freq: 1.8 + Math.random() * 2.5
  });
}

// Custom-mass species only change when the material or the mass slider changes, so the
// derived preset is memoized instead of being rebuilt several times every frame.
const customSpeciesCache = { materialId: null, slider: NaN, sp: null };

function getActiveAccelSpecies() {
  if (state.subMode === "particle_beam") {
    return getSpeciesById(state.particleId);
  }
  const base = getSpeciesById(state.materialId);
  if (!state.useCustomMass) return base;
  if (customSpeciesCache.materialId === state.materialId && customSpeciesCache.slider === state.customMassSlider) {
    return customSpeciesCache.sp;
  }
  customSpeciesCache.materialId = state.materialId;
  customSpeciesCache.slider = state.customMassSlider;
  customSpeciesCache.sp = buildCustomMassSpecies(base, state.customMassSlider);
  return customSpeciesCache.sp;
}

function buildCustomMassSpecies(base, massSlider) {
  const mass_u = Math.pow(10, 12.0 * massSlider);
  const logM = Math.log10(mass_u);
  const radius_m = 5.0e-11 * Math.pow(mass_u, 1 / 3);
  const qDef = Math.max(1, Math.round(0.42 * Math.pow(mass_u, 0.30)));
  const emis = 0.10 + 0.40 * Math.min(1.0, logM / 10.0);
  let sigma_t = 5e10, T_break = 3500;
  if (logM > 2.4 && logM <= 4.0) {
    const f = (logM - 2.4) / 1.6;
    sigma_t = Math.pow(10, 10.7 - f * 1.7);
    T_break = 3500 - f * 2300;
  } else if (logM > 4.0 && logM <= 6.5) {
    const f = (logM - 4.0) / 2.5;
    sigma_t = Math.pow(10, 9.0 - f * 1.3);
    T_break = 1200 - f * 850;
  } else if (logM > 6.5) {
    const f = Math.min(1, (logM - 6.5) / 2.0);
    sigma_t = Math.pow(10, 7.7 + f * 1.0);
    T_break = 350 + f * 1450;
  }
  // Not the preset's nucleus any more: no Z, A or atomic structure, so it can't spallate (no ²⁰⁰Hg → ¹⁹⁷Au)
  return {
    ...base,
    Z: 0,
    A: 0,
    structure: "custom_sphere",
    name: `Custom Sphere (${mass_u.toExponential(2)} u)`,
    symbol: `Custom(${qDef}+)`,
    mass_u,
    charge_e: qDef,
    max_charge_e: Math.max(qDef * 10, Math.round(mass_u * 0.4)),
    radius_m,
    tensile_Pa: sigma_t,
    T_break,
    emis
  };
}

function initActiveNuclideFromSpecies(sp) {
  const z = sp.Z || 0;
  const a = sp.A || Math.max(z, Math.round(sp.mass_u || 0));
  const el = z >= 1 ? lookupElement(z) : { sym: sp.symbol, name: sp.name };
  const sym = z >= 1 ? `${toSuperscriptNum(a)}${el.sym}` : sp.symbol;
  return {
    z,
    a,
    sym,
    name: el.name || sp.name,
    stage: 0,
    fragments: "" // what stage 3 shattered the nucleus into (the left side of stage 4)
  };
}

// The beam's name as it is now: after a spallation, what it has become (¹⁹⁷Au (Gold), …); else its own symbol
function accelLiveSymbol(sp) {
  return state.nuclearBroken && state.transmutationInfo ? state.transmutationInfo.badgeLabel : sp.symbol;
}

// The most charge the sphere can carry now: the preset's limit, and no more than the protons a spallation has
// left, in one nucleus or (stages 3 and 4) in the pieces of it (¹⁸⁹Ir can't be 80+)
function accelMaxChargeE(sp) {
  const cap = sp.max_charge_e || sp.charge_e;
  const nuc = state.activeNuclide;
  return state.nuclearBroken && nuc && nuc.stage >= 1 ? Math.min(cap, nuc.z) : cap;
}

// One debris shard on the stretched oval (shared by nuclear spallation & material breakup).
// fixedR === undefined draws a random radius (material breakup); the Math.random() call order is unchanged.
function makeDebrisShard(k, total, rx, ry, stretchX, compressY, fixedR) {
  const ang = (k / total) * TWO_PI + (Math.random() - 0.5) * 0.25;
  const radFrac = 0.15 + 0.72 * Math.sqrt(Math.random());
  const vTang = 14.0 + Math.random() * 18.0;
  return {
    dx: Math.cos(ang) * rx * radFrac,
    dy: Math.sin(ang) * ry * radFrac,
    vx: -Math.sin(ang) * vTang * stretchX + (Math.random() - 0.5) * 16.0,
    vy: Math.cos(ang) * vTang * compressY + (Math.random() - 0.5) * 8.0,
    r: fixedR !== undefined ? fixedR : 2.2 + Math.random() * 3.4,
    role: "shard",
    clusterIdx: k % 3,
    phase: Math.random() * TWO_PI,
    freq: 2.0 + Math.random() * 3.0
  };
}

function applyCascadeStageToShards(stage, rx, ry, stretchX, compressY) {
  const targetCount = 36;
  while (state.debrisShards.length < targetCount) {
    state.debrisShards.push(makeDebrisShard(state.debrisShards.length, targetCount, rx, ry, stretchX, compressY, 2.8));
  }

  for (let k = 0; k < state.debrisShards.length; k++) {
    const sh = state.debrisShards[k];
    sh.clusterIdx = k % 3;
    if (stage === 4) {
      sh.role = (k % 2 === 0) ? "proton" : "neutron";
      sh.r = 3.1;
    } else if (stage === 3) {
      if (k % 5 === 0) sh.role = "proton";
      else if (k % 5 === 1) sh.role = "neutron";
      else if (k % 2 === 0) sh.role = "iron_cluster";
      else sh.role = "alpha_cluster";
      sh.r = (sh.role === "iron_cluster") ? 3.8 : 3.0;
    } else if (stage === 2) {
      if (k % 6 === 0) sh.role = "proton";
      else if (k % 6 === 1) sh.role = "neutron";
      else if (k % 6 === 2) sh.role = "alpha_cluster";
      else sh.role = "platinum";
      sh.r = (sh.role === "platinum") ? 3.5 : 2.9;
    } else if (stage === 1) {
      const isGold = state.activeNuclide.z === 79;
      if (k % 6 === 0) sh.role = "proton";
      else if (k % 3 === 0) sh.role = "neutron";
      else sh.role = isGold ? "gold" : "shard";
      sh.r = (sh.role === "gold" || sh.role === "shard") ? 3.5 : 3.0;
    }
  }
}

// "n", "2n", "p⁺", "2p⁺", …
const countOf = (count, symbol) => (count === 1 ? symbol : `${count}${symbol}`);

// The light particles a nucleus sheds going from (z0, a0) to (z1, a1), so every stage's equation balances:
// up to maxAlphas alphas, then the remaining protons and neutrons ("α + 4n" for ¹⁹⁷Au → ¹⁸⁹Ir; "" if none)
function shedParticles(z0, a0, z1, a1, maxAlphas) {
  const dZ = Math.max(0, z0 - z1);
  const dN = Math.max(0, (a0 - z0) - (a1 - z1));
  const alphas = Math.min(maxAlphas, Math.floor(dZ / 2), Math.floor(dN / 2));
  const p = dZ - 2 * alphas;
  const n = dN - 2 * alphas;
  const parts = [];
  if (alphas > 0) parts.push(countOf(alphas, "α"));
  if (p > 0) parts.push(countOf(p, "p⁺"));
  if (n > 0) parts.push(countOf(n, "n"));
  return { alphas, text: parts.join(" + ") };
}

// The same as " + …" after a stage's product (stages 1 and 2 shed at most 2 alphas)
function shedParticlesText(z0, a0, z1, a1) {
  const shed = shedParticles(z0, a0, z1, a1, 2).text;
  return shed ? ` + ${shed}` : "";
}

function advanceCascadingSpallation(sp, gamma, rx, ry, stretchX, compressY) {
  const nuc = state.activeNuclide;
  if (!nuc || (sp.Z || 0) < 2) return;
  const isAtomicOrLightNuc = (sp.structure === "atomic") || (state.subMode === "particle_beam" && sp.Z >= 2);
  if (!isAtomicOrLightNuc) return;
  const prevStage = nuc.stage;

  // Stage 1: Initial Proton Knockout (gamma >= 15, ~0.9978c)
  if (gamma >= 15.0 && nuc.stage < 1) {
    state.fragmented = true;
    state.nuclearBroken = true;
    const prevSym = nuc.sym || sp.symbol;

    if (nuc.z === 2) {
      const freed = `2p⁺ + ${countOf(Math.max(1, nuc.a - 2), "n")}`;
      nuc.stage = 4;
      nuc.sym = freed;
      nuc.name = "Free Nucleon Plasma";
      state.transmutationInfo = {
        stage: 1,
        pillText: `Stage 1 Breakdown: ${prevSym} → ${freed} (Free Protons & Neutrons)`,
        badgeLabel: `${freed} (Nucleon Plasma)`,
        isGold: false
      };
      applyCascadeStageToShards(4, rx, ry, stretchX, compressY);
    } else if (nuc.z === 80) {
      nuc.z = 79;
      nuc.a = 197;
      nuc.sym = "¹⁹⁷Au";
      nuc.name = "Gold";
      nuc.stage = 1;
      updateDiscoveryTracker(new Set(["Au_79"]));
      state.transmutationInfo = {
        stage: 1,
        pillText: "Stage 1: ²⁰⁰Hg → ¹⁹⁷Au (Gold) + p⁺ + 2n",
        badgeLabel: "¹⁹⁷Au (Gold)",
        isGold: true
      };
      applyCascadeStageToShards(1, rx, ry, stretchX, compressY);
    } else {
      const zD = Math.max(1, nuc.z - 1);
      const aD = Math.max(zD, nuc.a - 2);
      const el = lookupElement(zD);
      const dSym = `${toSuperscriptNum(aD)}${el.sym}`;
      nuc.z = zD;
      nuc.a = aD;
      nuc.sym = dSym;
      nuc.name = el.name;
      nuc.stage = 1;
      if (zD === 79) updateDiscoveryTracker(new Set(["Au_79"]));
      state.transmutationInfo = {
        stage: 1,
        pillText: `Stage 1: ${prevSym} → ${dSym} (${el.name}) + p⁺ + n`,
        badgeLabel: `${dSym} (${el.name})`,
        isGold: zD === 79
      };
      applyCascadeStageToShards(1, rx, ry, stretchX, compressY);
    }
  }

  // Stage 2: Deep Spallation (gamma >= 150, ~0.99998c)
  if (gamma >= 150.0 && nuc.stage < 2 && (sp.Z || 0) > 2) {
    state.fragmented = true;
    state.nuclearBroken = true;
    const prevSym = nuc.sym;
    if (nuc.z >= 77) {
      // Heavy nuclei (iridium and up) are cut down to ¹⁸⁹Ir
      const shed = shedParticlesText(nuc.z, nuc.a, 77, 189);
      nuc.z = 77;
      nuc.a = 189;
      nuc.sym = "¹⁸⁹Ir";
      nuc.name = "Iridium";
      nuc.stage = 2;
      state.transmutationInfo = {
        stage: 2,
        pillText: `Stage 2: ${prevSym} → ¹⁸⁹Ir (Iridium)${shed}`,
        badgeLabel: "¹⁸⁹Ir (Deep Spallation)",
        isGold: false
      };
    } else {
      const zD = Math.max(2, nuc.z - 2);
      const aD = Math.max(zD, nuc.a - 4);
      const el = lookupElement(zD);
      const dSym = `${toSuperscriptNum(aD)}${el.sym}`;
      const shed = shedParticlesText(nuc.z, nuc.a, zD, aD);
      nuc.z = zD;
      nuc.a = aD;
      nuc.sym = dSym;
      nuc.name = el.name;
      nuc.stage = 2;
      state.transmutationInfo = {
        stage: 2,
        pillText: `Stage 2: ${prevSym} → ${dSym} (${el.name})${shed}`,
        badgeLabel: `${dSym} (${el.name})`,
        isGold: false
      };
    }
    applyCascadeStageToShards(2, rx, ry, stretchX, compressY);
  }

  // Stage 3: Nuclear Multi-Fragmentation (gamma >= 5000, ~1 - 2e-8c). The nucleus left by stage 2 shatters
  // into α clusters and free protons and neutrons; one heavier than iron (Z > 26, with the 30 neutrons iron
  // needs) also leaves a ⁵⁶Fe fragment. Every nucleon is counted, so the equation balances:
  // ¹⁸⁹Ir → ⁵⁶Fe (Iron) + 25α + p⁺ + 32n.
  if (gamma >= 5000.0 && nuc.stage < 3 && (sp.Z || 0) > 2) {
    state.fragmented = true;
    state.nuclearBroken = true;
    const prevSym = nuc.sym;
    const keepsIron = nuc.z > 26 && nuc.a - nuc.z >= 30;
    const shed = keepsIron ? shedParticles(nuc.z, nuc.a, 26, 56, Infinity) : shedParticles(nuc.z, nuc.a, 0, 0, Infinity);
    const alphaWord = shed.alphas === 1 ? "α Cluster" : `${shed.alphas}α Clusters`;
    nuc.fragments = keepsIron ? `⁵⁶Fe + ${shed.text}` : shed.text;
    nuc.stage = 3;
    nuc.name = keepsIron ? "Iron & Alpha Clusters" : "Alpha Clusters";
    state.transmutationInfo = {
      stage: 3,
      pillText: `Stage 3: ${prevSym} → ${keepsIron ? `⁵⁶Fe (Iron) + ${shed.text}` : shed.text}`,
      badgeLabel: shed.alphas > 0 ? `${keepsIron ? "⁵⁶Fe + " : ""}${alphaWord}` : `${prevSym} Fragments`,
      isGold: false
    };
    applyCascadeStageToShards(3, rx, ry, stretchX, compressY);
  }

  // Stage 4: Complete Disintegration into Free Nucleons (gamma >= 500000, ~1 - 2e-12c). Stage 3's fragments
  // dissolve, so all Z protons and A − Z neutrons of the nucleus that shattered are free:
  // ⁵⁶Fe + 25α + p⁺ + 32n → 77p⁺ + 112n (¹⁸⁹Ir: Z = 77, A = 189).
  if (gamma >= 500000.0 && nuc.stage < 4 && (sp.Z || 0) > 1) {
    state.fragmented = true;
    state.nuclearBroken = true;
    const pCnt = nuc.z;
    const nCnt = nuc.a - nuc.z;
    const before = nuc.fragments || nuc.sym;
    const freed = countOf(pCnt, "p⁺") + (nCnt > 0 ? ` + ${countOf(nCnt, "n")}` : "");
    nuc.stage = 4;
    nuc.sym = freed;
    nuc.name = "Free Nucleon Plasma";
    state.transmutationInfo = {
      stage: 4,
      pillText: `Stage 4: ${before} → ${freed} (Free Nucleon Plasma)`,
      badgeLabel: `${freed} Plasma`,
      isGold: false
    };
    applyCascadeStageToShards(4, rx, ry, stretchX, compressY);
  }

  if (nuc.stage > prevStage) {
    // A single nucleus holds no more charge than its protons (²⁰⁰Hg⁸⁰⁺ → ¹⁹⁷Au⁷⁹⁺)
    if (state.subMode === "material_sphere") state.dynamicChargeE = Math.min(state.dynamicChargeE, accelMaxChargeE(sp));
    updateSpeciesPropertiesCard(); // the card names what the beam has become
    state.radSpike_mSv = Math.max(state.radSpike_mSv, 18.0 + 45.0 * nuc.stage);
    playBreakdownSound();
    haptic("notification", "warning");
    const stgLbl = state.transmutationInfo ? state.transmutationInfo.badgeLabel : `Spallation Stage ${nuc.stage}`;
    recordKeyMoment(`spall_stage_${nuc.stage}`, stgLbl, nuc.z === 79 ? "#fde047" : "#fb923c");
  }
}

// Before the revolution step of stepPhysics (MODE.beforeRevolution): the 16 T dipole limit, electron
// stripping, tidal strain, breakup and spallation. Reads and updates the step's charge, kinematics,
// dipole field, magnet limit and strain.
function accelBeforeRevolution(step) {
  const { sp, m0_kg, isRunning, dt } = step;
  let { qZ, qC, kin, B_req, magnetLimited, tidalStrain } = step;

  // (a hair below 16 T counts too: rounding can leave a sphere that is held at the limit there)
  if (state.subMode === "material_sphere" && state.enforceDipoleLimit && B_req >= CONST.B_limit_T * (1.0 - 1e-9)) {
    const uClamped = (qC * CONST.B_limit_T * CONST.rho_dipole) / (m0_kg * CONST.c);
    state.eta = Math.asinh(uClamped);
    kin = kinematicsFromEta(state.eta);
    B_req = CONST.B_limit_T;
    magnetLimited = true;
    if (isRunning) recordKeyMoment("dipole_16T_clamp", "16.0 T Dipole Limit", "#fb7185");
  }

  // Material mode electron stripping & structural breakup checks
  if (state.subMode === "material_sphere") {
    const eKin_eV = 0.5 * (CONST.m_e / CONST.e) * kin.v * kin.v;
    const E_motional = kin.u * CONST.c * B_req;
    const E_otbi = 3.2e8 * Math.pow(sp.bind_eV || 10, 2) / Math.max(1, qZ);
    const maxQ = accelMaxChargeE(sp);
    if (isRunning && (eKin_eV > (sp.bind_eV || 15) || E_motional >= 0.25 * E_otbi) && state.dynamicChargeE < maxQ) {
      if (Math.random() < dt * 8.0) {
        const prevQ = state.dynamicChargeE;
        state.dynamicChargeE = Math.min(maxQ, state.dynamicChargeE + 1);
        qZ = state.dynamicChargeE;
        qC = qZ * CONST.e;
        if (prevQ === sp.charge_e) {
          recordKeyMoment("e_strip_onset", `e⁻ Stripping (+${state.dynamicChargeE}e)`, "#38bdf8");
        }
        if (state.dynamicChargeE === maxQ) {
          recordKeyMoment("e_strip_max", `Full Strip (+${state.dynamicChargeE}e)`, "#22d3ee");
        }
        updateSpeciesPropertiesCard();
      }
    }
    // Centripetal tidal stress
    if (sp.tensile_Pa) {
      const a_cent = (kin.v * kin.v) / CONST.rho_dipole;
      const rho_bulk = m0_kg / ((4 / 3) * Math.PI * Math.pow(sp.radius_m, 3));
      const sigma_tidal = 0.5 * rho_bulk * a_cent * sp.radius_m * kin.gamma;
      tidalStrain = Math.min(2.2, sigma_tidal / sp.tensile_Pa);
    } else if (sp.structure === "atomic") {
      // Relativistic stripping & nuclear excitation strain for bare/heavy atomic ions
      tidalStrain = Math.min(2.2, (kin.gamma - 1.0) / 22.0);
    }

    const dprB = renderPixelRatio();
    const vpMin = (canvasB && canvasB.width > 20)
      ? Math.min(canvasB.width / dprB, canvasB.height / dprB)
      : 360.0;
    const baseRadiusPx = vpMin * 0.14;
    const stretchX = 1.0 + Math.min(2.2, tidalStrain * 1.4 + Math.log10(1.0 + kin.u) * 0.28);
    const compressY = 1.0 / Math.sqrt(stretchX);
    const rx = baseRadiusPx * stretchX;
    const ry = baseRadiusPx * compressY;

    if (isRunning) {
      // 4-Stage Cascading Nuclear Spallation for Atomic Nuclei (gamma >= 15, 150, 5000, 500000)
      advanceCascadingSpallation(sp, kin.gamma, rx, ry, stretchX, compressY);

      // Structural / Thermal Breakup for Composite Molecules, Fullerenes, Proteins & Dust Grains
      const isCompositeFail = sp.tensile_Pa && (tidalStrain >= 1.0 || state.T_int >= (sp.T_break || 4000));
      if (isCompositeFail && !state.fragmented) {
        state.fragmented = true;
        state.radSpike_mSv = Math.max(state.radSpike_mSv, 24.0);
        playBreakdownSound();
        haptic("notification", "warning");
        const breakReason = tidalStrain >= 1.0 ? "Centripetal Breakup" : "Thermal Breakup";
        recordKeyMoment("material_breakup", `${breakReason}: ${sp.symbol}`, "#fb7185");
        const numShards = 36;
        for (let k = 0; k < numShards; k++) {
          state.debrisShards.push(makeDebrisShard(k, numShards, rx, ry, stretchX, compressY));
        }
      }
    }

    if (state.fragmented && isRunning) {
      const isStage3Clusters = state.activeNuclide && state.activeNuclide.stage === 3;
      const kx = isStage3Clusters ? 7.5 : 3.5;  // Longitudinal RF-bucket restoring spring in x
      const ky = isStage3Clusters ? 34.0 : 28.0; // Vertical quadrupole focusing spring in y
      const damp = Math.exp(-2.2 * dt);
      const tNow = state.visClockSec * 2.2;
      for (const sh of state.debrisShards) {
        sh.phase += sh.freq * dt;
        // In Stage 3 (Multi-Fragmentation), attract shards toward 3 swirling sub-cluster centers inside (rx, ry)
        let targetX = 0.0, targetY = 0.0;
        if (isStage3Clusters && sh.role !== "proton" && sh.role !== "neutron") {
          const cAng = tNow + (sh.clusterIdx || 0) * (TWO_PI / 3.0);
          targetX = Math.cos(cAng) * (rx * 0.42);
          targetY = Math.sin(cAng) * (ry * 0.34);
        }
        sh.vx += -kx * (sh.dx - targetX) * dt;
        sh.vy += -ky * (sh.dy - targetY) * dt;
        // Smooth unified oval swirl & betatron jitter inside (rx, ry)
        const jx = -(sh.dy / Math.max(8.0, ry)) * (26.0 * stretchX) + Math.cos(sh.phase) * (28.0 * stretchX);
        const jy = (sh.dx / Math.max(14.0, rx)) * (13.0 * compressY) + Math.sin(sh.phase * 1.29) * (16.0 * compressY);
        sh.vx = (sh.vx + jx * dt) * damp;
        sh.vy = (sh.vy + jy * dt) * damp;
        sh.dx += sh.vx * dt;
        sh.dy += sh.vy * dt;
        const ellNorm = Math.hypot(sh.dx / (rx * 0.92), sh.dy / (ry * 0.92));
        if (ellNorm > 1.0) {
          sh.dx /= ellNorm;
          sh.dy /= ellNorm;
        }
      }
    }
  } else if (state.subMode === "particle_beam") {
    // Particle Beam Mode: Run cascading nuclear breakdown for Helium-4 / Helion-3 nuclei
    if (isRunning && sp.Z >= 2) {
      advanceCascadingSpallation(sp, kin.gamma, 45, 25, 1.5, 0.8);
    }
  }

  Object.assign(step, { qZ, qC, kin, B_req, magnetLimited, tidalStrain });
}

// A material sphere's internal temperature (MODE.systemTemperature); a beam has the shared emittance
// temperature (null)
function accelSystemTemperature({ sp, kin, dt }) {
  if (state.subMode !== "material_sphere") return null;
  let tempK, thermalIdx;
  const r = sp.radius_m || 1e-9;
  const E_dep = CONST.e * Math.min(0.5 * (14.0 * CONST.m_u / CONST.e) * kin.v * kin.v, 150.0 * (2.0 * r / 1e-9) * (kin.beta / (0.015 + kin.beta)));
  const P_coll = CONST.n_gas * Math.PI * r * r * kin.v * E_dep;
  const P_em = 5.0e12 * (4.0 / 3.0) * Math.PI * Math.pow(r, 3) * kin.u * kin.u;
  const T_eq = Math.pow(Math.pow(CONST.T_wall, 4) + (P_coll + P_em) / (4.0 * Math.PI * r * r * (sp.emis || 0.05) * CONST.sigmaSB), 0.25);
  if (state.running) {
    state.T_int = T_eq + (state.T_int - T_eq) * Math.exp(-dt / 0.5);
  }
  tempK = state.T_int;
  const T_br = sp.T_break || 4000;
  if (tempK <= CONST.T_wall) thermalIdx = 0;
  else if (tempK <= T_br) thermalIdx = 0.82 * Math.log(tempK / CONST.T_wall) / Math.log(T_br / CONST.T_wall);
  else thermalIdx = Math.min(1.0, 0.82 + 0.18 * Math.log(tempK / T_br) / Math.log(2.5));
  return { tempK, thermalIdx };
}

// Dose rate scale (MODE.doseBunchScale): a particle beam by its size N, a sphere by its charge
function accelDoseBunchScale(qZ) {
  return state.subMode === "particle_beam"
    ? 0.45 + 0.55 * Math.pow(state.particleN / 120.0, 0.35)
    : 1.0 + 0.25 * Math.log10(Math.max(1, qZ));
}

// Key moments of a running beam (MODE.recordRunMoments): X-ray and hard-γ synchrotron light
function accelRecordRunMoments(eps_c_eV) {
  if (eps_c_eV >= 124.0) {
    recordKeyMoment("sync_xray", "X-Ray Sync (εc ≥ 124 eV)", "#22d3ee");
  }
  if (eps_c_eV >= 100000.0) {
    recordKeyMoment("sync_gamma", "Hard γ Sync (εc ≥ 100 keV)", "#fde047");
  }
}

// Reset (MODE.onReset): the injected species' charge and nucleus, no debris, no sparks
function accelOnReset() {
  state.fragmented = false;
  state.debrisShards = [];
  state.nuclearBroken = false;
  state.transmutationInfo = null;
  state.secondarySparks = [];
  const sp = getActiveAccelSpecies();
  state.dynamicChargeE = sp.charge_e;
  state.activeNuclide = initActiveNuclideFromSpecies(sp);
  const pillEl = document.getElementById("transmutePillVpB");
  if (pillEl) pillEl.classList.add("hidden");
}
