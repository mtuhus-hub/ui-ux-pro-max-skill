import { weekday } from './dates.js';

const onDay = (h, key) => (h.days >> weekday(key)) & 1 && h.from <= key && (!h.to || key < h.to);

// Morning, day or evening. The night belongs to the evening before.
export const slotOf = (hour) => (hour >= 4 && hour < 11 ? 0 : hour >= 11 && hour < 17 ? 1 : 2);

export const byOrder = (a, b) => a.slot - b.slot || a.order - b.order || (a.id < b.id ? -1 : 1);

// The habits in the bag, in order: those of the morning, of the day and of the evening.
export function partsOf(state) {
  const bag = Object.values(state.habits).filter((h) => !h.to).sort(byOrder);
  return [0, 1, 2].map((slot) => bag.filter((h) => h.slot === slot).map((h) => h.id));
}

// The habits a date calls for, as the bag looks now.
export function planFor(state, key) {
  return Object.values(state.habits).filter((h) => onDay(h, key)).sort(byOrder).map((h) => h.id);
}

// What was planned: the plan stored with the day if there is one, else the plan from the bag.
export function plannedFor(state, key) {
  const plan = state.days[key]?.plan;
  return plan ? plan.filter((id) => state.habits[id]) : planFor(state, key);
}
