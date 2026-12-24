// The ball you swing at: hold it, and let go when the ring closes. While it is held the ring is
// drawn larger than a thumb, on top of everything else.

import { html, useEffect, useMemo, useRef } from '../../vendor/preact.js';
import { CLOSE, grade, LATEST, ring, TOP } from '../core/swing.js';
import { bump, tap } from './haptics.js';
import { Feel, reduced } from './kit.js';
import { tick, wakeSound } from './sound.js';

// Dimples, evenly spread over a sphere and seen from the front.
const DIMPLES = (() => {
  const out = [], n = 210, golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const z = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - z * z), a = i * golden, y = Math.sin(a) * r, x = Math.cos(a) * r;
    const [px, py, pz] = [x, y * 0.9 - z * 0.43, y * 0.43 + z * 0.9];
    if (pz > 0.16) out.push({ x: px * 47, y: py * 47, rx: 4.5 * pz, deg: (Math.atan2(py, px) * 180) / Math.PI });
  }
  return out;
})();

export const GolfBall = ({ size = 84, tone = '#fff' }) => html`
  <svg class="golfball" width=${size} height=${size} viewBox="-50 -50 100 100" aria-hidden="true">
    <defs>
      <radialGradient id="ball-light" cx="36%" cy="28%" r="78%"><stop offset="0" stop-color="#fff" stop-opacity=".95" /><stop offset=".42" stop-color="#fff" stop-opacity="0" /><stop offset=".72" stop-color="#1d2a3a" stop-opacity=".1" /><stop offset="1" stop-color="#1d2a3a" stop-opacity=".42" /></radialGradient>
    </defs>
    <circle r="49" fill=${tone} />
    <g fill="#1d2a3a" fill-opacity=".1">${DIMPLES.map((d) => html`<ellipse cx=${d.x} cy=${d.y} rx=${d.rx} ry="4.5" transform=${`rotate(${d.deg} ${d.x} ${d.y})`} />`)}</g>
    <circle r="49" fill="url(#ball-light)" />
  </svg>`;

// Held so long that the swing lets go by itself, the finger is still down. Where it lifts is not a press of anything.
function deafen() {
  const off = () => { removeEventListener('click', hush, true); removeEventListener('pointerdown', off, true); };
  const hush = (e) => { if (!e.isTrusted) return; e.stopPropagation(); e.preventDefault(); off(); };
  addEventListener('click', hush, true);
  addEventListener('pointerdown', off, true);
}

const R = 78, AROUND = 2 * Math.PI * R;

function overlay(host, at, color, size) {
  const el = document.createElement('div');
  el.className = 'swing';
  el.style.cssText = `left:${at.x}px;top:${at.y}px;--c:${color};--size:${size}px`;
  el.innerHTML = `<svg viewBox="-90 -90 180 180"><circle class="disc" r="${R}"/><circle class="track" r="${R}"/><circle class="zone" r="${R}" stroke-dasharray="${AROUND * 0.1} ${AROUND}" transform="rotate(-108)"/><circle class="arc" r="${R}" stroke-dasharray="${AROUND}" stroke-dashoffset="${AROUND}" transform="rotate(-90)"/><circle class="top" cx="${-R}" r="3.4"/></svg>`;
  host.append(el);
  return { el, arc: el.querySelector('.arc') };
}

export function SwingBall({ color, tone, label, onStrike, size = 166 }) {
  const btn = useRef(null), run = useRef(null), last = useRef(-Infinity);
  useEffect(() => () => drop(), []);

  const drop = () => {
    const r = run.current;
    if (!r) return;
    run.current = null;
    cancelAnimationFrame(r.raf);
    btn.current?.classList.remove('held');
    r.over.el.classList.add('out');
    setTimeout(() => r.over.el.remove(), 380);
  };

  const begin = (finger) => {
    if (run.current) return;
    const box = btn.current.getBoundingClientRect(), at = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    wakeSound();
    const r = (run.current = { t0: performance.now(), at, over: overlay(btn.current.closest('.app'), at, color, size), top: false });
    btn.current.classList.add('held');
    const frame = () => {
      const ms = performance.now() - r.t0;
      r.over.arc.style.strokeDashoffset = AROUND * (1 - ring(ms));
      if (!r.top && ms >= TOP) { r.top = true; r.over.el.classList.add('down'); bump(); tick(); }
      if (ms > CLOSE + 60) r.over.el.classList.add('late');
      if (ms >= LATEST) { if (finger) deafen(); end(ms); } else r.raf = requestAnimationFrame(frame);
    };
    r.raf = requestAnimationFrame(frame);
  };

  const end = (ms) => {
    const r = run.current;
    if (!r) return;
    const g = grade(ms ?? performance.now() - r.t0);
    if (g.word === 'rent treff') r.over.el.classList.add('pure');
    drop();
    fire(g);
  };

  const fire = (g) => {
    last.current = performance.now();
    wakeSound();
    tap(g.word === 'rent treff' ? 16 : 10);
    if (!reduced()) btn.current.firstElementChild.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-150px) scale(.32)', opacity: 0 }], { duration: 230, easing: 'cubic-bezier(.3,0,.9,.6)', fill: 'forwards' });
    onStrike(g);
  };

  // Sliding off the ball takes the swing back.
  const move = (e) => { const r = run.current; if (r && Math.hypot(e.clientX - r.at.x, e.clientY - r.at.y) > 96) drop(); };

  return html`
    <button ref=${btn} type="button" class="swingball" aria-label=${label}
      onPointerDown=${(e) => { if (e.button) return; if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId); begin(true); }}
      onPointerMove=${move} onPointerUp=${() => end()} onPointerCancel=${drop} onContextMenu=${(e) => e.preventDefault()}
      onKeyDown=${(e) => { if ((e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) begin(); } }}
      onKeyUp=${(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); end(); } }}
      onClick=${() => { if (!run.current && performance.now() - last.current > 700) fire({ q: null, word: null }); }}>
      <span class="swingball-in">${useMemo(() => html`<${GolfBall} tone=${tone} />`, [tone])}</span><${Feel} />
    </button>`;
}
