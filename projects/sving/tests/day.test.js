import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardToSign, dayView, holeAfter, morning, nextUp, roundSummary, roundsOn } from '../js/core/day.js';
import * as A from '../js/core/actions.js';
import { addDays } from '../js/core/dates.js';
import { play, START, withHabits } from './helpers.js';

const day = (n) => addDays(START, n);
const rows = (n, row = 'fff') => Array(n).fill(row);

// ---------- Dagens hull ----------

test('par følger antall slag, men er aldri under tre', () => {
  assert.equal(dayView(withHabits(2), START).par, 3);
  assert.equal(dayView(withHabits(4), START).par, 4);
  assert.equal(dayView(withHabits(5), START).par, 5);
  assert.equal(dayView(withHabits(6), START).par, 6);
  assert.equal(dayView(withHabits(14), START).par, 14);
});

test('slagene ligger i den rekkefølgen de ble slått', () => {
  let s = withHabits(3);
  s = A.strike(s, START, 'c', { v: 'f', q: 0.9 }, 10);
  s = A.strike(s, START, 'a', { v: 'l' }, 20);
  const v = dayView(s, START);
  assert.deepEqual(v.strokes.map((x) => x.id), ['c', 'a']);
  assert.equal(v.total, 3);
  assert.equal(v.complete, false);
});

test('å krysse vannet gir ett slag til på hullet', () => {
  let s = A.addWater(withHabits(3), START, 'Ringe', '', 5);
  assert.equal(dayView(s, START).hazard, true);
  assert.equal(dayView(s, START).total, 3);
  const { water } = dayView(s, START);
  s = A.carryWater(s, water.id, START, 30);
  const v = dayView(s, START);
  assert.equal(v.total, 4);
  assert.equal(v.strokes[0].water, true);
  assert.equal(v.hazard, true, 'vannet ligger der ut dagen');
});

test('dagen er ferdig når alt på planen er slått', () => {
  const s = play(withHabits(3), 'flf');
  assert.equal(dayView(s, START).complete, true);
  assert.equal(dayView(withHabits(0), START).complete, false);
});

// ---------- Neste slag ----------

test('neste slag er det første som passer til tiden på døgnet', () => {
  const s = withHabits(3, { a: { slot: 0 }, b: { slot: 1 }, c: { slot: 2 } });
  assert.equal(nextUp(s, START, 7), 'a');
  assert.equal(nextUp(s, START, 13), 'b');
  assert.equal(nextUp(s, START, 20), 'c');
});

test('når kveldens slag er gjort, kommer det som gjensto fra tidligere', () => {
  let s = withHabits(3, { a: { slot: 0 }, b: { slot: 1 }, c: { slot: 2 } });
  s = A.strike(s, START, 'c', { v: 'f' }, 5);
  assert.equal(nextUp(s, START, 21), 'a');
  s = play(withHabits(2), 'ff');
  assert.equal(nextUp(s, START, 21), null);
});

// ---------- Neste morgen ----------

test('første dag har ingen morgen etter', () => {
  assert.equal(morning(withHabits(3), START), null);
});

test('morgenen etter viser gårsdagen og hvor handicapet gikk', () => {
  const s = play(withHabits(3), 'fff');
  const m = morning(s, day(1));
  assert.equal(m.played.key, START);
  assert.equal(m.played.score, 0);
  assert.equal(m.hole, 1);
  assert.equal(m.away, 0);
  assert.deepEqual([m.before, m.after], [540, 530]);
});

test('morgenkortet kommer bare én gang', () => {
  const s = A.setSettings(play(withHabits(3), 'fff'), { seen: day(1) }, 9);
  assert.equal(morning(s, day(1)), null);
});

test('etter fravær teller det bare dagene det gjaldt', () => {
  let s = play(withHabits(3), 'fff', 'fff', '', '', '', '', '');
  s = A.setSettings(s, { seen: day(1) }, 9);
  const m = morning(s, day(7));
  assert.equal(m.away, 5);
  assert.equal(m.from, day(2), 'den første dagen uten slag');
  assert.equal(m.played.key, day(1), 'den siste runden er heller ikke vist ennå');
  assert.equal(m.after - m.before, -10 + 3);
});

test('en fri dag er ikke noe å vekke deg med', () => {
  let s = withHabits(3, { a: { days: 1 }, b: { days: 1 }, c: { days: 1 } });
  s = A.setSettings(play(s, 'fff'), { seen: day(1) }, 9);
  assert.equal(morning(s, day(2)), null);
});

test('det pausen kostet, regnes fra den siste dagen du spilte', () => {
  const s = A.setSettings(play(withHabits(3), 'fff', '', ''), { seen: START }, 9), m = morning(s, day(3));
  assert.equal(m.away, 2);
  assert.equal(m.before, 540);
  assert.equal(m.idle, 530, 'etter parret, før de tomme dagene');
  assert.equal(m.after, 532);
});

test('morgenrapporten regnes om når slag fra i går kommer inn mens den står framme', () => {
  const before = A.markSeen(A.open(play(withHabits(3), 'f--'), day(1)), START), shown = A.markSeen(before, day(1));
  assert.equal(morning(shown, day(1)), null, 'den er sett');
  assert.deepEqual(morning(shown, day(1), START), morning(before, day(1)), 'men kan leses en gang til for den som så den');
  const late = ['b', 'c'].reduce((s, id) => A.strike(s, START, id, { v: 'f', at: 20 }, 30), shown);
  assert.equal(morning(late, day(1), START).played.score, 0);
});

// ---------- Scorekortet ----------

test('kortet kan signeres morgenen etter det attende hullet', () => {
  const s = play(withHabits(3), ...rows(18));
  assert.equal(cardToSign(s, day(18)), 0);
  assert.equal(cardToSign(play(withHabits(3), ...rows(17)), day(17)), null);
});

test('det kan også signeres samme kveld når alt er slått', () => {
  const s = play(withHabits(3), ...rows(18));
  assert.equal(cardToSign(s, day(17)), 0);
  assert.equal(cardToSign(play(withHabits(3), ...rows(17), 'ff-'), day(17)), null);
});

test('kortet som signeres samme kveld, viser handicapet med kveldens hull regnet inn', () => {
  const s = play(withHabits(3), ...rows(18)), night = roundSummary(s, 0, day(17)), next = roundSummary(s, 0, day(18));
  assert.deepEqual([night.from, night.to, night.live], [540, 360, true]);
  assert.deepEqual([next.from, next.to, next.live], [540, 360, false], 'og det er det samme som står der i morgen');
});

test('et signert kort kommer ikke tilbake', () => {
  const s = A.signCard(play(withHabits(3), ...rows(18)), 0, [], day(17), 5);
  assert.equal(cardToSign(s, day(18)), null);
});

test('hullet etter dagens ligger på samme bane fram til det attende', () => {
  const s = A.chooseCourse(withHabits(3), 0, 'furumo');
  assert.deepEqual(holeAfter(s, dayView(s, START)), { course: 'furumo', hole: 2 });
});

test('etter det attende kommer første hull på neste bane, når den er valgt', () => {
  let s = A.chooseCourse(play(withHabits(3), ...rows(18)), 0, 'furumo');
  assert.equal(holeAfter(s, dayView(s, day(17))), null, 'ingen bane valgt ennå');
  s = A.chooseCourse(s, 1, 'ytterst');
  assert.deepEqual(holeAfter(s, dayView(s, day(17))), { course: 'ytterst', hole: 1 });
});

test('oppsummeringen teller mot par og finner det beste hullet', () => {
  let s = play(withHabits(3), 'fff', 'ff-', 'f--');
  s = A.addWater(s, START, 'Ringe', '', 5);
  s = A.carryWater(s, Object.keys(s.waters)[0], START, 6);
  const r = roundSummary(s, 0, day(3));
  assert.equal(r.played, 3);
  assert.equal(r.score, -1 + 1 + 2);
  assert.deepEqual([r.front, r.back], [2, null]);
  assert.equal(r.best.hole, 1);
  assert.deepEqual([r.from, r.to], [540, 520]);
});

test('banen som er valgt til i morgen, har ingen runde ennå', () => {
  let s = play(withHabits(1), ...Array(18).fill('f'));
  const kveld = addDays(START, 17);
  s = { ...s, courses: ['furumo', 'ytterst'] };
  assert.deepEqual(roundsOn(s, 'furumo', kveld), [0]);
  assert.deepEqual(roundsOn(s, 'ytterst', kveld), []);
  assert.deepEqual(roundsOn(s, 'ytterst', addDays(kveld, 1)), [1]);
});
