import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/core/actions.js';
import { addDays } from '../js/core/dates.js';
import { createLink } from '../js/core/link.js';
import { ourRow } from '../js/core/rows.js';
import { createStore } from '../js/core/store.js';
import { START, withHabits } from './helpers.js';

const settle = (ms = 30) => new Promise((done) => setTimeout(done, ms));
const ID = 'ark_'.padEnd(44, 'x'), NOW = new Date(2027, 0, 4, 18, 0).getTime();
const ticks = (strokes, key = START) => JSON.stringify({ v: 1, ticks: { [key]: strokes } });

// Et regneark som svarer slik Google gjør: tomme celler og rader på slutten er ikke med.
function sheet({ ours = '', theirs = '', cells, slow = 1 } = {}) {
  const s = {
    cells: cells ?? [ours ? ['Fra Sving', ours] : ['', ''], theirs ? ['Fra widgeten', theirs] : ['', '']],
    calls: [], fail: [], open: 0,
    get reads() { return s.calls.filter(([tool]) => tool === 'get_values').length; },
    get writes() { return s.calls.filter(([tool]) => tool === 'update_values').map(([, input]) => input); },
    async call(tool, input) {
      assert.equal(s.open, 0, 'to kall samtidig');
      s.open++;
      s.calls.push([tool, input]);
      await settle(slow);
      s.open--;
      const error = s.fail.shift();
      if (error) throw typeof error === 'string' ? { code: error, message: error } : error;
      if (tool === 'update_values') { const [[a, b]] = input.values; s.cells[input.range === 'A1:B1' ? 0 : 1] = [a, b]; return { updatedCells: 2 }; }
      const rows = s.cells.map((row) => row.slice(0, row[1] ? 2 : row[0] ? 1 : 0));
      while (rows.length && !rows.at(-1).length) rows.pop();
      return { range: `'Ark 1'!${input.range}`, ...(rows.length && { values: rows }) };
    },
  };
  return s;
}

function make(arc, { state = withHabits(2), linked = true, ...over } = {}) {
  const store = createStore({ local: { read: () => JSON.stringify(state), write() {} }, today: START });
  if (linked) store.share({ sheet: ID }, 1);
  const link = createLink({ store, call: arc.call, wait: 2, every: 1e6, now: () => NOW, ...over });
  links.push(link);
  return { store, link };
}

const links = [];
after(() => links.forEach((l) => l.rest()));

const hit = (id, v = 'f', at = NOW - 1000) => (s) => A.strike(s, START, id, { v, q: 0.8, at }, at);

test('uten et ark gjør koblingen ingenting', async () => {
  const arc = sheet(), { store, link } = make(arc, { linked: false });
  await link.wake();
  store.update(hit('a'));
  await settle();
  assert.deepEqual(arc.calls, []);
  assert.equal(link.view.on, false);
});

test('leser arket og skriver raden sin første gang', async () => {
  const arc = sheet(), { store, link } = make(arc);
  assert.equal(link.view.on, true);
  await link.wake();
  assert.deepEqual(arc.calls[0], ['get_values', { spreadsheetId: ID, range: 'A1:B2' }]);
  assert.deepEqual(arc.writes, [{ spreadsheetId: ID, range: 'A1:B1', values: [['Fra Sving', ourRow(store.get(), START)]] }]);
  assert.deepEqual([link.view.at, link.view.last, link.view.fault, link.view.busy], [NOW, null, null, false]);
});

test('står det riktige der fra før, skrives det ikke på nytt', async () => {
  const arc = sheet({ ours: ourRow(withHabits(2), START) }), { link } = make(arc);
  await link.wake();
  assert.deepEqual([arc.reads, arc.writes.length], [1, 0]);
});

test('slagene fra widgeten kommer på kortet, og hentes ut én gang', async () => {
  const arc = sheet({ theirs: ticks({ b: ['l', NOW - 60000] }) }), { store, link } = make(arc);
  await link.wake();
  assert.equal(store.get().days[START].done.b.v, 'l');
  assert.equal(link.view.last, NOW - 60000);
  assert.deepEqual(link.take(), [{ key: START, id: 'b' }]);
  assert.deepEqual(link.take(), []);
  assert.equal(arc.writes.length, 1);
  assert.deepEqual(JSON.parse(arc.cells[0][1]).done[START].b, ['l', NOW - 60000], 'og raden vår sier at de er mottatt');
});

test('flere endringer på kort tid blir til ett skriv, og et notat til ingen', async () => {
  const arc = sheet(), { store, link } = make(arc, { wait: 8 });
  await link.wake();
  store.update(hit('a'));
  store.update(hit('b'));
  await settle(40);
  assert.equal(arc.writes.length, 2, 'det første og ett til');
  assert.deepEqual(Object.keys(JSON.parse(arc.cells[0][1]).done[START]), ['a', 'b']);
  store.update((s) => A.setNote(s, START, 'bra dag', NOW));
  await settle(40);
  assert.equal(arc.writes.length, 2);
  assert.equal(arc.reads, 1, 'og arket leses ikke for hver endring');
});

test('en endring mens et skriv er i gang, kommer med rett etterpå', async () => {
  const arc = sheet({ slow: 12 }), { store, link } = make(arc);
  await link.wake();
  store.update(hit('a'));
  await settle(8);
  store.update(hit('b'));
  await settle(60);
  assert.deepEqual(Object.keys(JSON.parse(arc.cells[0][1]).done[START]), ['a', 'b']);
});

test('det som venter, skrives med en gang siden legges bort', async () => {
  const arc = sheet(), { store, link } = make(arc, { wait: 1e6 });
  await link.wake();
  store.update(hit('a'));
  link.rest();
  await settle();
  assert.equal(arc.writes.length, 2);
  link.rest();
  await settle();
  assert.equal(arc.writes.length, 2, 'og ikke en gang til når ingenting venter');
});

test('leser hvert minutt så lenge siden er framme, og ellers ikke', async () => {
  const arc = sheet(), { store, link } = make(arc, { every: 10 });
  await link.wake();
  arc.cells[1] = ['Fra widgeten', ticks({ a: ['f', NOW - 5] })];
  await settle(40);
  assert.equal(store.get().days[START].done.a.v, 'f');
  link.rest();
  await settle(15);
  const before = arc.reads;
  await settle(40);
  assert.equal(arc.reads, before);
  await link.wake();
  assert.equal(arc.reads, before + 1);
});

test('to enheter som er uenige, skriver ikke over hverandre i det uendelige', async () => {
  const arc = sheet(), a = make(arc, { every: 8 }), b = make(arc, { every: 8, state: withHabits(3) });
  await a.link.wake();
  await b.link.wake();
  const n = arc.writes.length;
  const turn = async () => { await a.link.look(); await b.link.look(); };
  a.link.rest(); b.link.rest();
  await settle();
  for (let i = 0; i < 4; i++) await turn();
  assert.equal(arc.writes.length, n);
  a.store.update(hit('a'));
  await settle();
  assert.equal(arc.writes.length, n + 1, 'men den som endrer noe, skriver det');
});

test('skrus koblingen av, stopper alt, og på igjen henter det som har kommet', async () => {
  const arc = sheet(), { store, link } = make(arc, { every: 8 });
  await link.wake();
  store.share({ off: true });
  await settle();
  const n = arc.calls.length;
  arc.cells[1] = ['Fra widgeten', ticks({ a: ['f', NOW - 5] })];
  store.update(hit('b'));
  await settle(40);
  assert.equal(arc.calls.length, n);
  assert.deepEqual([link.view.on, link.view.at, link.view.fault], [false, null, null]);
  store.share({ off: false });
  await settle(40);
  assert.equal(store.get().days[START].done.a.v, 'f');
  link.rest();
});

test('tas siden fram igjen, rettes raden selv om det var en annen enhet som skrev sist', async () => {
  const arc = sheet(), { store, link } = make(arc);
  await link.wake();
  arc.cells[0] = ['Fra Sving', ourRow(withHabits(5), START)];
  await link.look();
  assert.equal(arc.writes.length, 1);
  await link.wake();
  assert.equal(arc.cells[0][1], ourRow(store.get(), START));
});

test('skrus koblingen av mens arket leses, blir ingenting av det tatt inn eller skrevet', async () => {
  const arc = sheet({ slow: 10, theirs: ticks({ a: ['f', NOW - 5] }) }), { store, link } = make(arc), done = link.wake();
  await settle(4);
  store.share({ off: true });
  await done;
  await settle();
  assert.equal(store.get().days[START]?.done.a, undefined);
  assert.deepEqual([arc.writes.length, link.view.at, link.view.fault, link.view.busy], [0, null, null, false]);
});

test('et ark som blir kjent etter at siden er åpnet, tas i bruk med en gang', async () => {
  const arc = sheet(), { store, link } = make(arc, { linked: false });
  await link.wake();
  store.share({ sheet: ID });
  await settle();
  assert.deepEqual([arc.reads, arc.writes.length, link.view.on], [1, 1, true]);
});

// ---------- Når noe er galt ----------

test('et ark i bruk til noe annet blir aldri skrevet i', async () => {
  const arc = sheet({ cells: [['Budsjett', '2027'], ['Mat', '400']] }), { store, link } = make(arc);
  await link.wake();
  store.update(hit('a'));
  await settle();
  link.rest();
  await settle();
  assert.deepEqual(arc.writes, []);
  assert.deepEqual(link.view.fault, { code: 'taken', writing: false });
});

test('kommer det noe annet i arket senere, blir det også stående', async () => {
  const arc = sheet(), { store, link } = make(arc);
  await link.wake();
  arc.cells[0] = ['Handleliste', 'melk'];
  await link.look();
  store.update(hit('a'));
  await settle();
  assert.equal(arc.writes.length, 1);
  assert.equal(arc.cells[0][0], 'Handleliste');
});

test('en feil sier hva som er galt, og er borte når det virker igjen', async () => {
  const arc = sheet(), { store, link } = make(arc);
  arc.fail.push('needs_reauth');
  await link.wake();
  assert.deepEqual(link.view.fault, { code: 'needs_reauth', writing: false });
  assert.deepEqual([arc.writes.length, link.view.at], [0, null]);
  store.update(hit('a'));
  await settle();
  assert.equal(arc.writes.length, 0, 'skriver ikke i et ark den ikke har sett');
  await link.wake();
  assert.equal(link.view.fault, null);
  assert.deepEqual(Object.keys(JSON.parse(arc.cells[0][1]).done[START]), ['a']);
});

test('feiler skrivet, prøver den igjen neste gang den leser', async () => {
  const arc = sheet(), { link } = make(arc);
  arc.fail.push(null, 'server_unavailable');
  await link.wake();
  assert.deepEqual(link.view.fault, { code: 'server_unavailable', writing: true });
  assert.equal(link.view.at, NOW, 'den fikk lest');
  await link.look();
  assert.equal(link.view.fault, null);
  assert.match(arc.cells[0][1], /^\{"v":1,"bag"/);
});

test('får den nei til å skrive, spør den ikke igjen av seg selv, men leser videre', async () => {
  const arc = sheet(), { store, link } = make(arc);
  arc.fail.push(null, 'approval_required');
  await link.wake();
  assert.deepEqual(link.view.fault, { code: 'approval_required', writing: true });
  arc.cells[1] = ['Fra widgeten', ticks({ a: ['f', NOW - 5] })];
  await link.wake();
  store.update(hit('b'));
  await settle();
  assert.equal(arc.writes.length, 1, 'bare det første forsøket');
  assert.equal(store.get().days[START].done.a.v, 'f');
  assert.equal(link.view.fault.code, 'approval_required', 'og feilen står til den er løst');
  await link.retry();
  assert.equal(link.view.fault, null);
  assert.equal(arc.writes.length, 2);
});

test('får den nei til alt, er den stille til noen trykker på knappen', async () => {
  for (const code of ['consent_required', 'not_granted', 'not_in_manifest', 'absent', 'blocked_by_policy', 'held_export']) {
    const arc = sheet(), { store, link } = make(arc, { every: 8 });
    arc.fail.push(code);
    await link.wake();
    await link.wake();
    store.update(hit('a'));
    await settle();
    assert.equal(arc.calls.length, 1, code);
    assert.equal(link.view.fault.code, code);
    await link.retry();
    assert.equal(link.view.fault, null);
    assert.equal(arc.writes.length, 1);
    link.rest();
  }
});

test('en feil uten kode er også bare en feil', async () => {
  const arc = sheet(), { link } = make(arc);
  arc.fail.push(new TypeError('nett'));
  await link.wake();
  assert.deepEqual(link.view.fault, { code: 'unknown', writing: false });
});

test('den som bare trenger slagene, slipper å vente på at raden er skrevet', async () => {
  const arc = sheet({ slow: 15, theirs: ticks({ a: ['f', NOW - 5] }) }), { store, link } = make(arc), done = link.wake();
  await link.heard();
  assert.equal(store.get().days[START].done.a.v, 'f');
  assert.equal(arc.cells[0][1], '');
  await done;
  assert.notEqual(arc.cells[0][1], '');
});

test('kan ikke arket leses, får den som venter vite det også', async () => {
  const arc = sheet({ slow: 5 }), { link } = make(arc);
  arc.fail.push('server_unavailable');
  link.wake();
  await link.heard();
  assert.equal(link.view.fault.code, 'server_unavailable');
});

test('mens den prøver igjen, står det fortsatt hva som var galt', async () => {
  const arc = sheet({ slow: 10 }), { link } = make(arc);
  arc.fail.push('approval_required');
  await link.wake();
  const done = link.retry();
  await settle(4);
  assert.deepEqual([link.view.busy, link.view.fault.code], [true, 'approval_required']);
  await done;
  assert.deepEqual([link.view.busy, link.view.fault], [false, null]);
});

test('sier fra når noe endrer seg, og er opptatt mens den holder på', async () => {
  const arc = sheet(), { link } = make(arc), seen = [];
  link.subscribe((v) => seen.push(v.busy));
  await link.wake();
  assert.deepEqual([seen[0], seen.at(-1)], [true, false]);
});

test('en ny dag gir en ny plan i raden, uten at noen rører noe', async () => {
  let t = NOW;
  const arc = sheet(), { link } = make(arc, { now: () => t });
  await link.wake();
  t += 12 * 36e5;
  await link.look();
  assert.deepEqual(Object.keys(JSON.parse(arc.cells[0][1]).plan), [addDays(START, 1)]);
});
