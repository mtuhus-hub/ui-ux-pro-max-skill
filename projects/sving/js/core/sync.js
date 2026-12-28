// Moves the state between devices, storage and backup files.

import { emptyState, VERSION } from './state.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// The newest of two versions. Equal times are settled by content, so both devices pick the same.
const newer = (a, b) => {
  if (!a || !b) return a ?? b;
  if ((a.t ?? 0) !== (b.t ?? 0)) return (a.t ?? 0) > (b.t ?? 0) ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
};

const keysOf = (a, b) => [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].sort();
const later = (a, b) => ((a ?? '') > (b ?? '') ? a : b);
const mergeMap = (a, b, pick = newer) => Object.fromEntries(keysOf(a, b).map((k) => [k, pick(a?.[k], b?.[k])]));

// Strokes are merged one by one, so a stroke on the phone and one on the Mac both count.
function mergeDay(a, b) {
  if (!a || !b) return a ?? b;
  const top = newer(a, b), low = top === a ? b : a;
  const day = { ...low, ...top };
  const undone = mergeMap(a.undone, b.undone, (x, y) => Math.max(x ?? 0, y ?? 0));
  day.done = Object.fromEntries(
    keysOf(a.done, b.done)
      .map((id) => [id, newer(a.done?.[id] && { ...a.done[id], t: a.done[id].at }, b.done?.[id] && { ...b.done[id], t: b.done[id].at })])
      .filter(([id, s]) => !(undone[id] >= s.at))
      .map(([id, { t, ...s }]) => [id, s]),
  );
  if (Object.keys(undone).length) day.undone = undone;
  if (day.plan) day.plan = [...day.plan, ...Object.keys(day.done).filter((id) => !day.plan.includes(id))];
  return day;
}

export function merge(a, b) {
  if (a.gen !== b.gen) return a.gen > b.gen ? a : b;
  const settings = newer(a.settings, b.settings);
  const closed = mergeMap(Object.fromEntries(a.closed.map((c) => [c.from, c])), Object.fromEntries(b.closed.map((c) => [c.from, c])));
  const long = a.courses.length >= b.courses.length ? a.courses : b.courses;
  return {
    v: Math.max(a.v, b.v),
    gen: a.gen,
    start: a.start < b.start ? a.start : b.start,
    settings: { ...settings, seen: later(a.settings.seen, b.settings.seen), tips: mergeMap(a.settings.tips, b.settings.tips, later) },
    habits: mergeMap(a.habits, b.habits),
    days: mergeMap(a.days, b.days, mergeDay),
    waters: mergeMap(a.waters, b.waters),
    courses: long.map((c, i) => [a.courses[i] ?? c, b.courses[i] ?? c].sort()[0]),
    signed: mergeMap(a.signed, b.signed),
    closed: Object.values(closed),
  };
}

// ---------- Storage ----------

// One document per month of days, so a year of use never comes near the size limit.
export function toDocs(state) {
  const { habits, days, ...main } = state, { gen } = main;
  const docs = { main, bag: { gen, habits } };
  for (const key of Object.keys(days).sort()) (docs['days-' + key.slice(0, 7)] ??= { gen, days: {} }).days[key] = days[key];
  return docs;
}

// Null when the main document is missing, or older than the rest.
export function fromDocs(docs) {
  const gen = Math.max(0, ...Object.values(docs).map((d) => d.gen ?? 0)), days = {};
  if (!docs.main || (docs.main.gen ?? 0) !== gen) return null;
  for (const name of Object.keys(docs).sort()) if (name.startsWith('days-') && docs[name].gen === gen) Object.assign(days, docs[name].days);
  return { ...docs.main, habits: (docs.bag?.gen === gen && docs.bag.habits) || {}, days };
}

// ---------- Backup ----------

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const str = (x, max = 240) => (typeof x === 'string' ? x.slice(0, max) : '');
const num = (x, fallback = 0) => (Number.isFinite(x) ? x : fallback);
const date = (x) => (typeof x === 'string' && DATE.test(x) ? x : null);
const sift = (obj, clean) => Object.fromEntries(Object.entries(isObj(obj) ? obj : {}).map(([k, v]) => [k, isObj(v) ? clean(v, k) : null]).filter(([, v]) => v));

const cleanHabit = (h, id) => typeof h.name === 'string' && h.name && Number.isInteger(h.days) ? {
  id, name: str(h.name, 60), full: str(h.full), lay: str(h.lay), icon: str(h.icon, 40), color: str(h.color, 20), cue: str(h.cue),
  slot: [0, 1, 2].includes(h.slot) ? h.slot : 0, time: str(h.time, 5) || null, days: h.days & 127, order: num(h.order),
  from: date(h.from) ?? '2000-01-01', to: date(h.to), t: num(h.t),
} : null;

const cleanDay = (d, key) => date(key) && {
  ...(Array.isArray(d.plan) && { plan: d.plan.filter((id) => typeof id === 'string') }),
  done: sift(d.done, (s) => (s.v === 'f' || s.v === 'l' ? { v: s.v, q: Number.isFinite(s.q) ? s.q : null, at: num(s.at) } : null)),
  ...(isObj(d.undone) && { undone: Object.fromEntries(Object.entries(d.undone).filter(([, t]) => Number.isFinite(t))) }),
  ...([0, 1, 2].includes(d.wind) && { wind: d.wind }),
  ...(typeof d.note === 'string' && { note: str(d.note) }),
  ...(typeof d.mull === 'boolean' && { mull: d.mull }),
  t: num(d.t),
};

const cleanWater = (w, id) => typeof w.text === 'string' && date(w.since) ? {
  id, text: str(w.text, 120), line: str(w.line), since: w.since, done: date(w.done), dropped: date(w.dropped), t: num(w.t),
} : null;

const cleanSigned = (s) => date(s.key) && {
  key: s.key, t: num(s.t),
  strokes: (Array.isArray(s.strokes) ? s.strokes : []).filter((l) => Array.isArray(l) && l.every(Number.isFinite)).slice(0, 60),
};

// A state built from a file, with everything unknown left out. Null when it is not a backup at all.
export function validate(raw) {
  if (!isObj(raw) || !Number.isInteger(raw.v) || raw.v > VERSION || !date(raw.start) || !isObj(raw.habits) || !isObj(raw.days)) return null;
  const base = emptyState(raw.start);
  const s = isObj(raw.settings) ? raw.settings : {};
  const keep = (k, ok) => (ok(s[k]) ? s[k] : base.settings[k]);
  const bool = (x) => typeof x === 'boolean';
  return {
    ...base,
    gen: num(raw.gen),
    settings: {
      golf: keep('golf', Number.isFinite), why: keep('why', (x) => typeof x === 'string'), dayStart: keep('dayStart', (x) => Number.isInteger(x) && x >= 0 && x < 12),
      sound: keep('sound', bool), haptics: keep('haptics', bool), look: keep('look', (x) => ['auto', 'light', 'dark'].includes(x)),
      filed: keep('filed', (x) => typeof x === 'string'),
      tips: Object.fromEntries(Object.entries(isObj(s.tips) ? s.tips : {}).filter(([, k]) => date(k))), seen: date(s.seen), t: num(s.t),
    },
    habits: sift(raw.habits, cleanHabit),
    days: sift(raw.days, cleanDay),
    waters: sift(raw.waters, cleanWater),
    courses: Array.isArray(raw.courses) && raw.courses.length && raw.courses.every((c) => typeof c === 'string') ? raw.courses : base.courses,
    signed: sift(raw.signed, cleanSigned),
    closed: (Array.isArray(raw.closed) ? raw.closed : []).filter((c) => isObj(c) && date(c.from)).map((c) => ({ from: c.from, to: date(c.to), ...(c.gone === true && { gone: true }), t: num(c.t) })),
  };
}
