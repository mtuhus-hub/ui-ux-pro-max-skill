import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, courseById } from '../js/core/courses.js';
import { makeHole, SPOTS } from '../js/core/hole.js';
import { holeMap } from '../js/core/map.js';

const every = (fn) => { for (const c of COURSES) for (let n = 1; n <= 18; n++) fn(c, n); };

test('seks baner med 18 hull hver, alle med eget navn og egen beskjed', () => {
  assert.equal(COURSES.length, 6);
  const names = new Set(), notes = new Set();
  every((c, n) => { const h = c.holes[n - 1]; names.add(h.name); notes.add(h.note); });
  assert.equal(names.size, 108);
  assert.equal(notes.size, 108);
});

test('beskjedene holder tonen: korte, ingen utropstegn, ingen tankestrek', () => {
  every((c, n) => {
    const { name, note } = c.holes[n - 1];
    assert.ok(note.length <= 82, `${name}: ${note.length}`);
    assert.match(note, /[.]$/, name);
    assert.doesNotMatch(note + name, /[!–—→·]/, name);
  });
});

test('ukjent bane faller tilbake til den første', () => {
  assert.equal(courseById('finnes ikke').id, 'furumo');
});

test('samme hull ser likt ut hver gang', () => {
  const a = makeHole('furumo', 4, 4), b = makeHole('furumo', 4, 4);
  assert.deepEqual(a.trees, b.trees);
  assert.equal(a.height(3, -20), b.height(3, -20));
  assert.notDeepEqual(a.trees, makeHole('furumo', 5, 4).trees);
});

test('hullet blir lengre med flere slag', () => {
  const [a, b, c] = [3, 4, 5].map((par) => makeHole('vidda', 1, par));
  assert.ok(a.length < b.length && b.length < c.length);
  assert.ok(a.meters >= 95 && a.meters <= 210, String(a.meters));
  assert.ok(c.meters >= 430 && c.meters <= 560, String(c.meters));
  const [six, ten] = [6, 10].map((par) => makeHole('vidda', 1, par));
  assert.ok(c.meters < six.meters && six.meters < ten.meters, 'også når dagen har mer enn fem slag');
  assert.ok(six.meters >= 550 && six.meters <= 700, String(six.meters));
  assert.equal(six.id, c.id, 'det er det samme hullet, så scenen bygges ikke på nytt');
  assert.equal(makeHole('vidda', 1, 6), six);
});

test('ballen lander aldri i sand eller vann, og alltid på kortklipt gress', () => {
  every((c, n) => {
    for (const par of [3, 4, 5]) {
      const h = makeHole(c.id, n, par);
      for (const total of [par, par + 1]) SPOTS[total].forEach((_, k) => {
        const p = h.spot(k, total), at = `${c.id} ${n} par ${par}, slag ${k} av ${total}`;
        assert.ok(h.sand(p.x, p.z) > 0.25, `sand: ${at}`);
        assert.ok(h.water(p.x, p.z) > 0.35, `vann: ${at}`);
        assert.ok(h.hazard.sd(p.x, p.z) > 0.35, `vannhinder: ${at}`);
        if (k) assert.ok(h.fairway(p.x, p.z) < 0 || h.green.sd(p.x, p.z) < 0, `rough: ${at}`);
      });
    }
  });
});

test('også med mange slag ligger ballen tørt, etter vannhinderet og for seg selv', () => {
  every((c, n) => {
    const h = makeHole(c.id, n, 14);
    for (let total = 7; total <= 15; total++) {
      const all = Array.from({ length: total + 1 }, (_, k) => h.spot(k, total));
      all.forEach((p, k) => {
        const at = `${c.id} ${n}, slag ${k} av ${total}`;
        assert.ok(h.sand(p.x, p.z) > 0.25, `sand: ${at}`);
        assert.ok(h.water(p.x, p.z) > 0.35, `vann: ${at}`);
        assert.ok(h.hazard.sd(p.x, p.z) > 0.35, `vannhinder: ${at}`);
        if (!k) return;
        assert.ok(h.fairway(p.x, p.z) < 0 || h.green.sd(p.x, p.z) < 0, `rough: ${at}`);
        assert.ok(p.t > all[k - 1].t && p.t > h.hazard.far, `rekkefølge: ${at}`);
        assert.ok(Math.hypot(p.x - all[k - 1].x, p.z - all[k - 1].z) > 1, `oppå hverandre: ${at}`);
      });
      assert.deepEqual([all[0].x, all[0].z, all[total].x, all[total].z], [0, 0, h.flag.x, h.flag.z]);
    }
  });
});

test('flagget står på greenen, og siste slag ligger i koppen', () => {
  every((c, n) => {
    const h = makeHole(c.id, n, 4);
    assert.ok(h.green.sd(h.flag.x, h.flag.z) < -1);
    const p = h.spot(4, 4);
    assert.deepEqual([p.x, p.z], [h.flag.x, h.flag.z]);
  });
});

test('trær og bygninger står aldri i spillelinjen', () => {
  every((c, n) => {
    const h = makeHole(c.id, n, 4);
    for (const t of [...h.trees, ...h.props]) {
      if (t.kind === 'bridge') continue;
      const at = `${c.id} ${n} ${t.kind}`;
      assert.ok(h.fairway(t.x, t.z) > 0.6, at);
      assert.ok(h.green.sd(t.x, t.z) > 0.8, at);
      assert.ok(h.water(t.x, t.z) > 0.2 || t.kind === 'boat', at);
      assert.ok(Math.hypot(t.x, t.z) > 2.5, at);
    }
  });
});

test('vannhinderet ligger på tvers av linja mellom utslaget og første landing', () => {
  every((c, n) => {
    for (const par of [3, 4, 5]) {
      const h = makeHole(c.id, n, par), z = h.hazard;
      assert.ok(z.near > 0 && z.far < SPOTS[par + 1][1], `${c.id} ${n}`);
      const mid = h.at((z.near + z.far) / 2);
      assert.ok(z.sd(mid.x, mid.z) < 0);
    }
  });
});

test('bakken er sammenhengende: ingen hopp i høyden', () => {
  every((c, n) => {
    const h = makeHole(c.id, n, 4);
    for (let z = 6; z > -h.length - 10; z -= 0.5) {
      const a = h.height(0, z), b = h.height(0, z - 0.5);
      assert.ok(Number.isFinite(a));
      assert.ok(Math.abs(a - b) < 1.1, `${c.id} ${n} ved ${z}: ${a} ${b}`);
    }
  });
});

test('hvert hull kan tegnes som kart', () => {
  every((c, n) => {
    const m = holeMap(makeHole(c.id, n, 3 + (n % 3)));
    assert.doesNotMatch(JSON.stringify(m), /null|NaN|undefined/, `${c.id} ${n}`);
    const [x, z, w, h] = m.box.split(' ').map(Number);
    assert.ok(m.flag[0] > x && m.flag[0] < x + w && m.flag[1] > z && m.flag[1] < z + h, 'flagget er innenfor kartet');
    assert.ok(0 > x && 0 < x + w && 0 < z + h, 'utslaget er innenfor kartet');
  });
});

test('lufta er tykk der hullet sier det, og klar ellers', () => {
  const hazy = [];
  every((c, n) => { const { air } = makeHole(c.id, n, 4); if (air[1] > 1) hazy.push(c.holes[n - 1].name); });
  assert.deepEqual(hazy, ['Frostrøyk', 'Støvføyka']);
  const smoke = makeHole('rimfrost', 6, 4).air, dust = makeHole('rodsand', 11, 4).air;
  assert.equal(smoke[0], smoke[1], 'frostrøyken ligger der hele tiden');
  assert.ok(dust[0] < 2 && dust[1] > dust[0] * 2, 'støvet kommer og går over');
});

test('ingen beskjed sier hvor langt hullet er, for det bestemmer antall vaner', () => {
  every((c, n) => { const { name, note } = c.holes[n - 1]; assert.doesNotMatch(note, /kort hull|langt hull|^langt,/i, name); });
});
