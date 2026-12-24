import test from 'node:test';
import assert from 'node:assert/strict';
import { merge, toDocs, fromDocs, validate } from '../js/core/sync.js';
import * as A from '../js/core/actions.js';
import { play, withHabits, START } from './helpers.js';
import { addDays } from '../js/core/dates.js';

test('nyeste versjon av hver dag vinner', () => {
  const base = withHabits(3);
  const phone = A.strike(base, START, 'a', { v: 'f' }, 100);
  const mac = A.strike(base, addDays(START, 1), 'b', { v: 'f' }, 200);
  const m = merge(phone, mac);
  assert.ok(m.days[START].done.a);
  assert.ok(m.days[addDays(START, 1)].done.b);
});

test('slag ført på to enheter samme dag går ikke tapt', () => {
  const base = A.open(withHabits(3), START, 1);
  const phone = A.strike(base, START, 'a', { v: 'f' }, 100);
  const mac = A.strike(base, START, 'b', { v: 'f' }, 200);
  const m = merge(phone, mac);
  assert.deepEqual(Object.keys(m.days[START].done).sort(), ['a', 'b']);
});

test('et angret slag kommer ikke tilbake fra den andre enheten', () => {
  const base = A.strike(withHabits(3), START, 'a', { v: 'f' }, 100);
  const undone = A.unstrike(base, START, 'a', 300);
  assert.equal(merge(undone, base).days[START].done.a, undefined);
  assert.equal(merge(base, undone).days[START].done.a, undefined);
});

test('fletting gir samme svar uansett rekkefølge', () => {
  const base = withHabits(3);
  const a = A.setNote(A.strike(base, START, 'a', { v: 'f' }, 100), START, 'fra telefon', 150);
  const b = A.addWater(A.strike(base, START, 'b', { v: 'l' }, 120), START, 'Ringe', '', 130);
  assert.deepEqual(merge(a, b), merge(b, a));
});

test('tidligste startdag vinner', () => {
  const a = withHabits(1), b = withHabits(1);
  b.start = addDays(START, -3);
  assert.equal(merge(a, b).start, addDays(START, -3));
});

test('dokumentene kan settes sammen igjen til samme tilstand', () => {
  let s = A.strike(withHabits(3), START, 'a', { v: 'f', q: 0.9 }, 100);
  s = A.addWater(s, START, 'Ringe', 'Hei', 110);
  s = A.strike(s, '2027-02-01', 'b', { v: 'l' }, 120);
  const docs = toDocs(s);
  assert.deepEqual(Object.keys(docs).sort(), ['bag', 'days-2027-01', 'days-2027-02', 'main']);
  assert.deepEqual(fromDocs(docs), s);
});

test('en ødelagt sikkerhetskopi avvises', () => {
  assert.equal(validate(null), null);
  assert.equal(validate({ hei: 1 }), null);
  assert.equal(validate({ v: 1, start: 'i går', habits: {}, days: {} }), null);
});

test('en gyldig sikkerhetskopi får det som mangler', () => {
  const s = withHabits(2);
  delete s.waters;
  delete s.settings.tips;
  const v = validate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(v.waters, {});
  assert.deepEqual(v.settings.tips, {});
  assert.equal(v.habits.a.name, 'A');
});

test('et råd avvist på den ene enheten er avvist på begge', () => {
  const base = withHabits(1);
  const a = A.dismissTip(base, 'water', START, 5);
  const b = A.dismissTip(base, 'overload', START, 9);
  assert.deepEqual(Object.keys(merge(a, b).settings.tips).sort(), ['overload', 'water']);
});

test('stengt bane som ble åpnet igjen, forblir åpen etter fletting', () => {
  const shut = A.closeCourse(withHabits(1), START, 1);
  const open = A.openCourse(shut, addDays(START, 2), 5);
  assert.equal(merge(shut, open).closed[0].to, addDays(START, 2));
  assert.equal(merge(open, shut).closed[0].to, addDays(START, 2));
});

test('søppel inni en ellers gyldig sikkerhetskopi siles ut', () => {
  const s = JSON.parse(JSON.stringify(withHabits(1)));
  s.habits.bad = { id: 'bad', name: 12 };
  s.days['ikke en dato'] = { done: {} };
  s.days[START] = { plan: ['a'], done: { a: { v: 'f', at: 1 }, b: { v: '<b>' } }, t: 1 };
  s.settings.golf = 'fem';
  const v = validate(s);
  assert.deepEqual(Object.keys(v.habits), ['a']);
  assert.deepEqual(Object.keys(v.days), [START]);
  assert.deepEqual(Object.keys(v.days[START].done), ['a']);
  assert.equal(v.settings.golf, null);
});

test('en ny start vinner helt over det som var før', () => {
  const old = play(withHabits(3), 'fff'), fresh = { ...withHabits(1), gen: 2 };
  assert.deepEqual(merge(old, fresh), fresh);
  assert.deepEqual(merge(fresh, old), fresh);
});

test('dokumenter fra før en ny start blir ikke lest', () => {
  const old = toDocs(play(withHabits(3), 'fff')), fresh = { ...withHabits(1), gen: 2 };
  assert.deepEqual(fromDocs({ ...old, ...toDocs(fresh) }), fresh);
});

test('dokumenter uten hoveddelen er ikke noe å stole på', () => {
  const { main, ...rest } = toDocs(play(withHabits(3), 'fff'));
  assert.equal(fromDocs(rest), null);
  assert.equal(fromDocs({ main, bag: { ...rest.bag, gen: 4 } }), null);
});

test('bom rettet tilbake til slått på en tidligere dag overlever fletting', () => {
  const base = A.strike(withHabits(2), START, 'a', { v: 'f' }, 100), i2 = addDays(START, 1);
  assert.ok(i2);
  const bom = A.correct(base, START, 'a', '-', 200), igjen = A.correct(bom, START, 'a', 'f', 300);
  assert.ok(merge(igjen, bom).days[START].done.a);
  assert.ok(merge(bom, igjen).days[START].done.a);
});

test('en enhet som har ligget ubrukt, tar ikke med seg gamle innstillinger når den åpnes', () => {
  const base = A.setSettings(withHabits(1), { golf: 180 }, 10);
  const phone = A.setSettings(base, { golf: 120, look: 'dark' }, 500);
  const old = A.markSeen(base, addDays(START, 9));
  for (const m of [merge(phone, old), merge(old, phone)]) {
    assert.equal(m.settings.golf, 120);
    assert.equal(m.settings.look, 'dark');
    assert.equal(m.settings.seen, addDays(START, 9), 'og morgenen er sett på begge');
  }
});
