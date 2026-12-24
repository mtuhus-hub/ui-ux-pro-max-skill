// The scorecard, drawn the way it looks on paper, and the signature at the bottom of it.

import { html, useMemo, useRef, useState } from '../../vendor/preact.js';
import { courseById } from '../core/courses.js';
import { shortDate } from '../core/dates.js';
import { roundSummary } from '../core/day.js';
import { position } from '../core/score.js';
import { toPar } from '../core/words.js';
import { tap } from './haptics.js';
import { Mark, useApp } from './kit.js';

export const parOf = (c) => Math.max(3, Math.min(5, c.planned));
const total = (part, of) => { const played = part.filter((c) => c.key); return played.length ? played.reduce((n, c) => n + of(c), 0) : ''; };

function Half({ part, name, now, onPick }) {
  return html`
    <table class="half num">
      <thead><tr><th scope="row">Hull</th>${part.map((c) => html`<th scope="col" class=${c.hole === now ? 'now' : ''}>${c.hole}</th>`)}<th scope="col">${name}</th></tr></thead>
      <tbody>
        <tr><th scope="row">Par</th>${part.map((c) => html`<td>${c.key && parOf(c)}</td>`)}<td>${total(part, parOf)}</td></tr>
        <tr class="shots"><th scope="row">Slag</th>${part.map((c) => html`<td>${c.key && html`<button disabled=${!onPick} onClick=${() => onPick(c)}><${Mark} score=${c.score} par=${parOf(c)} size=${25} /></button>`}</td>`)}<td>${total(part, (c) => parOf(c) + c.score)}</td></tr>
      </tbody>
    </table>`;
}

export function Scorecard({ round, onPick }) {
  const { state, today } = useApp(), sum = useMemo(() => roundSummary(state, round, today), [state, round, today]);
  const course = courseById(state.courses[round]), signed = state.signed[round], at = position(state, today), now = at.round === round ? at.hole : 0;
  return html`
    <article class="card" style=${{ '--accent-l': course.accent[0], '--accent-d': course.accent[1] }}>
      <header><h3>${course.name}</h3><p>${sum.first && `${shortDate(sum.first)}${sum.last > sum.first ? ` til ${shortDate(sum.last)}` : ''}`}</p></header>
      <${Half} part=${sum.card.slice(0, 9)} name="Ut" now=${now} onPick=${onPick} />
      <${Half} part=${sum.card.slice(9)} name="Inn" now=${now} onPick=${onPick} />
      <footer>
        <div><b>${sum.played ? toPar(sum.score) : 'Blankt kort'}</b><span>${sum.played === 18 ? '18 hull' : sum.played ? `etter ${sum.played} hull` : 'Ingen hull spilt ennå'}</span></div>
        <div class="signed">${signed ? html`<${Signature} strokes=${signed.strokes} />` : html`<span>Signatur</span>`}</div>
      </footer>
    </article>`;
}

// ---------- The signature ----------

// Points are stored as shares of the width, so the name fits any screen. A line of it is a curve
// through the middle of each pair of points.
const RATIO = 0.42;
const path = (l) => {
  let d = `M${l[0]} ${l[1]}`;
  if (l.length < 5) return `${d}l.004 .004`;
  for (let i = 2; i < l.length - 2; i += 2) d += `Q${l[i]} ${l[i + 1]} ${((l[i] + l[i + 2]) / 2).toFixed(4)} ${((l[i + 1] + l[i + 3]) / 2).toFixed(4)}`;
  return d;
};

export const Signature = ({ strokes }) => html`
  <svg class="signature" viewBox=${`0 0 1 ${RATIO}`} role="img" aria-label="Signatur">${strokes.map((l) => html`<path d=${path(l)} />`)}</svg>`;

export function SignaturePad({ strokes, onChange }) {
  const pad = useRef(null), live = useRef(null), [line, setLine] = useState(null);
  const at = (e) => { const r = pad.current.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width].map((x) => Math.round(x * 1000) / 1000); };
  const down = (e) => { e.preventDefault(); pad.current.setPointerCapture(e.pointerId); live.current = at(e); setLine([...live.current]); };
  const move = (e) => {
    const l = live.current;
    if (!l) return;
    for (const p of e.getCoalescedEvents?.() ?? [e]) { const [x, y] = at(p); if (Math.hypot(x - l.at(-2), y - l.at(-1)) > 0.007) l.push(x, y); }
    setLine([...l]);
  };
  const up = () => { if (!live.current) return; onChange([...strokes, live.current]); live.current = null; setLine(null); };
  return html`
    <div class="pad" ref=${pad} style=${{ aspectRatio: `1 / ${RATIO}` }} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>
      ${!strokes.length && !line && html`<span class="dim">Signer med fingeren</span>`}
      <${Signature} strokes=${line ? [...strokes, line] : strokes} />
      ${strokes.length > 0 && html`<button class="chip" onPointerDown=${(e) => e.stopPropagation()} onClick=${() => { tap(); onChange([]); }}>Visk ut</button>`}
    </div>`;
}

// Enough ink to be a name and not a slip of the finger.
export const isSigned = (strokes) => strokes.reduce((n, l) => n + l.length, 0) > 24;
