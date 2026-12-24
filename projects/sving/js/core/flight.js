// The way a ball travels: up, two bounces and a roll. Sampled 60 times a second.

export const BALL = 0.17;
const RATE = 60;
const ease = (p, k) => 1 - (1 - p) ** k;

// kind is full, chip or putt. curve bends the ball sideways on the way, in units at the widest.
export function shot({ from, to, ground, kind, curve = 0, holed = false }) {
  const dx = to.x - from.x, dz = to.z - from.z, dist = Math.hypot(dx, dz) || 1e-6, sx = -dz / dist, sz = dx / dist;
  const pts = [];
  const put = (along, side, up) => {
    const x = from.x + dx * along + sx * side, z = from.z + dz * along + sz * side, floor = ground(x, z) + BALL;
    pts.push(x, Math.max(floor, up ?? floor), z);
  };
  const run = (seconds, fn) => { const n = Math.max(2, Math.round(seconds * RATE)); for (let i = 1; i <= n; i++) fn(i / n); };
  put(0, 0);

  let land = 0;
  if (kind === 'putt') {
    run(0.55 + dist * 0.17, (p) => { const a = ease(p, 2.1); put(a, curve * Math.sin(Math.PI * a) * 0.25); });
    land = pts.length / 3 - 1;
  } else {
    const chip = kind === 'chip', carry = chip ? 0.62 : 0.88, top = chip ? 0.5 + dist * 0.2 : Math.min(8, 1.2 + dist * 0.2);
    const y0 = ground(from.x, from.z) + BALL, landing = (s) => ground(from.x + dx * s, from.z + dz * s) + BALL, y1 = landing(carry);
    const drag = 0.9, slow = 1 - Math.exp(-drag);
    run(chip ? 0.6 + dist * 0.035 : 0.75 + dist * 0.034, (p) => {
      const along = (1 - Math.exp(-drag * p)) / slow;
      put(along * carry, curve * Math.sin(Math.PI * p) * (0.4 + 0.6 * p), y0 + (y1 - y0) * p + top * 4 * p * (1 - p) * (1 + 0.3 * (p - 0.5)));
    });
    land = pts.length / 3 - 1;
    const hop = (a, b, height, seconds) => run(seconds, (p) => { const s = a + (b - a) * p; put(s, 0, landing(s) + height * 4 * p * (1 - p)); });
    const rest = 1 - carry, h = Math.min(0.62, top * 0.14);
    hop(carry, carry + rest * 0.42, h, 0.3);
    hop(carry + rest * 0.42, carry + rest * 0.62, h * 0.28, 0.17);
    run(0.55, (p) => put(carry + rest * (0.62 + 0.38 * ease(p, 2.2)), 0));
  }

  const cup = pts.length / 3 - 1;
  if (holed) { const y = pts[cup * 3 + 1]; run(0.16, (p) => pts.push(to.x, y - 0.42 * p * p, to.z)); }
  const n = pts.length / 3;
  return { pts: Float32Array.from(pts), n, time: (n - 1) / RATE, land, cup };
}
