import { clock, dayKey, diffDays, parse } from './dates.js';
import { plannedFor } from './schedule.js';
import { history } from './score.js';

// How close to the top of the swing a release must be to count as pure. See js/ui/swing.js.
export const PURE = 0.75;

// The handicap forgives a long absence, and a mulligan strikes out a hole. These numbers do neither: every day the habit
// was planned counts, unless the course was closed.
const counted = (state, until) => history(state, until).filter((r) => r.status !== 'closed');

const strokeOn = (state, key, id) => state.days[key]?.done?.[id];

// The habit's own results, oldest first: f, l or - for a miss.
export function results(state, id, until) {
  return counted(state, until)
    .filter((r) => plannedFor(state, r.key).includes(id))
    .map((r) => ({ key: r.key, v: strokeOn(state, r.key, id)?.v ?? '-' }));
}

export const lately = (state, id, until, n = 14) => results(state, id, until).slice(-n);

export function habitStats(state, id, today, days = Infinity) {
  const all = results(state, id, today).filter((r) => diffDays(r.key, today) <= days);
  const now = strokeOn(state, today, id);
  if (now) all.push({ key: today, v: now.v });
  const done = all.filter((r) => r.v !== '-').length;
  return { planned: all.length, done, lay: all.filter((r) => r.v === 'l').length, rate: all.length ? done / all.length : null };
}

// Minutes into the day a habit usually happens, from strokes logged on the day itself.
export function typicalTime(state, id) {
  const { dayStart } = state.settings;
  const times = Object.entries(state.days)
    .filter(([key, d]) => d.done?.[id] && dayKey(d.done[id].at, dayStart) === key)
    .map(([key, d]) => (d.done[id].at - parse(key).setHours(0, 0, 0, 0)) / 6e4)
    .sort((a, b) => a - b);
  if (times.length < 3) return null;
  return clock(new Date(2000, 0, 1, 0, Math.round(times[times.length >> 1])).getTime());
}

export function distribution(state, today) {
  const out = { '-2': 0, '-1': 0, 0: 0, 1: 0, 2: 0, 3: 0 };
  for (const r of history(state, today)) if (r.status === 'played') out[Math.min(3, r.score)]++;
  return out;
}

// From naming the hazard to carrying it.
export function waterStats(state) {
  const all = Object.values(state.waters);
  const last = all.filter((w) => w.done).sort((a, b) => (a.done < b.done ? -1 : 1)).map((w) => diffDays(w.since, w.done));
  return {
    carried: last.length,
    dropped: all.filter((w) => w.dropped).length,
    days: last.length ? last.reduce((a, b) => a + b, 0) / last.length : null,
    last,
  };
}

export function strikes(state) {
  const all = Object.values(state.days).flatMap((d) => Object.values(d.done ?? {})).filter((s) => s.q != null);
  return { measured: all.length, pure: all.filter((s) => s.q >= PURE).length };
}

// The one stroke worth remembering from a day.
export function bestStroke(state, key) {
  const water = Object.values(state.waters).find((w) => w.done === key);
  if (water) return { kind: 'water', text: water.text, days: diffDays(water.since, key) };

  const day = state.days[key];
  const hit = plannedFor(state, key).filter((id) => day?.done?.[id]).map((id) => {
    const past = results(state, id, key);
    let misses = 0;
    while (past[past.length - 1 - misses]?.v === '-') misses++;
    return { id, misses, planned: past.length, done: past.filter((r) => r.v !== '-').length, q: day.done[id].q ?? 0 };
  });
  if (!hit.length) return null;

  const most = (score) => hit.reduce((a, b) => (score(b) > score(a) ? b : a));
  const back = most((h) => (h.done ? h.misses : 0));
  if (back.done && back.misses >= 3) return { kind: 'back', id: back.id, misses: back.misses };
  const first = hit.find((h) => !h.done);
  if (first && history(state, key).some((r) => r.status === 'played')) return { kind: 'first', id: first.id };
  const rare = most((h) => (h.planned >= 5 ? 1 - h.done / h.planned : -1));
  if (rare.planned >= 5 && rare.done / rare.planned < 0.75) return { kind: 'rare', id: rare.id, done: rare.done, planned: rare.planned };
  if (day.wind === 2) return { kind: 'wind', id: hit[0].id, done: hit.length };
  const pure = most((h) => h.q);
  return pure.q >= PURE ? { kind: 'pure', id: pure.id } : { kind: 'solid', id: hit[0].id };
}
