// Synthesised WebAudio: no audio files. A soft stone-hall drone under
// footsteps, chimes for gems, a heavy clunk for the gate, and a small
// arpeggio when a depth is cleared. Everything is created on first input,
// as browsers require.
let ctx = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    startDrone();
  } catch { ctx = null; }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, { type = 'sine', gain = 0.2, slide = 0, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.15, freq = 800, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

function startDrone() {
  // Two detuned low sines and a slow-breathing gain: the hall itself.
  const g = ctx.createGain(); g.gain.value = 0.035; g.connect(master);
  for (const f of [55, 55.7, 110.4]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.value = f;
    osc.connect(g); osc.start();
  }
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.014;
  lfo.connect(lfoGain).connect(g.gain); lfo.start();
}

let stepFlip = false;
export function playEvent(name) {
  if (!ctx || muted) return;
  switch (name) {
    case 'step':
      stepFlip = !stepFlip;
      noise(0.07, { gain: 0.05, freq: stepFlip ? 420 : 360 });
      break;
    case 'gem':
      tone(1318, 0.35, { gain: 0.14 });
      tone(1975, 0.4, { gain: 0.08, delay: 0.05 });
      break;
    case 'oil':
      tone(392, 0.2, { type: 'triangle', gain: 0.16, slide: 160 });
      break;
    case 'key':
      tone(880, 0.3, { type: 'triangle', gain: 0.2 });
      tone(1174, 0.45, { type: 'triangle', gain: 0.2, delay: 0.1 });
      noise(0.12, { gain: 0.06, freq: 3200, delay: 0.02 });
      break;
    case 'gate':
      noise(0.7, { gain: 0.22, freq: 220 });
      tone(73, 0.9, { gain: 0.3, slide: -18 });
      tone(146, 0.7, { type: 'triangle', gain: 0.12, delay: 0.08 });
      break;
    case 'catch':
      tone(660, 0.5, { type: 'sawtooth', gain: 0.1, slide: -420 });
      noise(0.3, { gain: 0.12, freq: 900 });
      break;
    case 'clear':
      [523, 659, 784, 1046].forEach((f, i) =>
        tone(f, 0.55, { type: 'triangle', gain: 0.18, delay: i * 0.11 }));
      break;
    case 'victory':
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) =>
        tone(f, 0.9, { type: 'triangle', gain: 0.2, delay: i * 0.14 }));
      tone(261, 1.6, { gain: 0.14, delay: 0.1 });
      break;
    case 'click':
      tone(740, 0.08, { type: 'triangle', gain: 0.1 });
      break;
    case 'bump':
      noise(0.06, { gain: 0.05, freq: 300 });
      break;
  }
}
