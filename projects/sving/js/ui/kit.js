// The shared pieces of the interface.

import { createContext, html, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../../vendor/preact.js';
import { holeMap } from '../core/map.js';
import { makeHole } from '../core/hole.js';
import { scoreName } from '../core/score.js';
import { THEMES } from '../scene/themes.js';
import { tile } from './colors.js';
import { bump, feels, tap } from './haptics.js';
import { Icon } from './icons.js';
import { tick } from './sound.js';

export const App = createContext(null);
export const useApp = () => useContext(App);
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Sheets ----------

// The content, and what stands beside the title, can be a function. It is given leave, which closes
// the sheet and then does what it is asked to.
export function Sheet({ title, left, right, size = '', firm = false, onClose, children }) {
  const ref = useRef(null), gone = useRef(false), drag = useRef(null), closed = useRef(null);
  closed.current = onClose;

  const leave = useCallback((then) => {
    if (gone.current) return;
    gone.current = true;
    ref.current.classList.remove('in', 'held');
    document.activeElement?.blur?.();
    setTimeout(() => { closed.current(); if (typeof then === 'function') then(); }, reduced() ? 0 : 380);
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

  const give = (part) => (typeof part === 'function' ? part(leave) : part);

  return html`
    <dialog ref=${ref} class=${`sheet ${size}`} tabindex="-1" aria-label=${title}
      onCancel=${(e) => { e.preventDefault(); if (!firm) leave(); }}
      onClick=${(e) => { if (e.target === ref.current && !firm) leave(); }}>
      <div class="sheet-card">
        <header class="sheet-head" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>
          <span>${left ? give(left) : !firm && html`<button class="round" aria-label="Lukk" onClick=${() => leave()}><${Icon} name="x" size=${17} /></button>`}</span>
          <h2>${title}</h2>
          <span>${give(right)}</span>
        </header>
        <div class="sheet-body">${give(children)}</div>
      </div>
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

// ---------- Pages ----------

const spots = {}; // how far down each page was when it was left

// A page with a large title that shrinks into a bar when the page is scrolled.
export function Page({ name, title, sub, action, children }) {
  const ref = useRef(null), [down, set] = useState(false);
  useLayoutEffect(() => { ref.current.scrollTop = spots[name] ?? 0; }, []);
  const scroll = (e) => { const y = (spots[name] = e.currentTarget.scrollTop); if (y > 46 !== down) set(y > 46); };
  return html`
    <main class=${`page ${name}`} ref=${ref} onScroll=${scroll}>
      <div class=${`bar ${down ? 'on' : ''}`} aria-hidden="true"><span>${title}</span></div>
      <header class="top"><div><h1 class="t-large">${title}</h1>${sub && html`<p class="dim pretty">${sub}</p>`}</div>${action}</header>
      <div class="body">${children}</div>
    </main>`;
}

// ---------- Rows ----------

export const Tile = ({ icon, color, bg, size = 34 }) => html`
  <span class="tile" style=${{ '--c': bg ?? tile(color), width: size, height: size, borderRadius: size * 0.29 }}><${Icon} name=${icon} size=${size * 0.6} /></span>`;

// action stands to the right of the title.
export const Section = ({ title, action, foot, children }) => html`
  <section class="section">${action ? html`<div class="titled"><h2>${title}</h2>${action}</div>` : title && html`<h2>${title}</h2>`}${children}${foot && html`<p class="foot">${foot}</p>`}</section>`;

export function Row({ lead, title, sub, value, chev, onClick, tone = '', disabled, children }) {
  const inner = html`${lead}<span class="grow">${title}${sub && html`<span class="t-sub dim" style="display:block">${sub}</span>`}</span>
    ${value != null && html`<span class="value">${value}</span>`}${children}${chev && html`<${Icon} name="caret-right" size=${15} style=${{ opacity: 0.35 }} />`}`;
  const style = lead ? '--from: 63px' : undefined;
  return onClick
    ? html`<button class=${`row ${tone}`} style=${style} disabled=${disabled} onClick=${onClick}>${inner}</button>`
    : html`<div class=${`row ${tone}`} style=${style}>${inner}</div>`;
}

// Lies unseen over a control and hands the tap on to a switch, which an iPhone answers with a tick.
export const Feel = () => feels() && html`
  <label class="feel" aria-hidden="true"><input type="checkbox" tabindex="-1" ref=${(el) => el?.setAttribute('switch', '')} onClick=${(e) => e.stopPropagation()} /></label>`;

// waits: it looks like a button that cannot be used yet, but it takes a tap, so it can show what is missing.
export const Btn = ({ kind = '', wide, small, icon, onClick, disabled, waits, children }) => html`
  <button class=${`btn ${kind} ${wide ? 'wide' : ''} ${small ? 'small' : ''}`} onClick=${onClick} disabled=${disabled} aria-disabled=${waits ? 'true' : null}>${icon && html`<${Icon} name=${icon} size=${18} />`}${children}${kind.startsWith('main') && html`<${Feel} />`}</button>`;

// A line about a day. It is saved while it is written, so nothing is lost if the app is put away in the middle of it.
export function Note({ text, onSave, rows = '1', placeholder = 'Din egen linje om dagen' }) {
  const wait = useRef(0);
  const save = (el) => { if (!wait.current) return; clearTimeout(wait.current); wait.current = 0; if (el.value.trim() !== text) onSave(el.value); };
  return html`<label class="row"><textarea class="field" rows=${rows} maxlength="240" placeholder=${placeholder} aria-label=${placeholder} enterkeyhint="done"
    onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
    onInput=${(e) => { clearTimeout(wait.current); wait.current = setTimeout(save, 600, e.currentTarget); }} onBlur=${(e) => save(e.currentTarget)}>${text}</textarea></label>`;
}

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
  // Inside a sheet the wheel has no height until the sheet is open, so it waits for that.
  useLayoutEffect(() => {
    const el = ref.current, seen = new ResizeObserver(() => { if (el.clientHeight) { el.scrollTop = index * STEP; seen.disconnect(); } });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const scroll = () => {
    const i = Math.max(0, Math.min(items.length - 1, Math.round(ref.current.scrollTop / STEP)));
    if (i === last.current) return;
    last.current = i;
    bump(4); tick();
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
  const [n, set] = useState(from), at = useRef(from); // at: the number that stands there now, and the next roll begins from it
  useEffect(() => {
    const first = at.current;
    if (first === to || reduced()) { set((at.current = to)); return; }
    let raf, begin = performance.now() + delay;
    const step = (now) => {
      const p = Math.min(1, Math.max(0, (now - begin) / ms)), v = Math.round(first + (to - first) * (1 - (1 - p) ** 2.4));
      if (v !== at.current) { set((at.current = v)); bump(4); tick(); }
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return html`<span class="num">${format(n)}</span>`;
}

export function Mark({ score, par, size = 30 }) {
  const kind = `${score < 0 ? 'under' : score > 0 ? 'over' : ''} ${Math.abs(score) > 1 ? 'deep' : ''} ${par + score > 9 ? 'tens' : ''}`;
  return html`<span class=${`mark ${kind}`} style=${{ '--s': `${size}px` }} role="img" aria-label=${scoreName(score)}>${par + score}</span>`;
}

// One square torn off the card: the hole on top, the strokes underneath.
export const Slip = ({ hole, score, par }) => html`
  <span class="slip" role="img" aria-label=${`Hull ${hole}: ${scoreName(score)}`}><b class="num">${hole}</b><${Mark} score=${score} par=${par} size=${40} /></span>`;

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
