// =============================================================================
// 9. TELEMETRY READOUTS & SECONDARY EMISSION BADGES UPDATER
// =============================================================================
// Cached element lookups and change-detected writes: a value that did not change never touches
// the DOM, so steady readouts trigger no style recalculation, layout or repaint.
const elementCache = new Map();
function byId(id) {
  let el = elementCache.get(id);
  if (!el) {
    el = document.getElementById(id);
    if (el) elementCache.set(id, el);
  }
  return el;
}
function setText(el, text) {
  if (el && el.textContent !== text) el.textContent = text;
}
function setHidden(el, hidden) {
  if (el && el.classList.contains("hidden") !== hidden) el.classList.toggle("hidden", hidden);
}
function setClass(el, cls, on) {
  if (el && el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
}
const lastStyleWrites = new WeakMap();
function setStyle(el, prop, value) {
  if (!el) return;
  let written = lastStyleWrites.get(el);
  if (!written) {
    written = {};
    lastStyleWrites.set(el, written);
  }
  if (written[prop] !== value) {
    el.style[prop] = value;
    written[prop] = value;
  }
}

// Small and large values in exponent form (7.26e-18 W, 2.12e-6 eV), the rest with two decimals
function formatSI(val, unit) {
  if (val === 0) return `0.00 ${unit}`;
  const abs = Math.abs(val);
  if (abs < 0.1 || abs >= 1e6) return `${val.toExponential(2)} ${unit}`;
  return `${val.toFixed(2)} ${unit}`;
}

// A photon energy given in eV, in eV, keV or MeV (the ring label and card 3 say the same)
function formatPhotonEnergyEV(eV) {
  if (eV >= 1e6) return `${(eV / 1e6).toFixed(2)} MeV`;
  if (eV >= 1e3) return `${(eV / 1e3).toFixed(2)} keV`;
  return formatSI(eV, "eV");
}

const RAD_LEVELS = [
  { label:"NOMINAL", color:"#34d399", bg:"rgba(52, 211, 153, 0.14)", border:"rgba(52, 211, 153, 0.45)" },
  { label:"ELEVATED", color:"#fbbf24", bg:"rgba(251, 191, 36, 0.14)", border:"rgba(251, 191, 36, 0.45)" },
  { label:"HIGH FLUX", color:"#f87171", bg:"rgba(248, 113, 113, 0.16)", border:"rgba(248, 113, 113, 0.55)" }
];
let shownRadLevel = -1;
let shownTickerHtml = "";

function updateTelemetryUI(tel) {
  // Viewport Header Badges
  setText(byId("badgeVpA"), `Dipole Field = ${tel.B_req >= 1e3 ? tel.B_req.toExponential(2) : tel.B_req.toFixed(3)} T${tel.magnetLimited ? " (16T LIMIT)" : ""}`);
  setText(byId("badgeVpB"), `T = ${fmtTempK(tel.tempK)} K`);

  // Card 1: Current Speed (v, beta, gamma)
  const betaStr = tel.kin.delta < 1e-5
    ? `1 - ${tel.kin.delta.toExponential(2)} c`
    : `${tel.kin.beta.toFixed(6)} c`;
  setText(byId("teleSpeedMain"), betaStr);
  setText(byId("teleSpeedMs"), `v = ${(tel.kin.v).toExponential(3)} m/s`);
  setText(byId("teleGamma"), `γ = ${fmtGamma(tel.kin.gamma, 4)}`);

  // Card 2: Orbital Revolution Rate
  setText(byId("teleRpmVis"), `${tel.rpmVis.toFixed(1)} RPM (vis)`);
  setText(byId("teleRpmTrue"), `True: ${fmtInt(tel.rpmPhys)} RPM`);
  setText(byId("teleHz"), `f = ${tel.f_rev.toFixed(2)} Hz`);

  // Card 3: the mode's own (Acceleration: synchrotron radiation; Colliding: √s, multiplicity & the threshold meter)
  MODE.updateCard3(tel);

  // Card 4: Effective System Temperature & Thermal Marker
  setText(byId("teleTempMain"), `${fmtTempK(tel.tempK)} K`);
  setStyle(byId("thermalMarker"), "left", `${(tel.thermalIdx * 100).toFixed(1)}%`);
  const tState = tel.tempK < 400.0 ? "Ambient"
    : tel.thermalIdx < 0.15 ? "Warm"
    : tel.thermalIdx < 0.45 ? "Adiabatic Heating"
    : tel.thermalIdx < 0.80 ? "High-Energy Plasma"
    : "Extreme Fireball / Breakup";
  setText(byId("teleThermalState"), tState);

  // Card 5: Control Room Dosimeter (RAD)
  const dose_mSv = tel.doseRate_mSv;
  let doseFmt = "";
  if (dose_mSv < 1.0) {
    const uSv = dose_mSv * 1000.0;
    doseFmt = `${uSv < 10.0 ? uSv.toFixed(2) : uSv.toFixed(1)} µSv/h`;
  } else if (dose_mSv < 1000.0) {
    doseFmt = `${dose_mSv < 10.0 ? dose_mSv.toFixed(2) : dose_mSv.toFixed(1)} mSv/h`;
  } else {
    const sv = dose_mSv / 1000.0;
    doseFmt = `${sv < 100.0 ? sv.toFixed(2) : sv.toExponential(2)} Sv/h`;
  }
  const radMainEl = byId("teleRadMain");
  const radStatusEl = byId("teleRadStatus");

  setText(radMainEl, doseFmt);
  // NOMINAL (< 1 mSv/h) / ELEVATED (≤ 50 mSv/h) / HIGH FLUX: restyled only when the level changes
  const radLevel = dose_mSv < 1.0 ? 0 : dose_mSv <= 50.0 ? 1 : 2;
  if (radLevel !== shownRadLevel) {
    shownRadLevel = radLevel;
    const lvl = RAD_LEVELS[radLevel];
    radMainEl.style.color = lvl.color;
    radMainEl.classList.toggle("rad-high-flux", radLevel === 2);
    radStatusEl.textContent = lvl.label;
    radStatusEl.style.color = lvl.color;
    radStatusEl.style.background = lvl.bg;
    radStatusEl.style.borderColor = lvl.border;
  }
  setText(byId("teleRadSub1"), state.radSpike_mSv > 0.2
    ? `Burst Spike: +${state.radSpike_mSv.toFixed(1)} mSv/h`
    : "Baseline: 0.12 µSv/h");
  setText(byId("teleRadSub2"), dose_mSv > 0.5
    ? `Geiger: Active (${Math.min(18, Math.round(1.8 + 5.2 * Math.max(0, Math.log10(dose_mSv / 0.5))))} cps)`
    : "Geiger: Standby");

  // 8 Secondary Emission Badges
  setClass(byId("bdgSync"), "on", tel.kin.beta >= 0.05);
  setClass(byId("bdgDelta"), "on", tel.kin.beta >= 0.05);
  setClass(byId("bdgBrem"), "on", tel.kin.beta >= 0.10);
  const tPerNucleon = kineticPerNucleonMeV(tel.sp, tel.kin.gamma);
  setClass(byId("bdgSpall"), "on", tPerNucleon >= HADRONIC_THRESHOLD_MEV.bdgSpall);
  setClass(byId("bdgPion"), "on", tPerNucleon >= HADRONIC_THRESHOLD_MEV.bdgPion);
  setClass(byId("bdgPe"), "on", tel.eps_c_eV >= 4.5);
  setClass(byId("bdgPair"), "on", tel.kin.gamma >= 3.0);
  setClass(byId("bdgStrip"), "on", MODE.stripBadgeOn(tel)); // Acceleration: electrons stripped / breakup

  // Status Ticker text (Plain scientific English with color-highlighted spans & zero raw underscores)
  const tickerHtml = buildStatusTickerHtml(tel);
  if (tickerHtml !== shownTickerHtml) {
    byId("statusTicker").innerHTML = tickerHtml;
    shownTickerHtml = tickerHtml;
  }
}

function buildStatusTickerHtml(tel) {
  // A run stopped in the background says so first, even with a collision on screen
  if (!state.running && state.pausedBy === "background") {
    return `<strong style="color:#fbbf24;">Paused Automatically:</strong> the run stopped while 2D SPACS was in the background. Press <strong style="color:#38bdf8;">▶ Start</strong> to continue.`;
  }
  // The mode's own message that comes next (Colliding: the collision just seen)
  let modeHtml = MODE.tickerPriorityHtml(tel);
  if (!modeHtml && !state.running && tel.kin.beta < 1e-4) {
    return `<strong style="color:#fbbf24;">Paused at Rest:</strong> Choose your particle or material and press <strong style="color:#38bdf8;">▶ Start</strong> to launch the acceleration ramp.`;
  }
  // The mode's own messages (Acceleration: spallation, breakup, the magnet limit, the focused beam)
  modeHtml = modeHtml || MODE.tickerHtml(tel);
  if (!state.running) {
    return modeHtml
      ? `<strong style="color:#fbbf24;">Paused</strong> · ${modeHtml}`
      : `<strong style="color:#fbbf24;">Paused:</strong> <span style="color:#38bdf8;font-weight:700;">${tel.sp.symbol}</span> at <span style="color:#34d399;">γ = ${fmtGamma(tel.kin.gamma, 2)}</span>, <span style="color:#fb7185;">T = ${fmtTempK(tel.tempK)} K</span>. Press <strong style="color:#38bdf8;">▶ Start</strong> to continue.`;
  }
  if (modeHtml) return modeHtml;
  return `<strong style="color:#38bdf8;">Accelerating:</strong> <span style="color:#38bdf8;font-weight:700;">${tel.sp.symbol}</span> orbiting at <span style="color:#fbbf24;font-weight:700;">${tel.rpmVis.toFixed(1)} visual RPM</span> (<span style="color:#34d399;">γ = ${fmtGamma(tel.kin.gamma, 2)}</span>, <span style="color:#fb7185;">T = ${fmtTempK(tel.tempK)} K</span>).`;
}
