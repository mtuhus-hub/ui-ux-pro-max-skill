import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry } from '../../vendor/three.js';

const cache = new Map();
// Vertex colours are stored in the linear space the lights work in.
export function tone(hex, k = 1) {
  if (!cache.has(hex)) cache.set(hex, new Color(hex));
  const c = cache.get(hex);
  return [c.r * k, c.g * k, c.b * k];
}
export const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Collects coloured triangles into one geometry, so a whole tree or house is a single draw call.
export class Shape {
  p = []; c = []; n = []; i = [];

  vert(x, y, z, color, normal = null) {
    this.p.push(x, y, z); this.c.push(...color); this.n.push(normal);
    return this.p.length / 3 - 1;
  }

  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  // A flat four-sided face with its own corners, so edges stay crisp.
  face(pts, color) {
    const [a, b, c, d] = pts, u = b.map((v, i) => v - a[i]), w = (d ?? c).map((v, i) => v - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
    const ids = pts.map((p) => this.vert(...p, color, n.map((v) => v / l)));
    if (d) this.quad(...ids); else this.tri(...ids);
  }

  box(x, y, z, w, h, d, color, top = color) {
    const X = [x - w / 2, x + w / 2], Y = [y, y + h], Z = [z - d / 2, z + d / 2];
    this.face([[X[0], Y[0], Z[1]], [X[1], Y[0], Z[1]], [X[1], Y[1], Z[1]], [X[0], Y[1], Z[1]]], color);
    this.face([[X[1], Y[0], Z[0]], [X[0], Y[0], Z[0]], [X[0], Y[1], Z[0]], [X[1], Y[1], Z[0]]], color);
    this.face([[X[1], Y[0], Z[1]], [X[1], Y[0], Z[0]], [X[1], Y[1], Z[0]], [X[1], Y[1], Z[1]]], color);
    this.face([[X[0], Y[0], Z[0]], [X[0], Y[0], Z[1]], [X[0], Y[1], Z[1]], [X[0], Y[1], Z[0]]], color);
    this.face([[X[0], Y[1], Z[1]], [X[1], Y[1], Z[1]], [X[1], Y[1], Z[0]], [X[0], Y[1], Z[0]]], top);
  }

  // Rings of points joined into a skin. ring(k) gives [x, y, z, radius, colour].
  tube(rings, sides, twist = 0) {
    let prev = null;
    rings.forEach(([x, y, z, r, color], k) => {
      const ring = Array.from({ length: sides }, (_, i) => {
        const a = (i / sides) * 6.28318 + twist * k;
        return this.vert(x + Math.cos(a) * r, y, z + Math.sin(a) * r, typeof color === 'function' ? color(i) : color);
      });
      if (prev) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; this.quad(prev[i], ring[i], ring[j], prev[j]); }
      prev = ring;
    });
  }

  // A lump of foliage or stone. paint(ny, noise) picks the colour, puff bends normals outwards from a centre.
  lump(x, y, z, rx, ry, rz, detail, rough, rnd, paint, puff = null) {
    const g = new IcosahedronGeometry(1, detail), a = g.attributes.position, seen = new Map();
    const k = [rnd() * 9, rnd() * 9, rnd() * 9];
    const ids = [];
    for (let v = 0; v < a.count; v++) {
      const nx = a.getX(v), ny = a.getY(v), nz = a.getZ(v), key = `${nx.toFixed(3)},${ny.toFixed(3)},${nz.toFixed(3)}`;
      if (!seen.has(key)) {
        const bump = Math.sin(nx * 3.1 + k[0]) * Math.cos(ny * 2.7 + k[1]) * 0.6 + Math.sin(nz * 4.3 + k[2] + nx * 2) * 0.4, r = 1 + bump * rough;
        const px = x + nx * r * rx, py = y + ny * r * ry, pz = z + nz * r * rz;
        let normal = null;
        if (puff) { const d = [px - puff[0], (py - puff[1]) * 1.1, pz - puff[2]], l = Math.hypot(...d) || 1; normal = d.map((q, i) => q / l * 0.62 + [nx, ny, nz][i] * 0.38); }
        seen.set(key, this.vert(px, py, pz, paint(ny, bump), normal));
      }
      ids.push(seen.get(key));
    }
    for (let v = 0; v < ids.length; v += 3) this.tri(ids[v], ids[v + 1], ids[v + 2]);
    g.dispose();
  }

  build() {
    const g = new BufferGeometry(), sum = new Float32Array(this.p.length), { p, i: ix } = this;
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3];
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (const k of [a, b, c]) for (let q = 0; q < 3; q++) sum[k + q] += n[q];
    }
    for (let v = 0; v < this.n.length; v++) {
      const own = this.n[v] ?? [sum[v * 3], sum[v * 3 + 1], sum[v * 3 + 2]], l = Math.hypot(...own) || 1;
      for (let q = 0; q < 3; q++) sum[v * 3 + q] = own[q] / l;
    }
    g.setAttribute('position', new Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new Float32BufferAttribute(sum, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.c, 3));
    g.setIndex(ix);
    return g;
  }
}
