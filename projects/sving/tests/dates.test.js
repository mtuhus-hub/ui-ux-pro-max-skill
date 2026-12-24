import test from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, addDays, diffDays, weekday, longDate, shortDate, relDay, dateText } from '../js/core/dates.js';

test('dagen varer til klokka fire om natta', () => {
  assert.equal(dayKey(new Date(2027, 0, 5, 3, 59)), '2027-01-04');
  assert.equal(dayKey(new Date(2027, 0, 5, 4, 0)), '2027-01-05');
});

test('dagskiftet kan flyttes', () => {
  assert.equal(dayKey(new Date(2027, 0, 5, 1, 0), 0), '2027-01-05');
});

test('dager legges til over månedsskifte, årsskifte og sommertid', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-27', 2), '2027-03-29');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
});

test('avstand i dager er hel også når klokka stilles', () => {
  assert.equal(diffDays('2027-03-27', '2027-03-29'), 2);
  assert.equal(diffDays('2027-10-30', '2027-11-01'), 2);
  assert.equal(diffDays('2027-01-05', '2027-01-04'), -1);
});

test('uka begynner på mandag', () => {
  assert.equal(weekday('2027-01-04'), 0);
  assert.equal(weekday('2027-01-10'), 6);
});

test('datoer skrives på norsk', () => {
  assert.equal(longDate('2026-12-24'), 'torsdag 24. desember');
  assert.equal(shortDate('2026-12-24'), '24. des.');
  assert.equal(shortDate('2027-05-17'), '17. mai');
});

test('nære dager får navn', () => {
  assert.equal(relDay('2027-01-04', '2027-01-04'), 'i dag');
  assert.equal(relDay('2027-01-03', '2027-01-04'), 'i går');
  assert.equal(relDay('2027-01-01', '2027-01-04'), 'fredag');
  assert.equal(relDay('2026-12-20', '2027-01-04'), '20. des.');
});

test('en dato skrevet helt ut, uten år', () => {
  assert.equal(dateText('2027-04-08'), '8. april');
});
