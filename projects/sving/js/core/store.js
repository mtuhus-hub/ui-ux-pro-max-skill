// Holds the state. Every change is kept on this device at once, and copied to the cloud when
// there is one. The cloud can be slow, absent or ahead: nothing is written to it before it has
// answered, and what it holds is merged with what is here, never the other way around.

import { emptyState, VERSION } from './state.js';
import { fromDocs, merge, toDocs, validate } from './sync.js';

// The same content always gives the same text, whatever order the keys come in.
const canon = (x) =>
  Array.isArray(x) ? `[${x.map(canon)}]`
    : x && typeof x === 'object' ? `{${Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(x[k])}`)}}`
      : JSON.stringify(x ?? null);

const FINAL = ['revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'invalid_argument', 'quota_exceeded'];
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const begun = (s) => Object.keys(s.habits).length > 0;
const SHEET = /^[\w-]{20,}$/;
// What was here before everything was replaced lies beside the rest for a month, so that a wrong file or a hasty start over
// can be taken back. It is one document, so there is never half of one, and a document holds 256 KiB.
const BEFORE = 'before', MONTH = 30 * 864e5, ROOM = 25e4;
const fits = (x) => new TextEncoder().encode(JSON.stringify(x)).length < ROOM;

// local: { read(name), write(text, name) }, where no name is the state itself. wait: how long changes gather before they are sent.
export function createStore({ local, today, wait = 700, retry = 3000 }) {
  const listeners = new Set();
  // link: the sheet that is shared with the widget, { sheet, off, t }. It is about the account and not about the game,
  // so it lies in a document of its own. It outlives starting over, and is in no backup.
  // held: this device took the last change.
  // spare: what was here before, { at, state }. Without a state it says that there was one, and that it is gone.
  let state = null, cloud = null, status = 'local', link = null, held = true, spare = null;
  const read = (name) => { try { return JSON.parse(local.read(name)); } catch { return null; } };
  state = validate(read()) ?? emptyState(today);

  const tell = () => { for (const fn of listeners) fn(state); };
  const mark = (s) => { if (s !== status) { status = s; tell(); } };

  // Storage can be shut or full. That is worth knowing before the first stroke, not after it.
  const write = (x, name) => { try { local.write(JSON.stringify(x), name); return true; } catch { return false; } };
  if (begun(state)) held = write(state);

  function keep(next) {
    state = next;
    held = write(state);
    tell();
  }

  // One that is laid now is newer than all the others.
  const later = () => Math.max(Date.now(), (spare?.at ?? 0) + 1);

  // The newest one counts, wherever it comes from. One that has lain its month is taken away.
  function lay(at, old) {
    if (!(at > (spare?.at ?? 0))) return;
    spare = old && Date.now() - at > MONTH ? { at: at + 1, state: null } : { at, state: old };
    write(spare, BEFORE);
  }
  const old = read(BEFORE);
  lay(old?.at, validate(old?.state));

  function set(next) {
    if (next === state) return;
    keep(next);
    queue();
  }

  // Takes the place of everything that is here, and wins over every copy that exists.
  // The reminders lie in the phone's calendar no matter what is replaced here, so what is known of them goes along.
  const swap = (next) => set({ ...next, settings: { ...next.settings, filed: state.settings.filed ?? next.settings.filed }, gen: Math.max(Date.now(), state.gen + 1) });

  // ---------- The cloud ----------

  // The first document that differs from what the cloud holds: what was here before, then main, then the rest.
  function pending(c) {
    const docs = spare?.at > c.before ? { [BEFORE]: fits(spare) ? spare : { at: spare.at, state: null } } : {};
    if (begun(state) || Object.keys(c.there).some((id) => id !== 'link')) Object.assign(docs, toDocs(state));
    if (link) docs.link = link;
    for (const id of Object.keys(c.there)) if (id.startsWith('days-') && !docs[id]) docs[id] = { gen: state.gen, days: {} };
    for (const [id, doc] of Object.entries(docs)) {
      const text = canon(doc);
      if (text !== c.there[id]) return { id, doc, text };
    }
    return null;
  }

  function queue() {
    if (cloud?.sure && !cloud.busy) cloud.timer ??= setTimeout(send, wait, cloud);
  }

  async function send(c) {
    clearTimeout(c.timer);
    c.timer = null;
    if (c.busy || !c.sure) return;
    c.busy = true;
    let tries = 0;
    for (let next; cloud === c && !c.behind && (next = pending(c)); ) {
      mark('syncing');
      try {
        await c.collection.doc(next.id).set(next.doc);
        c.there[next.id] = next.text;
        tries = 0;
      } catch (e) {
        if (FINAL.includes(e?.code)) return leave(c);
        await pause(retry * Math.min(16, 2 ** tries++) * (0.75 + Math.random() / 2));
      }
    }
    c.busy = false;
    if (cloud === c) mark('synced');
  }

  function leave(c) {
    c.off?.();
    if (cloud === c) { cloud = null; mark('local'); }
  }

  // Resolves once the cloud has answered: true if there is anything to go on with.
  function connect(collection) {
    return new Promise((ready) => {
      const c = (cloud = { collection, there: {}, before: 0, sure: false, busy: false, behind: false, timer: null });
      mark('syncing');
      const next = (snap) => {
        if (cloud !== c) return;
        const docs = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
        const whole = fromDocs(docs), theirs = whole && validate(whole);
        // Another device is in the middle of starting over, or runs a newer version of the app than this one: leave it be.
        c.behind = !theirs && Object.values(docs).some((d) => d.gen > state.gen || d.v > VERSION);
        if (theirs) {
          const both = merge(state, theirs);
          if (canon(both) !== canon(state)) keep(both);
        }
        if (snap.metadata.fromCache) return;
        c.there = Object.fromEntries(Object.entries(docs).map(([id, d]) => [id, canon(d)]));
        c.sure = true;
        c.before = docs[BEFORE]?.at ?? 0;
        if (c.before > (spare?.at ?? 0)) { lay(c.before, validate(docs[BEFORE].state)); tell(); }
        if ((docs.link?.t ?? 0) > (link?.t ?? 0)) { link = docs.link; tell(); }
        if (!c.busy && !pending(c)) mark('synced');
        queue();
        ready(begun(state));
      };
      c.off = collection.onSnapshot(next, () => { leave(c); ready(begun(state)); });
    });
  }

  return {
    get: () => state,
    get known() { return begun(state); },
    get status() { return status; },
    get held() { return held; },
    // The last change is nowhere but on the page: this device would not take it, and the cloud does not have it yet.
    get loose() { return !held && !(cloud?.sure && !pending(cloud)); },
    // The sheet, once the cloud has told which one it is.
    get link() { return SHEET.test(link?.sheet) && typeof link.sheet === 'string' ? { sheet: link.sheet, off: link.off === true } : null; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    set,
    update: (fn) => set(fn(state)),
    // Starting over, or a backup from a file.
    replace(next) {
      if (begun(state)) lay(later(), state);
      swap(next);
    },
    // What was here before, { at, state }, for as long as it can be fetched back.
    get spare() { return spare?.state ? spare : null; },
    // Whether there is anywhere to lay what is here now, if it is replaced.
    get spares() { return held || !!(cloud?.sure && fits(state)); },
    // It trades places with what is here now.
    back() {
      const old = spare?.state;
      if (!old) return;
      lay(later(), begun(state) ? state : null);
      swap(old);
    },
    forget() { lay(later(), null); tell(); queue(); },
    share(patch, t = Date.now()) { link = { ...link, ...patch, t: Math.max(t, (link?.t ?? 0) + 1) }; tell(); queue(); },
    connect,
    // The page is about to be put away.
    flush() {
      if (!held && write(state)) { held = true; tell(); }
      if (cloud) send(cloud);
    },
  };
}
