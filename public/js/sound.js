// Pure Web Audio chimes and offline ambient focus soundscapes (no external files)

let audioCtx = null;
let ambientNode = null;
let ambientGain = null;
let ambientFilter = null;
let currentAmbientMode = "off";

function getCtx() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, { startOffset = 0, duration = 0.25, gain = 0.06, type = "sine", endFreq = null } = {}) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(gain, now + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

export function playStartTick(enabled = true) {
  if (!enabled) return;
  playTone(520, { duration: 0.06, gain: 0.03, type: "sine", endFreq: 420 });
}

export function playLapChime(enabled = true) {
  if (!enabled) return;
  playTone(660, { duration: 0.14, gain: 0.04, type: "sine" });
}

export function playDistractionBlip(enabled = true) {
  if (!enabled) return;
  playTone(290, { duration: 0.11, gain: 0.035, type: "triangle", endFreq: 210 });
}

export function playTargetChime(enabled = true) {
  if (!enabled) return;
  // Warm resonant harmonic bell
  playTone(528, { startOffset: 0, duration: 0.9, gain: 0.055, type: "sine" });
  playTone(792, { startOffset: 0.02, duration: 0.7, gain: 0.028, type: "sine" });
  playTone(1056, { startOffset: 0.16, duration: 1.0, gain: 0.022, type: "sine" });
}

export function playFinishChime(enabled = true) {
  if (!enabled) return;
  playTone(440, { startOffset: 0, duration: 0.45, gain: 0.045, type: "sine" });
  playTone(554.37, { startOffset: 0.11, duration: 0.5, gain: 0.04, type: "sine" });
  playTone(659.25, { startOffset: 0.22, duration: 0.7, gain: 0.042, type: "sine" });
}

function buildNoiseBuffer(ctx, mode) {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (mode === "brown") {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.4;
    }
  } else {
    // Pink-ish soft rain noise
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }
  }
  return buffer;
}

export function stopAmbient() {
  if (ambientGain && audioCtx) {
    try {
      const now = audioCtx.currentTime;
      ambientGain.gain.cancelScheduledValues(now);
      ambientGain.gain.setTargetAtTime(0.0001, now, 0.08);
    } catch { /* ignore */ }
  }
  const nodeToStop = ambientNode;
  ambientNode = null;
  ambientGain = null;
  ambientFilter = null;
  currentAmbientMode = "off";
  if (nodeToStop) {
    setTimeout(() => {
      try { nodeToStop.stop(); nodeToStop.disconnect(); } catch { /* ignore */ }
    }, 350);
  }
}

export function setAmbientSound(mode = "off") {
  const clean = mode === "brown" || mode === "rain" ? mode : "off";
  if (clean === "off") {
    stopAmbient();
    return;
  }
  if (currentAmbientMode === clean && ambientNode) return;
  stopAmbient();

  const ctx = getCtx();
  if (!ctx) return;

  const source = ctx.createBufferSource();
  source.buffer = buildNoiseBuffer(ctx, clean);
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  if (clean === "brown") {
    filter.type = "lowpass";
    filter.frequency.value = 340;
  } else {
    filter.type = "bandpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.45;
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  const targetGain = clean === "brown" ? 0.16 : 0.22;
  gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.18);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();

  ambientNode = source;
  ambientFilter = filter;
  ambientGain = gain;
  currentAmbientMode = clean;
}
