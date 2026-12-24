// The caddie's sentences. Short, dry and to the point.

import { word } from './caddie.js';
import { parse, WEEKDAYS } from './dates.js';
import { fmtHcp } from './score.js';

export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} og ${a.at(-1)}`);

export function daysText(mask) {
  const on = WEEKDAYS.filter((_, d) => (mask >> d) & 1), off = WEEKDAYS.filter((_, d) => !((mask >> d) & 1));
  if (!off.length) return 'Hver dag';
  if (!on.length) return 'Ingen dager';
  if (mask === 31) return 'Hverdager';
  if (mask === 96) return 'Helger';
  if (on.length === 1) return `${cap(on[0])}er`;
  if (off.length === 1) return `Alle dager unntatt ${off[0]}`;
  return cap(list(on));
}

export const SLOTS = ['Om morgenen', 'Om dagen', 'Om kvelden'];

export function cueText({ cue, slot, time }) {
  const at = time && `kl. ${time}`;
  if (cue) return `Etter ${cue}${at ? `, ${at}` : ''}`;
  return at ? cap(at) : SLOTS[slot];
}

export const cleanCue = (s) => s.trim().replace(/^etter\s+/i, '').replace(/\.$/, '');

export const toPar = (n) => (n === 0 ? 'På par' : `${cap(word(Math.abs(n)))} ${n < 0 ? 'under' : 'over'} par`);
// What to say when nothing was missed.
export const verdict = (n) => (n < -1 ? 'Fem av fem i full lengde, og over vannet.' : n < 0 ? 'Du gjorde det du sa, og det du helst ville utsette.' : 'Du gjorde det du sa.');
export const plus = (n) => (n === 0 ? 'Par' : n < 0 ? `−${-n}` : `+${n}`);
export const left = (n) => (n === 1 ? 'Ett slag igjen' : `${cap(word(n))} slag igjen`);
export const days = (n) => (n === 1 ? 'én dag' : `${word(n)} dager`);

export function bestText(best, state) {
  if (!best) return null;
  if (best.kind === 'water') {
    const why = best.days === 0 ? `«${best.text}», samme dag som du skrev det opp.`
      : `«${best.text}» hadde ligget foran deg ${best.days === 1 ? 'siden i går' : `i ${word(best.days)} dager`}.`;
    return { name: 'Over vannet', why };
  }
  const why = {
    back: () => `Tilbake etter ${word(best.misses)} bom på rad.`,
    first: () => 'Første gang den sitter.',
    rare: () => `Den har sittet ${best.done} av ${best.planned} ganger. I dag satt den.`,
    wind: () => 'Slått i kuling.',
    pure: () => 'Rent treff.',
    solid: () => 'Gjort er gjort.',
  }[best.kind]();
  return { name: state.habits[best.id].name, why };
}

export function awayText({ away, before, after }) {
  const moved = before === after ? 'Handicapet er uendret.' : `Handicapet gikk fra ${fmtHcp(before)} til ${fmtHcp(after)}.`;
  if (away === 1) return `I går ble hullet stående. ${moved}`;
  return `Banen har stått tom i ${word(away)} dager. ${moved}${before === after ? '' : ' Det er alt.'}`;
}

export const moveText = (now, next) => (now === next ? `Handicapet blir stående på ${fmtHcp(now)}.` : `Handicapet går fra ${fmtHcp(now)} til ${fmtHcp(next)} i morgen tidlig.`);

// Far ahead a day means nothing, so the month will do.
export function around(key, today) {
  const far = parse(key) - parse(today) > 300 * 864e5;
  return `rundt ${parse(key).toLocaleDateString('nb-NO', far ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' })}`;
}
