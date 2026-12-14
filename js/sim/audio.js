// =============================================================================
// 6B. WEB AUDIO API REVOLUTION CLICK SYNTHESIZER (-20 dB) & AUTO-SILENCE
// =============================================================================
const isMobileAudio = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768;
let audioCtx = null;
let masterGain = null;
let masterCompressor = null;
let humOsc = null;
let humGain = null;
let isMuted = false;
let lastClickTime = 0.0;
let lastGeigerTime = 0.0;

function ensureAudioContext() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      const now = audioCtx.currentTime;

      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(isMobileAudio ? 2.8 : 1.0, now);

      masterCompressor = audioCtx.createDynamicsCompressor();
      masterCompressor.threshold.setValueAtTime(-14.0, now);
      masterCompressor.knee.setValueAtTime(12.0, now);
      masterCompressor.ratio.setValueAtTime(6.0, now);
      masterCompressor.attack.setValueAtTime(0.003, now);
      masterCompressor.release.setValueAtTime(0.15, now);

      masterGain.connect(masterCompressor);
      masterCompressor.connect(audioCtx.destination);

      humOsc = audioCtx.createOscillator();
      humGain = audioCtx.createGain();
      humOsc.type = "sine";
      humOsc.frequency.setValueAtTime(isMobileAudio ? 130.0 : 120.0, now);
      humGain.gain.setValueAtTime(0.0, now);
      humOsc.connect(humGain);
      humGain.connect(masterGain);
      humOsc.start();
    }
  }
  if (audioCtx && audioCtx.state === "suspended" && !isMuted && !document.hidden) {
    audioCtx.resume().catch(() => {});
  }
}

function silenceBeamHum() {
  if (audioCtx && humGain) {
    try {
      humGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.025);
    } catch (_) {}
  }
}

function updateBeamHum(visualRPS, gamma, active) {
  if (!audioCtx || !humOsc || !humGain) return;
  if (!active || isMuted || document.hidden || !state.running || visualRPS < 18.0) {
    humGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.03);
    return;
  }
  const now = audioCtx.currentTime;
  const crossfade = Math.max(0.0, Math.min(1.0, (visualRPS - 18.0) / 18.0));
  const targetGain = 0.042 * crossfade;
  const rpsNorm = Math.max(0.0, Math.min(1.0, (visualRPS - 18.0) / 42.0));
  const logGammaNorm = Math.max(0.0, Math.min(1.0, Math.log10(Math.max(1.0, gamma)) / 7.0));
  const pitchMix = Math.min(1.0, 0.45 * rpsNorm + 0.55 * logGammaNorm);
  const baseFloorHz = isMobileAudio ? 115.0 : 110.0;
  const targetFreq = Math.max(baseFloorHz, 130.0 + 330.0 * pitchMix); // Clamped >= 115 Hz on mobile
  humOsc.frequency.setTargetAtTime(targetFreq, now, 0.04);
  humGain.gain.setTargetAtTime(targetGain, now, 0.04);
}

function playSpinClick(visualRPS = 1.0) {
  if (isMuted || document.hidden || !state.running) return;
  if (visualRPS >= 36.0) return; // Continuous beam hum takes over above 36 RPS
  const nowMs = performance.now();
  if (nowMs - lastClickTime < 28.0) return;
  ensureAudioContext();
  if (!audioCtx || audioCtx.state !== "running") return;
  lastClickTime = nowMs;

  const fadeOut = visualRPS <= 18.0 ? 1.0 : Math.max(0.0, 1.0 - (visualRPS - 18.0) / 18.0);
  const peakGain = 0.045 * fadeOut;
  if (peakGain < 0.0004) return;

  const rpsFrac = Math.max(0.0, Math.min(1.0, visualRPS / 36.0));
  const startFreq = 320.0 + 300.0 * rpsFrac; // 320 Hz to 620 Hz
  const endFreq = Math.max(180.0, startFreq * 0.62);

  const t0 = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(startFreq, t0);
  osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + 0.015);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.00008, t0 + 0.015);

  osc.connect(gain);
  gain.connect(masterGain || audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.0155);
}

function playCollisionPuff() {
  if (isMuted || document.hidden) return;
  ensureAudioContext();
  if (!audioCtx || audioCtx.state !== "running") return;

  const t0 = audioCtx.currentTime;
  const dur = 0.22;
  const sr = audioCtx.sampleRate;
  const frameCount = Math.max(1, Math.floor(sr * dur));
  const buffer = audioCtx.createBuffer(1, frameCount, sr);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    data[i] = Math.random() * 2.0 - 1.0;
  }

  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;

  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(850.0, t0);
  filter.frequency.exponentialRampToValueAtTime(120.0, t0 + dur);
  filter.Q.setValueAtTime(0.7, t0);

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.001, t0);
  gain.gain.linearRampToValueAtTime(0.13, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain || audioCtx.destination);
  noise.start(t0);
  noise.stop(t0 + dur + 0.005);
}

function playBreakdownSound() {
  if (isMuted || document.hidden) return;
  ensureAudioContext();
  if (!audioCtx || audioCtx.state !== "running") return;

  const t0 = audioCtx.currentTime;

  // Downward sine chirp (760 Hz -> 210 Hz over 75 ms, peak 0.085 over 0.09 s)
  const osc = audioCtx.createOscillator();
  const chirpGain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(760.0, t0);
  osc.frequency.exponentialRampToValueAtTime(210.0, t0 + 0.075);

  chirpGain.gain.setValueAtTime(0.001, t0);
  chirpGain.gain.linearRampToValueAtTime(0.085, t0 + 0.006);
  chirpGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);

  osc.connect(chirpGain);
  chirpGain.connect(masterGain || audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.092);

  // Tiny 35 ms bandpass-filtered (1,800 Hz) crackle burst
  const crackleDur = 0.035;
  const sr = audioCtx.sampleRate;
  const frames = Math.max(1, Math.floor(sr * crackleDur));
  const buf = audioCtx.createBuffer(1, frames, sr);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < frames; i++) {
    ch[i] = Math.random() * 2.0 - 1.0;
  }
  const noise = audioCtx.createBufferSource();
  noise.buffer = buf;

  const bp = audioCtx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(1800.0, t0);
  bp.Q.setValueAtTime(2.2, t0);

  const nGain = audioCtx.createGain();
  nGain.gain.setValueAtTime(0.018, t0);
  nGain.gain.exponentialRampToValueAtTime(0.0001, t0 + crackleDur);

  noise.connect(bp);
  bp.connect(nGain);
  nGain.connect(masterGain || audioCtx.destination);
  noise.start(t0);
  noise.stop(t0 + crackleDur + 0.004);
}

function playGeigerTick() {
  if (isMuted || document.hidden || !state.running) return;
  const nowMs = performance.now();
  if (nowMs - lastGeigerTime < 55.0) return; // Cap at ~18 clicks/sec max
  ensureAudioContext();
  if (!audioCtx || audioCtx.state !== "running") return;
  lastGeigerTime = nowMs;

  const t0 = audioCtx.currentTime;
  const dur = 0.003; // Ultra-brief 3 ms impulse
  const sr = audioCtx.sampleRate;
  const frames = Math.max(1, Math.floor(sr * dur));
  const buf = audioCtx.createBuffer(1, frames, sr);
  const data = buf.getChannelData(0);
  for (let i = 0; i < frames; i++) {
    data[i] = (Math.random() * 2.0 - 1.0) * (1.0 - i / frames);
  }

  const src = audioCtx.createBufferSource();
  src.buffer = buf;

  const bp = audioCtx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(2400.0, t0);
  bp.Q.setValueAtTime(3.2, t0);

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.022, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  src.connect(bp);
  bp.connect(gain);
  gain.connect(masterGain || audioCtx.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.001);
}
