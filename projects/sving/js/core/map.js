// A hole as a small map, the way it looks in a yardage book: SVG path data and nothing else.

const f = (n) => Math.round(n * 100) / 100;
const path = (pts, close = true) => 'M' + pts.map(([x, z]) => `${f(x)} ${f(z)}`).join('L') + (close ? 'Z' : '');

function fairwayOutline(h) {
  const n = 34, left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const t = h.from + ((h.to - h.from) * i) / n, w = h.half(t), l = h.beside(t, -w), r = h.beside(t, w);
    left.push([l.x, l.z]); right.push([r.x, r.z]);
  }
  const cap = (t, sign) => {
    const c = h.at(t), w = h.half(t), a = Math.atan2(c.dz, c.dx);
    return Array.from({ length: 9 }, (_, i) => { const b = a + sign * (Math.PI / 2) - ((i + 1) / 10) * Math.PI; return [c.x + Math.cos(b) * w, c.z + Math.sin(b) * w]; });
  };
  return [...right, ...cap(h.to, 1), ...left.reverse(), ...cap(h.from, -1)];
}

function seaOutline(h, w) {
  const pts = [];
  for (let i = -6; i <= 46; i++) {
    const t = i / 40, z = h.at(t).z, p = h.beside(t, w.side * w.edge(z));
    pts.push([p.x, p.z]);
  }
  const far = w.side * 80;
  return [[far, pts[0][1] + 20], [pts[0][0], pts[0][1] + 20], ...pts, [pts.at(-1)[0], pts.at(-1)[1] - 20], [far, pts.at(-1)[1] - 20]];
}

// The frame has the proportions of the card it sits on, with the whole hole inside it.
export function holeMap(h, { ratio = 0.62, pad = 5.5 } = {}) {
  const line = Array.from({ length: 21 }, (_, i) => h.at(i / 20));
  const xs = line.map((p) => p.x), z0 = Math.min(...line.map((p) => p.z)) - pad - 2, z1 = 4;
  let tall = z1 - z0, wide = Math.max(tall * ratio, Math.max(...xs) - Math.min(...xs) + pad * 2.2);
  tall = Math.max(tall, wide / ratio);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cz = (z0 + z1) / 2;
  return {
    box: [cx - wide / 2, cz - tall / 2, wide, tall].map(f).join(' '),
    size: tall,
    fairway: path(fairwayOutline(h)),
    green: path(h.green.outline(36)),
    sand: h.bunkers.map((b) => path(b.outline(20))),
    water: h.waters.filter((w) => w.kind !== 'creek').map((w) => path(w.kind === 'sea' ? seaOutline(h, w) : w.outline(28))),
    creek: h.waters.filter((w) => w.kind === 'creek').map((w) => path(Array.from({ length: 37 }, (_, i) => w.path((i / 36 - 0.5) * 2 * w.reach)), false)),
    hazard: path(h.hazard.outline(30)),
    trees: h.trees.filter((t) => t.kind !== 'boulder').map((t) => [f(t.x), f(t.z), f(t.size * 1.15)]),
    line: path(line.map((p) => [p.x, p.z]), false),
    tee: [0, 0],
    flag: [f(h.flag.x), f(h.flag.z)],
  };
}
