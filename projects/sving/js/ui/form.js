// The form: where the handicap is, where it is heading, and what the numbers say.

import { html, useMemo, useRef, useState } from '../../vendor/preact.js';
import * as A from '../core/actions.js';
import { advice } from '../core/caddie.js';
import { addDays, relDay, shortDate } from '../core/dates.js';
import { eta, milestones, nextMilestone, parDays } from '../core/pace.js';
import { fmtHcp, handicap, history, scoreName, TOP } from '../core/score.js';
import { distribution, habitStats, lately, strikes, waterStats } from '../core/stats.js';
import { around, cap, days as inDays, holesText } from '../core/words.js';
import { DaySheet, WaterSheet } from './day-sheets.js';
import { Dots, HabitEditor, HabitSheet, percent } from './habit.js';
import { tap } from './haptics.js';
import { Btn, Page, Row, Section, Segmented, Sheet, Tile, useApp, useWidth } from './kit.js';
import { HandicapSheet } from './sheets.js';

const dec = (x) => x.toFixed(1).replace('.', ',').replace(',0', '');
const RESULTS = [['-2', 'Eagle'], ['-1', 'Birdie'], ['0', 'Par'], ['1', 'Bogey'], ['2', 'Dobbelt'], ['3', 'Trippel']];

export function Form() {
  const app = useApp(), { state, today, open } = app, { golf } = state.settings;
  const now = handicap(state, today), past = useMemo(() => history(state, today), [state, today]), week = past.length ? now - (past.at(-7) ?? past[0]).before : 0;
  const goal = nextMilestone(now, golf), tips = useMemo(() => advice(state, today).slice(0, 3), [state, today]);
  const habits = Object.values(state.habits).filter((h) => !h.to).sort((a, b) => a.order - b.order), played = past.filter((r) => r.status === 'played').length;
  const water = waterStats(state), pure = strikes(state), spread = distribution(state, today);

  return html`
    <${Page} name="form" title="Form">
      <section class="hcp">
        <p class="hcp-now num">${fmtHcp(now)}</p>
        <p class="dim">${!past.length ? 'Første tall kommer i morgen tidlig.' : week === 0 ? 'Uendret siste uke.' : `${week < 0 ? 'Ned' : 'Opp'} ${fmtHcp(Math.abs(week))} ${past.length < 7 ? 'siden start' : 'siste uke'}.`}</p>
      </section>
      ${past.length > 1 && html`<${Curve} past=${past} goal=${goal} />`}
      ${goal && html`<${Goal} now=${now} goal=${goal} />`}
      ${golf == null && html`<div class="group"><${Row} lead=${html`<${Tile} icon="golf" color="mint" />`} title="Legg inn golfhandicapet ditt" sub="Da har du et tall å slå" chev onClick=${() => open(HandicapSheet)} /></div>`}
      ${tips.length > 0 && html`<${Section} title="Fra caddien"><div class="tips">${tips.map((t) => html`<${Tip} key=${t.id} tip=${t} />`)}</div><//>`}
      ${habits.length > 0 && html`
        <${Section} title="Slagene" foot=${played ? 'De siste fjorten gangene på planen, og hvor ofte du slo dem de siste tretti dagene. Bare dager banen var stengt, holdes utenfor.' : null}>
          <div class="group">${habits.map((h) => { const last = lately(state, h.id, today); return html`
            <${Row} lead=${html`<${Tile} icon=${h.icon} color=${h.color} />`} title=${h.name} value=${html`<span class="num">${percent(habitStats(state, h.id, today, 30).rate)}</span>`} onClick=${() => open(HabitSheet, { id: h.id })}
              sub=${last.length > 0 && html`<${Dots} list=${last} color=${h.color} />`} />`; })}</div>
        <//>`}
      ${played > 0 && html`<${Section} title="Resultater" foot=${holesText(played)}><${Spread} counts=${spread} /><//>`}
      ${(water.carried > 0 || pure.measured > 0) && html`
        <${Section} title="Vann og treff" foot=${water.carried ? 'Fra du skrev det opp til du var over. Lavere er bedre.' : null}>
          <div class="group">
            ${water.carried > 0 && html`<${Row} title="Over vannet" value=${`${water.carried} av ${water.carried + water.dropped}`} />`}
            ${water.carried > 0 && html`<${Row} title="Tid til du slår" value=${water.days < 0.05 ? 'Samme dag' : `${dec(water.days)} ${dec(water.days) === '1' ? 'dag' : 'dager'}`} />`}
            ${pure.measured > 0 && html`<${Row} title="Rene treff" value=${percent(pure.pure / pure.measured)} />`}
          </div>
        <//>`}
      ${past.length > 0 && html`<div class="group"><${Row} title="Alle dager" chev onClick=${() => open(HistorySheet)} /></div>`}
    <//>`;
}

// ---------- The curve ----------

const SPAN = [{ value: 30, label: '30 dager' }, { value: 0, label: 'Alt' }];
const H = 216, LEFT = 4, RIGHT = 40, TOP_PAD = 14, BOTTOM = 26;

// Round steps on the axis: 1, 2, 5 or 10 strokes apart, never more than five lines.
function ticks(low, high) {
  const by = [10, 20, 50, 100, 200].find((s) => (high - low) / s <= 4.5) ?? 200, out = [];
  for (let v = Math.ceil(low / by) * by; v <= Math.min(TOP, high); v += by) out.push(v);
  return out;
}

function Curve({ past, goal }) {
  const box = useRef(null), w = useWidth(box), [span, setSpan] = useState(30), [at, setAt] = useState(null);
  const long = past.length > 31, shown = long && span ? past.slice(-span) : past;
  const pts = [{ key: shown[0].key, h: shown[0].before, first: true }, ...shown.map((r) => ({ key: addDays(r.key, 1), h: r.after, r }))];
  const values = pts.map((p) => p.h).concat(goal ? [goal.at] : []), min = Math.min(...values), max = Math.max(...values), pad = Math.max(6, (max - min) * 0.07);
  const low = min - pad, high = Math.min(TOP + 12, max + pad), n = pts.length - 1;
  const x = (i) => LEFT + (i / n) * (w - LEFT - RIGHT), y = (h) => TOP_PAD + ((high - h) / (high - low)) * (H - TOP_PAD - BOTTOM);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.h).toFixed(1)}`).join(''), end = at ?? n, p = pts[end];
  const seek = (e) => { const r = box.current.getBoundingClientRect(), i = Math.max(0, Math.min(n, Math.round(((e.clientX - r.left - LEFT) / (w - LEFT - RIGHT)) * n))); if (i !== at) { setAt(i); if (at != null) tap(4); } };
  return html`
    <section class="curve group">
      <div class="curve-top"><p>${at == null ? html`<b>Handicap</b>` : html`<b class="num">${fmtHcp(p.h)}</b> <span class="dim">${shortDate(p.key)}${p.r ? `, ${p.r.status === 'played' ? `etter ${scoreName(p.r.score).toLowerCase()}` : 'ikke spilt'}` : ''}</span>`}</p>
        ${long && html`<${Segmented} label="Periode" options=${SPAN} value=${span} onChange=${setSpan} />`}</div>
      <div class="curve-box" ref=${box} style=${{ height: `${H}px` }} onPointerDown=${(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e); }} onPointerMove=${(e) => { if (e.buttons || e.pointerType === 'mouse') seek(e); }} onPointerUp=${(e) => { if (e.pointerType !== 'mouse') setAt(null); }} onPointerCancel=${() => setAt(null)} onPointerLeave=${() => setAt(null)}>
        ${w > 0 && html`
          <svg width=${w} height=${H} role="img" aria-label=${`Handicap fra ${fmtHcp(pts[0].h)} til ${fmtHcp(pts[n].h)}`}>
            ${ticks(low, high).filter((v) => !goal || Math.abs(y(v) - y(goal.at)) > 13).map((v) => html`<line x1="0" x2=${w - RIGHT + 6} y1=${y(v)} y2=${y(v)} class="grid" /><text x=${w} y=${y(v) + 4.5} text-anchor="end" class="num">${v / 10}</text>`)}
            ${goal && html`<line x1="0" x2=${w - RIGHT + 6} y1=${y(goal.at)} y2=${y(goal.at)} class="goal" /><text x=${w} y=${y(goal.at) + 4.5} text-anchor="end" class="num strong">${fmtHcp(goal.at)}</text><text x="0" y=${y(goal.at) - 7} class="strong">${goal.own ? 'Golfhandicapet ditt' : goal.label}</text>`}
            <text x=${LEFT} y=${H - 4}>${shortDate(pts[0].key)}</text><text x=${w - RIGHT} y=${H - 4} text-anchor="end">I dag</text>
            ${at != null && html`<line x1=${x(end)} x2=${x(end)} y1=${TOP_PAD - 6} y2=${H - BOTTOM} class="cross" />`}
            <path d=${line} class="line" />
            <circle cx=${x(end)} cy=${y(p.h)} r="5.5" class="point" />
          </svg>`}
      </div>
    </section>`;
}

// ---------- The next mark ----------

function Goal({ now, goal }) {
  const { state, today } = useApp(), all = milestones(state.settings.golf), before = all.filter((m) => m.at >= now).at(-1)?.at ?? TOP;
  const share = Math.max(0.02, Math.min(1, (before - now) / (before - goal.at))), when = eta(state, today, goal.at), n = parDays(now, goal.at);
  return html`
    <${Section} title="Neste merke">
      <div class="group goal">
        <div class="goal-head"><h3>${goal.own ? 'Bedre enn på golfbanen' : goal.label}</h3><span class="num dim">${fmtHcp(goal.at)}</span></div>
        <div class="track" role="progressbar" aria-valuenow=${Math.round(share * 100)} aria-valuemin="0" aria-valuemax="100" aria-label="Veien til neste merke"><i style=${{ width: `${share * 100}%` }} /></div>
        <p class="t-sub dim pretty">${`Med par hver dag er du der om ${inDays(n)}.`} ${when ? `Med formen din nå: ${around(when, today)}.` : ''}</p>
      </div>
    <//>`;
}

// ---------- The caddie ----------

function Tip({ tip }) {
  const { today, hour, act, open, go } = useApp(), a = tip.action;
  const quiet = () => act((s) => A.dismissTip(s, tip.id, today));
  const follow = () => {
    tap();
    if (a.kind === 'water') return open(WaterSheet, { id: a.id });
    if (a.kind === 'edit') return open(HabitEditor, { id: a.id });
    if (a.kind === 'add') return open(HabitEditor);
    if (a.kind === 'bag') return go('bag');
    if (a.kind === 'patch') act((s, t) => A.saveHabit(s, { ...s.habits[a.id], ...a.patch }, today, t, hour));
    if (a.kind === 'first') act((s, t) => A.putFirst(s, a.id, today, t));
    quiet();
  };
  return html`
    <article class="group tip"><h3>${tip.title}</h3><p class="dim pretty">${tip.text}</p>
      <div class="intro-do">${a && html`<${Btn} small kind="main" onClick=${follow}>${a.label}<//>`}<${Btn} small onClick=${() => { tap(); quiet(); }}>${a ? 'Ikke nå' : 'Greit'}<//></div></article>`;
}

// ---------- Results ----------

function Spread({ counts }) {
  const most = Math.max(1, ...Object.values(counts));
  return html`<dl class="group spread">${RESULTS.map(([k, name]) => html`
    <div><dt>${name}</dt><dd><i style=${{ width: counts[k] ? `max(5px, ${(counts[k] / most) * 100}%)` : '0' }} /><span class="num">${counts[k]}</span></dd></div>`)}</dl>`;
}

const LEFT_OUT = { blank: 'Ikke spilt', mulligan: 'Mulligan', closed: 'Stengt', free: 'Fri dag' };

export function HistorySheet({ onClose }) {
  const { state, today, open } = useApp(), all = useMemo(() => [...history(state, today)].reverse(), [state, today]), [n, more] = useState(60);
  return html`
    <${Sheet} title="Alle dager" size="tall" onClose=${onClose}>
      <div class="group">${all.slice(0, n).map((r) => html`<${Row} title=${cap(relDay(r.key, today))} sub=${r.status === 'played' ? `${scoreName(r.score)}, ${r.done} av ${r.planned} slag${r.water ? ' og over vannet' : ''}` : LEFT_OUT[r.status]} value=${html`<span class="num">${fmtHcp(r.after)}</span>`} onClick=${() => open(DaySheet, { day: r.key })} />`)}</div>
      ${all.length > n && html`<${Btn} wide onClick=${() => more(n + 60)}>Vis flere<//>`}
    <//>`;
}

