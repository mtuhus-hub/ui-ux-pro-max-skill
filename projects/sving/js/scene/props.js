// The things people have put there: cabins, a lighthouse, a boat, a bridge. Built from boxes.

import { Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, DoubleSide } from '../../vendor/three.js';
import { random } from '../core/hole.js';
import { blend, Shape, tone } from './shape.js';

const WHITE = tone('#F4F1EA'), GLASS = tone('#FFFFFF');

// A house with its ridge along x and the front towards +z. Window panes go in their own shape so they can light up.
function house({ w, h, d, wall, trim, roof, steep = 0.62, over = 0.28, deck = 0, windows = 2, chimney = true, logs = false }) {
  const s = new Shape(), glow = new Shape(), W = tone(wall), T = tone(trim), R = tone(roof), base = tone('#6D6A64'), top = h + d * 0.5 * steep;
  s.box(0, -0.6, 0, w * 0.98, 0.72, d * 0.98, base);
  const rows = logs ? 6 : 1;
  for (let i = 0; i < rows; i++) s.box(0, 0.1 + ((h - 0.1) / rows) * i, 0, w + (logs && i % 2 ? 0.05 : 0), (h - 0.1) / rows, d + (logs && i % 2 ? 0.05 : 0), W.map((v) => v * (logs && i % 2 ? 0.9 : 1)));
  for (const e of [-1, 1]) {
    const x = (e * w) / 2, tri = [[x, h, d / 2], [x, h, -d / 2], [x, top, 0]];
    s.face(e > 0 ? tri : [tri[1], tri[0], tri[2]], W.map((v) => v * 0.94));
    s.box(x, 0.1, d / 2, 0.1, h, 0.1, T); s.box(x, 0.1, -d / 2, 0.1, h, 0.1, T);
  }
  const hw = w / 2 + over, slope = (z) => top + 0.09 - Math.abs(z) * steep;
  for (const e of [-1, 1]) {
    const z = e * (d / 2 + over), up = slope(0), lo = slope(z);
    const a = [-hw, up, 0], b = [hw, up, 0], c = [hw, lo, z], q = [-hw, lo, z], dn = (p) => [p[0], p[1] - 0.13, p[2]];
    s.face(e > 0 ? [q, c, b, a] : [a, b, c, q], R);
    s.face(e > 0 ? [dn(q), dn(c), c, q] : [q, c, dn(c), dn(q)], T);
    for (const x of [q, c]) { const r = x === q ? a : b; s.face([x, r, dn(r), dn(x)], T); s.face([dn(x), dn(r), r, x], T); }
    s.face(e > 0 ? [dn(a), dn(b), dn(c), dn(q)] : [dn(q), dn(c), dn(b), dn(a)], R.map((v) => v * 0.6));
  }
  const pane = (x, y, z, pw, ph, side) => {
    const flat = side === 'x';
    s.box(x, y - 0.05, z, flat ? 0.05 : pw + 0.14, ph + 0.12, flat ? pw + 0.14 : 0.05, T);
    glow.box(x, y, z, flat ? 0.08 : pw, ph, flat ? pw : 0.08, GLASS);
    s.box(x, y, z, flat ? 0.1 : 0.04, ph, flat ? 0.04 : 0.1, T);
  };
  for (let i = 0; i < windows; i++) pane(-w / 2 + (w * (i + 0.75)) / (windows + 0.9), h * 0.42, d / 2 + 0.01, Math.min(0.62, w / (windows * 2.2)), h * 0.36);
  pane(w / 2 + 0.01, h * 0.42, 0, 0.55, h * 0.36, 'x'); pane(-w / 2 - 0.01, h * 0.42, 0, 0.55, h * 0.36, 'x');
  s.box(w / 2 - 0.55, 0.1, d / 2 + 0.02, 0.5, h * 0.72, 0.06, T.map((v) => v * 0.9));
  if (chimney) s.box(-w * 0.22, top - 0.35, -0.1, 0.34, 0.75, 0.34, tone('#8B8178'));
  if (deck) {
    s.box(0, -0.35, d / 2 + deck / 2, w * 1.05, 0.42, deck, tone('#A98B68'));
    for (let i = 0; i <= 5; i++) s.box(-w * 0.5 + (w * i) / 5, 0.07, d / 2 + deck - 0.06, 0.06, 0.5, 0.06, T);
    s.box(0, 0.55, d / 2 + deck - 0.06, w * 1.04, 0.06, 0.08, T);
  }
  return { s, glow };
}

function lighthouse() {
  const s = new Shape(), glow = new Shape(), red = tone('#C8382E');
  const ring = (y, r, c) => [0, y, 0, r, c];
  s.tube([ring(-0.6, 0.95, WHITE), ring(1.5, 0.84, WHITE), ring(1.5, 0.85, red), ring(2.6, 0.76, red), ring(2.6, 0.75, WHITE), ring(4.1, 0.63, WHITE), ring(4.1, 0.86, tone('#3B3F45')), ring(4.25, 0.86, tone('#3B3F45')), ring(4.25, 0.42, WHITE)], 16);
  glow.tube([ring(4.25, 0.4, GLASS), ring(4.95, 0.4, GLASS)], 10);
  s.tube([ring(4.95, 0.56, red), ring(5.35, 0.3, red), ring(5.6, 0.03, red)], 16);
  s.box(0, -0.2, 0.86, 0.42, 1, 0.1, red);
  return { s, glow };
}

function cairn(marked) {
  const s = new Shape(), r = random('cairn'), a = tone('#6C6B69'), b = tone('#A9A99F');
  [[0.58, 0.24], [0.5, 0.22], [0.4, 0.2], [0.33, 0.18], [0.24, 0.16], [0.15, 0.13]].reduce((y, [w, h], i) => {
    s.lump((r() - 0.5) * 0.1, y + h * 0.75, (r() - 0.5) * 0.1, w, h, w * 0.9, 1, 0.22, r, (ny, n) => blend(a, b, Math.min(1, Math.max(0, ny * 0.6 + 0.4 + n * 0.3))));
    return y + h * (i ? 1.45 : 1.35);
  }, -0.08);
  if (marked) { const red = tone('#D6342B'); s.box(0, 0.92, 0.42, 0.34, 0.09, 0.06, red); s.box(0, 0.6, 0.44, 0.1, 0.34, 0.06, red); }
  return { s };
}

function shelter() {
  const s = new Shape(), wood = tone('#8A6748'), dark = tone('#5E4632'), turf = tone('#6E8F45');
  for (const x of [-1.25, 1.25]) { s.box(x, -0.3, 0.75, 0.13, 2.05, 0.13, dark); s.box(x, -0.3, -0.85, 0.13, 1.15, 0.13, dark); }
  for (let i = 0; i < 5; i++) s.box(0, 0.02 + i * 0.17, -0.85, 2.6, 0.15, 0.12, i % 2 ? wood : wood.map((v) => v * 0.86));
  for (const x of [-1.25, 1.25]) for (let i = 0; i < 5; i++) s.box(x, 0.02 + i * 0.17, -0.1, 0.1, 0.15, 1.5, i % 2 ? wood : wood.map((v) => v * 0.86));
  s.face([[-1.6, 1.86, 1.15], [1.6, 1.86, 1.15], [1.6, 0.8, -1.25], [-1.6, 0.8, -1.25]], turf);
  s.face([[-1.6, 0.72, -1.25], [1.6, 0.72, -1.25], [1.6, 1.74, 1.15], [-1.6, 1.74, 1.15]], dark);
  s.face([[-1.6, 1.74, 1.15], [1.6, 1.74, 1.15], [1.6, 1.86, 1.15], [-1.6, 1.86, 1.15]], wood);
  const r = random('fire');
  for (let i = 0; i < 7; i++) s.lump(Math.cos(i * 0.9) * 0.34, 0.02, 2.1 + Math.sin(i * 0.9) * 0.34, 0.12, 0.1, 0.12, 0, 0.2, r, () => tone('#77756F'));
  return { s };
}

function rack() {
  const s = new Shape(), wood = tone('#A79C8C'), fish = tone('#C9B79A'), dusk = tone('#8D7B63');
  const beam = (a, b, r) => {
    const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...ax), u = Math.abs(ax[1]) > l * 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const e1 = cross(ax, u).map((v, _, arr) => v / Math.hypot(...arr)), e2 = cross(ax, e1).map((v, _, arr) => v / Math.hypot(...arr));
    const ring = (p) => [0, 1, 2, 3].map((i) => { const t = i * 1.5708; return s.vert(...p.map((v, k) => v + (e1[k] * Math.cos(t) + e2[k] * Math.sin(t)) * r), wood); });
    const p = ring(a), q = ring(b);
    for (let i = 0; i < 4; i++) s.quad(p[i], q[i], q[(i + 1) % 4], p[(i + 1) % 4]);
  };
  for (const x of [-1.8, 0, 1.8]) { beam([x, -0.3, 0.95], [x, 2.35, -0.12], 0.05); beam([x, -0.3, -0.95], [x, 2.35, 0.12], 0.05); beam([x, 1.1, 0.42], [x, 1.1, -0.42], 0.04); }
  for (const [y, z] of [[2.2, 0], [1.72, 0.2], [1.72, -0.2], [1.2, 0.4], [1.2, -0.4]]) {
    beam([-2.1, y, z], [2.1, y, z], 0.035);
    for (let i = 0; i < 17; i++) { const x = -1.95 + i * 0.244; s.box(x, y - 0.42, z, 0.075, 0.4, 0.05, i % 3 ? fish : dusk); }
  }
  return { s };
}

function bridge() {
  const s = new Shape(), wood = tone('#B08A62'), dark = tone('#7B5C40'), arc = (z) => 0.62 - (z * z) * 0.075;
  for (let i = -7; i <= 7; i++) { const z = i * 0.27; s.box(0, arc(z) - 0.07, z, 1.15, 0.07, 0.23, i % 2 ? wood : wood.map((v) => v * 0.9)); }
  for (const x of [-0.56, 0.56]) {
    for (let i = -2; i <= 2; i++) s.box(x, arc(i * 0.85) - 0.1, i * 0.85, 0.07, 0.6, 0.07, dark);
    for (let i = -6; i < 6; i++) { const z = (i + 0.5) * 0.3; s.box(x, arc(z) + 0.45, z, 0.06, 0.06, 0.32, dark); }
  }
  return { s };
}

function boat() {
  const s = new Shape(), hull = tone('#F1EEE6'), stripe = tone('#2E6F8E'), wood = tone('#B58A5E');
  const ribs = [[-1.5, 0.05, 0.34], [-0.9, 0.42, 0.12], [0, 0.55, 0.08], [0.9, 0.5, 0.1], [1.3, 0.42, 0.14]];
  const rows = ribs.map(([z, w, lift]) => [
    s.vert(0, -0.22 + lift * 0.5, z, hull), s.vert(w * 0.75, 0, z, hull), s.vert(w, 0.26 + lift * 0.4, z, stripe), s.vert(w * 0.92, 0.3 + lift * 0.4, z, wood),
    s.vert(-w * 0.75, 0, z, hull), s.vert(-w, 0.26 + lift * 0.4, z, stripe), s.vert(-w * 0.92, 0.3 + lift * 0.4, z, wood), s.vert(0, 0.02 + lift, z, wood),
  ]);
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    for (const [p, q] of [[0, 1], [1, 2], [2, 3], [3, 7], [7, 6], [6, 5], [5, 4], [4, 0]]) s.quad(a[p], b[p], b[q], a[q]);
  }
  s.box(0, 0.16, 1.3, 0.8, 0.28, 0.05, hull);
  for (const z of [-0.45, 0.5]) s.box(0, 0.22, z, 0.95, 0.05, 0.2, wood);
  return { s };
}

function mesa(seed) {
  const s = new Shape(), r = random('mesa' + seed), n = 22, phase = r() * 6, bands = ['#A64F35', '#C66E4A', '#B85C3E', '#D98A62', '#BE6545', '#D2805A'].map((c) => tone(c));
  const wob = (i, k) => 1 + 0.16 * Math.sin((i / n) * 6.283 * 2 + phase) + 0.09 * Math.sin((i / n) * 6.283 * 5 + phase * 2 + k * 0.2) + (r() - 0.5) * 0.05;
  const levels = [[-1.5, 7.2], [0.4, 5.6], [1.5, 4.5], [1.6, 4.1], [3.3, 3.9], [3.4, 3.65], [5.2, 3.5], [5.3, 3.3], [7.2, 3.15], [7.35, 2.7]];
  let prev = null;
  levels.forEach(([y, rad], k) => {
    const row = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283, q = rad * wob(i, k); return s.vert(Math.cos(a) * q * 1.25, y, Math.sin(a) * q, bands[k % bands.length]); });
    if (prev) for (let i = 0; i < n; i++) { const j = (i + 1) % n; s.quad(prev[i], row[i], row[j], prev[j]); }
    prev = row;
  });
  const top = s.vert(0, 7.45, 0, tone('#DE9A70'));
  prev.forEach((v, i) => s.tri(v, top, prev[(i + 1) % n]));
  return { s };
}

// Snow that lies on the slope, shaped by it.
function snowPatch(hole, p) {
  const s = new Shape(), r = random('snow' + p.x), ph = r() * 6, white = tone('#F7FAFD'), edge = tone('#D5E1EA'), n = 26;
  let prev = null;
  const mid = s.vert(p.x, hole.height(p.x, p.z) + 0.16, p.z, white);
  for (const f of [0.35, 0.7, 0.92, 1]) {
    const row = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 6.283, q = f * 2.9 * (1 + 0.22 * Math.sin(a * 2 + ph) + 0.13 * Math.sin(a * 5 + ph * 2)), x = p.x + Math.cos(a) * q * 1.5, z = p.z + Math.sin(a) * q;
      return s.vert(x, hole.height(x, z) + (f === 1 ? -0.04 : 0.15), z, f > 0.9 ? edge : white);
    });
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (prev) s.quad(prev[i], prev[j], row[j], row[i]); else s.tri(mid, row[j], row[i]); }
    prev = row;
  }
  return { s, world: true };
}

const STYLE = {
  furumo: { wall: '#6B4A33', trim: '#EDE6D6', roof: '#66853F', logs: true },
  vidda: { wall: '#7A3B2A', trim: '#F1EBDD', roof: '#5C6B45', logs: true },
  rimfrost: { wall: '#7C2F27', trim: '#F4F1EA', roof: '#F1F6FA' },
  rodsand: { wall: '#D9A777', trim: '#8A5B3D', roof: '#A8563A', steep: 0.3 },
};

const BUILD = {
  lodge: (h) => house({ w: 5.6, h: 1.9, d: 3.2, deck: 1.5, windows: 4, ...(STYLE[h.course.id] ?? STYLE.furumo) }),
  cabin: (h) => house({ w: 3.3, h: 1.45, d: 2.3, deck: 0.8, windows: 2, ...(STYLE[h.course.id] ?? STYLE.vidda) }),
  boathouse: () => house({ w: 2.5, h: 1.5, d: 3.1, wall: '#A8322A', trim: '#F4F1EA', roof: '#4A4E52', windows: 1, chimney: false }),
  rorbu: () => house({ w: 2.7, h: 1.5, d: 2.3, wall: '#A5302A', trim: '#F6F3EC', roof: '#50555A', windows: 2, deck: 0.7 }),
  lighthouse, shelter, rack, bridge, boat,
  cairn: (h) => cairn(h.name === 'Rød T'),
  mesa: (_, p) => mesa(Math.round(p.x * 10)),
  snow: snowPatch,
};

export function buildProps(hole) {
  const group = new Group(), solid = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), glass = new MeshBasicMaterial({ color: '#6F8EA3' }), floats = [];
  for (const p of hole.props) {
    if (!BUILD[p.kind]) continue;
    const { s, glow, world } = BUILD[p.kind](hole, p), one = new Group();
    for (const [shape, mat] of [[s, solid], [glow, glass]]) {
      if (!shape) continue;
      const m = new Mesh(shape.build(), mat);
      m.castShadow = mat === solid && p.kind !== 'snow';
      m.receiveShadow = true;
      one.add(m);
    }
    if (!world) {
      one.position.set(p.x, p.y, p.z);
      one.rotation.y = p.turn;
      one.scale.setScalar(p.size);
      if (p.kind === 'bridge') { one.rotation.y = -p.turn; one.position.x += Math.cos(p.turn) * 1.5; one.position.z += Math.sin(p.turn) * 1.5; }
      if (p.kind === 'mesa') one.position.y -= 0.5;
      if (p.kind === 'boat') floats.push(one);
    }
    group.add(one);
  }
  return { group, glass, floats, dispose() { group.traverse((o) => o.geometry?.dispose()); solid.dispose(); glass.dispose(); } };
}
