// The sheets that belong to a day: the wind, the water, an extra stroke, and correcting a card.

import { html, useState } from '../../vendor/preact.js';
import * as A from '../core/actions.js';
import { addDays, longDate, relDay } from '../core/dates.js';
import { dayView } from '../core/day.js';
import { byOrder } from '../core/schedule.js';
import { scoreName } from '../core/score.js';
import { cap, dayText, mulligans } from '../core/words.js';
import { WATER } from './colors.js';
import { tap } from './haptics.js';
import { Icon } from './icons.js';
import { Btn, HoleMap, Mark, Row, Section, Segmented, Sheet, Slip, Tile, useApp } from './kit.js';
import { HabitEditor } from './habit.js';
import { OPENINGS } from './ideas.js';

export const WINDS = [
  { name: 'Stille', text: 'En vanlig dag.' },
  { name: 'Bris', text: 'Litt motvind. Spill som vanlig.' },
  { name: 'Kuling', text: 'Den lille versjonen ligger klar først. Den teller som gjort.' },
];
const Chosen = () => html`<${Icon} name="check" size=${20} style=${{ color: 'var(--accent)' }} />`;
const Plus = () => html`<${Icon} name="plus" size=${18} style=${{ color: 'var(--accent)' }} />`;

export function WindSheet({ onClose }) {
  const { state, today, act } = useApp(), now = state.days[today]?.wind ?? null;
  return html`<${Sheet} title="Vinden i dag" size="low" onClose=${onClose}>${(leave) => html`
    <div class="group">${WINDS.map((w, i) => html`
      <${Row} title=${w.name} sub=${w.text} onClick=${() => { tap(); act((s, t) => A.setWind(s, today, i, t)); leave(); }}>${now === i && html`<${Chosen} />`}<//>`)}</div>`}<//>`;
}

export function AddToday({ onClose }) {
  const { state, today, act, open } = useApp(), { planned } = dayView(state, today);
  const free = Object.values(state.habits).filter((h) => !h.to && !planned.includes(h.id)).sort(byOrder);
  return html`<${Sheet} title="Et slag til i dag" size="low" onClose=${onClose}>${(leave) => html`
    ${free.length > 0 && html`<div class="group">${free.map((h) => html`
      <${Row} lead=${html`<${Tile} icon=${h.icon} color=${h.color} />`} title=${h.name} sub=${h.full} onClick=${() => { tap(); act((s, t) => A.addToday(s, today, h.id, t)); leave(); }}><${Plus} /><//>`)}</div>`}
    <div class="group"><${Row} tone="act" title="Ny vane" onClick=${() => leave(() => open(HabitEditor, { now: true }))} /></div>`}<//>`;
}

// ---------- The water ----------

export function WaterSheet({ id, onClose }) {
  const { state, today, act } = useApp(), w = id ? state.waters[id] : null;
  const [text, setText] = useState(w?.text ?? ''), [line, setLine] = useState(w?.line ?? '');
  const locked = A.isLocked(state, today), since = locked || A.activeWater(state, today)?.done === today ? addDays(today, 1) : today;
  const age = w ? A.waterAge(w, today) : 0, over = !!w?.done;
  const save = (leave) => { act((s, t) => (w ? A.editWater(s, id, text, line, t) : A.addWater(s, since, text, line, t))); leave(); };

  return html`
    <${Sheet} title=${age > 1 ? `Vannhinder, dag ${age}` : (w?.since ?? since) > today ? 'Vannhinder i morgen' : 'Vannhinder'} onClose=${onClose}
      right=${(leave) => !over && html`<${Btn} kind="main" small disabled=${!text.trim()} onClick=${() => save(leave)}>${w ? 'Lagre' : 'Legg inn'}<//>`}>${(leave) => html`
      <${Section} foot="Den ene tingen du helst vil utsette. Én om gangen.">
        <div class="group"><label class="row"><${Tile} icon="waves" bg=${WATER.tile} />
          <textarea class="field" rows="1" maxlength="120" placeholder="Hva er det?" aria-label="Hva er det?" value=${text} disabled=${over} onInput=${(e) => setText(e.currentTarget.value.replace(/\n/g, ' '))}></textarea></label></div>
      <//>
      <${Section} title="Slik begynner du" foot=${!over && 'Skriv det første du skal si eller gjøre. Når det først står her, er det lettere å si.'}>
        <div class="group"><label class="row"><textarea class="field" rows="2" maxlength="240" placeholder="Første setning" aria-label="Første setning" value=${line} disabled=${over} onInput=${(e) => setLine(e.currentTarget.value)}></textarea></label></div>
      <//>
      ${!over && !line.trim() && html`
        <${Section} title="Åpninger du kan låne"><div class="group">${OPENINGS.map((o) => html`<${Row} title=${o} onClick=${() => { tap(); setLine(o); }} />`)}</div><//>`}
      ${w && !over && html`
        <${Section} foot=${age >= 3 ? 'Å droppe den er også en beslutning. Å vente er ikke det.' : 'Fridropp koster ingenting. Den forsvinner fra banen.'}>
          <div class="group"><${Row} tone="bad" title="Ta fridropp" onClick=${() => { tap(); act((s, t) => A.dropWater(s, id, today, t)); leave(); }} /></div><//>`}
      ${over && w.done === today && !locked && html`<div class="group"><${Row} tone="bad" title="Angre dagens slag" onClick=${() => { tap(); act((s, t) => A.uncarryWater(s, id, t)); leave(); }} /></div>`}`}
    <//>`;
}

// ---------- One day on the card ----------

const HIT = [{ value: '-', label: 'Bom' }, { value: 'l', label: 'Lagt opp' }, { value: 'f', label: 'Slått' }];
const STOOD = { mulligan: ['Mulligan', 'Dagen er strøket. Hullet spilles på nytt.'], closed: ['Stengt', 'Banen hadde fri, og det hadde du også.'], free: ['Fri dag', 'Ingen slag på planen.'], blank: ['Ikke spilt', 'Hullet ble stående til neste gang.'] };

export function DaySheet({ day, onClose }) {
  const { state, today, act } = useApp(), view = dayView(state, day), { status, score } = view.result;
  const locked = A.isLocked(state, day), done = state.days[day]?.done ?? {}, mull = status === 'mulligan', free = A.mulligansLeft(state, day);
  const [note, setNote] = useState(view.note);
  const set = (id, v) => act((s, t) => A.correct(s, day, id, v, t));

  return html`
    <${Sheet} title=${cap(longDate(day))} onClose=${onClose} size="tall">
      <section class="group done-card">
        ${status === 'played' ? html`<${Slip} hole=${view.hole} score=${score} par=${view.par} />` : html`<span class="tile off big"><${Icon} name=${mull ? 'arrow-clockwise' : 'minus'} size=${26} /></span>`}
        <div><h2>${status === 'played' ? scoreName(score) : STOOD[status][0]}</h2><p class="t-sub dim">${status === 'played' ? dayText(view) : STOOD[status][1]}</p></div>
      </section>
      ${view.planned.length > 0 && html`
        <${Section} title="Slagene" foot=${locked && 'Kortet er levert. Da står det.'}>
          <div class="group">${view.planned.map((id) => {
            const h = state.habits[id], v = done[id]?.v ?? '-';
            return html`<div class="row-wrap edit-stroke"><div class="row"><${Tile} icon=${h.icon} color=${h.color} /><span class="grow">${h.name}</span>${locked && html`<span class="value">${HIT.find((x) => x.value === v).label}</span>`}</div>
              ${!locked && html`<${Segmented} label=${h.name} options=${h.lay ? HIT : HIT.filter((x) => x.value !== 'l')} value=${v} onChange=${(x) => set(id, x)} />`}</div>`;
          })}</div>
        <//>`}
      <${Section} title="Notat">
        <div class="group"><label class="row"><textarea class="field" rows="2" maxlength="240" placeholder="Hva husker du fra dagen?" aria-label="Notat" value=${note}
          onInput=${(e) => setNote(e.currentTarget.value)} onBlur=${() => { if (note.trim() !== view.note) act((s, t) => A.setNote(s, day, note, t)); }}></textarea></label></div>
      <//>
      ${!locked && day < today && (mull || free > 0) && view.planned.length > 0 && html`
        <${Section} foot=${`Mulligan stryker dagen, og hullet spilles på nytt. ${mulligans(free)}`}>
          <div class="group"><${Row} tone="act" title=${mull ? 'Ta tilbake mulliganen' : 'Ta mulligan'} onClick=${() => { tap(); act((s, t) => A.toggleMulligan(s, day, t)); }} /></div><//>`}
    <//>`;
}

// ---------- A hole on the course ----------

export function HoleSheet({ course, info, n, par, day, onClose }) {
  const { state, today, open } = useApp(), view = day ? dayView(state, day) : null;
  return html`
    <${Sheet} title=${`Hull ${n}`} onClose=${onClose}>${(leave) => html`
      <div class="hole-map"><${HoleMap} course=${course} n=${n} par=${par} ratio=${1.08} hazard=${!!view?.hazard} /></div>
      <div class="hole-text"><h2 class="t-1">${info.name}</h2><p class="dim pretty">${info.note}</p></div>
      ${view && html`
        <div class="group">
          <${Row} title=${cap(relDay(day, today))} value=${scoreName(view.result.score)}><${Mark} score=${view.result.score} par=${view.par} size=${28} /><//>
          ${view.strokes.map((s) => {
            const h = s.water ? { icon: 'waves', name: state.waters[s.id].text } : state.habits[s.id];
            return html`<${Row} lead=${html`<${Tile} icon=${h.icon} color=${h.color} bg=${s.water ? WATER.tile : null} />`} title=${h.name} value=${s.v === 'l' ? 'Lagt opp' : null} />`;
          })}
          ${view.note && html`<${Row} title=${view.note} />`}
        </div>
        <${Btn} wide onClick=${() => leave(() => open(DaySheet, { day }))}>${A.isLocked(state, day) ? 'Se dagen' : 'Rett dagen'}<//>`}`}
    <//>`;
}
