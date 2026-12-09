// =============================================================================
// 4B. SIMULATION TIME TRACKER, TELEMETRY RING BUFFER & KEY MOMENTS RECORDER
// =============================================================================
function recordKeyMoment(tag, label, color = "#fbbf24") {
  if (state.recordedMomentTags.has(tag)) return;
  const tNow = state.simTimeSec;
  const timeMult = timeScaleFromSlider(state.timeScaleSlider);
  const dedupWindow = Math.min(0.05, 0.04 * timeMult);
  // Deduplicate if an identical label was logged within 0.05s of simulated time
  for (let i = state.keyMoments.length - 1; i >= 0; i--) {
    const m = state.keyMoments[i];
    if (m.label === label && Math.abs(tNow - m.t) < 0.05) return;
    if (Math.abs(tNow - m.t) < dedupWindow && m.tag === tag) return;
  }
  state.recordedMomentTags.add(tag);
  state.keyMoments.push({
    t: tNow,
    tag,
    label,
    color
  });
  // Force an immediate telemetry snapshot at this exact Key Moment
  pushTelemetrySnapshot(true, label);
}

// Ring-averaged single-particle synchrotron power (W): Liénard formula in the dipole radius.
function syncPowerSingleW(qC, u) {
  return (qC * qC * CONST.c) / (3.0 * CONST.eps0 * CONST.C_ring * CONST.rho_dipole) * Math.pow(u, 4);
}

// Incoherent + coherent (CSR) multiplier for an N-particle Gaussian bunch (Padé form factor).
function coherentBunchMultiplier(N, kin) {
  const sigma_z = 0.03 / Math.sqrt(1.0 + kin.u);
  const kappa = 1.5 * Math.pow(kin.gamma, 3) * (sigma_z / CONST.rho_dipole);
  const F_coh = Math.pow(1.0 + 0.4434 * kappa + 0.8668 * Math.pow(kappa, 1.5) + Math.pow(kappa / 0.926083, 2), -2.0 / 3.0);
  return N * (1.0 + (N - 1.0) * F_coh);
}

function activeBunchN() {
  return MODE.bunchN(); // Acceleration mode's particle beam: N particles; otherwise one
}

function computeCurrentSnapshotValues() {
  const sp = MODE.primarySpecies();
  const kin = kinematicsFromEta(state.eta);
  const mA = speciesMassMeV(sp);
  const energyMeV = MODE.snapshotEnergyMeV(kin, mA); // Acceleration: kinetic energy; Colliding: √s of the pair
  const qZ = Math.max(1, Math.abs(MODE.chargeNumber(sp)));
  const qC = qZ * CONST.e;
  const syncPowerW = syncPowerSingleW(qC, kin.u) * coherentBunchMultiplier(activeBunchN(), kin);

  const tempK = state.lastTelemetryTempK || state.T_int || 300.0;
  const radDoseSvPerHr = (state.doseRate_mSv || 0.00012) / 1000.0;

  return {
    t: state.simTimeSec,
    velocityBeta: kin.beta,
    gamma: kin.gamma,
    energyMeV,
    tempOrPower: tempK,
    tempK,
    syncPowerW,
    radDoseSvPerHr,
    keyEvent: ""
  };
}

function pushTelemetrySnapshot(force = false, eventLabel = "") {
  if (!force) {
    state.telemetryFrameTick++;
    if (state.telemetryFrameTick % state.telemetryStride !== 0) return;
  }
  const snap = computeCurrentSnapshotValues();
  if (eventLabel) snap.keyEvent = eventLabel;

  // If forced at the exact same timestamp as the last entry, enrich the last entry
  const len = state.telemetryHistory.length;
  if (force && len > 0 && Math.abs(state.telemetryHistory[len - 1].t - snap.t) < 1e-12) {
    const prev = state.telemetryHistory[len - 1];
    prev.velocityBeta = snap.velocityBeta;
    prev.gamma = snap.gamma;
    prev.energyMeV = snap.energyMeV;
    prev.tempOrPower = snap.tempOrPower;
    prev.tempK = snap.tempK;
    prev.syncPowerW = snap.syncPowerW;
    prev.radDoseSvPerHr = snap.radDoseSvPerHr;
    if (eventLabel) {
      prev.keyEvent = prev.keyEvent ? `${prev.keyEvent}; ${eventLabel}` : eventLabel;
    }
    return;
  }

  state.telemetryHistory.push(snap);

  // Automatic even decimation when exceeding 450 points (preserving index 0, keyEvent rows, and latest point)
  if (state.telemetryHistory.length > 450) {
    const compacted = [];
    const n = state.telemetryHistory.length;
    for (let i = 0; i < n; i++) {
      const item = state.telemetryHistory[i];
      if (i === 0 || i === n - 1 || i % 2 === 0 || item.keyEvent) {
        compacted.push(item);
      }
    }
    // If keyEvents prevented enough reduction, thin even non-key points
    if (compacted.length > 450) {
      const slim = [compacted[0]];
      const step = (compacted.length - 1) / 300;
      for (let k = 1; k < 300; k++) {
        slim.push(compacted[Math.round(k * step)]);
      }
      slim.push(compacted[compacted.length - 1]);
      state.telemetryHistory = slim;
    } else {
      state.telemetryHistory = compacted;
    }
    state.telemetryStride *= 2;
  }
}

function updateExportButtonVisibility() {
  const btn = document.getElementById("btnExportRun");
  if (!btn) return;
  if (!state.running && state.telemetryHistory.length > 2) {
    btn.classList.remove("hidden");
  } else {
    btn.classList.add("hidden");
  }
}
