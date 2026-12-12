// Tiny synthesized sound effects — no audio files, no network.
// Every cue is a short oscillator blip shaped by an envelope, created lazily
// on the first user gesture so browsers never block it.

let audioCtx = null;
let muted = false;

function ensureContext() {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function tone(freq, seconds, type, gain, slideTo) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const t = ctx.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

export const sfx = {
  step() { tone(220, 0.05, "triangle", 0.03); },
  wall() { tone(90, 0.09, "square", 0.05, 60); },
  key() { tone(880, 0.12, "sine", 0.09); setTimeout(() => tone(1318, 0.18, "sine", 0.09), 90); },
  torch() { tone(392, 0.2, "sawtooth", 0.04, 587); },
  star() { tone(1568, 0.14, "sine", 0.07, 2093); },
  portal() { tone(330, 0.35, "sine", 0.09, 990); },
  locked() { tone(160, 0.16, "square", 0.06, 120); },
  hint() { tone(659, 0.15, "sine", 0.06); },
  win() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => tone(f, 0.28, "triangle", 0.1), i * 130));
  },
};
