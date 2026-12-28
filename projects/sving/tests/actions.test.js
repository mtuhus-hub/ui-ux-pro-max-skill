import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/core/actions.js';
import { addDays } from '../js/core/dates.js';
import { dayResult, position, handicap } from '../js/core/score.js';
import { merge } from '../js/core/sync.js';
import { withHabits, play, START } from './helpers.js';

const D = (n) => addDays(START, n);

test('et slag lagres med versjon, treff og tidspunkt, og fryser dagens plan', () => {
  const s0 = withHabits(3);
  const s = A.strike(s0, START, 'b', { v: 'l', q: 0.8 }, 1000);
  assert.deepEqual(s.days[START].done.b, { v: 'l', q: 0.8, at: 1000 });
  assert.deepEqual(s.days[START].plan, ['a', 'b', 'c']);
  assert.equal(s.days[START].t, 1000);
  assert.equal(s0.days[START], undefined, 'den gamle tilstanden er urørt');
});

test('et slag kan angres', () => {
  let s = A.strike(withHabits(3), START, 'b', { v: 'f' }, 1000);
  s = A.unstrike(s, START, 'b', 2000);
  assert.equal(s.days[START].done.b, undefined);
  assert.equal(s.days[START].t, 2000);
});

test('når appen åpnes fryses planen for dagene som har gått', () => {
  let s = A.open(withHabits(3), D(2), 5);
  assert.deepEqual(s.days[D(1)].plan, ['a', 'b', 'c']);
  s = A.archiveHabit(s, 'c', D(2), 6);
  assert.deepEqual(s.days[D(1)].plan, ['a', 'b', 'c'], 'historikken endres ikke');
  assert.deepEqual(s.days[D(2)].plan, ['a', 'b']);
});

test('å åpne appen to ganger samme dag endrer ingenting', () => {
  const s = A.open(withHabits(3), START, 5);
  assert.equal(A.open(s, START, 9), s);
});

test('en ny vane blir med på dagens hull', () => {
  let s = A.open(withHabits(2), START, 1);
  s = A.saveHabit(s, { id: 'n', name: 'Ny', slot: 0, days: 127, color: 'blue', icon: 'golf' }, START, 9);
  assert.deepEqual(s.days[START].plan, ['a', 'b', 'n']);
  assert.equal(s.habits.n.from, START);
  assert.equal(s.habits.n.t, 9);
});

test('en vane som alt er slått i dag blir stående når den tas ut av bagen', () => {
  let s = A.strike(withHabits(3), START, 'a', { v: 'f' }, 1);
  s = A.archiveHabit(s, 'a', START, 2);
  assert.ok(s.days[START].plan.includes('a'));
  assert.equal(A.open(s, D(1), 3).days[D(1)].plan.includes('a'), false);
});

test('en uttatt vane kan legges tilbake', () => {
  let s = A.archiveHabit(withHabits(2), 'a', START, 2);
  s = A.restoreHabit(s, 'a', D(3), 4);
  assert.equal(s.habits.a.to, null);
  assert.equal(s.habits.a.from, D(3));
});

test('det er bare ett vannhinder om gangen', () => {
  let s = A.addWater(withHabits(3), START, 'Ta samtalen', '', 1);
  const again = A.addWater(s, START, 'Noe annet', '', 2);
  assert.equal(Object.keys(again.waters).length, 1);
  assert.equal(A.activeWater(s, D(2)).text, 'Ta samtalen');
  assert.equal(A.waterAge(A.activeWater(s, D(2)), D(2)), 3);
});

test('krysset vann vises dagen ut og er borte i morgen', () => {
  let s = A.addWater(withHabits(3), START, 'Ta samtalen', '', 1);
  const id = Object.keys(s.waters)[0];
  s = A.carryWater(s, id, D(1), 50);
  assert.equal(dayResult(s, D(1)).water, true);
  assert.equal(A.activeWater(s, D(1)).done, D(1));
  assert.equal(A.activeWater(s, D(2)), null);
  s = A.uncarryWater(s, id, 60);
  assert.equal(dayResult(s, D(1)).water, false);
});

test('fridropp tar vannet bort uten å telle', () => {
  let s = A.addWater(withHabits(3), START, 'Ta samtalen', '', 1);
  s = A.dropWater(s, Object.keys(s.waters)[0], D(1), 2);
  assert.equal(A.activeWater(s, D(1)), null);
  assert.equal(dayResult(s, D(1)).water, false);
});

test('tomt vannhinder lagres ikke', () => {
  const s = withHabits(3);
  assert.equal(A.addWater(s, START, '   ', '', 1), s);
});

test('to mulligan per bane, og de kan angres', () => {
  let s = play(withHabits(3), 'f--', 'f--', 'f--');
  assert.equal(A.mulligansLeft(s, START), 2);
  s = A.toggleMulligan(s, START, 1);
  s = A.toggleMulligan(s, D(1), 1);
  assert.equal(A.mulligansLeft(s, D(2)), 0);
  assert.equal(A.toggleMulligan(s, D(2), 1), s, 'ingen igjen');
  s = A.toggleMulligan(s, START, 2);
  assert.equal(A.mulligansLeft(s, D(2)), 1);
});

test('neste bane gir nye mulligan', () => {
  let s = play(withHabits(3), ...Array(18).fill('fff'));
  s.courses = ['furumo', 'ytterst'];
  s = A.toggleMulligan(s, D(18), 1);
  assert.equal(A.mulligansLeft(s, D(18)), 1);
});

test('stengt bane åpner igjen den dagen du kommer tilbake', () => {
  let s = play(withHabits(3), 'fff');
  s = A.closeCourse(s, D(1), 1);
  assert.equal(A.closedSince(s, D(4)), D(1));
  assert.equal(handicap(s, D(5)), 530);
  s = A.openCourse(s, D(5), 2);
  assert.equal(A.closedSince(s, D(5)), null);
  assert.equal(dayResult(s, D(4)).status, 'closed');
  assert.equal(dayResult(s, D(5)).status, 'blank');
});

test('å stenge og åpne samme dag etterlater ingenting', () => {
  let s = A.closeCourse(withHabits(3), START, 1);
  s = A.openCourse(s, START, 2);
  assert.deepEqual(s.closed.filter((c) => !c.gone), []);
});

test('banen kan stenges for dager som er gått, og det kan angres', () => {
  let s = play(withHabits(3), 'fff', 'fff', '', '', '', '', '', '');
  const shut = A.closeDays(s, D(2), D(8), 5);
  assert.equal(handicap(shut, D(8)), 520, 'handicapet er der det var');
  assert.deepEqual([D(1), D(2), D(7), D(8)].map((d) => dayResult(shut, d).status), ['played', 'closed', 'closed', 'blank']);
  assert.equal(A.closedSince(shut, D(8)), null, 'og i dag er den åpen');
  assert.equal(A.daysClosed(shut, D(2), D(8)), true);
  assert.equal(A.daysClosed(s, D(2), D(8)), false);
  const open = A.closeDays(shut, D(2), null, 6);
  assert.equal(handicap(open, D(8)), handicap(s, D(8)));
  assert.equal(A.daysClosed(open, D(2), D(8)), false);
  assert.deepEqual(open.closed.filter((c) => !c.gone), []);
  assert.equal(merge(shut, open).closed[0].gone, true, 'det siste valget vinner på den andre enheten også');
});

test('neste bane velges én gang per runde', () => {
  let s = play(withHabits(3), ...Array(18).fill('fff'));
  s = A.chooseCourse(s, 1, 'vidda', 1);
  assert.equal(position(s, D(18)).course, 'vidda');
  assert.deepEqual(s.courses, ['furumo', 'vidda']);
});

test('et kort signeres med strek og dato', () => {
  const s = A.signCard(withHabits(3), 0, [[0, 0, 1, 1]], D(18), 77);
  assert.deepEqual(s.signed[0], { key: D(18), strokes: [[0, 0, 1, 1]], t: 77 });
});

test('vind og notat hører til dagen', () => {
  let s = A.setWind(withHabits(3), START, 2, 1);
  s = A.setNote(s, START, 'Ringte før lunsj', 2);
  assert.equal(s.days[START].wind, 2);
  assert.equal(s.days[START].note, 'Ringte før lunsj');
});

test('bagen tar høyst fjorten køller', () => {
  let s = withHabits(0);
  for (let i = 0; i < 14; i++) s = A.saveHabit(s, { id: 'h' + i, name: 'V' + i, slot: 0, days: 1 << (i % 7), color: 'blue', icon: 'golf' }, START, i + 1);
  assert.equal(Object.keys(s.habits).length, 14);
  const h = { id: 'x', name: 'Én til', slot: 0, days: 1, color: 'blue', icon: 'golf' };
  assert.equal(A.bagFull(s, 'x'), true);
  assert.equal(A.saveHabit(s, h, START, 99), s);
  assert.equal(A.bagFull(s, 'h3'), false, 'en vane som alt er i bagen kan endres');
  assert.equal(A.saveHabit(s, { ...s.habits.h3, name: 'Nytt navn' }, START, 99).habits.h3.name, 'Nytt navn');
  s = A.archiveHabit(s, 'h3', START, 100);
  assert.equal(A.bagFull(s, 'x'), false, 'den som er tatt ut, gir plass');
  s = A.saveHabit(s, h, START, 101);
  assert.equal(A.bagFull(s, 'h3'), true, 'og kommer ikke inn igjen før det er plass');
  assert.equal(A.restoreHabit(s, 'h3', START, 102), s);
});

test('du velger dagene selv, også de som har mye fra før', () => {
  const s = withHabits(5), h = { id: 'x', name: 'Én til', slot: 0, days: 0b1111111, color: 'blue', icon: 'golf' };
  const next = A.saveHabit(s, h, START, 9);
  assert.equal(next.habits.x.days, 0b1111111);
  assert.deepEqual(next.days[START].plan, ['a', 'b', 'c', 'd', 'e', 'x'], 'og den er med på dagens hull med en gang');
  assert.equal(A.open(next, D(1)).days[D(1)].plan.length, 6);
});

test('en vane som hentes inn igjen, får dagene sine tilbake', () => {
  const s = A.archiveHabit(withHabits(7), 'c', START, 2), back = A.restoreHabit(s, 'c', START, 3);
  assert.equal(s.days[START].plan.length, 6);
  assert.deepEqual(back.days[START].plan, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
});

test('et ekstra slag kan legges på dagens hull', () => {
  let s = A.open(withHabits(3, { c: { days: 0b0000010 } }), START, 1);
  assert.deepEqual(s.days[START].plan, ['a', 'b']);
  s = A.addToday(s, START, 'c', 2);
  assert.deepEqual(s.days[START].plan, ['a', 'b', 'c']);
  s = A.saveHabit(s, { ...s.habits.a, name: 'Endret' }, START, 3);
  assert.deepEqual(s.days[START].plan, ['a', 'b', 'c'], 'det ekstra slaget blir stående når bagen endres');
});

test('et ekstra slag kan legges på et hull som har mange fra før', () => {
  let s = withHabits(8, { h: { days: 0b0000010 } });
  s = A.open(s, START, 1);
  assert.equal(s.days[START].plan.length, 7);
  assert.equal(A.addToday(s, START, 'h', 2).days[START].plan.length, 8);
});

test('et levert kort kan ikke endres', () => {
  let s = play(withHabits(3), ...Array(18).fill('ff-'));
  s = A.signCard(s, 0, [], D(17), 5);
  assert.equal(A.isLocked(s, D(3)), true);
  assert.equal(A.isLocked(s, D(18)), false);
  assert.equal(A.strike(s, D(3), 'c', { v: 'f' }, 9), s);
  assert.equal(A.unstrike(s, D(3), 'a', 9), s);
  assert.equal(A.toggleMulligan(s, D(3), 9), s);
});

test('når dagens vann er krysset, kan neste legges til i morgen', () => {
  let s = A.addWater(withHabits(3), START, 'Første', '', 1);
  s = A.carryWater(s, A.activeWater(s, START).id, START, 5);
  s = A.addWater(s, D(1), 'Neste', '', 9);
  assert.equal(A.activeWater(s, START).text, 'Første');
  assert.equal(A.activeWater(s, D(1)).text, 'Neste');
  assert.equal(A.waterAge(A.activeWater(s, D(1)), D(1)), 1);
});

test('innstillinger og avviste råd huskes', () => {
  let s = A.setSettings(withHabits(1), { golf: 54, sound: false }, 7);
  assert.equal(s.settings.golf, 54);
  assert.equal(s.settings.haptics, true);
  s = A.dismissTip(s, 'overload', START);
  assert.equal(s.settings.tips.overload, START);
  assert.equal(s.settings.golf, 54);
});

test('en vane kan settes først i sin del av dagen', () => {
  const s = withHabits(3, { a: { slot: 1 }, b: { slot: 1 } });
  const next = A.putFirst(s, 'b', START, 5);
  assert.deepEqual(A.open(next, START).days[START].plan, ['c', 'b', 'a']);
  assert.equal(next.habits.b.slot, 1);
  assert.equal(next.habits.b.t, 5);
});

const idea = (id, over) => ({ id, name: id, full: '', lay: '', icon: 'golf', color: 'gul', cue: '', time: null, slot: 0, days: 127, ...over });

test('starten legger alt i bagen, og første dag får slagene som er igjen av den', () => {
  const s = A.begin(withHabits(0), { golf: 124, why: 'nag', habits: [idea('x'), idea('y', { slot: 1 }), idea('z', { slot: 2 })] }, D(3), 14, 9);
  assert.equal(s.start, D(3));
  assert.deepEqual([s.settings.golf, s.settings.why, s.settings.seen], [124, 'nag', D(3)]);
  assert.deepEqual(Object.values(s.habits).map((h) => [h.id, h.order, h.from]), [['x', 0, D(3)], ['y', 1, D(3)], ['z', 2, D(3)]]);
  assert.deepEqual(s.days[D(3)].plan, ['y', 'z']);
  assert.deepEqual(A.open(s, D(4)).days[D(4)].plan, ['x', 'y', 'z'], 'fra dag to gjelder hele bagen');
});

test('første dag har alltid minst ett slag', () => {
  const late = A.begin(withHabits(0), { golf: null, why: null, habits: [idea('x'), idea('y')] }, START, 22, 9);
  assert.deepEqual(late.days[START].plan, ['y']);
  const other = A.begin(withHabits(0), { golf: null, why: null, habits: [idea('x', { days: 2 })] }, START, 9, 9);
  assert.deepEqual(other.days[START].plan, ['x']);
});

test('et levert kort rører seg ikke når bagen endres, eller når noe legges til', () => {
  let s = A.open(play(withHabits(3), 'fff'), START, 1);
  s = A.signCard(s, 0, [[0, 0, 1, 1]], START, 50);
  const ny = A.saveHabit(s, { id: 'n', name: 'Ny', slot: 0, days: 127, color: 'blue', icon: 'golf' }, START, 60);
  assert.ok(ny.habits.n, 'vanen ligger i bagen');
  assert.deepEqual(ny.days[START].plan, ['a', 'b', 'c']);
  assert.deepEqual(A.archiveHabit(s, 'a', START, 60).days[START].plan, ['a', 'b', 'c']);
  s.habits.x = { ...s.habits.a, id: 'x', days: 0 };
  assert.equal(A.addToday(s, START, 'x', 60), s);
});

test('når dagens hull er spilt, begynner en ny vane i morgen', () => {
  const s = A.saveHabit(A.open(play(withHabits(2), 'ff'), START, 1), { id: 'n', name: 'Ny', slot: 2, days: 127, color: 'blue', icon: 'golf' }, START, 9);
  assert.deepEqual(s.days[START].plan, ['a', 'b']);
  assert.deepEqual(A.open(s, D(1), 10).days[D(1)].plan, ['a', 'b', 'n']);
});

test('en ny morgenvane lagt inn på kvelden begynner i morgen, en kveldsvane begynner nå', () => {
  const s = A.open(withHabits(1), START, 1), ny = (id, slot) => ({ id, name: id, slot, days: 127, color: 'blue', icon: 'golf' });
  assert.equal(A.late(s, ny('m', 0), START, 20), 'over');
  assert.deepEqual(A.saveHabit(s, ny('m', 0), START, 9, 20).days[START].plan, ['a']);
  assert.equal(A.late(s, ny('k', 2), START, 20), null);
  assert.deepEqual(A.saveHabit(s, ny('k', 2), START, 9, 20).days[START].plan, ['a', 'k']);
});

test('en vane som alt er på dagens hull blir der når den endres sent på dagen', () => {
  const s = A.open(withHabits(2), START, 1), endret = { ...s.habits.a, name: 'Nytt navn' };
  assert.equal(A.late(s, endret, START, 21), null);
  assert.deepEqual(A.saveHabit(s, endret, START, 9, 21).days[START].plan, ['a', 'b']);
});

test('en vane som hentes inn igjen for sent på dagen, begynner også i morgen', () => {
  const s = A.archiveHabit(A.open(withHabits(2), START, 1), 'a', START, 2);
  assert.deepEqual(A.restoreHabit(s, 'a', START, 3, 21).days[START].plan, ['b']);
  assert.deepEqual(A.restoreHabit(s, 'a', START, 3, 8).days[START].plan, ['a', 'b']);
});

test('uten plass i dagens plan sier appen hvorfor vanen venter', () => {
  const s = A.open(play(withHabits(2), 'ff'), START, 1);
  assert.equal(A.late(s, { id: 'n', slot: 2, days: 127 }, START, 8), 'played');
  assert.equal(A.late(s, { id: 'n', slot: 2, days: 2 }, START, 8), null, 'den gjelder ikke i dag uansett');
});

test('en rettelse får tidspunktet den ble gjort, og beholder treffet', () => {
  let s = A.strike(withHabits(2), START, 'a', { v: 'f', q: 0.9 }, 100);
  s = A.correct(s, START, 'a', 'l', 5000);
  assert.deepEqual(s.days[START].done.a, { v: 'l', q: 0.9, at: 5000 });
  assert.equal(A.correct(s, START, 'a', '-', 6000).days[START].done.a, undefined);
});

test('å ha sett morgenen endrer ikke når innstillingene sist ble endret', () => {
  const s = A.setSettings(withHabits(1), { golf: 120 }, 40), sett = A.markSeen(s, D(1)), avvist = A.dismissTip(s, 'x', D(1));
  assert.equal(sett.settings.seen, D(1));
  assert.equal(sett.settings.t, 40);
  assert.equal(A.markSeen(sett, D(1)), sett);
  assert.equal(avvist.settings.t, 40);
});
