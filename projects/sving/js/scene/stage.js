import {
  CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, FogExp2, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry, Vector3, Vector4, WebGLRenderer,
} from '../../vendor/three.js';
import { BALL, shot } from '../core/flight.js';
import { clamp, lerp, random, smooth } from '../core/hole.js';
import { plantAll } from './plants.js';
import { buildProps } from './props.js';
import { makeHorizon, makeSky, v3 } from './sky.js';
import { buildGround } from './terrain.js';
import { clothTexture, groundFields, noiseTexture } from './textures.js';
import { lightAt, THEMES } from './themes.js';
import { makeTracer } from './tracer.js';
import { buildWater } from './water.js';

const RAD = Math.PI / 180;
const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const nextFrame = () => new Promise((done) => setTimeout(done, 0));
const WIND = [0.12, 0.5, 1.25];
const TILT = 0.46; // how far above the hole the camera goes at the end of the day, for each metre away
const HAZE = 0.0076; // on a clear day
const BRIGHT = 0.95, FAINT = 0.12; // the lines in the air: when they are the point, and when they are not

export class Stage {
  constructor(canvas, { reduced = false } = {}) {
    this.canvas = canvas;
    this.reduced = reduced;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);

    this.scene = new Scene();
    this.scene.fog = new FogExp2('#ffffff', HAZE);
    this.camera = new PerspectiveCamera(40, 1, 0.12, 900);
    this.noise = noiseTexture();
    this.shared = { time: { value: 0 }, wind: { value: WIND[1] }, hollow: { value: 0 }, cloud: { value: 1 }, air: { value: 1 }, ripple: { value: new Vector4(0, 0, 9, 0) } };
    this.pixel = { value: 0.002 };

    this.sky = makeSky(this.noise, this.shared);
    this.sun = new DirectionalLight('#fff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.06;
    this.sun.shadow.radius = 3;
    this.fill = new HemisphereLight('#fff', '#888', 1.5);
    this.scene.add(this.sky.mesh, this.sun, this.sun.target, this.fill);

    this.ball = new Group();
    this.sphere = new Mesh(new SphereGeometry(BALL, 24, 18), new MeshLambertMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: 0.12 }));
    this.peg = new Mesh(new CylinderGeometry(0.075, 0.03, 0.2, 8), new MeshLambertMaterial({ color: '#D9A86C' }));
    this.peg.position.y = -BALL - 0.07;
    this.ball.add(this.sphere, this.peg);
    this.blot = new Mesh(new CircleGeometry(1, 24), new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uAlpha: { value: 0.4 } },
      vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform float uAlpha; varying vec2 vQ; void main() { gl_FragColor = vec4(0., .04, .02, uAlpha * smoothstep(1., .1, length(vQ))); }',
    }));
    this.blot.rotation.x = -Math.PI / 2;
    this.scene.add(this.ball, this.blot);

    this.pos = new Vector3(0, 3, 8);
    this.look = new Vector3(0, 1, -10);
    this.pose = { p: new Vector3(), t: new Vector3() };
    this.tracers = [];
    this.strokes = [];
    this.total = 3;
    this.yaw = 0;
    this.yawGoal = 0;
    this.job = null;
    this.live = true;
    this.last = 0;
    this.slow = 0;
    this.frame = this.frame.bind(this);
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { this.renderer.shadowMap.needsUpdate = true; });
    requestAnimationFrame(this.frame);
  }

  // ---------- Setting the scene ----------

  async setHole(hole) {
    if (this.hole?.id === hole.id) return;
    const token = (this.token = {});
    const theme = THEMES[hole.course.id], parts = {};
    parts.fields = groundFields(hole);
    await nextFrame();
    if (this.token !== token) return;
    parts.ground = buildGround(hole, theme, parts.fields, this.noise, this.shared);
    await nextFrame();
    if (this.token !== token) return;
    parts.plants = plantAll(hole, theme, this.shared);
    parts.props = buildProps(hole);
    parts.water = buildWater(hole, theme, parts.fields, this.noise, this.shared);
    parts.horizon = makeHorizon(theme, hole.course.id, this.shared);
    parts.flag = this.makeFlag(hole, theme);

    this.clear();
    this.hole = hole; this.theme = theme; this.parts = parts;
    this.sphere.material.color.set(theme.ball);
    this.sphere.material.emissive.set(theme.ball);
    this.world = new Group();
    this.world.add(parts.ground.beyond, parts.ground.near, ...parts.plants.meshes, parts.props.group, parts.water.group, parts.horizon.group, parts.flag.group);
    this.scene.add(this.world);
    this.shared.hollow.value = 0;
    this.shared.cloud.value = theme.snow ? 0.5 : 1;
    this.setLight(this.hour ?? 12);
    this.renderer.compile(this.scene, this.camera);
  }

  makeFlag(hole, theme) {
    const group = new Group(), y = hole.height(hole.flag.x, hole.flag.z), white = new MeshLambertMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: 0.15 });
    const pole = new Mesh(new CylinderGeometry(0.035, 0.035, 3.1, 8), white);
    pole.position.y = 1.5;
    const cloth = new PlaneGeometry(1.35, 0.9, 14, 6);
    cloth.translate(0.675, 0, 0);
    const m = new MeshLambertMaterial({ map: clothTexture(hole.n, theme.cloth), side: DoubleSide, emissive: '#fff', emissiveIntensity: 0.14 });
    m.emissiveMap = m.map;
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.shared.time; s.uniforms.uWind = this.shared.wind;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind;').replace('#include <begin_vertex>', `
        vec3 transformed = position; float x = position.x, calm = clamp(1. - uWind * 1.15, 0., 1.);
        transformed.z += sin(x * 4.2 - uTime * (3. + uWind * 5.)) * .13 * x * (.35 + uWind * .7) + sin(x * 7. - uTime * 7. + position.y * 2.) * .05 * x * uWind;
        transformed.y -= calm * x * (.62 + .12 * sin(uTime * 1.3)); transformed.x *= 1. - calm * .3;`);
    };
    const flag = new Mesh(cloth, m);
    flag.position.set(0.02, 2.58, 0);
    const tip = new Mesh(new SphereGeometry(0.06, 10, 8), white);
    tip.position.y = 3.08;
    const stick = new Group();
    stick.add(pole, flag, tip);
    pole.castShadow = flag.castShadow = true;
    stick.position.set(hole.flag.x, y, hole.flag.z);
    const cup = new Mesh(new CircleGeometry(0.21, 24), new MeshBasicMaterial({ color: '#14251A' })), rim = new Mesh(new CircleGeometry(0.245, 24), new MeshBasicMaterial({ color: '#F4F4EE' }));
    for (const [o, up] of [[rim, 0.022], [cup, 0.028]]) { o.rotation.x = -Math.PI / 2; o.position.set(hole.flag.x, y + up, hole.flag.z); }
    const marker = new SphereGeometry(0.13, 14, 10), paint = new MeshLambertMaterial({ color: theme.cloth });
    group.add(stick, rim, cup);
    for (const x of [-1.15, 1.15]) { const o = new Mesh(marker, paint); o.position.set(x, hole.height(x, -0.35) + 0.08, -0.35); o.castShadow = true; group.add(o); }
    return { group, stick, y };
  }

  clear() {
    this.dropTracers();
    if (!this.world) return;
    this.scene.remove(this.world);
    for (const k of ['ground', 'plants', 'props', 'water', 'horizon']) this.parts[k].dispose();
    this.parts.flag.group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    this.parts.fields.a.dispose(); this.parts.fields.b.dispose();
    this.world = null;
  }

  setLight(hour) {
    this.hour = hour;
    if (!this.hole) return;
    const l = (this.light = lightAt(this.hole.course.id, hour)), dir = new Vector3(Math.sin(l.az * RAD) * Math.cos(l.el * RAD), Math.sin(l.el * RAD), -Math.cos(l.az * RAD) * Math.cos(l.el * RAD));
    const u = this.sky.u;
    u.uTop.value.copy(v3(l.top)); u.uMid.value.copy(v3(l.mid)); u.uLow.value.copy(v3(l.low)); u.uSun.value.copy(v3(l.sun)); u.uDir.value.copy(dir);
    u.uSize.value = l.sunSize; u.uNight.value = l.night; u.uClouds.value = this.theme.clouds ?? 0.5;
    this.scene.fog.color.set(l.low);
    this.sun.color.set(l.sun); this.sun.intensity = l.power;
    this.fill.color.set(l.sky); this.fill.groundColor.set(l.bounce); this.fill.intensity = l.fill;
    const mid = this.hole.at(0.46), s = this.sun, cam = s.shadow.camera, reach = this.hole.length / 2 + 13;
    s.target.position.set(mid.x, 0, mid.z);
    s.position.copy(s.target.position).addScaledVector(dir, 90);
    s.target.updateMatrixWorld();
    cam.left = -reach; cam.right = reach; cam.top = reach * 0.86; cam.bottom = -reach * 0.86; cam.near = 5; cam.far = 190;
    cam.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;
    this.parts.water.light(l, dir);
    this.parts.horizon.light(l);
    this.parts.props.glass.color.set(l.low).lerp(new Color('#4E6A7E'), 0.6).lerp(new Color('#FFC46B'), clamp(l.night * 1.4 + (l.el < 18 ? 0.45 : 0)));
  }

  // Smoke and dust come and go where the hole says so, and lift when the day is done.
  get air() { const [lo, hi] = this.hole.air; return this.done ? 1 : lerp(lo, hi, 0.5 - 0.5 * Math.cos(this.shared.time.value * 0.24)); }
  breathe(k) { const a = this.shared.air; a.value += (this.air - a.value) * k; this.scene.fog.density = HAZE * a.value; }

  setWind(level) { this.windGoal = WIND[level] ?? WIND[1]; }

  resize(w, h) {
    if (!w || !h) return;
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    const c = this.camera;
    c.aspect = w / h;
    c.fov = clamp((2 * Math.atan(Math.tan(18.5 * RAD) / c.aspect)) / RAD, 37, 58);
    // When something covers a part of the picture, everything moves up or to the left by that share.
    const { lift = 0, aside = 0 } = this;
    if (lift || aside) c.setViewOffset(w, h, w * aside, h * lift, w, h); else c.clearViewOffset();
    c.updateProjectionMatrix();
    this.pixel.value = (2 * Math.tan((c.fov * RAD) / 2)) / h;
    this.stale = true;
  }

  // ---------- Where things are ----------

  groundY(x, z) { return this.shared.hollow.value > 0.5 ? this.hole.hollow(x, z) : this.hole.height(x, z); }
  spot(k) { return this.hole.spot(k, this.total); }
  ballAt(k) { const s = this.spot(k); return new Vector3(s.x, this.groundY(s.x, s.z) + BALL + (k === 0 ? 0.14 : 0), s.z); }

  // Standing behind the ball, looking the way the next stroke goes.
  address(k, out = { p: new Vector3(), t: new Vector3() }) {
    const { hole } = this, b = this.ballAt(k), left = 1 - this.spot(k).t, onGreen = hole.green.sd(b.x, b.z) < 0.3 && k > 0;
    const next = this.ballAt(Math.min(k + 1, this.total)), flag = new Vector3(hole.flag.x, this.parts.flag.y, hole.flag.z);
    const aim = onGreen ? flag : next.clone().lerp(flag, left > 0.6 ? 0.45 : 0.75), dir = new Vector3(aim.x - b.x, 0, aim.z - b.z).normalize();
    const back = onGreen ? 4.6 : 6.6, up = onGreen ? 2.25 : 2.05;
    out.p.set(b.x - dir.x * back, 0, b.z - dir.z * back);
    out.p.y = Math.max(b.y + up, hole.height(out.p.x, out.p.z) + 1.35);
    const reach = onGreen ? Math.max(3, b.distanceTo(flag) + 1.4) : 17;
    out.t.set(b.x + dir.x * reach, 0, b.z + dir.z * reach);
    out.t.y = onGreen ? flag.y + 0.35 : out.p.y - (back + reach) * 0.078 + clamp((flag.y - b.y) * 0.16, -0.6, 0.6);
    return out;
  }

  // Behind a ball that came down somewhere else than on the day's own line of play.
  behind(path) {
    const { hole } = this, i = path.cup * 3, x = path.pts[i], z = path.pts[i + 2], dx = hole.flag.x - x, dz = hole.flag.z - z, d = Math.hypot(dx, dz) || 1, y = this.groundY(x, z) + 2.1;
    return { p: new Vector3(x - (dx / d) * 6.6, y, z - (dz / d) * 6.6), t: new Vector3(x + (dx / d) * 17, y - 1.9, z + (dz / d) * 17) };
  }

  // From the side and above, with every arc in view.
  overview(turn = 0, out = { p: new Vector3(), t: new Vector3() }) {
    const { hole } = this, pin = hole.flag, side = -(hole.side || 1), a = Math.atan2(pin.z, pin.x) + Math.PI + side * (0.42 + turn);
    const mx = pin.x * 0.52, mz = pin.z * 0.52, far = this.fit(mx, mz, Math.atan2(pin.z, pin.x) + Math.PI + side * 0.42);
    out.t.set(mx, 1.6 + hole.rise * 0.5, mz);
    out.p.set(mx + Math.cos(a) * far, 0, mz + Math.sin(a) * far);
    out.p.y = Math.max(far * TILT + 2, hole.height(out.p.x, out.p.z) + 3);
    return out;
  }

  // How far back the camera must stand for both the tee and the green to be in the picture.
  fit(mx, mz, a) {
    const key = `${this.hole.id} ${this.w} ${this.h}`;
    if (this.fitted?.key === key) return this.fitted.far;
    const cam = this.camera.clone(), v = new Vector3(), { flag, rise } = this.hole;
    let far = this.hole.length * 0.5;
    for (; far < 130; far += 1.5) {
      cam.position.set(mx + Math.cos(a) * far, far * TILT + 2, mz + Math.sin(a) * far);
      cam.lookAt(mx, 1.6 + rise * 0.5, mz);
      cam.updateMatrixWorld();
      const out = [[0, 0, 0], [flag.x, rise + 3, flag.z]].some(([x, y, z]) => { v.set(x, y, z).project(cam); return Math.abs(v.x) > 0.74 || v.y < -0.72 || v.y > 0.42; });
      if (!out) break;
    }
    this.fitted = { key, far };
    return far;
  }

  // ---------- The day so far ----------

  dropTracers() { for (const t of this.tracers) { this.scene.remove(t.mesh); t.dispose(); } this.tracers = []; }

  // strokes: [{ color, q, water }] in the order they were hit. No animation.
  setDay({ total, strokes, hazard, wind = 1 }) {
    if (!this.hole) return;
    this.begin();
    this.total = Math.max(1, total);
    this.strokes = strokes;
    this.setWind(wind);
    this.shared.wind.value = this.windGoal;
    this.fillHazard(hazard ? 1 : 0);
    this.dropTracers();
    strokes.forEach((s, i) => this.addTracer(this.pathOf(i, s), s.color));
    this.place();
    this.rest(this.done ? 'overview' : 'address');
  }

  get done() { return this.strokes.length >= this.total && this.total > 0; }

  place() {
    const k = Math.min(this.strokes.length, this.total), b = this.ballAt(k);
    this.ball.position.copy(b);
    this.ball.visible = !this.done;
    this.peg.visible = k === 0;
    this.shadowBall();
  }

  shadowBall() {
    const { x, y, z } = this.ball.position, g = this.groundY(x, z), up = Math.max(0, y - g - BALL);
    this.blot.position.set(x, g + 0.035, z);
    this.blot.scale.setScalar(BALL * (1.5 + up * 0.5));
    this.blot.material.uniforms.uAlpha.value = 0.5 / (1 + up * 0.9);
    this.blot.visible = this.ball.visible;
  }

  fillHazard(v) {
    if (!this.parts) return;
    const { water, plants } = this.parts;
    this.shared.hollow.value = v;
    water.hazard.visible = plants.hazardReeds.visible = v > 0.01;
    water.hazard.position.y = this.hole.hazard.level - 0.95 * (1 - v);
    plants.hazardReeds.position.y = -1.2 * (1 - v);
  }

  // The path of stroke number i. A carry over the hazard starts at the bank if the ball is already past it.
  pathOf(i, s) {
    const { hole, total } = this, last = i + 1 >= total, a = this.spot(Math.min(i, total)), b = this.spot(Math.min(i + 1, total)), rnd = random(`${hole.id}-${i}-${s.water ? 'w' : ''}`);
    const ground = (x, z) => this.groundY(x, z), curve = (rnd() - 0.5) * 2.6 + (s.q == null ? 0 : (1 - s.q) * (rnd() < 0.5 ? -1.6 : 1.6));
    if (s.water && !(a.t < hole.hazard.near && b.t > hole.hazard.far)) {
      const from = hole.at(Math.max(0, hole.hazard.near - 1.4 / hole.length)), to = hole.at(hole.hazard.far + 3 / hole.length);
      return { ...shot({ from, to, ground, kind: 'full', curve: curve * 0.4 }), kind: 'full', aside: true };
    }
    const dist = Math.hypot(b.x - a.x, b.z - a.z), kind = i > 0 && hole.green.sd(a.x, a.z) < 0.2 ? 'putt' : dist < 9.5 ? 'chip' : 'full';
    return { ...shot({ from: a, to: b, ground, kind, curve: curve * { putt: 0.25, chip: 0.3, full: 1 }[kind], holed: last }), kind };
  }

  addTracer(path, color) {
    const t = makeTracer(path, color, this.pixel);
    this.scene.add(t.mesh);
    this.tracers.push(t);
    return t;
  }

  // ---------- Things that happen ----------

  stop() { const j = this.job; this.job = null; j?.finish(); }
  // Starts something new. The answer tells whether it is still the latest thing going on.
  begin() { this.stop(); const n = (this.turnNo = (this.turnNo ?? 0) + 1); return () => n === this.turnNo; }
  skip() { if (this.job?.skippable) this.job.t = this.job.length; }
  get busy() { return !!this.job; }

  // Runs fn(progress, seconds) every frame until the time is up.
  run(length, fn, { skippable = false } = {}) {
    this.stop();
    if (this.reduced) { fn(1, length); return Promise.resolve(); }
    return new Promise((done) => { this.job = { t: 0, length, fn, skippable, finish: () => { fn(1, length); done(); } }; });
  }

  rest(mode) { this.mode = mode; this.restAt = this.shared.time.value; }

  cut(pose) { this.pos.copy(pose.p); this.look.copy(pose.t); }

  snap() {
    const all = this.mode === 'overview';
    this.breathe(1);
    this.cut(all ? this.overview() : this.address(Math.min(this.strokes.length, this.total)));
    for (const t of this.tracers) t.u.uAlpha.value = all ? BRIGHT : FAINT;
    this.stale = true;
  }

  // From the flag, backwards over the hole, down to the ball.
  flyover() {
    const mine = this.begin(), { hole } = this, goal = this.address(this.strokes.length), flag = new Vector3(hole.flag.x, this.parts.flag.y + 1, hole.flag.z), swing = (hole.side || 1) * 2.2;
    this.mode = 'job';
    return this.run(4.6, (u) => {
      const e = inOut(u), t = lerp(0.9, -0.02, e), at = hole.at(t), up = lerp(2.6, 0, e) + 5.4 * Math.sin(Math.PI * Math.min(1, e * 1.05)) ** 1.2;
      this.pos.set(at.x - at.dz * swing * Math.sin(Math.PI * e), hole.height(at.x, at.z) + up + 0.9, at.z).lerp(goal.p, smooth(0.72, 1, e));
      this.look.copy(flag).lerp(goal.t, smooth(0.55, 1, e));
    }, { skippable: true }).then(() => { if (mine()) this.rest('address'); });
  }

  // One stroke. on.strike, on.land and on.cup are called as they happen.
  async hit(stroke, { total = this.total, on = {} } = {}) {
    if (!this.hole) return;
    const mine = this.begin(), from = this.address(this.strokes.length), i = this.strokes.length;
    this.total = Math.max(1, total);
    this.strokes = [...this.strokes, stroke];
    const path = this.pathOf(i, stroke), tracer = this.addTracer(path, stroke.color), holed = this.done && !path.aside;
    tracer.u.uLive.value = 1; tracer.u.uHead.value = 0; tracer.u.uWide.value = 3;

    const start = path.aside ? this.bank() : from, goal = path.aside ? this.behind(path) : this.done ? this.cupView() : this.address(this.strokes.length), putt = path.land === path.cup;
    if (path.aside) this.cut(start);
    this.ball.visible = true;
    this.peg.visible = i === 0 && !path.aside;
    const teeUp = i === 0 && !path.aside ? 0.14 : 0, b = this.ball.position, prev = new Vector3(), aim = new Vector3();
    const span = path.time + (putt ? 0.15 : 0.3), down = path.land / 60 / span;
    let landed = false, cupped = false;
    on.strike?.(path.kind, path.time);
    this.mode = 'job';
    await this.run(span, (u, s) => {
      const f = clamp(s / path.time) * (path.n - 1), k = Math.min(path.n - 2, Math.floor(f)), r = f - k, P = path.pts, c = k * 3;
      prev.copy(b);
      b.set(lerp(P[c], P[c + 3], r), lerp(P[c + 1], P[c + 4], r) + teeUp * (1 - smooth(0, 0.2, s)), lerp(P[c + 2], P[c + 5], r));
      this.sphere.rotation.x -= Math.hypot(b.x - prev.x, b.z - prev.z) * 3;
      this.peg.visible = this.peg.visible && s < 0.02;
      tracer.u.uHead.value = f / path.land;
      if (!landed && f >= path.land && !putt) { landed = true; on.land?.(); }
      if (!cupped && holed && f >= path.cup) { cupped = true; on.cup?.(); }
      this.shadowBall();
      if (holed && f > path.cup) this.blot.visible = false;
      const go = smooth(putt ? 0 : 0.12, 0.97, u), arc = Math.sin(Math.PI * go) * (putt ? 0.2 : 1.5);
      this.pos.lerpVectors(start.p, goal.p, go).setY(lerp(start.p.y, goal.p.y, go) + arc);
      this.pos.y = Math.max(this.pos.y, this.hole.height(this.pos.x, this.pos.z) + 1.1);
      aim.copy(b);
      if (!putt) aim.lerp(goal.t, smooth(down - 0.3, down + 0.22, u)); else aim.lerpVectors(start.t, goal.t, go);
      this.look.lerpVectors(start.t, aim, smooth(0, 0.2, u));
    }, { skippable: true });
    tracer.u.uLive.value = 0; tracer.u.uHead.value = 1; tracer.u.uWide.value = 2;
    if (!mine()) return;
    if (!path.aside) this.place();
    if (path.aside) { await this.run(0.35, () => {}); if (!mine()) return; this.place(); this.cut(this.address(Math.min(this.strokes.length, this.total))); }
    if (!this.done) this.rest('address');
  }

  cupView() {
    const { hole } = this, a = this.spot(this.total - 1), dx = hole.flag.x - a.x, dz = hole.flag.z - a.z, d = Math.hypot(dx, dz) || 1, y = this.parts.flag.y;
    return { p: new Vector3(hole.flag.x - (dx / d) * 3.4 - (dz / d) * 1.1, y + 1.75, hole.flag.z - (dz / d) * 3.4 + (dx / d) * 1.1), t: new Vector3(hole.flag.x, y + 0.25, hole.flag.z) };
  }

  bank() {
    const { hole } = this, t = hole.hazard.near - 1.4 / hole.length, a = hole.at(t), y = hole.height(a.x, a.z);
    return { p: new Vector3(a.x - a.dx * 5.4, y + 2.3, a.z - a.dz * 5.4), t: new Vector3(a.x + a.dx * 14, y + 0.4, a.z + a.dz * 14) };
  }

  // The camera rises, and the strokes of the day are drawn once more.
  async reveal() {
    const mine = this.begin();
    this.ball.visible = this.blot.visible = false;
    if (this.reduced) { this.rest('overview'); this.snap(); return; }
    const from = { p: this.pos.clone(), t: this.look.clone() }, to = this.overview(), n = this.tracers.length, was = this.tracers.map((t) => t.u.uAlpha.value);
    this.mode = 'job';
    await this.run(2.6 + n * 0.22, (u, s) => {
      const e = inOut(clamp(s / 2.2));
      this.pos.lerpVectors(from.p, to.p, e);
      this.look.lerpVectors(from.t, to.t, e);
      this.tracers.forEach((t, i) => { const p = clamp((s - 1.1 - i * 0.24) / 0.8); t.u.uHead.value = s < 1 ? 1 : inOut(p); t.u.uLive.value = s >= 1 && p < 1 ? 1 : 0; t.u.uAlpha.value = s < 1 ? was[i] * (1 - s) : BRIGHT; });
    }, { skippable: true });
    this.tracers.forEach((t) => { t.u.uHead.value = 1; t.u.uLive.value = 0; t.u.uAlpha.value = BRIGHT; });
    if (mine()) this.rest('overview');
  }

  // Water fills the hollow in front of the tee, or drains away.
  async setHazard(on) {
    if (!this.hole || (this.shared.hollow.value > 0.5) === on) return;
    const mine = this.begin();
    const back = this.mode, { hole } = this, z = hole.hazard, y = hole.height(0, 0), from = { p: this.pos.clone(), t: this.look.clone() };
    const view = { p: new Vector3(hole.at(0).x - 1.2, y + 4.6, 6.2), t: new Vector3(z.x, z.level, z.z) };
    this.mode = 'job';
    await this.run(2.9, (u, s) => {
      const near = smooth(0, 0.8, s) * (1 - smooth(2.2, 2.9, s));
      this.pos.lerpVectors(from.p, view.p, near); this.look.lerpVectors(from.t, view.t, near);
      const f = smooth(0.7, 2.1, s);
      this.fillHazard(on ? f : 1 - f);
    }, { skippable: true });
    this.fillHazard(on ? 1 : 0);
    if (!mine()) return;
    this.place();
    this.rest(back === 'job' ? 'address' : back);
  }

  turn(dx) { this.yawGoal = clamp(this.yawGoal + dx, -1.1, 1.1); this.held = true; }
  release() { this.held = false; this.yawGoal = 0; }

  // The ball's place on the canvas, in CSS pixels.
  project() {
    const v = this.ball.position.clone().project(this.camera);
    return { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h };
  }

  // ---------- Every frame ----------

  frame(now) {
    requestAnimationFrame(this.frame);
    // Under a sheet the hole rests, but not before what can be seen of it has been drawn once.
    if (!(this.live || this.stale) || !this.world || !this.w) { this.last = now; return; }
    const quiet = !this.job && !this.held && !this.stale && Math.abs(this.yaw) < 0.002;
    if (quiet && now - this.last < 31) return;
    const raw = (now - this.last) / 1000, dt = Math.min(raw, 0.05), s = this.shared;
    this.last = now;
    if (!this.reduced) s.time.value += dt;
    this.sky.u.uTime.value = s.time.value;
    this.breathe(1 - Math.exp(-dt * 1.4));
    s.wind.value += ((this.windGoal ?? WIND[1]) - s.wind.value) * Math.min(1, dt * 1.5);

    if (this.job) {
      const j = this.job;
      j.t += dt;
      if (j.t >= j.length) this.stop(); else j.fn(j.t / j.length, j.t);
    } else if (this.mode !== 'job') {
      const t = s.time.value - (this.restAt ?? 0), g = this.mode === 'overview' ? this.overview(Math.sin(t * 0.09) * 0.22, this.pose) : this.address(Math.min(this.strokes.length, this.total), this.pose);
      if (this.mode === 'address') { g.p.x += Math.sin(t * 0.31) * 0.09; g.p.y += Math.sin(t * 0.43) * 0.035; }
      const k = 1 - Math.exp(-dt * 3.2);
      this.pos.lerp(g.p, k); this.look.lerp(g.t, k);
      // The strokes already made step back while you look at the next one.
      if (this.mode === 'address') for (const tr of this.tracers) tr.u.uAlpha.value += (FAINT - tr.u.uAlpha.value) * k * 0.7;
    }
    this.yaw += (this.yawGoal - this.yaw) * (1 - Math.exp(-dt * (this.held ? 14 : 4)));

    const c = this.camera;
    c.position.copy(this.pos);
    if (Math.abs(this.yaw) > 1e-4) {
      const about = this.mode === 'overview' ? this.look : this.ball.position, a = this.yaw, dx = this.pos.x - about.x, dz = this.pos.z - about.z;
      c.position.set(about.x + dx * Math.cos(a) - dz * Math.sin(a), 0, about.z + dx * Math.sin(a) + dz * Math.cos(a));
      c.position.y = Math.max(this.pos.y, this.hole.height(c.position.x, c.position.z) + 1);
      const lx = this.look.x - about.x, lz = this.look.z - about.z;
      c.lookAt(about.x + lx * Math.cos(a) - lz * Math.sin(a), this.look.y, about.z + lx * Math.sin(a) + lz * Math.cos(a));
    } else c.lookAt(this.look);

    const f = this.parts.flag.stick, away = c.position.distanceTo(f.position);
    f.scale.setScalar(clamp(away / 15, 1, 2));
    this.parts.props.floats.forEach((b, i) => { b.position.y = -1.15 + Math.sin(s.time.value * 0.9 + i) * 0.05; b.rotation.z = Math.sin(s.time.value * 0.7 + i) * 0.04; });
    this.renderer.render(this.scene, c);
    this.stale = false;

    // A phone that struggles gets fewer pixels rather than fewer frames.
    if (this.job && raw > 0.027) { if (++this.slow > 40 && this.ratio > 1) { this.slow = 0; this.ratio = Math.max(1, this.ratio - 0.25); this.resize(this.w, this.h); } } else if (this.slow > 0) this.slow -= 0.5;
  }
}
