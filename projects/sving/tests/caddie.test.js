import test from 'node:test';
import assert from 'node:assert/strict';
import { advice } from '../js/core/caddie.js';
import * as A from '../js/core/actions.js';
import { addDays } from '../js/core/dates.js';
import { withHabits, play, START } from './helpers.js';

const D = (n) => addDays(START, n);
const ids = (s, day) => advice(s, day).map((a) => a.id);
const find = (s, day, id) => advice(s, day).find((a) => a.id.startsWith(id));

test('en ny bruker får ingen råd', () => {
  assert.deepEqual(advice(play(withHabits(3), 'fff', 'ff-'), D(2)), []);
});

test('caddien ser en ukedag som alltid glipper', () => {
  const week = ['ff', 'ff', 'ff', '-f', 'ff', 'ff', 'ff']; // torsdag glipper for a
  const s = play(withHabits(2), ...week, ...week, ...week, ...week);
  const a = find(s, D(28), 'weekday');
  assert.equal(a.id, 'weekday:a:3');
  assert.match(a.text, /A glipper på torsdager/);
  assert.match(a.text, /0 av 4/);
  assert.deepEqual(a.action, { kind: 'patch', id: 'a', patch: { days: 127 & ~(1 << 3) }, label: 'Ta den ut på torsdager' });
});

test('caddien sier fra når den lille versjonen er den riktige', () => {
  const s = play(withHabits(2), ...Array(10).fill(0).map((_, i) => (i < 7 ? 'lf' : 'ff')));
  const a = find(s, D(10), 'size');
  assert.equal(a.id, 'size:a');
  assert.match(a.text, /7 av de 10 siste/);
  assert.equal(a.action.kind, 'edit');
});

test('caddien ber om færre køller når du bommer på de fleste', () => {
  const s = play(withHabits(5), ...Array(10).fill('ff---'));
  const a = find(s, D(10), 'overload');
  assert.match(a.text, /2 av 5/);
  assert.equal(a.action.kind, 'bag');
});

test('caddien finner slaget som drar med seg resten', () => {
  const s = play(withHabits(4), ...Array(6).fill(['ffff', '-f--']).flat());
  const a = find(s, D(12), 'keystone');
  assert.equal(a.id, 'keystone:a');
  assert.match(a.text, /100 % av resten/);
  assert.match(a.text, /33 %/);
});

test('vannet tas opp på tredje dag, ikke før', () => {
  const s = A.addWater(withHabits(2), START, 'Ta samtalen', '', 1);
  assert.equal(find(s, D(1), 'water'), undefined);
  const a = find(s, D(2), 'water');
  assert.match(a.text, /tre dager/);
});

test('når alt sitter, er det plass til et slag til', () => {
  const s = play(withHabits(3), ...Array(12).fill('fff'));
  assert.equal(find(s, D(12), 'more').action.kind, 'add');
  assert.equal(find(play(withHabits(5), ...Array(12).fill('fffff')), D(12), 'more'), undefined);
});

test('caddien husker hvordan du spiller i vind', () => {
  const s = play(withHabits(3), ...Array(6).fill('fff'));
  for (let i = 0; i < 5; i++) s.days[D(i)].wind = 2;
  assert.match(find(s, D(6), 'wind').text, /5 av 5/);
});

test('et avvist råd er borte i to uker', () => {
  const s = play(withHabits(5), ...Array(10).fill('ff---'));
  const away = A.dismissTip(s, 'overload', D(10), 1);
  assert.equal(ids(away, D(10)).includes('overload'), false);
  const later = play(withHabits(5), ...Array(24).fill('ff---'));
  later.settings.tips.overload = D(10);
  assert.equal(ids(later, D(24)).includes('overload'), true);
});

test('en vane som er tatt ut av bagen får ingen råd', () => {
  let s = play(withHabits(2), ...Array(10).fill('lf'));
  s = A.archiveHabit(s, 'a', D(10), 1);
  assert.equal(find(s, D(10), 'size'), undefined);
});

test('caddien tar aldri ut den siste dagen en vane har', () => {
  const week = ['ff', 'ff', 'ff', '-f', 'ff', 'ff', 'ff'];
  const s = play(withHabits(2), ...week, ...week, ...week, ...week);
  s.habits.a.days = 1 << 3;
  assert.equal(find(s, D(28), 'weekday'), undefined);
});

test('tolv gode hull på rad kan ha en bom som vannet tok igjen, og teksten tåler det', () => {
  const s = play(withHabits(3), ...Array(12).fill('fff'));
  assert.match(find(s, D(12), 'more').text, /^Tolv hull på rad med par eller bedre\./);
});
