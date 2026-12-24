// The caddie is a handful of rules over your own numbers. No guessing: every rule needs a
// minimum of days behind it, and every piece of advice shows the count it rests on.

import { activeWater, waterAge } from './actions.js';
import { diffDays, weekday, WEEKDAYS } from './dates.js';
import { plannedFor } from './schedule.js';
import { history } from './score.js';
import { results } from './stats.js';

const QUIET_DAYS = 14;
const WORDS = ['null', 'én', 'to', 'tre', 'fire', 'fem', 'seks', 'sju', 'åtte', 'ni', 'ti', 'elleve', 'tolv'];
export const word = (n) => WORDS[n] ?? String(n);
const dec = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1).replace('.', ',')).replace(',0', '');
const pct = (x) => `${Math.round(x * 100)} %`;
const share = (list) => list.filter((r) => r.v !== '-').length / list.length;
const count = (list) => `${list.filter((r) => r.v !== '-').length} av ${list.length}`;

function water(state, today) {
  const w = activeWater(state, today);
  if (!w || w.done || waterAge(w, today) < 3) return null;
  return {
    id: 'water', title: 'Slå, eller ta fridropp',
    text: `«${w.text}» har ligget foran deg i ${word(waterAge(w, today))} dager. Å droppe den er også en beslutning. Å vente er ikke det.`,
    action: { kind: 'water', id: w.id, label: 'Bestem deg' },
  };
}

function overload(state, played) {
  const last = played.slice(-10);
  const planned = last.reduce((n, r) => n + r.planned, 0) / last.length;
  const done = last.reduce((n, r) => n + r.done, 0) / last.length;
  if (last.length < 10 || planned < 4 || done / planned >= 0.6) return null;
  return {
    id: 'overload', title: 'For mange køller',
    text: `På de ti siste hullene har du slått ${dec(done)} av ${dec(planned)} slag i snitt. Tre du treffer er bedre enn fem du bommer på.`,
    action: { kind: 'bag', label: 'Se over bagen' },
  };
}

function weekdayGap(state, today, h, all) {
  for (let d = 0; d < 7; d++) {
    const on = all.filter((r) => weekday(r.key) === d), off = all.filter((r) => weekday(r.key) !== d);
    if (on.length < 4 || off.length < 6 || share(on) > 0.35 || share(off) - share(on) < 0.35 || !((h.days >> d) & 1) || h.days === 1 << d) continue;
    return {
      id: `weekday:${h.id}:${d}`, title: `${WEEKDAYS[d][0].toUpperCase()}${WEEKDAYS[d].slice(1)} er ikke dagen`,
      text: `${h.name} glipper på ${WEEKDAYS[d]}er. ${count(on)}, mot ${count(off)} de andre dagene.`,
      action: { kind: 'patch', id: h.id, patch: { days: h.days & ~(1 << d) }, label: `Ta den ut på ${WEEKDAYS[d]}er` },
    };
  }
  return null;
}

function size(state, today, h, all) {
  const last = all.filter((r) => r.v !== '-').slice(-10);
  const lay = last.filter((r) => r.v === 'l').length;
  if (last.length < 10 || lay < 6) return null;
  return {
    id: `size:${h.id}`, title: 'Kanskje den lille er riktig størrelse',
    text: `${h.name} har vært lagt opp ${lay} av de 10 siste gangene. Gjør den lille versjonen til hovedslaget, og bygg derfra.`,
    action: { kind: 'edit', id: h.id, label: `Endre ${h.name}` },
  };
}

// The stroke that pulls the rest along: how the others go when it is done, and when it is not.
function keystone(state, habits, played) {
  let best = null;
  for (const h of habits) {
    const side = [[0, 0, 0], [0, 0, 0]]; // days, others planned, others done
    for (const r of played) {
      const plan = plannedFor(state, r.key);
      if (!plan.includes(h.id) || plan.length < 2) continue;
      const done = state.days[r.key]?.done ?? {};
      const s = side[done[h.id] ? 1 : 0];
      s[0]++; s[1] += plan.length - 1; s[2] += plan.filter((id) => id !== h.id && done[id]).length;
    }
    if (side[0][0] < 5 || side[1][0] < 5) continue;
    const without = side[0][2] / side[0][1], withIt = side[1][2] / side[1][1];
    if (withIt - without >= 0.25 && withIt - without > (best?.gap ?? 0)) best = { h, without, withIt, gap: withIt - without };
  }
  return best && {
    id: `keystone:${best.h.id}`, title: `${best.h.name} drar med seg resten`,
    text: `De dagene den er slått, treffer du ${pct(best.withIt)} av resten. Ellers ${pct(best.without)}. Begynn der.`,
    action: { kind: 'first', id: best.h.id, label: 'Sett den først' },
  };
}

function wind(state, played) {
  const days = played.filter((r) => state.days[r.key]?.wind === 2);
  if (days.length < 4) return null;
  const par = days.filter((r) => r.score <= 0).length;
  return {
    id: 'wind', title: 'Du i kuling',
    text: par * 2 >= days.length
      ? `Par eller bedre ${par} av ${days.length} ganger. Vinden er ikke problemet.`
      : `Par eller bedre ${par} av ${days.length} ganger. Legg opp tidligere de dagene, så teller de likevel.`,
  };
}

function more(played) {
  const last = played.slice(-12);
  if (last.length < 12 || last.some((r) => r.score > 0 || r.planned > 4)) return null;
  return {
    id: 'more', title: 'Plass til et slag til',
    text: 'Tolv hull på rad med par eller bedre. Enten er du i form, eller så er banen for lett.',
    action: { kind: 'add', label: 'Legg i bagen' },
  };
}

export function advice(state, today) {
  const played = history(state, today).filter((r) => r.status === 'played');
  const habits = Object.values(state.habits).filter((h) => !h.to).sort((a, b) => a.order - b.order);
  const own = habits.flatMap((h) => {
    const all = results(state, h.id, today);
    return [weekdayGap(state, today, h, all), size(state, today, h, all)];
  });
  const quiet = (id) => state.settings.tips[id] && diffDays(state.settings.tips[id], today) < QUIET_DAYS;
  return [water(state, today), overload(state, played), ...own, keystone(state, habits, played), wind(state, played), more(played)]
    .filter((a) => a && !quiet(a.id));
}
