// All sounds are made on the spot: noise, a few sines and short envelopes. No files.

let ctx = null, out = null, hiss = null, on = true;

export const setSound = (value) => { on = value; };

// Safari only lets a page make sound after a touch, so this runs from every tap and swing.
export function wakeSound() {
  if (!on) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // music and podcasts play on, and the mute switch counts
    if (!ctx) use(new (window.AudioContext || window.webkitAudioContext)());
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { on = false; }
}

export function use(context) {
  ctx = context;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -8; limit.ratio.value = 8; limit.attack.value = 0.002; limit.release.value = 0.12;
  out = ctx.createGain();
  out.gain.value = 2.6;
  out.connect(limit).connect(ctx.destination);
  hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

// A gain that rises fast and dies away.
function envelope(at, peak, attack, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(out);
  return g;
}

function noise(at, { type = 'bandpass', from, to = from, q = 0.8, peak, attack = 0.001, decay }) {
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), long = attack + decay;
  n.buffer = hiss; n.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + long);
  n.connect(f).connect(envelope(at, peak, attack, decay));
  n.start(at, Math.random()); n.stop(at + long + 0.02);
}

function tone(at, { type = 'sine', from, to = from, peak, attack = 0.001, decay }) {
  const o = ctx.createOscillator(), long = attack + decay;
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + long);
  o.connect(envelope(at, peak, attack, decay));
  o.start(at); o.stop(at + long + 0.02);
}

// The first sound comes while the audio is still waking up, so it waits for that, but not for long.
const play = (fn) => (...args) => {
  if (!on || !ctx) return;
  const now = () => fn(ctx.currentTime + 0.005, ...args);
  if (ctx.state === 'running' || ctx.length) return now();
  const asked = performance.now();
  ctx.resume().then(() => { if (performance.now() - asked < 300) now(); }).catch(() => {});
};

// The top of the swing.
export const tick = play((t) => noise(t, { from: 2600, q: 1.5, peak: 0.3, decay: 0.016 }));

// Club meets ball. A clean one is short and crisp with a little ring, a poor one is dull.
export const strike = play((t, kind = 'full', q = 0.6) => {
  const clean = q == null ? 0.6 : q;
  if (kind === 'putt') {
    noise(t, { from: 1500, q: 1.2, peak: 0.5, decay: 0.022 });
    tone(t, { from: 620, to: 480, peak: 0.42, decay: 0.05 });
    return;
  }
  const hard = kind === 'chip' ? 0.6 : 1;
  noise(t, { from: 1700 + 2300 * clean, q: 0.7, peak: 0.85 * hard, decay: 0.022 });
  tone(t, { from: 380 + 120 * clean, to: 150, peak: 0.55 * hard, decay: 0.07 });
  if (clean > 0.7) { tone(t, { from: 1510, peak: 0.09 * hard, decay: 0.12 }); tone(t, { from: 3240, peak: 0.05 * hard, decay: 0.08 }); }
  if (clean < 0.4) noise(t + 0.012, { type: 'lowpass', from: 420, q: 0.5, peak: 0.4 * hard, decay: 0.09 });
});

// Air, as the ball leaves.
export const flight = play((t, seconds) => noise(t, { from: 1100, to: 380, q: 0.6, peak: 0.07, attack: 0.09, decay: Math.max(0.3, seconds * 0.7) }));

export const land = play((t, hard = 1) => {
  for (const [after, k] of [[0, 1], [0.3, 0.4], [0.47, 0.18]]) {
    noise(t + after, { type: 'lowpass', from: 420, to: 180, q: 0.5, peak: 0.42 * k * hard, decay: 0.06 });
    tone(t + after, { from: 118, to: 58, peak: 0.4 * k * hard, decay: 0.09 });
  }
});

// The ball drops, and rattles.
export const cup = play((t) => {
  for (const [after, k, f] of [[0, 1, 640], [0.085, 0.62, 590], [0.15, 0.42, 610], [0.2, 0.28, 570], [0.235, 0.16, 585]]) {
    noise(t + after, { from: 1350, q: 4, peak: 0.5 * k, decay: 0.03 });
    tone(t + after, { type: 'triangle', from: f, to: f * 0.82, peak: 0.34 * k, decay: 0.05 });
  }
});

// Water runs into the hollow.
export const fill = play((t) => {
  noise(t, { from: 420, to: 1250, q: 0.9, peak: 0.1, attack: 0.5, decay: 1.5 });
  for (let i = 0; i < 14; i++) { const f = 380 + Math.random() * 480; tone(t + 0.25 + Math.random() * 1.4, { from: f, to: f * 1.5, peak: 0.05 + Math.random() * 0.04, attack: 0.008, decay: 0.05 }); }
});

// A few people behind the green, clapping politely. More of them the better it went.
export const clap = play((t, people = 4) => {
  for (let p = 0; p < people; p++) {
    const pace = 0.17 + Math.random() * 0.05, pitch = 900 + Math.random() * 900, start = Math.random() * 0.25, claps = 5 + Math.round(Math.random() * 3);
    for (let i = 0; i < claps; i++) noise(t + start + i * pace + Math.random() * 0.02, { from: pitch, q: 1.4, peak: 0.24 * Math.sin((Math.PI * (i + 1)) / (claps + 1)) + 0.02, decay: 0.03 });
  }
});
