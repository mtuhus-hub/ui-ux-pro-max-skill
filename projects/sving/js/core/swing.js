// The swing: hold, and let go when the ring closes. Three parts up, one part down, the same
// tempo as a good golf swing.

export const TOP = 900;
export const CLOSE = 1200;
export const LATEST = 1460; // the swing lets go by itself
const SHORT = 600; // anything quicker is just a press

export const ring = (ms) => Math.min(1, ms / CLOSE);

// q is how clean the strike was, from 0 to 1, or null when nobody tried to time it.
export function grade(held) {
  if (held < SHORT) return { q: null, word: null };
  const off = held - CLOSE, far = Math.abs(off);
  const q = Math.round(Math.max(0, 1 - far / 240) * 100) / 100;
  if (far <= 60) return { q, word: 'rent treff' };
  return { q: Math.min(q, 0.74), word: `${far < 200 ? 'litt ' : ''}${off < 0 ? 'tynt' : 'tungt'}` };
}

// A clean strike goes the whole way, a poor one stops a little short.
export function strokeMeters(hole, k, total, q) {
  const share = hole.spot(k + 1, total).t - hole.spot(k, total).t;
  return Math.max(1, Math.round(hole.meters * share * (1 - 0.07 * (1 - (q ?? 0.6)))));
}

export function strokeCall(hole, k, total, { q, word }, water = false) {
  if (water) return 'Over vannet';
  if (k + 1 >= total) return 'I hullet';
  return `${strokeMeters(hole, k, total, q)} m${word ? `, ${word}` : ''}`;
}
