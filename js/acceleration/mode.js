// =============================================================================
// ACCELERATION MODE — CONTROLS, READOUTS AND THE MODE OBJECT (acceleration.html)
// =============================================================================
// MODE is what the shared simulator (js/sim/) asks of the mode on this page; js/colliding/mode.js has
// the same members for the Colliding page.
// ---- Controls ---------------------------------------------------------------------------------------
function populateAccelControls() {
  document.getElementById("selParticlePreset").innerHTML = particleOptionsHtml();
  const selMat = document.getElementById("selMaterialPreset");
  selMat.innerHTML = materialOptionsHtml();
  selMat.value = state.materialId;
  if (!state.useCustomMass) showPresetMass(); // the start material's mass, from the data
}

// The mass beside the custom-mass slider; screen readers say it too, not the knob's place (0 to 1)
function showMassValue(text) {
  document.getElementById("lblCustomMassVal").textContent = text;
  document.getElementById("sldCustomMass").setAttribute("aria-valuetext", text);
}

// The material's own mass, with the knob of the custom-mass slider at it
function showPresetMass() {
  const { mass_u } = getSpeciesById(state.materialId);
  state.customMassSlider = Math.log10(mass_u) / 12.0;
  document.getElementById("sldCustomMass").value = state.customMassSlider;
  showMassValue(`${mass_u.toFixed(1)} u`);
}

function wireAccelControls() {
  // Sub-mode toggle (Particle vs Material)
  const btnSubP = document.getElementById("btnSubParticle");
  const btnSubM = document.getElementById("btnSubMaterial");
  const setSubMode = mode => {
    const isMaterial = mode === "material_sphere";
    state.subMode = mode;
    btnSubP.classList.toggle("active", !isMaterial);
    btnSubM.classList.toggle("active", isMaterial);
    document.getElementById("subPanelParticle").classList.toggle("hidden", isMaterial);
    document.getElementById("subPanelMaterial").classList.toggle("hidden", !isMaterial);
    resetSimulationState();
  };
  btnSubP.addEventListener("click", () => setSubMode("particle_beam"));
  btnSubM.addEventListener("click", () => setSubMode("material_sphere"));

  // Particle dropdown & N slider
  document.getElementById("selParticlePreset").addEventListener("change", e => {
    state.particleId = e.target.value;
    resetSimulationState();
  });
  const sldN = document.getElementById("sldParticleN");
  sldN.addEventListener("input", e => {
    state.particleN = parseInt(e.target.value, 10);
    document.getElementById("lblParticleN").textContent = state.particleN;
  });
  document.querySelectorAll(".n-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      state.particleN = parseInt(btn.dataset.n, 10);
      sldN.value = state.particleN;
      document.getElementById("lblParticleN").textContent = state.particleN;
    });
  });

  // Material dropdown & custom mass slider
  document.getElementById("selMaterialPreset").addEventListener("change", e => {
    state.materialId = e.target.value;
    state.useCustomMass = false;
    document.getElementById("lblCustomMassMode").textContent = "Preset Active";
    showPresetMass(); // keep the mass readout in sync with the newly selected preset
    resetSimulationState();
  });
  const sldMass = document.getElementById("sldCustomMass");
  sldMass.addEventListener("input", e => {
    state.useCustomMass = true;
    state.customMassSlider = parseFloat(e.target.value);
    const m_u = Math.pow(10, 12.0 * state.customMassSlider);
    document.getElementById("lblCustomMassMode").textContent = "Custom Override";
    showMassValue(m_u >= 1e4 ? `${m_u.toExponential(2)} u` : `${m_u.toFixed(1)} u`);
    resetSimulationState(); // another sphere, so it starts from rest, as with a new material
  });
  document.getElementById("btnUsePresetMass").addEventListener("click", () => {
    state.useCustomMass = false;
    document.getElementById("lblCustomMassMode").textContent = "Preset Active";
    showPresetMass();
    resetSimulationState();
  });
  document.getElementById("chkDipoleLimit").addEventListener("change", e => {
    state.enforceDipoleLimit = e.target.checked;
  });
}

// Shows restored selections in the controls (controls.js, syncControlsToState)
function syncAccelControls() {
  const isMaterial = state.subMode === "material_sphere";
  document.getElementById("btnSubParticle").classList.toggle("active", !isMaterial);
  document.getElementById("btnSubMaterial").classList.toggle("active", isMaterial);
  document.getElementById("subPanelParticle").classList.toggle("hidden", isMaterial);
  document.getElementById("subPanelMaterial").classList.toggle("hidden", !isMaterial);
  document.getElementById("selParticlePreset").value = state.particleId;
  document.getElementById("sldParticleN").value = state.particleN;
  document.getElementById("lblParticleN").textContent = state.particleN;
  document.getElementById("selMaterialPreset").value = state.materialId;
  document.getElementById("sldCustomMass").value = state.customMassSlider;
  if (state.useCustomMass) {
    const m_u = Math.pow(10, 12.0 * state.customMassSlider);
    document.getElementById("lblCustomMassMode").textContent = "Custom Override";
    showMassValue(m_u >= 1e4 ? `${m_u.toExponential(2)} u` : `${m_u.toFixed(1)} u`);
  } else {
    document.getElementById("lblCustomMassMode").textContent = "Preset Active";
    showPresetMass();
  }
  document.getElementById("chkDipoleLimit").checked = state.enforceDipoleLimit;
}

// ---- Readouts ---------------------------------------------------------------------------------------
function updateAccelPropertiesCard() {
  let sp = getActiveAccelSpecies();
  document.getElementById("lblPropCardTitle").textContent = "2. Injected Species Properties";
  // After a spallation: what the beam has become, and what it was (¹⁹⁷Au (Gold), from ²⁰⁰Hg³⁰⁺)
  const symName = sp.symbol.endsWith(")") ? `${sp.symbol} — ${sp.name}` : `${sp.symbol} (${sp.name})`;
  document.getElementById("propSym").textContent = state.nuclearBroken && state.transmutationInfo
    ? `${accelLiveSymbol(sp)}, from ${sp.symbol}`
    : symName;
  const mMeV = speciesMassMeV(sp);
  document.getElementById("propMass").textContent = mMeV >= 1e4 ? `${sp.mass_u.toExponential(3)} u` : `${mMeV.toFixed(3)} MeV`;
  const qMax = state.subMode === "material_sphere" ? accelMaxChargeE(sp) : sp.max_charge_e;
  const qMaxStr = qMax ? ` (max +${qMax}e)` : "";
  document.getElementById("propCharge").textContent = `${state.dynamicChargeE} e${qMaxStr}`;
  const radStr = sp.radius_m < 1e-12 ? `${(sp.radius_m * 1e15).toFixed(2)} fm` : `${(sp.radius_m * 1e10).toFixed(2)} Å`;
  // A limit to 0.1 K with thousands separators (857.5 K, 700,000 K); the unit stays with its number
  const thStr = sp.T_break ? ` | Limit ${INT_FMT.format(Math.round(sp.T_break * 10) / 10)}\u00a0K` : "";
  document.getElementById("propRadius").textContent = radStr + thStr;
}

// Telemetry card 3: synchrotron radiation
function updateAccelCard3(tel) {
  // A particle beam's power and loss per turn are for the whole bunch (N particles radiating together)
  const bunch = state.subMode === "particle_beam" ? " (whole bunch)" : "";
  setText(byId("teleCard3Lbl"), "3. Synchrotron Radiation");
  setText(byId("teleCard3Main"), formatSI(tel.P_total_W, "W") + bunch);
  setText(byId("teleCard3Sub1"), formatSI(tel.U0_total_eV, "eV/turn") + bunch);
  setText(byId("teleCard3Sub2"), `Critical Photon = ${formatPhotonEnergyEV(tel.eps_c_eV)}`);
}

// Status line messages of this mode (after the shared "paused" ones)
function accelTickerHtml(tel) {
  if (state.nuclearBroken && state.transmutationInfo) {
    const stNum = state.transmutationInfo.stage || 1;
    const colHdr = state.transmutationInfo.isGold ? "#fde047" : "#38bdf8";
    // The pill's text without its "Stage N:" (the header already says which stage)
    const eqText = state.transmutationInfo.pillText.replace(/^Stage \d+( Breakdown)?:\s*/, "");
    return `<strong style="color:${colHdr};">Cascading Spallation (Stage ${stNum}/4):</strong> <span style="color:#fde047;font-weight:700;">${eqText}</span> at <span style="color:#fbbf24;font-weight:700;">γ = ${fmtGamma(tel.kin.gamma, 1)}</span> (<span style="color:#fb7185;font-weight:700;">T = ${fmtTempK(tel.tempK)} K</span>).`;
  }
  if (state.subMode === "material_sphere" && state.fragmented) {
    return `<strong style="color:#fb7185;">Material Breakup:</strong> <span style="color:#38bdf8;font-weight:700;">${tel.sp.symbol}</span> exceeded its structural or thermal limit (<span style="color:#fb7185;font-weight:700;">T = ${fmtTempK(tel.tempK)} K</span>, <span style="color:#fbbf24;">strain = ${(tel.tidalStrain * 100).toFixed(0)}%</span>) and shattered into a confined plasma oval.`;
  }
  if (tel.magnetLimited) {
    return `<strong style="color:#fb7185;">Dipole Magnet Limit Reached (16.0 T):</strong> <span style="color:#38bdf8;font-weight:700;">${tel.sp.symbol}</span> magnetic rigidity is clamped at <span style="color:#fbbf24;font-weight:700;">β = ${tel.kin.beta.toFixed(5)} c</span>.`;
  }
  if (state.subMode === "particle_beam") {
    return `<strong style="color:#34d399;">Beam Focused:</strong> Magnetic focusing squeezes <span style="color:#38bdf8;font-weight:700;">${state.particleN}× ${tel.sp.symbol}</span> into a tight single-file line (<span style="color:#fbbf24;font-weight:700;">γ = ${fmtGamma(tel.kin.gamma, 2)}</span>, <span style="color:#fb7185;">T = ${fmtTempK(tel.tempK)} K</span>).`;
  }
  return "";
}

// ---- The mode object --------------------------------------------------------------------------------
const MODE = Object.freeze({
  id: "acceleration",

  // Physics (js/sim/physics.js, js/sim/telemetry.js)
  primarySpecies: getActiveAccelSpecies,
  chargeNumber: () => state.dynamicChargeE, // electrons stripped during the run raise it
  bunchN: () => (state.subMode === "particle_beam" ? state.particleN : 1),
  snapshotEnergyMeV: (kin, mA) => kin.gammaMinus1 * mA, // kinetic energy
  holdRamp: () => false,
  beforeRevolution: accelBeforeRevolution,
  inDetectorPhase: () => false,
  afterRevolution() {},
  systemTemperature: accelSystemTemperature,
  doseBunchScale: accelDoseBunchScale,
  recordRunMoments: accelRecordRunMoments,
  onReset: accelOnReset,
  onGoalSpeedChanged() {},

  // Drawing (js/sim/render.js)
  drawRingBeams: drawAccelRingBeams,
  drawViewportB: drawAccelViewportB,
  viewportB: Object.freeze({
    titles: ACCEL_VPB_TITLES,
    footers: ACCEL_VPB_FOOTERS,
    view: () => "accel",
    updateButtons: updateAccelViewportBButtons
  }),

  // Readouts (js/sim/readouts.js)
  updateCard3: updateAccelCard3,
  stripBadgeOn: tel => (state.subMode === "material_sphere" && (state.dynamicChargeE > tel.sp.charge_e || state.fragmented)) || state.nuclearBroken,
  tickerPriorityHtml: () => "",
  tickerHtml: accelTickerHtml,

  // Controls (js/sim/controls.js)
  populateControls: populateAccelControls,
  wireControls: wireAccelControls,
  updatePropertiesCard: updateAccelPropertiesCard,
  viewportBGuideKey: "ACCEL_VIEWPORT_GUIDE",
  sessionFields: Object.freeze({
    subMode: { oneOf: ["particle_beam", "material_sphere"] },
    particleId: { check: id => PARTICLE_PRESETS.some(p => p.id === id) },
    particleN: { slider: "sldParticleN", integer: true },
    materialId: { check: id => MATERIAL_PRESETS.some(m => m.id === id) },
    useCustomMass: { type: "boolean" },
    customMassSlider: { slider: "sldCustomMass" },
    enforceDipoleLimit: { type: "boolean" }
  }),
  syncControlsToState: syncAccelControls,

  // Charts and export (js/sim/charts.js, js/sim/export.js)
  energyChartTitle: "Relativistic Kinetic Energy (MeV) × Simulated Lab Time",
  runLabel: () => `Acceleration Mode (${state.subMode === "particle_beam" ? "Particle Beam" : "Material Sphere"})`,
  speciesSummary: () => `${getActiveAccelSpecies().symbol} (${getActiveAccelSpecies().name})`,
  speciesReportLabel: () => `${getActiveAccelSpecies().symbol} — ${getActiveAccelSpecies().name}`
});
