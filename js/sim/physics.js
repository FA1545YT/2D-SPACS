// =============================================================================
// RESET, PAUSE & THE PHYSICS STEP (both modes)
// =============================================================================
// The mode's own physics plugs in through MODE (js/acceleration/mode.js, js/colliding/mode.js); the order
// of every calculation and random draw is the same as in the single-page version.

function resetSimulationState() {
  state.running = false;
  state.pausedBy = null;
  silenceBeamHum();
  state.eta = 0.0;
  state.rampGoal = null;
  state.thetaA = -Math.PI * 0.5;
  state.thetaB = -Math.PI * 0.5;
  state.unwrappedA = 0.0;
  state.unwrappedB = 0.0;
  state.completedLaps = 0;
  state.T_int = 300.0;
  state.lastTelemetryTempK = 300.0;
  state.doseRate_mSv = 0.00012;
  state.radSpike_mSv = 0.0;
  state.simTimeSec = 0.0;
  state.visClockSec = 0.0;
  state.telemetryHistory = [];
  state.telemetryStride = 1;
  state.telemetryFrameTick = 0;
  state.keyMoments = [];
  state.recordedMomentTags = new Set();
  MODE.onReset(); // the mode's own state (Acceleration: charge, nuclide, debris; Colliding: back to the ramp)
  updateSpeciesPropertiesCard();
  updatePlaybackUI();
}

// The Pause button; also used when the app leaves the screen: reason "background" (another tab or app,
// Telegram minimized, phone locked, another page of the app).
function pauseSimulation(reason = null) {
  state.running = false;
  state.pausedBy = reason;
  silenceBeamHum();
  if (state.telemetryHistory.length > 0) {
    pushTelemetrySnapshot(true);
  }
  updatePlaybackUI();
}

// =============================================================================
// 7. PHYSICS STEP INTEGRATOR & TELEMETRY UPDATER
// =============================================================================
function stepPhysics(rawDt) {
  const isRunning = Boolean(state.running);
  const dt = isRunning ? Math.min(Math.max(rawDt, 0.0), 0.05) : 0.0;
  const etaTarget = sliderToTargetEta(state.goalSpeedSlider);
  const timeMult = timeScaleFromSlider(state.timeScaleSlider);

  if (isRunning) {
    state.simTimeSec += dt * timeMult;
    state.visClockSec += dt;
    // Ramp toward the goal speed (held while Colliding mode plays a collision: MODE.holdRamp). Every change of
    // speed, up or down, takes the ramp duration: the rapidity moves evenly from where it was to the new goal.
    if (!MODE.holdRamp(dt)) {
      if (state.rampGoal !== etaTarget) {
        state.rampFrom = state.eta;
        state.rampGoal = etaTarget;
      }
      const rampRate = Math.abs(etaTarget - state.rampFrom) / Math.max(0.5, state.rampDuration);
      if (state.eta < etaTarget) {
        state.eta = Math.min(etaTarget, state.eta + rampRate * dt);
      } else if (state.eta > etaTarget) {
        state.eta = Math.max(etaTarget, state.eta - rampRate * dt);
      }
      if (state.eta === etaTarget) state.rampGoal = null; // arrived (the 16 T limit can still take the beam away again)
    }
  }

  const sp = MODE.primarySpecies();
  const m0_kg = sp.mass_kg || (sp.mass_u * CONST.m_u);
  const qZ0 = Math.max(1, Math.abs(MODE.chargeNumber(sp)));
  const qC0 = qZ0 * CONST.e;
  const kin0 = kinematicsFromEta(state.eta);

  // The mode's physics before the revolution step. Acceleration mode's material sphere may stop at the
  // 16 T dipole limit, lose electrons (a higher charge) and break up; its nuclei may spallate.
  const step = {
    sp, m0_kg, isRunning, dt,
    qZ: qZ0,
    qC: qC0,
    kin: kin0,
    B_req: (kin0.u * m0_kg * CONST.c) / (qC0 * CONST.rho_dipole),
    magnetLimited: false,
    tidalStrain: 0.0
  };
  MODE.beforeRevolution(step);
  const { qZ, qC, kin, B_req, magnetLimited, tidalStrain } = step;

  // Revolution frequency & visual RPM
  const f_rev = kin.v / CONST.C_ring;
  const rpmPhys = 60.0 * f_rev;
  const rpmVis = timeMult * rpmPhys;
  const visualRPS = rpmVis / 60.0;
  const f_vis = visualRPS;
  const dTheta = TWO_PI * visualRPS * (state.running ? dt : 0.0);

  const prevUnwrappedA = state.unwrappedA;
  state.unwrappedA += dTheta;
  state.unwrappedB += state.colliderGeo === "FIXED_TARGET" ? 0.0 : dTheta;

  const beamSoundActive = state.running && !MODE.inDetectorPhase() && visualRPS > 0.01;
  updateBeamHum(visualRPS, kin.gamma, beamSoundActive);

  const newLaps = Math.floor(state.unwrappedA / TWO_PI);
  if (newLaps > state.completedLaps) {
    state.completedLaps = newLaps;
    if (beamSoundActive) {
      playSpinClick(visualRPS);
    }
  }

  state.thetaA = ((-Math.PI * 0.5 + state.unwrappedA) % TWO_PI + TWO_PI) % TWO_PI;
  state.thetaB = state.colliderGeo === "FIXED_TARGET"
    ? -Math.PI * 0.5
    : ((-Math.PI * 0.5 - state.unwrappedB) % TWO_PI + TWO_PI) % TWO_PI;

  // Anti-stroboscopic phase slip near 60 Hz multiples
  const arcRad = Math.min(TWO_PI, TWO_PI * f_vis * 0.016);
  const cov = arcRad / TWO_PI;
  const ringBlend = cov * cov * (3.0 - 2.0 * cov);
  if (state.running && ringBlend < 0.95 && Math.abs(f_vis - Math.round(f_vis / 60.0) * 60.0) < 2.0) {
    state.thetaSlip = (state.thetaSlip + 0.37 * Math.PI * (60.0 * dt)) % TWO_PI;
  }

  // Colliding mode: Auto-Collide when the target speed is reached & the beams cross IP1
  MODE.afterRevolution({ etaTarget, prevUnwrappedA, dTheta });

  // Synchrotron Radiation Power & Coherent CSR enhancement
  const P_avg_1 = syncPowerSingleW(qC, kin.u);
  const U0_eV_1 = (qC * qC) / (3.0 * CONST.eps0 * CONST.e * CONST.rho_dipole) * Math.pow(kin.u, 3) * kin.gamma;
  const eps_c_eV = (1.5 * CONST.hbar * CONST.c / (CONST.e * CONST.rho_dipole)) * kin.u * kin.gamma * kin.gamma;

  const cohMult = coherentBunchMultiplier(activeBunchN(), kin);
  const P_total_W = P_avg_1 * cohMult;
  const U0_total_eV = U0_eV_1 * cohMult;

  // System Temperature & Thermal Index [0, 1]
  let tempK = CONST.T_wall;
  let thermalIdx = 0.0;
  let eps_geom = (sp.norm_emit || 2.0e-6);

  // The mode's own temperature (Colliding: the cooling fireball after a collision; Acceleration: a material
  // sphere's internal temperature), otherwise the beam's emittance temperature
  const modeTemp = MODE.systemTemperature({ sp, kin, dt });
  if (modeTemp) {
    tempK = modeTemp.tempK;
    thermalIdx = modeTemp.thermalIdx;
  } else {
    const C_q = (55.0 / (32.0 * Math.sqrt(3.0))) * (CONST.hbar / (m0_kg * CONST.c));
    const eps_ad = (sp.norm_emit || 2.0e-6) / Math.max(kin.u, 1e-3);
    const eps_eq = (C_q * kin.gamma * kin.gamma * CONST.H_bar) / CONST.rho_dipole;
    const alpha_x = 0.5 * P_avg_1 / (kin.gamma * m0_kg * CONST.c * CONST.c);
    const w_rad = 1.0 - Math.exp(-Math.min(50.0, 2.0 * alpha_x * 10.0));
    eps_geom = (1.0 - w_rad) * eps_ad + w_rad * eps_eq;
    tempK = CONST.T_wall + (kin.u * kin.u * m0_kg * CONST.c * CONST.c * eps_geom) / (CONST.betaTwiss * CONST.kB);
    thermalIdx = Math.max(0.0, Math.min(1.0, Math.log10(tempK / CONST.T_wall) / 6.8));
  }

  // Control Room Dosimeter (RAD) Physics: Synchrotron flux + Transient Spallation/Collision Spikes
  if (isRunning && state.radSpike_mSv > 0.0) {
    state.radSpike_mSv *= Math.exp(-dt / 0.50); // Smooth ~1.5 s decay back to baseline
    if (state.radSpike_mSv < 1e-6) state.radSpike_mSv = 0.0;
  }
  const baseline_mSv = 0.00012; // 0.12 µSv/h ambient baseline
  if (isRunning || state.eta === 0.0) {
    let syncDose_mSv = 0.0;
    const isBeamCirculating = !MODE.inDetectorPhase() && kin.beta > 0.001;
    if (isBeamCirculating) {
      const logG = Math.log10(Math.max(1.0, kin.gamma));
      const bunchScale = MODE.doseBunchScale(qZ); // Acceleration's particle beam: by N; otherwise by the charge
      // Smooth rise with beta and steep relativistic gamma^4 wall-leakage scaling near c
      syncDose_mSv = bunchScale * (
        0.018 * Math.pow(kin.beta, 3) +
        1.65 * Math.pow(logG, 2.2) +
        14.5 * Math.pow(Math.max(0.0, logG - 0.8), 3.4)
      );
    }
    state.doseRate_mSv = baseline_mSv + syncDose_mSv + state.radSpike_mSv;
  }

  // Poisson-like Geiger Counter Micro-Clicks when doseRate > 0.5 mSv/h (strictly while running)
  if (isRunning && state.doseRate_mSv > 0.5) {
    const logDose = Math.max(0.0, Math.log10(state.doseRate_mSv / 0.5));
    const clickRateHz = Math.min(18.0, 1.8 + 5.2 * logDose);
    if (Math.random() < clickRateHz * dt) {
      playGeigerTick();
    }
  }

  state.lastTelemetryTempK = tempK;

  // Record radiation threshold Key Moments & time-series snapshot while running
  if (state.running) {
    MODE.recordRunMoments(eps_c_eV); // Acceleration: X-ray & hard-γ synchrotron light
    if (state.doseRate_mSv >= 1.0) {
      recordKeyMoment("rad_elevated", "RAD Elevated (≥ 1 mSv/h)", "#fbbf24");
    }
    if (state.doseRate_mSv >= 50.0) {
      recordKeyMoment("rad_high_flux", "RAD High Flux (≥ 50 mSv/h)", "#f87171");
    }
    pushTelemetrySnapshot(false);
  }

  return {
    sp, kin, B_req, magnetLimited, tidalStrain,
    f_rev, rpmPhys, rpmVis, f_vis, arcRad, ringBlend,
    P_total_W, U0_total_eV, eps_c_eV,
    tempK, thermalIdx, thermalRGB: thermalIndexToRGB(thermalIdx),
    eps_geom,
    doseRate_mSv: state.doseRate_mSv
  };
}
