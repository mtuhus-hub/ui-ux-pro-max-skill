// Keeps the hole on screen in step with the day: builds it, moves on to the next one, and plays a
// stroke when one is made. What the day looks like always comes from the state, never from here.

import { holeOf } from '../core/hole.js';
import { Flat } from '../scene/flat.js';
import { Stage } from '../scene/stage.js';
import { trace, WATER } from './colors.js';
import { bump, double } from './haptics.js';
import { reduced } from './kit.js';
import * as sound from './sound.js';

const paint = (s) => ({ color: s.water ? WATER.trace : trace(s.color), q: s.q, water: s.water });
const key = (view) => JSON.stringify([view.total, view.strokes.map((s) => [s.id, s.color])]);

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    try { this.stage = new Stage(canvas, { reduced: reduced() }); } catch (e) {
      console.warn('Uten 3D:', e.message);
      const flat = canvas.cloneNode();
      canvas.replaceWith(flat);
      this.stage = new Flat((this.canvas = flat));
    }
    this.seen = new ResizeObserver(() => this.fit());
    this.seen.observe(this.canvas.parentNode);
    this.fit();
  }

  fit() { const { clientWidth: w, clientHeight: h } = this.canvas.parentNode; this.stage.resize(w, h); if (this.stage.hole && !this.stage.busy) this.stage.snap(); }

  set live(on) { this.stage.live = on; }
  // How far the hole moves up and to the left, as shares of the picture, to stand clear of what covers the rest of it.
  shift({ lift = 0, aside = 0 }) { Object.assign(this.stage, { lift, aside }); this.fit(); }

  light(hour) { if (hour !== this.hour) { this.hour = hour; this.stage.setLight(hour); } }

  // Comes in over the green, at once or as soon as the hole is there.
  fly() { if (this.stage.hole && !this.building) this.stage.flyover(); else this.due = true; }

  // fly: come in over the green, the way a new hole is presented.
  async show(view, { fly = false } = {}) {
    const hole = holeOf(view), was = this.shown;
    this.keep(view);
    if (was?.hole !== hole.id) {
      if (fly) this.due = true;
      await (this.building = this.stage.setHole(hole));
      if (this.shown.hole !== hole.id) return; // already on its way to another one
      this.building = null;
    } else if (this.building) return this.building; // the day is drawn when the hole is there
    else if (was.day === this.shown.day) {
      if (was.wet === view.hazard) { this.stage.setWind(view.wind ?? 1); return; }
      if (view.hazard) sound.fill();
      return this.stage.setHazard(view.hazard);
    }
    const now = this.view, due = this.due;
    this.due = false;
    this.stage.setDay({ total: now.total, strokes: now.strokes.map(paint), hazard: now.hazard, wind: now.wind ?? 1 });
    this.stage.snap();
    this.canvas.classList.add('ready');
    if (due && !now.strokes.length) await this.stage.flyover();
  }

  keep(view) { this.view = view; this.shown = { hole: holeOf(view).id, day: key(view), wet: view.hazard }; }

  // Plays the stroke that takes the day to view. on.land is told when the ball is down.
  // Before the hole is there nothing is played, and the stroke is simply on it when it comes.
  hit(view, stroke, on = {}) {
    if (!this.shown) return null;
    this.keep(view);
    if (this.building) return null;
    return this.stage.hit(paint(stroke), {
      total: view.total,
      on: {
        strike: (kind, time) => { sound.strike(kind, stroke.q); if (kind !== 'putt') sound.flight(time); },
        land: () => { sound.land(); bump(6); on.land?.(); },
        cup: () => { sound.cup(); double(); on.land?.(); },
      },
    });
  }

  reveal(score) {
    if (score < 1) sound.clap(score < 0 ? 9 : 4);
    return this.building ? null : this.stage.reveal();
  }
}
