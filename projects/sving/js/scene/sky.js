import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from '../../vendor/three.js';
import { noise2, smooth } from '../core/hole.js';
import { rgb } from './themes.js';

const v3 = (hex) => new Vector3(...rgb(hex));

// The sky, the water and the horizon are painted in screen colours, so they always meet without a seam.
export function makeSky(noise, shared) {
  const u = {
    uTop: { value: new Vector3() }, uMid: { value: new Vector3() }, uLow: { value: new Vector3() }, uSun: { value: new Vector3() }, uDir: { value: new Vector3(0, 1, 0) },
    uSize: { value: 1 }, uClouds: { value: 0.5 }, uNight: { value: 0 }, uTime: { value: 0 }, uNoise: { value: noise }, uAir: shared.air,
  };
  const m = new ShaderMaterial({
    uniforms: u, depthWrite: false, depthTest: false, side: DoubleSide,
    vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `
      uniform vec3 uTop, uMid, uLow, uSun, uDir; uniform float uSize, uClouds, uNight, uTime, uAir; uniform sampler2D uNoise; varying vec3 vD;
      void main() {
        vec3 d = normalize(vD); float h = max(d.y, 0.);
        vec3 c = mix(uLow, uMid, smoothstep(0., .13, h));
        c = mix(c, uTop, smoothstep(.06, .46, h));
        float s = max(dot(d, uDir), 0.);
        c += uSun * (pow(s, 5.) * .1 + pow(s, 40.) * .22 * uSize) * (1. - uNight * .7);
        vec2 p = d.xz / (h + .16);
        float w = texture2D(uNoise, p * vec2(.035, .075) + vec2(uTime * .0009, 0.)).r * .62 + texture2D(uNoise, p * vec2(.09, .21) + vec2(uTime * .0014, .3)).g * .38;
        float cloud = smoothstep(.72 - uClouds * .32, .98 - uClouds * .2, w) * smoothstep(.02, .2, h);
        vec3 lit = mix(vec3(1.), mix(uSun, uLow, .35), .35) * mix(1., .62, uNight);
        c = mix(c, lit, cloud * .62);
        c += uSun * smoothstep(.99955 - uSize * .0007, .99985 - uSize * .0007, s) * (1. - uNight);
        c = mix(c, uLow, clamp((uAir - 1.) * .24, 0., .96) * (1. - .7 * smoothstep(.12, .8, h)));
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new Mesh(new SphereGeometry(10, 32, 20), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, u };
}

// ---------- The horizon ----------

const ridge = (n, x, y) => 1 - Math.abs(n(x, y));
// Drawn over the land with a soft foot, so hills rise out of the haze instead of standing on a line.
// Height of the skyline at an angle, for each kind of country and each layer, nearest first.
const SKYLINE = {
  forest: (n, a, k) => 3.5 + k * 3.6 + n(Math.cos(a) * 2.2 + k * 9, Math.sin(a) * 2.2) * (3 + k * 2) + n(Math.cos(a) * 6, Math.sin(a) * 6 + k * 5) * 1.4 + (k === 0 ? Math.abs(Math.sin(a * 230)) * 1.1 + Math.abs(Math.sin(a * 91)) * 0.6 : 0),
  islands: (n, a, k) => Math.max(-3, n(Math.cos(a) * 2.6 + k * 7, Math.sin(a) * 2.6 + k) * (9 + k * 6) - 2.5 + n(Math.cos(a) * 9, Math.sin(a) * 9 + k) * 1.6),
  mountains: (n, a, k) => 5 + k * 7 + ridge(n, Math.cos(a) * 2 + k * 5, Math.sin(a) * 2) * (8 + k * 7) + ridge(n, Math.cos(a) * 6 + k, Math.sin(a) * 6) * (3 + k * 2) - 7,
  peaks: (n, a, k) => ridge(n, Math.cos(a) * 2.7 + k * 5, Math.sin(a) * 2.7 + 2) ** 2.4 * (24 + k * 9) + ridge(n, Math.cos(a) * 8 + k, Math.sin(a) * 8) ** 1.6 * (7 + k * 2) - 7,
  mesas: (n, a, k) => { const v = n(Math.cos(a) * 2.8 + k * 6, Math.sin(a) * 2.8); return 1.5 + k * 1.5 + smooth(0.08, 0.17, v) * (9 + k * 5) + smooth(0.34, 0.4, v) * (4 + k * 2) + n(Math.cos(a) * 14, Math.sin(a) * 14) * 0.7; },
};

export function makeHorizon(theme, seed, shared) {
  const group = new Group(), n = noise2('hills' + seed), line = SKYLINE[theme.hills.kind], N = 420, ROWS = 12, mats = [];
  theme.hills.colors.forEach((hex, k) => {
    const R = 120 + k * 45, pos = [], col = [], up = [], index = [], base = rgb(hex), snow = theme.hills.snow && rgb(theme.hills.snow);
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * 6.283185, top = line(n, a, k), next = line(n, a + 0.02, k), lit = Math.max(-1, Math.min(1, (next - top) * 0.55));
      for (let j = 0; j < ROWS; j++) {
        const f = j / (ROWS - 1), y = -14 + (top + 14) * f;
        pos.push(Math.cos(a) * R, y, Math.sin(a) * R);
        const cap = snow ? smooth(13 + k * 6, 20 + k * 6, y + n(a * 9, y * 0.16 + k) * 5) * 0.8 : 0, light = 1 + lit * 0.13 * (theme.hills.kind === 'forest' ? 0.4 : 1);
        for (let c = 0; c < 3; c++) col.push((base[c] + ((snow?.[c] ?? 0) - base[c]) * cap) * light);
        up.push(Math.max(0, y) / 26);
        if (i < N && j < ROWS - 1) { const q = i * ROWS + j; index.push(q, q + 1, q + ROWS, q + 1, q + ROWS + 1, q + ROWS); }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.setAttribute('aUp', new Float32BufferAttribute(up, 1));
    g.setIndex(index);
    const m = new ShaderMaterial({
      side: DoubleSide, depthWrite: false, transparent: true,
      uniforms: { uLow: { value: new Vector3() }, uTint: { value: new Vector3(1, 1, 1) }, uFar: { value: 0.3 + k * 0.2 }, uAir: shared.air },
      vertexShader: 'attribute vec3 color; attribute float aUp; varying vec3 vC; varying float vU; void main() { vC = color; vU = aUp; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 uLow, uTint; uniform float uFar, uAir; varying vec3 vC; varying float vU; void main() { gl_FragColor = vec4(mix(vC * uTint, uLow, clamp(uFar + .5 * exp(-vU * 3.2) + (uAir - 1.) * .3, 0., 1.)), smoothstep(.0, .22, vU)); }',
    });
    const mesh = new Mesh(g, m);
    mesh.renderOrder = 3 - k;
    mesh.frustumCulled = false;
    mats.push(m);
    group.add(mesh);
  });
  return {
    group,
    light(l) { for (const m of mats) { m.uniforms.uLow.value.copy(v3(l.low)); m.uniforms.uTint.value.copy(v3(l.sun)).lerp(new Vector3(1, 1, 1), 0.55).multiplyScalar(1 - l.night * 0.45); } },
    dispose() { group.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); },
  };
}

export { v3 };
