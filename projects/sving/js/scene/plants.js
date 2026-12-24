import { Color, DoubleSide, InstancedMesh, MeshLambertMaterial, Object3D } from '../../vendor/three.js';
import { lerp, random } from '../core/hole.js';
import { blend, Shape, tone } from './shape.js';

// ---------- One of each, about life size ----------

// Skirts of branches in star shapes, narrowing upwards. With snow the tops of the skirts are white.
function spruce(snow) {
  const s = new Shape(), bark = tone('#5A4636'), dark = tone(snow ? '#2C4A4C' : '#1E4429'), mid = tone(snow ? '#4E7674' : '#33693A'), tip = tone(snow ? '#F4F8FC' : '#5F9A4A');
  s.tube([[0, -0.2, 0, 0.17, bark], [0, 1.1, 0, 0.13, bark]], 6);
  const tiers = 7;
  for (let k = 0; k < tiers; k++) {
    const f = k / tiers, r = 1.42 * (1 - f) ** 0.92 + 0.12, y = 0.55 + k * 0.68, h = 1.28 - f * 0.25, n = 14, off = k * 0.41;
    const apex = s.vert(0, y + h, 0, snow ? blend(mid, tip, 0.55) : blend(dark, mid, 0.4 + f * 0.5));
    const under = s.vert(0, y + 0.2, 0, dark.map((v) => v * 0.55));
    const ring = [], rim = [], inner = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28318 + off, out = i % 2 ? 0.7 : 1, x = Math.cos(a) * r * out, z = Math.sin(a) * r * out;
      ring.push(s.vert(x * 0.55, y + h * 0.42, z * 0.55, snow ? tip : blend(dark, mid, 0.55 + f * 0.4)));
      rim.push(s.vert(x, y - (i % 2 ? 0 : 0.13), z, snow ? blend(tip, mid, i % 2 ? 0.75 : 0.12) : blend(mid, tip, i % 2 ? 0.05 : 0.62 + f * 0.3)));
      inner.push(s.vert(x, y - (i % 2 ? 0 : 0.13), z, dark));
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      s.tri(apex, ring[j], ring[i]);
      s.quad(ring[i], ring[j], rim[j], rim[i]);
      s.tri(under, inner[i], inner[j]);
    }
  }
  return s.build();
}

function pine() {
  const s = new Shape(), r = random('pine'), low = tone('#6A5243'), high = tone('#C07A48');
  s.tube([[0, -0.2, 0, 0.2, low], [0.05, 1.4, 0, 0.16, blend(low, high, 0.35)], [0.16, 2.8, 0.05, 0.12, high], [0.2, 4.3, 0.02, 0.06, high]], 7);
  for (const [x, y, z, w] of [[0.2, 4.7, 0, 0.92], [-0.7, 3.95, 0.25, 0.82], [0.95, 3.75, -0.2, 0.86], [0.1, 3.7, 0.85, 0.72], [0.1, 3.9, -0.85, 0.74], [-0.45, 3.1, -0.35, 0.5]]) {
    s.lump(x, y, z, w, w * 0.5, w, 1, 0.22, r, (ny, b) => blend(tone('#1F4A33'), tone('#6FA15A'), Math.max(0, ny * 0.6 + 0.35 + b * 0.25)), [0.1, 3.4, 0]);
  }
  return s.build();
}

function birch(dark, light) {
  const s = new Shape(), r = random('birch' + dark), bark = tone('#EDEAE2'), mark = tone('#4A4642');
  s.tube(Array.from({ length: 9 }, (_, k) => [Math.sin(k * 0.5) * 0.07, -0.2 + k * 0.42, 0, 0.1 - k * 0.007, k % 3 === 1 ? (i) => (i % 3 ? bark : mark) : bark]), 6);
  for (const [x, y, z, w, h] of [[0, 3.5, 0, 0.85, 0.95], [0.5, 2.7, 0.3, 0.66, 0.62], [-0.5, 2.85, -0.25, 0.68, 0.66], [0.05, 2.45, -0.5, 0.52, 0.5], [-0.2, 2.35, 0.5, 0.5, 0.46]]) {
    s.lump(x, y, z, w, h, w, 1, 0.2, r, (ny, b) => blend(tone(dark), tone(light), Math.max(0, ny * 0.5 + 0.45 + b * 0.3)), [0, 2.4, 0]);
  }
  return s.build();
}

function shrub(dark, light, seed) {
  const s = new Shape(), r = random(seed);
  for (const [x, z, w, h] of [[0, 0, 0.62, 0.42], [0.5, 0.25, 0.42, 0.32], [-0.45, 0.2, 0.46, 0.34], [0.1, -0.48, 0.44, 0.3]]) {
    s.lump(x, h * 0.55, z, w, h, w, 1, 0.26, r, (ny, b) => blend(tone(dark), tone(light), Math.max(0, ny * 0.55 + 0.4 + b * 0.35)), [0, -0.3, 0]);
  }
  return s.build();
}

function stone(low, top, seed) {
  const s = new Shape(), r = random(seed);
  s.lump(0, 0.16, 0, 0.82, 0.5, 0.66, 2, 0.24, r, (ny, b) => blend(tone(low), tone(top), Math.min(1, Math.max(0, ny * 1.1 + 0.1 + b * 0.3))));
  return s.build();
}

// A bunch of blades leaning outwards. Normals point mostly up, so grass is lit like the ground it grows on.
function blades(n, height, width, lean, root, tip, seed) {
  const s = new Shape(), r = random(seed), a = tone(root), b = tone(tip);
  for (let i = 0; i < n; i++) {
    const an = (i / n) * 6.283 + r() * 0.8, h = height * (0.65 + r() * 0.5), out = lean * (0.4 + r() * 0.8), c = Math.cos(an), d = Math.sin(an), base = 0.05 + r() * 0.1;
    const side = [-d * width, c * width], up = [c * 0.25, 0.94, d * 0.25];
    const pt = (f) => [c * (base + out * f * f), h * (f - 0.12 * f * f * lean), d * (base + out * f * f)];
    const rows = [0, 0.5].map((f) => { const [x, y, z] = pt(f), w = 1 - f * 0.45, col = blend(a, b, f * 0.75); return [s.vert(x - side[0] * w, y, z - side[1] * w, col, up), s.vert(x + side[0] * w, y, z + side[1] * w, col, up)]; });
    const top = s.vert(...pt(1), b, up);
    s.quad(rows[0][0], rows[0][1], rows[1][1], rows[1][0]);
    s.tri(rows[1][0], rows[1][1], top);
  }
  return s.build();
}

function flower(color, stem) {
  const s = new Shape(), r = random('flower');
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3, d = 0.06 + r() * 0.12, h = 0.2 + r() * 0.16, x = Math.cos(a) * d, z = Math.sin(a) * d;
    s.tube([[x * 0.4, 0, z * 0.4, 0.012, tone(stem)], [x, h, z, 0.01, tone(stem)]], 3);
    s.lump(x, h + 0.03, z, 0.05, 0.075, 0.05, 0, 0.1, r, (ny) => tone(color, 0.8 + 0.3 * ny));
  }
  return s.build();
}

function cactus() {
  const s = new Shape(), dark = tone('#2F6B43'), light = tone('#7FAE5B'), rib = (i) => (i % 2 ? dark : light);
  const limb = (path, r) => s.tube([...path.map(([x, y, z], k) => [x, y, z, r * (k === path.length - 1 ? 0.72 : 1), rib]), [path.at(-1)[0], path.at(-1)[1] + r * 0.7, path.at(-1)[2], 0.02, light]], 12);
  limb([[0, -0.2, 0], [0, 1.2, 0], [0, 2.4, 0], [0, 3.1, 0]], 0.3);
  limb([[0.2, 1.25, 0], [0.62, 1.32, 0], [0.8, 1.62, 0], [0.82, 2.35, 0]], 0.18);
  limb([[-0.2, 1.7, 0.05], [-0.55, 1.76, 0.05], [-0.7, 2, 0.05], [-0.72, 2.6, 0.05]], 0.16);
  return s.build();
}

function agave() {
  const s = new Shape(), a = tone('#4E8272'), b = tone('#A9CDB4');
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 8 - k; i++) {
      const an = (i / (8 - k)) * 6.283 + k * 0.4, up = 0.35 + k * 0.42, l = 0.95 - k * 0.12, c = Math.cos(an), d = Math.sin(an), w = 0.12;
      const root = s.vert(0, 0.05, 0, a), tip = s.vert(c * l * Math.cos(up), l * Math.sin(up) + 0.05, d * l * Math.cos(up), b);
      const mx = c * l * 0.45 * Math.cos(up), my = l * 0.45 * Math.sin(up) + 0.02, mz = d * l * 0.45 * Math.cos(up);
      const lft = s.vert(mx - d * w, my + 0.05, mz + c * w, blend(a, b, 0.5)), rgt = s.vert(mx + d * w, my + 0.05, mz - c * w, blend(a, b, 0.5)), mid = s.vert(mx, my, mz, a);
      s.tri(root, mid, lft); s.tri(root, rgt, mid); s.tri(lft, mid, tip); s.tri(mid, rgt, tip);
    }
  }
  return s.build();
}

export function palm() {
  const s = new Shape(), bark = tone('#8D6B4C'), dark = tone('#3C7A45'), light = tone('#9CC262');
  s.tube(Array.from({ length: 8 }, (_, k) => [k * k * 0.018, -0.2 + k * 0.6, 0, 0.19 - k * 0.012 + (k % 2) * 0.015, k % 2 ? bark : tone('#A9835F')]), 7);
  const [tx, ty] = [0.88, 4.0];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283, c = Math.cos(a), d = Math.sin(a), l = 1.75;
    let prev = null;
    for (let k = 0; k <= 4; k++) {
      const f = k / 4, r = l * f, y = ty + 0.5 * f - 1.35 * f * f, w = 0.26 * Math.sin(Math.PI * (0.12 + f * 0.84)), col = blend(dark, light, f);
      const row = [s.vert(tx + c * r - d * w, y - 0.08, d * r + c * w, col), s.vert(tx + c * r, y + 0.03, d * r, col), s.vert(tx + c * r + d * w, y - 0.08, d * r - c * w, col)];
      if (prev) { s.quad(prev[0], prev[1], row[1], row[0]); s.quad(prev[1], prev[2], row[2], row[1]); }
      prev = row;
    }
  }
  return s.build();
}

const MAKE = {
  spruce: () => spruce(false), snowspruce: () => spruce(true), pine, cactus, agave, palm,
  birch: () => birch('#4E8A3A', '#B7D368'), autumn: () => birch('#B8701F', '#F2C84B'),
  dwarf: (id) => (id === 'vidda' ? shrub('#8A3320', '#E08A34', 'dwarf') : shrub('#3F6B3A', '#8FB058', 'low')),
  drybush: () => shrub('#8A6A3C', '#CDB06C', 'dry'),
  marram: () => blades(26, 1.05, 0.045, 0.62, '#7F8440', '#E2D28C', 'marram'),
  boulder: (id) => stone(...({ rimfrost: ['#6E7F93', '#F2F7FB'], rodsand: ['#8C4630', '#DE9468'], furumo: ['#6B6A66', '#A7AA9C'], vidda: ['#5F5E5E', '#A9AB9B'] }[id] ?? ['#6A6E70', '#AEB3AC']), 'stone'),
};

// ---------- Planting ----------

export function plantMaterial(shared, bend) {
  const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time;
    s.uniforms.uWind = shared.wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind;').replace('#include <begin_vertex>', `
      vec3 transformed = position;
      #ifdef USE_INSTANCING
        float at = instanceMatrix[3].x * .35 + instanceMatrix[3].z * .22;
        float gust = sin(uTime * 1.6 + at) * .6 + sin(uTime * 3.7 + at * 2.3) * .25 + .45;
        transformed.x += uWind * gust * ${bend.toFixed(3)} * position.y * position.y;
      #endif`);
  };
  return m;
}

const dummy = new Object3D(), tint = new Color();

function plant(geometry, material, list, { shade = 0.14, cast = true } = {}) {
  const mesh = new InstancedMesh(geometry, material, list.length), r = random('tint' + list.length);
  list.forEach((t, i) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.tiltX ?? 0, t.turn ?? 0, t.tilt ?? 0);
    dummy.scale.setScalar(t.size);
    if (t.flat) dummy.scale.y *= t.flat;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    const k = 1 + (r() - 0.5) * 2 * shade;
    mesh.setColorAt(i, tint.setRGB(k * (1 + (r() - 0.5) * shade * 0.6), k, k * (1 - r() * shade * 0.5)));
  });
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

export function plantAll(hole, theme, shared) {
  const id = hole.course.id, stiff = plantMaterial(shared, 0.0045), soft = plantMaterial(shared, 0.16), grass = plantMaterial(shared, 0.5);
  const meshes = [], groups = {};
  for (const t of hole.trees) (groups[t.kind] ??= []).push({ ...t, y: hole.height(t.x, t.z) - 0.05, flat: t.kind === 'boulder' ? 0.8 : 1 });
  for (const p of hole.props) {
    if (p.kind === 'leaning') (groups.pine ??= []).push({ ...p, size: 1.25, tilt: 0.42 * p.side, y: p.y - 0.1 });
    if (p.kind === 'boulder') (groups.boulder ??= []).push({ ...p, size: 2.3, y: p.y - 0.15 });
    if (p.kind === 'palm') (groups.palm ??= []).push(p);
  }
  for (const [kind, list] of Object.entries(groups)) meshes.push(plant(MAKE[kind](id), kind === 'marram' ? soft : stiff, list));

  // Tufts along the edge of the fairway, where the camera goes.
  const r = random('tufts' + hole.id), tufts = [], blooms = [], want = Math.round(4200 * theme.tufts);
  for (let i = 0; i < want * 1.6 && tufts.length < want; i++) {
    const t = -0.16 + r() * 1.24, side = r() < 0.5 ? -1 : 1, w = hole.half(Math.min(1, Math.max(0, t)));
    const p = hole.beside(t, side * (r() * (t < 0.14 ? 6 : 1.4) + (t < 0.14 ? 0 : w + 0.2) + r() ** 2.2 * 12));
    const f = hole.fairway(p.x, p.z);
    if (f < 1.25 + r() * 0.9 || hole.green.sd(p.x, p.z) < 1.1 || hole.sand(p.x, p.z) < 0.25 || hole.water(p.x, p.z) < 0.45 || hole.hazard.sd(p.x, p.z) < 0.35) continue;
    if (Math.abs(p.x) < 1.9 && p.z < 1.8 && p.z > -1.6) continue;
    const at = { x: p.x, z: p.z, y: hole.height(p.x, p.z) - 0.03, turn: r() * 6.28, size: lerp(0.65, 1.25, r()) };
    (r() < 0.045 ? blooms : tufts).push(at);
  }
  meshes.push(plant(blades(6, 0.44, 0.026, 0.24, theme.blade[0], theme.blade[1], 'tuft'), grass, tufts, { shade: 0.2, cast: false }));
  if (blooms.length) meshes.push(plant(flower(theme.bloom, theme.blade[0]), grass, blooms, { shade: 0.1, cast: false }));

  const reedShape = blades(7, 0.95, 0.03, 0.2, '#5C6B34', '#C2B766', 'reed');
  const reeds = (w) => w.outline(46, 0.12).filter(() => r() < 0.52).map(([x, z]) => ({ x: x + (r() - 0.5) * 0.5, z: z + (r() - 0.5) * 0.5, y: w.level - 0.02, turn: r() * 6.28, size: lerp(0.5, 1.05, r()) }))
    .filter((p) => hole.fairway(p.x, p.z) > 0.2);
  const ponds = hole.waters.filter((w) => w.kind === 'pond').flatMap(reeds);
  if (ponds.length) meshes.push(plant(reedShape, soft, ponds, { cast: false }));
  const own = plant(reedShape, soft, reeds(hole.hazard), { cast: false });
  own.position.y = -1.2;
  own.visible = false;
  meshes.push(own);
  return { meshes, hazardReeds: own, dispose() { for (const m of meshes) { m.geometry.dispose(); m.dispose(); } stiff.dispose(); soft.dispose(); grass.dispose(); } };
}
