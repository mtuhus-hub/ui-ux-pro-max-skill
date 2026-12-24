// The course: its holes, the scorecard, and the other courses.

import { html, useMemo, useState } from '../../vendor/preact.js';
import { word } from '../core/caddie.js';
import { COURSES, courseById } from '../core/courses.js';
import { shortDate } from '../core/dates.js';
import { cardToSign, roundSummary } from '../core/day.js';
import { position } from '../core/score.js';
import { HOLES } from '../core/state.js';
import { cap, plus, toPar } from '../core/words.js';
import { THEMES } from '../scene/themes.js';
import { parOf, Scorecard } from './card.js';
import { DaySheet, HoleSheet } from './day-sheets.js';
import { tap } from './haptics.js';
import { Btn, HoleMap, Mark, Page, Row, Section, Segmented, Sheet, useApp } from './kit.js';

const PARTS = [{ value: 'holes', label: 'Hull' }, { value: 'card', label: 'Kort' }, { value: 'courses', label: 'Baner' }];
let part = 'holes'; // stays where you left it

export function Course() {
  const { state, today, open, sign } = useApp(), at = position(state, today), course = courseById(at.course), [now, set] = useState(part);
  const sum = useMemo(() => roundSummary(state, at.round, today), [state, today]), due = cardToSign(state, today);
  return html`
    <${Page} name="course" title=${now === 'courses' ? 'Baner' : course.name} sub=${now === 'courses' ? `${playedText(state)}` : course.about}>
      <${Segmented} label="Vis" options=${PARTS} value=${now} onChange=${(v) => set((part = v))} />
      ${now === 'holes' && html`<${Holes} course=${course} card=${sum.card} next=${sum.played + 1} />`}
      ${now === 'card' && html`
        <${Scorecard} round=${at.round} onPick=${(c) => { tap(); open(DaySheet, { day: c.key }); }} />
        ${due != null && html`<${Btn} kind="main" wide icon="signature" onClick=${() => sign(due)}>Signer kortet<//>`}
        <p class="t-foot dim legend">Ring er under par, firkant er over. Trykk på et hull for å rette det.</p>`}
      ${now === 'courses' && html`<div class="covers">${COURSES.map((c) => html`<${Cover} course=${c} status=${statusOf(state, c.id, today)} onClick=${() => { tap(); open(CourseSheet, { id: c.id }); }} />`)}</div>`}
    <//>`;
}

export function Holes({ course, card, next }) {
  const { open } = useApp();
  return html`
    <ol class="holes">${course.holes.map((info, i) => {
      const n = i + 1, c = card?.[i], day = c?.key, now = n === next, par = day ? parOf(c) : 4;
      return html`<li><button class=${`hole ${now ? 'now' : ''}`} onClick=${() => { tap(); open(HoleSheet, { course: course.id, info, n, par, day }); }}>
        <span class="hole-pic"><${HoleMap} course=${course.id} n=${n} par=${par} ratio=${0.94} muted=${!day && !now} />${day && html`<span class="hole-mark"><${Mark} score=${c.score} par=${par} size=${31} /></span>`}</span>
        <span class="hole-name"><b class="num">${n}</b> ${info.name}</span>
      </button></li>`;
    })}</ol>`;
}

// ---------- All the courses ----------

const times = (n) => (n === 1 ? 'én gang' : `${word(n)} ganger`);
const roundsOn = (state, id) => state.courses.flatMap((c, round) => (c === id ? [round] : []));

export function statusOf(state, id, today) {
  const now = position(state, today), rounds = roundsOn(state, id);
  if (rounds.includes(now.round)) return `Du er på hull ${now.hole} av ${HOLES}`;
  if (!rounds.length) return 'Ikke spilt';
  const best = Math.min(...rounds.map((r) => roundSummary(state, r, today).score));
  return `Spilt ${times(rounds.length)}, ${rounds.length > 1 ? 'best ' : ''}${plus(best).toLowerCase()}`;
}

function playedText(state) {
  const n = new Set(state.courses.slice(0, -1)).size;
  return n ? `${cap(word(n))} av seks er spilt.` : 'Atten hull på hver. Du velger rekkefølgen.';
}

export const Cover = ({ course, status, chosen, onClick }) => html`
  <button class=${`cover ${chosen ? 'chosen' : ''}`} style=${{ '--ground': THEMES[course.id].map.fairway }} aria-pressed=${chosen} onClick=${onClick}>
    <img src=${`covers/${course.id}.webp`} alt="" loading="lazy" decoding="async" />
    <span class="cover-text"><b>${course.name}</b><span>${status}</span></span>
  </button>`;

export function CourseSheet({ id, onClose }) {
  const { state, today, open } = useApp(), course = courseById(id), rounds = roundsOn(state, id), now = position(state, today).round;
  return html`
    <${Sheet} title=${course.name} size="tall" onClose=${onClose}>
      <div class="cover still" style=${{ '--ground': THEMES[id].map.fairway }}><img src=${`covers/${id}.webp`} alt="" /></div>
      <p class="hole-text pretty">${course.about}</p>
      ${rounds.length > 0 && html`
        <${Section} title="Kort"><div class="group">${rounds.map((round) => {
          const sum = roundSummary(state, round, today);
          return html`<${Row} title=${toPar(sum.score)} sub=${round === now ? `Pågår, ${sum.played} av ${HOLES} hull` : `Ferdig ${shortDate(sum.last)}`} chev onClick=${() => open(CardSheet, { round })} />`;
        })}</div><//>`}
      <${Section} title="Hullene"><${Holes} course=${course} card=${rounds.length ? roundSummary(state, rounds.at(-1), today).card : null} /><//>
    <//>`;
}

export function CardSheet({ round, onClose }) {
  const { open } = useApp();
  return html`<${Sheet} title="Scorekort" onClose=${onClose}><${Scorecard} round=${round} onPick=${(c) => open(DaySheet, { day: c.key })} /><//>`;
}
