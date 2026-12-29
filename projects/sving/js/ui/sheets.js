// The sheets that are not about a single day: the morning after, signing, the next course,
// settings and the rules.

import { html, useEffect, useMemo, useRef, useState } from '../../vendor/preact.js';
import * as A from '../core/actions.js';
import { behind, timed } from '../core/calendar.js';
import { COURSES, courseById } from '../core/courses.js';
import { addDays, dateText, dayKey } from '../core/dates.js';
import { cardToSign, dayView, morning, roundSummary } from '../core/day.js';
import { fmtHcp, handicap, parFor, REST_AFTER, scoreName } from '../core/score.js';
import { emptyState, HOLES } from '../core/state.js';
import { bestStroke } from '../core/stats.js';
import { validate } from '../core/sync.js';
import { awayText, backText, bestText, cap, copyText, linkText, savedText, toPar } from '../core/words.js';
import { isSigned, Scorecard, SignaturePad } from './card.js';
import { Cover, statusOf } from './course.js';
import { WINDS } from './day-sheets.js';
import { double, tap } from './haptics.js';
import { Icon } from './icons.js';
import { Btn, HandicapWheel, Rolling, Row, Section, Segmented, Sheet, Slip, Switch, Tile, useApp } from './kit.js';
import { pickFile, saveCopy } from './platform.js';
import { RemindersSheet } from './reminders.js';
import { clap, wakeSound } from './sound.js';

// ---------- The morning after ----------

// seen: the day the app was last looked at. The report is worked out again if more of yesterday comes in from the widget.
export function MorningSheet({ seen, onward, onClose }) {
  const { state, today, act } = useApp(), report = useRef(null), card = cardToSign(state, today);
  // Once the empty days are closed they are no longer in the report. It stands as it was, so that they can be opened again.
  const shut = !!report.current && A.daysClosed(state, report.current.from, today);
  if (!shut) report.current = morning(state, today, seen) ?? report.current;
  const { played, hole, before, away, idle, from } = report.current, after = shut ? handicap(state, today) : report.current.after, day = played && state.days[played.key];
  const best = played && bestText(bestStroke(state, played.key), state), moved = after - before, wind = state.days[today]?.wind ?? null, nth = Object.keys(state.days).length;
  const plan = state.days[today]?.plan?.length > 0, back = away > 1 && backText(state.settings.why);
  return html`
    <${Sheet} title=${away ? 'Velkommen ut igjen' : 'God morgen'} onClose=${() => { onClose(); onward(); }}>${(leave) => html`
      ${back && html`<h2 class="t-1 balance welcome">${back}</h2>`}
      ${played && !back && html`
        <section class="morning-top"><${Slip} hole=${hole} score=${played.score} par=${parFor(played.planned)} />
          <h2 class="t-1">${scoreName(played.score)} på hull ${hole}</h2>${best && html`<p class="dim balance">${best.name === 'Over vannet' ? best.why : `${best.name}. ${best.why}`}</p>`}</section>`}
      <section class="group morning-hcp"><p class="dim">Handicap</p><p class="hcp-now"><${Rolling} from=${before} to=${after} format=${fmtHcp} /></p>
        <p class="dim balance">${away ? awayText({ away, before: idle, after }) : moved < 0 ? `Ned ${fmtHcp(-moved)} siden sist.` : moved > 0 ? `Opp ${fmtHcp(moved)}. Den tåler det.` : 'Uendret. Bufferen tok den.'}</p></section>
      ${away > REST_AFTER && html`<${Section} foot="For ferie og sykdom. Da teller de ikke, verken i handicapet eller i tallene for hver vane.">
        <div class="group"><div class="row"><span class="grow">Steng disse dagene</span><${Switch} label="Steng disse dagene" on=${shut} onChange=${(on) => { tap(); act((s, t) => A.closeDays(s, from, on ? today : null, t)); }} /></div></div><//>`}
      ${day?.note && html`<div class="group"><${Row} title=${`«${day.note}»`} /></div>`}
      ${nth >= 4 && plan && html`<${Section} title="Hvordan er det ute i dag?"><${Segmented} label="Vind" options=${WINDS.map((w, value) => ({ value, label: w.name }))} value=${wind} onChange=${(v) => act((s, t) => A.setWind(s, today, v, t))} /><//>`}
      <${Btn} kind="main" wide icon=${card != null ? 'signature' : null} onClick=${() => { wakeSound(); tap(); leave(); }}>${card != null ? 'Signer kortet' : 'Til dagens hull'}<//>`}
    <//>`;
}

// ---------- Signing, and where to play next ----------

export function SignSheet({ round, done, onClose }) {
  const { state, today, act } = useApp(), sum = useMemo(() => roundSummary(state, round, today), [state, round, today]), [ink, setInk] = useState([]);
  const under = sum.score <= 0;
  const sign = (leave) => { act((s, t) => A.signCard(s, round, ink, sum.last, t)); double(); clap(under ? 12 : 7); leave(); };
  return html`
    <${Sheet} title="Signer kortet" size="tall" onClose=${() => { onClose(); done(); }}
      right=${(leave) => html`<${Btn} kind="main" small disabled=${!isSigned(ink)} onClick=${() => sign(leave)}>Lever<//>`}>
      <section class="sign-top"><h2 class="t-1">${toPar(sum.score)}</h2><p class="dim balance">${`Atten hull på ${courseById(state.courses[round]).name}. Handicapet gikk fra ${fmtHcp(sum.from)} til ${fmtHcp(sum.to)}${sum.live ? ' med dagens hull regnet inn' : ''}.`}</p></section>
      <${Scorecard} round=${round} />
      <${Section} foot="Når kortet er levert, står det. Vil du rette noe, gjør du det først.">
        <${SignaturePad} strokes=${ink} onChange=${setInk} />
      <//>
    <//>`;
}

export function NextCourse({ round, done, onClose }) {
  const { state, today, act } = useApp(), seen = (c) => state.courses.includes(c.id), [id, pick] = useState(null);
  const list = [...COURSES].sort((a, b) => seen(a) - seen(b));
  return html`
    <${Sheet} title="Hvor vil du spille?" size="tall" firm onClose=${() => { onClose(); done?.(); }}>${(leave) => html`
      <div class="covers">${list.map((c) => html`<${Cover} course=${c} status=${seen(c) ? statusOf(state, c.id, today) : c.about} chosen=${id === c.id} onClick=${() => { tap(); pick(c.id); }} />`)}</div>
      <div class="stay"><${Btn} kind="main" wide disabled=${!id} onClick=${() => { double(); act((s) => A.chooseCourse(s, round, id)); leave(); }}>${id ? `Spill ${courseById(id).name}` : 'Velg en bane'}<//></div>`}
    <//>`;
}

// ---------- Settings ----------

export function HandicapSheet({ onClose }) {
  const { state, act } = useApp(), [h, set] = useState(state.settings.golf ?? 180);
  return html`
    <${Sheet} title="Golfhandicap" size="low" onClose=${onClose} right=${(leave) => html`<${Btn} kind="main" small onClick=${() => { act((s, t) => A.setSettings(s, { golf: h }, t)); leave(); }}>Lagre<//>`}>${(leave) => html`
      <${HandicapWheel} value=${h} onChange=${set} />
      ${state.settings.golf != null && html`<div class="group"><${Row} tone="bad" title="Fjern" onClick=${() => { act((s, t) => A.setSettings(s, { golf: null }, t)); leave(); }} /></div>`}`}
    <//>`;
}

const LOOKS = [{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Lyst' }, { value: 'dark', label: 'Mørkt' }];

export function SettingsSheet({ onClose }) {
  const { state, store, today, act, open, inViewer, slow, lost } = useApp(), s = state.settings, [said, say] = useState(null), shut = A.closedSince(state, today);
  const put = (patch) => act((x, t) => A.setSettings(x, patch, t));
  const save = async (file) => { try { if (await file) say('Filen er lagret.'); } catch { say('Fikk ikke lagret filen her. Prøv i en nettleser.'); } };
  const load = async () => {
    const text = await pickFile('.json,application/json');
    if (text == null) return;
    let next = null;
    try { next = validate(JSON.parse(text)); } catch { /* not JSON */ }
    if (next) open(RestoreSheet, { next }); else say('Dette er ikke en sikkerhetskopi fra Sving.');
  };
  const filed = s.filed != null, reminds = filed || timed(state).length > 0;
  return html`
    <${Sheet} title="Innstillinger" size="tall" onClose=${onClose}>
      <div class="group">
        <${Row} lead=${html`<${Tile} icon="golf" color="mint" />`} title="Golfhandicap" value=${s.golf == null ? 'Ikke lagt inn' : fmtHcp(s.golf)} chev onClick=${() => open(HandicapSheet)} />
        <${Row} lead=${html`<${Tile} icon="book-open-text" color="bla" />`} title="Reglene" chev onClick=${() => open(RulesSheet)} />
      </div>
      <${Section} title="Følelsen">
        <div class="group">
          <div class="row"><span class="grow">Lyd</span><${Switch} label="Lyd" on=${s.sound} onChange=${(sound) => put({ sound })} /></div>
          <div class="row"><span class="grow">Vibrasjon</span><${Switch} label="Vibrasjon" on=${s.haptics} onChange=${(haptics) => put({ haptics })} /></div>
          <div class="row"><${Segmented} label="Utseende" options=${LOOKS} value=${s.look} onChange=${(look) => put({ look })} /></div>
        </div>
      <//>
      <${Section} title="Dagen" foot="Et slag etter midnatt hører til kvelden før, helt til dagen snur.">
        <div class="group"><label class="row"><span class="grow">Ny dag begynner</span>
          <span class="select"><select value=${s.dayStart} onChange=${(e) => put({ dayStart: +e.currentTarget.value })}>${[0, 1, 2, 3, 4, 5, 6].map((n) => html`<option value=${n}>${`kl. 0${n}`}</option>`)}</select><${Icon} name="caret-down" size=${14} /></span></label></div>
      <//>
      <${Section} title="Påminnelser" foot=${reminds ? 'Vaner med fast klokkeslett får varsel fra kalenderen på telefonen.' : 'Gi en vane et fast klokkeslett, så kan du legge den i kalenderen med varsel.'}>
        <div class="group"><${Row} lead=${html`<${Tile} icon="calendar-plus" color="rod" />`} title=${filed ? 'Bytt ut i kalenderen' : 'Legg i kalenderen'} sub=${behind(state) ? 'Vanene er endret siden sist.' : null} chev disabled=${!reminds} onClick=${() => open(RemindersSheet)} /></div>
      <//>
      <${Section} title="Pause" foot=${shut ? `${dayView(state, today).complete ? 'Stengt fra i morgen. ' : ''}Handicapet står stille til du åpner.` : 'For ferie og sykdom. Handicapet står stille, og hullet venter.'}>
        <div class="group"><${Row} lead=${html`<${Tile} icon=${shut ? 'play' : 'pause'} color="oransje" />`} title=${shut ? 'Åpne banen' : 'Steng banen'} onClick=${() => { tap(); act((x, t) => (shut ? A.openCourse(x, today, t) : A.closeCourse(x, today, t))); }} /></div>
      <//>
      <${Shared} />
      <${Section} title="Dataene dine" foot=${said ?? savedText({ viewer: inViewer, status: store.status, held: store.held, slow, lost })}>
        <div class="group">
          <${Row} title="Last ned sikkerhetskopi" onClick=${() => save(saveCopy(state, today))}><${Icon} name="download-simple" size=${20} style=${{ opacity: 0.5 }} /><//>
          <${Row} title="Hent sikkerhetskopi" onClick=${load}><${Icon} name="export" size=${20} style=${{ opacity: 0.5 }} /><//>
          ${store.spare && html`<${Row} title="Det som lå her før" sub=${`${cap(copyText(store.spare.state))}. Byttet ut ${dateText(dayKey(store.spare.at))}.`} chev onClick=${() => open(SpareSheet)} />`}
          <${Row} tone="bad" title="Begynn på nytt" onClick=${() => open(ResetSheet)} />
        </div>
      <//>
    <//>`;
}

// The sheet that is shared with the widget. Until there is one, there is nothing to choose.
function Shared() {
  const { store, link } = useApp(), [view, set] = useState(link.view);
  useEffect(() => link.subscribe(set), []);
  if (!store.link) return null;
  return html`
    <${Section} title="Widget" foot=${linkText(view)}><div class="group">
      <div class="row"><span class="grow">Del med widgeten</span><${Switch} label="Del med widgeten" on=${!store.link.off} onChange=${(on) => store.share({ off: !on })} /></div>
      ${view.fault && html`<${Row} tone="act" title=${view.busy ? 'Prøver …' : 'Prøv igjen'} disabled=${view.busy} onClick=${() => { tap(); link.retry(); }} />`}
    </div><//>`;
}

// more: a last line under the choice, given leave.
const Sure = ({ title, text, yes, tone, more, onYes, onClose }) => html`
  <${Sheet} title=${title} size="low" onClose=${onClose}>${(leave) => html`
    <p class="dim balance sure">${text}</p><div class="pair"><${Btn} wide onClick=${() => leave()}>Avbryt<//><${Btn} kind=${`main ${tone ?? ''}`} wide onClick=${() => { tap(); leave(onYes); }}>${yes}<//></div>${more?.(leave)}`}<//>`;

// Whether what is here now can be fetched back once it is replaced.
const regret = (store) => (store.spares ? 'Angrer du, kan det gamle hentes tilbake i en måned.' : 'Det gamle kan ikke hentes tilbake, for ingenting blir lagret her. Last ned en kopi først.');

export function RestoreSheet({ next, onClose }) {
  const { store, closeAll } = useApp();
  return html`<${Sure} title="Hent sikkerhetskopi" yes="Hent inn" text=${`Kopien har ${copyText(next)}.${store.known ? ` Den tar plassen til det som ligger her nå. ${regret(store)}` : ''}`} onClose=${onClose} onYes=${() => { closeAll(); store.replace(next); }} />`;
}

export function ResetSheet({ onClose }) {
  const { store, today, closeAll } = useApp();
  return html`<${Sure} title="Begynn på nytt" yes="Slett alt" tone="bad" text=${`Vaner, kort og handicap slettes på alle enhetene dine. ${regret(store)}`} onClose=${onClose} onYes=${() => { closeAll(); store.replace(emptyState(today)); }} />`;
}

// What was here before the last copy was fetched, or before everything was started over. It trades places with what is here now.
export function SpareSheet({ onClose }) {
  const { store, closeAll } = useApp(), [{ at, state: old }] = useState(store.spare), day = dayKey(at);
  return html`<${Sure} title="Det som lå her før" yes="Hent tilbake" onClose=${onClose} onYes=${() => { closeAll(); store.back(); }}
    text=${`${cap(copyText(old))}, slik det var ${dateText(day)}. ${store.known ? 'Det bytter plass med det som ligger her nå.' : `Det ligger her til ${dateText(addDays(day, 30))}.`}`}
    more=${(leave) => html`<button class="link stop" onClick=${() => { tap(); leave(store.forget); }}>Slett det nå</button>`} />`;
}

// ---------- The rules ----------

const RULES = [
  ['Dagen er et hull', 'Hver vane er ett slag. Du velger selv hvilke dager den skal slås. Slår du alle, er det par.'],
  ['Har du det travelt', 'Et trykk på ringen til høyre i raden fører slaget med det samme. Et trykk til tar det tilbake.'],
  ['Hullet venter', 'Får du ikke spilt en dag, står hullet der til neste gang. Du hopper aldri over noe.'],
  ['Legg opp', 'Den lille versjonen teller som gjort. Det er den som holder deg i spill når dagen blåser.'],
  ['Vannhinderet', 'Den ene tingen du helst vil utsette. Kommer du over, får du ett slag i pluss. Lar du være, koster det ingenting.'],
  ['Handicapet', `Alle starter på 54. Par eller bedre tar det ned, mye i starten og lite når du blir god. Ett eller to bom er innenfor bufferen. Flere, eller en tom dag, gir 0,1 opp. Etter tre tomme dager står det stille.`],
  ['Tallene for hver vane', 'Handicapet tilgir et langt fravær. Det gjør ikke disse. Hver dag vanen sto på planen, teller, bortsett fra når banen var stengt.'],
  ['Mulligan', 'To på hver bane. Dagen strykes, og hullet spilles på nytt.'],
  ['Kortet', `Etter ${HOLES} hull signerer du og velger neste bane. Et levert kort kan ikke rettes.`],
  ['Rent treff', 'Slipp ballen akkurat når ringen lukkes: tre deler opp, én ned. Det er bare for moro. Gjort er gjort.'],
];

export const RulesSheet = ({ onClose }) => html`
  <${Sheet} title="Reglene" size="tall" onClose=${onClose}><div class="group rules">${RULES.map(([title, text]) => html`<div class="row"><span class="grow"><b>${title}</b><span class="dim pretty">${text}</span></span></div>`)}</div><//>`;
