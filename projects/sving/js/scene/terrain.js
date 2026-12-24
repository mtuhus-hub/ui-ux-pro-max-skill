import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, Vector4 } from '../../vendor/three.js';
import { lerp, smooth } from '../core/hole.js';

const CELL = 0.56, REACH = 46;

// Heights on a grid, and normals from the neighbours, which is both faster and smoother than
// averaging triangles.
function grid(x0, z0, nx, nz, cell, heightAt) {
  const h = new Float32Array((nx + 3) * (nz + 3)), at = (i, j) => h[(j + 1) * (nx + 3) + i + 1];
  for (let j = -1; j <= nz + 1; j++) for (let i = -1; i <= nx + 1; i++) h[(j + 1) * (nx + 3) + i + 1] = heightAt(x0 + i * cell, z0 + j * cell);
  const y = new Float32Array((nx + 1) * (nz + 1)), normal = new Float32Array(y.length * 3);
  for (let j = 0, k = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++, k++) {
      y[k] = at(i, j);
      const dx = at(i - 1, j) - at(i + 1, j), dz = at(i, j - 1) - at(i, j + 1), l = Math.hypot(dx, 2 * cell, dz);
      normal.set([dx / l, (2 * cell) / l, dz / l], k * 3);
    }
  }
  return { y, normal };
}

function indexOf(nx, nz) {
  const index = new Uint32Array(nx * nz * 6);
  for (let j = 0, k = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      index.set([a, c, b, b, c, d], k); k += 6;
    }
  }
  return new BufferAttribute(index, 1);
}

export function groundMaterial(theme, fields, noise, shared) {
  const c = (hex) => new Color(hex);
  const m = new MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uA: { value: fields.a }, uB: { value: fields.b }, uBox: { value: new Vector4(...fields.box) }, uNoise: { value: noise },
      uRough: { value: theme.rough.map(c) }, uFair: { value: theme.fairway.map(c) }, uGreen: { value: theme.green.map(c) },
      uSand: { value: c(theme.sand) }, uShore: { value: c(theme.shore) }, uSnow: { value: theme.snow ? 1 : 0 },
      uHollow: shared.hollow, uTime: shared.time, uCloud: shared.cloud,
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aHollow; attribute vec3 aHollowNormal; uniform float uHollow; varying vec3 vW;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(normal, aHollowNormal, uHollow));')
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, mix(position.y, aHollow, uHollow), position.z); vW = transformed;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uA, uB, uNoise; uniform vec4 uBox; uniform vec3 uRough[3], uFair[2], uGreen[2], uSand, uShore;
        uniform float uSnow, uHollow, uTime, uCloud; varying vec3 vW;
        float edge(float d, float w) { return smoothstep(w, -w, d); }`)
      .replace('#include <color_fragment>', `
        vec2 suv = (vW.xz - uBox.xy) / uBox.zw;
        vec4 A = texture2D(uA, suv), B = texture2D(uB, suv);
        float px = clamp(length(fwidth(vW.xz)) * .55, .012, .5);
        vec4 n1 = texture2D(uNoise, vW.xz * .021), n2 = texture2D(uNoise, vW.xz * .09 + .37), n3 = texture2D(uNoise, vW.xz * .47);
        float fine = n3.r * .6 + n3.g * .4;

        // Rough: three tones in soft patches, with a cut strip along the fairway.
        vec3 col = mix(uRough[0], uRough[1], smoothstep(.34, .68, n1.r * .55 + n2.g * .45));
        col = mix(col, uRough[2], smoothstep(.5, .78, n2.b) * .55);
        col *= mix(.8 + .4 * fine, .96 + .08 * fine, uSnow);
        col = mix(col, mix(col, uFair[1], .55), edge(A.x - 1.25 - (n2.r - .5) * 1.1, .22));

        // Fairway: mown in stripes that follow the bends of the hole.
        float stripe = smoothstep(-.12, .12, sin(B.z * 2.45));
        vec3 fair = mix(uFair[0], uFair[1], stripe) * (.94 + .12 * n2.a) * (.95 + .1 * fine);
        if (uSnow > .5) fair = mix(uFair[0], uFair[1], smoothstep(-.4, .4, sin(B.z * 9.))) ;
        col = mix(col, fair, edge(A.x, px + .03));

        // Green, with a collar around it and a finer cut on the diagonal.
        col = mix(col, uFair[0] * 1.02, edge(A.y - .75, px + .03));
        float cut = smoothstep(-.1, .1, sin((vW.x * .77 + vW.z * .64) * 4.2));
        col = mix(col, mix(uGreen[0], uGreen[1], cut) * (.98 + .04 * fine), edge(A.y, px + .02));

        // The tee, a small mown square.
        vec2 tq = abs(vW.xz - vec2(0., .25)) - vec2(1.25, 1.05);
        float tee = length(max(tq, 0.)) + min(max(tq.x, tq.y), 0.) - .35;
        col = mix(col, mix(uFair[0], uFair[1], step(0., sin(vW.x * 5.2))) * 1.04, edge(tee, px + .03));

        // Sand, deeper and cooler towards the lip, raked.
        col = mix(col, col * .72, edge(A.z - .2, .2) * .8);
        float rake = sin(vW.x * 9. + n2.r * 9.) * .5 + .5;
        vec3 sand = uSand * mix(.78, 1., smoothstep(.02, -.75, A.z)) * (.965 + .05 * rake);
        col = mix(col, sand, edge(A.z, px + .02));

        // Banks and beds.
        float wet = min(A.w, mix(9., B.x, step(.02, uHollow)));
        col = mix(col, uShore * (.86 + .28 * fine), smoothstep(.62 + n2.r * .5, .06, wet) * .92);
        col *= mix(1., .55, smoothstep(.0, -1.2, wet));

        // Shade under the trees, and slow clouds across it all.
        col *= 1. - B.y * mix(.5, .16, uSnow);
        float cloud = texture2D(uNoise, vW.xz * .0065 + vec2(uTime * .0045, uTime * .0016)).g;
        col *= 1. - smoothstep(.46, .72, cloud) * .2 * uCloud;
        diffuseColor.rgb = col;`);
  };
  return m;
}

export function buildGround(hole, theme, fields, noise, shared) {
  const xs = Array.from({ length: 21 }, (_, i) => hole.at(i / 20).x);
  const x0 = Math.min(...xs) - REACH, x1 = Math.max(...xs) + REACH, z0 = -hole.length - 40, z1 = 19;
  const nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL);
  const plain = grid(x0, z0, nx, nz, CELL, hole.height);
  const filled = grid(x0, z0, nx, nz, CELL, (x, z) => hole.hollow(x, z));

  const g = new BufferGeometry(), n = plain.y.length, pos = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) pos.set([x0 + (k % (nx + 1)) * CELL, plain.y[k], z0 + Math.floor(k / (nx + 1)) * CELL], k * 3);
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(plain.normal, 3));
  g.setAttribute('aHollow', new BufferAttribute(filled.y, 1));
  g.setAttribute('aHollowNormal', new BufferAttribute(filled.normal, 3));
  g.setIndex(indexOf(nx, nz));
  const near = new Mesh(g, groundMaterial(theme, fields, noise, shared));
  near.receiveShadow = true;

  // The land beyond, coarse, tucked in under the edge of the detailed part.
  const cell = 13, size = 44, fx = (x0 + x1) / 2 - (size / 2) * cell, fz = (z0 + z1) / 2 - (size / 2) * cell;
  const far = grid(fx, fz, size, size, cell, (x, z) => {
    const inside = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    return lerp(hole.height(x, z) - 0.25, -6, smooth(0, 5, inside)) + 2.6 * smooth(20, 170, -inside) * (hole.waters.some((w) => w.kind === 'sea') ? 0 : 1);
  });
  const fg = new BufferGeometry(), fp = new Float32Array(far.y.length * 3);
  for (let k = 0; k < far.y.length; k++) fp.set([fx + (k % (size + 1)) * cell, far.y[k], fz + Math.floor(k / (size + 1)) * cell], k * 3);
  fg.setAttribute('position', new BufferAttribute(fp, 3));
  fg.setAttribute('normal', new BufferAttribute(far.normal, 3));
  fg.setIndex(indexOf(size, size));
  const beyond = new Mesh(fg, new MeshLambertMaterial({ color: new Color(theme.rough[0]).lerp(new Color(theme.rough[2]), 0.35) }));
  return { near, beyond, dispose() { g.dispose(); fg.dispose(); near.material.dispose(); beyond.material.dispose(); } };
}

export const onGround = (hole, x, z, hollow) => (hollow ? hole.hollow(x, z) : hole.height(x, z));
