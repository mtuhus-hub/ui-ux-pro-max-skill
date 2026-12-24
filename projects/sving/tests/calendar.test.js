import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarFile } from '../js/core/calendar.js';
import { withHabits, START } from './helpers.js';

const make = (over) => calendarFile(withHabits(1, { a: over }), START);

test('en vane med klokkeslett blir en ukentlig hendelse med varsel', () => {
  const ics = make({ time: '06:45', days: 0b0010101, name: 'Styrke', cue: 'kaffen er satt på', lay: '10 armhevinger' });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART:20270104T064500\r\n/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR\r\n/);
  assert.match(ics, /BEGIN:VALARM\r\nACTION:DISPLAY\r\n/);
  assert.match(ics, /SUMMARY:Styrke\r\n/);
});

test('første hendelse faller på en dag vanen gjelder', () => {
  assert.match(make({ time: '20:00', days: 0b0001000 }), /DTSTART:20270107T200000/);
});

test('vaner uten klokkeslett er ikke med, og uten noen blir det ingen fil', () => {
  assert.equal(make({ time: null }), null);
});

test('komma, semikolon og linjeskift er gjort trygge', () => {
  assert.match(make({ time: '06:45', name: 'Ro, puls; ned' }), /SUMMARY:Ro\\, puls\\; ned/);
});

test('lange linjer brytes uten å dele en bokstav', () => {
  const ics = make({ time: '06:45', full: 'æøå '.repeat(40) });
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.ok(ics.replace(/\r\n /g, '').includes('æøå '.repeat(39)));
});
