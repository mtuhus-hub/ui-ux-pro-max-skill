// The card in the back pocket. Strokes ticked off on the widget come in with the link that opens the app:
//   #kort<salt>-<day><stroke><stroke>...-<day><stroke>...
// A day is three digits, days since 1970. A stroke is four: two for the habit and two for the minute it was hit,
// counted from midnight and doubled, plus one if it was laid up. All of it in base 62, as only 128 characters get through.
// Reading the same link twice changes nothing the second time.

import { strike } from './actions.js';
import { plannedFor } from './schedule.js';
import { MAX_PER_DAY } from './state.js';

const ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const number = (text) => [...text].reduce((n, c) => n * 62 + ABC.indexOf(c), 0);
const pieces = (text, size) => text.match(new RegExp(`.{${size}}`, 'g'));

// Two characters for a habit. The widget picks the salt that gives every club in the bag its own.
export function code(id, salt) {
  const n = [...id].reduce((sum, c) => (sum * (37 + salt) + c.charCodeAt(0)) % 3833, 0);
  return ABC[Math.floor(n / 62)] + ABC[n % 62];
}

// The strokes in a link, in the order they were hit.
function read(hash) {
  const [, salt, days] = /^#kort(\d)((?:-[\dA-Za-z]{3}(?:[\dA-Za-z]{4})+)+)$/.exec(hash) ?? [];
  if (!days) return [];
  return days.slice(1).split('-').flatMap((part) => {
    const date = new Date(number(part.slice(0, 3)) * 864e5), key = date.toISOString().slice(0, 10);
    return pieces(part.slice(3), 4).map((s) => {
      const n = number(s.slice(2));
      return { key, code: s.slice(0, 2), salt: +salt, v: n % 2 ? 'l' : 'f', at: +new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, n >> 1) };
    });
  }).sort((a, b) => a.at - b.at);
}

// Whose stroke it is: a habit on the plan that day, or else one from the bag if there is room for it.
function whose(state, { key, code: c, salt }) {
  const plan = plannedFor(state, key), same = (id) => code(id, salt) === c;
  if (plan.some(same)) return plan.find(same);
  return plan.length < MAX_PER_DAY ? Object.values(state.habits).find((h) => !h.to && same(h.id))?.id : undefined;
}

// Puts them on the card. What was hit in the app stands, and so does what was undone there afterwards.
export function receive(state, hash, today, t) {
  const fresh = [];
  for (const stroke of read(hash)) {
    const { key, v, at } = stroke, day = state.days[key], id = key >= state.start && key <= today && whose(state, stroke);
    if (!id || day?.done?.[id] || day?.undone?.[id] >= at) continue;
    const next = strike(state, key, id, { v, at }, t);
    if (next === state) continue; // the card is signed
    state = next;
    fresh.push({ key, id });
  }
  return { state, fresh };
}
