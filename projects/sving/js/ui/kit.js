// The shared pieces of the interface.

import { createContext, html, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../../vendor/preact.js';
import { holeMap } from '../core/map.js';
import { makeHole } from '../core/hole.js';
import { scoreName } from '../core/score.js';
import { THEMES } from '../scene/themes.js';
import { tile } from './colors.js';
import { tap } from './haptics.js';
import { Icon } from './icons.js';
import { tick } from './sound.js';

export const App = createContext(null);
export const useApp = () => useContext(App);
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Sheets ----------

const Leave = createContext(() => {});
// Closes the sheet this is used in. Something can be done once it is gone.
export const useLeave = () => useContext(Leave);

export function Sheet({ title, left, right, size = '', firm = false, onClose, children }) {
  const ref = useRef(null), gone = useRef(false), drag = useRef(null);

  const leave = useCallback((then) => {
    if (gone.current) return;
    gone.current = true;
    ref.current.classList.remove('in', 'held');
    document.activeElement?.blur?.();
    setTimeout(() => { onClose(); if (typeof then === 'function') then(); }, reduced() ? 0 : 380);
  }, []);

  useLayoutEffect(() => {
    const d = ref.current;
    d.showModal();
    d.focus({ preventScroll: true });
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('in')));
    return () => d.close();
  }, []);

  const down = (e) => { if (firm || e.target.closest('button')) return; drag.current = { y: e.clientY, t: e.timeStamp, v: 0 }; e.currentTarget.setPointerCapture(e.pointerId); ref.current.classList.add('held'); };
  const move = (e) => {
    const g = drag.current;
    if (!g) return;
    const dy = e.clientY - g.y, dt = e.timeStamp - g.t;
    if (dt > 0) g.v = (dy - (g.dy ?? 0)) / dt;
    g.dy = dy; g.t = e.timeStamp;
    ref.current.style.setProperty('--pull', `${dy > 0 ? dy : dy / 8}px`);
  };
  const up = () => {
    const g = drag.current;
    if (!g) return;
    drag.current = null;
    ref.current.classList.remove('held');
    ref.current.style.removeProperty('--pull');
    if ((g.dy ?? 0) > 120 || (g.v > 0.6 && g.dy > 24)) leave();
  };

  return html`
    <dialog ref=${ref} class=${`sheet ${size}`} tabindex="-1" aria-label=${title}
      onCancel=${(e) => { e.preventDefault(); if (!firm) leave(); }}
      onClick=${(e) => { if (e.target === ref.current && !firm) leave(); }}>
      <${Leave.Provider} value=${leave}>
        <div class="sheet-card">
          <header class="sheet-head" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>
            <span>${left ?? (firm ? null : html`<button class="round" aria-label="Lukk" onClick=${() => leave()}><${Icon} name="x" size=${17} /></button>`)}</span>
            <h2>${title}</h2>
            <span>${right}</span>
          </header>
          <div class="sheet-body">${children}</div>
        </div>
      <//>
    </dialog>`;
}

// A small menu that grows out of the button that opened it.
export function Menu({ from, onClose, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const d = ref.current, r = from.getBoundingClientRect();
    d.showModal();
    d.focus({ preventScroll: true });
    d.style.top = `${r.bottom + 8}px`;
    const x = Math.max(12, Math.min(innerWidth - d.offsetWidth - 12, r.right - d.offsetWidth));
    d.style.left = `${x}px`;
    d.style.setProperty('--ox', `${r.left + r.width / 2 - x}px`);
    return () => d.close();
  }, []);
  return html`<dialog ref=${ref} class="menu glass" tabindex="-1" onCancel=${(e) => { e.preventDefault(); onClose(); }} onClick=${onClose}>${children}</dialog>`;
}

// ---------- Rows ----------

export const Tile = ({ icon, color, bg, size = 34 }) => html`
  <span class="tile" style=${{ '--c': bg ?? tile(color), width: size, height: size, borderRadius: size * 0.29 }}><${Icon} name=${icon} size=${size * 0.6} /></span>`;

export const Section = ({ title, foot, children }) => html`
  <section class="section">${title && html`<h2>${title}</h2>`}${children}${foot && html`<p class="foot">${foot}</p>`}</section>`;

export function Row({ lead, title, sub, value, chev, onClick, tone = '', disabled, children }) {
  const inner = html`${lead}<span class="grow">${title}${sub && html`<span class="t-sub dim" style="display:block">${sub}</span>`}</span>
    ${value != null && html`<span class="value">${value}</span>`}${children}${chev && html`<${Icon} name="caret-right" size=${15} style=${{ opacity: 0.35 }} />`}`;
  const style = lead ? '--from: 63px' : undefined;
  return onClick
    ? html`<button class=${`row ${tone}`} style=${style} disabled=${disabled} onClick=${onClick}>${inner}</button>`
    : html`<div class=${`row ${tone}`} style=${style}>${inner}</div>`;
}

export const Btn = ({ kind = '', wide, small, icon, onClick, disabled, children }) => html`
  <button class=${`btn ${kind} ${wide ? 'wide' : ''} ${small ? 'small' : ''}`} onClick=${onClick} disabled=${disabled}>${icon && html`<${Icon} name=${icon} size=${18} />`}${children}</button>`;

// ---------- Controls ----------

const nativeSwitch = 'switch' in HTMLInputElement.prototype;

export const Switch = ({ on, label, onChange }) => html`
  <input type="checkbox" role="switch" ref=${(el) => el?.setAttribute('switch', '')} class=${`switch ${nativeSwitch ? '' : 'drawn'}`} checked=${on} aria-label=${label} onChange=${(e) => onChange(e.currentTarget.checked)} />`;

export function Segmented({ options, value, label, onChange }) {
  const at = options.findIndex((o) => o.value === value);
  return html`
    <div class="seg" role="radiogroup" aria-label=${label}>
      ${at >= 0 && html`<span class="thumb" style=${{ width: `calc((100% - 6px) / ${options.length})`, transform: `translateX(${at * 100}%)` }} />`}
      ${options.map((o) => html`<button type="button" role="radio" aria-checked=${o.value === value} onClick=${() => { if (o.value !== value) { tap(); onChange(o.value); } }}>${o.label}</button>`)}
    </div>`;
}

const STEP = 42;
function Wheel({ items, index, label, onChange }) {
  const ref = useRef(null), last = useRef(index);
  useLayoutEffect(() => { ref.current.scrollTop = index * STEP; }, []);
  const scroll = () => {
    const i = Math.max(0, Math.min(items.length - 1, Math.round(ref.current.scrollTop / STEP)));
    if (i === last.current) return;
    last.current = i;
    tap(4); tick();
    onChange(i);
  };
  return html`<div class="wheel num" ref=${ref} tabindex="0" role="spinbutton" aria-label=${label} aria-valuenow=${index} aria-valuetext=${items[index]} onScroll=${scroll}>${items.map((t) => html`<div>${t}</div>`)}</div>`;
}

// A golf handicap in tenths, from +8,0 to 54,0. Better than scratch is written with a plus.
const WHOLE = [...Array.from({ length: 9 }, (_, i) => `+${8 - i}`), ...Array.from({ length: 55 }, (_, i) => `${i}`)];
const TENTH = Array.from({ length: 10 }, (_, i) => `,${i}`);
export function HandicapWheel({ value, onChange }) {
  const start = useMemo(() => { const a = Math.abs(value); return [value < 0 ? 8 - Math.floor(a / 10) : 9 + Math.floor(a / 10), a % 10]; }, []);
  const at = useRef(start), [shown, show] = useState(start);
  const set = (k, i) => {
    at.current = at.current.map((x, j) => (j === k ? i : x));
    show(at.current);
    const [w, d] = at.current, plus = w < 9, n = (plus ? 8 - w : w - 9) * 10 + d;
    onChange(Math.max(-80, Math.min(540, plus ? -n : n)));
  };
  return html`<div class="wheels">
    <${Wheel} items=${WHOLE} index=${shown[0]} label="Hele slag" onChange=${(i) => set(0, i)} />
    <${Wheel} items=${TENTH} index=${shown[1]} label="Tideler" onChange=${(i) => set(1, i)} /></div>`;
}

// ---------- Numbers ----------

// Counts from one number to another, one tick at a time.
export function Rolling({ from, to, format, delay = 700, ms = 1300 }) {
  const [n, set] = useState(from);
  useEffect(() => {
    if (from === to || reduced()) { set(to); return; }
    let raf, last = from, begin = performance.now() + delay;
    const step = (now) => {
      const p = Math.min(1, Math.max(0, (now - begin) / ms)), v = Math.round(from + (to - from) * (1 - (1 - p) ** 2.4));
      if (v !== last) { last = v; set(v); tap(4); tick(); }
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to]);
  return html`<span class="num">${format(n)}</span>`;
}

export function Mark({ score, par, size = 30 }) {
  const kind = `${score < 0 ? 'under' : score > 0 ? 'over' : ''} ${Math.abs(score) > 1 ? 'deep' : ''}`;
  return html`<span class=${`mark ${kind}`} style=${{ '--s': `${size}px` }} role="img" aria-label=${scoreName(score)}>${par + score}</span>`;
}

// ---------- Maps ----------

export function HoleMap({ course, n, par = 4, ratio = 0.72, muted = false, hazard = false }) {
  const [m, c] = useMemo(() => [holeMap(makeHole(course, n, par), { ratio }), THEMES[course].map], [course, n, par, ratio]);
  const [x, y, w, h] = m.box.split(' ');
  return html`
    <svg class="map" viewBox=${m.box} preserveAspectRatio="xMidYMid slice" aria-hidden="true" style=${muted ? 'filter: saturate(.45); opacity: .55' : ''}>
      <rect x=${x} y=${y} width=${w} height=${h} fill=${c.rough} />
      ${m.trees.map(([tx, tz, r]) => html`<circle cx=${tx} cy=${tz} r=${r} fill=${c.tree} />`)}
      <path d=${m.fairway} fill=${c.fairway} /><path d=${m.green} fill=${c.green} />
      ${m.water.map((d) => html`<path d=${d} fill=${c.water} />`)}
      ${m.creek.map((d) => html`<path d=${d} fill="none" stroke=${c.water} stroke-width="1.5" stroke-linecap="round" />`)}
      ${hazard && html`<path d=${m.hazard} fill=${c.water} />`}
      ${m.sand.map((d) => html`<path d=${d} fill=${c.sand} />`)}
      <circle cx="0" cy="0" r=${m.size / 60} fill="#fff" />
      <g transform=${`translate(${m.flag[0]} ${m.flag[1]}) scale(${m.size / 58})`}><path d="M0 0V-5.4" stroke="#fff" stroke-width=".6" stroke-linecap="round" /><path d="M.2-5.4 3.6-4.1.2-2.8Z" fill=${THEMES[course].cloth} /></g>
    </svg>`;
}

// The width an element really has, kept up to date.
export function useWidth(ref) {
  const [w, set] = useState(0);
  useLayoutEffect(() => {
    const seen = new ResizeObserver(([e]) => set(Math.round(e.contentRect.width)));
    seen.observe(ref.current);
    return () => seen.disconnect();
  }, []);
  return w;
}
