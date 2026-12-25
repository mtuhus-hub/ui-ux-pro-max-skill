import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/core/store.js';
import { strike, setNote } from '../js/core/actions.js';
import { toDocs } from '../js/core/sync.js';
import { START, withHabits } from './helpers.js';

const settle = (ms = 30) => new Promise((done) => setTimeout(done, ms));

function disk(text = null) {
  return { text, read() { return this.text; }, write(s) { this.text = s; } };
}

// En samling som oppfører seg som lagringstjenesten: hele dokumenter, ett skriv om gangen, varsler ved endring.
function cloud(docs = {}, { slow = 1, fail = [] } = {}) {
  const c = {
    docs: structuredClone(docs), writes: [], busy: new Set(), listeners: new Set(), fail,
    snap(fromCache = false) {
      return { metadata: { fromCache, hasPendingWrites: false }, docs: Object.entries(c.docs).map(([id, d]) => ({ id, exists: true, data: () => Object.freeze(structuredClone(d)) })) };
    },
    emit(fromCache) { for (const l of c.listeners) l.next(c.snap(fromCache)); },
    onSnapshot(next, error) { const l = { next, error }; c.listeners.add(l); return () => c.listeners.delete(l); },
    doc: (id) => ({
      async set(data) {
        assert.ok(!c.busy.has(id), `to skriv samtidig til ${id}`);
        c.busy.add(id);
        await settle(slow);
        c.busy.delete(id);
        const error = c.fail.shift();
        if (error) throw { code: error, message: error };
        c.docs[id] = structuredClone(data);
        c.writes.push(id);
        c.emit(false);
      },
    }),
  };
  return c;
}

const make = (over = {}) => createStore({ local: disk(), today: START, wait: 2, retry: 5, ...over });

test('husker det du gjorde til neste gang', () => {
  const local = disk();
  const a = make({ local });
  a.set(withHabits(3));
  a.update((s) => strike(s, START, 'a', { v: 'f', q: 0.9 }, 5));
  const b = make({ local });
  assert.deepEqual(b.get(), a.get());
  assert.ok(b.known);
});

test('ny bruker og ødelagt lagring gir begge en tom start', () => {
  assert.equal(make().known, false);
  const broken = make({ local: disk('{"v":1,') });
  assert.equal(broken.known, false);
  assert.equal(broken.get().start, START);
});

test('tåler at lagringen er stengt', () => {
  const shut = { read() { throw new Error('nei'); }, write() { throw new Error('nei'); } };
  const s = make({ local: shut });
  s.set(withHabits(2));
  assert.equal(Object.keys(s.get().habits).length, 2);
});

test('sier fra bare når noe er endret', () => {
  const s = make();
  let n = 0;
  s.subscribe(() => n++);
  s.set(withHabits(2));
  s.update((x) => x);
  assert.equal(n, 1);
});

test('skriver ikke noe før skyen har svart ordentlig', async () => {
  const s = make(), c = cloud();
  s.set(withHabits(2));
  s.connect(c);
  c.emit(true);
  await settle();
  assert.deepEqual(c.writes, []);
  c.emit(false);
  await settle();
  assert.deepEqual([...c.writes].sort(), ['bag', 'main']);
  assert.deepEqual(c.docs.bag, toDocs(s.get()).bag);
});

test('en som ikke har begynt, lager ingenting i skyen', async () => {
  const s = make(), c = cloud();
  s.connect(c);
  c.emit(false);
  await settle();
  assert.deepEqual(c.writes, []);
});

test('henter det som ligger i skyen til en ny enhet', async () => {
  const there = strike(withHabits(3), START, 'b', { v: 'l', q: null }, 9);
  const s = make(), c = cloud(toDocs(there));
  const ready = s.connect(c);
  c.emit(false);
  assert.equal(await ready, true);
  assert.equal(s.get().days[START].done.b.v, 'l');
  assert.ok(s.known);
  await settle();
  assert.deepEqual(c.writes, [], 'det som er likt, skrives ikke på nytt');
});

test('to enheter ender opp med det samme', async () => {
  const base = withHabits(3), c = cloud(toDocs(base));
  const a = make(), b = make();
  a.connect(c); b.connect(c);
  c.emit(false);
  a.update((s) => strike(s, START, 'a', { v: 'f', q: 1 }, 10));
  b.update((s) => strike(s, START, 'b', { v: 'l', q: null }, 11));
  await settle(80);
  assert.deepEqual(Object.keys(a.get().days[START].done).sort(), ['a', 'b']);
  assert.deepEqual(a.get(), b.get());
});

test('et slag skriver bare måneden det hører til', async () => {
  const base = withHabits(3), c = cloud(toDocs(base)), s = make();
  s.connect(c);
  c.emit(false);
  s.update((x) => strike(x, START, 'a', { v: 'f', q: 1 }, 10));
  await settle();
  assert.deepEqual(c.writes, ['days-2027-01']);
});

test('flere endringer mens et skriv er i gang blir ett nytt skriv etterpå', async () => {
  const c = cloud(toDocs(withHabits(3)), { slow: 15 }), s = make();
  s.connect(c);
  c.emit(false);
  s.update((x) => strike(x, START, 'a', { v: 'f', q: 1 }, 10));
  await settle(8);
  s.update((x) => strike(x, START, 'b', { v: 'f', q: 1 }, 11));
  s.update((x) => setNote(x, START, 'Bra dag', 12));
  await settle(90);
  assert.equal(c.writes.length, 2);
  assert.equal(c.docs['days-2027-01'].days[START].note, 'Bra dag');
  assert.deepEqual(Object.keys(c.docs['days-2027-01'].days[START].done).sort(), ['a', 'b']);
});

test('prøver igjen når nettet hikker, og gir seg når tilgangen er borte', async () => {
  const c = cloud(toDocs(withHabits(2)), { fail: ['unavailable'] }), s = make();
  s.connect(c);
  c.emit(false);
  s.update((x) => strike(x, START, 'a', { v: 'f', q: 1 }, 10));
  await settle(60);
  assert.deepEqual(c.writes, ['days-2027-01']);
  assert.equal(s.status, 'synced');
  c.fail.push('revoked');
  s.update((x) => strike(x, START, 'b', { v: 'f', q: 1 }, 11));
  await settle(60);
  assert.equal(s.status, 'local');
  assert.equal(s.get().days[START].done.b.v, 'f', 'slaget ligger der fortsatt');
});

test('en ødelagt sky får ikke ødelegge det du har', async () => {
  const s = make(), c = cloud({ main: { v: 1, start: 'tull' }, bag: { habits: 7 } });
  s.set(withHabits(2));
  s.connect(c);
  c.emit(false);
  await settle();
  assert.equal(Object.keys(s.get().habits).length, 2);
  assert.deepEqual(c.docs.bag, toDocs(s.get()).bag);
});

test('nullstilling og gjenoppretting vinner over det som lå i skyen', async () => {
  const s = make(), c = cloud(toDocs(withHabits(4)));
  s.connect(c);
  c.emit(false);
  const backup = withHabits(1);
  s.replace(backup);
  await settle(60);
  assert.deepEqual(Object.keys(s.get().habits), ['a']);
  assert.deepEqual(Object.keys(c.docs.bag.habits), ['a']);
  c.emit(false);
  await settle();
  assert.deepEqual(Object.keys(s.get().habits), ['a']);
});

test('en gammel utgave av appen skriver ikke over det en nyere har lagret', async () => {
  const newer = toDocs(strike(withHabits(3), START, 'a', { v: 'f' }, 50));
  newer.main.v = 99;
  const c = cloud(newer), s = make();
  s.set(withHabits(1));
  s.connect(c);
  c.emit(false);
  await settle();
  s.update((x) => setNote(x, START, 'nytt', 90));
  await settle();
  assert.deepEqual(c.writes, []);
  assert.equal(c.docs.main.v, 99);
});

// ---------- Arket som deles med widgeten ----------

const SHEET = 'ark_'.padEnd(44, 'x');

test('hvilket ark widgeten deler, følger med til alle enhetene', async () => {
  const c = cloud(toDocs(withHabits(2))), a = make(), b = make();
  a.connect(c); b.connect(c);
  c.emit(false);
  assert.equal(a.link, null);
  let told = 0;
  b.subscribe(() => told++);
  a.share({ sheet: SHEET }, 100);
  await settle(60);
  assert.deepEqual([a.link, b.link], [{ sheet: SHEET, off: false }, { sheet: SHEET, off: false }]);
  assert.deepEqual(c.writes, ['link'], 'og bare det dokumentet skrives');
  assert.ok(told > 0, 'den andre enheten får vite det');
});

test('koblingen skrus av og på uten at arket glemmes, og det siste valget vinner', async () => {
  const c = cloud({ ...toDocs(withHabits(2)), link: { sheet: SHEET, t: 50 } }), a = make();
  a.connect(c);
  c.emit(false);
  assert.deepEqual(a.link, { sheet: SHEET, off: false });
  a.share({ off: true }, 60);
  await settle();
  assert.deepEqual(c.docs.link, { sheet: SHEET, off: true, t: 60 });
  c.docs.link = { sheet: SHEET, off: false, t: 55 };
  c.emit(false);
  assert.equal(a.link.off, true, 'det som er eldre, teller ikke');
});

test('å begynne på nytt rører ikke koblingen, og arket kommer ikke med i sikkerhetskopien', async () => {
  const c = cloud({ ...toDocs(withHabits(2)), link: { sheet: SHEET, t: 50 } }), a = make();
  a.connect(c);
  c.emit(false);
  a.replace(withHabits(1));
  await settle(60);
  assert.deepEqual(a.link, { sheet: SHEET, off: false });
  assert.deepEqual(c.docs.link, { sheet: SHEET, t: 50 });
  assert.doesNotMatch(JSON.stringify(a.get()), /ark_/);
});

test('et ark alene får ikke appen til å lagre en tom bag', async () => {
  const c = cloud({ link: { sheet: SHEET, t: 50 } }), a = make();
  a.connect(c);
  c.emit(false);
  await settle();
  assert.deepEqual(c.writes, []);
  assert.deepEqual(a.link, { sheet: SHEET, off: false });
});

test('noe annet enn et ark i dokumentet er ingen kobling', async () => {
  for (const link of [{ sheet: 7, t: 1 }, { sheet: 'kort', t: 1 }, { sheet: `${SHEET}/edit`, t: 1 }, {}]) {
    const c = cloud({ ...toDocs(withHabits(1)), link }), a = make();
    a.connect(c);
    c.emit(false);
    assert.equal(a.link, null, JSON.stringify(link));
  }
});
