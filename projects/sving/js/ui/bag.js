// The bag: every habit, the week they fill, and what else could go in it.

import { html, useState } from '../../vendor/preact.js';
import * as A from '../core/actions.js';
import { behind } from '../core/calendar.js';
import { weekday, WEEKDAYS } from '../core/dates.js';
import { byOrder } from '../core/schedule.js';
import { MAX_IN_BAG } from '../core/state.js';
import { cueText, daysText, SLOTS } from '../core/words.js';
import { tile } from './colors.js';
import { HabitEditor, HabitSheet } from './habit.js';
import { tap } from './haptics.js';
import { Icon } from './icons.js';
import { IDEAS } from './ideas.js';
import { Page, Row, Section, Tile, useApp } from './kit.js';
import { OrderSheet } from './order.js';
import { RemindersSheet } from './reminders.js';
import { SettingsSheet } from './sheets.js';

const LETTERS = ['M', 'T', 'O', 'T', 'F', 'L', 'S'];

export function Bag() {
  const { state, alarm, today, hour, act, open } = useApp(), all = Object.values(state.habits).sort(byOrder), bag = all.filter((h) => !h.to), out = all.filter((h) => h.to);
  const names = new Set(all.map((h) => h.name.toLowerCase()));
  const sort = bag.length > 1 && html`<button class="link" onClick=${() => { tap(); open(OrderSheet); }}>Endre rekkefølge</button>`;
  return html`
    <${Page} name="bag" title="Bag" sub=${`${bag.length} av ${MAX_IN_BAG} køller`} action=${html`<button class="round" aria-label=${alarm ? `Innstillinger. ${alarm}` : 'Innstillinger'} onClick=${() => open(SettingsSheet)}><${Icon} name="gear-six" size=${23} />${alarm && html`<i class="dot" />`}</button>`}>
      <${Week} bag=${bag} today=${today} />
      ${behind(state) && html`<div class="group"><${Row} lead=${html`<${Tile} icon="calendar-plus" color="rod" />`} title="Kalenderen henger etter" sub="Vanene er endret siden sist." chev onClick=${() => open(RemindersSheet)} /></div>`}
      ${SLOTS.map((name, slot) => {
        const part = bag.filter((h) => h.slot === slot);
        return part.length > 0 && html`
          <${Section} title=${name} action=${slot === bag[0].slot && sort}><div class="group">${part.map((h) => html`
            <${Row} lead=${html`<${Tile} icon=${h.icon} color=${h.color} />`} title=${h.name} sub=${`${daysText(h.days)}. ${h.cue || h.time ? `${cueText(h)}.` : ''}`} chev onClick=${() => open(HabitSheet, { id: h.id })} />`)}</div><//>`;
      })}
      <div class="group"><${Row} tone="act" lead=${html`<span class="tile add"><${Icon} name="plus" size=${20} /></span>`} title="Lag en ny vane" onClick=${() => open(HabitEditor)} /></div>
      <${Ideas} names=${names} />
      ${out.length > 0 && html`
        <${Section} title="Ute av bagen"><div class="group">${out.map((h) => html`
          <${Row} lead=${html`<${Tile} icon=${h.icon} color=${h.color} />`} title=${h.name} sub=${daysText(h.days)}>
            <button class="link" onClick=${() => { tap(); if (A.bagFull(state, h.id)) open(HabitEditor, { id: h.id }); else act((s, t) => A.restoreHabit(s, h.id, today, t, hour)); }}>Hent inn</button><//>`)}</div><//>`}
    <//>`;
}

// One pip for each stroke, so a day that asks more than the others is easy to spot. They get thinner when there are many.
function Week({ bag, today }) {
  const now = weekday(today), days = LETTERS.map((_, d) => bag.filter((h) => (h.days >> d) & 1)), most = Math.max(...days.map((on) => on.length));
  return html`
    <section class="group week" aria-label="Slag per ukedag" style=${{ '--pip': `${Math.min(13, 78 / most)}px` }}>${LETTERS.map((l, d) => html`
      <div class=${d === now ? 'now' : ''} role="img" aria-label=${`${WEEKDAYS[d]}: ${days[d].length} slag`}>
        <span class="pips">${days[d].length ? days[d].map((h) => html`<i style=${{ background: tile(h.color) }} />`) : html`<i />`}</span><b>${l}</b></div>`)}</section>`;
}

function Ideas({ names }) {
  const { open } = useApp(), [all, show] = useState(false);
  const free = IDEAS.flatMap((g) => g.items).filter((i) => !names.has(i.name.toLowerCase()));
  if (!free.length) return null;
  return html`
    <${Section} title="Forslag"><div class="group">
      ${(all ? free : free.slice(0, 4)).map((idea) => html`<${Row} lead=${html`<${Tile} icon=${idea.icon} color=${idea.color} />`} title=${idea.name} sub=${idea.full} onClick=${() => { tap(); open(HabitEditor, { idea: { ...idea, time: null } }); }}><${Icon} name="plus" size=${18} style=${{ color: 'var(--accent)' }} /><//>`)}
      ${!all && free.length > 4 && html`<${Row} tone="act" title=${`Vis alle ${free.length}`} onClick=${() => show(true)} />`}
    </div><//>`;
}
