// The day: the hole on top, the strokes underneath, and one ball to swing at.

import { html, useEffect, useMemo, useRef, useState } from '../../vendor/preact.js';
import * as A from '../core/actions.js';
import { clock, dateText } from '../core/dates.js';
import { cardToSign, dayView, holeAfter, nextUp } from '../core/day.js';
import { holeOf } from '../core/hole.js';
import { fmtHcp, handicap, outlook, scoreName } from '../core/score.js';
import { bestStroke } from '../core/stats.js';
import { strokeCall } from '../core/swing.js';
import { bestText, cap, cueText, fromWidget, left as strokesLeft, lostText, moveText, mulligans, verdict } from '../core/words.js';
import { THEMES } from '../scene/themes.js';
import { SwingBall } from './ball.js';
import { tile, trace, WATER } from './colors.js';
import { AddToday, DaySheet, WaterSheet, WINDS, WindSheet } from './day-sheets.js';
import { HabitSheet } from './habit.js';
import { tap } from './haptics.js';
import { Icon } from './icons.js';
import { Btn, Feel, HoleMap, Menu, Note, Row, Section, Slip, Tile, useApp } from './kit.js';
import { OrderSheet } from './order.js';
import { saveCopy } from './platform.js';

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

// Something new is explained the day it is needed, not all at once.
const INTROS = [
  { id: 'lay', hole: 2, icon: 'golf', title: 'Nytt i dag: legg opp', text: 'Orker du ikke hele, så slå den lille versjonen. Den teller som gjort.' },
  { id: 'water', hole: 3, icon: 'waves', title: 'Nytt i dag: vannhinderet', text: 'Skriv opp den ene tingen du helst vil utsette. Kommer du over, er det et slag i pluss. Lar du være, koster det ingenting.', action: 'Legg inn' },
  { id: 'wind', hole: 4, icon: 'wind', title: 'Nytt i dag: vind', text: 'Meld fra når dagen blåser. I kuling får du den lille versjonen først.', action: 'Meld vind' },
];

const isOff = (view) => ['closed', 'mulligan'].includes(view.result.status);

export function Today() {
  const app = useApp(), { state, today, hour, scene, store, act } = app;
  const view = useMemo(() => dayView(state, today), [state, today]), hole = holeOf(view);
  const page = useRef(null), turn = useRef(0), replay = useRef(null), latest = useRef(view);
  latest.current = view;
  const [picked, pick] = useState(null), [small, setSmall] = useState(null), [call, setCall] = useState(null), [busy, setBusy] = useState(false), [held, hold] = useState(null);

  const nth = view.index + 1, locked = A.isLocked(state, today), off = isOff(view), finished = view.complete && !off && !busy;
  const isLeft = (id) => (id === 'water' ? view.water && !view.water.done && !locked : view.planned.includes(id) && !view.strokes.some((s) => s.id === id));
  const up = held ?? (picked && isLeft(picked) ? picked : nextUp(state, today, hour));
  const choose = (id) => { tap(); pick(id); setSmall(null); page.current.scrollTo({ top: 0, behavior: 'smooth' }); };

  useEffect(() => { pick(null); setSmall(null); setCall(null); setBusy(false); hold(null); turn.current++; }, [today]);
  useEffect(() => () => { turn.current++; }, []);
  useEffect(() => {
    if (!scene || busy) return; // a ball is in the air, and what has come in meanwhile waits until it lies still
    const card = app.quiet ? app.delivered() : [];
    if (card.length) catchUp(card, app.arrive()); else if (replay.current !== turn.current) scene.show(view, { fly: app.arrive() });
  }, [view, scene, app.quiet, busy]);

  // Strokes from the widget are on the card already. The hole shows the day without them, and then they are hit one by one.
  // The day comes from the store, since what was drawn last may be from right before they came in.
  const catchUp = async (card, fly) => {
    const mine = (replay.current = ++turn.current), still = () => mine === turn.current, view = dayView(store.get(), today);
    const ids = card.filter((x) => x.key === today && view.strokes.some((s) => s.id === x.id)).map((x) => x.id);
    const upTo = (i) => ({ ...view, strokes: view.strokes.filter((s) => !ids.slice(i).includes(s.id)) });
    setCall({ text: fromWidget(card.length) });
    await scene.show(upTo(0), { fly: fly && !ids.length });
    for (let i = 0; i < ids.length; i++) {
      await pause(500);
      if (!still()) return;
      await scene.hit(upTo(i + 1), view.strokes.find((s) => s.id === ids[i]));
    }
    if (!still()) return;
    replay.current = null;
    const now = latest.current;
    scene.show(now);
    if (ids.length && now.complete && !isOff(now)) scene.reveal(now.result.score);
    await pause(ids.length ? 1600 : 3200);
    if (still()) setCall(null);
  };

  const ready = () => { hold(null); pick(null); setSmall(null); };
  // ring: hit from the ring on its row. The ball flies all the same, but nobody is taken up to it, or has to wait before the next one.
  const swing = async (id, g, ring) => {
    const mine = ++turn.current, still = () => mine === turn.current, t = Date.now(), now = store.get(), before = dayView(now, today), water = id === 'water', h = state.habits[id];
    const v = !water && h.lay && ((ring ? null : small) ?? view.wind === 2) ? 'l' : 'f';
    const next = water ? A.carryWater(now, before.water.id, today, t) : A.strike(now, today, id, { v, q: g.q }, t);
    const after = dayView(next, today), sid = water ? before.water.id : id;
    scene?.show(before); // it may still be playing strokes from the widget
    setBusy(true); setCall(g.word ? { text: cap(g.word) } : null);
    if (!ring) hold(id); else if (held) ready();
    store.set(next);
    const played = scene?.hit(after, after.strokes.find((s) => s.id === sid), {
      land: () => { if (still()) setCall({ text: strokeCall(hole, before.strokes.length, after.total, g, water), undo: id, sid }); },
    });
    if (!ring || after.complete) page.current.scrollTo({ top: 0, behavior: 'smooth' });
    if (!ring) setTimeout(() => { if (still()) ready(); }, 430);
    await played;
    if (!still()) return;
    if (after.complete) {
      await pause(650);
      if (!still()) return;
      setCall(null); setBusy(false);
      await scene?.reveal(after.result.score);
      return;
    }
    setBusy(false);
    setTimeout(() => { if (still()) setCall(null); }, 3200);
  };

  const undo = ({ undo: id, sid }) => {
    turn.current++;
    setCall(null); setBusy(false); hold(null); tap();
    act((s, t) => (id === 'water' ? A.uncarryWater(s, sid, t) : A.unstrike(s, today, id, t)));
  };
  // The ring on a row puts the stroke on the card at once, and takes it off again.
  const press = (id, sid = id) => (on) => { if (!on) return undo({ undo: id, sid }); tap(); swing(id, { q: null, word: null }, true); };

  const rest = view.planned.filter((id) => id !== up), left = view.planned.length - view.result.done, waterOpen = view.water && !view.water.done;
  const card = up && html`<${Next} key=${up} id=${up} view=${view} tone=${THEMES[hole.course.id].ball} gone=${!!held} small=${small ?? view.wind === 2} onSmall=${setSmall} onSwing=${(g) => swing(up, g)} teach=${nth === 1 && view.strokes.length < 2} />`;
  return html`
    <div class="page today" ref=${page}>
      <${Hero} view=${view} hole=${hole} finished=${finished} hcp=${handicap(state, today)} call=${call} onUndo=${undo} />
      <div class="panel body">
        <${Lost} />
        ${off ? html`<${Off} mull=${view.result.status === 'mulligan'} />`
          : !view.planned.length ? html`${up === 'water' && card}<${Free} />`
            : finished ? html`${up === 'water' && card}<${Finished} view=${view} />`
              : html`
                <section class="section">
                  <div class="panel-head"><h2>${left ? strokesLeft(left) : 'Alt er slått'}</h2>${(nth >= 4 || view.wind != null) && html`<${WindChip} wind=${view.wind} />`}</div>
                  ${card}
                </section>
                <${Intro} key=${today} nth=${nth} view=${view} />
                ${rest.length > 0 && html`<div class="group">${rest.map((id) => html`<${Stroke} key=${id} h=${state.habits[id]} done=${view.strokes.find((s) => s.id === id)} onPick=${() => choose(id)} onRing=${press(id)} />`)}</div>`}`}
        ${!off && up !== 'water' && html`<${Water} view=${view} nth=${nth} onPick=${!locked && (() => choose('water'))} onRing=${!locked && view.water && press('water', view.water.id)} />`}
        ${!off && !finished && left > 0 && html`<${Stakes} water=${waterOpen} />`}
        ${finished && html`<${After} view=${view} />`}
      </div>
    </div>`;
}

// ---------- The top ----------

function Hero({ view, hole, finished, hcp, call, onUndo }) {
  const { scene, go } = useApp(), drag = useRef(null), [menu, setMenu] = useState(null);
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
    <header class=${`hero ${THEMES[hole.course.id].snow || hole.air[1] > 2 ? 'pale' : ''}`} onPointerDown=${down} onPointerMove=${move} onPointerUp=${stop} onPointerCancel=${stop}>
      <div class="hero-top">
        <div class="hero-name" key=${finished}>
          <h1>${finished ? scoreName(view.result.score) : hole.name}</h1>
          <p>${finished ? `${hole.name}, hull ${view.hole}` : `Hull ${view.hole}, par ${view.par}, ${hole.meters} m`}</p>
          ${!view.strokes.length && html`<p class="hero-note">${hole.note}</p>`}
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
  const { state, today, act, open } = useApp(), free = A.mulligansLeft(state, today), mull = state.days[today]?.mull, shut = view.result.status === 'closed', closed = A.closedSince(state, today), locked = A.isLocked(state, today);
  const yesterday = Object.keys(state.days).filter((k) => k < today && k >= state.start).sort().at(-1);
  const item = (title, icon, onClick, disabled) => html`<button class="row" disabled=${disabled} onClick=${onClick}><span class="grow">${title}</span><${Icon} name=${icon} size=${20} /></button>`;
  return html`<${Menu} from=${from} onClose=${onClose}>
    ${item(view.wind == null ? 'Meld vind' : `Vind: ${WINDS[view.wind].name.toLowerCase()}`, 'wind', () => open(WindSheet), shut)}
    ${item('Legg til et slag i dag', 'plus', () => open(AddToday), shut || locked)}
    ${Object.values(state.habits).filter((h) => !h.to).length > 1 && item('Endre rekkefølge', 'arrows-down-up', () => open(OrderSheet))}
    ${yesterday && item('Rett gårsdagens kort', 'pencil-simple', () => open(DaySheet, { day: yesterday }), A.isLocked(state, yesterday))}
    ${item(mull ? 'Ta tilbake mulliganen' : `Ta mulligan (${free} igjen)`, 'arrow-clockwise', () => act((s, t) => A.toggleMulligan(s, today, t)), locked || (!mull && free < 1))}
    ${item(closed ? 'Åpne banen' : 'Steng banen', closed ? 'play' : 'pause', () => act((s, t) => (closed ? A.openCourse(s, today, t) : A.closeCourse(s, today, t))))}
  <//>`;
}

// ---------- Strokes ----------

const Tick = ({ color }) => html`<span class="tickmark" style=${{ '--c': color }}><${Icon} name="check" size=${15} /></span>`;
const Ghost = ({ color }) => html`<span class="ghost" style=${{ '--c': color }} />`;
const doneText = (s) => `${s.v === 'l' ? 'Lagt opp' : 'Slått'} ${clock(s.at)}`;

// The next stroke, always in the same place, so the thumb knows where the ball is.
function Next({ id, view, tone, gone, small, teach, onSmall, onSwing }) {
  const { state, today, open } = useApp(), w = id === 'water' ? view.water : null, h = w ? null : state.habits[id], lay = h?.lay && small;
  const what = w ? (w.line ? `«${w.line}»` : 'Gjør det først. Slå etterpå.') : (lay ? h.lay : h.full) || h.name, age = w && A.waterAge(w, today);
  return html`
    <article class=${`group next ${gone ? 'gone' : ''}`}>
      <div class="next-what">
        <button class="next-head" onClick=${() => (w ? open(WaterSheet, { id: w.id }) : open(HabitSheet, { id }))}>
          <${Tile} icon=${w ? 'waves' : h.icon} color=${h?.color} bg=${w ? WATER.tile : null} />
          <span><b>${w ? w.text : h.name}</b><span class="t-sub dim">${w ? (age === 1 ? 'Vannhinder' : `Vannhinder, dag ${age}`) : cueText(h)}</span></span>
        </button>
        <p class="next-text" key=${what}>${what}</p>
        ${teach ? html`<p class="t-foot dim">Hold ballen inne. Slipp når ringen lukkes.</p>`
          : h?.lay ? html`<button class="chip" aria-pressed=${!!lay} onClick=${() => { tap(); onSmall(!small); }}>Legg opp<${Feel} /></button>`
            : age >= 3 && html`<button class="chip" onClick=${() => open(WaterSheet, { id: w.id })}>Ta fridropp</button>`}
      </div>
      <${SwingBall} color=${w ? WATER.trace : trace(h.color)} tone=${tone} label=${`${w ? `Slå over vannet: ${w.text}` : `Slå ${h.name}`}. Hold inne, og slipp når ringen lukkes.`} onStrike=${onSwing} />
    </article>`;
}

// A row about something that is done or not. With onRing the ring is a button of its own beside it.
const Hit = ({ done, color, onRing, ...row }) => {
  const mark = done ? html`<${Tick} color=${color} />` : html`<${Ghost} color=${color} />`;
  return onRing ? html`
    <div class="row-wrap split" style="--from: 63px"><${Row} ...${row} />
      <button class="hit" role="checkbox" aria-checked=${done ? 'true' : 'false'} aria-label=${row.title} onClick=${() => onRing(!done)}>${mark}<${Feel} /></button></div>`
    : html`<${Row} ...${row}>${mark}<//>`;
};

function Stroke({ h, done, onPick, onRing }) {
  const { open } = useApp();
  return html`<${Hit} done=${done} color=${tile(h.color)} onRing=${onRing} lead=${html`<${Tile} icon=${h.icon} color=${h.color} />`} title=${h.name} sub=${done ? doneText(done) : cueText(h)} onClick=${done ? () => open(HabitSheet, { id: h.id }) : onPick} />`;
}

function Water({ view, nth, onPick, onRing }) {
  const { state, today, open } = useApp(), w = view.water, age = w && A.waterAge(w, today);
  const next = Object.values(state.waters).find((x) => !x.done && !x.dropped && x.since > today);
  if (!w && next) return html`<div class="group"><${Row} lead=${html`<${Tile} icon="waves" bg=${WATER.tile} />`} title=${next.text} sub="Vannhinder i morgen" chev onClick=${() => open(WaterSheet, { id: next.id })} /></div>`;
  if (!w) return nth < 3 ? null : html`
    <div class="group"><${Row} lead=${html`<${Tile} icon="waves" bg=${WATER.tile} />`} title="Legg inn et vannhinder" sub="Det du helst vil utsette" onClick=${() => open(WaterSheet)}><${Icon} name="plus" size=${18} style=${{ color: 'var(--accent)' }} /><//></div>`;
  return html`
    <div class="group">
      <${Hit} done=${w.done} color=${WATER.tile} onRing=${onRing} lead=${html`<${Tile} icon="waves" bg=${WATER.tile} />`} title=${w.text} sub=${w.done ? `Over vannet ${clock(w.t)}` : age === 1 ? 'Vannhinder' : `Vannhinder, dag ${age}`} onClick=${w.done || !onPick ? () => open(WaterSheet, { id: w.id }) : onPick} />
      ${w.done && html`<${Row} title=${next ? `I morgen: ${next.text}` : 'Legg inn et for i morgen'} tone=${next ? '' : 'act'} chev=${!!next} onClick=${() => open(WaterSheet, next ? { id: next.id } : {})} />`}
    </div>`;
}

// Nothing takes what is done. It is said where the strokes are made, while there is still something to do about it.
function Lost() {
  const { state, store, today, lost, inViewer } = useApp(), [said, say] = useState(null);
  if (!lost) return null;
  const copy = async () => { tap(); try { if (await saveCopy(state, today)) say('Kopien er lagret. Den hentes inn igjen under Innstillinger.'); } catch { say('Fikk ikke lagret filen her heller. Prøv i en nettleser.'); } };
  return html`
    <section class="group intro" role="alert">
      <${Tile} icon="warning" color="rod" />
      <div><h3>Slagene blir ikke lagret</h3><p class="t-sub dim pretty">${said ?? lostText({ viewer: inViewer, status: store.status })}</p>
        <div class="intro-do"><${Btn} small kind="main" onClick=${copy}>Last ned en kopi<//></div></div>
    </section>`;
}

function WindChip({ wind }) {
  const { open } = useApp();
  return html`<button class="chip" onClick=${() => open(WindSheet)}><${Icon} name="wind" size=${17} />${wind == null ? 'Meld vind' : WINDS[wind].name}</button>`;
}

function Stakes({ water }) {
  const { state, today } = useApp(), o = outlook(state, today);
  return html`<p class="stakes t-sub dim">Par i dag gir ${fmtHcp(o.par)}.${water ? ` Birdie gir ${fmtHcp(o.birdie)}.` : ''}</p>`;
}

// It stays while the page does. If it went with the first stroke, the rows would jump under the finger that was on its way to the next.
function Intro({ nth, view }) {
  const { state, today, act, open } = useApp(), [early] = useState(!view.strokes.length);
  const it = INTROS.find((i) => i.hole <= nth && !state.settings.tips[`intro:${i.id}`]);
  if (!it || !early || (it.id === 'water' && view.water) || (it.id === 'wind' && view.wind != null)) return null;
  const away = () => act((s) => A.dismissTip(s, `intro:${it.id}`, today));
  return html`
    <section class="group intro">
      <${Tile} icon=${it.icon} bg="var(--accent)" />
      <div><h3>${it.title}</h3><p class="t-sub dim pretty">${it.text}</p>
        <div class="intro-do">${it.action && html`<${Btn} small kind="main" onClick=${() => { away(); open(it.id === 'wind' ? WindSheet : WaterSheet); }}>${it.action}<//>`}<${Btn} small onClick=${away}>Skjønner<//></div>
      </div>
    </section>`;
}

// ---------- When the day is played ----------

function Finished({ view }) {
  const { state, today, act, sign } = useApp(), o = outlook(state, today), r = view.result, best = bestText(bestStroke(state, today), state), card = cardToSign(state, today);
  return html`
    <section class="group done-card">
      <${Slip} hole=${view.hole} score=${r.score} par=${view.par} />
      <div><h2>${verdict(r.score)}</h2><p class="t-sub dim pretty">${moveText(o.now, o.asIs)}</p></div>
    </section>
    ${card != null && html`
      <section class="group done-card"><div><h2>Kortet er fullt</h2><p class="t-sub dim pretty">Atten hull. Se over, signer og velg neste bane.</p><${Btn} kind="main" icon="signature" onClick=${() => sign(card)}>Signer kortet<//></div></section>`}
    <${Section} title="Dagens beste slag">
      <div class="group">
        ${best && html`<${Row} title=${best.name} sub=${best.why} />`}
        <${Note} key=${today} text=${view.note} onSave=${(text) => act((s, t) => A.setNote(s, today, text, t))} />
      </div>
    <//>`;
}

function After({ view }) {
  const { state, today, act } = useApp(), after = holeAfter(state, view), next = after && holeOf({ ...view, ...after }), closed = A.closedSince(state, today);
  return html`
    ${closed ? html`
      <${Section} title="I morgen"><div class="group">
        <${Row} lead=${html`<${Tile} icon="pause" color="oransje" />`} title="Banen er stengt" sub="Handicapet står stille til du åpner." />
        <${Row} tone="act" title="Åpne banen" onClick=${() => { tap(); act((s, t) => A.openCourse(s, today, t)); }} /></div><//>` : next && html`
      <${Section} title="I morgen">
        <div class="group teaser">
          <div class="teaser-map"><${HoleMap} course=${after.course} n=${after.hole} par=${view.par} ratio=${0.8} /></div>
          <div><h3>${next.name}</h3><p class="t-sub dim">${after.course === view.course ? `Hull ${after.hole}` : `Hull ${after.hole} på ${next.course.name}`}</p><p class="t-sub pretty">${next.note}</p></div>
        </div>
      <//>`}
    <${Section} title="Slagene"><div class="group">${view.planned.map((id) => html`<${Stroke} h=${state.habits[id]} done=${view.strokes.find((x) => x.id === id)} />`)}</div><//>`;
}

function Free() {
  const { open } = useApp();
  return html`<section class="group empty"><${Icon} name="leaf" size=${40} /><h2 class="t-3">Ingen slag på planen</h2><p class="dim balance">Hullet venter til neste gang. Handicapet står stille.</p><${Btn} kind="main" onClick=${() => open(AddToday)}>Legg til et slag i dag<//></section>`;
}

// Nothing to hit today: the course is closed, or the day has been struck from the card.
function Off({ mull }) {
  const { state, today, act } = useApp(), since = A.closedSince(state, today), left = A.mulligansLeft(state, today);
  if (mull) return html`<section class="group empty"><${Icon} name="arrow-clockwise" size=${40} /><h2 class="t-3">Mulligan</h2><p class="dim balance">Dagen er strøket, og hullet spilles på nytt i morgen. ${mulligans(left)}</p>
    <${Btn} kind="main" onClick=${() => { tap(); act((s, t) => A.toggleMulligan(s, today, t)); }}>Spill likevel<//></section>`;
  return html`<section class="group empty"><${Icon} name="pause" size=${40} /><h2 class="t-3">Banen er stengt</h2><p class="dim balance">${since && since < today ? `Siden ${dateText(since)}. ` : ''}Handicapet står stille til du åpner.</p>
    <${Btn} kind="main" onClick=${() => { tap(); act((s, t) => A.openCourse(s, today, t)); }}>Åpne banen<//></section>`;
}
