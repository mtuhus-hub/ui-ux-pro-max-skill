import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveHabit, strike, unstrike } from '../js/core/actions.js';
import { addDays, clock, dayKey, weekday } from '../js/core/dates.js';
import { ourRow, takeIn } from '../js/core/rows.js';
import { planFor } from '../js/core/schedule.js';
import { START, withHabits } from './helpers.js';
import { phone, seen, sheet } from './phone.js';

// Widgeten på Hjem-skjermen og appen er to programmer som deler et ark med én rad hver. Her kjøres begge.
const PAPER = 'et-ark-som-ikke-finnes-noe-sted', DATA = { at: '2027-01-04T05:00:00Z', sheet: PAPER };
const HOME = ['small', 'medium', 'large', 'extraLarge', 'extraWide'], TALL = ['large', 'extraLarge', 'extraWide'], LOCK = ['circular', 'rectangular', 'inline'];
const at = (key, time) => { const [y, m, d] = key.split('-').map(Number), [h, min] = time.split(':').map(Number); return new Date(y, m - 1, d, h, min).getTime(); };
const BAG = [
  { id: 'bok', name: 'Dagbok', cue: 'første kaffe', lay: '1 linje', slot: 0, days: 127, color: 'rosa', from: START },
  { id: 'ord', name: 'Språk', cue: 'frokost', lay: '5 ord', slot: 0, days: 127, color: 'mint', from: START },
  { id: 'putt', name: 'Putting', cue: 'dusjen', lay: '10 putter', slot: 0, days: 21, color: 'gul', from: START },
  { id: 'tur', name: 'Gåtur', cue: 'middag', lay: 'Rundt kvartalet', slot: 2, days: 127, color: 'bla', from: START },
  { id: 'rydd', name: 'Rydd ti minutter', cue: 'kveldskaffen', lay: 'Kjøkkenbenken', slot: 2, days: 31, color: 'lilla', from: START },
];
const MANY = 'Vann Bønner Tøying Sjakk Regnskap Seiling Gitar Telefon Frukt Trapper Planker Brev Tegning Musikk'.split(' ').map((name, i) => ({ id: 'v' + i, name, cue: '', lay: '', slot: Math.floor(i / 5), days: 127, color: 'gul', from: START }));
// Bagen slik appen har den, og hvilken dag det er der.
const bagInApp = (bag = BAG) => { const s = withHabits(0); s.habits = Object.fromEntries(bag.map((h, order) => [h.id, { to: null, time: null, ...h, order, t: 1 }])); return s; };
const day = (p) => dayKey(new Date(p.now));
// Appen har skrevet raden sin i arket, og widgeten har hentet den.
const play = (now, { app = bagInApp(), ...over } = {}) => phone(DATA, now, { sheet: sheet(ourRow(app, day({ now }))), ...over });
const hear = (p, app) => { p.sheet.fromSving(ourRow(app, day(p))); return p.load(); };
// Det appen får ut av arket.
const inApp = (p, app = bagInApp()) => takeIn(app, p.sheet.theirs, day(p), p.now);
const ids = (list) => list.map((x) => x.id), circles = (node) => (node.type === 'Circle' ? [node] : (node.kids ?? []).flatMap(circles));

test('START er en mandag, så alle fem står på planen', () => assert.equal(weekday(START), 0));

// ---------- Gjennom arket ----------

test('slaget på widgeten kommer på kortet i appen, med riktig klokkeslett', async () => {
  const p = await play(at(START, '6:41'));
  await p.tap('Slått');
  const { state, fresh } = inApp(p), { v, at: hit } = state.days[START].done.bok;
  assert.deepEqual([v, clock(hit)], ['f', '06:41']);
  assert.deepEqual(fresh, [{ key: START, id: 'bok' }]);
  assert.equal(p.sheet.count('update_values'), 1, 'ett trykk, én endring');
});

test('lagt opp kommer frem som lagt opp', async () => {
  const p = await play(at(START, '6:41'));
  await p.tap('Legg opp');
  assert.equal(inApp(p).state.days[START].done.bok.v, 'l');
});

test('et slag etter midnatt hører til kvelden før, på begge sider', async () => {
  const p = await play(at(addDays(START, 1), '0:50'));
  await p.tap('Slått');
  const { state } = inApp(p), [id] = Object.keys(state.days[START].done);
  assert.equal(id, 'tur');
  assert.equal(clock(state.days[START].done.tur.at), '00:50');
  assert.equal(state.days[addDays(START, 1)], undefined);
  p.family = 'large';
  assert.ok(p.list().includes('00:50') && p.list().includes('✓ Slått'));
});

test('widgeten skriver bare i sin egen rad, og bare hvilken vane, hva og når', async () => {
  const p = await play(at(START, '6:41')), ours = p.sheet.ours;
  await p.tap('Slått');
  assert.equal(p.sheet.ours, ours);
  assert.deepEqual(p.sheet.calls.at(-1), ['update_values', { spreadsheetId: PAPER, range: 'A2:B2', values: [['Fra widgeten', p.sheet.theirs]] }]);
  assert.deepEqual(JSON.parse(p.sheet.theirs), { v: 1, ticks: { [START]: { bok: ['f', p.now] } } });
});

test('bagen har den samme rekkefølgen som i appen, hver dag i uka', async () => {
  const app = moveHabit(moveHabit(bagInApp(), 'putt', 0, 'bok', START, 1, 6), 'rydd', 2, 'tur', START, 1, 6), names = Object.fromEntries(BAG.map((h) => [h.name, h.id]));
  const p = await play(at(START, '5:00'), { app, family: 'large' });
  for (let d = 0; d < 7; d++) {
    const key = addDays(START, d); p.now = at(key, '12:00');
    assert.deepEqual(p.list().map((t) => names[t]).filter(Boolean), planFor(app, key), key);
  }
  assert.equal(p.sheet.count('get_values'), 1, 'widgeten regner ut dagene som kommer, uten å hente på nytt');
});

test('dagens plan går foran det bagen sier', async () => {
  const app = bagInApp();
  app.days[START] = { done: {}, plan: ['tur', 'rydd'], t: 1 };
  const p = await play(at(START, '16:00'), { app, family: 'large' });
  assert.ok(!p.texts().includes('Dagbok'));
  p.now = at(addDays(START, 1), '8:00');
  assert.ok(p.texts().includes('Dagbok'), 'men bare den dagen');
});

test('en vane som er tatt ut av bagen, blir med dagen ut hvis den alt er på planen', async () => {
  const app = bagInApp();
  app.days[START] = { done: { ord: { v: 'f', at: at(START, '7:10') } }, plan: ['bok', 'ord'], t: 1 };
  app.habits.ord.to = START;
  const p = await play(at(START, '8:00'), { app, family: 'large' });
  assert.ok(p.list().includes('Språk') && p.list().includes('07:10'));
  p.now = at(addDays(START, 1), '8:00');
  assert.ok(!p.list().includes('Språk'));
});

test('et slag i appen står på widgeten etter neste henting', async () => {
  const p = await play(at(START, '8:00'));
  assert.equal(p.texts()[1], 'Dagbok');
  p.now = at(START, '9:30');
  await hear(p, strike(bagInApp(), START, 'bok', { v: 'f', at: at(START, '8:12') }, p.now));
  assert.deepEqual(p.texts().slice(0, 2), ['Fire slag igjen', 'Språk']);
  p.family = 'large';
  assert.ok(p.list().includes('08:12'));
});

test('et slag fra appen kan angres på widgeten, og da er det angret i appen', async () => {
  const app = strike(bagInApp(), START, 'bok', { v: 'f', at: at(START, '8:12') }, at(START, '8:12'));
  for (const family of ['small', 'medium', 'large']) {
    const p = await play(at(START, '8:13'), { app, family });
    if (family === 'large') await p.tap('✓ Slått'); else { await p.tap('Forrige slag'); await p.tap('Angre'); }
    const { state } = inApp(p, app);
    assert.equal(state.days[START].done.bok, undefined, family);
    await hear(p, state);
    assert.ok(p.texts().includes('Dagbok') && !p.names().some((x) => x === 'Angre' || x.startsWith('✓')), family);
  }
});

test('angrer du på widgeten etter at appen har fått slaget, er det angret i appen også', async () => {
  const p = await play(at(START, '6:41'));
  await p.tap('Slått');
  let { state } = inApp(p);
  assert.ok(state.days[START].done.bok);
  p.now += 60000;
  await p.tap('Forrige slag');
  await p.tap('Angre');
  assert.equal(p.texts()[1], 'Dagbok', 'det samme slaget står der igjen');
  ({ state } = inApp(p, state));
  assert.equal(state.days[START].done.bok, undefined);
  await hear(p, state);
  assert.equal(p.texts()[1], 'Dagbok');
});

test('det som er angret i appen, kommer ikke tilbake fra widgeten', async () => {
  const p = await play(at(START, '6:41'));
  await p.tap('Slått');
  p.now += 60000;
  const app = unstrike(inApp(p).state, START, 'bok', p.now);
  p.now += 60000;
  await hear(p, app);
  assert.equal(p.texts()[1], 'Dagbok', 'arket har fortsatt det gamle slaget i widgetens rad');
  await p.tap('Neste slag');
  await p.tap('Slått');
  assert.deepEqual(Object.keys(JSON.parse(p.sheet.theirs).ticks[START]), ['ord']);
  assert.equal(inApp(p, app).state.days[START].done.bok, undefined);
});

test('når begge sier det samme, står appens slag', async () => {
  for (const time of ['06:30', '06:50']) {
    const p = await play(at(START, '6:41'), { family: 'large' });
    await p.tap('Slått');
    p.now = at(START, '7:00');
    await hear(p, strike(strike(bagInApp(), START, 'bok', { v: 'f', at: at(START, time) }, p.now), START, 'ord', { v: 'f', at: at(START, '6:55') }, p.now));
    assert.ok(p.list().includes(time), time);
    await p.tap('Slått');
    assert.deepEqual(Object.keys(JSON.parse(p.sheet.theirs).ticks[START]), ['putt'], 'det appen vet, sendes ikke tilbake');
  }
});

test('når de er uenige, gjelder den som var sist ute', async () => {
  const early = strike(bagInApp(), START, 'bok', { v: 'f', at: at(START, '6:50') }, 1), late = strike(bagInApp(), START, 'bok', { v: 'f', at: at(START, '7:20') }, 1);
  const p = await play(at(START, '7:00'));
  await p.tap('Legg opp');
  const card = async (app) => { await hear(p, app); await p.tap('Forrige slag'); return p.texts()[2]; };
  p.now = at(START, '7:01');
  assert.equal(await card(early), 'Lagt opp 07:00');
  assert.equal(inApp(p, early).state.days[START].done.bok.v, 'l');
  p.now = at(START, '7:21');
  assert.equal(await card(late), 'Slått 07:20');
});

test('to telefoner visker ikke ut slagene for hverandre', async () => {
  const one = await play(at(START, '6:41')), two = await phone(DATA, at(START, '7:00'), { sheet: one.sheet });
  await one.tap('Slått');
  await two.load();
  assert.equal(two.texts()[1], 'Språk', 'slaget fra den ene står på den andre');
  await two.tap('Slått');
  assert.deepEqual(ids(inApp(two).fresh), ['bok', 'ord']);
});

test('det som angres på den ene telefonen, er angret på den andre også', async () => {
  const one = await play(at(START, '6:41')), two = await phone(DATA, at(START, '7:00'), { sheet: one.sheet, family: 'large', wait: false });
  await one.tap('Slått');
  await two.load();
  await two.tap('✓ Slått');
  one.now = at(START, '7:05');
  assert.equal(one.texts()[1], 'Språk');
  await one.load();
  assert.equal(one.texts()[1], 'Dagbok');
  assert.equal(inApp(one).fresh.length, 0);
});

test('slag eldre enn to uker ryddes bort, og en dag blir ikke borte av en ny', async () => {
  const p = await play(at(START, '7:00'));
  for (let d = 0; d < 30; d++) { p.now = at(addDays(START, d), '7:00'); await p.tap('Slått'); }
  assert.deepEqual(Object.keys(JSON.parse(p.sheet.theirs).ticks), Array.from({ length: 14 }, (_, i) => addDays(START, 16 + i)));
  assert.equal(inApp(p).fresh.length, 14, 'to uker uten å åpne Sving kommer frem');
});

// ---------- Når arket ikke svarer ----------

test('uten nett blir slaget liggende på widgeten, den sier det, og neste slag tar det med', async () => {
  for (const family of ['small', 'medium']) {
    const p = await play(at(START, '6:41'), { family });
    p.sheet.next = ['offline'];
    await p.tap('Slått');
    assert.ok(p.texts().includes('Språk') && p.texts().includes('Ett usendt slag'), family);
    assert.equal(p.sheet.theirs, '');
    p.now += 600000;
    await p.tap('Slått');
    assert.deepEqual(ids(inApp(p).fresh), ['bok', 'ord']);
    assert.ok(!p.texts().join().includes('usendt'), family);
  }
});

test('de store sier det også, ett sted', async () => {
  for (const family of TALL) {
    const p = await play(at(START, '6:41'), { family });
    p.sheet.next = ['offline'];
    await p.tap('Slått');
    assert.equal(p.texts().filter((x) => x === 'Ett usendt slag').length, 1, family);
    await p.tap('Slått');
    assert.ok(!p.texts().join().includes('usendt'), family);
  }
});

test('blir det siste slaget liggende, kan det sendes med et eget trykk', async () => {
  for (const family of HOME) {
    const p = await play(at(START, '21:30'), { family });
    for (let i = 0; i < 4; i++) await p.tap('Slått');
    assert.ok(!p.names().includes('Send'));
    p.sheet.next = ['offline', 'offline', 'confirm'];
    await p.tap('Slått');
    assert.ok(p.texts().includes('I hull') && p.texts().includes('Ett usendt slag'), family);
    const { ticks } = p.state;
    p.now += 60000;
    await p.tap('Send');
    assert.ok(p.names().includes('Send'), 'fortsatt uten nett');
    await p.tap('Send');
    await p.tap('Trykk igjen');
    assert.equal(inApp(p).fresh.length, 5, family);
    assert.deepEqual(p.state.ticks, ticks, 'med det klokkeslettet det ble slått');
    assert.ok(!p.names().includes('Send') && !p.names().includes('Trykk igjen'), family);
  }
});

test('et ark som ikke svarer, holder ikke igjen trykket til iPhonen gir opp', async () => {
  const p = await play(at(START, '6:41'));
  p.sheet.next = ['silent'];
  await p.tap('Slått');
  assert.equal(p.texts()[0], 'Ett usendt slag');
  assert.ok(Math.max(...p.waits) <= 10000, 'iPhonen gir opp etter 20 sekunder, og da er slaget borte');
  // Det kom frem likevel, og det vet widgeten når den har hentet.
  p.sheet.cells[1] = ['Fra widgeten', JSON.stringify({ v: 1, ticks: { [START]: { bok: ['f', p.now] } } })];
  await p.load();
  assert.equal(p.texts()[0], 'Fire slag igjen');
});

test('vil iPhonen ha et trykk til, står det på knappen, og det andre trykket sender det samme', async () => {
  for (const family of HOME) {
    const p = await play(at(START, '6:41'), { family });
    p.sheet.next = ['confirm'];
    await p.tap('Slått');
    assert.ok(p.names().includes('Trykk igjen'), family);
    assert.ok(p.texts().includes('Dagbok') && !p.texts().join().includes('06:41'), 'ingenting er krysset av ennå');
    p.now += 9000;
    await p.tap('Trykk igjen');
    const [first, second] = p.sheet.calls.filter(([tool]) => tool === 'update_values');
    assert.deepEqual(first, second, family);
    assert.deepEqual(ids(inApp(p).fresh), ['bok'], family);
    assert.ok(!p.names().includes('Trykk igjen'), family);
  }
});

test('det halve trykket glemmes etter tjue sekunder', async () => {
  const p = await play(at(START, '6:41'));
  p.sheet.next = ['confirm'];
  await p.tap('Legg opp');
  assert.ok(p.names().includes('Trykk igjen') && p.names().includes('Slått'), 'bare den som ble trykket på');
  const [soon] = p.widget.timeline(p.ctx());
  assert.deepEqual([soon.at, soon.state.armed], [p.now + 20000, null]);
  p.now += 20001;
  assert.ok(p.names().includes('Legg opp') && !p.names().includes('Trykk igjen'));
});

test('feiler en henting, står det forrige bildet', async () => {
  const p = await play(at(START, '6:41')), before = p.texts();
  p.sheet.next = ['offline'];
  await p.load();
  assert.ok(p.failed);
  assert.deepEqual(p.texts(), before);
});

test('feiler den første hentingen, kan den prøves på nytt', async () => {
  for (const family of HOME) {
    const paper = sheet(ourRow(bagInApp(), START));
    paper.next = ['offline'];
    const p = await phone(DATA, at(START, '6:41'), { family, sheet: paper });
    assert.ok(p.failed && p.texts().includes('Ingen bag nå'), family);
    await p.tap('Hent på nytt');
    assert.ok(p.texts().includes('Dagbok'), 'feilen fra telefonen står til den henter selv, men bagen er her');
  }
});

test('et ark som er i bruk til noe annet, blir ikke rørt', async () => {
  for (const cells of [[['Måned', 'Sum'], ['Januar', 4]], [['Fra Sving', 'Min egen liste']], [[], ['Handleliste']]]) {
    const paper = sheet();
    paper.cells = cells;
    const p = await phone(DATA, at(START, '6:41'), { sheet: paper });
    assert.ok(p.failed, JSON.stringify(cells));
    assert.ok(!p.names().includes('Slått'));
  }
});

test('et svar i en annen form er en feil, og ikke en tom bag', async () => {
  for (const answer of [{ result: 'ok' }, [], 'tekst', { range: 'A1:B2', values: 'x' }]) {
    const paper = sheet(ourRow(bagInApp(), START));
    paper.next = [answer];
    assert.ok((await phone(DATA, at(START, '6:41'), { sheet: paper })).failed, JSON.stringify(answer));
  }
});

test('før Sving har skrevet noe, sier den hvor bagen kommer fra, og den kan hentes etterpå', async () => {
  for (const family of HOME) {
    const p = await phone(DATA, at(START, '6:41'), { family, sheet: sheet() });
    assert.equal(p.failed, null);
    assert.ok(p.texts().includes('Ingen bag ennå') && p.texts().includes('Den kommer fra Sving'), family);
    p.sheet.fromSving(ourRow(bagInApp(), START));
    await p.tap('Hent på nytt');
    assert.ok(p.texts().includes('Dagbok'), family);
  }
});

test('en rad som er ødelagt, gjør ikke widgeten tom', async () => {
  const p = await play(at(START, '6:41')), before = p.texts();
  assert.equal(before[1], 'Dagbok');
  for (const odd of ['{"v":1,"bag":', '{}', '{"bag":7}', '{"bag":[null,{"id":4}]}']) {
    p.sheet.fromSving(odd);
    await p.load();
    assert.deepEqual(p.texts(), before, odd);
  }
  for (const odd of ['{"v":1,"ticks":[1]}', '{"ticks":{"i dag":{"bok":["f",1]}}}', `{"ticks":{"${START}":{"bok":"f","ord":["x",1],"putt":["f","nå"]}}}`]) {
    p.sheet.fromSving(ourRow(bagInApp(), START));
    p.sheet.cells[1] = ['Fra widgeten', odd];
    await p.load();
    assert.deepEqual(p.texts(), before, odd);
  }
});

// ---------- Knappene ----------

const writes = (p) => p.buttons().filter((b) => ['hit', 'undo', 'send'].includes(b.props.action));

test('hver knapp som skriver i arket, sier med ord hva den gjør', async () => {
  for (const family of HOME) for (const [now, taps] of [['6:30', []], ['6:30', ['Slått']], ['21:30', ['Slått', 'Slått', 'Slått', 'Slått', 'Slått']]]) {
    const p = await play(at(START, now));
    for (const t of taps) await p.tap(t);
    p.family = family;
    for (const back of [false, true]) {
      if (back) { if (!p.names().includes('Forrige slag')) continue; await p.tap('Forrige slag'); }
      for (const b of writes(p)) assert.ok(['Slått', 'Legg opp', 'Angre'].includes(seen(b).join()), `${family} ${now}: ${JSON.stringify(b)}`);
    }
  }
});

test('en knapp som vil ha et trykk til, er like stor som før', async () => {
  const box = (b) => { const { width, maxWidth, height } = (b.type === 'Toggle' ? b : b.kids[0]).props; return { width, maxWidth, height }; };
  for (const family of HOME) for (const [label, time, taps] of [['Slått', '6:30', []], ['Legg opp', '12:30', []], ['Angre', '12:30', ['Slått', 'Forrige slag']], ['Send', '21:30', ['Slått', 'Slått', 'Slått', 'Slått', '-Slått']]]) {
    const p = await play(at(START, time), { family });
    for (const tap of taps) if (p.names().includes(tap.replace('-', ''))) { p.sheet.next = tap[0] === '-' ? ['offline'] : []; await p.tap(tap.replace('-', '')); }
    const find = (name) => p.buttons().find((b) => seen(b).join() === name), before = find(label);
    if (!before) { assert.ok(family === 'small' ? label === 'Legg opp' : label === 'Angre', `${label} i ${family}`); continue; }
    p.sheet.next = ['confirm'];
    await p.tap(label);
    assert.deepEqual(box(find('Trykk igjen')), box(before), `${label} i ${family}`);
    assert.ok(box(before).width ?? box(before).maxWidth, `${label} i ${family}`);
  }
});

test('i listene er avkrysningen ikke en knapp, for det har ikke iPhonen minne til', async () => {
  for (const family of TALL) {
    const p = await play(at(START, '6:30'), { family });
    assert.equal(p.nodes('Toggle').length, 5, family);
    assert.ok(writes(p).filter((b) => b.type === 'Button').length <= 2, family);
  }
});

test('i listen krysses det av i den rekkefølgen man vil, og hvert kryss kan tas bort der det står', async () => {
  for (const family of TALL) {
    const p = await play(at(START, '6:30'), { family }), box = (id) => p.nodes('Toggle').find((n) => n.props.args.id === id), row = () => p.nodes('List')[0].kids.map((r) => circles(r).length);
    const rows = row();
    for (const nth of [2, 3]) { p.now += 60000; await p.tap('Slått', nth + (family === 'extraWide' ? 1 : 0) - (nth === 3 ? 1 : 0)); }
    assert.deepEqual(ids(inApp(p).fresh), ['putt', 'tur'], family);
    assert.deepEqual([box('putt').props.isOn, box('tur').props.isOn, box('ord').props.isOn], [true, true, false]);
    assert.deepEqual(row(), rows, 'ingenting flytter seg');
    p.now += 60000;
    await p.tap('✓ Slått');
    assert.deepEqual(ids(inApp(p).fresh), ['tur'], family);
    assert.equal(box('putt').props.isOn, false);
  }
});

test('det som er lagt opp, står som lagt opp i listen', async () => {
  for (const family of TALL) {
    const p = await play(at(START, '7:20'), { family });
    await p.tap('Legg opp');
    assert.ok(p.list().includes('✓ Slått') && p.list().includes('Lagt opp 07:20'), family);
  }
});

test('man kan bla tilbake til et slag som er slått', async () => {
  const p = await play(at(START, '6:30'));
  await p.tap('Slått');
  p.now = at(START, '6:45');
  for (let i = 0; i < 4; i++) await p.tap('Neste slag');
  assert.ok(p.texts().includes('Dagbok') && p.texts().includes('Slått 06:30'));
  assert.ok(p.names().includes('Angre') && !p.names().includes('Slått'));
  p.now += 5 * 60000;
  assert.ok(p.texts().includes('Språk'), 'etter en stund er det neste slag som gjelder');
});

test('i den lille angres det siste slaget fra pilen, også når det var dagens siste', async () => {
  const p = await play(at(START, '21:30'), { family: 'small' });
  for (let i = 0; i < 5; i++) await p.tap('Slått');
  assert.ok(p.texts().includes('I hull'));
  assert.deepEqual(p.names(), ['Forrige slag'], 'ingenting på en ferdig dag skriver i arket med ett trykk');
  await p.tap('Forrige slag');
  assert.ok(p.texts().includes('Rydd ti minutter') && p.texts().includes('Slått 21:30'));
  await p.tap('Angre');
  assert.equal(inApp(p).fresh.length, 4);
});

test('på en ferdig dag kan man bla bakover gjennom alle slagene, og derfra til hullet', async () => {
  for (const family of ['small', 'medium']) {
    const p = await play(at(START, '21:30'), { family }), seen = [];
    for (let i = 0; i < 5; i++) { p.now += 1000; await p.tap('Slått'); }
    const hits = Object.keys(p.state.ticks[START]);
    while (p.names().includes('Forrige slag')) { await p.tap('Forrige slag'); assert.ok(p.names().includes('Angre')); seen.push(BAG.find((h) => p.texts().includes(h.name)).id); }
    assert.deepEqual(seen, hits.reverse(), family);
    await p.tap('Tilbake');
    assert.ok(p.texts().includes('I hull'), family);
  }
});

test('pilen peker tilbake de første minuttene etter et slag', async () => {
  const p = await play(at(START, '6:30'));
  await p.tap('Slått');
  assert.ok(p.texts().includes('Forrige slag') && !p.texts().includes('Neste slag'));
  p.now += 4 * 60000;
  assert.ok(!p.texts().includes('Forrige slag') && p.texts().includes('Neste slag'));
  assert.ok(p.widget.timeline({ ...p.ctx(), now: at(START, '6:31') }).some((e) => e.at === at(START, '6:33')), 'og widgeten tegnes på nytt da');
});

test('også rett etter et slag kan man bla seg gjennom hele dagen', async () => {
  const p = await play(at(START, '6:30')), names = [];
  await p.tap('Slått');
  await p.tap('Forrige slag');
  for (let i = 0; i < 6; i++) { names.push(p.texts()[1]); await p.tap('Neste slag'); }
  assert.deepEqual(names, ['Dagbok', 'Språk', 'Putting', 'Gåtur', 'Rydd ti minutter', 'Dagbok']);
});

test('med ett slag på planen er det ingenting å bla til', async () => {
  for (const family of ['small', 'medium']) {
    const p = await play(at(START, '6:30'), { app: bagInApp(BAG.slice(0, 1)), family });
    assert.deepEqual(p.names().filter((t) => t.endsWith(' slag')), [], family);
    await p.tap('Slått');
    assert.ok(p.texts().includes('I hull') && !p.texts().includes('Neste slag'), family);
  }
});

test('et trykk på et gammelt bilde gjør ingen skade', async () => {
  const p = await play(at(START, '6:30')), old = writes(p)[0].props.args;
  await p.tap('Slått');
  const before = JSON.stringify(p.state), calls = p.sheet.calls.length;
  p.now += 60000;
  await p.run((ctx) => p.widget.actions.hit(ctx, old));
  assert.equal(JSON.stringify(p.state), before, 'det første klokkeslettet står');
  await p.run((ctx) => p.widget.actions.undo(ctx, { id: 'ord' }));
  assert.equal(p.sheet.calls.length, calls, 'og ingenting er skrevet');
});

test('fra mellomstor og opp kan widgeten hentes på nytt', async () => {
  for (const family of HOME.slice(1)) {
    const p = await play(at(START, '6:30'), { family });
    p.sheet.fromSving(ourRow(strike(bagInApp(), START, 'bok', { v: 'f', at: p.now }, p.now), START));
    await p.tap('Hent på nytt');
    assert.ok(p.texts().includes(family === 'medium' ? 'Fire slag igjen' : '06:30'), family);
  }
});

// ---------- Rekkefølgen gjennom dagen ----------

const shown = async (time, taps = [], from = '6:30') => { const p = await play(at(START, from)); for (const t of taps) await p.tap(t); p.now = at(parseInt(time) < 4 ? addDays(START, 1) : START, time); return p.texts().slice(1, 3); };

test('om morgenen vises det første slaget og det det henger på', async () => {
  assert.deepEqual(await shown('6:30'), ['Dagbok', 'Etter første kaffe']);
});

test('det som ble liggende fra morgenen, kommer først om dagen, og den lille utgaven holder', async () => {
  assert.deepEqual(await shown('12:00', ['Slått', 'Slått']), ['Putting', '10 putter holder']);
  assert.deepEqual(await shown('18:00', ['Slått', 'Slått']), ['Putting', '10 putter holder']);
});

test('fra klokka ni om kvelden er det kveldens slag som gjelder', async () => {
  assert.deepEqual(await shown('21:00', ['Slått', 'Slått']), ['Gåtur', 'Etter middag']);
  assert.deepEqual(await shown('2:00', ['Slått', 'Slått']), ['Gåtur', 'Etter middag']);
});

test('pilen viser neste slag, og rundt til det første igjen', async () => {
  const p = await play(at(START, '6:30')), names = [];
  for (let i = 0; i < 6; i++) { names.push(p.texts()[1]); await p.tap('Neste slag'); }
  assert.deepEqual(names, ['Dagbok', 'Språk', 'Putting', 'Gåtur', 'Rydd ti minutter', 'Dagbok']);
  p.now = at(START, '6:31');
  await p.tap('Slått');
  assert.equal(p.texts()[1], 'Dagbok', 'Språk ble slått, og da er Dagbok først igjen');
});

// ---------- Bildet ----------

test('en dag kan ha så mange slag man vil, og alle kan nås', async () => {
  for (let n = 1; n <= MANY.length; n++) for (const family of [...HOME, ...LOCK]) {
    const p = await play(at(START, '6:30'), { app: bagInApp(MANY.slice(0, n)), family });
    assert.ok(!/undefined|NaN|null/.test(JSON.stringify([p.draw(), p.texts()], (key, x) => (key === 'data' ? undefined : x))), `${n} i ${family}`);
    if (TALL.includes(family)) assert.equal(p.nodes('Toggle').length, n, `${n} i ${family}`);
    if (TALL.includes(family)) assert.equal(new Set(p.list().filter((t) => MANY.some((h) => h.name === t))).size, n, `${n} i ${family}`);
    if (HOME.includes(family)) assert.equal(p.nodes('Path').filter((x) => x.props.dash).length, n, 'ett svev per slag');
  }
  const p = await play(at(START, '6:30'), { app: bagInApp(MANY) });
  assert.equal(p.texts()[0], 'Fjorten slag igjen');
  for (let i = 0; i < 14; i++) await p.tap('Slått');
  assert.ok(p.texts().includes('I hull'));
  assert.equal(inApp(p, bagInApp(MANY)).fresh.length, 14);
});

const order = (p) => p.list().filter((t) => MANY.some((h) => h.name === t));

test('inntil sju slag står på én side, i planens rekkefølge', async () => {
  for (const family of TALL) for (const n of [5, 6, 7]) {
    const p = await play(at(START, '6:30'), { app: bagInApp(MANY.slice(0, n)), family }), before = order(p);
    await p.tap('Slått');
    p.now += 10 * 60000;
    assert.deepEqual(order(p), before, `${n} i ${family}`);
    const high = p.nodes('List')[0].kids.map((row) => row.props.height);
    assert.ok(high.every((h) => h >= 32) && high.reduce((a, b) => a + b) <= 252, `${n} i ${family}: ${high}`);
  }
});

test('med flere sider kommer det som gjenstår, først, men et kryss flytter seg ikke under fingeren', async () => {
  for (const family of TALL) {
    const p = await play(at(START, '6:30'), { app: bagInApp(MANY.slice(0, 9)), family }), before = order(p);
    assert.equal(before[0], 'Vann');
    await p.tap('Slått');
    assert.deepEqual(order(p), before, family);
    p.now += 4 * 60000;
    assert.deepEqual(order(p), [...before.slice(1), 'Vann'], family);
  }
});

test('ballen går fremover for hvert slag og ender i hull', async () => {
  const p = await play(at(START, '6:30'), { app: bagInApp(MANY) }), x = [];
  for (let i = 0; i <= 14; i++) { x.push(p.nodes('Circle').find((n) => String(n.props.id).startsWith('ball')).props.offset.x); if (i < 14) await p.tap('Slått'); }
  for (let i = 1; i < x.length; i++) assert.ok(x[i] > x[i - 1], `slag ${i}`);
});

test('et langt navn får flere linjer i stedet for å bli kuttet', async () => {
  const lines = async (name, family) => (await play(at(START, '6:30'), { app: bagInApp([{ ...BAG[0], name }]), family })).nodes('Text').find((n) => n.kids[0] === name).props.lineLimit;
  for (const family of HOME) {
    assert.equal(await lines('Dagbok', family), 1, family);
    assert.equal(await lines('Morgenmeditasjon', family), 1, 'ett ord deles ikke');
    assert.equal(await lines('Planlegge morgendagen på papir', family), { small: 3, extraWide: 1 }[family] ?? 2, family);
  }
});

test('et langt ord får mindre skrift, for ord skal ikke deles', async () => {
  const size = async (name, family) => { const { font, minScale = 1 } = (await play(at(START, '6:30'), { app: bagInApp([{ ...BAG[0], name }]), family })).nodes('Text').find((n) => n.kids[0] === name).props; return font * minScale; };
  for (const family of ['small', 'medium', 'large', 'extraLarge', 'rectangular']) assert.ok(await size('Takknemlighetsdagboken', family) < await size('Dagbok', family), family);
});

test('en tekst står hel, eller så står tiden på dagen der', async () => {
  const words = 'at jeg har satt meg ned ved skrivebordet med kaffen og lukket døra bak meg, så ingen kommer inn før jeg er helt ferdig'.split(' ');
  assert.equal(words.join(' ').length, 118, 'nesten så langt som appen tillater');
  for (const family of [...HOME, 'rectangular']) {
    const whole = { cue: 0, lay: 0 };
    for (let n = 1; n <= words.length; n++) {
      const cue = words.slice(0, n).join(' '), p = await play(at(START, '6:30'), { app: bagInApp([{ ...BAG[0], cue, lay: cue }]), family });
      const early = p.texts();
      p.now = at(START, '12:00');
      const late = p.texts();
      if (early.includes('Etter ' + cue)) whole.cue = n;
      if (late.includes(cue + ' holder')) whole.lay = n;
      assert.ok(early.includes('Etter ' + cue) || early.includes('Om morgenen'), `${family}, ${n} ord: ${early}`);
      assert.ok(late.includes(cue + ' holder') || late.includes('Den lille versjonen holder'), `${family}, ${n} ord: ${late}`);
    }
    for (const [what, n] of Object.entries(whole)) assert.ok(n >= 5 && n < words.length, `${family} viser ${n} ord av ${what}`);
  }
});

test('står navnet på to linjer i den lille, er det kort som er under', async () => {
  const p = await play(at(START, '12:00'), { app: bagInApp([{ ...BAG[0], name: 'Telefonen i en annen etasje', lay: 'Legge den i et annet rom i ti minutter' }]), family: 'small' });
  assert.deepEqual(p.texts().slice(0, 2), ['Telefonen i en annen etasje', 'Litt holder']);
});

test('uka videre har en prikk for hvert slag, og en svak en på dager uten', async () => {
  const app = bagInApp([{ ...BAG[0], days: 1 << 2 }, { ...BAG[1], days: 1 << 2 }, { ...BAG[2], days: 0 }]), p = await play(at(START, '6:30'), { app, family: 'extraLarge' });
  const dots = p.nodes('HStack').find((n) => n.props.label === 'Slag per dag den neste uka').kids.map((day) => circles(day).map((c) => typeof c.props.fill));
  assert.deepEqual(dots, [['object'], ['string', 'string'], ['object'], ['object'], ['object'], ['object'], ['object']]);
});

test('når alt er slått, ligger ballen i hull, og det er ro', async () => {
  for (const family of HOME) {
    const p = await play(at(START, '21:30'));
    for (let i = 0; i < 5; i++) await p.tap('Slått');
    p.family = family;
    assert.ok(p.texts().includes('I hull') && p.texts().includes('Du gjorde det\u00a0du\u00a0sa.'), family);
    assert.ok(!p.names().includes('Slått'), family);
  }
});

test('en dag uten slag sier når neste hull er', async () => {
  const p = await play(at(START, '8:00'), { app: bagInApp([{ ...BAG[0], days: 1 << 2 }]) });
  assert.ok(p.texts().includes('Fri dag'));
  assert.ok(p.texts().includes('Neste hull er på onsdag'));
});

test('dagen skifter klokka fire, eller når du har bestemt', async () => {
  const p = await play(at(START, '3:59'));
  assert.match(p.texts().join(), /Fri dag/, 'bagen starter på mandagen');
  p.now = at(START, '4:00');
  assert.ok(p.texts().includes('Dagbok'));
  const early = await play(at(START, '2:30'), { settings: { dayStart: '02:00' } });
  assert.ok(!early.texts().includes('Fri dag'));
  const odd = await play(at(START, '3:59'), { settings: { dayStart: 'tidlig' } });
  assert.ok(odd.texts().includes('Fri dag'), 'det som ikke er et klokkeslett, betyr fire');
});

test('uten datafil, og med en rar en, står widgeten seg', async () => {
  for (const data of [null, {}, { sheet: 'x y' }, { sheet: [] }, { sheet: 4 }]) for (const family of [...HOME, ...LOCK]) {
    const p = await phone(data, at(START, '8:00'), { family });
    assert.ok(p.texts().length || family === 'circular', family);
    assert.equal(p.sheet.calls.length, 0, 'ingen spørsmål uten et ark');
  }
});

test('ingen lenker, for iPhonen tar ikke imot en widget som både leser et ark og åpner Sving', async () => {
  for (const family of HOME) for (const time of ['6:30', '21:30']) {
    const p = await phone({ ...DATA, app: 'https://claude.ai/artifact/PRIVATE' }, at(START, time), { family, sheet: sheet(ourRow(bagInApp(), START)) });
    for (let i = 0; i < 5; i++) { assert.deepEqual(p.nodes('Link'), [], family); await p.tap('Slått'); }
    assert.deepEqual(p.nodes('Link'), [], family);
  }
});

test('låseskjermen viser det samme slaget', async () => {
  const p = await play(at(START, '6:30'), { family: 'rectangular' });
  assert.deepEqual(p.texts().slice(0, 2), ['Dagbok', 'Etter første kaffe']);
  p.family = 'inline';
  assert.deepEqual(p.texts(), ['Neste slag: Dagbok']);
  p.now = at(START, '22:00');
  assert.ok(p.texts()[0].length <= 24);
});

test('bildene fremover dekker et døgn, og ligger i rekkefølge', async () => {
  const p = await play(at(START, '6:30')), list = [...p.widget.timeline(p.ctx())].map((e) => clock(e.at));
  assert.deepEqual(list, ['09:00', '11:00', '13:00', '17:00', '21:00', '04:00']);
});
