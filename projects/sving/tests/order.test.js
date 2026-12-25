import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/core/actions.js';
import { arrange, drop, GAP, HEAD, ROW, step } from '../js/core/order.js';
import { addDays } from '../js/core/dates.js';
import { partsOf, planFor } from '../js/core/schedule.js';
import { merge } from '../js/core/sync.js';
import { START, withHabits } from './helpers.js';

const D = (n) => addDays(START, n);

// a, b og c om morgenen, d om dagen, e om kvelden
const bag = (over = {}) => withHabits(5, { d: { slot: 1 }, e: { slot: 2 }, ...over });
const changed = (a, b) => Object.keys(b.habits).filter((id) => a.habits[id] !== b.habits[id]);

test('bagen har en rekkefølge i hver del av dagen, uten det som er tatt ut', () => {
  assert.deepEqual(partsOf(bag()), [['a', 'b', 'c'], ['d'], ['e']]);
  assert.deepEqual(partsOf(bag({ b: { to: START } })), [['a', 'c'], ['d'], ['e']]);
  assert.deepEqual(partsOf(withHabits(2)), [['a', 'b'], [], []]);
});

test('vaner med samme nummer har likevel en fast rekkefølge, lik på alle enheter', () => {
  const s = bag({ a: { order: 1 }, b: { order: 1 }, c: { order: 1 } });
  const other = { ...s, habits: Object.fromEntries(Object.entries(s.habits).reverse()) };
  assert.deepEqual(partsOf(other), partsOf(s));
  assert.deepEqual(planFor(other, START), planFor(s, START));
});

test('en vane flyttes foran en annen, og bare den blir endret', () => {
  const s = bag(), next = A.moveHabit(s, 'c', 0, 'a', START, 50, 8);
  assert.deepEqual(partsOf(next), [['c', 'a', 'b'], ['d'], ['e']]);
  assert.deepEqual(changed(s, next), ['c']);
  assert.equal(next.habits.c.t, 50);
  assert.deepEqual(partsOf(A.moveHabit(s, 'c', 0, 'b', START, 50, 8))[0], ['a', 'c', 'b']);
  assert.deepEqual(changed(s, A.moveHabit(s, 'c', 0, 'b', START, 50, 8)), ['c']);
});

test('uten noen å stå foran havner den sist i sin del av dagen', () => {
  assert.deepEqual(partsOf(A.moveHabit(bag(), 'a', 0, null, START, 50, 8)), [['b', 'c', 'a'], ['d'], ['e']]);
});

test('en vane kan flyttes til en annen del av dagen, også en som er tom', () => {
  assert.deepEqual(partsOf(A.moveHabit(bag(), 'a', 2, 'e', START, 50, 8)), [['b', 'c'], ['d'], ['a', 'e']]);
  assert.deepEqual(partsOf(A.moveHabit(withHabits(2), 'a', 1, null, START, 50, 8)), [['b'], ['a'], []]);
});

test('å slippe en vane der den sto, endrer ingenting', () => {
  const s = bag();
  assert.equal(A.moveHabit(s, 'b', 0, 'c', START, 50, 8), s);
  assert.equal(A.moveHabit(s, 'c', 0, null, START, 50, 8), s);
  assert.equal(A.moveHabit(s, 'd', 1, null, START, 50, 8), s);
  assert.equal(A.moveHabit(s, 'b', 0, 'ukjent', START, 50, 8), s);
  assert.equal(A.moveHabit(s, 'ukjent', 0, 'a', START, 50, 8), s);
});

test('dagens hull og dagene som kommer, følger rekkefølgen', () => {
  const s = A.open(bag(), START, 1), next = A.moveHabit(s, 'c', 0, 'a', START, 50, 8);
  assert.deepEqual(next.days[START].plan, ['c', 'a', 'b', 'd', 'e']);
  assert.deepEqual(planFor(next, D(1)), ['c', 'a', 'b', 'd', 'e']);
  assert.deepEqual(A.moveHabit(s, 'a', 2, null, START, 50, 8).days[START].plan, ['b', 'c', 'd', 'e', 'a']);
});

test('det som er slått, står når rekkefølgen endres', () => {
  const s = A.strike(A.open(bag(), START, 1), START, 'c', { v: 'f', q: 0.9 }, 20), next = A.moveHabit(s, 'c', 0, 'a', START, 50, 8);
  assert.deepEqual(next.days[START].done, s.days[START].done);
});

test('en vane som venter til i morgen, blir ikke med i dag fordi om den flyttes', () => {
  // Lagt i bagen om kvelden, så morgenen er over
  const s = A.saveHabit(A.open(bag(), START, 1), { id: 'x', name: 'Ny', slot: 0, days: 127, color: 'blue', icon: 'golf' }, START, 20, 19);
  assert.deepEqual(s.days[START].plan, ['a', 'b', 'c', 'd', 'e']);
  const next = A.moveHabit(s, 'x', 0, 'a', START, 50, 19);
  assert.deepEqual(next.days[START].plan, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(planFor(next, D(1)), ['x', 'a', 'b', 'c', 'd', 'e']);
});

test('når det ikke er tall igjen mellom to vaner, får hele delen nye', () => {
  const s = bag({ a: { order: 1 }, b: { order: 1 } }), next = A.moveHabit(s, 'c', 0, 'b', START, 50, 8);
  assert.deepEqual(partsOf(next), [['a', 'c', 'b'], ['d'], ['e']]);
  assert.deepEqual(next.days[START].plan, ['a', 'c', 'b', 'd', 'e']);
  let x = bag();
  for (let i = 0; i < 300; i++) x = A.moveHabit(x, i % 2 ? 'b' : 'c', 0, i % 2 ? 'c' : 'b', START, 60 + i, 8);
  assert.deepEqual(partsOf(x), [['a', 'b', 'c'], ['d'], ['e']], 'også etter mange bytter på samme sted');
  assert.ok(Object.values(x.habits).every((h) => Number.isFinite(h.order)));
});

test('to enheter kan flytte hver sin vane, og begge flyttingene står', () => {
  const s = A.open(bag(), START, 1), phone = A.moveHabit(s, 'c', 0, 'a', START, 50, 8), mac = A.moveHabit(s, 'd', 2, null, START, 60, 8);
  assert.deepEqual(partsOf(merge(phone, mac)), [['c', 'a', 'b'], [], ['e', 'd']]);
  assert.deepEqual(partsOf(merge(mac, phone)), [['c', 'a', 'b'], [], ['e', 'd']]);
});

// ---------- Listen man drar i ----------

const parts = [['a', 'b', 'c'], [], ['e']];

test('listen har en overskrift og et kort for hver del av dagen, og plass der det er tomt', () => {
  const { cards, tops, height } = arrange(parts);
  assert.deepEqual(tops, { a: HEAD, b: HEAD + ROW, c: HEAD + 2 * ROW, e: 3 * HEAD + 4 * ROW + 2 * GAP });
  assert.deepEqual(cards.map((c) => c.height), [3 * ROW, ROW, ROW]);
  assert.deepEqual(cards.map((c) => c.top - c.head), [HEAD, HEAD, HEAD]);
  assert.equal(height, cards[2].top + cards[2].height);
});

test('en vane som dras, havner der den er nærmest', () => {
  const { tops } = arrange(parts);
  assert.deepEqual(drop(parts, 'a', tops.a), parts, 'den ligger stille til den er dratt halvveis');
  assert.deepEqual(drop(parts, 'a', tops.a + ROW * 0.45), parts);
  assert.deepEqual(drop(parts, 'a', tops.a + ROW * 0.55), [['b', 'a', 'c'], [], ['e']]);
  assert.deepEqual(drop(parts, 'c', tops.a - 200), [['c', 'a', 'b'], [], ['e']]);
  assert.deepEqual(drop(parts, 'a', 9999), [['b', 'c'], [], ['e', 'a']]);
  assert.deepEqual(drop(parts, 'c', tops.c + (GAP + HEAD) * 0.6), [['a', 'b'], ['c'], ['e']], 'ned i den tomme delen');
  assert.deepEqual(drop(parts, 'e', tops.e - (GAP + HEAD + ROW) * 0.6), [['a', 'b', 'c'], ['e'], []]);
});

test('når den slippes, ligger den der den var på vei', () => {
  for (const id of ['a', 'b', 'c', 'e']) for (let y = -40; y < 520; y += 7) {
    const next = drop(parts, id, y), at = arrange(next).tops[id];
    assert.deepEqual(drop(next, id, at), next, `${id} ved ${y} hopper videre`);
    assert.deepEqual(next.flat().sort(), ['a', 'b', 'c', 'e']);
  }
});

test('med piltastene går den ett hakk om gangen, også mellom delene av dagen', () => {
  const seen = [];
  let now = parts;
  for (let i = 0; i < 7; i++) { now = step(now, 'a', 1); seen.push(now.map((l) => l.join('')).join('|')); }
  assert.deepEqual(seen, ['bac||e', 'bca||e', 'bc|a|e', 'bc||ae', 'bc||ea', 'bc||ea', 'bc||ea']);
  assert.deepEqual(step(parts, 'a', -1), parts);
  assert.deepEqual(step(parts, 'e', -1), [['a', 'b', 'c'], ['e'], []]);
});
