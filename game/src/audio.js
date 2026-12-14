// Ember Banner Tactics — procedural WebAudio sound effects. Every sound is
// synthesized from oscillators and filtered noise; there are no audio files.
// The context is created lazily on the first user gesture.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, freq = 900, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { noise(0.12, 0.04, 500); tone(220, 0.1, 'sine', 0.03, 180); },
  sword() { noise(0.14, 0.12, 2400); tone(1200, 0.12, 'sawtooth', 0.04, 300); },
  bow() { tone(900, 0.16, 'sine', 0.07, 240); noise(0.08, 0.05, 3000); },
  magic() { tone(520, 0.28, 'sine', 0.09, 1180); tone(780, 0.24, 'triangle', 0.05, 1560, 0.05); },
  fireball() { noise(0.5, 0.18, 320); tone(140, 0.45, 'sawtooth', 0.1, 45); },
  heal() { tone(523, 0.18, 'sine', 0.08); tone(659, 0.18, 'sine', 0.08, null, 0.1); tone(784, 0.26, 'sine', 0.08, null, 0.2); },
  hit() { noise(0.1, 0.12, 700); tone(160, 0.12, 'square', 0.06, 90); },
  crit() { noise(0.2, 0.16, 1600); tone(180, 0.22, 'square', 0.09, 60); tone(1320, 0.16, 'triangle', 0.07, 880, 0.03); },
  miss() { noise(0.16, 0.05, 1800); tone(500, 0.14, 'sine', 0.04, 260); },
  death() { tone(320, 0.4, 'triangle', 0.09, 70); noise(0.3, 0.06, 400); },
  rally() { tone(392, 0.16, 'square', 0.05); tone(523, 0.22, 'square', 0.05, null, 0.13); },
  levelup() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, null, i * 0.11)); },
  victory() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, null, i * 0.16)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.09, null, i * 0.18)); },
  turn() { tone(440, 0.09, 'triangle', 0.05); tone(587, 0.12, 'triangle', 0.05, null, 0.07); },
  error() { tone(180, 0.14, 'square', 0.05, 140); },
};
