import { CanvasTexture, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType } from '../../vendor/three.js';
import { clamp, random } from '../core/hole.js';

const half = DataUtils.toHalfFloat;

// Distances to every edge on the ground, so the shader can draw the turf sharp at any zoom.
//   a: fairway, green, sand, water
//   b: your hazard, shade under the trees, sideways from the line of play, along it
export function groundFields(hole, step = 0.3) {
  const xs = Array.from({ length: 21 }, (_, i) => hole.at(i / 20).x);
  const x0 = Math.min(...xs) - 27, x1 = Math.max(...xs) + 27, z0 = -hole.length - 26, z1 = 17;
  const w = Math.ceil((x1 - x0) / step), h = Math.ceil((z1 - z0) / step);
  const a = new Uint16Array(w * h * 4), b = new Uint16Array(w * h * 4), shade = new Float32Array(w * h);

  for (const t of [...hole.trees, ...hole.props]) {
    const r = (t.kind === 'boulder' ? 1.3 : 2.1) * t.size, reach = Math.ceil(r / step), ci = Math.round((t.x - x0) / step), cj = Math.round((t.z - z0) / step);
    for (let j = Math.max(0, cj - reach); j < Math.min(h, cj + reach); j++) {
      for (let i = Math.max(0, ci - reach); i < Math.min(w, ci + reach); i++) {
        const d = Math.hypot(i - ci, j - cj) / reach;
        if (d < 1) shade[j * w + i] = Math.max(shade[j * w + i], (1 - d) ** 1.4);
      }
    }
  }
  const put = (arr, k, values) => { for (let c = 0; c < 4; c++) arr[k + c] = half(values[c]); };
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * step, z = z0 + (j + 0.5) * step, p = hole.near(x, z), k = (j * w + i) * 4;
      put(a, k, [clamp(hole.fairwayOf(p, x, z), -20, 20), clamp(hole.green.sd(x, z), -20, 20), clamp(hole.sand(x, z), -20, 20), clamp(hole.water(x, z, p), -20, 20)]);
      put(b, k, [clamp(hole.hazard.sd(x, z), -20, 20), shade[j * w + i], p.lat, clamp(p.t, -1, 2) * hole.length]);
    }
  }
  const make = (data) => {
    const t = new DataTexture(data, w, h, RGBAFormat, HalfFloatType);
    t.minFilter = t.magFilter = LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  return { a: make(a), b: make(b), box: [x0, z0, w * step, h * step] };
}

// Four independent layers of soft noise that repeat without a seam.
export function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let c = 0; c < 4; c++) {
    const sum = new Float32Array(size * size);
    [[8, 0.5], [16, 0.28], [32, 0.15], [64, 0.07]].forEach(([n, amp], o) => {
      const r = random(`noise${c}${o}`), grid = Float32Array.from({ length: n * n }, r);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * n, fy = (y / size) * n, i = Math.floor(fx), j = Math.floor(fy);
          const u = fx - i, v = fy - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), i1 = (i + 1) % n, j1 = (j + 1) % n;
          sum[y * size + x] += amp * ((grid[j * n + i] * (1 - su) + grid[j * n + i1] * su) * (1 - sv) + (grid[j1 * n + i] * (1 - su) + grid[j1 * n + i1] * su) * sv);
        }
      }
    });
    for (let i = 0; i < sum.length; i++) data[i * 4 + c] = clamp((sum[i] - 0.5) * 1.55 + 0.5) * 255;
  }
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// The cloth of the flag, with the number of the hole.
export function clothTexture(number, color) {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 384, 256);
  g.fillStyle = '#fff';
  g.font = '700 168px ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(number), 200, 138);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
