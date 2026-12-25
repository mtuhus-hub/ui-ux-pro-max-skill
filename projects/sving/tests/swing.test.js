import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLOSE, grade, LATEST, ring, strokeCall, strokeMeters, TOP } from '../js/core/swing.js';
import { PURE } from '../js/core/stats.js';
import { makeHole } from '../js/core/hole.js';

test('opp og ned forholder seg som tre til én', () => {
  assert.equal(TOP / (CLOSE - TOP), 3);
});

test('ringen er tre kvart på toppen, full når den lukkes og aldri mer enn full', () => {
  assert.equal(ring(0), 0);
  assert.equal(ring(TOP), 0.75);
  assert.equal(ring(CLOSE), 1);
  assert.equal(ring(LATEST), 1);
});

test('et vanlig trykk er et kontrollert slag uten karakter', () => {
  assert.deepEqual(grade(90), { q: null, word: null });
  assert.deepEqual(grade(480), { q: null, word: null });
});

test('slipp innen seks hundredeler er rent treff', () => {
  for (const ms of [CLOSE - 60, CLOSE, CLOSE + 60]) {
    const g = grade(ms);
    assert.equal(g.word, 'rent treff');
    assert.ok(g.q >= PURE, `${ms} ga ${g.q}`);
  }
  assert.ok(grade(CLOSE - 61).q < PURE);
  assert.ok(grade(CLOSE + 61).q < PURE);
});

test('for tidlig er tynt, for sent er tungt', () => {
  assert.equal(grade(CLOSE - 100).word, 'litt tynt');
  assert.equal(grade(CLOSE - 300).word, 'tynt');
  assert.equal(grade(CLOSE + 100).word, 'litt tungt');
  assert.equal(grade(LATEST).word, 'tungt');
  assert.equal(grade(CLOSE - 300).q, 0);
});

test('lengdene på slagene går opp i hullet når alle treffes rent', () => {
  const hole = makeHole('furumo', 4, 4);
  const sum = [0, 1, 2, 3].reduce((n, k) => n + strokeMeters(hole, k, 4, 1), 0);
  assert.ok(Math.abs(sum - hole.meters) <= 2, `${sum} mot ${hole.meters}`);
  assert.ok(strokeMeters(hole, 0, 4, 0) < strokeMeters(hole, 0, 4, 1));
  const long = makeHole('furumo', 4, 9), all = Array.from({ length: 9 }, (_, k) => strokeMeters(long, k, 9, 1));
  assert.ok(Math.abs(all.reduce((n, m) => n + m, 0) - long.meters) <= 5, `${all} mot ${long.meters}`);
});

test('caddien sier lengde og treff, og er kort når ballen går i', () => {
  const hole = makeHole('furumo', 4, 4), first = strokeMeters(hole, 0, 4, 1);
  assert.equal(strokeCall(hole, 0, 4, { q: 1, word: 'rent treff' }), `${first} m, rent treff`);
  assert.equal(strokeCall(hole, 0, 4, { q: null, word: null }), `${strokeMeters(hole, 0, 4, null)} m`);
  assert.equal(strokeCall(hole, 3, 4, { q: 1, word: 'rent treff' }), 'I hullet');
  assert.equal(strokeCall(hole, 1, 5, { q: null, word: null }, true), 'Over vannet');
});
