import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/core/actions.js';
import { addDays, clock } from '../js/core/dates.js';
import { dayView, morning } from '../js/core/day.js';
import { code, receive } from '../js/core/pocket.js';
import { fromWidget } from '../js/core/words.js';
import { play, START, withHabits } from './helpers.js';

const day = (n) => addDays(START, n);
const NOW = new Date(2027, 0, 4, 18, 0).getTime();

// En lenke slik widgeten skriver den: [dag, [vane, 'f' | 'l', 'time:minutt'], ...]
const ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const digits = (n, size) => (size ? digits(Math.floor(n / 62), size - 1) + ABC[n % 62] : '');
const minutes = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const link = (days, salt = 0) => `#kort${salt}${days.map(([key, ...strokes]) => `-${digits(Date.parse(key) / 864e5, 3)}${strokes.map(([id, v, time]) => code(id, salt) + digits(minutes(time) * 2 + (v === 'l' ? 1 : 0), 2)).join('')}`).join('')}`;

test('slagene fra widgeten kommer på dagens kort, med klokkeslettet de ble slått', () => {
  const { state, fresh } = receive(withHabits(3), link([[START, ['a', 'f', '7:12'], ['c', 'l', '9:05']]]), START, NOW);
  const { a, b, c } = state.days[START].done;
  assert.deepEqual([a.v, a.q, clock(a.at)], ['f', null, '07:12']);
  assert.equal(b, undefined);
  assert.deepEqual([c.v, clock(c.at)], ['l', '09:05']);
  assert.deepEqual(fresh, [{ key: START, id: 'a' }, { key: START, id: 'c' }]);
  assert.equal(state.days[START].t, NOW, 'dagen er endret nå, ikke da slaget ble slått');
});

test('en lenke fra widgeten uten ark, slik den faktisk skrev den', () => {
  const { state } = receive(withHabits(3), '#kort0-5Pr1ZCw-5Pq1ZDw1aOD1bm4', day(1), NOW + 864e5);
  const hits = (key) => Object.entries(state.days[key].done).map(([id, { v, at }]) => [id, v, clock(at)]);
  assert.deepEqual(hits(START), [['a', 'f', '07:12'], ['b', 'l', '12:30'], ['c', 'f', '00:50']]);
  assert.deepEqual(hits(day(1)), [['a', 'f', '06:41']]);
});

test('et slag etter midnatt hører til kvelden før', () => {
  const { state } = receive(withHabits(1), link([[START, ['a', 'f', '25:20']]]), START, NOW);
  const { at } = state.days[START].done.a;
  assert.equal(new Date(at).getDate(), 5);
  assert.equal(clock(at), '01:20');
});

test('slagene spilles i den rekkefølgen de ble slått', () => {
  const { fresh } = receive(withHabits(3), link([[START, ['a', 'f', '12:00'], ['b', 'f', '8:00'], ['c', 'f', '9:30']]]), START, NOW);
  assert.deepEqual(fresh.map((s) => s.id), ['b', 'c', 'a']);
});

test('samme lenke to ganger gir samme kort', () => {
  const hash = link([[START, ['a', 'f', '7:12']]]), once = receive(withHabits(2), hash, START, NOW), twice = receive(once.state, hash, START, NOW + 1);
  assert.equal(twice.state, once.state);
  assert.deepEqual(twice.fresh, []);
});

test('et slag som er slått i appen, blir stående', () => {
  const s = A.strike(withHabits(2), START, 'a', { v: 'f', q: 0.9 }, NOW);
  const { state } = receive(s, link([[START, ['a', 'l', '7:12'], ['b', 'f', '8:00']]]), START, NOW);
  assert.deepEqual(state.days[START].done.a, { v: 'f', q: 0.9, at: NOW });
  assert.equal(state.days[START].done.b.v, 'f');
});

test('et slag som er angret etterpå, kommer ikke tilbake med en gammel lenke', () => {
  const hash = link([[START, ['a', 'f', '7:12']]]), s = A.unstrike(receive(withHabits(2), hash, START, NOW).state, START, 'a', NOW + 1);
  assert.equal(receive(s, hash, START, NOW + 2).state, s);
  const again = receive(s, link([[START, ['a', 'f', '19:00']]]), START, NOW + 3e6);
  assert.equal(again.fresh.length, 1, 'men et nytt slag etter angringen teller');
});

test('slag fra i går føres på gårsdagens kort og er med i morgenrapporten', () => {
  let s = A.open(A.markSeen(play(withHabits(3), 'f--'), START), day(1));
  ({ state: s } = receive(s, link([[day(1), ['b', 'f', '7:00']], [START, ['b', 'f', '20:00'], ['c', 'f', '21:00']]]), day(1), NOW + 864e5));
  assert.equal(dayView(s, START).complete, true);
  assert.equal(morning(s, day(1)).played.score, 0);
  assert.deepEqual(dayView(s, day(1)).strokes.map((x) => x.id), ['b']);
});

test('et signert kort står urørt', () => {
  const s = A.signCard(play(withHabits(2), 'f-', '--'), 0, [], START, 1), got = receive(s, link([[START, ['b', 'f', '9:00']]]), day(1), NOW);
  assert.equal(got.state, s);
  assert.deepEqual(got.fresh, [], 'og ballen flyr ikke for et slag som ikke ble ført');
});

test('dager som ikke har vært, og dager før start, får ingen slag', () => {
  const s = withHabits(2);
  assert.equal(receive(s, link([[day(1), ['a', 'f', '9:00']]]), START, NOW).state, s);
  assert.equal(receive(s, link([[day(-1), ['a', 'f', '9:00']]]), START, NOW).state, s);
});

test('et slag på en vane utenfor dagens plan teller, så lenge den er i bagen', () => {
  const some = withHabits(3, { c: { days: 0 } });
  assert.deepEqual(dayView(receive(some, link([[START, ['c', 'f', '9:00']]]), START, NOW).state, START).planned, ['a', 'b', 'c']);
  const many = withHabits(7, { g: { days: 0 } });
  assert.equal(dayView(receive(many, link([[START, ['g', 'f', '9:00']]]), START, NOW).state, START).planned.length, 7);
  const out = withHabits(3, { c: { to: START } });
  assert.equal(receive(out, link([[START, ['c', 'f', '9:00']]]), START, NOW).state, out, 'og aldri når den er tatt ut av bagen');
});

test('har to vaner samme kode, er det den på planen som mentes', () => {
  const names = Array.from({ length: 400 }, (_, i) => `h${i.toString(36)}`), seen = {};
  const twin = names.find((id) => { const c = code(id, 0); if (seen[c]) return true; seen[c] = id; return false; }), first = seen[code(twin, 0)];
  const s = withHabits(2);
  s.habits = { [first]: { ...s.habits.a, id: first, days: 0 }, [twin]: { ...s.habits.b, id: twin } };
  assert.deepEqual(receive(s, link([[START, [twin, 'f', '9:00']]]), START, NOW).fresh, [{ key: START, id: twin }]);
  assert.notEqual(code(first, 1), code(twin, 1), 'og widgeten kan velge et annet tall så kodene skiller seg');
});

test('andre lenker og ukjente vaner endrer ingenting', () => {
  const s = withHabits(2);
  for (const hash of ['', '#', '#kort', '#kort0', '#kort0-', '#kort0-abc', '#kort0-abc12', '#settings', link([[START, ['zz', 'f', '9:00']]]), `${link([[START, ['a', 'f', '9:00']]])}!`]) {
    const got = receive(s, hash, START, NOW);
    assert.equal(got.state, s, hash);
    assert.deepEqual(got.fresh, [], hash);
  }
});

test('caddien sier hvor mange slag som kom inn', () => {
  assert.equal(fromWidget(1), 'Ett slag fra widgeten');
  assert.equal(fromWidget(3), 'Tre slag fra widgeten');
});
