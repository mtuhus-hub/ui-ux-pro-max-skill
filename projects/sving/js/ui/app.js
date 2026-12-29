// The frame around everything: which page, which sheets, and what a new day brings.

import { html, useCallback, useEffect, useMemo, useRef, useState } from '../../vendor/preact.js';
import * as A from '../core/actions.js';
import { courseById } from '../core/courses.js';
import { dayKey } from '../core/dates.js';
import { cardToSign, morning } from '../core/day.js';
import { receive } from '../core/pocket.js';
import { position } from '../core/score.js';
import { linkNeedsYou } from '../core/words.js';
import { Bag } from './bag.js';
import { Course } from './course.js';
import { WaterSheet } from './day-sheets.js';
import { Form } from './form.js';
import { HabitEditor } from './habit.js';
import { setHaptics, tap } from './haptics.js';
import { Icon } from './icons.js';
import { App } from './kit.js';
import { inViewer, keep, setLook, take, takeCard, useKept, useNow } from './platform.js';
import { MorningSheet, NextCourse, SignSheet } from './sheets.js';
import { setSound, wakeSound } from './sound.js';
import { Start } from './start.js';
import { Today } from './today.js';

const TABS = [
  { id: 'today', label: 'I dag', icon: 'golf', page: Today },
  { id: 'course', label: 'Bane', icon: 'flag-pennant', page: Course },
  { id: 'form', label: 'Form', icon: 'chart-line-down', page: Form },
  { id: 'bag', label: 'Bag', icon: 'backpack', page: Bag },
];
// The sheets somebody writes in. They are opened again if a new version of the page arrives meanwhile.
const FORMS = { habit: HabitEditor, water: WaterSheet };
// How long the first page of a new day waits for strokes from the widget.
const PATIENCE = 4000;
// How long the account gets to take what was done before it is called slow.
const MOMENT = 6000;
let count = 0;

// asking: the cloud has not answered yet, so there may be newer days than the ones on this device.
export function Root({ store, link, asking }) {
  const [state, setState] = useState(store.get), [, saved] = useState(''), now = useNow();
  const today = dayKey(now, state.settings.dayStart), hour = now.getHours() + now.getMinutes() / 60;
  const [tab, setTab] = useKept('tab', 'today'), [sheets, setSheets] = useState([]), [scene, setScene] = useState(null);
  const [unlinked, setUnlinked] = useState(false); // the link to the widget has stopped, and only the player can mend it
  const canvas = useRef(null), show = useRef(null), fly = useRef(false), pocket = useRef([]), begun = Object.keys(state.habits).length > 0;

  useEffect(() => store.subscribe((s) => { setState(s); saved([store.status, store.loose, store.spare?.at].join()); }), []);
  useEffect(() => {
    let on = true;
    import('./scene.js').then(({ Scene }) => { if (on) setScene((show.current = new Scene(canvas.current))); });
    return () => { on = false; };
  }, []);

  // lost: neither this device nor the account has what was done last.
  const [slow, setSlow] = useState(false), sending = store.status === 'syncing', lost = !asking && store.loose && (slow || store.status === 'local');
  useEffect(() => {
    if (!sending) { setSlow(false); return; }
    const t = setTimeout(setSlow, MOMENT, true);
    return () => clearTimeout(t);
  }, [sending]);
  const alarm = lost ? 'Det du fører, blir ikke lagret' : unlinked ? 'Widgeten er ikke koblet til' : null;

  const { sound, haptics, look } = state.settings;
  setHaptics(haptics);
  useEffect(() => { setSound(sound); setLook(look); }, [sound, look]);

  const open = useCallback((View, props) => setSheets((all) => [...all, { key: ++count, View, props }]), []);
  const shut = (key) => setSheets((all) => all.filter((s) => s.key !== key));
  const act = useCallback((fn) => store.update((s) => fn(s, Date.now())), []);
  const go = (id) => {
    if (id !== tab) { setTab(id); return; }
    document.querySelector('.page')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  keep('forms', sheets.flatMap(({ View, props }) => { const name = Object.keys(FORMS).find((f) => FORMS[f] === View); return name && !props?.onSave ? [[name, props]] : []; }));
  useEffect(() => { if (begun) for (const [name, props] of take('forms') ?? []) open(FORMS[name], props); }, [begun]);

  // ---------- A new day ----------

  // Where the next hole is, once the last card is handled.
  const onward = () => {
    const s = store.get(), due = cardToSign(s, today), at = position(s, today);
    if (due != null && !s.courses[due + 1]) open(SignSheet, { round: due, done: () => choose(due + 1) });
    else if (!s.courses[at.round]) choose(at.round);
    else { setTab('today'); if (pocket.current.some((x) => x.key === today)) return; if (show.current) show.current.fly(); else fly.current = true; }
  };
  const choose = (round) => { if (!store.get().courses[round]) open(NextCourse, { round, done: () => { fly.current = true; } }); };

  // Strokes ticked off on the widget. They are on the card at once, and the hole plays them when it can.
  // Whoever comes with the link wants to see them. The ones that come through the sheet wait until today is looked at.
  const unpack = () => {
    const { state: next, fresh } = receive(store.get(), takeCard(), today, Date.now());
    if (!fresh.length) return;
    pocket.current.push(...fresh);
    setTab('today');
    store.set(next);
  };
  useEffect(() => link.subscribe((view) => { pocket.current.push(...link.take()); setUnlinked(linkNeedsYou(view)); }), []);

  useEffect(() => {
    if (!begun || asking) return;
    let on = true;
    store.update((s) => A.open(s, today));
    unpack();
    addEventListener('hashchange', unpack);
    const greet = () => {
      if (!on) return;
      const s = store.get(), { seen } = s.settings, report = morning(s, today);
      act((x) => A.markSeen(x, today));
      if (report) open(MorningSheet, { seen, onward });
      else if (seen !== today || !s.courses[position(s, today).round]) onward();
    };
    // The evening's last strokes may lie on the widget, and they belong in the report of the morning.
    if (link.view.on && store.get().settings.seen !== today) Promise.race([link.heard(), new Promise((late) => setTimeout(late, PATIENCE))]).then(greet);
    else greet();
    return () => { on = false; removeEventListener('hashchange', unpack); };
  }, [begun, asking, today]);

  // ---------- The scene ----------

  useEffect(() => { scene?.light(hour); }, [scene, Math.round(hour * 4)]);
  // The words of the start lie over the lower part of the hole, and cover more of it on a short screen. Where there is
  // room for a side, they stand beside it instead.
  useEffect(() => {
    if (!scene) return;
    const clear = () => {
      const side = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--side')) || 0;
      scene.shift(begun ? {} : side ? { aside: side / 2 / innerWidth } : { lift: Math.min(0.4, 0.2 + Math.max(0, 780 - innerHeight) / 1300) });
    };
    clear();
    addEventListener('resize', clear);
    return () => removeEventListener('resize', clear);
  }, [scene, begun]);
  useEffect(() => {
    if (!scene) return;
    const live = () => { scene.live = !document.hidden && !sheets.length && (!begun || tab === 'today'); };
    live();
    document.addEventListener('visibilitychange', live);
    return () => document.removeEventListener('visibilitychange', live);
  }, [scene, tab, sheets.length > 0, begun]);

  const app = {
    state, store, link, alarm, slow, lost, today, hour, scene, tab, open, act, go, inViewer, quiet: !sheets.length,
    closeAll: () => setSheets([]),
    arrive: () => { const f = fly.current; fly.current = false; return f; },
    delivered: () => pocket.current.splice(0),
    sign: (round) => open(SignSheet, { round, done: () => { if (store.get().signed[round]) choose(round + 1); } }),
  };
  const Now = TABS.find((t) => t.id === tab).page, at = useMemo(() => position(state, today), [state, today]), accent = courseById(at.course).accent;

  return html`
    <${App.Provider} value=${app}>
      <div class=${`app ${begun ? '' : 'starting'}`} style=${{ '--accent-l': accent[0], '--accent-d': accent[1] }}>
        <div class="scene" hidden=${begun && tab !== 'today'}><canvas ref=${canvas} aria-hidden="true" /></div>
        ${begun ? html`<${Now} key=${tab} />` : asking ? html`<${Waiting} />` : html`<${Start} />`}
        ${begun && html`<div class="fade" />
          <nav class="tabs glass" role="tablist" aria-label="Sider">
            <span class="thumb" style=${{ transform: `translateX(${TABS.findIndex((t) => t.id === tab) * 100}%)` }} />
            ${TABS.map((t) => html`<button role="tab" aria-selected=${t.id === tab} onClick=${() => { wakeSound(); tap(); go(t.id); }}><${Icon} name=${t.icon} size=${25} />${alarm && t.id === 'bag' && html`<i class="dot" />`}${t.label}</button>`)}
          </nav>`}
        ${sheets.map(({ key, View, props }) => html`<${View} key=${key} ...${props} onClose=${() => shut(key)} />`)}
      </div>
    <//>`;
}

// While the cloud is asked whether this player has been here before.
function Waiting() {
  const [slow, set] = useState(false);
  useEffect(() => { const t = setTimeout(set, 2200, true); return () => clearTimeout(t); }, []);
  return html`<p class=${`waiting ${slow ? 'on' : ''}`} role="status">Henter kortet ditt</p>`;
}
