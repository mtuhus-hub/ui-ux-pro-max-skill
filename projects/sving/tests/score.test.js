import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../js/core/dates.js';
import { dayResult, parFor, scoreName, step, buffer, history, handicap, outlook, position, courseCard } from '../js/core/score.js';
import { withHabits, play, START } from './helpers.js';

const D = (n) => addDays(START, n);

test('alle slag slått gir par', () => {
  const r = dayResult(play(withHabits(3), 'fff'), START);
  assert.equal(r.status, 'played');
  assert.equal(r.score, 0);
});

test('en lagt opp vane teller som gjort', () => {
  const r = dayResult(play(withHabits(3), 'flf'), START);
  assert.equal(r.score, 0);
  assert.equal(r.lay, 1);
});

test('par er like mange slag som du har på planen, men aldri under tre', () => {
  assert.deepEqual([0, 1, 3, 4, 5, 6, 14].map(parFor), [3, 3, 3, 4, 5, 6, 14]);
});

test('hver bom koster ett slag', () => {
  assert.equal(dayResult(play(withHabits(3), 'ff-'), START).score, 1);
  assert.equal(dayResult(play(withHabits(4), 'f---'), START).score, 3);
});

test('krysset vann gir ett slag tilbake', () => {
  const s = play(withHabits(3), 'fff');
  s.waters.w = { id: 'w', text: 'Ta samtalen', since: START, done: START, dropped: null, t: 1 };
  assert.equal(dayResult(s, START).score, -1);
});

test('to vann på samme dag gir fortsatt bare ett slag', () => {
  const s = play(withHabits(3), 'fff');
  s.waters.w = { id: 'w', text: 'x', since: START, done: START, dropped: null, t: 1 };
  s.waters.v = { id: 'v', text: 'y', since: START, done: START, dropped: null, t: 1 };
  assert.equal(dayResult(s, START).score, -1);
});

test('eagle krever minst fem slag, alle i full versjon, og krysset vann', () => {
  const w = { id: 'w', text: 'x', since: START, done: START, dropped: null, t: 1 };
  const full = play(withHabits(5), 'fffff'); full.waters.w = w;
  const lay = play(withHabits(5), 'ffffl'); lay.waters.w = w;
  const four = play(withHabits(4), 'ffff'); four.waters.w = w;
  assert.equal(dayResult(full, START).score, -2);
  assert.equal(dayResult(lay, START).score, -1);
  assert.equal(dayResult(four, START).score, -1);
  const seven = play(withHabits(7), 'fffffff'); seven.waters.w = w;
  assert.equal(dayResult(seven, START).score, -2);
});

test('en dag uten slag er ikke spilt', () => {
  assert.equal(dayResult(play(withHabits(3), ''), START).status, 'blank');
});

test('en dag uten planlagte slag er fri', () => {
  const s = withHabits(0);
  assert.equal(dayResult(s, START).status, 'free');
});

test('bare vannet krysset er nok til å ha spilt', () => {
  const s = play(withHabits(3), '');
  s.waters.w = { id: 'w', text: 'x', since: START, done: START, dropped: null, t: 1 };
  const r = dayResult(s, START);
  assert.equal(r.status, 'played');
  assert.equal(r.score, 2);
});

test('scoren har golfnavn', () => {
  assert.deepEqual([-2, -1, 0, 1, 2, 3, 4].map(scoreName),
    ['Eagle', 'Birdie', 'Par', 'Bogey', 'Dobbeltbogey', 'Trippelbogey', 'Fire over']);
  assert.deepEqual([5, 6, 12, 13].map(scoreName), ['Fem over', 'Seks over', 'Tolv over', '13 over'], 'også på dager med mange slag');
});

test('par senker handicapet mer jo høyere det er', () => {
  assert.deepEqual([540, 361, 360, 265, 264, 185, 184, 115, 114, 45, 44].map((h) => step(h, 0) - h),
    [-10, -10, -5, -5, -4, -4, -3, -3, -2, -2, -1]);
});

test('birdie teller dobbelt, og hvert poeng regnes med satsen der det faller', () => {
  assert.equal(step(540, -1), 520);
  assert.equal(step(361, -1), 346); // 10 ned til 35,1, så 5
});

test('buffersonen er smalere for den som er god', () => {
  assert.deepEqual([540, 185, 184, 45, 44].map(buffer), [2, 2, 1, 1, 0]);
  assert.equal(step(300, 2), 300);
  assert.equal(step(300, 3), 301);
  assert.equal(step(100, 1), 100);
  assert.equal(step(100, 2), 101);
  assert.equal(step(40, 1), 41);
});

test('handicapet går aldri over 54 eller under +8', () => {
  assert.equal(step(540, 4), 540);
  assert.equal(step(-80, -2), -80);
});

test('dagens slag er ikke med i handicapet før i morgen', () => {
  const s = play(withHabits(3), 'fff');
  assert.equal(handicap(s, START), 540);
  assert.equal(handicap(s, D(1)), 530);
});

test('en perfekt første bane går fra 54 til 36', () => {
  const s = play(withHabits(3), ...Array(18).fill('fff'));
  assert.equal(handicap(s, D(18)), 360);
});

test('en tom dag koster 0,1', () => {
  const s = play(withHabits(3), 'fff', '');
  assert.equal(handicap(s, D(2)), 531);
});

test('et fravær koster aldri mer enn 0,3', () => {
  const s = play(withHabits(3), 'fff', '', '', '', '', '', '', '', '');
  assert.equal(handicap(s, D(9)), 533);
  assert.equal(history(s, D(9)).filter((r) => r.resting).length, 5);
});

test('fraværet telles på nytt etter en spilt dag', () => {
  const s = play(withHabits(3), 'f--', '', '', '', '', 'f--', '', '');
  // To bom er innenfor sonen, og 54 er taket.
  assert.equal(handicap(s, D(8)), 540);
  const t = play(withHabits(3), 'fff', 'fff', '', '', '', '', 'fff', '', '');
  assert.equal(handicap(t, D(9)), 540 - 10 - 10 + 3 - 10 + 2);
});

test('en strøket dag teller ikke, og hullet spilles på nytt', () => {
  const s = play(withHabits(4), 'ffff', 'f---', 'ffff');
  s.days[D(1)].mull = true;
  assert.equal(handicap(s, D(3)), 520);
  assert.equal(position(s, D(2)).hole, 2);
});

test('stengt bane endrer ingenting', () => {
  const s = play(withHabits(3), 'fff', '', '', 'fff');
  s.closed = [{ from: D(1), to: D(3), t: 1 }];
  assert.equal(handicap(s, D(4)), 520);
});

test('hullet flytter seg bare når dagen er spilt', () => {
  const s = play(withHabits(3), 'fff', '', 'f--');
  assert.equal(position(s, START).hole, 1);
  assert.equal(position(s, D(1)).hole, 2);
  assert.equal(position(s, D(2)).hole, 2);
  assert.equal(position(s, D(3)).hole, 3);
});

test('etter 18 hull begynner neste bane', () => {
  const s = play(withHabits(3), ...Array(18).fill('fff'));
  s.courses = ['furumo', 'ytterst'];
  const p = position(s, D(18));
  assert.deepEqual([p.round, p.hole, p.course], [1, 1, 'ytterst']);
});

test('uten valg av neste bane sier posisjonen fra', () => {
  const s = play(withHabits(3), ...Array(18).fill('fff'));
  assert.equal(position(s, D(18)).course, null);
});

test('scorekortet har 18 hull med resultat der det er spilt', () => {
  const s = play(withHabits(3), 'fff', '', 'ff-');
  const c = courseCard(s, 0, D(3));
  assert.equal(c.length, 18);
  assert.equal(c[0].score, 0);
  assert.equal(c[1].score, 1);
  assert.equal(c[1].key, D(2));
  assert.equal(c[2].key, undefined);
});

test('dagens hull står på kortet med foreløpig score når det er i gang', () => {
  const s = play(withHabits(3), 'fff', 'f--');
  const c = courseCard(s, 0, D(1));
  assert.equal(c[1].live, true);
  assert.equal(c[1].key, D(1));
});

test('utsikten sier hva par og dagens stilling gir', () => {
  const s = play(withHabits(3), 'fff', 'f--');
  const o = outlook(s, D(1));
  assert.equal(o.now, 530);
  assert.equal(o.par, 520);
  assert.equal(o.asIs, 530);
});

test('en ferdig spilt dag står på kortet selv om banen stenges samme kveld', () => {
  const s = play(withHabits(3), 'fff');
  s.closed = [{ from: START, to: null, t: 1 }];
  assert.equal(dayResult(s, START).status, 'played');
  assert.equal(position(s, addDays(START, 5)).hole, 2, 'og dagene etter er stengt');
  assert.equal(handicap(s, addDays(START, 5)), 530);
});

test('en halv dag teller ikke når banen stenges', () => {
  const s = play(withHabits(3), 'f--');
  s.closed = [{ from: START, to: null, t: 1 }];
  assert.equal(dayResult(s, START).status, 'closed');
  assert.equal(handicap(s, addDays(START, 1)), 540);
});
