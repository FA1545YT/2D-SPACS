// =============================================================================
// COLLIDING MODE — CONTROLS, READOUTS AND THE MODE OBJECT (colliding.html)
// =============================================================================
// MODE is what the shared simulator (js/sim/) asks of the mode on this page; js/acceleration/mode.js has
// the same members for the Acceleration page.
// Colliding mode's own state (the state both modes share is in js/sim/state.js)
Object.assign(state, {
  projAId: "proton",
  projBId: "proton",
  autoCollide: true,
  collidePhase: "PHASE_1_RAMP", // "PHASE_1_RAMP" | "PHASE_3_DETECTOR"
  collisionTimePost: 0.0,
  lastCollisionEvent: null,
  renderedDetectorTracks: [],
  highlightedTrackIdx: -1
});

// ---- Physics ----------------------------------------------------------------------------------------
// While the detector view plays a collision the speed is held and the collision's own clock runs
function collidingHoldRamp(dt) {
  if (state.collidePhase !== "PHASE_3_DETECTOR") return false;
  state.collisionTimePost += dt;
  return true;
}

// After the revolution step (MODE.afterRevolution)
function collidingAfterRevolution({ etaTarget, prevUnwrappedA, dTheta }) {
  // Auto-Collide: only once the ramp has reached the goal speed (stepPhysics sets state.eta to etaTarget
  // exactly), and when the beams cross IP1. A window in rapidity fired far too early: near c, 3 % of the
  // rapidity is a factor of about 1.5 in γ.
  if (state.collidePhase === "PHASE_1_RAMP" && state.running && state.autoCollide) {
    if (etaTarget > 0.01 && Math.abs(state.eta - etaTarget) <= 1e-9 * etaTarget) {
      const factor = state.colliderGeo === "FIXED_TARGET" ? 1.0 : 2.0;
      const kPrev = Math.floor((factor * prevUnwrappedA) / TWO_PI);
      const kNext = Math.floor((factor * state.unwrappedA) / TWO_PI);
      if (kNext > kPrev || dTheta > 0.5) {
        executeVertexCollision();
      }
    }
  }
}

// The fireball cooling after a collision (MODE.systemTemperature); before it, the beam's (null)
function collidingSystemTemperature() {
  if (!(state.collidePhase === "PHASE_3_DETECTOR" && state.lastCollisionEvent)) return null;
  let tempK, thermalIdx;
  const tau0 = 0.08;
  tempK = Math.max(300.0, state.lastCollisionEvent.T_peak_K * Math.pow(tau0 / (tau0 + state.collisionTimePost), 1.0 / 3.0));
  thermalIdx = Math.max(0.0, Math.min(1.0, (Math.log10(tempK) - Math.log10(300.0)) / (Math.log10(T_FIREBALL_MAX_K) - Math.log10(300.0))));
  return { tempK, thermalIdx };
}

// The telemetry's energy (MODE.snapshotEnergyMeV): the pair's centre-of-mass energy √s
function collidingSnapshotEnergyMeV(kin, mA) {
  const spB = getSpeciesById(state.projBId);
  const mB = speciesMassMeV(spB);
  const uA = Math.max(0.0, kin.u);
  const uB = state.colliderGeo === "FIXED_TARGET" ? 0.0 : uA;
  const cKin = computeCollisionKinematics(mA, uA, mB, uB, state.colliderGeo);
  return cKin.sqrt_s;
}

// ---- Controls made from the data files ------------------------------------------------------------
// The "Famous Experiments" buttons (data/experiments.json)
function buildExperimentButtons() {
  document.getElementById("expPresetList").replaceChildren(...EXPERIMENTS.map(exp => {
    const btn = document.createElement("button");
    btn.className = "exp-btn";
    btn.type = "button";
    btn.dataset.exp = exp.id;
    if (exp.note) btn.title = exp.note; // the optional "note": a tooltip, also read out by screen readers
    const label = document.createElement("span");
    label.textContent = exp.label;
    const tag = document.createElement("span");
    tag.className = "exp-tag";
    tag.textContent = exp.tag;
    btn.append(label, tag);
    return btn;
  }));
}

// An experiment's goal speed: "delta" is 1 − v/c (for speeds a hair below c), "beta" is v/c
function experimentEta(exp) {
  if (typeof exp.speed.delta === "number") return etaFromDelta(exp.speed.delta);
  const beta = exp.speed.beta;
  return beta >= 0.999 ? etaFromDelta(1.0 - beta) : Math.atanh(beta);
}

// The discovery tracker's badges (data/discoveries.json)
function buildDiscoveryBadges() {
  document.getElementById("discoveryGrid").replaceChildren(...DISCOVERIES.map(item => {
    const badge = document.createElement("div");
    badge.id = `disc_${item.key}`;
    badge.className = "disc-badge";
    badge.title = item.title;
    const label = document.createElement("span");
    label.textContent = item.label;
    const help = document.createElement("button");
    help.className = "help-q-btn";
    help.type = "button";
    help.dataset.help = item.help;
    help.dataset.discovery = item.key; // the help popup adds "found or not" and how to find it
    help.setAttribute("aria-label", `Help: ${item.helpLabel}`);
    help.textContent = "?";
    badge.append(label, help);
    return badge;
  }));
}

function populateCollidingControls() {
  buildExperimentButtons();
  buildDiscoveryBadges();

  // Projectile A & B dropdowns: every particle and material (data/particles.json, data/materials.json)
  const allCombinedHtml = particleOptionsHtml() + materialOptionsHtml();
  const selA = document.getElementById("selProjA");
  const selB = document.getElementById("selProjB");
  selA.innerHTML = allCombinedHtml;
  selB.innerHTML = allCombinedHtml;
  selA.value = state.projAId;
  selB.value = state.projBId;
}

// Head-on collider or fixed target: state, buttons and the label of B (the caller decides about a reset)
function setColliderGeometry(geo) {
  const isFT = geo === "FIXED_TARGET";
  state.colliderGeo = geo;
  document.getElementById("btnGeoHeadOn").classList.toggle("active", !isFT);
  document.getElementById("btnGeoFixed").classList.toggle("active", isFT);
  document.getElementById("lblProjBTitle").textContent = isFT ? "Stationary Target B (at Top IP1)" : "Projectile B (Counter-CW ↺)";
}

function wireCollidingControls() {
  wireDiscoveryReset();

  // Colliding Mode Geometry & Species
  const btnGeoH = document.getElementById("btnGeoHeadOn");
  const btnGeoF = document.getElementById("btnGeoFixed");
  btnGeoH.addEventListener("click", () => {
    setColliderGeometry("HEAD_ON");
    resetSimulationState();
  });
  btnGeoF.addEventListener("click", () => {
    setColliderGeometry("FIXED_TARGET");
    resetSimulationState();
  });
  document.getElementById("selProjA").addEventListener("change", e => {
    state.projAId = e.target.value;
    resetSimulationState();
  });
  document.getElementById("selProjB").addEventListener("change", e => {
    state.projBId = e.target.value;
    resetSimulationState();
  });
  document.getElementById("chkAutoCollide").addEventListener("change", e => {
    state.autoCollide = e.target.checked;
  });
  document.getElementById("btnTriggerCollide").addEventListener("click", () => {
    ensureAudioContext();
    tapAnswered(); // the collision makes its own sound
    state.running = true;
    updatePlaybackUI();
    executeVertexCollision();
  });

  // Replay Impact overlay button in Viewport B
  document.getElementById("btnReplayImpact").addEventListener("click", e => {
    e.stopPropagation();
    if (state.collidePhase === "PHASE_3_DETECTOR") {
      ensureAudioContext();
      tapAnswered(); // the collision sound plays again
      state.collisionTimePost = 0.0;
      state.radSpike_mSv = Math.max(state.radSpike_mSv, 95.0);
      state.running = true;
      playCollisionPuff();
      haptic("impact", "heavy");
      updatePlaybackUI();
    }
  });

  // One-Tap "Famous Experiments" Presets (data/experiments.json)
  document.querySelectorAll(".exp-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      haptic("impact", "medium");
      ensureAudioContext();
      uiSound("confirm");
      const preset = EXPERIMENTS.find(exp => exp.id === btn.dataset.exp);
      setColliderGeometry(preset ? preset.geometry : "HEAD_ON");
      if (preset) {
        state.projAId = preset.a;
        state.projBId = preset.b;
      }
      document.getElementById("selProjA").value = state.projAId;
      document.getElementById("selProjB").value = state.projBId;

      state.goalSpeedSlider = etaToSlider(preset ? experimentEta(preset) : etaFromDelta(1e-13));
      document.getElementById("sldGoalSpeed").value = state.goalSpeedSlider;

      resetSimulationState();
      updateGoalSpeedReadout();
      state.running = true;
      updatePlaybackUI();
    });
  });

  wireDetectorTaps();
}

// Shows restored selections in the controls (controls.js, syncControlsToState)
function syncCollidingControls() {
  setColliderGeometry(state.colliderGeo);
  document.getElementById("selProjA").value = state.projAId;
  document.getElementById("selProjB").value = state.projBId;
  document.getElementById("chkAutoCollide").checked = state.autoCollide;
}

// ---- Readouts ---------------------------------------------------------------------------------------
function updateCollidingPropertiesCard() {
  const spA = getSpeciesById(state.projAId);
  const spB = getSpeciesById(state.projBId);
  document.getElementById("lblPropCardTitle").textContent = "2. Colliding Pair Properties (A vs B)";
  document.getElementById("propSym").textContent = `${spA.symbol} vs ${spB.symbol}`;
  document.getElementById("propMass").textContent = `${speciesMassMeV(spA).toExponential(2)} / ${speciesMassMeV(spB).toExponential(2)} MeV`;
  document.getElementById("propCharge").textContent = `${spA.charge_e}e / ${spB.charge_e}e`;
  document.getElementById("propRadius").textContent = humanizeCodeText(classifyPairFamily(spA, spB));
}

// The energy left for new particles (Q), in GeV like the thresholds; slow beams bring MeV, keV or eV
function formatAvailableQ(v) {
  if (v >= 1e10) return `${(v / 1e3).toExponential(2)} GeV`;
  if (v >= 1e3 || v <= 0) return `${(v / 1e3).toFixed(2)} GeV`;
  if (v >= 1) return `${v.toFixed(2)} MeV`;
  return v >= 1e-3 ? `${(v * 1e3).toFixed(2)} keV` : `${(v * 1e6).toFixed(2)} eV`;
}

// Telemetry card 3: centre-of-mass energy & multiplicity, and the live threshold meter in the sidebar
function updateCollidingCard3(tel) {
  const spA = getSpeciesById(state.projAId);
  const spB = getSpeciesById(state.projBId);
  const cKin = computeCollisionKinematics(speciesMassMeV(spA), tel.kin.u, speciesMassMeV(spB), state.colliderGeo === "FIXED_TARGET" ? 0 : tel.kin.u, state.colliderGeo);
  const sStr = formatEnergyMeV(cKin.sqrt_s);
  setText(byId("teleCard3Lbl"), "3. Center-of-Mass Energy (√s)");
  setText(byId("teleCard3Main"), `√s = ${sStr}`);
  setText(byId("teleCard3Sub1"), `Available Q = ${formatAvailableQ(cKin.Q_cm)}`);
  const mult = detectorViewActive() ? state.lastCollisionEvent.multiplicity : 0; // of the collision on screen
  setText(byId("teleCard3Sub2"), `Multiplicity = ${mult} tracks`);

  // Update Live Higgs & Regime Threshold Meter in Colliding Mode Sidebar. With nuclei, molecules or grains
  // it shows √s_NN, the energy of one colliding nucleon pair: new particles are made in single
  // nucleon–nucleon collisions (collision.js, channelEnergyMeV), so only √s_NN can be read against the ticks.
  const lblLiveSqrtS = byId("lblLiveSqrtS");
  const barLive = byId("barLiveThreshold");
  if (lblLiveSqrtS && barLive) {
    const perPair = isMadeOfNucleons(spA) || isMadeOfNucleons(spB);
    const meterKin = perPair
      ? nucleonPairKinematics(spA, tel.kin.u, spB, state.colliderGeo === "FIXED_TARGET" ? 0 : tel.kin.u, state.colliderGeo)
      : cKin;
    const mStr = formatEnergyMeV(meterKin.sqrt_s);
    setHidden(byId("lblLiveSqrtSNN"), !perPair);
    // Shown only for a pair that would really fuse here (collision.js: fusionProduct, FUSION_WINDOW_MEV_PER_U)
    const inFusionWin = isInFusionWindow(cKin.E_rel_MeV_per_u) && fusionProduct(spA, spB) !== null;
    setText(lblLiveSqrtS, inFusionWin
      ? `${mStr} (${cKin.E_rel_MeV_per_u.toFixed(1)} MeV/u • Fusion Window!)`
      : mStr);
    // Map √s from 1 GeV (1e3 MeV) to 10^6.2 MeV (~1.58 TeV) logarithmically onto [0, 100%]
    const logMin = 3.0; // 10^3 MeV = 1 GeV
    const logMax = 6.2; // ~1.58 TeV
    const logCur = Math.log10(Math.max(100.0, meterKin.sqrt_s));
    const fillPct = Math.max(2.0, Math.min(100.0, ((logCur - logMin) / (logMax - logMin)) * 100.0));
    setStyle(barLive, "width", `${fillPct.toFixed(1)}%`);
  }
}

// The collision just seen leads the status line (after the "Paused Automatically" note of a run stopped in the background)
function collidingTickerPriorityHtml() {
  if (state.collidePhase === "PHASE_3_DETECTOR" && state.lastCollisionEvent) {
    const ev = state.lastCollisionEvent;
    if (ev.fusedSummary) {
      return `<strong style="color:#fde047;">Heavy-Ion Fusion Complete:</strong> <span style="color:#38bdf8;font-weight:700;">${ev.spA.symbol} + ${ev.spB.symbol}</span> fused in the Coulomb-barrier window (<span style="color:#fbbf24;font-weight:700;">${ev.ePerU_MeV.toFixed(1)} MeV/u</span>) to synthesize <strong style="color:#fde047;">${ev.fusedSummary}</strong>!`;
    }
    const sFmt = formatEnergyMeV(ev.sqrt_s_MeV, 2, 2, 1);
    return `<strong style="color:#34d399;">Collision Complete:</strong> <span style="color:#38bdf8;font-weight:700;">${ev.reaction}</span> (<span style="color:#fbbf24;font-weight:700;">√s = ${sFmt}</span>) at <span style="color:#fb7185;font-weight:700;">${ev.T_peak_K.toExponential(2)} K</span>, leaving <strong style="color:#fff;">${ev.multiplicity} particle tracks</strong>${ev.fromRest ? " (from rest: 0.01c was used)" : ""}.`;
  }
  return "";
}

// With Auto-Collide off the beams go round at the goal speed until the button is pressed
function collidingTickerHtml() {
  const target = sliderToTargetEta(state.goalSpeedSlider);
  if (state.autoCollide || target <= 0.01 || Math.abs(state.eta - target) > 1e-9 * target) return "";
  return `<strong style="color:#34d399;">Goal Speed Reached:</strong> Auto-Collide is off. Press <strong style="color:#fde047;">💥 Trigger Collision Now</strong> to let the beams meet.`;
}

function collidingPairLabel() {
  return `${getSpeciesById(state.projAId).symbol} + ${getSpeciesById(state.projBId).symbol} (${humanizeCodeText(state.colliderGeo)})`;
}

// ---- The mode object --------------------------------------------------------------------------------
const MODE = Object.freeze({
  id: "colliding",

  // Physics (js/sim/physics.js, js/sim/telemetry.js): beam A sets the ring's speed and field
  primarySpecies: () => getSpeciesById(state.projAId),
  chargeNumber: sp => sp.charge_e,
  bunchN: () => 1,
  snapshotEnergyMeV: collidingSnapshotEnergyMeV,
  holdRamp: collidingHoldRamp,
  beforeRevolution() {},
  inDetectorPhase: () => state.collidePhase === "PHASE_3_DETECTOR",
  afterRevolution: collidingAfterRevolution,
  systemTemperature: collidingSystemTemperature,
  doseBunchScale: qZ => 1.0 + 0.25 * Math.log10(Math.max(1, qZ)),
  recordRunMoments() {},
  onReset() {
    state.collidePhase = "PHASE_1_RAMP";
    state.collisionTimePost = 0.0;
    byId("collisionStatus").textContent = "";
  },
  onGoalSpeedChanged() {
    // A new target speed leaves the detector view for a new ramp
    if (state.collidePhase === "PHASE_3_DETECTOR") {
      state.collidePhase = "PHASE_1_RAMP";
    }
  },

  // Drawing (js/sim/render.js)
  drawRingBeams: drawCollidingRingBeams,
  drawViewportB: drawCollidingViewportB,
  viewportB: Object.freeze({
    titles: COLLIDING_VPB_TITLES,
    footers: COLLIDING_VPB_FOOTERS,
    view: () => (detectorViewActive() ? "detector" : "ramp"),
    updateButtons: updateCollidingViewportBButtons
  }),

  // Readouts (js/sim/readouts.js)
  updateCard3: updateCollidingCard3,
  stripBadgeOn: () => false,
  tickerPriorityHtml: collidingTickerPriorityHtml,
  tickerHtml: collidingTickerHtml,

  // Controls (js/sim/controls.js)
  populateControls: populateCollidingControls,
  wireControls: wireCollidingControls,
  updatePropertiesCard: updateCollidingPropertiesCard,
  viewportBGuideKey: "detector_overview",
  sessionFields: Object.freeze({
    colliderGeo: { oneOf: ["HEAD_ON", "FIXED_TARGET"] },
    projAId: { check: id => SPECIES_BY_ID.has(id) },
    projBId: { check: id => SPECIES_BY_ID.has(id) },
    autoCollide: { type: "boolean" }
  }),
  syncControlsToState: syncCollidingControls,

  // Charts and export (js/sim/charts.js, js/sim/export.js)
  energyChartTitle: "Center-of-Mass Energy (√s, MeV) × Simulated Lab Time",
  runLabel: () => "Colliding Mode",
  // The collision picture of the export (detector.js), while the detector shows a collision with tracks
  collisionReport: Object.freeze({
    available: collisionReportAvailable,
    summary: collisionReportSummary,
    render: renderCollisionReportCanvas
  }),
  speciesSummary: collidingPairLabel,
  speciesReportLabel: collidingPairLabel
});
