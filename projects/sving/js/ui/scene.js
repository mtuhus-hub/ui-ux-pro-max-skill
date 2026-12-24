// Keeps the hole on screen in step with the day: builds it, moves on to the next one, and plays a
// stroke when one is made. What the day looks like always comes from the state, never from here.

import { makeHole } from '../core/hole.js';
import { Flat } from '../scene/flat.js';
import { Stage } from '../scene/stage.js';
import { trace, WATER } from './colors.js';
import { double, tap } from './haptics.js';
import { reduced } from './kit.js';
import * as sound from './sound.js';

export const holeOf = (view) => makeHole(view.course ?? 'furumo', view.hole, view.par);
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

  fit() { const { clientWidth: w, clientHeight: h } = this.canvas.parentNode; this.stage.resize(w, h); if (this.shown) this.stage.snap(); }

  set live(on) { this.stage.live = on; }

  light(hour) { if (hour !== this.hour) { this.hour = hour; this.stage.setLight(hour); } }

  // fly: come in over the green, the way a new hole is presented.
  async show(view, { fly = false } = {}) {
    const hole = holeOf(view), day = key(view), was = this.shown;
    if (was && was.hole === hole.id && was.day === day && was.wet === view.hazard) { this.stage.setWind(view.wind ?? 1); return; }
    this.shown = { hole: hole.id, day, wet: view.hazard };
    if (was?.hole === hole.id && was.day === day) {
      if (view.hazard) sound.fill();
      return this.stage.setHazard(view.hazard);
    }
    if (was?.hole !== hole.id) await this.stage.setHole(hole);
    if (this.shown.hole !== hole.id) return;
    this.stage.setDay({ total: view.total, strokes: view.strokes.map(paint), hazard: view.hazard, wind: view.wind ?? 1 });
    this.stage.snap();
    this.canvas.classList.add('ready');
    if (fly && !view.strokes.length) await this.stage.flyover();
  }

  // Plays the stroke that takes the day to view. on.land is told when the ball is down.
  hit(view, stroke, on = {}) {
    this.shown = { hole: holeOf(view).id, day: key(view), wet: view.hazard };
    return this.stage.hit(paint(stroke), {
      total: view.total,
      on: {
        strike: (kind, time) => { sound.strike(kind, stroke.q); if (kind !== 'putt') sound.flight(time); },
        land: () => { sound.land(); tap(6); on.land?.(); },
        cup: () => { sound.cup(); double(); on.land?.(); },
      },
    });
  }

  reveal(score) {
    if (score < 1) sound.clap(score < 0 ? 9 : 4);
    return this.stage.reveal();
  }
}
