import { emptyState } from '../js/core/state.js';
import { addDays } from '../js/core/dates.js';

export const START = '2027-01-04'; // en mandag

// En tilstand med n vaner som gjelder alle dager, a, b, c ...
export function withHabits(n = 3, over = {}) {
  const s = emptyState(START);
  'abcdefghijklmn'.slice(0, n).split('').forEach((id, i) => {
    s.habits[id] = {
      id, name: id.toUpperCase(), full: 'full ' + id, lay: 'liten ' + id, icon: 'golf', color: 'white',
      cue: '', slot: 0, time: null, days: 127, order: i, from: START, to: null, t: 1, ...over[id],
    };
  });
  return s;
}

// play(s, 'fff-', 'f.f') : én streng per dag fra START. f = full, l = lagt opp, - = bom, tom streng = ingen slag
export function play(s, ...rows) {
  rows.forEach((row, i) => {
    const key = addDays(START, i);
    const ids = Object.keys(s.habits);
    const done = {};
    row.split('').forEach((c, j) => { if (c === 'f' || c === 'l') done[ids[j]] = { v: c, q: null, at: 0 }; });
    s.days[key] = { ...(s.days[key] || {}), plan: ids.slice(0, row.length || ids.length), done, t: 1 };
  });
  return s;
}
