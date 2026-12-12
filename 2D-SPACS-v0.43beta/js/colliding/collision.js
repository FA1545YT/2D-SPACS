// =============================================================================
// COLLIDING MODE — COLLISION KINEMATICS, EVENTS & THE EVENT LOG (colliding.html)
// =============================================================================
// What a collision makes comes from data/collision-matrix.json (by pair family and energy regime) and
// data/created-particles.json; element names from data/elements.json; readable names from data/labels.json.
// Readable names for codes (data/labels.json); an unknown code just loses its underscores
function humanizeCodeText(str) {
  if (!str) return "";
  if (HUMAN_CODE_MAP[str]) return HUMAN_CODE_MAP[str];
  return String(str).replace(/_/g, " ");
}

// =============================================================================
// 5. COLLISION KINEMATICS, RAMBO PHASE-SPACE & DETECTOR TRACK SOLVER
// =============================================================================
const DETECTOR_RADII_M = {
  beampipe: 0.029, tracker: 1.10, ecalIn: 1.29, ecalOut: 1.75,
  hcalIn: 1.77, hcalOut: 2.95, solenoidOut: 3.80, muonOut: 7.40
};
const B_INNER_T = 3.8;
const B_OUTER_T = -2.0;
const CURVATURE_MEV_PER_TM = 299.792458;

function computeCollisionKinematics(mA, uA, mB, uB, geometry) {
  const gammaA = Math.hypot(1.0, uA);
  const TA = mA * (uA * uA) / (gammaA + 1.0);
  const pA = mA * uA;
  const isFT = geometry === "FIXED_TARGET";
  const uB_eff = isFT ? 0.0 : uB;
  const gammaB = Math.hypot(1.0, uB_eff);
  const TB = isFT ? 0.0 : mB * (uB_eff * uB_eff) / (gammaB + 1.0);
  const pB = isFT ? 0.0 : mB * uB_eff;
  const M_sum = mA + mB;
  const delta_s = isFT ? 2.0 * mB * TA : 2.0 * (mA * TB + mB * TA + TA * TB + pA * pB);
  const sqrt_s = Math.hypot(M_sum, Math.sqrt(Math.max(0.0, delta_s)));
  const Q_cm = delta_s / (sqrt_s + M_sum);
  const E_tot = M_sum + TA + TB;
  const Pz_tot = pA - pB;
  const betaA = uA / gammaA;
  const betaB = uB_eff / gammaB;
  const gamma_rel = gammaA * gammaB * (1.0 + betaA * betaB);
  const E_rel_MeV_per_u = CONST.u_to_MeV * Math.max(0.0, gamma_rel - 1.0);
  return {
    sqrt_s, Q_cm, delta_s, TA, TB, pA, pB, gammaA, gammaB,
    gamma_rel, E_rel_MeV_per_u,
    gamma_cm: E_tot / sqrt_s,
    u_cm: [0.0, 0.0, Pz_tot / sqrt_s]
  };
}

function classifyPairFamily(spA, spB) {
  const cA = spA.catCode, cB = spB.catCode;
  const isMeso = c => c === "C07" || c === "C08" || c === "C09" || c === "C10";
  const isHeavy = c => c === "C03" || c === "C04" || c === "C05" || c === "C06";
  if (isMeso(cA) || isMeso(cB)) return "COMPOSITE_MESO";
  if (cA === "C01" && cB === "C01") return "LEP_LEP";
  if (cA === "C01" || cB === "C01") return "LEP_HAD_NUC";
  if (cA === "C02" && cB === "C02") return "HAD_HAD";
  if (isHeavy(cA) && isHeavy(cB)) return "HEAVY_HEAVY_ION";
  return "HAD_HEAVY_ION";
}

// The energy regimes from lowest to highest (the regimes of data/collision-matrix.json)
const ENERGY_REGIMES = Object.freeze(["R1_ATOMIC_CHEM", "R2_NUCLEAR_RES", "R3_EW_DIS_QGP_ONSET", "R4_MULTI_TEV_FRONTIER"]);

function classifyEnergyRegime(Q_cm_MeV, sqrt_s_MeV) {
  if (Q_cm_MeV < 12.0) return "R1_ATOMIC_CHEM";
  if (Q_cm_MeV < 2500.0) return "R2_NUCLEAR_RES";
  if (sqrt_s_MeV < 340000.0) return "R3_EW_DIS_QGP_ONSET";
  return "R4_MULTI_TEV_FRONTIER";
}

// The energy a reaction channel's "min" (MeV) is compared with, and the most the extra shower particles may
// weigh: the kinetic energy one colliding pair brings into the centre of mass. Anything made of nucleons
// (nuclei, molecules, grains) counts per nucleon, because new particles are made in single nucleon–nucleon
// collisions: gold on gold at RHIC's 100 GeV/u makes a quark-gluon plasma, not Higgs bosons.
function channelEnergyMeV(spA, uA, spB, uB, geometry) {
  const perNucleon = sp => {
    const nucleons = Math.round(sp.mass_u || 0);
    return nucleons >= 2 ? speciesMassMeV(sp) / nucleons : speciesMassMeV(sp);
  };
  return computeCollisionKinematics(perNucleon(spA), uA, perNucleon(spB), uB, geometry).Q_cm;
}

// Coulomb-barrier fusion window: two single nuclei fuse when they meet at this energy per nucleon (MeV/u)
const FUSION_WINDOW_MEV_PER_U = Object.freeze({ min: 3.5, max: 9.5 });

function isInFusionWindow(ePerU) {
  return ePerU >= FUSION_WINDOW_MEV_PER_U.min && ePerU <= FUSION_WINDOW_MEV_PER_U.max;
}

// What two single nuclei fuse into, or null if they can't: Z₁ + Z₂ must be a listed element (≤ 122), and the
// compound nucleus evaporates 1–3 neutrons but keeps at least Z − 1 of its own (so p + p does not fuse,
// p + d gives ³He + γ and d + t gives ⁴He + n). Protons and neutrons are conserved.
function fusionProduct(spA, spB) {
  const isNucleus = sp => sp.Z >= 1 && (sp.n_atoms || 1) === 1;
  if (!isNucleus(spA) || !isNucleus(spB)) return null;
  const Z = spA.Z + spB.Z;
  if (Z > 122) return null;
  const A_sum = (spA.A || Math.round(spA.mass_u)) + (spB.A || Math.round(spB.mass_u));
  const spareN = (A_sum - Z) - (Z - 1);
  if (spareN < 0) return null;
  const evapN = Math.min(A_sum >= 220 ? 3 : (A_sum >= 50 ? 2 : 1), spareN);
  return { Z, A: A_sum - evapN, evapN };
}

// Picks one decay of a particle, each as often as its branching ratio "br" (data/created-particles.json)
function pickDecayMode(decays) {
  const total = decays.reduce((sum, d) => sum + (d.br > 0 ? d.br : 0), 0);
  if (!(total > 0)) return decays[Math.floor(Math.random() * decays.length)];
  let r = Math.random() * total;
  for (const d of decays) {
    r -= d.br > 0 ? d.br : 0;
    if (r <= 0) return d;
  }
  return decays[decays.length - 1];
}

function solveRamboMassive(E_cm, masses) {
  const N = masses.length;
  const sumM = masses.reduce((a, b) => a + b, 0.0);
  const E_eff = Math.max(E_cm, sumM + 20.0);
  if (N === 1) return [[E_eff, 0, 0, 0]];
  if (N === 2) {
    const [m1, m2] = masses;
    const t1 = Math.max(0.0, (E_eff - (m1 + m2)) * (E_eff + (m1 + m2)));
    const t2 = Math.max(0.0, (E_eff - Math.abs(m1 - m2)) * (E_eff + Math.abs(m1 - m2)));
    const pStar = Math.sqrt(t1 * t2) / (2.0 * E_eff);
    const phi = TWO_PI * Math.random();
    const px = pStar * Math.cos(phi), py = pStar * Math.sin(phi);
    return [[Math.hypot(pStar, m1), px, py, 0], [Math.hypot(pStar, m2), -px, -py, 0]];
  }
  const q0 = new Float64Array(N), qx = new Float64Array(N), qy = new Float64Array(N), qz = new Float64Array(N);
  let Q0 = 0, Qx = 0, Qy = 0, Qz = 0;
  for (let i = 0; i < N; i++) {
    const cosTh = (Math.random() - 0.5) * 0.6; // Concentrate near transverse detector plane
    const sinTh = Math.sqrt(Math.max(0.0, 1.0 - cosTh * cosTh));
    const phi = TWO_PI * Math.random();
    const w = -Math.log(Math.max(1e-12, Math.random() * Math.random()));
    q0[i] = w; qx[i] = w * sinTh * Math.cos(phi); qy[i] = w * sinTh * Math.sin(phi); qz[i] = w * cosTh;
    Q0 += q0[i]; Qx += qx[i]; Qy += qy[i]; Qz += qz[i];
  }
  const M = Math.sqrt(Math.max(1e-20, Q0 * Q0 - (Qx * Qx + Qy * Qy + Qz * Qz)));
  const bx = -Qx / M, by = -Qy / M, bz = -Qz / M, gamma = Q0 / M, a = 1.0 / (1.0 + gamma), scale = E_eff / M;
  const k0 = new Float64Array(N), kx = new Float64Array(N), ky = new Float64Array(N), kz = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const bq = bx * qx[i] + by * qy[i] + bz * qz[i];
    const fac = q0[i] + a * bq;
    k0[i] = scale * (gamma * q0[i] + bq);
    kx[i] = scale * (qx[i] + bx * fac);
    ky[i] = scale * (qy[i] + by * fac);
    kz[i] = scale * (qz[i] + bz * fac);
  }
  const xi = Math.sqrt(Math.max(0.05, 1.0 - Math.pow(sumM / E_eff, 2)));
  return Array.from({ length: N }, (_, i) => [Math.hypot(masses[i], xi * k0[i]), xi * kx[i], xi * ky[i], xi * kz[i]]);
}

function buildDetectorTrack(particle, def, pxPerMeter) {
  const [E, px, py] = particle.p4;
  const pT = Math.max(80.0, Math.hypot(px, py));
  const phi0 = Math.atan2(py, px);
  const q = typeof def.q === "number" ? def.q : 0;
  let R_stop = DETECTOR_RADII_M.hcalOut, calLayer = "HCAL";
  if (def.layer === "ESCAPES_MISSING_ET") return { type:"INVISIBLE", pT, phi0, def, particle };
  if (def.layer.includes("ECAL")) {
    R_stop = DETECTOR_RADII_M.ecalIn + 0.65 * (DETECTOR_RADII_M.ecalOut - DETECTOR_RADII_M.ecalIn);
    calLayer = "ECAL";
  } else if (def.layer === "MUON_CHAMBERS") {
    R_stop = DETECTOR_RADII_M.muonOut;
    calLayer = "MUON";
  } else if (def.layer.includes("BEAMPIPE") || def.layer.includes("PIXEL")) {
    R_stop = DETECTOR_RADII_M.tracker * 0.55;
    calLayer = "TRACKER";
  }
  const isGoldFusion = def.id === "fused_compound_nucleus";
  if (q === 0) {
    return {
      type:"NEUTRAL_RAY",
      x1_m: R_stop * Math.cos(phi0),
      y1_m: R_stop * Math.sin(phi0),
      calLayer, hitPhi: phi0, energy_MeV: E, def, particle, isGoldFusion
    };
  }
  const r_in = pT / (CURVATURE_MEV_PER_TM * Math.abs(q) * Math.abs(B_INNER_T));
  const s_in = Math.sign(q * B_INNER_T);
  if (r_in * pxPerMeter > 8.0e4) {
    return {
      type:"CHARGED_STRAIGHT_STIFF",
      x1_m: R_stop * Math.cos(phi0),
      y1_m: R_stop * Math.sin(phi0),
      charge_e: q, calLayer, hitPhi: phi0, energy_MeV: E, def, particle, isGoldFusion
    };
  }
  const xc = s_in * r_in * Math.sin(phi0);
  const yc = -s_in * r_in * Math.cos(phi0);
  const th0 = Math.atan2(-yc, -xc);
  const R_innerTarget = Math.min(R_stop, DETECTOR_RADII_M.solenoidOut);
  if (2.0 * r_in < R_innerTarget) {
    return {
      type:"CHARGED_CURLER",
      xc, yc, r: r_in,
      canvasStart: -th0, canvasEnd: -th0 + s_in * TWO_PI, ccw: s_in < 0,
      charge_e: q, calLayer:"NONE", hitPhi: phi0, energy_MeV: E, def, particle, isGoldFusion
    };
  }
  const alphaIn = 2.0 * Math.asin(Math.max(-1.0, Math.min(1.0, R_innerTarget / (2.0 * r_in))));
  const xExit = xc + r_in * Math.cos(th0 - s_in * alphaIn);
  const yExit = yc + r_in * Math.sin(th0 - s_in * alphaIn);
  const phiExit = phi0 - s_in * alphaIn;
  const hitPhi = Math.atan2(yExit, xExit);
  const innerArc = {
    xc, yc, r: r_in,
    canvasStart: -th0,
    canvasEnd: -(th0 - s_in * alphaIn),
    ccw: s_in < 0
  };
  if (R_stop <= DETECTOR_RADII_M.solenoidOut) {
    return {
      type:"CHARGED_ARC", ...innerArc,
      charge_e: q, calLayer, hitPhi, xHit_m: xExit, yHit_m: yExit, energy_MeV: E, def, particle, isGoldFusion
    };
  }
  const s_out = -s_in;
  const r_out = r_in * Math.abs(B_INNER_T / B_OUTER_T);
  const xc2 = xExit + s_out * r_out * Math.sin(phiExit);
  const yc2 = yExit - s_out * r_out * Math.cos(phiExit);
  const d = Math.hypot(xc2, yc2);
  const cosPsi = Math.max(-1.0, Math.min(1.0, (d * d + r_out * r_out - R_stop * R_stop) / (2.0 * d * r_out)));
  const psi = Math.acos(cosPsi);
  const thC2Origin = Math.atan2(-yc2, -xc2);
  const thC2Sol = Math.atan2(yExit - yc2, xExit - xc2);
  const fwd = (a, b, s) => (((-s) * (b - a)) % TWO_PI + TWO_PI) % TWO_PI;
  const alphaOut = Math.min(fwd(thC2Sol, thC2Origin + psi, s_out), fwd(thC2Sol, thC2Origin - psi, s_out));
  return {
    type:"MUON_SCURVE",
    inner: innerArc,
    outer: {
      xc: xc2, yc: yc2, r: r_out,
      canvasStart: -thC2Sol,
      canvasEnd: -(thC2Sol - s_out * alphaOut),
      ccw: s_out < 0
    },
    charge_e: q, calLayer:"MUON", hitPhi, energy_MeV: E, def, particle
  };
}

function executeVertexCollision() {
  silenceBeamHum();
  playCollisionPuff();
  haptic("impact", "heavy");
  if (state.telemetryHistory.length === 0) {
    pushTelemetrySnapshot(true, "Start");
  }

  const spA = getSpeciesById(state.projAId);
  const spB = getSpeciesById(state.projBId);
  const mA = speciesMassMeV(spA);
  const mB = speciesMassMeV(spB);
  const kin = kinematicsFromEta(state.eta);
  const uA = Math.max(0.01, kin.u);
  const uB = state.colliderGeo === "FIXED_TARGET" ? 0.0 : uA;
  const cKin = computeCollisionKinematics(mA, uA, mB, uB, state.colliderGeo);
  state.radSpike_mSv = Math.max(state.radSpike_mSv, 28.0 + 85.0 * Math.log10(1.0 + Math.max(1.0, cKin.Q_cm)));

  // Check for Coulomb-Barrier Nuclear Fusion Window (3.5 MeV/u to 9.5 MeV/u) between two atomic nuclei
  const ePerU = cKin.E_rel_MeV_per_u;
  const fused = isInFusionWindow(ePerU) ? fusionProduct(spA, spB) : null;
  if (fused) {
    const Z_new = fused.Z;
    const A_new = fused.A;
    const evapN = fused.evapN;
    const elInfo = lookupElement(Z_new);
    const supA = toSuperscriptNum(A_new);
    const fusedSym = `${supA}${elInfo.sym}`;
    const decayModeStr = Z_new >= 104
      ? "→ α + α + Spontaneous Fission"
      : Z_new >= 84
      ? "→ α + γ Ground-State Cascade"
      : "→ γ Cascade (β⁺ / EC if Unstable)";

    // Update dynamic compound nucleus entry in CREATED_PARTICLES
    CREATED_PARTICLES.fused_compound_nucleus = {
      id: "fused_compound_nucleus",
      name: `[${elInfo.name}, Z=${Z_new}] — Compound Fusion (${decayModeStr})`,
      symbol: fusedSym,
      cat: "compound_fusion",
      mass: A_new * CONST.u_to_MeV,
      q: Math.max(1, Math.min(Z_new, Math.abs(spA.charge_e) + Math.abs(spB.charge_e))),
      tau: null,
      th: 0.0,
      layer: "BEAMPIPE_OR_INNER_TRACKER",
      decays: []
    };

    const finalIds = ["fused_compound_nucleus"];
    for (let i = 0; i < evapN; i++) finalIds.push("neutron");
    finalIds.push("gamma", "gamma");

    const allProducedIds = new Set(finalIds);
    if (Z_new === 79) allProducedIds.add("Au_79");
    if (Z_new === 114) allProducedIds.add("Fl_114");
    if (Z_new === 118) allProducedIds.add("Og_118");
    updateDiscoveryTracker(allProducedIds);

    const masses = finalIds.map(id => (CREATED_PARTICLES[id] || CREATED_PARTICLES.gamma).mass);
    const momenta = solveRamboMassive(Math.max(cKin.sqrt_s, masses.reduce((a, b) => a + b, 0) + 45.0), masses);
    // Give the heavy fused compound nucleus a visible golden recoil transverse momentum in the inner tracker
    const recoilPhi = Math.random() * TWO_PI;
    const recoilPt = 650.0 * Math.max(1, CREATED_PARTICLES.fused_compound_nucleus.q);
    momenta[0][1] = recoilPt * Math.cos(recoilPhi);
    momenta[0][2] = recoilPt * Math.sin(recoilPhi);

    const createdList = finalIds.map((id, idx) => ({
      id,
      def: CREATED_PARTICLES[id] || CREATED_PARTICLES.gamma,
      p4: momenta[idx]
    }));

    const T_peak_K = 4.2e10; // Compound nucleus thermal equilibrium (~3.6 MeV)
    state.lastCollisionEvent = {
      spA, spB,
      geometry: state.colliderGeo,
      sqrt_s_MeV: cKin.sqrt_s,
      Q_cm_MeV: cKin.Q_cm,
      ePerU_MeV: ePerU,
      family: "COULOMB_BARRIER_FUSION",
      regimeKey: "R_FUSION_WINDOW",
      mechanism: "compound_nucleus_fusion_evaporation",
      thermalModel: "COMPOUND_NUCLEUS",
      T_peak_K,
      createdList,
      promptParentLog: [{
        parentId: "fused_compound_nucleus",
        text: `${spA.symbol} + ${spB.symbol} (${ePerU.toFixed(2)} MeV/u) → ${fusedSym} [${elInfo.name}, Z=${Z_new}]${evapN > 0 ? ` + ${evapN}n⁰` : ""} + 2γ`
      }],
      multiplicity: createdList.length,
      fusedSummary: `${fusedSym} (${elInfo.name}, Z=${Z_new})`
    };
    state.collidePhase = "PHASE_3_DETECTOR";
    state.collisionTimePost = 0.0;
    state.highlightedTrackIdx = -1;
    state.lastTelemetryTempK = T_peak_K;
    recordKeyMoment(`fusion_${fusedSym}_${state.keyMoments.length}`, `Fusion: ${fusedSym} (Z=${Z_new})`, "#fde047");
    renderCollisionLog(state.lastCollisionEvent);
    return;
  }

  const family = classifyPairFamily(spA, spB);
  let regimeKey = classifyEnergyRegime(cKin.Q_cm, cKin.sqrt_s);
  let regimeObj = COLLISION_MATRIX[family][regimeKey];

  // Keep the reaction channels the energy allows (each needs its "min"). If none, the collision behaves
  // like the regime below: gold on gold at RHIC makes plasma (R3), slow heavy ions just repel (R1).
  const E_pair = channelEnergyMeV(spA, uA, spB, uB, state.colliderGeo);
  let eligible = regimeObj.channels.filter(ch => !ch.min || E_pair >= ch.min);
  for (let i = ENERGY_REGIMES.indexOf(regimeKey) - 1; eligible.length === 0 && i >= 0; i--) {
    const lower = COLLISION_MATRIX[family][ENERGY_REGIMES[i]];
    const lowerEligible = lower.channels.filter(ch => !ch.min || E_pair >= ch.min);
    if (lowerEligible.length > 0) {
      regimeKey = ENERGY_REGIMES[i];
      regimeObj = lower;
      eligible = lowerEligible;
    }
  }
  const pool = eligible.length > 0 ? eligible : regimeObj.channels;
  const totW = pool.reduce((s, c) => s + c.w, 0);
  let r = Math.random() * totW, chosen = pool[0];
  for (const ch of pool) {
    r -= ch.w;
    if (r <= 0) { chosen = ch; break; }
  }

  // Expand primary channel & prompt decays (W, Z, H, top, QGP)
  const finalIds = [];
  const promptParentLog = [];
  const allProducedIds = new Set();
  for (const rawId of chosen.out) {
    const def = CREATED_PARTICLES[rawId] || CREATED_PARTICLES.gamma;
    allProducedIds.add(def.id);
    if (def.decays && def.decays.length > 0 && def.tau && def.tau < 1e-12) {
      const dMode = pickDecayMode(def.decays);
      promptParentLog.push({
        parentId: def.id,
        text: `${def.symbol} (${def.name}) → ${dMode.out.map(x => (CREATED_PARTICLES[x]||def).symbol).join(' + ')}`
      });
      for (const dId of dMode.out) allProducedIds.add(dId);
      finalIds.push(...dMode.out);
    } else {
      finalIds.push(def.id);
    }
  }

  // Add realistic shower multiplicity scaling with sqrt_s; a shower particle is only added while the energy
  // of one colliding pair can still pay for its mass (no pions below the pion threshold)
  const extraCount = Math.min(26, Math.floor(2.2 * Math.log10(Math.max(10, cKin.Q_cm + 10))));
  const showerPool = family === "LEP_LEP"
    ? ["gamma", "e_minus", "e_plus", "mu_minus", "mu_plus"]
    : ["pi_plus", "pi_minus", "pi_zero", "K_plus", "K_minus", "gamma", "proton", "neutron"];
  let showerBudget = E_pair;
  for (let i = 0; i < extraCount; i++) {
    const sId = showerPool[i % showerPool.length];
    const sMass = (CREATED_PARTICLES[sId] || CREATED_PARTICLES.gamma).mass;
    if (sMass > showerBudget) continue;
    showerBudget -= sMass;
    finalIds.push(sId);
    allProducedIds.add(sId);
  }

  // Update Rare Particle Discovery Tracker badges
  updateDiscoveryTracker(allProducedIds);

  const masses = finalIds.map(id => (CREATED_PARTICLES[id] || CREATED_PARTICLES.gamma).mass);
  const momenta = solveRamboMassive(Math.max(1500, Math.min(8500, cKin.sqrt_s)), masses);

  const createdList = finalIds.map((id, idx) => ({
    id,
    def: CREATED_PARTICLES[id] || CREATED_PARTICLES.gamma,
    p4: momenta[idx]
  }));

  // Compute peak fireball temperature in Kelvin
  const T_peak_K = Math.min(1.0e13, 300.0 + 4.5e7 * Math.pow(Math.max(1.0, cKin.Q_cm), 0.72));

  state.lastCollisionEvent = {
    spA, spB,
    geometry: state.colliderGeo,
    sqrt_s_MeV: cKin.sqrt_s,
    Q_cm_MeV: cKin.Q_cm,
    family,
    regimeKey,
    mechanism: regimeObj.mech,
    thermalModel: regimeObj.T_model,
    T_peak_K,
    createdList,
    promptParentLog,
    multiplicity: createdList.length
  };
  state.collidePhase = "PHASE_3_DETECTOR";
  state.collisionTimePost = 0.0;
  state.highlightedTrackIdx = -1;
  state.lastTelemetryTempK = T_peak_K;

  // Record Colliding Mode Impact & Milestone Key Moment
  let impactLabel = `Impact: ${spA.symbol}+${spB.symbol}`;
  let impactColor = "#fb7185";
  if (allProducedIds.has("H_zero")) { impactLabel = "Discovery: H⁰ Higgs Boson"; impactColor = "#fde047"; }
  else if (allProducedIds.has("top_quark") || allProducedIds.has("antitop_quark")) { impactLabel = "Discovery: t / t̄ Top Quark"; impactColor = "#fde047"; }
  else if (allProducedIds.has("Z_zero")) { impactLabel = "Discovery: Z⁰ Boson"; impactColor = "#fde047"; }
  else if (allProducedIds.has("W_plus") || allProducedIds.has("W_minus")) { impactLabel = "Discovery: W± Boson"; impactColor = "#fde047"; }
  else if (allProducedIds.has("qgp_fireball")) { impactLabel = "QGP Fireball Deconfinement"; impactColor = "#fde047"; }
  recordKeyMoment(`collide_impact_${state.keyMoments.length}`, impactLabel, impactColor);

  renderCollisionLog(state.lastCollisionEvent);
}

function formatCleanSymbol(sym) {
  return String(sym).replace(/_S/g, " (Short)").replace(/_L/g, " (Long)").replace(/_/g, " ");
}

// RARE_GOLD_IDS (highlighted in gold): the created particles marked "rare" in data/created-particles.json

function getParticleBadgeClass(id, def) {
  if (RARE_GOLD_IDS.has(id)) return "tag-gold";
  const q = typeof def.q === "number" ? def.q : 0;
  if (q > 0) return "tag-pos";
  if (q < 0) return "tag-neg";
  return "tag-neu";
}

function getSymbolColorHex(id, def) {
  if (RARE_GOLD_IDS.has(id)) return "#fde047";
  const q = typeof def.q === "number" ? def.q : 0;
  if (q > 0) return "#38bdf8";
  if (q < 0) return "#f472b6";
  return "#34d399";
}

function getDetectorLayerPillClass(layerCode) {
  const L = String(layerCode || "");
  if (L.includes("MUON")) return "layer-muon";
  if (L.includes("HCAL")) return "layer-hcal";
  if (L.includes("ECAL")) return "layer-ecal";
  return "layer-tracker";
}

function renderCollisionLog(ev) {
  const lbl = document.getElementById("lblEventRegime");
  lbl.textContent = `${humanizeCodeText(ev.family)} • ${humanizeCodeText(ev.regimeKey)}`;
  const box = document.getElementById("eventLogBox");
  const sStr = formatEnergyMeV(ev.sqrt_s_MeV);

  const counts = {};
  for (const item of ev.createdList) {
    counts[item.id] = (counts[item.id] || 0) + 1;
  }
  const tagsHtml = Object.keys(counts).map(id => {
    const d = CREATED_PARTICLES[id];
    const cleanSym = formatCleanSymbol(d.symbol);
    const cleanLayer = humanizeCodeText(d.layer);
    const badgeCls = getParticleBadgeClass(id, d);
    const layerCls = getDetectorLayerPillClass(d.layer);
    const symCol = getSymbolColorHex(id, d);
    const decStr = d.decays && d.decays.length
      ? ` <span class="decay-chain">→ ${d.decays[0].out.map(x => {
          const cd = CREATED_PARTICLES[x] || d;
          return `<b style="color:${getSymbolColorHex(x, cd)};">${formatCleanSymbol(cd.symbol)}</b>`;
        }).join(" + ")}</span>`
      : "";
    return `<span class="log-tag ${badgeCls}" title="${d.name} | Detector: ${cleanLayer}"><span><b style="color:#fff;">${counts[id]}×</b> <b style="color:${symCol};font-size:11.5px;">${cleanSym}</b> <span style="color:var(--text);">${d.name}</span> <span class="layer-pill ${layerCls}">${cleanLayer}</span>${decStr}</span><button class="help-q-btn" data-help="${id}" type="button" aria-label="Help: ${d.name}">?</button></span>`;
  }).join(" ");

  const decayHtml = ev.promptParentLog.length
    ? `<div style="font-size:10.5px;display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-top:4px;"><span style="color:var(--muted);font-weight:700;">Rare Vertex Discoveries:</span>${ev.promptParentLog.map(p => {
        const pd = CREATED_PARTICLES[p.parentId] || CREATED_PARTICLES.H_zero;
        const badgeCls = getParticleBadgeClass(p.parentId, pd);
        return `<span class="log-tag ${badgeCls}"><span>✨ <b>${p.text}</b></span><button class="help-q-btn" data-help="${p.parentId}" type="button" aria-label="Help: ${pd.name}">?</button></span>`;
      }).join(" ")}</div>`
    : "";

  const geoClean = humanizeCodeText(ev.geometry);
  const mechClean = humanizeCodeText(ev.mechanism);

  // Prepend only the new entry: the existing log is no longer re-serialized and re-parsed on every collision.
  box.insertAdjacentHTML("afterbegin", `
    <div class="log-entry">
      <div style="font-weight:700;font-size:11.5px;"><span style="color:#38bdf8;">${ev.spA.symbol} + ${ev.spB.symbol}</span> <span style="color:var(--muted);">(${geoClean})</span> — <span style="color:#fbbf24;">√s = ${sStr}</span></div>
      <div style="color:var(--muted);font-size:10.5px;margin-top:2px;">Reaction: <strong style="color:#34d399;">${mechClean}</strong> | Peak Temp = <strong style="color:#fb7185;">${ev.T_peak_K.toExponential(2)} K</strong></div>
      ${decayHtml}
      <div style="margin-top:5px;">${tagsHtml}</div>
    </div>
  `);
}
