import { addDays } from './dates.js';
import { handicap, history, step, TOP } from './score.js';

const FIXED = [
  { at: 360, label: 'Under 36' },
  { at: 180, label: 'Bogeygolf' },
  { at: 99, label: 'Ensifret' },
  { at: 0, label: 'Scratch' },
];

// golf is the player's own golf handicap in tenths, or null.
export function milestones(golf) {
  const own = golf == null || golf >= TOP ? [] : [{ at: golf, label: 'Golfhandicapet ditt', own: true }];
  return [...own, ...FIXED.filter((m) => m.at !== golf)].sort((a, b) => b.at - a.at);
}

export const nextMilestone = (h, golf) => milestones(golf).find((m) => m.at < h) ?? null;

// Days it takes with par every single day.
export function parDays(from, to) {
  let n = 0;
  for (let h = from; h > to; n++) h = step(h, 0);
  return n;
}

const SAMPLE = 21, ENOUGH = 5, HORIZON = 730;

// The first morning the handicap reaches the target if the last three weeks repeat themselves.
// Null when there is too little to go on, or when the current form never gets there.
export function eta(state, today, target) {
  const form = history(state, today).filter((r) => r.status !== 'closed' && r.status !== 'mulligan' && !r.resting).slice(-SAMPLE);
  if (form.filter((r) => r.status === 'played').length < ENOUGH) return null;
  let h = handicap(state, today);
  for (let i = 0; i < HORIZON; i++) {
    const r = form[i % form.length];
    h = r.status === 'played' ? step(h, r.score) : r.status === 'blank' ? Math.min(TOP, h + 1) : h;
    if (h <= target) return addDays(today, i + 1);
  }
  return null;
}
