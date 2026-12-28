import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/core/actions.js';
import { behind, calendarFile, reminders } from '../js/core/calendar.js';
import { validate } from '../js/core/sync.js';
import { withHabits, START } from './helpers.js';

const NOW = Date.UTC(2027, 0, 4, 6, 30, 5);
const make = (over, now = NOW) => calendarFile(withHabits(1, { a: over }), START, now);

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

test('hver fil har nye hendelser, for telefonen kan hoppe over dem den har sett før', () => {
  const uid = (ics) => ics.match(/UID:(.*)\r\n/)[1], first = make({ time: '06:45' });
  assert.notEqual(uid(first), uid(make({ time: '06:45' }, NOW + 1000)));
  assert.match(first, /DTSTAMP:20270104T063005Z\r\n/);
  const two = calendarFile(withHabits(2, { a: { time: '06:45' }, b: { time: '20:00' } }), START, NOW).match(/UID:.*/g);
  assert.equal(new Set(two).size, 2);
});

test('appen vet når kalenderen ikke lenger passer med bagen', () => {
  const s0 = withHabits(3, { a: { time: '06:45' }, b: { time: '20:00' } });
  assert.equal(behind(s0), false, 'uten en fil er det ingenting som henger etter');
  const s = A.setSettings(s0, { filed: reminders(s0) }, 5), put = (id, over) => A.saveHabit(s, { ...s.habits[id], ...over }, START, 9);
  assert.equal(behind(s), false);
  for (const [id, over] of [['a', { time: '07:00' }], ['a', { days: 31 }], ['a', { name: 'Ny' }], ['a', { time: null }], ['c', { time: '12:00' }]]) assert.equal(behind(put(id, over)), true, JSON.stringify(over));
  for (const over of [{ cue: 'kaffen' }, { color: 'bla' }, { lay: 'mindre' }]) assert.equal(behind(put('a', over)), false, JSON.stringify(over));
  const out = A.archiveHabit(s, 'a', START, 9);
  assert.equal(behind(out), true);
  assert.equal(behind(A.restoreHabit(out, 'a', START, 10)), false, 'og er den tilbake som før, stemmer kalenderen igjen');
});

test('at noe ligger i kalenderen, følger med i sikkerhetskopien', () => {
  const s0 = withHabits(1, { a: { time: '06:45' } }), copy = (filed) => validate(JSON.parse(JSON.stringify(A.setSettings(s0, { filed }, 5)))).settings.filed;
  assert.equal(copy(reminders(s0)), reminders(s0));
  assert.equal(copy({}), null);
  assert.equal(validate(JSON.parse(JSON.stringify(s0))).settings.filed, null);
});
