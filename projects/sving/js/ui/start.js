// The first two minutes. It ends with a ball in the air, not with a tour.

import { html, useEffect, useRef, useState } from '../../vendor/preact.js';
import * as A from '../core/actions.js';
import { dayView } from '../core/day.js';
import { holeOf } from '../core/hole.js';
import { fmtHcp, TOP } from '../core/score.js';
import { emptyState, MAX_IN_BAG } from '../core/state.js';
import { strokeCall } from '../core/swing.js';
import { cleanCue, daysText } from '../core/words.js';
import { SwingBall } from './ball.js';
import { freeColor } from './colors.js';
import { HabitEditor, newId } from './habit.js';
import { tap } from './haptics.js';
import { Icon } from './icons.js';
import { IDEAS } from './ideas.js';
import { Btn, HandicapWheel, Rolling, Row, Section, Segmented, Tile, useApp } from './kit.js';
import { pickFile, useKept } from './platform.js';
import { RestoreSheet, SpareSheet } from './sheets.js';
import { validate } from '../core/sync.js';
import { wakeSound } from './sound.js';

const WHY = [
  ['streak', 'Jeg brøt en rekke', 'Her er det ingen rekke å bryte. Et dårlig hull er ett hull.'],
  ['boring', 'Det ble kjedelig', 'Du får et nytt hull hver dag. 108 før du ser det samme igjen.'],
  ['nag', 'Appen maste', 'Denne maser ikke. Den venter på tee.'],
  ['empty', 'Jeg fikk ingenting igjen', 'Du får et handicap. Det går bare ned når du gjør jobben.'],
];
const PARTS = ['Morgen', 'Dag', 'Kveld'].map((label, value) => ({ label, value }));

export function Start() {
  const { store, today, hour, scene, open } = useApp();
  const [step, go] = useKept('step', 0), [golf, setGolf] = useKept('golf', 180), [plays, setPlays] = useKept('plays', true), [why, setWhy] = useKept('why', null), [own, setOwn] = useKept('own', []), [bag, setBag] = useKept('bag', []), [wrong, setWrong] = useState(false);
  const next = () => { tap(); wakeSound(); go(step + 1); };
  const calm = { ...dayView(emptyState(today), today), total: 3, hazard: false };

  useEffect(() => { scene?.show(calm); }, [scene]);

  const restore = async () => {
    const text = await pickFile('.json,application/json');
    if (text == null) return;
    let next = null;
    try { next = validate(JSON.parse(text)); } catch { /* not JSON */ }
    setWrong(!next);
    if (next) open(RestoreSheet, { next });
  };
  const toggle = (idea) => {
    tap();
    setBag((b) => (b.some((h) => h.name === idea.name) ? b.filter((h) => h.name !== idea.name) : b.length < MAX_IN_BAG ? [...b, { lay: '', time: null, id: newId(), ...idea, color: freeColor(b, idea.color) }] : b));
  };
  const finish = () => store.set(A.begin(store.get(), { golf: plays ? golf : null, why, habits: bag.map((h) => ({ ...h, cue: cleanCue(h.cue) })) }, today, hour, Date.now()));

  const steps = [
    () => html`
      <div class="start-words"><h1>Vaner, ett slag om gangen.</h1><p>Hver dag er et hull. Hver vane er et slag. Handicapet viser hvor god du er til å holde det du lover deg selv.</p></div>
      <${Btn} kind="main" wide onClick=${next}>Slå ut<//><button class="link white" onClick=${restore}>${wrong ? 'Det var ikke en kopi fra Sving. Prøv en annen fil' : 'Jeg har en sikkerhetskopi'}</button>
      ${store.spare && html`<button class="link white" onClick=${() => { tap(); open(SpareSheet); }}>Hent tilbake det jeg hadde</button>`}`,

    () => html`
      <div class="start-panel"><h1 class="t-1">Hva spiller du til?</h1><p class="dim pretty">Golfhandicapet ditt blir målet for det andre.</p>
        <${HandicapWheel} value=${golf} onChange=${(h) => { setGolf(h); setPlays(true); }} />
        <${Btn} kind="main" wide onClick=${() => { setPlays(true); next(); }}>Videre<//><button class="link" onClick=${() => { setPlays(false); next(); }}>Jeg spiller ikke golf</button></div>`,

    () => html`
      <div class="start-words big">
        ${plays && html`<p class="pairline"><span>På banen</span><b class="num">${fmtHcp(golf)}</b></p>`}
        <p class="pairline"><span>${plays ? 'På vaner' : 'Handicap'}</span><b class="num"><${Rolling} from=${plays ? golf : 0} to=${TOP} format=${fmtHcp} delay=${900} ms=${1700} /></b></p>
        <h1>Alle starter på 54. Også du.</h1></div>
      <${Btn} kind="main" wide onClick=${next}>Det gjør vi noe med<//>`,

    () => html`
      <div class="start-panel"><h1 class="t-1 balance">Hva fikk deg til å slutte sist?</h1>
        <div class="group picks" role="radiogroup" aria-label="Hva fikk deg til å slutte sist?">${WHY.map(([id, title, answer]) => html`
          <button class="row" role="radio" aria-checked=${why === id} onClick=${() => { tap(); setWhy(id); }}><span class="grow">${title}${why === id && html`<span class="answer dim pretty">${answer}</span>`}</span>${why === id && html`<${Icon} name="check" size=${20} style=${{ color: 'var(--accent)' }} />`}</button>`)}</div>
        <${Btn} kind="main" wide onClick=${next}>${why ? 'Videre' : 'Hopp over'}<//></div>`,

    () => html`
      <div class="start-panel tall"><h1 class="t-1">Fyll bagen</h1><p class="dim pretty">Tre til fem er en god start. Alle har en liten versjon for dagene som blåser.</p>
        <div class="start-scroll">
          <div class="group"><${Row} tone="act" lead=${html`<span class="tile add"><${Icon} name="plus" size=${20} /></span>`} title="Lag din egen" onClick=${() => open(HabitEditor, { onSave: (h) => { setOwn((o) => [...o, h]); setBag((b) => (b.length < MAX_IN_BAG ? [...b, { ...h, color: freeColor(b, h.color) }] : b)); } })} />
            ${own.map((h) => html`<${Pick} idea=${h} on=${bag.find((b) => b.name === h.name)} full=${bag.length >= MAX_IN_BAG} onClick=${() => toggle(h)} />`)}</div>
          ${IDEAS.map((g) => html`<${Section} title=${g.group}><div class="group">${g.items.map((i) => html`<${Pick} idea=${i} on=${bag.find((b) => b.name === i.name)} full=${bag.length >= MAX_IN_BAG} onClick=${() => toggle(i)} />`)}</div><//>`)}
        </div>
        <${Btn} kind="main" wide disabled=${!bag.length} onClick=${next}>${bag.length ? `Videre med ${bag.length}` : 'Velg minst én'}<//></div>`,

    () => html`
      <div class="start-panel tall"><h1 class="t-1">Når slår du dem?</h1><p class="dim pretty">Heng hver vane på noe du gjør uansett. Det virker bedre enn klokka.</p>
        <div class="start-scroll">${bag.map((h, i) => {
          const put = (patch) => setBag((b) => b.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return html`<div class="group plan"><div class="row"><${Tile} icon=${h.icon} color=${h.color} /><span class="grow">${h.name}<span class="t-sub dim" style="display:block">${daysText(h.days)}</span></span></div>
            <label class="row two"><span>Etter</span><input class="field" type="text" maxlength="120" enterkeyhint="done" placeholder="noe du gjør uansett" aria-label=${`${h.name}, etter`} value=${h.cue} onInput=${(e) => put({ cue: e.currentTarget.value })} onKeyDown=${(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
            <div class="row"><${Segmented} label=${`${h.name}, tid på dagen`} options=${PARTS} value=${h.slot} onChange=${(slot) => put({ slot })} /></div></div>`;
        })}</div>
        <${Btn} kind="main" wide onClick=${next}>Videre<//></div>`,

    () => html`<${Practice} view=${calm} onDone=${finish} />`,
  ];

  return html`
    <div class=${`start step-${step}`}>
      ${step > 0 && step < 6 && html`<button class="round glass on-scene back" aria-label="Tilbake" onClick=${() => { tap(); go(step - 1); }}><${Icon} name="caret-left" size=${20} /></button>`}
      <div class="start-in" key=${step}>${steps[step]()}</div>
    </div>`;
}

const Pick = ({ idea, on, full, onClick }) => html`
  <button class="row pick" aria-pressed=${!!on} disabled=${full && !on} style="--from: 63px" onClick=${onClick}>
    <${Tile} icon=${idea.icon} color=${(on ?? idea).color} /><span class="grow">${idea.name}<span class="t-sub dim" style="display:block">${idea.full}</span></span>
    <span class="ring">${on && html`<${Icon} name="check" size=${15} />`}</span></button>`;

// One ball that does not count.
function Practice({ view, onDone }) {
  const { scene } = useApp(), [call, setCall] = useState(null), [n, again] = useState(0), hole = holeOf(view), busy = useRef(false);
  const swing = async (g) => {
    if (busy.current) return;
    busy.current = true;
    const stroke = { id: 'prove', color: 'hvit', q: g.q };
    await scene?.hit({ ...view, strokes: [stroke] }, stroke, { land: () => setCall(strokeCall(hole, 0, 3, g)) });
    setCall((c) => c ?? strokeCall(hole, 0, 3, g));
    busy.current = false;
  };
  const retry = async () => { tap(); setCall(null); again(n + 1); await scene?.show(view); };
  return html`
    <div class="practice">
      <div class="start-words"><h1>${call ?? 'Ett prøveslag'}</h1><p>${call ? 'Den telte ikke. Fra nå av gjør de det.' : 'Hold ballen inne, og slipp akkurat når ringen lukkes.'}</p></div>
      ${call ? html`<${Btn} kind="main" wide onClick=${() => { tap(); onDone(); }}>Til første tee<//><button class="link white" onClick=${retry}>Prøv igjen</button>`
        : html`<div class="practice-ball"><${SwingBall} key=${n} color="#34a56a" tone="#fff" size=${230} label="Prøveslag. Hold inne, og slipp når ringen lukkes." onStrike=${swing} /></div>`}
    </div>`;
}
