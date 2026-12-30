// =============================================================================
// 4. APPLICATION STATE & PARTICLE/MATERIAL LOOKUP HELPERS
// =============================================================================
// The state both modes share. Each mode adds its own fields (js/acceleration/beam.js, js/colliding/mode.js).
// =============================================================================

function getSpeciesById(id) {
  return SPECIES_BY_ID.get(id) || PARTICLE_PRESETS[0];
}

const state = {
  running: false,
  pausedBy: null, // why a run stopped without the Pause button: "background" (shown in the status line)
  rampDuration: 5.0,
  timeScaleSlider: 0.5,
  goalSpeedSlider: etaToSlider(Math.atanh(0.99)), // 0.99c, which the page's markup shows too
  // Dynamic physics state
  eta: 0.0,
  rampFrom: 0.0,  // the ramp under way (stepPhysics): the rapidity it started from …
  rampGoal: null, // … and its goal; null: none
  thetaA: -Math.PI * 0.5,
  thetaB: -Math.PI * 0.5,
  unwrappedA: 0.0,
  unwrappedB: 0.0,
  completedLaps: 0,
  thetaSlip: 0.0,
  T_int: 300.0, // a material sphere's internal temperature (Acceleration mode)
  colliderGeo: "HEAD_ON", // "HEAD_ON" | "FIXED_TARGET" (Colliding mode: beam B then stands still at IP1)
  discoveredSet: new Set(), // rare particles & elements found in this visit (discoveries.js)
  // Control Room Dosimeter state (in mSv/h; 0.00012 mSv/h = 0.12 µSv/h baseline)
  doseRate_mSv: 0.00012,
  radSpike_mSv: 0.0,
  // Simulation Time Tracker, Visual Clock, 450-point Telemetry Ring Buffer & Key Moments
  simTimeSec: 0.0,
  visClockSec: 0.0,
  telemetryHistory: [],
  telemetryStride: 1,
  telemetryFrameTick: 0,
  keyMoments: [],
  recordedMomentTags: new Set(),
  // Metric × Time Chart Modal state
  chartModalOpen: false,
  activeChartMetric: "beta", // "beta" | "gamma" | "energy" | "temp" | "rad"
  chartTempMode: "temp",     // "temp" (K) | "power" (W)
  chartScaleMode: "linear",  // "linear" | "log"
  chartHoverX: null
};
