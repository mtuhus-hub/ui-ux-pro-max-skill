import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freeColor } from '../js/ui/colors.js';

test('en vane beholder fargen sin når den er ledig', () => {
  assert.equal(freeColor([{ color: 'gul' }], 'bla'), 'bla');
});

test('er fargen tatt, får den en som ikke er i bruk', () => {
  const got = freeColor([{ color: 'bla' }, { color: 'gul' }], 'bla');
  assert.notEqual(got, 'bla');
  assert.notEqual(got, 'gul');
});

test('vaner som er tatt ut av bagen, holder ikke på fargen', () => {
  assert.equal(freeColor({ x: { color: 'bla', to: '2027-01-04' } }, 'bla'), 'bla');
});

test('uten ønske blir det den som er minst brukt', () => {
  assert.equal(freeColor([{ color: 'gul' }, { color: 'oransje' }]), 'rod');
});
