// A hole as numbers: the line of play, the shapes on the ground, the terrain and what stands on it.
// The tee is at the origin and the hole runs towards negative z. The same hole draws both the
// small maps and the 3D scene, so what you see on the card is what you play.

import { courseById } from './courses.js';

const LENGTH = { 3: 30, 4: 44, 5: 58 };
const METRES = { 3: [104, 92], 4: [292, 126], 5: [448, 100] };
const EXTRA = 120; // metres for each stroke past five
const HALF = 3.7; // half the width of a normal fairway
const SEGMENTS = 64;

// How far along the hole the ball lies after each stroke. The last one is a putt, the one before
// it finds the green. Crossing the hazard is a stroke of its own, hence six. With more strokes than
// that they come closer and closer, and the first one still clears the hazard.
export const SPOTS = {
  1: [0, 1],
  2: [0, 0.93, 1],
  3: [0, 0.62, 0.92, 1],
  4: [0, 0.5, 0.82, 0.95, 1],
  5: [0, 0.38, 0.66, 0.86, 0.95, 1],
  6: [0, 0.32, 0.56, 0.76, 0.9, 0.96, 1],
};
const alongOf = (k, total) => 0.27 + 0.69 * (1 - (1 - (k - 1) / (total - 2)) ** 1.15);

// What grows on each course, and how the land lies.
const LAND = {
  furumo: { roll: 0.7, valley: 1.5, cell: 2.5, near: 2.4, fill: 0.72, grows: [['spruce', 0.56], ['pine', 0.34], ['birch', 0.1]] },
  ytterst: { roll: 1.25, valley: 0.5, cell: 3.4, near: 2, fill: 0.34, grows: [['marram', 0.86], ['boulder', 0.14]], pot: 0.85 },
  vidda: { roll: 1.05, valley: 2, cell: 2.7, near: 1.8, fill: 0.42, grows: [['dwarf', 0.7], ['autumn', 0.2], ['boulder', 0.1]] },
  rimfrost: { roll: 0.7, valley: 1.6, cell: 2.7, near: 2.4, fill: 0.62, grows: [['snowspruce', 0.94], ['boulder', 0.06]] },
  midnatt: { roll: 0.95, valley: 1.1, cell: 3.3, near: 2.2, fill: 0.36, grows: [['birch', 0.4], ['dwarf', 0.4], ['boulder', 0.2]] },
  rodsand: { roll: 0.75, valley: 1.2, cell: 3.3, near: 2, fill: 0.34, grows: [['cactus', 0.34], ['agave', 0.34], ['drybush', 0.2], ['boulder', 0.12]] },
};

// ---------- Small helpers ----------

export function random(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function noise2(seed) {
  const r = random(seed), table = Float32Array.from({ length: 256 }, r);
  const at = (i, j) => table[(Math.imul(i, 73) + Math.imul(j, 151) + (Math.imul(i, j) >> 3)) & 255];
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b) * 2 - 1;
  };
}

// A soft, uneven round shape. sd is the distance to its edge, negative inside.
function blob(x, z, r, rnd, { wobble = 0.12, wide = 1, turn = 0 } = {}) {
  const k = [2, 3, 5].map((n) => [n, (wobble * (0.6 + rnd() * 0.7)) / (n - 0.6), rnd() * 6.283]);
  const edge = (a) => k.reduce((sum, [n, amp, ph]) => sum + amp * Math.cos(n * a + ph), 1) * r;
  const c = Math.cos(turn), s = Math.sin(turn);
  return {
    x, z, r,
    sd(px, pz) {
      const dx = px - x, dz = pz - z, u = (dx * c + dz * s) / wide, v = dz * c - dx * s;
      return Math.hypot(u, v) - edge(Math.atan2(v, u));
    },
    outline(n = 40, grow = 0) {
      return Array.from({ length: n }, (_, i) => {
        const a = (i / n) * 6.28318, e = edge(a) + grow, u = Math.cos(a) * e * wide, v = Math.sin(a) * e;
        return [x + u * c - v * s, z + u * s + v * c];
      });
    },
  };
}

// ---------- The hole ----------

const cache = new Map();

// More than five strokes are played on the hole for five. It only gets more metres, so every stroke still goes somewhere.
export function makeHole(courseId, n, par) {
  const course = courseById(courseId), id = `${course.id}-${n}-${par}`;
  if (!cache.has(id)) {
    const hole = par > 5 ? makeHole(courseId, n, 5) : build(course, n, clamp(par, 3, 5), `${course.id}-${n}-${clamp(par, 3, 5)}`);
    if (cache.size > 40) cache.delete(cache.keys().next().value);
    cache.set(id, par > 5 ? { ...hole, par, meters: hole.meters + (par - 5) * EXTRA } : hole);
  }
  return cache.get(id);
}

function build(course, n, par, id) {
  const shape = course.holes[n - 1], land = LAND[course.id];
  const rnd = random(id), noise = noise2('land' + id);
  const scale = LENGTH[par];

  // ----- The line of play, as evenly spaced points -----
  const ctrl = [[0, 0], [shape.p[0] * scale, -scale / 3], [shape.p[1] * scale, (-scale * 2) / 3], [shape.p[2] * scale, -scale]];
  const ends = [[-ctrl[1][0] * 0.4, scale / 3], ...ctrl, [2 * ctrl[3][0] - ctrl[2][0], (-scale * 4) / 3]];
  const raw = [];
  for (let i = 1; i < 4; i++) for (let j = 0; j < 40; j++) raw.push(catmull(ends[i - 1], ends[i], ends[i + 1], ends[i + 2], j / 40));
  raw.push(ctrl[3]);
  const run = [0];
  for (let i = 1; i < raw.length; i++) run.push(run[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const length = run[run.length - 1];
  const line = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
    const want = (i / SEGMENTS) * length;
    let j = 1;
    while (j < run.length - 1 && run[j] < want) j++;
    const f = (want - run[j - 1]) / (run[j] - run[j - 1]);
    return [lerp(raw[j - 1][0], raw[j][0], f), lerp(raw[j - 1][1], raw[j][1], f)];
  });

  // A point on the line, t from 0 at the tee to 1 at the green, with its direction.
  function at(t) {
    const f = t * SEGMENTS, i = clamp(Math.floor(f), 0, SEGMENTS - 1), u = f - i;
    const [x0, z0] = line[i], [x1, z1] = line[i + 1], d = length / SEGMENTS;
    return { x: x0 + (x1 - x0) * u, z: z0 + (z1 - z0) * u, dx: (x1 - x0) / d, dz: (z1 - z0) / d };
  }

  // Where a point is, seen from the line: how far along, how far off, and to which side (right is +).
  function near(x, z) {
    let best = Infinity, at = 0;
    for (let i = 0; i <= SEGMENTS; i += 4) {
      const d = (line[i][0] - x) ** 2 + (line[i][1] - z) ** 2;
      if (d < best) { best = d; at = i; }
    }
    best = Infinity;
    let t = 0, lat = 0;
    for (let i = Math.max(0, at - 4); i < Math.min(SEGMENTS, at + 4); i++) {
      const [x0, z0] = line[i], ex = line[i + 1][0] - x0, ez = line[i + 1][1] - z0, l2 = ex * ex + ez * ez;
      let f = ((x - x0) * ex + (z - z0) * ez) / l2;
      f = clamp(f, i === 0 ? -99 : 0, i === SEGMENTS - 1 ? 99 : 1);
      const ox = x - x0 - ex * f, oz = z - z0 - ez * f, d = ox * ox + oz * oz;
      if (d < best) { best = d; t = (i + f) / SEGMENTS; lat = Math.sqrt(d) * (ex * oz - ez * ox >= 0 ? 1 : -1); }
    }
    return { t, lat, d: Math.abs(lat) };
  }

  const beside = (t, lat) => { const p = at(t); return { x: p.x - p.dz * lat, z: p.z + p.dx * lat }; };

  // ----- Fairway and green -----
  const ph = [rnd() * 6.283, rnd() * 6.283];
  const greenR = par === 3 ? 4 : 4.3;
  const from = 6.6 / length, to = 1 - (greenR + 0.1) / length;
  const half = (t) => HALF * shape.w * (1 + 0.13 * Math.sin(t * 9 + ph[0]) + 0.07 * Math.sin(t * 19 + ph[1])) * lerp(1, 0.78, smooth(0.8, 0.95, t));
  function fairwayOf(p, x, z) {
    if (p.t >= from && p.t <= to) return p.d - half(p.t);
    const t = clamp(p.t, from, to), c = at(t);
    return Math.hypot(x - c.x, z - c.z) - half(t);
  }
  const fairway = (x, z) => fairwayOf(near(x, z), x, z);

  const pin = at(1);
  const green = blob(pin.x, pin.z, greenR, rnd, { wobble: 0.14, wide: 1.12, turn: rnd() * 3.14 });
  const fa = rnd() * 6.283, fr = 0.4 + rnd() * 0.8;
  const flag = { x: pin.x + Math.cos(fa) * fr, z: pin.z + Math.sin(fa) * fr };

  // ----- Where the ball comes to rest -----
  const jitter = Array.from({ length: 8 }, () => rnd() * 2 - 1);
  // aside goes from -1 to 1.
  function lie(t, aside) {
    if (t === 0) return { x: 0, z: 0, t };
    if (t === 1) return { x: flag.x, z: flag.z, t };
    const back = (1 - t) * length;
    if (back > greenR + 0.4) return { ...beside(t, aside * half(t) * 0.32), t };
    // On the green: that far from the flag, back towards the tee and a little to one side.
    let a = Math.atan2(-pin.dz, -pin.dx) + aside * 0.7, r = back;
    let p = { x: flag.x + Math.cos(a) * r, z: flag.z + Math.sin(a) * r, t };
    while (green.sd(p.x, p.z) > -0.45 && r > 1) { r -= 0.15; p = { x: flag.x + Math.cos(a) * r, z: flag.z + Math.sin(a) * r, t }; }
    return p;
  }
  const spot = (k, total) => (SPOTS[total] ? lie(SPOTS[total][k], jitter[k]) : crowd(total)[k]);
  // The ground is made for the spots above. When there are more balls than that, each one moves along the line until it
  // lies on short grass, clear of water and sand and of the ball before it.
  const crowds = {};
  function crowd(total) {
    if (crowds[total]) return crowds[total];
    const luck = random(`${id} ${total}`), all = [lie(0)];
    for (let k = 1; k < total; k++) {
      const t = alongOf(k, total), aside = luck() * 2 - 1, last = all[k - 1], near = k === total - 1 ? [last, flag] : [last];
      const good = (p) => p.t > last.t && water(p.x, p.z) > 0.5 && sand(p.x, p.z) > 0.4 && hazard.sd(p.x, p.z) > 0.5
        && Math.min(fairway(p.x, p.z), green.sd(p.x, p.z)) < -0.3 && near.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > 1.3);
      let p = null;
      for (let i = 0; i < 100 && !(p && good(p)); i++) p = lie(t + (i % 2 ? 1 : -1) * Math.ceil((i % 25) / 2) * 0.0035, [aside, -aside, 1, -1][Math.floor(i / 25)]);
      all.push(p);
    }
    return (crowds[total] = [...all, lie(1)]);
  }
  const rests = [par, par + 1].flatMap((total) => SPOTS[total].slice(1, -1).map((_, k) => spot(k + 1, total)));

  // ----- Water -----
  const seaSpec = shape.v.find((v) => v[0] === 'sea');
  const waters = shape.v.map((v) => {
    if (v[0] === 'sea') {
      const [, side, gap] = v, wave = noise2('sea' + id);
      const edge = (z) => HALF * shape.w + gap + wave(z * 0.11, 3) * 1.3 + wave(z * 0.34, 9) * 0.45;
      return { kind: 'sea', side, level: -1.15, bank: 2.6, deep: 2.4, edge, sd: (x, z, p = near(x, z)) => edge(z) - side * p.lat };
    }
    if (v[0] === 'pond') {
      const [, t, side, size] = v, r = 2.5 * size;
      let lat = side * HALF;
      // Slide it out until no ball can come to rest in it.
      const c = () => beside(t, lat);
      while (rests.some((p) => Math.hypot(p.x - c().x, p.z - c().z) < r * 1.28 + 0.7)) lat += Math.sign(side) * 0.3;
      const b = blob(c().x, c().z, r, rnd, { wobble: 0.16, wide: 1.14, turn: rnd() * 3 });
      return { kind: 'pond', bank: 1.7, deep: 1.1, ...b };
    }
    // A creek crosses between two landing spots, wherever the hole has room for it.
    const [, want, slant] = v;
    const stops = [...new Set([par, par + 1].flatMap((total) => SPOTS[total]))].sort((a, b) => a - b).filter((t) => t > 0.36 || t === 0);
    const gaps = stops.slice(1).map((t, i) => [stops[i], t]).filter(([a, b]) => a > 0 && (b - a) * length > 5);
    const [a, b] = gaps.reduce((g, h) => (Math.abs((h[0] + h[1]) / 2 - want) < Math.abs((g[0] + g[1]) / 2 - want) ? h : g));
    const c = at((a + b) / 2), dir = Math.atan2(c.dz, c.dx) + Math.PI / 2 + slant * 0.7;
    const cos = Math.cos(dir), sin = Math.sin(dir), phase = rnd() * 6.283, reach = 27;
    const bend = (u) => (Math.sin(u * 0.3 + phase) - Math.sin(phase)) * 1.05 * smooth(1, 7, Math.abs(u));
    return {
      kind: 'creek', x: c.x, z: c.z, t: (a + b) / 2, dir, reach, bank: 1.5, deep: 0.5, half: 0.72,
      path: (u, v = 0) => { const w = bend(u) + v; return [c.x + cos * u - sin * w, c.z + sin * u + cos * w]; },
      sd(x, z) {
        const dx = x - c.x, dz = z - c.z, u = dx * cos + dz * sin, w = dz * cos - dx * sin;
        return Math.max(Math.abs(w - bend(u)) - 0.72, Math.abs(u) - reach);
      },
    };
  });
  const water = (x, z, p) => waters.reduce((m, w) => Math.min(m, w.sd(x, z, p)), 99);

  // ----- The hazard you put there yourself, in front of the tee -----
  const first = SPOTS[par + 1][1] * length, reachIn = Math.min(3, first * 0.2);
  const tight = seaSpec && seaSpec[2] < 5.5;
  const hz = beside((first * 0.5 + 0.7) / length, tight ? -seaSpec[1] * 1.6 : 0), hzDir = at((first * 0.5) / length);
  const hazard = {
    ...blob(hz.x, hz.z, reachIn, rnd, { wobble: 0.13, wide: tight ? 1.6 : 2.15, turn: Math.atan2(hzDir.dz, hzDir.dx) + Math.PI / 2 }),
    kind: 'hazard', bank: 1.5, deep: 0.9,
  };
  hazard.near = edgeOf(hazard, at, (first * 0.5) / length, -1);
  hazard.far = edgeOf(hazard, at, (first * 0.5) / length, 1);

  // ----- Sand -----
  const bunkers = [];
  for (const [t, side, size] of shape.s) {
    const r = 1.35 * size, wide = 1.2 + rnd() * 0.35, reach = r * wide * 1.12;
    let lat = side * (t > 0.86 ? 3.5 : half(t) * 1.02), p = beside(t, lat);
    const blocked = () => rests.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < reach + 0.6) || green.sd(p.x, p.z) < reach + 0.15;
    while (blocked() && Math.abs(lat) < 14) { lat += Math.sign(side) * 0.2; p = beside(t, lat); }
    const d = at(t);
    if (water(p.x, p.z) > reach + 0.3) bunkers.push(blob(p.x, p.z, r, rnd, { wobble: 0.2, wide, turn: Math.atan2(d.dz, d.dx) + (rnd() - 0.5) }));
  }
  const sand = (x, z) => bunkers.reduce((m, b) => Math.min(m, b.sd(x, z)), 99);

  // ----- Terrain -----
  const rise = shape.r;
  function bare(x, z, p = near(x, z), f = fairwayOf(p, x, z)) {
    const off = smooth(-1.5, 9, f);
    let y = rise * smooth(0.02, 0.94, p.t);
    y += (noise(x * 0.075, z * 0.075) + noise(x * 0.17 + 40, z * 0.17) * 0.42) * land.roll * lerp(0.26, 1, off);
    y += land.valley * smooth(4, 24, f);
    return y;
  }
  const greenY = bare(pin.x, pin.z) + 0.3, teeY = bare(0, 0) + 0.34;
  const tilt = [(rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05];
  const beds = [...waters.filter((w) => w.kind !== 'sea'), hazard];
  function dry(x, z, p, f) {
    let y = bare(x, z, p, f);
    y = lerp(y, greenY + (x - pin.x) * tilt[0] + (z - pin.z) * tilt[1], smooth(3, -0.4, green.sd(x, z)));
    return lerp(y, teeY, smooth(3.6, 1.7, Math.hypot(x * 1.15, z * 0.85 - 0.3)));
  }
  for (const w of beds) {
    const ring = w.kind === 'creek' ? [-6, -3, 0, 3, 6].map((u) => w.path(u)) : w.outline(16);
    w.level = Math.min(...ring.map(([x, z]) => dry(x, z))) - (w.kind === 'creek' ? 0.42 : 0.1);
  }
  const bed = (y, w, sd) => (sd > 0
    ? lerp(w.level + 0.07, y, smooth(0, w.bank, sd))
    : w.level + 0.07 - (0.07 + w.deep) * smooth(0, w.bank, -sd));

  function height(x, z) {
    const p = near(x, z), f = fairwayOf(p, x, z);
    let y = dry(x, z, p, f);
    for (const b of bunkers) {
      const d = b.sd(x, z);
      if (d < 1) y += 0.12 * smooth(1, 0.1, d) - (land.pot ?? 0.5) * smooth(0.08, -0.7, d);
    }
    for (const w of waters) { const d = w.sd(x, z, p); if (d < w.bank) y = bed(y, w, d); }
    return y;
  }
  // The hollow where the hazard fills in. Kept apart, since it is only there when there is water in it.
  const hollow = (x, z, y = height(x, z)) => { const d = hazard.sd(x, z); return d < hazard.bank ? bed(y, hazard, d) : y; };

  // ----- What stands there -----
  const props = [];
  for (let [kind, t, side] of shape.o) {
    let p, sea = seaSpec && waters.find((w) => w.kind === 'sea');
    if (kind === 'bridge') {
      const c = waters.find((w) => w.kind === 'creek');
      props.push({ kind, x: c.x, z: c.z, y: c.level, turn: c.dir, size: 1 });
      continue;
    }
    if (sea && ['boathouse', 'rorbu', 'rack'].includes(kind)) {
      t = Math.max(t, 1.05) + Math.abs(side) * 0.02;
      side = (sea.side * (sea.edge(at(t).z) - 2.1)) / HALF;
    }
    if (sea && kind === 'boat') side = (sea.side * (sea.edge(at(t).z) + 2.6)) / HALF;
    p = beside(t, side * HALF);
    const d = at(t), reach = { lodge: 3, cabin: 2.4, boathouse: 2, rorbu: 2, mesa: 7, lighthouse: 1.6, shelter: 1.6 }[kind] ?? 1;
    if (kind !== 'boat') for (let i = 0; i < 60 && (fairway(p.x, p.z) < reach || green.sd(p.x, p.z) < reach + 0.4); i++) { side += Math.sign(side) * 0.1; p = beside(t, side * HALF); }
    if (kind !== 'boat' && water(p.x, p.z) < 0.9) continue;
    props.push({ kind, x: p.x, z: p.z, y: kind === 'boat' ? sea?.level ?? 0 : height(p.x, p.z), turn: Math.atan2(d.dx, d.dz) + (side > 0 ? -1 : 1) * 1.2, size: 0.9 + rnd() * 0.25, side: Math.sign(side) });
  }

  const trees = [];
  const cover = noise2('trees' + id), cell = land.cell / Math.sqrt(shape.d), close = land.near / shape.d;
  const total = land.grows.reduce((s, g) => s + g[1], 0);
  for (let gz = 15; gz > -length - 40; gz -= cell) {
    for (let gx = -52; gx < 52; gx += cell) {
      const x = gx + pin.x * clamp(-gz / length) * 0.8 + (rnd() - 0.5) * cell * 0.9, z = gz + (rnd() - 0.5) * cell * 0.9;
      const luck = rnd(), pick = rnd() * total, tall = rnd(), turn = rnd() * 6.283;
      const p = near(x, z), f = fairwayOf(p, x, z);
      if (f < close || p.d < 4.4) continue;
      const dense = land.fill * (0.35 + 0.65 * smooth(close, close + 7, f)) * (0.72 + 0.5 * cover(x * 0.09, z * 0.09)) * lerp(1, 0.55, smooth(22, 40, f));
      if (luck > dense || (z > -5 && Math.abs(x) < 5.4 + z * 0.35)) continue;
      if (green.sd(x, z) < 2.6 || water(x, z, p) < 0.8 || sand(x, z) < 0.6 || hazard.sd(x, z) < 0.7) continue;
      if (props.some((o) => Math.hypot(o.x - x, o.z - z) < (o.kind === 'mesa' ? 7 : o.kind === 'lodge' ? 4.4 : 2.8))) continue;
      let sum = 0;
      const kind = land.grows.find((g) => (sum += g[1]) >= pick)[0];
      trees.push({ kind, x, z, size: 0.72 + tall * 0.56, turn });
    }
  }

  const [lo, span] = METRES[par];
  return {
    id, course, n, par, name: shape.name, note: shape.note, air: shape.a, rise, side: Math.sign(shape.p[2]),
    length, meters: Math.round(lo + rnd() * span),
    at, near, beside, half, fairway, fairwayOf, green, flag, spot, waters, water, hazard, bunkers, sand, height, hollow, trees, props,
    from, to, teeY, greenY,
  };
}

// Walks along the line from the middle of the hazard to its bank.
function edgeOf(b, at, t, dir) {
  for (let i = 0; i < 400; i++, t += dir * 0.002) { const p = at(t); if (b.sd(p.x, p.z) > 0) return t; }
  return t;
}

function catmull(a, b, c, d, t) {
  const f = (i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t);
  return [f(0), f(1)];
}

// The hole a day is played on, as dayView in js/core/day.js describes it.
export const holeOf = (view) => makeHole(view.course ?? 'furumo', view.hole, view.par);
