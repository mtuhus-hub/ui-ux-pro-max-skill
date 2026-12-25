import test from 'node:test';
import assert from 'node:assert/strict';
import { planFor, plannedFor } from '../js/core/schedule.js';
import { withHabits, START } from './helpers.js';
import { addDays } from '../js/core/dates.js';

test('planen følger ukedag, tid på dagen og rekkefølge', () => {
  const s = withHabits(3, { a: { slot: 2 }, b: { days: 0b0000010 }, c: { slot: 0 } });
  assert.deepEqual(planFor(s, START), ['c', 'a']);
  assert.deepEqual(planFor(s, addDays(START, 1)), ['b', 'c', 'a'].sort((x, y) => (s.habits[x].slot - s.habits[y].slot) || (s.habits[x].order - s.habits[y].order)));
});

test('en vane gjelder fra dagen den ble lagt i bagen til dagen den ble tatt ut', () => {
  const s = withHabits(2, { a: { from: addDays(START, 2) }, b: { to: addDays(START, 1) } });
  assert.deepEqual(planFor(s, START), ['b']);
  assert.deepEqual(planFor(s, addDays(START, 1)), []);
  assert.deepEqual(planFor(s, addDays(START, 2)), ['a']);
});

test('en dag har så mange slag som du legger på den', () => {
  assert.equal(planFor(withHabits(7), START).length, 7);
  assert.equal(planFor(withHabits(14), START).length, 14);
});

test('den lagrede planen vinner over bagen', () => {
  const s = withHabits(3);
  s.days[START] = { plan: ['b'], done: {}, t: 1 };
  assert.deepEqual(plannedFor(s, START), ['b']);
});
