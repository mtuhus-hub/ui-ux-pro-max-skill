// What Sving and the widget write to each other, in a sheet with one row for each side:
//   A1 "Fra Sving"      B1 { v, bag: [habit], plan: { day: [id] }, done: { day: { id: stroke } } }
//   A2 "Fra widgeten"   B2 { v, ticks: { day: { id: stroke } } }
// A stroke is [v, at]: 'f' for full, 'l' for laid up or '' for taken back, and when that was.
// A side only ever writes its own row, and the whole of it, so what got lost once is made good the next time.

import { strike, unstrike } from './actions.js';
import { addDays } from './dates.js';
import { byOrder, plannedFor } from './schedule.js';

export const BOTH = 'A1:B2';
export const OURS = 'A1:B1';
export const NAMES = ['Fra Sving', 'Fra widgeten'];
const DAYS = 7, ROOM = 120;

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const fail = (code, message) => Object.assign(new Error(message), { code });
const cut = (text) => text.slice(0, ROOM);

// The row of Sving. The same bag and strokes give the same text on every device.
export function ourRow(state, today) {
  const plan = plannedFor(state, today), done = {};
  const bag = Object.values(state.habits).filter((h) => !h.to || plan.includes(h.id)).sort(byOrder);
  for (let i = DAYS - 1; i >= 0; i--) {
    const key = addDays(today, -i), { done: hit = {}, undone = {} } = state.days[key] ?? {};
    const ids = [...new Set([...Object.keys(hit), ...Object.keys(undone)])].sort();
    if (ids.length) done[key] = Object.fromEntries(ids.map((id) => [id, hit[id] ? [hit[id].v, hit[id].at] : ['', undone[id]]]));
  }
  return JSON.stringify({
    v: 1,
    bag: bag.map((h) => ({ id: h.id, name: cut(h.name), cue: cut(h.cue), lay: cut(h.lay), slot: h.slot, days: h.to ? 0 : h.days, color: h.color, from: h.from })),
    plan: { [today]: plan },
    done,
  });
}

// The two rows as they stand. A sheet that is used for something else is left alone.
export function read(payload) {
  if (!isObj(payload) || typeof payload.range !== 'string' || !(payload.values === undefined || Array.isArray(payload.values))) throw fail('odd', 'Not the answer of a sheet');
  const [ours, theirs] = NAMES.map((name, i) => {
    const [a = '', b = ''] = payload.values?.[i] ?? [];
    if ((a || b) && (a !== name || (b && b[0] !== '{'))) throw fail('taken', 'The sheet holds something else');
    return b;
  });
  return { ours, theirs };
}

// The strokes in the row of the widget, in the order they were made.
function strokesOf(text) {
  let row = null;
  try { row = JSON.parse(text); } catch { /* nothing there, or not from the widget */ }
  return Object.entries(isObj(row?.ticks) ? row.ticks : {})
    .filter(([key, day]) => /^\d{4}-\d\d-\d\d$/.test(key) && isObj(day))
    .flatMap(([key, day]) => Object.entries(day).map(([id, s]) => ({ key, id, v: s?.[0], at: s?.[1] })))
    .filter((s) => ['f', 'l', ''].includes(s.v) && Number.isFinite(s.at))
    .sort((a, b) => a.at - b.at);
}

// Puts them on the card. Whoever was out last is right, but when both say the same the stroke from the app stands,
// as that one knows how clean it was. fresh: what was not on the card at all. last: when the widget last made a change.
export function takeIn(state, text, today, t) {
  const strokes = strokesOf(text), fresh = [];
  for (const { key, id, v, at } of strokes) {
    if (key < state.start || key > today || at > t) continue;
    const day = state.days[key], hit = day?.done?.[id];
    if (hit ? hit.v === v || hit.at >= at : !v || day?.undone?.[id] >= at) continue;
    if (!plannedFor(state, key).includes(id) && (state.habits[id]?.to ?? true)) continue;
    const next = v ? strike(state, key, id, { v, at }, t) : unstrike(state, key, id, t, at);
    if (next !== state && !hit) fresh.push({ key, id });
    state = next;
  }
  return { state, fresh, last: strokes.at(-1)?.at ?? null };
}
