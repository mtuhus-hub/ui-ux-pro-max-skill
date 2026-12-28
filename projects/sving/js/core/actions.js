// Every change to the state. Each function takes the state and returns a new one,
// or the very same object when there is nothing to change.

import { addDays, diffDays, weekday } from './dates.js';
import { byOrder, partsOf, planFor, plannedFor, slotOf } from './schedule.js';
import { position } from './score.js';
import { MAX_IN_BAG, MULLIGANS } from './state.js';

const setDay = (state, key, patch, t) => ({
  ...state,
  days: { ...state.days, [key]: { done: {}, ...state.days[key], plan: state.days[key]?.plan ?? planFor(state, key), ...patch, t } },
});

const without = (obj, id) => {
  const { [id]: _, ...rest } = obj;
  return rest;
};

// ---------- Days ----------

// Stores the plan for every day up to and including today, so changing the bag later
// never rewrites what a past day was about.
export function open(state, today) {
  let days = null;
  for (let key = state.start; key <= today; key = addDays(key, 1)) {
    if (state.days[key]?.plan) continue;
    days ??= { ...state.days };
    days[key] = { done: {}, t: 0, ...state.days[key], plan: planFor(state, key) };
  }
  return days ? { ...state, days } : state;
}

// A delivered card stands, just like in golf.
export const isLocked = (state, key) => Object.values(state.signed).some((s) => key <= s.key);

// at: when it was hit, if that was before it reached the card.
export function strike(state, key, id, { v, q = null, at }, t) {
  if (isLocked(state, key)) return state;
  const day = state.days[key];
  const next = setDay(state, key, { done: { ...day?.done, [id]: { v, q, at: at ?? t } } }, t);
  const plan = next.days[key].plan;
  if (!plan.includes(id)) next.days[key].plan = [...plan, id];
  return next;
}

// at: when it was taken back, if that was before the card heard of it.
export function unstrike(state, key, id, t, at = t) {
  const day = state.days[key];
  if (!day?.done?.[id] || isLocked(state, key)) return state;
  return setDay(state, key, { done: without(day.done, id), undone: { ...day.undone, [id]: at } }, t);
}

// Puts a stroke right afterwards: 'f', 'l' or '-'. It counts from when it was put right, so it wins over what was there.
export const correct = (state, key, id, v, t) => (v === '-' ? unstrike(state, key, id, t) : strike(state, key, id, { v, q: state.days[key]?.done?.[id]?.q }, t));

export const setWind = (state, key, wind, t) => setDay(state, key, { wind }, t);
export const setNote = (state, key, note, t) => setDay(state, key, { note: note.trim().slice(0, 240) }, t);

export function mulligansLeft(state, key) {
  const { round } = position(state, key);
  const used = Object.keys(state.days).filter((k) => state.days[k].mull && position(state, k).round === round);
  return MULLIGANS - used.length;
}

export function toggleMulligan(state, key, t) {
  if (isLocked(state, key)) return state;
  if (state.days[key]?.mull) return setDay(state, key, { mull: false }, t);
  return mulligansLeft(state, key) > 0 ? setDay(state, key, { mull: true }, t) : state;
}

// ---------- The bag ----------

// Fourteen clubs, as in golf. It is the only thing that can keep a habit out: how many strokes a day gets is up to whoever plays it.
export function bagFull(state, id) {
  const bag = Object.values(state.habits).filter((h) => !h.to);
  return bag.length >= MAX_IN_BAG && !bag.some((h) => h.id === id);
}

const playedOut = (state, key) => { const plan = plannedFor(state, key); return plan.length > 0 && plan.every((id) => state.days[key]?.done?.[id]); };

// Why a habit that belongs to today waits for its next day: today's hole is played, or that part of the day is over.
export function late(state, habit, today, hour) {
  if (!((habit.days >> weekday(today)) & 1) || plannedFor(state, today).includes(habit.id)) return null;
  if (isLocked(state, today) || playedOut(state, today)) return 'played';
  return hour !== undefined && habit.slot < slotOf(hour) ? 'over' : null;
}

// Today's hole follows the bag, one habit at a time. What is hit, or was added just for today, stays.
function replan(before, after, id, today, t, hour) {
  const plan = before.days[today]?.plan ?? planFor(before, today), had = plan.includes(id), wanted = planFor(after, today).includes(id);
  const extra = had && (before.days[today]?.done?.[id] || !planFor(before, today).includes(id));
  const add = !had && wanted && !late(before, after.habits[id], today, hour);
  const next = [...plan.filter((x) => x !== id || wanted || extra), ...(add ? [id] : [])].filter((x) => after.habits[x]);
  return setDay(after, today, { plan: next.sort((a, b) => byOrder(after.habits[a], after.habits[b])) }, t);
}

// The hour is only needed for what should not begin today when its part of the day is over.
export function saveHabit(state, habit, today, t, hour) {
  if (bagFull(state, habit.id)) return state;
  const old = state.habits[habit.id];
  const order = old?.order ?? 1 + Math.max(-1, ...Object.values(state.habits).map((h) => h.order));
  const saved = { full: '', lay: '', cue: '', time: null, from: today, to: null, ...old, ...habit, order, t };
  return replan(state, { ...state, habits: { ...state.habits, [habit.id]: saved } }, habit.id, today, t, hour);
}

const patchHabit = (state, id, patch, today, t, hour) =>
  replan(state, { ...state, habits: { ...state.habits, [id]: { ...state.habits[id], ...patch, t } } }, id, today, t, hour);

// The very first day. Nobody should start behind, so it only holds what is left of the day, and
// at least one stroke whatever the hour.
export function begin(state, { golf, why, habits }, today, hour, t) {
  let s = setSettings({ ...state, start: today }, { golf, why, seen: today }, t);
  for (const h of habits) s = saveHabit(s, h, today, t);
  const plan = planFor(s, today).filter((id) => s.habits[id].slot >= slotOf(hour)), last = Object.values(s.habits).sort(byOrder).at(-1);
  return setDay(s, today, { plan: plan.length ? plan : [last.id] }, t);
}

// Puts a habit right before another one in a part of the day, or last in it. Only the habit that moves is changed,
// so two devices can move one each. Between two numbers there is nearly always one more. When there is not, the part is numbered again.
export function moveHabit(state, id, slot, before, today, t, hour) {
  const h = state.habits[id], part = partsOf(state)[slot], rest = part.filter((x) => x !== id), i = before == null ? rest.length : rest.indexOf(before);
  if (!h || i < 0 || part[i] === id) return state;
  const [low, high] = [rest[i - 1], rest[i]].map((x) => state.habits[x]?.order);
  const order = low === undefined ? (high === undefined ? h.order : high - 1) : high === undefined ? low + 1 : (low + high) / 2;
  if (!(order <= low || order >= high)) return patchHabit(state, id, { slot, order }, today, t, hour);
  const habits = { ...state.habits };
  [...rest.slice(0, i), id, ...rest.slice(i)].forEach((x, n) => { habits[x] = { ...habits[x], slot, order: n, t }; });
  return replan(state, { ...state, habits }, id, today, t, hour);
}

// First among the habits that belong to the same part of the day.
export const putFirst = (state, id, today, t) => patchHabit(state, id, { order: Math.min(...Object.values(state.habits).map((h) => h.order)) - 1 }, today, t);

export const archiveHabit = (state, id, today, t) => patchHabit(state, id, { to: today }, today, t);

export function restoreHabit(state, id, today, t, hour) {
  return bagFull(state, id) ? state : patchHabit(state, id, { to: null, from: today }, today, t, hour);
}

export function addToday(state, today, id, t) {
  const plan = state.days[today]?.plan ?? planFor(state, today);
  if (plan.includes(id) || isLocked(state, today)) return state;
  return setDay(state, today, { plan: [...plan, id] }, t);
}

// ---------- Water ----------

const pending = (w) => !w.done && !w.dropped;

// The hazard on a given day: the one still ahead of you, or the one you carried that day.
export function activeWater(state, key) {
  const all = Object.values(state.waters);
  return all.find((w) => pending(w) && w.since <= key) ?? all.find((w) => w.done === key) ?? null;
}

export const waterAge = (w, key) => diffDays(w.since, key) + 1;

export function addWater(state, since, text, line, t) {
  text = text.trim().slice(0, 120);
  if (!text || Object.values(state.waters).some(pending)) return state;
  const id = 'w' + t.toString(36);
  return { ...state, waters: { ...state.waters, [id]: { id, text, line: line.trim().slice(0, 240), since, done: null, dropped: null, t } } };
}

const patchWater = (state, id, patch, t) => ({ ...state, waters: { ...state.waters, [id]: { ...state.waters[id], ...patch, t } } });

export const editWater = (state, id, text, line, t) => (text.trim() ? patchWater(state, id, { text: text.trim().slice(0, 120), line: line.trim().slice(0, 240) }, t) : state);
export const carryWater = (state, id, key, t) => (isLocked(state, key) ? state : patchWater(state, id, { done: key }, t));
export const uncarryWater = (state, id, t) => (isLocked(state, state.waters[id].done) ? state : patchWater(state, id, { done: null }, t));
export const dropWater = (state, id, key, t) => patchWater(state, id, { dropped: key }, t);

// ---------- Courses ----------

export function chooseCourse(state, round, id) {
  if (state.courses[round]) return state;
  const courses = [...state.courses];
  courses[round] = id;
  return { ...state, courses };
}

export const signCard = (state, round, strokes, key, t) => ({ ...state, signed: { ...state.signed, [round]: { key, strokes, t } } });

export const closedSince = (state, key) => state.closed.find((c) => !c.to && c.from <= key)?.from ?? null;

export function closeCourse(state, key, t) {
  if (closedSince(state, key)) return state;
  return { ...state, closed: [...state.closed.filter((c) => c.from !== key), { from: key, to: null, t }] };
}

export function openCourse(state, key, t) {
  return {
    ...state,
    closed: state.closed.map((c) => (c.to ? c : { ...c, to: key < c.from ? c.from : key, ...(key <= c.from && { gone: true }), t })),
  };
}

// Days that are gone, closed afterwards by someone who was ill or away: from the first one and up to, but not including,
// the other. Without an end it is taken back.
export const closeDays = (state, from, to, t) => ({ ...state, closed: [...state.closed.filter((c) => c.from !== from), { from, to: to ?? from, ...(!to && { gone: true }), t }] });
export const daysClosed = (state, from, to) => state.closed.some((c) => c.from === from && c.to === to && !c.gone);

// ---------- Settings ----------

export const setSettings = (state, patch, t) => ({ ...state, settings: { ...state.settings, ...patch, t } });

// What has been seen is not a setting anyone changed, so it never makes old settings look new.
const note = (state, patch) => ({ ...state, settings: { ...state.settings, ...patch } });
export const markSeen = (state, key) => (state.settings.seen >= key ? state : note(state, { seen: key }));
export const dismissTip = (state, id, key) => note(state, { tips: { ...state.settings.tips, [id]: key } });
