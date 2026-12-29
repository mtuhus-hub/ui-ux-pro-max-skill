// One habit: how it is going, and the form where it is made or changed.

import { html, useRef, useState } from '../../vendor/preact.js';
import * as A from '../core/actions.js';
import { shortDate, WEEKDAYS } from '../core/dates.js';
import { habitStats, lately, typicalTime } from '../core/stats.js';
import { MAX_IN_BAG } from '../core/state.js';
import { cleanCue, cueText, daysText, lateText } from '../core/words.js';
import { COLORS, freeColor, tile } from './colors.js';
import { bump, tap } from './haptics.js';
import { HABIT_ICONS, Icon } from './icons.js';
import { Btn, reduced, Row, Section, Segmented, Sheet, Switch, Tile, useApp } from './kit.js';
import { useKept } from './platform.js';

const WORDS = { f: 'slått', l: 'lagt opp', '-': 'bom' };

// The last strokes, newest to the right: filled for the whole one, half for the small one, open for a miss.
export const Dots = ({ list, color, size = 11 }) => html`
  <span class="dots" style=${{ '--c': tile(color), '--d': `${size}px` }} role="img" aria-label=${`De siste ${list.length}: ${list.map((r) => WORDS[r.v]).join(', ')}`}>${list.map((r) => html`<i class=${r.v === 'f' ? 'full' : r.v === 'l' ? 'lay' : ''} />`)}</span>`;

export const percent = (x) => (x == null ? '–' : `${Math.round(x * 100)} %`);

export function HabitSheet({ id, onClose }) {
  const { state, today, act, open } = useApp(), h = state.habits[id], done = state.days[today]?.done?.[id];
  const all = habitStats(state, id, today), month = habitStats(state, id, today, 30), last = lately(state, id, today, 28), time = typicalTime(state, id);
  return html`
    <${Sheet} title=${h.name} onClose=${onClose} right=${(leave) => html`<${Btn} small onClick=${() => leave(() => open(HabitEditor, { id }))}>Endre<//>`}>${(leave) => html`
      <section class="habit-head">
        <${Tile} icon=${h.icon} color=${h.color} size=${64} />
        <p class="t-3 balance">${h.full || h.name}</p>
        <p class="dim">${daysText(h.days)}. ${cueText(h)}.</p>
      </section>
      ${h.lay && html`<div class="group"><${Row} title="Legg opp" value=${h.lay} /></div>`}
      <${Section} title="Slagene" foot=${last.length ? 'Fylt er slått, halv er lagt opp, tom er bom. De nyeste ligger til høyre.' : null}>
        <div class="group">
          ${last.length > 0 && html`<div class="row"><${Dots} list=${last} color=${h.color} size=${13} /></div>`}
          <${Row} title="Siste 30 dager" value=${month.planned ? `${month.done} av ${month.planned}` : 'Ikke slått ennå'} />
          <${Row} title="I alt" value=${all.planned ? `${all.done} av ${all.planned}` : `I bagen siden ${shortDate(h.from)}`} />
          ${time && html`<${Row} title="Vanligvis" value=${`rundt ${time}`} />`}
        </div>
      <//>
      ${done && !A.isLocked(state, today) && html`<div class="group"><${Row} tone="bad" title="Angre dagens slag" onClick=${() => { tap(); act((s, t) => A.unstrike(s, today, id, t)); leave(); }} /></div>`}
      ${!h.to && html`
        <${Section} foot="For en pause eller for godt. Det du har slått, blir stående, og dagene den er ute, teller ikke. Den hentes inn igjen nederst i bagen.">
          <div class="group"><${Row} tone="act" title="Ta ut av bagen" onClick=${() => { tap(); act((s, t) => A.archiveHabit(s, id, today, t)); leave(); }} /></div><//>`}`}
    <//>`;
}

// ---------- The form ----------

const PARTS = ['Morgen', 'Dag', 'Kveld'].map((label, value) => ({ label, value }));
const LETTERS = ['M', 'T', 'O', 'T', 'F', 'L', 'S'];

const DayPicker = ({ days, onChange }) => html`
  <div class="daypick" role="group" aria-label="Dager">${LETTERS.map((l, d) => html`<button type="button" aria-label=${WEEKDAYS[d]} aria-pressed=${!!((days >> d) & 1)} onClick=${() => { tap(); onChange(days ^ (1 << d)); }}>${l}</button>`)}</div>`;

const text = (value, change, placeholder, more) => html`<input class="field" type="text" enterkeyhint="done" maxlength="120" ...${more} placeholder=${placeholder} aria-label=${placeholder} value=${value} onInput=${(e) => change(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />`;

let made = 0;
export const newId = () => `h${Date.now().toString(36)}${(made++).toString(36)}`;

// With onSave the habit is handed back instead of going straight in the bag. With now it joins today's
// hole whatever the hour.
export function HabitEditor({ id, idea, now, onSave, onClose }) {
  const { state, today, hour, act } = useApp(), old = id ? state.habits[id] : null;
  const [h, set] = useKept('habit', () => old ?? { id: newId(), name: '', full: '', lay: '', cue: '', time: null, slot: 0, days: 127, icon: 'star', ...idea, color: freeColor(state.habits, idea?.color) });
  const [tried, attempt] = useState(null), name = useRef(null), when = useRef(null); // tried: what stopped the last tap
  const put = (patch) => { attempt(null); set((x) => ({ ...x, ...patch })); };
  const full = A.bagFull(state, h.id), missing = full ? 'bag' : !h.name.trim() ? 'name' : !h.days ? 'days' : null;
  // The button has no room to say what is missing, so it goes there instead.
  const point = () => {
    bump();
    attempt(missing);
    if (missing === 'name') { name.current.focus(); return; }
    document.activeElement?.blur?.();
    (missing === 'bag' ? name : when).current.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
  };
  const save = (leave) => {
    const done = { ...h, name: h.name.trim(), full: h.full.trim(), lay: h.lay.trim(), cue: cleanCue(h.cue), to: null };
    if (onSave) onSave(done); else act((s, t) => { const next = A.saveHabit(s, done, today, t, hour); return now ? A.addToday(next, today, done.id, t) : next; });
    tap();
    leave();
  };
  const wait = !onSave && !now && A.late(state, h, today, hour);

  return html`
    <${Sheet} title=${old ? 'Endre vane' : 'Ny vane'} size="tall" onClose=${onClose}
      right=${(leave) => html`<${Btn} kind="main" small waits=${missing} onClick=${() => (missing ? point() : save(leave))}>${old ? 'Lagre' : 'Legg i bagen'}<//>`}>${(leave) => html`
      <section class="habit-head"><${Tile} icon=${h.icon} color=${h.color} size=${72} />
        <input ref=${name} class="field name" type="text" maxlength="40" enterkeyhint="done" placeholder=${tried === 'name' ? 'Gi vanen et navn' : 'Navn'} aria-label="Navn" aria-invalid=${tried === 'name' ? 'true' : null} value=${h.name} onInput=${(e) => put({ name: e.currentTarget.value })} onKeyDown=${(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        ${full && html`<p class=${`t-sub balance ${tried === 'bag' ? 'stop' : 'dim'}`}>${`Bagen er full. Det er plass til ${MAX_IN_BAG} køller, akkurat som i golf.`}</p>`}
      </section>
      <${Section} foot="Den lille er for dagene som blåser. Så liten at du ikke har noe å skylde på.">
        <div class="group">
          <label class="row two"><span>Slaget</span>${text(h.full, (v) => put({ full: v }), '30 minutter ute')}</label>
          <label class="row two"><span>Legg opp</span>${text(h.lay, (v) => put({ lay: v }), 'Rundt kvartalet')}</label>
        </div>
      <//>
      <${Section} title="Når" foot=${wait ? lateText(wait, h, today) : 'Heng den på noe du gjør uansett. Det virker bedre enn et klokkeslett.'}>
        <div class="group">
          <label class="row two"><span>Etter</span>${text(h.cue, (v) => put({ cue: v }), 'første kaffe', { autocapitalize: 'none' })}</label>
          <div class="row"><${Segmented} label="Tid på dagen" options=${PARTS} value=${h.slot} onChange=${(slot) => put({ slot })} /></div>
          <div class="row"><div class="days" ref=${when}><${DayPicker} days=${h.days} onChange=${(days) => put({ days })} />
            ${!h.days && html`<p class=${`t-foot ${tried === 'days' ? 'stop' : 'dim'}`} role="status">Velg minst én dag.</p>`}</div></div>
          <div class="row"><span class="grow">Fast klokkeslett</span>
            ${h.time && html`<input class="clock num" type="time" aria-label="Klokkeslett" value=${h.time} onInput=${(e) => put({ time: e.currentTarget.value || null })} />`}
            <${Switch} on=${!!h.time} label="Fast klokkeslett" onChange=${(on) => put({ time: on ? ['07:00', '12:00', '20:00'][h.slot] : null })} /></div>
        </div>
      <//>
      <${Section} title="Farge" foot="Fargen er også ballbanen du ser på hullet.">
        <div class="group swatches">${Object.entries(COLORS).map(([c, { name, tile: bg, trace }]) => html`
          <button type="button" aria-label=${name} aria-pressed=${h.color === c} style=${{ '--c': c === 'hvit' ? '#fff' : bg, '--l': trace }} onClick=${() => { tap(); put({ color: c }); }} />`)}</div>
      <//>
      <${Section} title="Symbol">
        <div class="group glyphs">${Object.entries(HABIT_ICONS).map(([name, label]) => html`<button type="button" aria-label=${label} aria-pressed=${h.icon === name} onClick=${() => { tap(); put({ icon: name }); }}><${Icon} name=${name} size=${26} /></button>`)}</div>
      <//>`}
    <//>`;
}
