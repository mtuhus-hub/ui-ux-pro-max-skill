import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, clock, dayKey, weekday } from '../js/core/dates.js';
import { code, receive } from '../js/core/pocket.js';
import { planFor } from '../js/core/schedule.js';
import { START, withHabits } from './helpers.js';
import { phone } from './phone.js';

// Widgeten på Hjem-skjermen og appen er to programmer som bare har en lenke mellom seg. Her kjøres begge.
const APP = 'https://claude.ai/artifact/PRIVATE';
const at = (key, time) => { const [y, m, d] = key.split('-').map(Number), [h, min] = time.split(':').map(Number); return new Date(y, m - 1, d, h, min).getTime(); };
const BAG = [
  { id: 'bok', name: 'Dagbok', cue: 'første kaffe', lay: '1 linje', slot: 0, days: 127, color: 'rosa', from: START },
  { id: 'ord', name: 'Språk', cue: 'frokost', lay: '5 ord', slot: 0, days: 127, color: 'mint', from: START },
  { id: 'putt', name: 'Putting', cue: 'dusjen', lay: '10 putter', slot: 0, days: 21, color: 'gul', from: START },
  { id: 'tur', name: 'Gåtur', cue: 'middag', lay: 'Rundt kvartalet', slot: 2, days: 127, color: 'bla', from: START },
  { id: 'rydd', name: 'Rydd ti minutter', cue: 'kveldskaffen', lay: 'Kjøkkenbenken', slot: 2, days: 31, color: 'lilla', from: START },
];
const DATA = { at: '2027-01-04T05:00:00Z', app: APP, bag: BAG };
// Den samme bagen slik appen har den.
const bagInApp = (bag = BAG) => { const s = withHabits(0); s.habits = Object.fromEntries(bag.map((h, order) => [h.id, { to: null, time: null, ...h, order, t: 1 }])); return s; };
const open = (phone) => receive(bagInApp(), phone.hash(), dayKey(new Date(phone.now)), phone.now);

test('START er en mandag, så alle fem står på planen', () => assert.equal(weekday(START), 0));

test('slaget på widgeten kommer på kortet i appen, med riktig klokkeslett', async () => {
  const p = await phone(DATA, at(START, '6:41'));
  assert.equal(p.link(), APP, 'uten slag er det en ren lenke');
  await p.tap('Slått');
  const { v, at: hit } = open(p).state.days[START].done.bok;
  assert.deepEqual([v, clock(hit)], ['f', '06:41']);
  assert.deepEqual(open(p).fresh, [{ key: START, id: 'bok' }]);
});

test('lagt opp kommer frem som lagt opp', async () => {
  const p = await phone(DATA, at(START, '6:41'));
  await p.tap('Legg opp');
  assert.equal(open(p).state.days[START].done.bok.v, 'l');
});

test('et slag etter midnatt hører til kvelden før, på begge sider', async () => {
  const p = await phone(DATA, at(addDays(START, 1), '0:50'));
  await p.tap('Slått');
  const { state } = open(p), [id] = Object.keys(state.days[START].done);
  assert.equal(id, 'tur');
  assert.equal(clock(state.days[START].done.tur.at), '00:50');
  assert.equal(state.days[addDays(START, 1)], undefined);
});

test('fem fulle dager går inn i én lenke på 128 tegn, og alt kommer riktig frem', async () => {
  const bag = BAG.map((h) => ({ ...h, days: 127 })), p = await phone({ ...DATA, bag }, 0);
  for (let d = 0; d < 7; d++) for (const time of ['6:40', '7:00', '7:20', '21:30', '22:10']) { p.now = at(addDays(START, d), time); await p.tap(time === '7:20' ? 'Legg opp' : 'Slått'); }
  const hash = p.hash();
  assert.ok(hash.length - 1 <= 128, `lenken er ${hash.length - 1} tegn`);
  assert.match(hash.slice(1), /^[A-Za-z0-9._~-]+$/);
  const { state, fresh } = receive(bagInApp(bag), hash, addDays(START, 6), p.now);
  assert.equal(fresh.length, 25);
  assert.equal(state.days[addDays(START, 1)], undefined, 'de eldste får ikke plass');
  for (let d = 2; d < 7; d++) {
    const { done } = state.days[addDays(START, d)];
    assert.deepEqual(['bok', 'ord', 'putt', 'tur', 'rydd'].map((id) => [done[id].v, clock(done[id].at)]),
      [['f', '06:40'], ['f', '07:00'], ['l', '07:20'], ['f', '21:30'], ['f', '22:10']]);
  }
});

test('to vaner med samme kode får en annen nøkkel, og slaget havner på den riktige', async () => {
  // Med nøkkel 0 er verdien 37 * første + andre, så «ab» og «b=» er like.
  const twin = [{ ...BAG[0], id: 'ab' }, { ...BAG[1], id: 'b=' }];
  assert.equal(code('ab', 0), code('b=', 0));
  const p = await phone({ ...DATA, bag: twin }, at(START, '7:00'));
  await p.tap('Slått');
  assert.notEqual(p.hash()[5], '0');
  assert.deepEqual(receive(bagInApp(twin), p.hash(), START, p.now).fresh, [{ key: START, id: 'ab' }]);
});

test('angre tar slaget ut av lenken også', async () => {
  const p = await phone(DATA, at(START, '6:41'));
  await p.tap('Slått');
  p.now += 60000;
  await p.tap('Angre');
  assert.equal(p.link(), APP);
  assert.ok(p.texts().includes('Dagbok'));
});

test('widgeten og appen har de samme slagene på planen hver dag i uka', async () => {
  const p = await phone(DATA, 0, { family: 'large' }), app = bagInApp(), names = Object.fromEntries(BAG.map((h) => [h.name, h.id]));
  for (let d = 0; d < 7; d++) {
    const key = addDays(START, d); p.now = at(key, '12:00');
    assert.deepEqual([...new Set(p.texts().map((t) => names[t]).filter(Boolean))].sort(), planFor(app, key).sort(), key);
  }
});

test('en plan som er lagt for dagen, går foran bagen, og slag fra kortet er slått', async () => {
  const p = await phone({ ...DATA, plan: { [START]: ['tur', 'rydd'] }, done: { [START]: { tur: { v: 'f', m: 921 } } } }, at(START, '16:00'), { family: 'large' });
  const texts = p.texts();
  assert.ok(!texts.includes('Dagbok'));
  assert.ok(texts.includes('Slått 15:21'));
  assert.equal(texts[0], 'Rydd ti minutter');
  assert.equal(p.link(), APP, 'det appen vet fra før, sendes ikke tilbake');
  p.family = 'medium';
  assert.equal(p.texts()[0], 'Ett slag igjen');
});

// Rekkefølgen gjennom dagen
const shown = async (time, taps = [], from = '6:30') => { const p = await phone(DATA, at(START, from)); for (const t of taps) await p.tap(t); p.now = at(parseInt(time) < 4 ? addDays(START, 1) : START, time); return p.texts().slice(1, 3); };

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
  const p = await phone(DATA, at(START, '6:30')), seen = [];
  for (let i = 0; i < 6; i++) { seen.push(p.texts()[1]); await p.tap('Neste slag'); }
  assert.deepEqual(seen, ['Dagbok', 'Språk', 'Putting', 'Gåtur', 'Rydd ti minutter', 'Dagbok']);
  p.now = at(START, '6:31');
  await p.tap('Slått');
  assert.equal(p.texts()[1], 'Dagbok', 'Språk ble slått, og da er Dagbok først igjen');
});

test('man kan bla tilbake til et slag som er slått, og derfra til kortet', async () => {
  for (const family of ['small', 'medium']) {
    const p = await phone(DATA, at(START, '6:30'), { family });
    await p.tap('Slått');
    p.now = at(START, '6:45');
    for (let i = 0; i < 4; i++) await p.tap('Neste slag');
    assert.ok(p.texts().includes('Dagbok') && p.texts().includes('Slått 06:30'), family);
    assert.ok(p.texts().includes('Til kortet') && !p.texts().includes('Slått'), family);
    p.now += 5 * 60000;
    assert.ok(p.texts().includes('Språk'), 'etter en stund er det neste slag som gjelder');
  }
});

test('angreknappen gir plass til pilen etter noen minutter', async () => {
  const p = await phone(DATA, at(START, '6:30'));
  await p.tap('Slått');
  assert.ok(p.texts().includes('Angre') && !p.texts().includes('Neste slag'));
  p.now += 4 * 60000;
  assert.ok(!p.texts().includes('Angre') && p.texts().includes('Neste slag'));
  assert.ok(p.widget.timeline({ ...p.ctx(), now: at(START, '6:31') }).some((e) => e.at === at(START, '6:33')), 'og widgeten tegnes på nytt da');
});

test('etter angring står det samme slaget der', async () => {
  const p = await phone(DATA, at(START, '6:30'));
  await p.tap('Neste slag');
  await p.tap('Neste slag');
  await p.tap('Slått');
  assert.equal(p.texts()[1], 'Dagbok');
  await p.tap('Angre');
  assert.equal(p.texts()[1], 'Putting');
});

test('med ett slag på planen er det ingenting å bla til', async () => {
  for (const family of ['small', 'medium']) {
    const p = await phone({ ...DATA, bag: BAG.slice(0, 1) }, at(START, '6:30'), { family });
    assert.deepEqual(p.texts().filter((t) => ['Slått', 'Neste slag', 'Angre'].includes(t)), ['Slått'], family);
    await p.tap('Slått');
    assert.ok(p.texts().includes('Angre') && !p.texts().includes('Neste slag'), family);
  }
});

test('et langt navn får to linjer i stedet for å bli kuttet', async () => {
  const lines = async (name, family) => (await phone({ ...DATA, bag: [{ ...BAG[0], name }] }, at(START, '6:30'), { family })).nodes('Text').find((n) => n.kids[0] === name).props.lineLimit;
  for (const family of ['small', 'medium', 'large', 'extraLarge', 'extraWide']) {
    assert.equal(await lines('Dagbok', family), 1, family);
    assert.equal(await lines('Planlegge morgendagen på papir', family), family === 'extraWide' ? 1 : 2, family);
  }
});

test('uka videre har en prikk for hvert slag, og en svak en på dager uten', async () => {
  const p = await phone({ ...DATA, bag: [{ ...BAG[0], days: 1 << 2 }, { ...BAG[1], days: 1 << 2 }] }, at(START, '6:30'), { family: 'extraLarge' });
  const dots = p.nodes('Circle').filter((n) => n.props.width === 9).map((n) => typeof n.props.fill);
  assert.deepEqual([dots.filter((x) => x === 'string').length, dots.filter((x) => x === 'object').length], [2, 6]);
});

test('når alt er slått, ligger ballen i hull, og veien videre er kortet', async () => {
  for (const family of ['small', 'medium', 'large', 'extraLarge', 'extraWide']) {
    const p = await phone(DATA, at(START, '21:30'));
    for (let i = 0; i < 5; i++) await p.tap('Slått');
    p.family = family;
    const texts = p.texts();
    assert.ok(texts.includes('I hull'), family);
    assert.ok(texts.includes('Til kortet'), family);
    assert.equal(open(p).fresh.length, 5, family);
  }
});

test('i den store listen krysses det av i den rekkefølgen man vil', async () => {
  for (const family of ['large', 'extraLarge', 'extraWide']) {
    const p = await phone(DATA, at(START, '6:30'), { family });
    await p.tap('Tredje slag, ikke slått');
    assert.deepEqual(open(p).fresh, [{ key: START, id: 'putt' }], family);
    await p.tap('Tredje slag, slått');
    assert.equal(p.link(), APP, 'og et trykk til angrer');
  }
});

test('hvert slag i listen åpner Sving, og tar med det som er slått', async () => {
  const p = await phone(DATA, at(START, '6:30'), { family: 'large' });
  await p.tap('Første slag, ikke slått');
  assert.ok(p.links().length >= 6);
  assert.deepEqual([...new Set(p.links())], [APP + p.hash()]);
});

test('en dag uten slag sier når neste hull er', async () => {
  const p = await phone({ ...DATA, bag: [{ ...BAG[0], days: 1 << 2 }] }, at(START, '8:00'));
  assert.ok(p.texts().includes('Fri dag'));
  assert.ok(p.texts().includes('Neste hull er på onsdag'));
});

test('dagen skifter klokka fire, eller når du har bestemt', async () => {
  const p = await phone(DATA, at(START, '3:59')), sunday = p.texts().join();
  assert.match(sunday, /Fri dag/, 'bagen starter på mandagen');
  p.now = at(START, '4:00');
  assert.ok(p.texts().includes('Dagbok'));
  const early = await phone(DATA, at(START, '2:30'), { settings: { dayStart: '02:00' } });
  assert.ok(!early.texts().includes('Fri dag'));
  const odd = await phone(DATA, at(START, '3:59'), { settings: { dayStart: 'tidlig' } });
  assert.ok(odd.texts().includes('Fri dag'), 'det som ikke er et klokkeslett, betyr fire');
});

test('uten data, og med rare data, står widgeten seg', async () => {
  const odd = [null, {}, { bag: [] }, { bag: 'x', plan: 4, done: [] }, { app: 'https://eksempel.no/', bag: [{ id: 'a' }, null, { id: 'b', name: 'Vann', color: 'grønn', slot: 9, days: 'x' }] }];
  for (const data of odd) for (const family of ['small', 'medium', 'large', 'extraLarge', 'extraWide', 'circular', 'rectangular', 'inline']) {
    const p = await phone(data, at(START, '8:00'), { family });
    assert.ok(p.texts().length || family === 'circular', family);
    assert.equal(p.link(), undefined, 'bare lenker til appen');
  }
});

test('låseskjermen viser det samme slaget', async () => {
  const p = await phone(DATA, at(START, '6:30'), { family: 'rectangular' });
  assert.deepEqual(p.texts().slice(0, 2), ['Dagbok', 'Etter første kaffe']);
  p.family = 'inline';
  assert.deepEqual(p.texts(), ['Neste slag: Dagbok']);
  p.now = at(START, '22:00');
  assert.ok(p.texts()[0].length <= 24);
});

test('gamle slag ryddes bort, og en dag blir ikke borte av en ny', async () => {
  const p = await phone(DATA, 0);
  for (let d = 0; d < 30; d++) { p.now = at(addDays(START, d), '7:00'); await p.tap('Slått'); }
  assert.equal(Object.keys(p.state.ticks).length, 7);
});

test('bildene fremover dekker et døgn, og ligger i rekkefølge', async () => {
  const p = await phone(DATA, at(START, '6:30')), list = [...p.widget.timeline(p.ctx())].map((e) => clock(e.at));
  assert.deepEqual(list, ['09:00', '11:00', '13:00', '17:00', '21:00', '04:00']);
});

test('et trykk på et gammelt bilde gjør ingen skade', async () => {
  const p = await phone(DATA, at(START, '6:30')), old = p.buttons().find((b) => b.props.action === 'hit').props.args;
  await p.tap('Slått');
  const before = JSON.stringify(p.state);
  p.now += 60000;
  await p.run((ctx) => p.widget.actions.hit(ctx, old));
  assert.equal(JSON.stringify(p.state), before, 'det første klokkeslettet står');
});

test('nye data fra appen tar over uten at slagene på widgeten blir borte', async () => {
  const data = { ...DATA }, p = await phone(data, at(START, '6:30'));
  await p.tap('Slått');
  data.bag = BAG.slice(1);
  p.now += 3600000;
  await p.load();
  assert.equal(p.texts()[1], 'Språk');
  assert.equal(p.texts()[0], 'Fire slag igjen');
  data.done = { [START]: { ord: { v: 'f', m: 450 } } };
  await p.load();
  assert.equal(p.texts()[0], 'Tre slag igjen');
});
