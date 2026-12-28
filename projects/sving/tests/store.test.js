import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/core/store.js';
import { strike, setNote } from '../js/core/actions.js';
import { addDays } from '../js/core/dates.js';
import { emptyState } from '../js/core/state.js';
import { toDocs } from '../js/core/sync.js';
import { START, withHabits } from './helpers.js';

const settle = (ms = 30) => new Promise((done) => setTimeout(done, ms));

// En enhet med navngitte filer. shut: den tar ikke imot noe.
function disk(text = null) {
  return {
    files: { sving: text }, shut: false,
    read(name = 'sving') { return this.files[name] ?? null; },
    write(s, name = 'sving') { if (this.shut) throw new Error('fullt'); this.files[name] = s; },
  };
}
const locked = () => Object.assign(disk(), { shut: true });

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

// ---------- Når noe ikke er lagret ----------

test('vet når det du førte ikke er lagret noe sted', () => {
  const s = make({ local: locked() });
  assert.equal(s.loose, false, 'ingenting å miste ennå');
  s.set(withHabits(2));
  assert.equal(s.loose, true);
});

test('vet allerede når appen åpnes at enheten er full, og ikke først etter et slag', () => {
  const full = (text) => make({ local: Object.assign(disk(text), { shut: true }) });
  assert.ok(full(JSON.stringify(withHabits(2))).loose);
  assert.equal(full(null).loose, false, 'den som ikke har begynt, har ikke noe å miste');
});

test('så lenge enheten tar imot, er det trygt', () => {
  const s = make();
  s.set(withHabits(2));
  assert.equal(s.loose, false);
});

test('er trygt igjen når enheten tar imot på nytt', () => {
  const local = locked(), s = make({ local });
  s.set(withHabits(2));
  local.shut = false;
  s.update((x) => strike(x, START, 'a', { v: 'f', q: 1 }, 10));
  assert.equal(s.loose, false);
  assert.deepEqual(make({ local }).get(), s.get());
});

test('prøver enheten en gang til når appen legges bort', () => {
  const local = locked(), s = make({ local });
  s.set(withHabits(2));
  local.shut = false;
  s.flush();
  assert.equal(s.loose, false);
  assert.ok(make({ local }).known);
});

test('uten plass på enheten er slaget trygt først når skyen har det', async () => {
  const s = make({ local: locked() }), c = cloud(toDocs(withHabits(2)));
  s.connect(c);
  c.emit(false);
  assert.equal(s.loose, false, 'skyen har alt');
  s.update((x) => strike(x, START, 'a', { v: 'f', q: 1 }, 10));
  assert.equal(s.loose, true, 'ikke sendt ennå');
  await settle();
  assert.equal(s.loose, false);
});

test('uten plass på enheten og uten svar fra skyen er slaget i fare til nettet er tilbake', async () => {
  const s = make({ local: locked(), retry: 20 }), c = cloud(toDocs(withHabits(2)), { fail: ['unavailable', 'unavailable'] }), heard = [];
  s.connect(c);
  c.emit(false);
  s.update((x) => strike(x, START, 'a', { v: 'f', q: 1 }, 10));
  s.subscribe(() => heard.push(s.loose));
  await settle(15);
  assert.equal(s.loose, true);
  await settle(150);
  assert.equal(s.loose, false);
  assert.equal(heard.at(-1), false, 'og de som lytter, får vite det');
});

test('uten plass på enheten og med tilgangen borte er slaget i fare', async () => {
  const s = make({ local: locked() }), c = cloud(toDocs(withHabits(2)), { fail: ['revoked'] });
  s.connect(c);
  c.emit(false);
  s.update((x) => strike(x, START, 'a', { v: 'f', q: 1 }, 10));
  await settle();
  assert.equal(s.status, 'local');
  assert.equal(s.loose, true);
});

// ---------- Det som lå her før ----------

const DAY = 864e5;
const begun = (n) => strike(withHabits(n), START, 'a', { v: 'f', q: 1 }, 5);
const bag = (state) => Object.keys(state.habits).join('');

test('det som lå her før en gjenoppretting, kan hentes tilbake', () => {
  const s = make({ local: disk() });
  s.set(begun(3));
  assert.equal(s.spare, null);
  const before = s.get(), t = Date.now();
  s.replace(withHabits(1));
  assert.deepEqual(s.spare.state, before);
  assert.ok(s.spare.at >= t && s.spare.at <= Date.now());
  s.back();
  assert.equal(bag(s.get()), 'abc');
  assert.equal(s.get().days[START].done.a.v, 'f');
  assert.equal(bag(s.spare.state), 'a', 'og veien tilbake igjen er like åpen');
});

test('kopien av det gamle ligger der også neste gang appen åpnes', () => {
  const local = disk(), s = make({ local });
  s.set(begun(3));
  s.replace(withHabits(1));
  const next = make({ local });
  assert.equal(bag(next.get()), 'a');
  assert.equal(bag(next.spare.state), 'abc');
  assert.equal(next.spare.at, s.spare.at);
});

test('en tom start etterlater ingen kopi, og tar ikke plassen til den som ligger der', () => {
  const s = make();
  s.replace(withHabits(2));
  assert.equal(s.spare, null);
  s.replace(emptyState(START));
  assert.equal(bag(s.spare.state), 'ab');
  s.replace(emptyState(START));
  assert.equal(bag(s.spare.state), 'ab');
});

test('når det gamle hentes tilbake til en tom app, ligger det ingen kopi igjen av det samme', () => {
  const local = disk(), s = make({ local });
  s.set(begun(3));
  s.replace(emptyState(START));
  s.back();
  assert.equal(bag(s.get()), 'abc');
  assert.equal(s.spare, null);
  s.back();
  assert.equal(bag(s.get()), 'abc', 'og uten en kopi skjer det ingenting');
  assert.equal(make({ local }).spare, null);
});

test('det som ligger i kalenderen på telefonen, ligger der selv om alt annet byttes ut', () => {
  const with_ = (state, filed) => ({ ...state, settings: { ...state.settings, filed } }), s = make();
  const filed = () => s.get().settings.filed;
  s.set(with_(begun(2), 'a 06:45'));
  s.replace(emptyState(START));
  assert.equal(filed(), 'a 06:45', 'etter en ny start');
  s.replace(begun(1));
  assert.equal(filed(), 'a 06:45', 'etter en kopi som ikke visste om det');
  s.replace(with_(begun(1), 'a 20:00'));
  assert.equal(filed(), 'a 06:45', 'etter en kopi som trodde noe annet');
  s.back();
  assert.equal(filed(), 'a 06:45');
  const fresh = make();
  fresh.replace(with_(begun(1), 'a 20:00'));
  assert.equal(fresh.get().settings.filed, 'a 20:00', 'en ny telefon har bare kopien å gå etter');
});

test('kopien ligger i en måned, og er så borte', () => {
  const local = disk(), s = make({ local });
  s.set(begun(3));
  s.replace(withHabits(1));
  const file = JSON.parse(local.files.before), age = (days) => { local.files.before = JSON.stringify({ ...file, at: Date.now() - days * DAY }); return make({ local }); };
  assert.equal(bag(age(29).spare.state), 'abc');
  assert.equal(age(31).spare, null);
  assert.doesNotMatch(local.files.before, /habits/, 'også fra enheten');
});

test('kopien kan slettes med det samme', () => {
  const local = disk(), s = make({ local });
  s.set(begun(3));
  s.replace(withHabits(1));
  s.forget();
  assert.equal(s.spare, null);
  assert.equal(make({ local }).spare, null);
  assert.doesNotMatch(local.files.before, /habits/);
});

test('en ødelagt kopi er ingen kopi', () => {
  for (const text of ['', '{', '7', 'null', '{"at":"i går"}', '{"at":1e13,"state":{"v":1}}']) {
    const local = disk();
    local.files.before = text;
    assert.equal(make({ local }).spare, null, text);
  }
});

test('kopien ligger i skyen før det nye tar plassen, og følger med til den andre enheten', async () => {
  const c = cloud(toDocs(begun(3))), a = make({ local: locked() }), b = make({ local: locked() });
  a.connect(c); b.connect(c);
  c.emit(false);
  a.replace(withHabits(1));
  await settle(120);
  assert.equal(c.writes[0], 'before');
  assert.equal(bag(b.get()), 'a');
  assert.equal(bag(b.spare.state), 'abc');
  assert.equal(b.spare.at, a.spare.at);
  b.back();
  await settle(120);
  assert.deepEqual([bag(a.get()), bag(a.spare.state)], ['abc', 'a']);
  assert.equal(a.get().days[START].done.a.v, 'f');
  const n = c.writes.length;
  await settle(60);
  assert.equal(c.writes.length, n, 'og så er det stille');
});

test('en ødelagt kopi i skyen er ingen kopi, og den som bare ser på, rører den ikke', async () => {
  for (const before of [{}, { at: 'i går' }, { at: 5, state: 7 }, { at: 5, state: { v: 1 } }]) {
    const c = cloud({ ...toDocs(withHabits(1)), before }), s = make();
    s.connect(c);
    c.emit(false);
    await settle();
    assert.equal(s.spare, null);
    assert.deepEqual(c.writes, []);
    assert.equal(bag(s.get()), 'a');
  }
});

test('en kopi som er for stor for skyen, blir på enheten', async () => {
  const c = cloud(toDocs(withHabits(1))), local = disk(), a = make({ local }), b = make();
  a.connect(c); b.connect(c);
  c.emit(false);
  const big = withHabits(5);
  for (let i = 0; i < 1200; i++) big.days[addDays(START, i)] = { plan: ['a'], done: {}, note: 'ord '.repeat(55), t: 1 };
  a.replace(big);
  await settle(400);
  assert.ok(a.spares);
  a.replace(withHabits(2));
  await settle(400);
  assert.equal(a.status, 'synced', 'og resten går som før');
  assert.equal(bag(a.spare.state), 'abcde');
  assert.equal(bag(b.get()), 'ab');
  assert.equal(b.spare, null);
});

test('vet på forhånd om det gamle kan tas vare på', async () => {
  assert.ok(make().spares);
  const s = make({ local: locked() }), c = cloud(toDocs(withHabits(1)));
  s.set(withHabits(1));
  assert.equal(s.spares, false);
  s.connect(c);
  c.emit(false);
  assert.ok(s.spares, 'skyen tar den');
});

test('en kopi som er slettet, blir borte i skyen også, og kommer ikke igjen', async () => {
  const c = cloud(toDocs(begun(3))), a = make(), b = make();
  a.connect(c); b.connect(c);
  c.emit(false);
  a.replace(withHabits(1));
  await settle(120);
  b.forget();
  await settle(120);
  assert.equal(a.spare, null);
  assert.equal(c.docs.before.state, null);
  assert.equal(bag(a.get()), 'a', 'det du har nå, står');
});

test('en kopi som har ligget en måned, ryddes ut av skyen av den første som ser den', async () => {
  const c = cloud({ ...toDocs(withHabits(1)), before: { at: Date.now() - 40 * DAY, state: begun(3) } }), s = make();
  s.connect(c);
  c.emit(false);
  await settle(60);
  assert.equal(s.spare, null);
  assert.equal(c.docs.before.state, null);
  assert.deepEqual(c.writes, ['before']);
  assert.equal(bag(s.get()), 'a');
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
