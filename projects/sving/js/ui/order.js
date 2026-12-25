// Where the habits are put in order: drag one by its handle, up or down, or into another part of the day.
// Every move is saved when the finger lifts.

import { html, useEffect, useRef, useState } from '../../vendor/preact.js';
import * as A from '../core/actions.js';
import { arrange, drop, step } from '../core/order.js';
import { partsOf } from '../core/schedule.js';
import { SLOTS } from '../core/words.js';
import { bump, tap } from './haptics.js';
import { Icon } from './icons.js';
import { Btn, Sheet, Tile, useApp } from './kit.js';

const EDGE = 64; // this near the top or the bottom of the sheet, the list scrolls along
const at = (y) => ({ transform: `translateY(${y}px)` });
const between = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function OrderSheet({ onClose }) {
  const { state, today, hour, act } = useApp(), list = useRef(null), drag = useRef(null), rows = useRef([]), [held, hold] = useState(null), [said, say] = useState('');
  const bag = partsOf(state), parts = held?.parts ?? bag, { cards, tops, height } = arrange(parts);
  // The rows keep their places in the page and only move on the screen, or the finger would lose hold of the one it carries.
  rows.current = [...rows.current.filter((id) => bag.flat().includes(id)), ...bag.flat().filter((id) => !rows.current.includes(id))];

  useEffect(() => () => cancelAnimationFrame(drag.current?.frame), []);

  const where = (p, id) => { const slot = p.findIndex((ids) => ids.includes(id)), i = p[slot].indexOf(id); return { slot, i, before: p[slot][i + 1] ?? null, text: `nummer ${i + 1} av ${p[slot].length} ${SLOTS[slot].toLowerCase()}` }; };
  const put = (id, next) => {
    const { slot, before, text } = where(next, id);
    act((s, t) => A.moveHabit(s, id, slot, before, today, t, hour));
    say(`${state.habits[id].name}, ${text}`);
  };

  const follow = () => {
    const d = drag.current, y = d.finger - list.current.getBoundingClientRect().top - d.grip, next = drop(d.parts, d.id, y), was = where(d.parts, d.id), now = where(next, d.id);
    if (was.slot !== now.slot || was.i !== now.i) bump(5);
    d.parts = next;
    hold({ id: d.id, y: between(y, 0, arrange(next).height), parts: next });
  };
  const roll = () => {
    const d = drag.current, box = d.body.getBoundingClientRect(), past = Math.max(0, d.finger - box.bottom + EDGE) - Math.max(0, box.top + EDGE - d.finger), was = d.body.scrollTop;
    if (past && Math.abs(d.finger - d.start) > 10) { d.body.scrollTop += between(past / 5, -11, 11); if (d.body.scrollTop !== was) follow(); }
    d.frame = requestAnimationFrame(roll);
  };
  const down = (e, id) => {
    if (e.button || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, parts, pointer: e.pointerId, start: e.clientY, finger: e.clientY, grip: e.clientY - list.current.getBoundingClientRect().top - tops[id], body: list.current.closest('.sheet-body') };
    drag.current.frame = requestAnimationFrame(roll);
    tap();
    hold({ id, y: tops[id], parts });
  };
  const move = (e) => { if (drag.current?.pointer === e.pointerId) { drag.current.finger = e.clientY; follow(); } };
  const end = (e, keep) => {
    const d = drag.current;
    if (d?.pointer !== e.pointerId) return;
    cancelAnimationFrame(d.frame);
    drag.current = null;
    hold(null);
    if (keep) put(d.id, d.parts);
  };
  const key = (e, id) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!by || drag.current) return;
    e.preventDefault();
    put(id, step(parts, id, by));
  };

  return html`
    <${Sheet} title="Rekkefølge" size="tall" left=${() => null} right=${(leave) => html`<${Btn} kind="main" small onClick=${() => leave()}>Ferdig<//>`} onClose=${onClose}>
      <p class="dim pretty order-lead">Dra i strekene. Du kan også flytte en vane til en annen del av dagen.</p>
      <div class="order" ref=${list} style=${{ height: `${height}px` }}>
        ${cards.map((c, slot) => html`<h2 key=${`h${slot}`} style=${at(c.head)}>${SLOTS[slot]}</h2><div key=${`c${slot}`} class="order-card dim" style=${{ ...at(c.top), height: `${c.height}px` }}>${!parts[slot].length && 'Ingen vaner her'}</div>`)}
        ${rows.current.filter((id) => id in tops).map((id) => {
          const h = state.habits[id], mine = held?.id === id, { i, text } = where(parts, id);
          return html`<div key=${id} class=${`order-row ${mine ? 'held' : i ? '' : 'first'}`} style=${at(mine ? held.y : tops[id])}>
            <${Tile} icon=${h.icon} color=${h.color} /><span>${h.name}</span>
            <button type="button" class="grip" aria-label=${`Flytt ${h.name}, ${text}`} aria-keyshortcuts="ArrowUp ArrowDown" onPointerDown=${(e) => down(e, id)} onPointerMove=${move} onPointerUp=${(e) => end(e, true)}
              onPointerCancel=${(e) => end(e)} onLostPointerCapture=${(e) => end(e)} onKeyDown=${(e) => key(e, id)} onContextMenu=${(e) => e.preventDefault()}><${Icon} name="list" size=${22} /></button></div>`;
        })}
      </div>
      <p class="unseen" role="status">${said}</p>
    <//>`;
}
