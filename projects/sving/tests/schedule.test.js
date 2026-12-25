import test from 'node:test';
import assert from 'node:assert/strict';
import { planFor, plannedFor, load, fullDays, room } from '../js/core/schedule.js';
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

test('en dag har aldri mer enn fem slag', () => {
  assert.equal(planFor(withHabits(7), START).length, 5);
});

test('den lagrede planen vinner over bagen', () => {
  const s = withHabits(3);
  s.days[START] = { plan: ['b'], done: {}, t: 1 };
  assert.deepEqual(plannedFor(s, START), ['b']);
});

test('fulle ukedager finnes, uten å telle vanen selv eller uttatte vaner', () => {
  const s = withHabits(6, { f: { days: 0b0000001 }, e: { days: 0b0000011 } });
  assert.deepEqual(load(s), [6, 5, 4, 4, 4, 4, 4]);
  assert.deepEqual(fullDays(s, 0b0000011, 'f'), [0, 1]);
  assert.deepEqual(fullDays(s, 0b0000011, 'e'), [0]);
  s.habits.a.to = START;
  assert.deepEqual(fullDays(s, 0b0000011, 'f'), []);
});

test('en ny vane får dagene det er plass til', () => {
  const s = withHabits(6, { f: { days: 0b0000001 }, e: { days: 0b0000011 } });
  assert.deepEqual(load(s), [6, 5, 4, 4, 4, 4, 4]);
  assert.equal(room(s, 0b1111111), 0b1111100);
  assert.equal(room(s, 0b0000110), 0b0000100);
  assert.equal(room(s, 0b0000011), 0, 'ingen av dagene har plass');
  assert.equal(room(s, 0b0000011, 'e'), 0b0000010, 'vanen står ikke i veien for seg selv');
  assert.equal(room(withHabits(4), 0b1111111), 0b1111111);
});
