import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial, Vector3, Vector4 } from '../../vendor/three.js';
import { v3 } from './sky.js';

function sheet(points, center) {
  const pos = [center[0], 0, center[1]], index = [];
  points.forEach(([x, z], i) => { pos.push(x, 0, z); index.push(0, ((i + 1) % points.length) + 1, i + 1); });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

function ribbon(w) {
  const pos = [], index = [], n = 40;
  for (let i = 0; i <= n; i++) {
    const u = (i / n - 0.5) * 2 * w.reach;
    for (const v of [-1.05, 1.05]) { const [x, z] = w.path(u, v); pos.push(x, 0, z); }
    if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

export function buildWater(hole, theme, fields, noise, shared) {
  const group = new Group(), mats = [], u = { uTop: { value: new Vector3() }, uLow: { value: new Vector3() }, uSun: { value: new Vector3() }, uDir: { value: new Vector3() }, uFog: { value: new Vector3() } };
  const material = (kind) => {
    const m = new ShaderMaterial({
      side: DoubleSide,
      uniforms: {
        ...u, uTime: shared.time, uNoise: { value: noise }, uField: { value: kind === 'hazard' ? fields.b : fields.a }, uBox: { value: new Vector4(...fields.box) },
        uDeep: { value: v3(theme.water[0]) }, uShallow: { value: v3(theme.water[1]) }, uSea: { value: kind === 'sea' ? 1 : 0 }, uIce: { value: theme.snow && kind !== 'creek' ? 1 : 0 }, uRipple: shared.ripple, uAir: shared.air,
      },
      vertexShader: 'varying vec3 vW; varying float vZ; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 v = viewMatrix * w; vZ = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: `
        uniform vec3 uTop, uLow, uSun, uDir, uFog, uDeep, uShallow; uniform sampler2D uNoise, uField; uniform vec4 uBox, uRipple; uniform float uTime, uSea, uIce, uAir; varying vec3 vW; varying float vZ;
        void main() {
          vec2 q = vW.xz, s = (q - uBox.xy) / uBox.zw;
          float sd = ${kind === 'hazard' ? 'texture2D(uField, s).r' : 'texture2D(uField, s).a'}, still = 1. - uIce;
          // The field ends where the detail does. Beyond that the sea is open and deep.
          vec2 past = max(abs(s - .5) - .5, 0.);
          sd = mix(sd, -8., uSea * smoothstep(0., .035, max(past.x, past.y)));
          vec2 a = texture2D(uNoise, q * .07 + uTime * vec2(.012, .008) * still).rg - .5, b = texture2D(uNoise, q * .23 - uTime * vec2(.016, .011) * still).ba - .5;
          float r = distance(q, uRipple.xy), ring = uRipple.w * sin(r * 5. - uRipple.z * 9.) * exp(-r * .5) * smoothstep(uRipple.z * 2.6, uRipple.z * 2.6 - 1., r);
          vec3 N = normalize(vec3((a.x * .34 + b.x * .3) * (.25 + .75 * still) + ring * .3, 1., (a.y * .34 + b.y * .3) * (.25 + .75 * still)));
          vec3 V = normalize(cameraPosition - vW), R = reflect(-V, N);
          float f = .05 + .8 * pow(1. - max(dot(N, V), 0.), 4.);
          vec3 sky = mix(uLow, uTop, smoothstep(.02, .7, R.y));
          vec3 body = mix(uShallow, uDeep, smoothstep(-.1, mix(-1.9, -7., uSea), sd));
          if (uIce > .5) body = mix(body, vec3(.93, .97, 1.), .35 + .45 * smoothstep(.45, .8, texture2D(uNoise, q * .11).b));
          vec3 c = mix(body * mix(vec3(1.), uLow, .35), sky, clamp(f, 0., .85));
          float g = max(dot(R, uDir), 0.);
          c += uSun * (pow(g, 260.) * 1.1 + pow(g, 28.) * .13);
          float lap = sin(uTime * .9 + q.x * .7 + q.y * .5) * .16 + (b.x + a.y) * .5;
          c = mix(c, vec3(1.), smoothstep(-.42 + lap, -.1 + lap * .5, sd) * mix(.16, .62, uSea) * still);
          c = mix(c, uFog, 1. - exp(-vZ * vZ * .00006 * uAir * uAir));
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    mats.push(m);
    return m;
  };
  for (const w of hole.waters) {
    let g;
    if (w.kind === 'sea') g = sheet([[-420, -420], [420, -420], [420, 420], [-420, 420]], [0, 0]);
    else g = w.kind === 'creek' ? ribbon(w) : sheet(w.outline(44, 0.3), [w.x, w.z]);
    const m = new Mesh(g, material(w.kind));
    m.position.y = w.level;
    m.frustumCulled = false;
    group.add(m);
  }
  const hazard = new Mesh(sheet(hole.hazard.outline(48, 0.3), [hole.hazard.x, hole.hazard.z]), material('hazard'));
  hazard.visible = false;
  hazard.position.y = hole.hazard.level;
  group.add(hazard);
  return {
    group, hazard,
    light(l, dir) { u.uTop.value.copy(v3(l.top)); u.uLow.value.copy(v3(l.low)); u.uFog.value.copy(v3(l.low)); u.uSun.value.copy(v3(l.sun)).multiplyScalar(1 - l.night * 0.5); u.uDir.value.copy(dir); },
    dispose() { group.children.forEach((m) => m.geometry.dispose()); mats.forEach((m) => m.dispose()); },
  };
}
