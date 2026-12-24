// The same hole as a map, for a browser that cannot draw in three dimensions. It answers to the
// same calls as the Stage, so nothing else needs to know.

import { holeMap } from '../core/map.js';
import { THEMES } from './themes.js';

const ease = (p) => 1 - (1 - p) ** 2.2;

export class Flat {
  constructor(canvas) { this.canvas = canvas; this.g = canvas.getContext('2d'); this.strokes = []; this.total = 3; this.live = true; }

  async setHole(hole) { this.hole = hole; this.draw(); }
  setLight() {}
  setWind() {}
  turn() {}
  release() {}
  skip() {}
  snap() {}
  get busy() { return false; }
  async flyover() {}

  resize(w, h) {
    const r = Math.min(window.devicePixelRatio || 1, 2);
    Object.assign(this, { w, h, r });
    this.canvas.width = w * r; this.canvas.height = h * r;
    this.draw();
  }

  setDay({ total, strokes, hazard }) { Object.assign(this, { total: Math.max(1, total), strokes, wet: hazard }); this.draw(); }
  async setHazard(on) { this.wet = on; this.draw(); }
  async reveal() { this.draw(); }

  async hit(stroke, { total = this.total, on = {} } = {}) {
    if (!this.hole) return;
    this.total = Math.max(1, total);
    this.strokes = [...this.strokes, stroke];
    on.strike?.('full', 1);
    await new Promise((done) => {
      const begin = performance.now();
      const step = (now) => { const p = Math.min(1, (now - begin) / 1000); this.draw(ease(p)); if (p < 1) requestAnimationFrame(step); else done(); };
      requestAnimationFrame(step);
    });
    if (this.strokes.length >= this.total) on.cup?.(); else on.land?.();
  }

  // The hole lies on its side, tee to the left, so it fills a wide frame.
  draw(last = 1) {
    const { g, hole, w, h, r } = this;
    if (!hole || !w) return;
    const m = holeMap(hole, { ratio: h / w, pad: 7 }), c = THEMES[hole.course.id].map, [x, y, bw, bh] = m.box.split(' ').map(Number), k = Math.max(w / bh, h / bw);
    g.setTransform(r, 0, 0, r, 0, 0);
    g.fillStyle = c.rough; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h * 0.56); g.rotate(Math.PI / 2); g.scale(k, k); g.translate(-(x + bw / 2), -(y + bh / 2));
    const fill = (d, color) => { g.fillStyle = color; g.fill(new Path2D(d)); };
    g.fillStyle = c.tree;
    for (const [tx, tz, tr] of m.trees) { g.beginPath(); g.arc(tx, tz, tr, 0, 7); g.fill(); }
    fill(m.fairway, c.fairway); fill(m.green, c.green);
    m.water.forEach((d) => fill(d, c.water));
    g.strokeStyle = c.water; g.lineWidth = 1.5; m.creek.forEach((d) => g.stroke(new Path2D(d)));
    if (this.wet) fill(m.hazard, c.water);
    m.sand.forEach((d) => fill(d, c.sand));
    g.lineWidth = 2.4 / k; g.lineCap = 'round';
    let at = hole.spot(0, this.total);
    this.strokes.forEach((s, i) => {
      const a = hole.spot(i, this.total), b = hole.spot(Math.min(i + 1, this.total), this.total), p = i === this.strokes.length - 1 ? last : 1;
      at = { x: a.x + (b.x - a.x) * p, z: a.z + (b.z - a.z) * p };
      g.strokeStyle = s.color; g.beginPath(); g.moveTo(a.x, a.z); g.lineTo(at.x, at.z); g.stroke();
    });
    g.fillStyle = '#fff'; g.beginPath(); g.arc(at.x, at.z, 5 / k, 0, 7); g.fill();
    g.fillStyle = THEMES[hole.course.id].cloth; g.beginPath(); g.arc(hole.flag.x, hole.flag.z, 4 / k, 0, 7); g.fill();
  }
}
