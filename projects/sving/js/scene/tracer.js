import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector3 } from '../../vendor/three.js';
import { rgb } from './themes.js';

// The line a ball draws in the air: the same width on screen however far away it is.
export function makeTracer(path, color, pixel) {
  // Drawn to where the ball comes down. A putt is drawn all the way.
  const end = path.land, step = Math.max(1, Math.floor(end / 80)), ids = [];
  for (let i = 0; i < end; i += step) ids.push(i);
  ids.push(end);
  const n = ids.length, pos = new Float32Array(n * 6), prev = new Float32Array(n * 6), next = new Float32Array(n * 6), side = new Float32Array(n * 2), at = new Float32Array(n * 2), index = [];
  const point = (i) => { const k = ids[Math.max(0, Math.min(n - 1, i))] * 3; return [path.pts[k], path.pts[k + 1] + 0.03, path.pts[k + 2]]; };
  for (let i = 0; i < n; i++) {
    for (const s of [0, 1]) {
      const k = i * 2 + s;
      pos.set(point(i), k * 3); prev.set(point(i - 1), k * 3); next.set(point(i + 1), k * 3);
      side[k] = s ? 1 : -1; at[k] = ids[i] / end;
    }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  const g = new BufferGeometry();
  for (const [name, data, size] of [['position', pos, 3], ['aPrev', prev, 3], ['aNext', next, 3], ['aSide', side, 1], ['aAt', at, 1]]) g.setAttribute(name, new BufferAttribute(data, size));
  g.setIndex(index);
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: DoubleSide,
    uniforms: { uColor: { value: new Vector3(...rgb(color)) }, uHead: { value: 1 }, uLive: { value: 0 }, uAlpha: { value: 0.95 }, uPixel: pixel, uWide: { value: 2 } },
    vertexShader: `attribute vec3 aPrev, aNext; attribute float aSide, aAt; uniform float uPixel, uWide; varying float vS, vA;
      void main() {
        vec3 v = (modelViewMatrix * vec4(position, 1.)).xyz, a = (modelViewMatrix * vec4(aPrev, 1.)).xyz, b = (modelViewMatrix * vec4(aNext, 1.)).xyz;
        vec3 across = cross(b - a, v); across /= max(length(across), 1e-5);
        v += across * aSide * uWide * uPixel * max(-v.z, .4);
        vS = aSide; vA = aAt; gl_Position = projectionMatrix * vec4(v, 1.);
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uHead, uLive, uAlpha; varying float vS, vA;
      void main() {
        if (vA > uHead) discard;
        float soft = smoothstep(1., .5, abs(vS)), hot = smoothstep(.16, 0., uHead - vA) * uLive;
        gl_FragColor = vec4(mix(uColor, vec3(1.), hot * .75), soft * uAlpha * smoothstep(0., .06, vA));
      }`,
  });
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, u: m.uniforms, dispose() { g.dispose(); m.dispose(); } };
}
