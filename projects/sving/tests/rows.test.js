import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/core/actions.js';
import { addDays } from '../js/core/dates.js';
import { ourRow, read, takeIn } from '../js/core/rows.js';
import { play, START, withHabits } from './helpers.js';

const day = (n) => addDays(START, n);
const at = (h, m = 0, n = 0) => new Date(2027, 0, 4 + n, h, m).getTime();
const NOW = at(18);
const ours = (state, today = START) => JSON.parse(ourRow(state, today));
const theirs = (ticks) => JSON.stringify({ v: 1, ticks });

// ---------- Det Sving skriver ----------

test('Sving skriver bagen i den rekkefølgen vanene står, med det widgeten trenger og ikke mer', () => {
  const s = withHabits(3, { a: { order: 5, cue: 'kaffen' }, c: { slot: 2, days: 31, color: 'gul' } });
  const { v, bag } = ours(s);
  assert.equal(v, 1);
  assert.deepEqual(bag.map((h) => h.id), ['b', 'a', 'c']);
  assert.deepEqual(bag[1], { id: 'a', name: 'A', cue: 'kaffen', lay: 'liten a', slot: 0, days: 127, color: 'white', from: START });
  assert.deepEqual([bag[2].slot, bag[2].days, bag[2].color], [2, 31, 'gul']);
});

test('notater, vannhinder, grunnen din og handicapet kommer aldri i arket', () => {
  let s = A.setNote(play(withHabits(2), 'f-'), START, 'HEMMELIG notat', 5);
  s = A.setSettings(A.addWater(s, START, 'HEMMELIG vann', 'HEMMELIG linje', 6), { why: 'HEMMELIG grunn', golf: 123 }, 7);
  const text = ourRow(s, START);
  assert.doesNotMatch(text, /HEMMELIG/);
  assert.deepEqual(Object.keys(JSON.parse(text)), ['v', 'bag', 'plan', 'done']);
});

test('dagens plan følger med, også det som er lagt til bare i dag', () => {
  const s = A.addToday(withHabits(3, { c: { days: 0 } }), START, 'c', 5);
  assert.deepEqual(ours(s).plan, { [START]: ['a', 'b', 'c'] });
});

test('en vane som er lagt vekk, er ute av bagen, men står der så lenge den er på dagens plan', () => {
  let s = A.open(withHabits(3), START);
  s = A.strike(s, START, 'b', { v: 'f' }, 10);
  s = A.archiveHabit(A.archiveHabit(s, 'b', START, 11), 'c', START, 12);
  const { bag, plan } = ours(s);
  assert.deepEqual(plan[START], ['a', 'b'], 'slaget som er slått, blir på planen');
  assert.deepEqual(bag.map((h) => [h.id, h.days]), [['a', 127], ['b', 0]], 'og vanen kan tegnes i dag, men hører ikke til noen dag framover');
});

test('slagene fra den siste uka følger med, og det som er angret', () => {
  let s = play(withHabits(2), 'fl', '', '', '', '', '', '', 'f-');
  s.days[START].done.a.at = 100;
  s = A.unstrike(A.strike(s, day(7), 'b', { v: 'l' }, 700), day(7), 'b', 800);
  const { done } = ours(s, day(7));
  assert.deepEqual(done, { [day(7)]: { a: ['f', 0], b: ['', 800] } }, 'dagen for en uke siden er ute');
  assert.deepEqual(ours(s, day(6)).done, { [START]: { a: ['f', 100], b: ['l', 0] } });
});

test('to enheter med det samme innholdet skriver den samme teksten', () => {
  const a = A.strike(A.strike(withHabits(2), START, 'a', { v: 'f' }, 10), START, 'b', { v: 'l' }, 20);
  const b = A.strike(A.strike(withHabits(2), START, 'b', { v: 'l' }, 20), START, 'a', { v: 'f' }, 10);
  b.habits = { b: b.habits.b, a: b.habits.a };
  assert.equal(ourRow(a, START), ourRow(b, START));
});

test('lange tekster kortes, så raden alltid får plass i én celle', () => {
  const long = 'æ'.repeat(400), over = Object.fromEntries('abcdefghijklmn'.split('').map((id) => [id, { name: long, cue: long, lay: long }]));
  const text = ourRow(play(withHabits(14, over), ...Array(7).fill('f'.repeat(14))), day(6));
  assert.ok(text.length < 25000, String(text.length));
  assert.equal(JSON.parse(text).bag[0].name.length, 120, 'det lengste som kan skrives i appen, kuttes ikke');
});

// ---------- Det Sving leser ----------

test('leser de to radene, og et tomt ark er to tomme rader', () => {
  assert.deepEqual(read({ range: 'x', values: [['Fra Sving', '{"v":1}'], ['Fra widgeten', '{"v":1,"ticks":{}}']] }), { ours: '{"v":1}', theirs: '{"v":1,"ticks":{}}' });
  assert.deepEqual(read({ range: 'x', values: [['Fra Sving', '{"v":1}']] }), { ours: '{"v":1}', theirs: '' });
  assert.deepEqual(read({ range: 'x', values: [[], ['Fra widgeten', '{}']] }), { ours: '', theirs: '{}' });
  assert.deepEqual(read({ range: 'x' }), { ours: '', theirs: '' });
});

test('et ark som er i bruk til noe annet, blir ikke rørt', () => {
  for (const values of [[['Budsjett', '2027']], [['', 'noe']], [['Fra Sving', '{}'], ['Mat', '400']], [['Fra Sving', 'mitt eget']]]) assert.throws(() => read({ range: 'x', values }), { code: 'taken' });
});

test('et svar i en annen form er en feil, ikke et tomt ark', () => {
  for (const odd of [null, undefined, 'tekst', 7, [], { error: 'nei' }, { range: 'x', values: 'tekst' }]) assert.throws(() => read(odd), { code: 'odd' });
});

// ---------- Slagene fra widgeten ----------

test('et slag fra widgeten kommer på kortet med tiden det ble slått', () => {
  const { state, fresh } = takeIn(withHabits(3), theirs({ [START]: { c: ['l', at(9, 5)], a: ['f', at(7, 12)] } }), START, NOW);
  assert.deepEqual(state.days[START].done, { a: { v: 'f', q: null, at: at(7, 12) }, c: { v: 'l', q: null, at: at(9, 5) } });
  assert.deepEqual(fresh, [{ key: START, id: 'a' }, { key: START, id: 'c' }], 'i den rekkefølgen de ble slått');
  assert.equal(state.days[START].t, NOW, 'dagen er endret nå, ikke da slaget ble slått');
});

test('den samme raden en gang til endrer ingenting', () => {
  const text = theirs({ [START]: { a: ['f', at(7)], b: ['', at(8)] } }), once = takeIn(withHabits(2), text, START, NOW), twice = takeIn(once.state, text, START, NOW + 1);
  assert.equal(twice.state, once.state);
  assert.deepEqual(twice.fresh, []);
});

test('det samme slaget slått begge steder: appens blir stående, med treffet det fikk', () => {
  const s = A.strike(withHabits(1), START, 'a', { v: 'f', q: 0.9 }, at(7));
  assert.equal(takeIn(s, theirs({ [START]: { a: ['f', at(8)] } }), START, NOW).state, s);
});

test('blir et slag rettet på widgeten, teller det siste, og ballen flyr ikke på nytt', () => {
  const s = A.strike(withHabits(1), START, 'a', { v: 'f', q: 0.9 }, at(7));
  const later = takeIn(s, theirs({ [START]: { a: ['l', at(8)] } }), START, NOW);
  assert.deepEqual(later.state.days[START].done.a, { v: 'l', q: null, at: at(8) });
  assert.deepEqual(later.fresh, []);
  assert.equal(takeIn(s, theirs({ [START]: { a: ['l', at(6)] } }), START, NOW).state, s, 'men ikke hvis appen var sist ute');
});

test('et slag som er angret på widgeten, forsvinner fra kortet og kommer ikke tilbake fra en annen enhet', () => {
  const s = A.setNote(A.strike(withHabits(1), START, 'a', { v: 'f' }, at(7)), START, 'notat', at(12));
  const { state, fresh } = takeIn(s, theirs({ [START]: { a: ['', at(8)] } }), START, NOW);
  assert.equal(state.days[START].done.a, undefined);
  assert.equal(state.days[START].undone.a, at(8), 'angret da det ble angret');
  assert.equal(state.days[START].t, NOW, 'dagen er ikke blitt eldre av det');
  assert.deepEqual(fresh, []);
  assert.equal(takeIn(s, theirs({ [START]: { a: ['', at(6)] } }), START, NOW).state, s, 'en angring fra før slaget gjelder ikke');
});

test('det som er angret i appen etterpå, kommer ikke tilbake', () => {
  const text = theirs({ [START]: { a: ['f', at(7)] } }), s = A.unstrike(takeIn(withHabits(1), text, START, NOW).state, START, 'a', NOW + 1);
  assert.equal(takeIn(s, text, START, NOW + 2).state, s);
  assert.equal(takeIn(s, theirs({ [START]: { a: ['f', NOW + 3] } }), START, NOW + 4).fresh.length, 1, 'men et nytt slag etter angringen teller');
});

test('slag fra i går føres på gårsdagens kort, men ikke på dager som ikke har vært eller var før start', () => {
  const ticks = { [day(-1)]: { a: ['f', at(7, 0, -1)] }, [START]: { a: ['f', at(21)] }, [day(2)]: { a: ['f', at(7, 0, 1)] }, tull: { a: ['f', at(7)] } };
  const { state, fresh } = takeIn(withHabits(1), theirs(ticks), day(1), at(8, 0, 1));
  assert.deepEqual(Object.keys(state.days), [START]);
  assert.deepEqual(fresh, [{ key: START, id: 'a' }]);
});

test('bare vaner som er i bagen eller på dagens plan, får slag', () => {
  let s = A.archiveHabit(A.open(withHabits(2), START), 'b', day(1), 5);
  s = A.open(s, day(1));
  const both = takeIn(s, theirs({ [START]: { b: ['f', at(20)], ukjent: ['f', at(20)] }, [day(1)]: { b: ['f', at(7, 0, 1)] } }), day(1), at(8, 0, 1));
  assert.deepEqual(both.fresh, [{ key: START, id: 'b' }], 'b var på planen den første dagen, men er lagt vekk nå');
});

test('et levert kort står urørt', () => {
  const s = A.signCard(play(withHabits(2), 'f-', '--'), 0, [], START, 1);
  assert.equal(takeIn(s, theirs({ [START]: { a: ['', at(20)], b: ['f', at(20)] } }), day(1), at(8, 0, 1)).state, s);
});

test('tekst som ikke er slag, blir oversett', () => {
  const s = withHabits(1), odd = ['', 'tull', '[]', 'null', '7', '{}', theirs(null), theirs([]), theirs({ [START]: null }), theirs({ [START]: { a: 'f' } }), theirs({ [START]: { a: ['x', 5] } }), theirs({ [START]: { a: ['f', 'nå'] } }), theirs({ [START]: { a: ['f'] } })];
  for (const text of odd) assert.equal(takeIn(s, text, START, NOW).state, s, text);
});

test('et slag fra en klokke som går foran, venter til tiden er inne', () => {
  const s = withHabits(1), text = theirs({ [START]: { a: ['f', NOW + 5000] } });
  assert.equal(takeIn(s, text, START, NOW).state, s);
  assert.equal(takeIn(s, text, START, NOW + 6000).fresh.length, 1);
});

test('når widgeten slo sist', () => {
  assert.equal(takeIn(withHabits(1), theirs({ [day(-1)]: { a: ['f', 50] }, [START]: { a: ['', 90], b: ['f', 70] } }), START, NOW).last, 90);
  assert.equal(takeIn(withHabits(1), '', START, NOW).last, null);
});
