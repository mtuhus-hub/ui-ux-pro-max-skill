import { weekday } from './dates.js';
import { MAX_PER_DAY } from './state.js';

const onDay = (h, key) => (h.days >> weekday(key)) & 1 && h.from <= key && (!h.to || key < h.to);

// Morning, day or evening. The night belongs to the evening before.
export const slotOf = (hour) => (hour >= 4 && hour < 11 ? 0 : hour >= 11 && hour < 17 ? 1 : 2);

export const byOrder = (a, b) => a.slot - b.slot || a.order - b.order;

// The habits a date calls for, as the bag looks now.
export function planFor(state, key) {
  return Object.values(state.habits).filter((h) => onDay(h, key)).sort(byOrder).slice(0, MAX_PER_DAY).map((h) => h.id);
}

// What was planned: the plan stored with the day if there is one, else the plan from the bag.
export function plannedFor(state, key) {
  const plan = state.days[key]?.plan;
  return plan ? plan.filter((id) => state.habits[id]) : planFor(state, key);
}

// How many habits each weekday holds, optionally without one of them.
export function load(state, except) {
  const n = Array(7).fill(0);
  for (const h of Object.values(state.habits)) {
    if (h.to || h.id === except) continue;
    for (let d = 0; d < 7; d++) if ((h.days >> d) & 1) n[d]++;
  }
  return n;
}

// The weekdays that are already full for a habit that wants the given days.
export const fullDays = (state, days, except) => load(state, except).flatMap((n, d) => (n >= MAX_PER_DAY && (days >> d) & 1 ? [d] : []));

// The given days without the full ones: where one more habit can go.
export const room = (state, days, except) => fullDays(state, days, except).reduce((left, d) => left & ~(1 << d), days);
