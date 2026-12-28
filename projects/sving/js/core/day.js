// What the screens show, worked out from the state: today's hole, the morning after, the card.

import { activeWater } from './actions.js';
import { byOrder, plannedFor, slotOf } from './schedule.js';
import { courseCard, dayResult, history, outlook, parFor, position } from './score.js';
import { HOLES } from './state.js';

export function dayView(state, key) {
  const day = state.days[key] ?? {}, planned = plannedFor(state, key), result = dayResult(state, key), water = activeWater(state, key);
  const strokes = planned.filter((id) => day.done?.[id]).map((id) => ({ id, ...day.done[id], color: state.habits[id].color }));
  const carried = water?.done === key;
  if (carried) strokes.push({ id: water.id, water: true, v: 'f', q: null, at: water.t });
  return {
    key, ...position(state, key), planned, result, water,
    par: parFor(planned.length),
    total: planned.length + (carried ? 1 : 0),
    strokes: strokes.sort((a, b) => a.at - b.at),
    hazard: !!water,
    wind: day.wind ?? null,
    note: day.note ?? '',
    complete: planned.length > 0 && !result.misses,
  };
}

// The hole after this one, or null while the next course is still to be chosen.
export function holeAfter(state, view) {
  const last = view.hole === HOLES, course = state.courses[view.round + (last ? 1 : 0)];
  return course ? { course, hole: last ? 1 : view.hole + 1 } : null;
}

// The stroke to suggest: the first one left that belongs to this part of the day, else what is left from earlier.
export function nextUp(state, key, hour) {
  const left = plannedFor(state, key).filter((id) => !state.days[key]?.done?.[id]).map((id) => state.habits[id]).sort(byOrder);
  return (left.find((h) => h.slot >= slotOf(hour)) ?? left[0])?.id ?? null;
}

// What has been settled since the app was last open, or null when there is nothing to tell.
export function morning(state, today, seen = state.settings.seen) {
  if (seen === today) return null;
  const since = history(state, today).filter((r) => !seen || r.key >= seen);
  const played = since.filter((r) => r.status === 'played').at(-1) ?? null;
  const empty = since.filter((r) => r.status === 'blank' && (!played || r.key > played.key)), away = empty.length;
  if (!played && !away) return null;
  return { played, away, from: empty[0]?.key ?? null, idle: empty[0]?.before ?? null, hole: played && position(state, played.key).hole, before: since[0].before, after: since.at(-1).after };
}

// The rounds on a course that have begun, oldest first. The next course can be chosen while the last day of a card still runs.
export function roundsOn(state, id, today) {
  const { round } = position(state, today);
  return state.courses.flatMap((c, i) => (c === id && i <= round ? [i] : []));
}

const playedBefore = (state, today) => position(state, today).index;

// The first full card that is not signed yet. Tonight's hole counts when every stroke is done.
export function cardToSign(state, today) {
  const v = dayView(state, today), full = Math.floor((playedBefore(state, today) + (v.complete ? 1 : 0)) / HOLES);
  for (let round = 0; round < full; round++) if (!state.signed[round]) return round;
  return null;
}

export function roundSummary(state, round, today) {
  const card = courseCard(state, round, today), played = card.filter((c) => c.key);
  const sum = (from, to) => { const part = card.slice(from, to).filter((c) => c.key); return part.length ? part.reduce((n, c) => n + c.score, 0) : null; };
  const live = !!played.at(-1)?.live; // the last hole is today's, and the handicap takes it in tomorrow morning
  return {
    card, played: played.length, live,
    score: sum(0, HOLES) ?? 0, front: sum(0, 9), back: sum(9, HOLES),
    best: played.reduce((a, b) => (!a || b.score < a.score ? b : a), null),
    first: played[0]?.key ?? null, last: played.at(-1)?.key ?? null,
    from: played[0]?.before ?? null,
    to: played.length ? (live ? outlook(state, today).asIs : played.at(-1).after) : null,
  };
}
