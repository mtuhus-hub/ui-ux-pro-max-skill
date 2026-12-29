import test from 'node:test';
import assert from 'node:assert/strict';
import { habitStats, typicalTime, distribution, waterStats, strikes, bestStroke, lately } from '../js/core/stats.js';
import { milestones, nextMilestone, eta, parDays } from '../js/core/pace.js';
import { handicap } from '../js/core/score.js';
import * as A from '../js/core/actions.js';
import { addDays, parse } from '../js/core/dates.js';
import { withHabits, play, START } from './helpers.js';

const D = (n) => addDays(START, n);
const at = (key, h, m = 0) => { const d = parse(key); d.setHours(h, m, 0, 0); return d.getTime(); };

test('treffprosenten teller bare dager vanen var på planen', () => {
  const s = play(withHabits(2), 'ff', 'f-', '-f', 'fl');
  s.days[D(1)].plan = ['a'];
  assert.deepEqual(habitStats(s, 'b', D(4)), { planned: 3, done: 3, lay: 1, rate: 1 });
  assert.deepEqual(habitStats(s, 'a', D(4)), { planned: 4, done: 3, lay: 0, rate: 0.75 });
});

test('glemte dager teller som bom, også når handicapet har sluttet å telle dem', () => {
  const s = play(withHabits(1), ...Array(7).fill('f'), ...Array(10).fill(''));
  assert.deepEqual(habitStats(s, 'a', D(17)), { planned: 17, done: 7, lay: 0, rate: 7 / 17 });
  assert.equal(handicap(s, D(17)) - handicap(s, D(7)), 3, 'handicapet tilgir som før');
  assert.deepEqual(lately(s, 'a', D(17)).map((r) => r.v).join(''), 'ffff----------');
});

test('en vane på pause får ikke bom, og slipper heller ikke unna dem den hadde', () => {
  let s = A.open(play(withHabits(2), ...Array(5).fill('ff')), D(7)); // to dager glemt, og appen ikke åpnet imens
  s = A.restoreHabit(A.archiveHabit(s, 'a', D(7), 5), 'a', D(12), 6);
  s = A.strike(A.open(s, D(13)), D(13), 'a', { v: 'f' }, 7);
  assert.deepEqual(habitStats(s, 'a', D(13)), { planned: 9, done: 6, lay: 0, rate: 6 / 9 }, 'sju før pausen, to etter');
});

test('dager banen var stengt, og dager vanen ikke sto på planen, holdes utenfor', () => {
  const s = play(withHabits(1), 'f', '', '', '', '', '', 'f');
  s.days[D(5)].plan = [];
  assert.equal(habitStats(s, 'a', D(7)).planned, 6);
  const shut = { ...s, closed: [{ from: D(1), to: D(6), t: 1 }] };
  assert.equal(habitStats(shut, 'a', D(7)).planned, 2);
});

test('en mulligan stryker hullet, ikke det du gjorde eller lot være', () => {
  const s = play(withHabits(2), 'ff', 'f-', 'ff');
  s.days[D(1)].mull = true;
  assert.deepEqual([habitStats(s, 'a', D(3)).done, habitStats(s, 'b', D(3)).done, habitStats(s, 'b', D(3)).planned], [3, 2, 3]);
});

test('dagen i dag teller bare hvis slaget er slått', () => {
  const s = play(withHabits(2), 'f-');
  assert.equal(habitStats(s, 'a', START).planned, 1);
  assert.equal(habitStats(s, 'b', START).planned, 0);
});

test('siste resultater viser full, lagt opp og bom i rekkefølge', () => {
  const s = play(withHabits(1), 'f', 'l', '-', 'f');
  s.days[D(2)].done = {}; // en tom dag
  assert.deepEqual(lately(s, 'a', D(4), 4).map((x) => x.v), ['f', 'l', '-', 'f']);
});

test('vanlig klokkeslett er medianen av slag ført samme dag', () => {
  const s = withHabits(1);
  for (const [i, h, m] of [[0, 7, 0], [1, 7, 20], [2, 6, 40]]) s.days[D(i)] = { plan: ['a'], done: { a: { v: 'f', at: at(D(i), h, m) } }, t: 1 };
  s.days[D(3)] = { plan: ['a'], done: { a: { v: 'f', at: at(D(5), 12) } }, t: 1 }; // ført i ettertid
  assert.equal(typicalTime(s, 'a'), '07:00');
});

test('klokkeslett krever minst tre slag', () => {
  const s = withHabits(1);
  s.days[START] = { plan: ['a'], done: { a: { v: 'f', at: at(START, 7) } }, t: 1 };
  assert.equal(typicalTime(s, 'a'), null);
});

test('fordelingen teller spilte hull per score', () => {
  const s = play(withHabits(3), 'fff', 'ff-', 'f--', '', 'fff');
  assert.deepEqual(distribution(s, D(5)), { '-2': 0, '-1': 0, 0: 2, 1: 1, 2: 1, 3: 0 });
});

test('vannstatistikken sier hvor lenge det tar fra ord til handling', () => {
  let s = withHabits(1);
  s = A.addWater(s, START, 'En', '', 1); s = A.carryWater(s, 'w1', D(2), 2);
  s = A.addWater(s, D(3), 'To', '', 3); s = A.carryWater(s, 'w3', D(3), 4);
  s = A.addWater(s, D(4), 'Tre', '', 5); s = A.dropWater(s, 'w5', D(5), 6);
  assert.deepEqual(waterStats(s), { carried: 2, dropped: 1, days: 1, last: [2, 0] });
});

test('andel rene treff regnes bare av slag med måling', () => {
  const s = play(withHabits(3), 'fff');
  s.days[START].done.a.q = 0.95;
  s.days[START].done.b.q = 0.5;
  assert.deepEqual(strikes(s), { measured: 2, pure: 1 });
});

test('dagens beste slag er vannet når det er krysset', () => {
  let s = A.addWater(withHabits(2), START, 'Ta samtalen', '', 1);
  s = play(s, 'ff', 'ff', 'ff');
  s = A.carryWater(s, 'w1', D(2), 9);
  assert.deepEqual(bestStroke(s, D(2)), { kind: 'water', text: 'Ta samtalen', days: 2 });
});

test('dagens beste slag er vanen som kom tilbake etter flere bom', () => {
  const s = play(withHabits(2), 'ff', '-f', '-f', '-f', 'ff');
  assert.deepEqual(bestStroke(s, D(4)), { kind: 'back', id: 'a', misses: 3 });
});

test('ellers er det vanen som sitter dårligst', () => {
  const s = play(withHabits(2), 'ff', '-f', 'ff', '-f', '-f', 'ff', '-f', 'ff');
  assert.deepEqual(bestStroke(s, D(7)), { kind: 'rare', id: 'a', done: 3, planned: 7 });
});

test('uten slag finnes ikke noe beste slag', () => {
  assert.equal(bestStroke(withHabits(2), START), null);
});

test('milepælene inkluderer ditt eget golfhandicap, i rekkefølge', () => {
  assert.deepEqual(milestones(54).map((m) => m.at), [360, 180, 99, 54, 0]);
  assert.deepEqual(milestones(null).map((m) => m.at), [360, 180, 99, 0]);
  assert.equal(milestones(54).find((m) => m.own).label, 'Golfhandicapet ditt');
});

test('neste milepæl er den nærmeste under handicapet', () => {
  assert.equal(nextMilestone(540, 54).at, 360);
  assert.equal(nextMilestone(360, 54).at, 180);
  assert.equal(nextMilestone(60, 54).at, 54);
  assert.equal(nextMilestone(-10, 54), null);
});

test('med par hver dag tar det 18 dager til 36', () => {
  assert.equal(parDays(540, 360), 18);
});

test('prognosen spiller videre med formen du har hatt', () => {
  const s = play(withHabits(3), ...Array(8).fill(['fff', 'f--']).flat());
  // Annenhver dag par: 54,0 til 46,0 på 16 dager. Ti par igjen til 36,0 er 20 dager til.
  assert.equal(eta(s, D(16), 360), D(16 + 19));
});

test('prognosen regner med at dagene uten golf også gjentar seg', () => {
  const s = play(withHabits(3), ...Array(10).fill(''), ...Array(5).fill('fff'));
  // 49,0 på dag 15. Hver runde på femten dager: 0,3 opp, sju dager stille, 5,0 ned. Den fjerde pardagen i tredje runde gir 35,9.
  assert.equal(eta(s, D(15), 360), D(15 + 44));
});

test('prognosen tier når det er for lite å gå på eller formen peker feil vei', () => {
  assert.equal(eta(play(withHabits(3), 'fff', 'fff'), D(2), 360), null);
  assert.equal(eta(play(withHabits(4), ...Array(10).fill('f---')), D(10), 360), null);
});
