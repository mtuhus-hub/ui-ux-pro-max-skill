import { addDays } from './dates.js';
import { plannedFor } from './schedule.js';
import { HOLES } from './state.js';

// Handicap is kept in whole tenths, 540 is 54,0, so it never drifts.
export const TOP = 540;
export const FLOOR = -80;
// Blank days in a row before the course closes itself.
export const REST_AFTER = 3;

const isClosed = (state, key) => state.closed.some((c) => c.from <= key && (!c.to || key < c.to));

export const waterDone = (state, key) => Object.values(state.waters).some((w) => w.done === key);

export function dayResult(state, key) {
  const planned = plannedFor(state, key);
  const day = state.days[key] || {};
  const hit = planned.filter((id) => day.done?.[id]);
  const lay = hit.filter((id) => day.done[id].v === 'l').length;
  const water = waterDone(state, key);
  const misses = planned.length - hit.length;
  const eagle = water && planned.length >= 5 && !misses && !lay;
  const r = { key, planned: planned.length, done: hit.length, lay, misses, water, score: misses - (water ? 1 : 0) - (eagle ? 1 : 0) };
  // Closing the course in the evening does not take away a hole that is already played out.
  if (isClosed(state, key) && !(planned.length && !misses)) r.status = 'closed';
  else if (day.mull) r.status = 'mulligan';
  else if (!planned.length && !water) r.status = 'free';
  else if (!hit.length && !water) r.status = 'blank';
  else r.status = 'played';
  return r;
}

// Par is what was planned, but never under three, as on any course.
export const parFor = (planned) => Math.max(3, planned);

const WORDS = ['null', 'én', 'to', 'tre', 'fire', 'fem', 'seks', 'sju', 'åtte', 'ni', 'ti', 'elleve', 'tolv'];
export const word = (n) => WORDS[n] ?? String(n);
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const NAMES = { '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Dobbeltbogey', 3: 'Trippelbogey' };
export const scoreName = (s) => NAMES[s] ?? `${cap(word(s))} over`;

// What one stroke at or under par is worth, by class. The better you are, the smaller the step.
export const rate = (h) => (h > 360 ? 10 : h >= 265 ? 5 : h >= 185 ? 4 : h >= 115 ? 3 : h >= 45 ? 2 : 1);
// How many misses the class forgives.
export const buffer = (h) => (h >= 185 ? 2 : h >= 45 ? 1 : 0);

export function step(h, score) {
  if (score > 0) return score <= buffer(h) ? h : Math.min(TOP, h + 1);
  for (let i = 0; i <= -score; i++) h -= rate(h);
  return Math.max(FLOOR, h);
}

// Every settled day from the start up to, but not including, the given one. The state never
// changes in place, so each state is only worked out once.
const known = new WeakMap();
export function history(state, until) {
  if (!known.has(state)) known.set(state, {});
  return (known.get(state)[until] ??= settle(state, until));
}

function settle(state, until) {
  const out = [];
  let h = TOP, away = 0;
  for (let key = state.start; key < until; key = addDays(key, 1)) {
    const r = dayResult(state, key);
    r.before = h;
    if (r.status === 'played') { h = step(h, r.score); away = 0; }
    else if (r.status === 'blank') { if (++away <= REST_AFTER) h = Math.min(TOP, h + 1); else r.resting = true; }
    r.after = h;
    out.push(r);
  }
  return out;
}

export function handicap(state, until) {
  const all = history(state, until);
  return all.length ? all[all.length - 1].after : TOP;
}

// What today does to the handicap: as it stands, with par, and with a birdie.
export function outlook(state, today) {
  const now = handicap(state, today);
  const r = dayResult(state, today);
  return { now, par: step(now, 0), birdie: step(now, -1), asIs: r.status === 'played' ? step(now, r.score) : now };
}

const playedKeys = (state, until) => history(state, until).filter((r) => r.status === 'played');

// Which hole a day is played on. A day without strokes does not use up its hole.
export function position(state, key) {
  const index = playedKeys(state, key).length;
  const round = Math.floor(index / HOLES);
  return { index, round, hole: (index % HOLES) + 1, course: state.courses[round] ?? null };
}

export function courseCard(state, round, today) {
  const played = playedKeys(state, today);
  const live = dayResult(state, today);
  if (live.status === 'played') played.push({ ...live, live: true });
  return Array.from({ length: HOLES }, (_, i) => ({ hole: i + 1, ...(played[round * HOLES + i] || {}) }));
}

export const fmtHcp = (h) => {
  const s = (Math.abs(h) / 10).toFixed(1).replace('.', ',');
  return h < 0 ? '+' + s : s;
};
