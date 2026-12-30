// =============================================================================
// 2D SPACS — GRAPHICS QUALITY: HIGH / MEDIUM / LOW AND THE SETTINGS POPUP (all three pages)
// =============================================================================
// High is the full rendering, unchanged. Medium draws the two viewports at 75 % of the screen's
// pixel density, Low at 50 % (never below one canvas pixel per CSS pixel), and Low also drops the
// blurred glows and refreshes the text readouts half as often. The physics is the same at every level.
//
// "Auto" (the default) keeps High unless the frames are measurably slow while a run is going: it
// then tries Medium, then Low, and keeps a lower level only if it really made the frames faster.
// That last rule matters for phones that cap the frame rate (iOS Low Power Mode runs pages at
// 30 fps however light they are): there a lower level would not help, so quality stays High. The
// level found is remembered for the next launch, and Auto now and then tries one level up again.
//
// This file holds the choice and opens and closes the settings popup (also on the welcome page); the Auto
// governor and the drawing side are in js/sim/quality.js, which fills in qualityHooks. The popup's Sound
// choice is js/shared/sound.js.
const QUALITY_LEVELS = ["high", "medium", "low"];
const QUALITY_SETTINGS = Object.freeze({
  high: Object.freeze({ pixelScale: 1.0, glow: true, telemetryMs: 45 }),
  medium: Object.freeze({ pixelScale: 0.75, glow: true, telemetryMs: 45 }),
  low: Object.freeze({ pixelScale: 0.5, glow: false, telemetryMs: 90 })
});
const QUALITY_LABELS = Object.freeze({ auto: "Auto", high: "High", medium: "Medium", low: "Low" });
const QUALITY_STORAGE_MODE = "spacs.quality.mode";
const QUALITY_STORAGE_AUTO_LEVEL = "spacs.quality.autoLevel";

let qualityMode = "auto";     // the user's choice: "auto" | "high" | "medium" | "low"
let qualityLevel = "high";    // what is drawn now
let Q = QUALITY_SETTINGS.high;
let qualityLocked = false;    // fixed by a test harness: no governor, no settings changes

// Filled in by js/sim/quality.js on the simulator pages
const qualityHooks = {
  levelChanged() {},     // a new level is drawn: resize the canvases, redraw, restart the frame measurement
  modeChanged() {},      // a new choice in the settings: Auto starts measuring afresh
  lastFps() { return 0; }
};

function applyQualityLevel(level) {
  if (!hasKey(QUALITY_SETTINGS, level) || level === qualityLevel) return;
  qualityLevel = level;
  Q = QUALITY_SETTINGS[level];
  qualityHooks.levelChanged();
  updateQualityUI();
}

function setQualityMode(mode) {
  if (qualityLocked || !hasKey(QUALITY_LABELS, mode)) return;
  qualityMode = mode;
  storageSet(QUALITY_STORAGE_MODE, mode);
  qualityHooks.modeChanged();
  applyQualityLevel(mode === "auto" ? (storageGet(QUALITY_STORAGE_AUTO_LEVEL) || "high") : mode);
  updateQualityUI();
}

// ----- Settings popup ----------------------------------------------------------------------------
function updateQualityUI() {
  const modeLabel = QUALITY_LABELS[qualityMode];
  const levelLabel = QUALITY_LABELS[qualityLevel];
  const summary = qualityMode === "auto" ? `${modeLabel} (${levelLabel})` : modeLabel;
  for (const el of document.querySelectorAll("[data-quality-summary]")) {
    if (el.textContent !== summary) el.textContent = summary;
  }
  for (const btn of document.querySelectorAll(".quality-opt")) {
    const on = btn.dataset.quality === qualityMode;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-checked", String(on));
    btn.tabIndex = on ? 0 : -1;
  }
  const status = document.getElementById("qualityStatus");
  if (status) {
    const lastFps = qualityHooks.lastFps();
    const fps = lastFps > 0 && qualityMode === "auto" ? ` · last run ${Math.round(lastFps)} fps` : "";
    const text = qualityLocked
      ? `Fixed at ${levelLabel} for testing.`
      : qualityMode === "auto"
        ? `Drawing at ${levelLabel}${fps}. Auto keeps High on phones that handle it and steps down only when a run gets slow.`
        : `Always ${levelLabel}.`;
    if (status.textContent !== text) status.textContent = text;
  }
}

function openSettingsModal() {
  updateQualityUI();
  document.getElementById("settingsModal").classList.remove("hidden");
}
function closeSettingsModal() {
  document.getElementById("settingsModal").classList.add("hidden");
}

function initQuality() {
  const forced = window.__SPACS_TEST__?.forceQuality;
  const fromUrl = new URLSearchParams(location.search).get("quality");
  if (forced && hasKey(QUALITY_SETTINGS, forced)) {
    qualityLocked = true;
    qualityMode = forced;
    applyQualityLevel(forced);
  } else {
    const chosen = hasKey(QUALITY_LABELS, fromUrl) ? fromUrl : storageGet(QUALITY_STORAGE_MODE);
    qualityMode = hasKey(QUALITY_LABELS, chosen) ? chosen : "auto";
    const start = qualityMode === "auto" ? storageGet(QUALITY_STORAGE_AUTO_LEVEL) : qualityMode;
    applyQualityLevel(hasKey(QUALITY_SETTINGS, start) ? start : "high");
  }

  document.querySelectorAll("[data-open-settings]").forEach(btn => btn.addEventListener("click", () => {
    haptic("selection");
    openSettingsModal();
  }));
  document.getElementById("btnCloseSettings").addEventListener("click", closeSettingsModal);
  document.getElementById("settingsModal").addEventListener("click", e => {
    if (e.target.id === "settingsModal") closeSettingsModal();
  });
  document.querySelectorAll(".quality-opt").forEach(btn => btn.addEventListener("click", () => {
    haptic("selection");
    setQualityMode(btn.dataset.quality);
  }));
  document.querySelectorAll(".quality-opt").forEach(btn => { btn.disabled = qualityLocked; });
  // Keyboard: Tab goes to the chosen one of each group (sound, graphics), the arrow keys choose its neighbours
  document.querySelectorAll("#settingsModal [role='radiogroup']").forEach(group => group.addEventListener("keydown", e => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault(); // the popup would scroll
    const options = Array.from(group.children);
    const next = options[(options.indexOf(e.target) + step + options.length) % options.length];
    next.focus();
    next.click();
  }));
  updateQualityUI();
}
