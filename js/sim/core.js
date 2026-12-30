// =============================================================================
// 1. UNIFIED PHYSICAL CONSTANTS & 4 KM RING PARAMETERS
// =============================================================================
const TWO_PI = 2.0 * Math.PI;
const CONST = {
  c: 299792458.0,
  e: 1.602176634e-19,
  hbar: 1.054571817646e-34,
  kB: 1.380649e-23,
  sigmaSB: 5.670374419e-8,
  eps0: 8.8541878188e-12,
  m_u: 1.66053906892e-27,
  m_e: 9.1093837139e-31,
  u_to_MeV: 931.49410372,
  MeV_to_K: 11604518121.55,
  R_ring: 4000.0,
  C_ring: 2.0 * Math.PI * 4000.0, // 25132.741228718345 m
  f_dipole: 0.691150,
  rho_dipole: 4000.0 * 0.691150,  // 2764.6 m effective dipole curvature in 4 km ring
  slowMoDefault: 198.8,           // Default slow-mo factor so v=c is 3,600 RPM
  betaTwiss: 45.0,
  H_bar: 0.12,
  n_gas: 2.41e13,
  T_wall: 300.0,
  B_limit_T: 16.0,
  ETA_MAX: 18.0
};

const SUPERSCRIPT_DIGITS = { "0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹" };
function toSuperscriptNum(n) {
  return String(Math.round(n)).split("").map(c => SUPERSCRIPT_DIGITS[c] || c).join("");
}
function lookupElement(Z) {
  const el = PERIODIC_ELEMENTS[Z]; // data/elements.json
  if (el) return { sym: el.symbol, name: el.name };
  return { sym: `E${Z}`, name: `Element ${Z}` };
}

// Shared number formatters. A cached Intl formatter does not re-create locale data on every call (used many times
// per frame). Always English (715,702), whatever the phone's language: everywhere else in the app the point is the
// decimal sign, so a German 715.702 would read as seven hundred.
const INT_FMT = new Intl.NumberFormat("en-US");
function fmtInt(v) { return INT_FMT.format(Math.round(v)); }
function fmtGamma(g, digits) { return g >= 1e4 ? g.toExponential(2) : g.toFixed(digits); }
function fmtTempK(t) { return t >= 1e5 ? t.toExponential(2) : fmtInt(t); }
function formatEnergyMeV(v, dTeV = 3, dGeV = 3, dMeV = 2) {
  return v >= 1e10 ? `${(v / 1e6).toExponential(2)} TeV` // grains of dust near the speed of light
    : v >= 1e6 ? `${(v / 1e6).toFixed(dTeV)} TeV`
    : v >= 1e3 ? `${(v / 1e3).toFixed(dGeV)} GeV`
    : `${v.toFixed(dMeV)} MeV`;
}
function etaFromDelta(delta) { // rapidity for beta = 1 - delta, without cancellation near c
  return Math.asinh((1.0 - delta) / Math.sqrt(delta * (2.0 - delta)));
}

function speciesMassMeV(sp) {
  return sp.mass_MeV || (sp.mass_u * CONST.u_to_MeV);
}

// Kinetic energy per nucleon (MeV) of a beam particle moving with Lorentz factor gamma; e± count as one
// particle. Spallation (~15 MeV) and pion production (~280 MeV) depend on this, not on the speed alone.
function kineticPerNucleonMeV(sp, gamma) {
  return (gamma - 1.0) * speciesMassMeV(sp) / Math.max(1, Math.round(sp.mass_u || 0));
}
// From these energies the "n Spallation" and "π± / π⁰ / μ±" badges light up (data/glossary.json: em_spall, em_pion)
const HADRONIC_THRESHOLD_MEV = Object.freeze({ bdgSpall: 15.0, bdgPion: 280.0 });

// =============================================================================
// 3. THERMAL COLOR MAP (DARK BLUE #0a1652 TO BRIGHT RED #ff2010) & RELATIVITY
// =============================================================================
const THERMAL_STOPS = [
  [0.00, [10, 22, 82]],    // #0a1652 Dark Midnight Blue
  [0.25, [24, 72, 185]],   // Deep Cobalt Blue
  [0.50, [118, 42, 168]],  // Electric Indigo / Violet
  [0.75, [215, 28, 68]],   // Intense Crimson
  [1.00, [255, 32, 16]]    // #ff2010 Bright Pure Red
];

function thermalIndexToRGB(uNorm) {
  const u = Math.max(0.0, Math.min(1.0, uNorm));
  for (let i = 0; i < THERMAL_STOPS.length - 1; i++) {
    const [u0, c0] = THERMAL_STOPS[i];
    const [u1, c1] = THERMAL_STOPS[i + 1];
    if (u <= u1) {
      const t = (u - u0) / (u1 - u0);
      return [
        Math.round(c0[0] + t * (c1[0] - c0[0])),
        Math.round(c0[1] + t * (c1[1] - c0[1])),
        Math.round(c0[2] + t * (c1[2] - c0[2]))
      ];
    }
  }
  return [255, 32, 16];
}

function sliderToTargetEta(sVal) {
  const s = Math.max(0, Math.min(1, parseFloat(sVal)));
  if (s <= 0.5) return Math.atanh(1.8 * s); // 0 to 0.90c
  const delta = Math.pow(10, -(1 + 24 * (s - 0.5))); // 1 - beta from 1e-1 down to 1e-13, as on the last speed button
  return Math.min(CONST.ETA_MAX, etaFromDelta(delta));
}

function etaToSlider(eta) {
  if (eta <= 0) return 0;
  const beta = Math.tanh(eta);
  if (beta <= 0.90) return beta / 1.8;
  const delta = 2.0 / (Math.exp(2.0 * eta) + 1.0);
  const logD = -Math.log10(Math.max(1e-15, delta));
  return Math.max(0.5, Math.min(1.0, 0.5 + (logD - 1.0) / 24.0));
}

function kinematicsFromEta(eta) {
  const u = Math.sinh(eta);
  const gammaMinus1 = 2.0 * Math.pow(Math.sinh(0.5 * eta), 2);
  const gamma = 1.0 + gammaMinus1;
  const beta = Math.tanh(eta);
  const delta = 2.0 / (Math.exp(2.0 * eta) + 1.0); // exact 1 - beta
  const v = beta * CONST.c;
  return { eta, u, gamma, gammaMinus1, beta, delta, v };
}

function timeScaleFromSlider(sVal) {
  const s = Math.max(0, Math.min(1, parseFloat(sVal)));
  const S0 = 1.0 / CONST.slowMoDefault; // ~1/198.8
  if (s <= 0.5) {
    // 0.1x slow-mo up to 1.0x default slow-mo
    return S0 * Math.pow(10, (s - 0.5) * 2.0);
  }
  // 1.0x up to 2.0x the default slow-mo, in even steps (1.00x, 1.01x, ... 2.00x). Until v0.30 this half
  // went on up to real time (198.8x); it was capped at 2x by request.
  return S0 * (1.0 + (s - 0.5) * 2.0);
}

// Time Scale readout, in one unit over the whole slider: the speed relative to the default slow motion
// (1x = 1/198.8 of real time), then how much slower than real time that is: 0.10x (/1988) ... 2.00x (/99.4).
function formatTimeScale(mult) {
  const k = mult * CONST.slowMoDefault;
  const slower = 1 / mult;
  const slowerTxt = slower >= 1000 ? slower.toFixed(0) : slower.toFixed(1);
  return `${k.toFixed(2)}× (÷${slowerTxt})`;
}
