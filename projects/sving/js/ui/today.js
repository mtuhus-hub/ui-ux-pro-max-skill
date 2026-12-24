// The day: the hole on top, the strokes underneath, and one ball to swing at.

import { html, useEffect, useMemo, useRef, useState } from '../../vendor/preact.js';
import * as A from '../core/actions.js';
import { clock, shortDate } from '../core/dates.js';
import { cardToSign, dayView, nextUp } from '../core/day.js';
import { fmtHcp, handicap, outlook, scoreName } from '../core/score.js';
import { HOLES, MAX_PER_DAY } from '../core/state.js';
import { bestStroke } from '../core/stats.js';
import { strokeCall } from '../core/swing.js';
import { bestText, cap, cueText, left, moveText, toPar } from '../core/words.js';
import { THEMES } from '../scene/themes.js';
import { SwingBall } from './ball.js';
import { tile, trace, WATER } from './colors.js';
import { tap } from './haptics.js';
import { Icon } from './icons.js';
import { Btn, HoleMap, Mark, Menu, Row, Section, Tile, useApp } from './kit.js';
import { holeOf } from './scene.js';
import { AddToday, DaySheet, WaterSheet, WINDS, WindSheet } from './day-sheets.js';
import { HabitSheet } from './habit.js';

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

// Something new is explained the day it is needed, not all at once.
const INTROS = [
  { id: 'lay', hole: 2, icon: 'golf', title: 'Nytt i dag: legg opp', text: 'Orker du ikke hele, så slå den lille versjonen. Den teller som gjort.' },
  { id: 'water', hole: 3, icon: 'waves', title: 'Nytt i dag: vannhinderet', text: 'Skriv opp den ene tingen du helst vil utsette. Kommer du over, er det et slag i pluss. Lar du være, koster det ingenting.', action: 'Legg inn' },
  { id: 'wind', hole: 4, icon: 'wind', title: 'Nytt i dag: vind', text: 'Meld fra når dagen blåser. I kuling får du den lille versjonen først.', action: 'Meld vind' },
];

export function Today() {
  const app = useApp(), { state, today, hour, scene, store, open, act } = app;
  const view = useMemo(() => dayView(state, today), [state, today]), hole = holeOf(view);
  const page = useRef(null), turn = useRef(0);
  const [picked, pick] = useState(null), [small, setSmall] = useState(null), [call, setCall] = useState(null), [busy, setBusy] = useState(false), [held, hold] = useState(null);

  const nth = view.index + 1, shut = view.result.status === 'closed', finished = view.complete && !busy;
  const waterLeft = view.water && !view.water.done;
  const isLeft = (id) => (id === 'water' ? waterLeft : view.planned.includes(id) && !view.strokes.some((s) => s.id === id));
  const up = held ?? (picked && isLeft(picked) ? picked : nextUp(state, today, hour));
  const tone = THEMES[hole.course.id].ball;

  useEffect(() => { pick(null); setSmall(null); setCall(null); setBusy(false); hold(null); turn.current++; }, [today]);
  useEffect(() => { scene?.show(view, { fly: app.arrive() }); }, [view, scene]);

  const swing = async (id, g) => {
    const mine = ++turn.current, t = Date.now(), now = store.get(), before = dayView(now, today), water = id === 'water', h = state.habits[id];
    const v = !water && h.lay && (small ?? view.wind === 2) ? 'l' : 'f';
    const next = water ? A.carryWater(now, before.water.id, today, t) : A.strike(now, today, id, { v, q: g.q }, t);
    const after = dayView(next, today), sid = water ? before.water.id : id;
    store.set(next);
    const played = scene?.hit(after, after.strokes.find((s) => s.id === sid), {
      land: () => { if (mine === turn.current) setCall({ text: strokeCall(hole, before.strokes.length, after.total, g, water), undo: id, sid }); },
    });
    page.current.scrollTo({ top: 0, behavior: 'smooth' });
    setBusy(true); hold(id); setCall(g.word ? { text: cap(g.word) } : null);
    setTimeout(() => { if (mine === turn.current) { hold(null); pick(null); setSmall(null); } }, 430);
    await played;
    if (mine !== turn.current) return;
    if (after.complete) {
      await pause(650);
      if (mine !== turn.current) return;
      setCall(null); setBusy(false);
      await scene?.reveal(after.result.score);
      return;
    }
    setBusy(false);
    setTimeout(() => { if (mine === turn.current) setCall(null); }, 3200);
  };

  const undo = ({ undo: id, sid }) => {
    turn.current++;
    setCall(null); setBusy(false); hold(null); tap();
    act((s, t) => (id === 'water' ? A.uncarryWater(s, sid, t) : A.unstrike(s, today, id, t)));
  };

  const hcp = handicap(state, today);
  return html`
    <div class="page today" ref=${page}>
      <${Hero} view=${view} hole=${hole} finished=${finished} hcp=${hcp} call=${call} onUndo=${undo} />
      <div class="panel body">
        ${shut ? html`<${Shut} />`
          : !view.planned.length ? html`<${Free} />`
            : finished ? html`<${Finished} view=${view} hole=${hole} />`
              : html`<${Intro} nth=${nth} view=${view} />
                <section class="section">
                  <div class="panel-head"><h2>${left(view.planned.length - view.result.done)}</h2>${(nth >= 4 || view.wind != null) && html`<${WindChip} wind=${view.wind} />`}</div>
                  <ul class="group strokes">${view.planned.map((id) => html`
                    <${Stroke} key=${id} h=${state.habits[id]} done=${held !== id && view.strokes.find((s) => s.id === id)} open=${up === id} tone=${tone}
                      small=${small ?? view.wind === 2} onSmall=${setSmall} onPick=${() => { tap(); pick(id); setSmall(null); }} onSwing=${(g) => swing(id, g)} teach=${nth === 1 && view.strokes.length < 2} />`)}</ul>
                </section>`}
        ${!shut && html`<${Water} view=${view} nth=${nth} open=${up === 'water'} held=${held === 'water'} tone=${tone} onPick=${() => { tap(); pick('water'); }} onSwing=${(g) => swing('water', g)} />`}
        ${!shut && !finished && view.planned.length > 0 && html`<${Stakes} view=${view} />`}
      </div>
    </div>`;
}

// ---------- The top ----------

function Hero({ view, hole, finished, hcp, call, onUndo }) {
  const { scene, open, go } = useApp(), drag = useRef(null), [menu, setMenu] = useState(null);
  const down = (e) => { if (!e.target.closest('button')) drag.current = { x: e.clientX, moved: false }; };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 6) return;
    d.moved = true; d.x = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
    scene?.stage.turn(dx * -0.0055);
  };
  const stop = () => { const d = drag.current; drag.current = null; if (!d) return; if (d.moved) scene?.stage.release(); else scene?.stage.skip(); };
  return html`
    <header class="hero" onPointerDown=${down} onPointerMove=${move} onPointerUp=${stop} onPointerCancel=${stop}>
      <div class="hero-top">
        <div class="hero-name" key=${finished}>
          <h1>${finished ? scoreName(view.result.score) : hole.name}</h1>
          <p>${finished ? `${hole.name}, hull ${view.hole}` : `Hull ${view.hole}, par ${view.par}, ${hole.meters} m`}</p>
          ${!finished && html`<p class="hero-note">${hole.note}</p>`}
        </div>
        <button class="pill glass on-scene num" aria-label=${`Handicap ${fmtHcp(hcp)}. Åpne formen`} onClick=${() => go('form')}>${fmtHcp(hcp)}</button>
        <button class="pill dots glass on-scene" aria-label="Mer" aria-haspopup="menu" onClick=${(e) => setMenu(e.currentTarget)}><${Icon} name="dots-three" size=${24} /></button>
      </div>
      <div class="call-spot" aria-live="polite">${call && html`
        <div class="call glass on-scene" key=${call.undo ? 'down' : 'up'}><span class="num">${call.text}</span>${call.undo && html`<button onClick=${() => onUndo(call)}>Angre</button>`}</div>`}</div>
      ${menu && html`<${DayMenu} from=${menu} view=${view} onClose=${() => setMenu(null)} />`}
    </header>`;
}

function DayMenu({ from, view, onClose }) {
  const { state, today, act, open } = useApp(), free = A.mulligansLeft(state, today), mull = state.days[today]?.mull, shut = view.result.status === 'closed';
  const yesterday = Object.keys(state.days).filter((k) => k < today && k >= state.start).sort().at(-1);
  const item = (title, icon, onClick, disabled) => html`<button class="row" disabled=${disabled} onClick=${onClick}><span class="grow">${title}</span><${Icon} name=${icon} size=${20} /></button>`;
  return html`<${Menu} from=${from} onClose=${onClose}>
    ${item(view.wind == null ? 'Meld vind' : `Vind: ${WINDS[view.wind].name.toLowerCase()}`, 'wind', () => open(WindSheet), shut)}
    ${item('Legg til et slag i dag', 'plus', () => open(AddToday), shut || view.planned.length >= MAX_PER_DAY)}
    ${yesterday && item('Rett gårsdagens kort', 'pencil-simple', () => open(DaySheet, { day: yesterday }), A.isLocked(state, yesterday))}
    ${item(mull ? 'Ta tilbake mulliganen' : `Ta mulligan (${free} igjen)`, 'arrow-clockwise', () => act((s, t) => A.toggleMulligan(s, today, t)), !mull && free < 1)}
    ${item(shut ? 'Åpne banen' : 'Steng banen', shut ? 'play' : 'pause', () => act((s, t) => (shut ? A.openCourse(s, today, t) : A.closeCourse(s, today, t))))}
  <//>`;
}

// ---------- Strokes ----------

const Ghost = ({ color }) => html`<span class="ghost" style=${{ '--c': color }} />`;
const Tick = ({ color }) => html`<span class="tickmark" style=${{ '--c': color }}><${Icon} name="check" size=${15} /></span>`;

function Stroke({ h, done, open, small, tone, teach, onSmall, onPick, onSwing }) {
  const { open: sheet } = useApp(), lay = h.lay && small;
  return html`
    <li class=${`stroke ${open && !done ? 'open' : ''}`}>
      <button class="row" aria-expanded=${open} onClick=${done || open ? () => sheet(HabitSheet, { id: h.id }) : onPick}>
        <${Tile} icon=${h.icon} color=${h.color} />
        <span class="grow"><span class="stroke-name">${h.name}</span><span class="t-sub dim">${done ? `${done.v === 'l' ? 'Lagt opp' : 'Slått'} ${clock(done.at)}` : cueText(h)}</span></span>
        ${done ? html`<${Tick} color=${tile(h.color)} />` : html`<${Ghost} color=${tile(h.color)} />`}
      </button>
      <div class="stroke-more" inert=${!open || !!done}><div>
        <div class="stroke-in">
          <div class="stroke-what">
            <p key=${lay}>${(lay ? h.lay : h.full) || h.name}</p>
            ${teach ? html`<p class="t-foot dim">Hold ballen inne. Slipp når ringen lukkes.</p>`
              : h.lay && html`<button class="chip" aria-pressed=${!!lay} onClick=${() => { tap(); onSmall(!small); }}>Legg opp</button>`}
          </div>
          <${SwingBall} color=${trace(h.color)} tone=${tone} label=${`Slå ${h.name}. Hold inne, og slipp når ringen lukkes.`} onStrike=${onSwing} />
        </div>
      </div></div>
    </li>`;
}

function Water({ view, nth, open, held, tone, onPick, onSwing }) {
  const { state, today, open: sheet } = useApp(), w = view.water;
  if (!w) return nth < 3 ? null : html`
    <div class="group"><${Row} lead=${html`<${Tile} icon="waves" bg="var(--fill)" />`} title="Legg inn et vannhinder" sub="Det du helst vil utsette" onClick=${() => sheet(WaterSheet)}><${Icon} name="plus" size=${18} style=${{ color: 'var(--accent)' }} /><//></div>`;
  const done = w.done === today && !held, age = A.waterAge(w, today), next = Object.values(state.waters).find((x) => !x.done && !x.dropped && x.since > today);
  return html`
    <section class="section">
      <h2>Vannhinder</h2>
      <ul class="group strokes">
        <li class=${`stroke ${open && !done ? 'open' : ''}`}>
          <button class="row" aria-expanded=${open} onClick=${open || done ? () => sheet(WaterSheet, { id: w.id }) : onPick}>
            <${Tile} icon="waves" bg=${WATER.tile} />
            <span class="grow"><span class="stroke-name">${w.text}</span><span class="t-sub dim">${done ? `Over ${clock(w.t)}` : age === 1 ? 'Lagt inn i dag' : `Dag ${age}`}</span></span>
            ${done ? html`<${Tick} color=${WATER.tile} />` : html`<${Ghost} color=${WATER.tile} />`}
          </button>
          <div class="stroke-more" inert=${!open || done}><div>
            <div class="stroke-in">
              <div class="stroke-what">
                <p>${w.line ? `«${w.line}»` : 'Gjør det først. Slå etterpå.'}</p>
                ${age >= 3 && html`<button class="chip" onClick=${() => sheet(WaterSheet, { id: w.id })}>Ta fridropp</button>`}
              </div>
              <${SwingBall} color=${WATER.trace} tone=${tone} label=${`Slå over vannet: ${w.text}. Hold inne, og slipp når ringen lukkes.`} onStrike=${onSwing} />
            </div>
          </div></div>
        </li>
        ${done && html`<li class="row-wrap"><${Row} title=${next ? `I morgen: ${next.text}` : 'Legg inn et for i morgen'} tone=${next ? '' : 'act'} chev=${!!next} onClick=${() => sheet(WaterSheet, next ? { id: next.id } : {})} /></li>`}
      </ul>
    </section>`;
}

function WindChip({ wind }) {
  const { open } = useApp();
  return html`<button class="chip" onClick=${() => open(WindSheet)}><${Icon} name="wind" size=${17} />${wind == null ? 'Meld vind' : WINDS[wind].name}</button>`;
}

function Stakes({ view }) {
  const { state, today } = useApp(), o = outlook(state, today);
  return html`<p class="stakes t-sub dim">Par i dag gir ${fmtHcp(o.par)}. ${view.water ? `Birdie gir ${fmtHcp(o.birdie)}.` : ''}</p>`;
}

function Intro({ nth, view }) {
  const { state, today, act, open } = useApp();
  const it = INTROS.find((i) => i.hole <= nth && !state.settings.tips[`intro:${i.id}`]);
  if (!it || view.strokes.length || (it.id === 'water' && view.water) || (it.id === 'wind' && view.wind != null)) return null;
  const away = () => act((s, t) => A.dismissTip(s, `intro:${it.id}`, today, t));
  return html`
    <section class="group intro">
      <${Tile} icon=${it.icon} bg="var(--accent)" />
      <div><h3>${it.title}</h3><p class="t-sub dim pretty">${it.text}</p>
        <div class="intro-do">${it.action && html`<${Btn} small kind="main" onClick=${() => { away(); open(it.id === 'wind' ? WindSheet : WaterSheet); }}>${it.action}<//>`}<${Btn} small onClick=${away}>Skjønner<//></div>
      </div>
    </section>`;
}

// ---------- When the day is played ----------

function Finished({ view, hole }) {
  const { state, today, act, open, sign } = useApp(), o = outlook(state, today), r = view.result;
  const best = bestText(bestStroke(state, today), state), last = view.hole === HOLES, card = cardToSign(state, today);
  const next = last ? null : holeOf({ ...view, hole: view.hole + 1 });
  return html`
    <section class="group done-card">
      <${Mark} score=${r.score} par=${view.par} size=${58} />
      <div><h2>${toPar(r.score)}</h2><p class="t-sub dim pretty">${moveText(o.now, o.asIs)}</p></div>
    </section>
    ${card != null && html`
      <section class="group done-card"><div><h2>Kortet er fullt</h2><p class="t-sub dim pretty">Atten hull. Se over, signer og velg neste bane.</p><${Btn} kind="main" icon="signature" onClick=${() => sign(card)}>Signer kortet<//></div></section>`}
    <${Section} title="Dagens beste slag">
      <div class="group">
        ${best && html`<${Row} title=${best.name} sub=${best.why} />`}
        <${Note} key=${today} text=${view.note} onSave=${(text) => act((s, t) => A.setNote(s, today, text, t))} />
      </div>
    <//>
    ${next && html`
      <${Section} title="I morgen">
        <div class="group teaser">
          <div class="teaser-map"><${HoleMap} course=${view.course} n=${view.hole + 1} par=${view.par} ratio=${0.8} /></div>
          <div><h3>${next.name}</h3><p class="t-sub dim">Hull ${view.hole + 1}</p><p class="t-sub pretty">${next.note}</p></div>
        </div>
      <//>`}
    <${Section} title="Slagene">
      <ul class="group">${view.planned.map((id) => {
        const h = state.habits[id], s = view.strokes.find((x) => x.id === id);
        return html`<li class="row-wrap"><${Row} lead=${html`<${Tile} icon=${h.icon} color=${h.color} />`} title=${h.name} sub=${`${s.v === 'l' ? 'Lagt opp' : 'Slått'} ${clock(s.at)}`} onClick=${() => open(HabitSheet, { id })}><${Tick} color=${tile(h.color)} /><//></li>`;
      })}</ul>
    <//>`;
}

export function Note({ text, onSave, placeholder = 'Din egen linje om dagen' }) {
  return html`<label class="row"><textarea class="field" rows="1" maxlength="240" placeholder=${placeholder} aria-label=${placeholder} enterkeyhint="done"
    onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
    onBlur=${(e) => { if (e.currentTarget.value.trim() !== text) onSave(e.currentTarget.value); }}>${text}</textarea></label>`;
}

function Free() {
  const { open } = useApp();
  return html`<section class="group empty"><${Icon} name="leaf" size=${40} /><h2 class="t-3">Ingen slag på planen</h2><p class="dim balance">Hullet venter til neste gang. Handicapet står stille.</p><${Btn} kind="main" onClick=${() => open(AddToday)}>Legg til et slag i dag<//></section>`;
}

function Shut() {
  const { state, today, act } = useApp();
  return html`<section class="group empty"><${Icon} name="pause" size=${40} /><h2 class="t-3">Banen er stengt</h2><p class="dim balance">Siden ${shortDate(A.closedSince(state, today) ?? today)}. Handicapet står stille til du åpner.</p><${Btn} kind="main" onClick=${() => act((s, t) => A.openCourse(s, today, t))}>Åpne banen<//></section>`;
}
