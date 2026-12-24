import test from 'node:test';
import assert from 'node:assert/strict';
import { shot, BALL } from '../js/core/flight.js';

const flat = () => 0, hill = (x, z) => -z * 0.1 + Math.sin(x) * 0.2;
const at = (s, i) => [s.pts[i * 3], s.pts[i * 3 + 1], s.pts[i * 3 + 2]];
const close = (a, b, d = 0.02) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < d, `${a} mot ${b}`));

test('ballen begynner og slutter der den skal, for alle slags slag', () => {
  for (const [kind, len] of [['full', 24], ['chip', 6], ['putt', 2.4]]) {
    const s = shot({ from: { x: 0, z: 0 }, to: { x: 1, z: -len }, ground: hill, kind, curve: 0.8 });
    close(at(s, 0), [0, BALL, 0]);
    close(at(s, s.n - 1), [1, hill(1, -len) + BALL, -len]);
  }
});

test('ballen går aldri gjennom bakken', () => {
  const s = shot({ from: { x: 0, z: 0 }, to: { x: 3, z: -26 }, ground: hill, kind: 'full' });
  for (let i = 0; i < s.n; i++) { const [x, y, z] = at(s, i); assert.ok(y >= hill(x, z) + BALL - 1e-4, `${i}`); }
});

test('et fullt slag går høyere enn en chip, og en putt holder seg på bakken', () => {
  const top = (kind, z) => { const s = shot({ from: { x: 0, z: 0 }, to: { x: 0, z }, ground: flat, kind }); let m = 0; for (let i = 0; i < s.n; i++) m = Math.max(m, at(s, i)[1]); return m; };
  assert.ok(top('full', -22) > 3.5);
  assert.ok(top('chip', -6) > 0.8 && top('chip', -6) < 3);
  assert.ok(top('putt', -3) <= BALL + 1e-4);
});

test('landingen kommer etter flukten og før ballen ligger stille', () => {
  const s = shot({ from: { x: 0, z: 0 }, to: { x: 0, z: -22 }, ground: flat, kind: 'full' });
  assert.ok(s.land > s.n * 0.4 && s.land < s.n * 0.85);
  assert.ok(Math.abs(at(s, s.land)[1] - BALL) < 0.05);
  assert.ok(s.time > 1.6 && s.time < 3.2, String(s.time));
});

test('når ballen går i hullet, faller den til slutt', () => {
  const s = shot({ from: { x: 0, z: 0 }, to: { x: 0, z: -2 }, ground: flat, kind: 'putt', holed: true });
  assert.ok(at(s, s.n - 1)[1] < -0.1);
  assert.ok(s.cup > 0 && s.cup < s.n);
});
