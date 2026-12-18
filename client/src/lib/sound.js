// Small synthesized sound effects (no audio files needed).
let ctx = null;
let muted = localStorage.getItem('snl_muted') === '1';
const subs = new Set();

export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  localStorage.setItem('snl_muted', v ? '1' : '0');
  subs.forEach((f) => f(v));
}
export function onMuteChange(f) {
  subs.add(f);
  return () => subs.delete(f);
}

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, { type = 'sine', gain = 0.12, to = null } = {}) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(start, dur, gain = 0.08) {
  const c = ac();
  if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 1800;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination);
  src.start(c.currentTime + start);
}

export const sfx = {
  dice() {
    if (muted) return;
    for (let i = 0; i < 7; i++) noise(i * 0.11 + Math.random() * 0.03, 0.05, 0.12);
  },
  step() {
    if (muted) return;
    tone(660, 0, 0.06, { type: 'triangle', gain: 0.05 });
  },
  ladder() {
    if (muted) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.16, { type: 'triangle', gain: 0.09 }));
  },
  snake() {
    if (muted) return;
    tone(520, 0, 0.7, { type: 'sawtooth', gain: 0.05, to: 110 });
  },
  bump() {
    if (muted) return;
    tone(220, 0, 0.15, { type: 'square', gain: 0.04 });
  },
  win() {
    if (muted) return;
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.22, { type: 'triangle', gain: 0.1 }));
  },
  open() {
    if (muted) return;
    tone(880, 0, 0.12, { type: 'sine', gain: 0.08 });
    tone(1320, 0.12, 0.18, { type: 'sine', gain: 0.08 });
  },
};
