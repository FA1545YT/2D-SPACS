// =============================================================================
// 2D SPACS — SOUND: THE AUDIO ENGINE, TAP SOUNDS AND THE SOUND SETTING (all three pages)
// =============================================================================
// Every sound is made on the spot with the Web Audio API: there are no sound files to download.
//
// - The audio engine: one AudioContext per page with a master volume and a limiter. The simulation's own
//   sounds (beam hum, revolution clicks, Geiger counter, collisions: js/sim/audio.js) play through it too.
// - The sound setting, chosen in Settings and remembered across visits: "on" (all sounds), "sim" (the
//   simulation's sounds without tap sounds) or "off". The 🔊 button of the mode pages switches between
//   Off and the last other choice.
// - Tap sounds: buttons, tabs, switches, sliders and lists, popups opening and closing, page changes,
//   Start / Pause / Reset and the experiment presets each have a short sound. A control's own code can
//   answer a tap with a sound of its own (uiSound("start")); otherwise the tap gets the sound of its kind of
//   control (defaultTapSound). A new discovery plays a chime (eventSound), heard unless sound is Off.
//
// Browsers let a page start audio only from a tap, so the engine starts on the first one. Nothing plays
// while the app is in the background, and on iPhone the silent switch silences the app as well.
const SOUND_STORAGE_KEY = "spacs.sound"; // localStorage
const SOUND_LABELS = Object.freeze({ on: "On", sim: "No taps", off: "Off" });
const isMobileAudio = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768;
const UI_VOLUME = 0.8; // the tap sounds' share of the master volume (each sound sets its own peak below)

let soundMode = "on";           // "on" | "sim" | "off"
let soundModeBeforeMute = "on"; // what the 🔊 button turns sound back on to
let isMuted = false;            // no sound at all (soundMode "off"); js/sim/audio.js reads it too
let audioCtx = null;
let masterGain = null;
let masterCompressor = null;
let uiBus = null;               // the tap sounds' volume, before the master volume
let tapAnsweredAt = -1;         // when a control last answered a tap itself (uiSound, tapAnswered)
const lastSoundAt = new Map();  // when each sound last played

// ---- The audio engine ------------------------------------------------------------------------------
function ensureAudioContext() {
  if (!audioCtx && !isMuted) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      audioCtx = new AudioCtx();
    } catch (err) {
      return; // no audio on this device: the app stays silent
    }
    const now = audioCtx.currentTime;
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(isMobileAudio ? 2.8 : 1.0, now); // small phone speakers need more

    masterCompressor = audioCtx.createDynamicsCompressor(); // keeps loud moments from clipping
    masterCompressor.threshold.setValueAtTime(-14.0, now);
    masterCompressor.knee.setValueAtTime(12.0, now);
    masterCompressor.ratio.setValueAtTime(6.0, now);
    masterCompressor.attack.setValueAtTime(0.003, now);
    masterCompressor.release.setValueAtTime(0.15, now);

    masterGain.connect(masterCompressor);
    masterCompressor.connect(audioCtx.destination);

    uiBus = audioCtx.createGain();
    uiBus.gain.setValueAtTime(UI_VOLUME, now);
    uiBus.connect(masterGain);
  }
  if (audioCtx && (audioCtx.state === "suspended" || audioCtx.state === "interrupted") && !isMuted && !document.hidden) {
    audioCtx.resume().catch(() => {});
  }
}

// ---- Synthesis: a few short tones and noise bursts per sound --------------------------------------------
// Written for any audio context (the live one, or an OfflineAudioContext in the tests) and sent to `out`.
const noiseBuffers = new WeakMap(); // per audio context: half a second of white noise

function noiseBufferFor(ctx) {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2.0 - 1.0;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

// One tone: its pitch glides from f0 to f1 Hz; it rises to `peak` in `attack` seconds and dies away by `dur`
function synthTone(ctx, out, t0, { wave = "sine", f0, f1 = f0, dur, peak, attack = 0.004 }) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(peak, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env);
  env.connect(out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

// A breath of filtered noise (a "whoosh"): the filter's centre glides from f0 to f1 Hz
function synthNoise(ctx, out, t0, { filter = "bandpass", f0, f1 = f0, q = 1.0, dur, peak, attack = 0.01 }) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBufferFor(ctx);
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter;
  biquad.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) biquad.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  biquad.Q.setValueAtTime(q, t0);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(peak, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(biquad);
  biquad.connect(env);
  env.connect(out);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

// Notes (Hz) of a C major pentatonic scale, which small phone speakers play well
const NOTE = Object.freeze({
  C4: 261.63, C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, C7: 2093.0
});

const UI_SOUNDS = Object.freeze({
  // An ordinary button: a soft, short "tock"
  tap: (ctx, out, t) => synthTone(ctx, out, t, { wave: "triangle", f0: NOTE.E6, f1: NOTE.C6, dur: 0.05, peak: 0.06, attack: 0.003 }),
  // One choice among several (speed buttons, segments, chart tabs, settings, lists): a short rising blip
  select: (ctx, out, t) => synthTone(ctx, out, t, { f0: NOTE.C6, f1: NOTE.E6, dur: 0.065, peak: 0.065 }),
  // A switch turned on (two notes up) or off (two notes down)
  toggleOn: (ctx, out, t) => {
    synthTone(ctx, out, t, { f0: NOTE.G5, dur: 0.055, peak: 0.055 });
    synthTone(ctx, out, t + 0.05, { f0: NOTE.D6, dur: 0.08, peak: 0.055 });
  },
  toggleOff: (ctx, out, t) => {
    synthTone(ctx, out, t, { f0: NOTE.D6, dur: 0.055, peak: 0.055 });
    synthTone(ctx, out, t + 0.05, { f0: NOTE.G5, dur: 0.08, peak: 0.05 });
  },
  // A slider let go: a tiny tick
  tick: (ctx, out, t) => synthTone(ctx, out, t, { f0: NOTE.C7, f1: 1760.0, dur: 0.022, peak: 0.04, attack: 0.002 }),
  // A popup opens (a rising sweep with a breath of air) or closes (falling)
  open: (ctx, out, t) => {
    synthTone(ctx, out, t, { f0: NOTE.E5, f1: NOTE.E6, dur: 0.12, peak: 0.05, attack: 0.015 });
    synthNoise(ctx, out, t, { f0: 1500.0, f1: 3500.0, q: 1.2, dur: 0.12, peak: 0.025, attack: 0.03 });
  },
  close: (ctx, out, t) => {
    synthTone(ctx, out, t, { f0: NOTE.E6, f1: NOTE.E5, dur: 0.1, peak: 0.045, attack: 0.006 });
    synthNoise(ctx, out, t, { f0: 3500.0, f1: 1500.0, q: 1.2, dur: 0.1, peak: 0.02, attack: 0.01 });
  },
  // Into a mode, or to the other mode: a whoosh upwards. Short enough to end before the page changes
  // (js/shared/navigation.js, LEAVE_MS).
  navigate: (ctx, out, t) => {
    synthNoise(ctx, out, t, { f0: 600.0, f1: 3200.0, q: 0.9, dur: 0.2, peak: 0.06, attack: 0.05 });
    synthTone(ctx, out, t, { f0: NOTE.C5, f1: NOTE.C6, dur: 0.18, peak: 0.04, attack: 0.03 });
  },
  // Home: the same whoosh downwards
  back: (ctx, out, t) => {
    synthNoise(ctx, out, t, { f0: 3200.0, f1: 600.0, q: 0.9, dur: 0.18, peak: 0.055, attack: 0.03 });
    synthTone(ctx, out, t, { f0: NOTE.C6, f1: NOTE.C5, dur: 0.16, peak: 0.04, attack: 0.02 });
  },
  // ▶ Start: a rising arpeggio; ⏸ Pause: two notes down; ↺ Reset: a quick fall
  start: (ctx, out, t) => {
    [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f, i) =>
      synthTone(ctx, out, t + 0.055 * i, { wave: "triangle", f0: f, dur: i === 3 ? 0.18 : 0.1, peak: 0.05 }));
  },
  pause: (ctx, out, t) => {
    synthTone(ctx, out, t, { wave: "triangle", f0: NOTE.G5, dur: 0.1, peak: 0.05 });
    synthTone(ctx, out, t + 0.075, { wave: "triangle", f0: NOTE.C5, dur: 0.14, peak: 0.05 });
  },
  reset: (ctx, out, t) => {
    synthTone(ctx, out, t, { f0: NOTE.C6, f1: NOTE.C4, dur: 0.18, peak: 0.05, attack: 0.005 });
    synthNoise(ctx, out, t, { filter: "lowpass", f0: 3000.0, f1: 400.0, q: 0.7, dur: 0.16, peak: 0.025 });
  },
  // An experiment preset chosen: two bright notes
  confirm: (ctx, out, t) => {
    synthTone(ctx, out, t, { f0: NOTE.C6, dur: 0.08, peak: 0.055 });
    synthTone(ctx, out, t + 0.065, { f0: NOTE.G6, dur: 0.16, peak: 0.05 });
  },
  // A new discovery: a sparkling chime
  discovery: (ctx, out, t) => {
    [NOTE.C6, NOTE.E6, NOTE.G6, NOTE.C7].forEach((f, i) => {
      synthTone(ctx, out, t + 0.08 * i, { f0: f, dur: 0.45, peak: 0.05, attack: 0.006 });
      synthTone(ctx, out, t + 0.08 * i, { f0: f * 2.003, dur: 0.22, peak: 0.012, attack: 0.004 });
    });
  }
});

// ---- Playing ----------------------------------------------------------------------------------------
function playSound(name) {
  const synth = UI_SOUNDS[name];
  if (!synth || document.hidden) return;
  const asked = performance.now();
  if (asked - (lastSoundAt.get(name) ?? -Infinity) < 40) return; // the same sound twice at once plays once
  lastSoundAt.set(name, asked);
  ensureAudioContext();
  if (!audioCtx || !uiBus) return;
  const play = () => synth(audioCtx, uiBus, audioCtx.currentTime + 0.004);
  if (audioCtx.state === "running") {
    play();
    return;
  }
  // The first tap is starting the engine: play once it runs, or not at all if that takes too long
  audioCtx.resume().then(() => {
    if (audioCtx.state === "running" && performance.now() - asked < 400) play();
  }).catch(() => {});
}

// A control answers its tap with a sound of its own (heard when sound is "on")
function uiSound(name) {
  tapAnsweredAt = performance.now();
  if (soundMode === "on") playSound(name);
}

// … or with none, because what it does makes its own sound (a collision)
function tapAnswered() {
  tapAnsweredAt = performance.now();
}

// A moment of the simulation (a discovery): heard unless sound is Off
function eventSound(name) {
  if (!isMuted) playSound(name);
}

// ---- Default tap sounds -----------------------------------------------------------------------------
// The controls a tap can sound on; lists and sliders sound when their value changes instead
const TAP_CONTROLS = "button, [role='button'], [role='tab'], [role='radio'], a[href], input[type='checkbox'], input[type='radio']";

function defaultTapSound(el) {
  if (el.matches("input[type='checkbox']")) return el.checked ? "toggleOn" : "toggleOff";
  if (el.matches("[role='radio'], [role='tab'], input[type='radio'], .seg-btn, .pill, .chart-tab-btn")) return "select";
  return "tap";
}

// Before the control's own code runs (capture phase): start the engine within the tap, and once that code
// has run (and any popup it opened or closed has made its sound), give the tap its default sound. When sound
// is Off nothing plays, unless the tap itself turned sound back on.
function onTapForSound(e) {
  ensureAudioContext();
  const el = e.target instanceof Element ? e.target.closest(TAP_CONTROLS) : null;
  if (!el || el.disabled) return;
  const tappedAt = performance.now();
  setTimeout(() => {
    if (tapAnsweredAt >= tappedAt || !el.isConnected) return;
    uiSound(defaultTapSound(el));
  }, 0);
}

// ---- The setting ------------------------------------------------------------------------------------
function setSoundMode(mode) {
  if (!hasKey(SOUND_LABELS, mode)) return;
  soundMode = mode;
  if (mode !== "off") soundModeBeforeMute = mode;
  isMuted = mode === "off";
  storageSet(SOUND_STORAGE_KEY, mode);
  if (isMuted) {
    if (audioCtx && audioCtx.state === "running") audioCtx.suspend().catch(() => {});
  } else {
    ensureAudioContext();
  }
  updateSoundUI();
}

function updateSoundUI() {
  for (const el of document.querySelectorAll("[data-sound-summary]")) {
    if (el.textContent !== SOUND_LABELS[soundMode]) el.textContent = SOUND_LABELS[soundMode];
  }
  for (const btn of document.querySelectorAll(".sound-opt")) {
    const on = btn.dataset.soundMode === soundMode;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-checked", String(on));
    btn.tabIndex = on ? 0 : -1;
  }
  const btnMute = document.getElementById("btnMute");
  if (btnMute) {
    btnMute.textContent = isMuted ? "🔇" : "🔊";
    btnMute.setAttribute("aria-pressed", String(isMuted));
  }
}

function initSound() {
  const stored = storageGet(SOUND_STORAGE_KEY);
  soundMode = hasKey(SOUND_LABELS, stored) ? stored : "on";
  soundModeBeforeMute = soundMode === "off" ? "on" : soundMode;
  isMuted = soundMode === "off";

  // Browsers start audio only from a tap: the first touch starts the engine, so the first sound is not late
  for (const type of ["touchstart", "touchend", "pointerdown"]) {
    document.addEventListener(type, () => { if (!isMuted && !document.hidden) ensureAudioContext(); }, { capture: true, passive: true });
  }
  document.addEventListener("click", onTapForSound, true);
  document.addEventListener("change", e => {
    if (!(e.target instanceof Element)) return;
    if (e.target.matches("input[type='range']")) uiSound("tick");
    else if (e.target.matches("select")) uiSound("select");
  });

  // Popups opening and closing (whatever opened them: a button, a track tapped in the detector, Back)
  const popupWatcher = new MutationObserver(records => {
    for (const rec of records) {
      const wasHidden = /(^|\s)hidden(\s|$)/.test(rec.oldValue || "");
      const isHidden = rec.target.classList.contains("hidden");
      if (wasHidden && !isHidden) uiSound("open");
      else if (!wasHidden && isHidden) uiSound("close");
    }
  });
  for (const el of MODAL_ELEMENTS) {
    popupWatcher.observe(el, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  }

  // Silent in the background (another tab or app, Telegram minimized, phone locked)
  document.addEventListener("visibilitychange", () => {
    if (!audioCtx) return;
    if (document.hidden) {
      if (audioCtx.state === "running") audioCtx.suspend().catch(() => {});
    } else if (!isMuted) {
      audioCtx.resume().catch(() => {});
    }
  });

  document.getElementById("btnMute")?.addEventListener("click", () => {
    setSoundMode(isMuted ? soundModeBeforeMute : "off");
    if (!isMuted) uiSound("toggleOn"); // sound is back on (heard when tap sounds are on)
  });
  document.querySelectorAll(".sound-opt").forEach(btn => btn.addEventListener("click", () => {
    haptic("selection");
    setSoundMode(btn.dataset.soundMode);
  }));
  updateSoundUI();
}
