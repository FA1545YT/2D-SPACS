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
// 5. COLLISION KINEMATICS, PHASE SPACE, DECAYS, CONSERVATION & DETECTOR TRACK SOLVER
// =============================================================================
const DETECTOR_RADII_M = {
  beampipe: 0.029, tracker: 1.10, ecalIn: 1.29, ecalOut: 1.75,
  hcalIn: 1.77, hcalOut: 2.95, solenoidOut: 3.80, muonOut: 7.40
};
const B_INNER_T = 3.8;
const B_OUTER_T = -2.0;
const CURVATURE_MEV_PER_TM = 299.792458;
// The hottest fireball: about what gold on gold reaches at RHIC (4 × 10¹² K)
const T_FIREBALL_MAX_K = 4.0e12;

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
  return nucleonPairKinematics(spA, uA, spB, uB, geometry).Q_cm;
}

// Made of nucleons: nuclei, molecules and grains (2 u or more), not e±, p⁺ or a single nucleon
function isMadeOfNucleons(sp) {
  return Math.round(sp.mass_u || 0) >= 2;
}

// The kinematics of one colliding nucleon pair (√s_NN, as quoted for RHIC and LHC heavy ions): each object
// made of nucleons counts as one nucleon of its average mass; e± and p⁺ count as themselves
function nucleonPairKinematics(spA, uA, spB, uB, geometry) {
  const perNucleon = sp => speciesMassMeV(sp) / (isMadeOfNucleons(sp) ? Math.round(sp.mass_u) : 1);
  return computeCollisionKinematics(perNucleon(spA), uA, perNucleon(spB), uB, geometry);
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

// A random direction for an emitted particle, leaning towards the detector's transverse plane (|cos θ| ≤ 0.3)
// so that the tracks show up well in the end-on view
function randomDisplayDirection() {
  const cosTh = (Math.random() - 0.5) * 0.6;
  const sinTh = Math.sqrt(1.0 - cosTh * cosTh);
  const phi = TWO_PI * Math.random();
  return [sinTh * Math.cos(phi), sinTh * Math.sin(phi), cosTh];
}

// The momentum (MeV/c) of each of two bodies with masses m1 and m2 that share the energy E in their rest frame
function twoBodyMomentum(E, m1, m2) {
  const t1 = Math.max(0.0, (E - (m1 + m2)) * (E + (m1 + m2)));
  const t2 = Math.max(0.0, (E - (m1 - m2)) * (E + (m1 - m2)));
  return Math.sqrt(t1 * t2) / (2.0 * E);
}

// Four-momenta [E, px, py, pz] (MeV) of particles with these masses that share the energy E in their common rest
// frame: the momenta add up to zero and the energies to E exactly (E must be at least the sum of the masses).
// Two bodies fly back to back in the transverse plane. Three or more follow RAMBO (random massless momenta,
// brought to their rest frame), then every momentum is scaled by one factor ξ so that the masses fit.
function phaseSpaceMomenta(E, masses) {
  const N = masses.length;
  if (N === 0) return [];
  const sumM = masses.reduce((a, b) => a + b, 0.0);
  const E_eff = Math.max(E, sumM);
  if (N === 1) return [[E_eff, 0.0, 0.0, 0.0]];
  if (N === 2) {
    const pStar = twoBodyMomentum(E_eff, masses[0], masses[1]);
    const phi = TWO_PI * Math.random();
    const px = pStar * Math.cos(phi), py = pStar * Math.sin(phi);
    return [[Math.hypot(pStar, masses[0]), px, py, 0.0], [Math.hypot(pStar, masses[1]), -px, -py, 0.0]];
  }
  const q = [];
  let Q0 = 0.0, Qx = 0.0, Qy = 0.0, Qz = 0.0;
  for (let i = 0; i < N; i++) {
    const [dx, dy, dz] = randomDisplayDirection();
    const w = -Math.log(Math.max(1e-12, Math.random() * Math.random()));
    q.push([w, w * dx, w * dy, w * dz]);
    Q0 += w; Qx += w * dx; Qy += w * dy; Qz += w * dz;
  }
  const M = Math.sqrt(Math.max(1e-20, Q0 * Q0 - (Qx * Qx + Qy * Qy + Qz * Qz)));
  const bx = -Qx / M, by = -Qy / M, bz = -Qz / M, g = Q0 / M, a = 1.0 / (1.0 + g), scale = E_eff / M;
  const k = q.map(([q0, qx, qy, qz]) => {
    const bq = bx * qx + by * qy + bz * qz;
    const fac = q0 + a * bq;
    return [scale * (qx + bx * fac), scale * (qy + by * fac), scale * (qz + bz * fac)];
  });
  // Solve Σ √(m² + ξ²k²) = E for ξ: at ξ = 0 the sum is Σm ≤ E and at ξ = 1 it is ≥ Σk = E, so ξ lies in [0, 1]
  const kAbs = k.map(v => Math.hypot(v[0], v[1], v[2]));
  let lo = 0.0, hi = 1.0, xi = Math.sqrt(Math.max(0.0, 1.0 - (sumM / E_eff) * (sumM / E_eff)));
  for (let it = 0; it < 80; it++) {
    let f = -E_eff, df = 0.0;
    for (let i = 0; i < N; i++) {
      const e = Math.hypot(masses[i], xi * kAbs[i]);
      f += e;
      if (e > 0.0) df += xi * kAbs[i] * kAbs[i] / e;
    }
    if (Math.abs(f) <= 1e-13 * E_eff) break;
    if (f > 0.0) hi = xi; else lo = xi;
    let next = df > 0.0 ? xi - f / df : 0.5 * (lo + hi);
    if (!(next > lo && next < hi)) next = 0.5 * (lo + hi);
    xi = next;
  }
  return k.map((v, i) => [Math.hypot(masses[i], xi * kAbs[i]), xi * v[0], xi * v[1], xi * v[2]]);
}

// Boosts the four-momentum p from the rest frame of a parent (four-momentum P, mass m) into the frame of P
function boostFromRest(p, P, m) {
  if (!(m > 0.0)) return p.slice();
  const g = P[0] / m, ux = P[1] / m, uy = P[2] / m, uz = P[3] / m;
  const up = ux * p[1] + uy * p[2] + uz * p[3];
  const c = p[0] + up / (g + 1.0);
  return [g * p[0] + up, p[1] + ux * c, p[2] + uy * c, p[3] + uz * c];
}

// Particles that live less than this decay at the vertex (W, Z, H, t, τ, π⁰, Σ⁰ and the plasma fireball)
const VERTEX_DECAY_MAX_TAU_S = 1e-12;

// A created particle in a reaction or a decay: its symbol, but words for the pieces of a nucleus, a molecule or a
// grain (their symbols, such as ᴬXᶻ⁺, stand for many different ones)
const PIECE_WORDS = Object.freeze({
  nuclear_spallation_fragment: "nuclear fragment",
  molecular_ion_fragment: "ion fragment",
  dust_plasma_ejecta: "plasma and droplets"
});
const reactionSymbol = id => PIECE_WORDS[id] || formatCleanSymbol(CREATED_PARTICLES[id].symbol);

// Lets a particle decay at the vertex if it is that short-lived, and its products too, so that only long-lived
// particles leave tracks. Each decay shares the parent's mass in its own rest frame and is then boosted along
// with the parent. Adds the final particles to `finals`, each decay to `log`, and every particle met to `ids`.
function decayAtVertex(id, p4, finals, log, ids, depth = 0) {
  const def = CREATED_PARTICLES[id];
  ids.add(id);
  if (depth < 8 && def.decays && def.decays.length > 0 && def.tau && def.tau < VERTEX_DECAY_MAX_TAU_S) {
    const mode = pickDecayMode(def.decays);
    const masses = mode.out.map(x => CREATED_PARTICLES[x].mass);
    if (masses.reduce((a, b) => a + b, 0.0) <= def.mass) {
      log.push({ parentId: id, text: `${reactionSymbol(id)} (${def.name}) → ${mode.label || mode.out.map(reactionSymbol).join(" + ")}` });
      const rest = phaseSpaceMomenta(def.mass, masses);
      mode.out.forEach((x, i) => decayAtVertex(x, boostFromRest(rest[i], p4, def.mass), finals, log, ids, depth + 1));
      return;
    }
  }
  finals.push({ id, def, p4 });
}

// What the two beam particles bring in: electric charge, baryon number (their nucleons; 0 for e±), and the free
// leptons the remnant can keep: bound electrons a collision knocks loose (an e⁻ beam counts as one) and an e⁺
// beam. In molecules and grains about half of the nucleons are protons.
function beamQuantumNumbers(spA, spB) {
  const one = sp => {
    if (sp.catCode === "C01") return { q: sp.charge_e, b: 0, el: sp.charge_e < 0 ? 1 : 0, pos: sp.charge_e > 0 ? 1 : 0, eBeam: sp.charge_e < 0 ? 1 : 0 };
    const b = Math.round(sp.mass_u || 0);
    const protons = (sp.n_atoms || 1) === 1 && sp.Z >= 1 ? sp.Z : Math.round(0.5 * b);
    return { q: sp.charge_e, b, el: Math.max(0, protons - sp.charge_e), pos: 0, eBeam: 0 };
  };
  const A = one(spA), B = one(spB);
  return { q: A.q + B.q, b: A.b + B.b, electrons: A.el + B.el, positrons: A.pos + B.pos, eBeams: A.eBeam + B.eBeam };
}

// Charge and baryon number of a list of created particles (a top quark carries ±2/3)
function listQuantumNumbers(ids) {
  let q = 0.0, b = 0;
  for (const id of ids) {
    q += CREATED_PARTICLES[id].q || 0;
    b += CREATED_PARTICLES[id].B || 0;
  }
  return { q: Math.round(q * 1000) / 1000, b };
}

// The beam remnant a reaction that makes `ids` leaves behind: the rest of the beam particles, which flies on
// down the beam pipe unseen. Charge and baryon number are conserved, so the remnant carries what the reaction
// does not. Null if no remnant can do that: e⁺e⁻ and other lepton pairs leave none; otherwise it can't hold more
// baryons than came in, and charge its protons can't hold needs the free e⁺ / e⁻ (at most one meson more).
// minMass (MeV): its lightest form, its nucleons (each at least the mass per nucleon of the more tightly bound
// beam, bound electrons included, less those the reaction knocked loose) plus those mesons.
function beamRemnant(ids, beams, family, nucleonMassMeV) {
  const made = listQuantumNumbers(ids);
  const charge = Math.round((beams.q - made.q) * 1000) / 1000;
  const baryon = beams.b - made.b;
  if (family === "LEP_LEP") return charge === 0 && baryon === 0 ? { charge, baryon, minMass: 0.0 } : null;
  const plus = Math.max(0, charge - baryon), minus = Math.max(0, -charge);
  if (baryon < 0 || plus > beams.positrons + 1 || minus > beams.electrons + 1) return null;
  const mesons = plus + minus - Math.min(plus, beams.positrons) - Math.min(minus, beams.electrons);
  const loosened = Math.max(0, Math.min(ids.filter(id => id === "e_minus").length - beams.eBeams, beams.electrons - beams.eBeams));
  return {
    charge, baryon,
    minMass: Math.max(0.0, baryon * nucleonMassMeV - loosened * CREATED_PARTICLES.e_minus.mass) + mesons * CREATED_PARTICLES.pi_plus.mass
  };
}

// Pieces of a molecule, cluster or grain (data/collision-matrix.json, COMPOSITE_MESO): their masses in the data
// (1 u and 2 u) only stand for "a piece", so in a collision each weighs its nucleons' share of the beam's mass
const OBJECT_PIECE_IDS = Object.freeze(["molecular_ion_fragment", "dust_plasma_ejecta"]);

// Extra particles of the shower, added a neutral group at a time so that charge and baryon number stay conserved
const SHOWER_UNITS_LEPTONIC = Object.freeze([["gamma"], ["e_minus", "e_plus"], ["mu_minus", "mu_plus"]]);
const SHOWER_UNITS_HADRONIC = Object.freeze([["pi_plus", "pi_minus"], ["pi_zero"], ["K_plus", "K_minus"], ["gamma"], ["proton", "antiproton"]]);

// e⁺ + nucleus: the reactions of data/collision-matrix.json are written for e⁻, so their lepton side is mirrored
const LEPTON_CONJUGATE = Object.freeze({ e_minus: "e_plus", e_plus: "e_minus", W_minus: "W_plus", W_plus: "W_minus" });

// Real masses (MeV) of the light nuclei a fusion can make: the beam particles of data/particles.json (³He, ⁴He)
function lightNucleusMassMeV(Z, A) {
  const sp = PARTICLE_PRESETS.find(p => p.Z === Z && p.A === A && p.catCode !== "C01");
  return sp ? sp.mass_MeV : null;
}

function buildDetectorTrack(particle, def, pxPerMeter) {
  const [E, px, py] = particle.p4;
  const q = typeof def.q === "number" ? def.q : 0;
  const isGoldFusion = def.id === "fused_compound_nucleus";
  // Drawn with at least 80 MeV/c so a track can be seen; a fused nucleus, which really curls up within
  // millimetres of the vertex, is drawn as a golden arc in the inner tracker (the track card shows its real pT)
  const pT = Math.max(isGoldFusion ? 650.0 * Math.max(1, Math.abs(q)) : 80.0, Math.hypot(px, py));
  const phi0 = Math.atan2(py, px);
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
      // a hair less than the full circle: with exactly 2π, rounding can make start and end the same point, and nothing is drawn
      canvasStart: -th0, canvasEnd: -th0 + s_in * (TWO_PI - 0.001), ccw: s_in < 0,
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

// A fusion in the Coulomb-barrier window: the compound nucleus, its evaporated neutrons and its γ rays, with
// energies that add up to √s. A light product with one partner (d + t → ⁴He + n, p + d → ³He + γ) uses real
// masses and exact two-body kinematics. Otherwise each neutron leaves with an evaporation energy (mean 2.4 MeV)
// and each γ with 0.4–3 MeV; the heavy residue recoils against them and keeps the rest of the energy. Returns
// null if the energy can't pay for the products (then the pair collides the usual way).
function buildFusionEvent(spA, spB, cKin, fused) {
  const { Z, A, evapN } = fused;
  const elInfo = lookupElement(Z);
  const fusedSym = `${toSuperscriptNum(A)}${elInfo.sym}`;
  const nGamma = evapN === 0 ? 1 : (A <= 4 ? 0 : 2);
  const emitted = [...Array(evapN).fill("neutron"), ...Array(nGamma).fill("gamma")];
  const exactMass = lightNucleusMassMeV(Z, A);
  let productMass, momenta;
  if (exactMass && emitted.length === 1) {
    const mE = CREATED_PARTICLES[emitted[0]].mass;
    if (cKin.sqrt_s <= exactMass + mE) return null;
    productMass = exactMass;
    momenta = phaseSpaceMomenta(cKin.sqrt_s, [exactMass, mE]);
  } else {
    const parts = emitted.map(id => {
      const m = CREATED_PARTICLES[id].mass;
      const T = id === "neutron" ? -1.2 * Math.log(Math.max(1e-12, Math.random() * Math.random())) : 0.4 + 2.6 * Math.random();
      const p = Math.sqrt(T * (T + 2.0 * m));
      const [dx, dy, dz] = randomDisplayDirection();
      return [m + T, p * dx, p * dy, p * dz];
    });
    const P = parts.reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2], s[3] + v[3]], [0.0, 0.0, 0.0, 0.0]);
    const E_res = cKin.sqrt_s - P[0];
    const p2 = P[1] * P[1] + P[2] * P[2] + P[3] * P[3];
    if (E_res * E_res <= p2) return null;
    productMass = Math.sqrt(E_res * E_res - p2);
    momenta = [[E_res, -P[1], -P[2], -P[3]], ...parts];
  }

  const decayModeStr = Z >= 104
    ? "→ α + α + Spontaneous Fission"
    : Z >= 84
    ? "→ α + γ Ground-State Cascade"
    : A <= 4
    ? "→ stable ground state"
    : "→ γ cascade, then β⁺ / EC if unstable";

  // The dynamic compound-nucleus entry of CREATED_PARTICLES (its mass: the residue's, excitation included)
  CREATED_PARTICLES.fused_compound_nucleus = {
    id: "fused_compound_nucleus",
    name: `[${elInfo.name}, Z=${Z}] — Compound Fusion (${decayModeStr})`,
    symbol: fusedSym,
    cat: "compound_fusion",
    mass: productMass,
    q: Math.max(1, Math.min(Z, Math.abs(spA.charge_e) + Math.abs(spB.charge_e))),
    B: A,
    tau: null,
    th: 0.0,
    layer: "BEAMPIPE_OR_INNER_TRACKER",
    decays: []
  };

  const ids = ["fused_compound_nucleus", ...emitted];
  const createdList = ids.map((id, i) => ({ id, def: CREATED_PARTICLES[id], p4: momenta[i] }));
  const nText = evapN === 0 ? "" : evapN === 1 ? " + n⁰" : ` + ${evapN}n⁰`;
  const gText = nGamma === 0 ? "" : nGamma === 1 ? " + γ" : ` + ${nGamma}γ`;
  return {
    Z, A, fusedSym, elInfo, createdList,
    ids: new Set(ids),
    reaction: `${spA.symbol} + ${spB.symbol} → ${fusedSym}${nText}${gText}`,
    logText: `${spA.symbol} + ${spB.symbol} (${cKin.E_rel_MeV_per_u.toFixed(2)} MeV/u) → ${fusedSym} [${elInfo.name}, Z=${Z}]${nText}${gText}`
  };
}

// Number of particles that leave a mark in the detector (neutrinos escape unseen)
function visibleTrackCount(createdList) {
  return createdList.filter(c => c.def.layer !== "ESCAPES_MISSING_ET").length;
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
  // For the collision picture of the export (detector.js): the beams' γ and, for nuclei and heavier, √s_NN
  const sqrtSNN = isMadeOfNucleons(spA) || isMadeOfNucleons(spB)
    ? nucleonPairKinematics(spA, uA, spB, uB, state.colliderGeo).sqrt_s
    : null;

  // Check for Coulomb-Barrier Nuclear Fusion Window (3.5 MeV/u to 9.5 MeV/u) between two atomic nuclei
  const ePerU = cKin.E_rel_MeV_per_u;
  const fused = isInFusionWindow(ePerU) ? fusionProduct(spA, spB) : null;
  const fusion = fused ? buildFusionEvent(spA, spB, cKin, fused) : null;
  if (fusion) {
    const { Z, fusedSym, elInfo, createdList } = fusion;
    const allProducedIds = new Set(fusion.ids);
    if (Z === 79) allProducedIds.add("Au_79");
    if (Z === 114) allProducedIds.add("Fl_114");
    if (Z === 118) allProducedIds.add("Og_118");
    updateDiscoveryTracker(allProducedIds);

    const T_peak_K = 4.2e10; // Compound nucleus thermal equilibrium (~3.6 MeV)
    state.lastCollisionEvent = {
      spA, spB,
      geometry: state.colliderGeo,
      sqrt_s_MeV: cKin.sqrt_s,
      Q_cm_MeV: cKin.Q_cm,
      ePerU_MeV: ePerU,
      sqrt_s_NN_MeV: sqrtSNN,
      beamGamma: kin.gamma,
      family: "COULOMB_BARRIER_FUSION",
      regimeKey: "R_FUSION_WINDOW",
      mechanism: "compound_nucleus_fusion_evaporation",
      reaction: fusion.reaction,
      remnant: null,
      thermalModel: "COMPOUND_NUCLEUS",
      T_peak_K,
      createdList,
      promptParentLog: [{ parentId: "fused_compound_nucleus", text: fusion.logText }],
      multiplicity: visibleTrackCount(createdList),
      fusedSummary: `${fusedSym} (${elInfo.name}, Z=${Z})`
    };
    state.collidePhase = "PHASE_3_DETECTOR";
    state.collisionTimePost = 0.0;
    state.highlightedTrackIdx = -1;
    state.lastTelemetryTempK = T_peak_K;
    recordKeyMoment(`fusion_${fusedSym}_${state.keyMoments.length}`, `Fusion: ${fusedSym} (Z=${Z})`, "#fde047");
    renderCollisionLog(state.lastCollisionEvent);
    return;
  }

  const family = classifyPairFamily(spA, spB);
  let regimeKey = classifyEnergyRegime(cKin.Q_cm, cKin.sqrt_s);
  let regimeObj = COLLISION_MATRIX[family][regimeKey];
  let mechanism = regimeObj.mech;

  // Keep the reaction channels the energy allows (each needs its "min") and that conserve charge and baryon
  // number: what a channel does not make stays in the beam remnant, which must be possible, and the channel plus
  // the lightest such remnant must fit in √s. If none, the collision behaves like the regime below: gold on gold
  // at RHIC makes plasma (R3), slow heavy ions just repel (R1).
  const E_pair = channelEnergyMeV(spA, uA, spB, uB, state.colliderGeo);
  const beams = beamQuantumNumbers(spA, spB);
  const baryonBeams = [spA, spB].filter(sp => sp.catCode !== "C01");
  const nucleonMass = baryonBeams.length ? Math.min(...baryonBeams.map(sp => speciesMassMeV(sp) / Math.max(1, Math.round(sp.mass_u)))) : 0.0;
  const massOfId = id => (OBJECT_PIECE_IDS.includes(id) ? (CREATED_PARTICLES[id].B || 1) * nucleonMass : CREATED_PARTICLES[id].mass);
  const massOf = ids => ids.reduce((s, id) => s + massOfId(id), 0.0);
  const mirrored = family === "LEP_HAD_NUC" && [spA, spB].some(sp => sp.catCode === "C01" && sp.charge_e > 0);
  const outOf = ch => (mirrored ? ch.out.map(id => LEPTON_CONJUGATE[id] || id) : ch.out);
  const fits = ch => {
    if (ch.min && E_pair < ch.min) return false;
    const rem = beamRemnant(outOf(ch), beams, family, nucleonMass);
    return rem !== null && massOf(outOf(ch)) + rem.minMass <= cKin.sqrt_s;
  };
  let pool, noChannelFits = false;
  if (family === "LEP_LEP" && beams.q !== 0) {
    // Two electrons (or two positrons) can't annihilate: they scatter off each other, sometimes with a photon
    const lep = spA.charge_e < 0 ? "e_minus" : "e_plus";
    pool = [{ out: [lep, lep], w: 0.8 }, { out: [lep, lep, "gamma"], w: 0.2 }];
    mechanism = "same_charge_lepton_scattering";
  } else {
    let eligible = regimeObj.channels.filter(fits);
    for (let i = ENERGY_REGIMES.indexOf(regimeKey) - 1; eligible.length === 0 && i >= 0; i--) {
      const lower = COLLISION_MATRIX[family][ENERGY_REGIMES[i]];
      const lowerEligible = lower.channels.filter(fits);
      if (lowerEligible.length > 0) {
        regimeKey = ENERGY_REGIMES[i];
        regimeObj = lower;
        mechanism = lower.mech;
        eligible = lowerEligible;
      }
    }
    // Nothing fits (too little energy to knock anything loose): the beams scatter elastically off each other.
    // A lepton or proton beam shows its own track, sometimes with a photon; nuclei show a Coulomb-excitation photon.
    noChannelFits = eligible.length === 0;
    if (noChannelFits) {
      regimeKey = ENERGY_REGIMES[0];
      regimeObj = COLLISION_MATRIX[family][regimeKey];
      mechanism = regimeObj.mech;
      const lepton = [spA, spB].find(sp => sp.catCode === "C01");
      const own = lepton ? (lepton.charge_e < 0 ? "e_minus" : "e_plus") : ([spA, spB].some(sp => sp.id === "proton") ? "proton" : null);
      pool = own ? [{ out: [own], w: 0.8 }, { out: [own, "gamma"], w: 0.2 }] : [{ out: ["gamma"], w: 1 }];
    } else {
      pool = eligible;
    }
  }
  const totW = pool.reduce((s, c) => s + c.w, 0);
  let r = Math.random() * totW, chosen = pool[0];
  for (const ch of pool) {
    r -= ch.w;
    if (r <= 0) { chosen = ch; break; }
  }
  if (chosen.mech) mechanism = chosen.mech; // a channel can name its own process (e⁺e⁻ → q q̄ → hadrons)
  const channelIds = outOf(chosen);
  const remnant = beamRemnant(channelIds, beams, family, nucleonMass)
    || { charge: beams.q - listQuantumNumbers(channelIds).q, baryon: beams.b - listQuantumNumbers(channelIds).b, minMass: 0.0 };
  const hasRemnant = remnant.charge !== 0 || remnant.baryon !== 0;

  // The shower: extra particles, more at higher energy, in neutral groups (π⁺π⁻, π⁰, K⁺K⁻, γ, pp̄; for leptons
  // γ, e⁺e⁻, μ⁺μ⁻). A group is only added while the energy of one colliding pair, and what √s has left, can
  // still pay for its mass (no pions below the pion threshold).
  const topIds = [...channelIds];
  const extraCount = Math.min(26, Math.floor(2.2 * Math.log10(Math.max(10, cKin.Q_cm + 10))));
  const units = family === "LEP_LEP" ? SHOWER_UNITS_LEPTONIC : SHOWER_UNITS_HADRONIC;
  let showerBudget = Math.max(0.0, Math.min(E_pair, cKin.sqrt_s - massOf(channelIds) - remnant.minMass));
  for (let tries = 0, k = 0; tries < extraCount; k++) {
    const unit = units[k % units.length];
    tries += unit.length;
    const unitMass = massOf(unit);
    if (unitMass > showerBudget) continue;
    showerBudget -= unitMass;
    topIds.push(...unit);
  }

  // Energy sharing. Without a remnant (e⁺e⁻, or p + p → p p π⁰) the produced particles share all of √s. With one,
  // the remnant joins the sharing as one heavy body, so that each produced particle gets its mass plus a kinetic
  // energy of up to half its mass + 300 MeV (at most what one colliding pair brings) and the remnant carries the
  // rest down the beam pipe: in p + p at the LHC nearly all of the 13.6 TeV.
  const masses = topIds.map(massOfId);
  const sumM = masses.reduce((a, b) => a + b, 0.0);
  let momenta, remnantP4 = null;
  if (hasRemnant) {
    const mN = CREATED_PARTICLES.proton.mass;
    const K = masses.reduce((s, m) => s + Math.min((1.0 + m / mN) * 0.5 * E_pair, 0.5 * m + 300.0), 0.0);
    const remnantMass = Math.max(remnant.minMass, cKin.sqrt_s - sumM - K);
    momenta = phaseSpaceMomenta(cKin.sqrt_s, [...masses, remnantMass]);
    remnantP4 = momenta.pop();
  } else {
    // One particle alone can't carry away the energy and the momentum: it radiates a photon
    if (topIds.length === 1) { topIds.push("gamma"); masses.push(0.0); }
    momenta = phaseSpaceMomenta(cKin.sqrt_s, masses);
  }

  // Short-lived particles decay at the vertex, and their products too (W → hadrons from a top quark)
  const createdList = [];
  const promptParentLog = [];
  const allProducedIds = new Set();
  topIds.forEach((id, i) => decayAtVertex(id, momenta[i], createdList, promptParentLog, allProducedIds));
  for (const c of createdList) {
    if (OBJECT_PIECE_IDS.includes(c.id)) c.def = { ...c.def, mass: massOfId(c.id) };
  }

  // Update Rare Particle Discovery Tracker badges
  updateDiscoveryTracker(allProducedIds);

  // Peak fireball temperature in kelvin. kT can't exceed the energy one nucleon pair brings (E_pair): two
  // dust grains at 0.1c meet at ~9 MeV per nucleon pair, not at their whole-object energy.
  const T_peak_K = Math.min(T_FIREBALL_MAX_K, 300.0 + 4.5e7 * Math.pow(Math.max(1.0, cKin.Q_cm), 0.72), 300.0 + E_pair * CONST.MeV_to_K);

  const channelText = channelIds.map(reactionSymbol).join(" + ");
  state.lastCollisionEvent = {
    spA, spB,
    geometry: state.colliderGeo,
    sqrt_s_MeV: cKin.sqrt_s,
    Q_cm_MeV: cKin.Q_cm,
    sqrt_s_NN_MeV: sqrtSNN,
    beamGamma: kin.gamma,
    fromRest: kin.u < uA, // slower than 0.01c (the button works at rest too): 0.01c was used
    family,
    regimeKey,
    mechanism,
    reaction: `${spA.symbol} + ${spB.symbol} → ${channelText}${hasRemnant ? " + beam remnants" : ""}`,
    remnant: hasRemnant ? { charge: remnant.charge, baryon: remnant.baryon, energy_MeV: remnantP4[0], p4: remnantP4, minMass_MeV: remnant.minMass } : null,
    thermalModel: regimeObj.T_model,
    T_peak_K,
    createdList,
    promptParentLog,
    multiplicity: visibleTrackCount(createdList),
    noChannelFits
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

const MAX_LOG_ENTRIES = 50; // the newest collisions; a longer log would slow the page down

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

  // Decays at the vertex, each kind once with its count ("3× π⁰ → γ + γ"); ✨ marks the rare particles (H, Z, W, t, QGP)
  const decayGroups = new Map();
  for (const p of ev.promptParentLog) {
    const g = decayGroups.get(p.text);
    if (g) g.n++;
    else decayGroups.set(p.text, { parentId: p.parentId, text: p.text, n: 1 });
  }
  const decayHtml = decayGroups.size
    ? `<div style="font-size:10.5px;display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-top:4px;"><span style="color:var(--muted);font-weight:700;">${ev.fusedSummary ? "Fusion:" : "Decays at the vertex:"}</span>${[...decayGroups.values()].map(p => {
        const pd = CREATED_PARTICLES[p.parentId];
        const badgeCls = getParticleBadgeClass(p.parentId, pd);
        const mark = RARE_GOLD_IDS.has(p.parentId) ? "✨ " : "";
        return `<span class="log-tag ${badgeCls}"><span>${mark}<b>${p.n > 1 ? `${p.n}× ` : ""}${p.text}</b></span><button class="help-q-btn" data-help="${p.parentId}" type="button" aria-label="Help: ${pd.name}">?</button></span>`;
      }).join(" ")}</div>`
    : "";

  // The beam remnant: what the reaction did not use, flying on down the beam pipe (charge and baryon number are conserved)
  const rem = ev.remnant;
  const signed = v => (v > 0 ? `+${INT_FMT.format(v)}` : v < 0 ? `−${INT_FMT.format(-v)}` : "0");
  const remnantHtml = rem
    ? `<div style="color:var(--muted);font-size:10.5px;margin-top:2px;">Beam remnants (fly on down the beam pipe, not drawn): charge <strong style="color:var(--text);">${signed(rem.charge)}</strong>, baryon number <strong style="color:var(--text);">${INT_FMT.format(rem.baryon)}</strong>, energy <strong style="color:#fbbf24;">${formatEnergyMeV(rem.energy_MeV)}</strong></div>`
    : "";

  const geoClean = humanizeCodeText(ev.geometry);
  const mechClean = humanizeCodeText(ev.mechanism);

  // Prepend only the new entry: the existing log is no longer re-serialized and re-parsed on every collision.
  box.insertAdjacentHTML("afterbegin", `
    <div class="log-entry">
      <div style="font-weight:700;font-size:11.5px;"><span style="color:#38bdf8;">${ev.spA.symbol} + ${ev.spB.symbol}</span> <span style="color:var(--muted);">(${geoClean})</span> — <span style="color:#fbbf24;">√s = ${sStr}</span></div>
      <div style="color:var(--muted);font-size:10.5px;margin-top:2px;">Reaction: <strong style="color:#34d399;">${ev.reaction}</strong></div>
      <div style="color:var(--muted);font-size:10.5px;margin-top:2px;">Process: ${mechClean} | Peak Temp = <strong style="color:#fb7185;">${ev.T_peak_K.toExponential(2)} K</strong></div>
      ${remnantHtml}
      ${decayHtml}
      <div style="margin-top:5px;">${tagsHtml}</div>
    </div>
  `);
  while (box.children.length > MAX_LOG_ENTRIES) box.lastElementChild.remove();
  byId("collisionStatus").textContent = `Collision: ${ev.reaction} at √s = ${sStr}, ${ev.multiplicity} particle tracks.`;
}
