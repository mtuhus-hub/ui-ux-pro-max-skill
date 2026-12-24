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

// local: { read(), write(text) }. wait: how long changes gather before they are sent.
export function createStore({ local, today, wait = 700, retry = 3000 }) {
  const listeners = new Set();
  let state = null, cloud = null, status = 'local';
  try { state = validate(JSON.parse(local.read())); } catch { /* nothing usable here */ }
  state ??= emptyState(today);

  const tell = () => { for (const fn of listeners) fn(state); };
  const mark = (s) => { if (s !== status) { status = s; tell(); } };

  function keep(next) {
    state = next;
    try { local.write(JSON.stringify(state)); } catch { /* storage is shut or full: the cloud still has it */ }
    tell();
  }

  function set(next) {
    if (next === state) return;
    keep(next);
    queue();
  }

  // ---------- The cloud ----------

  // The first document that differs from what the cloud holds, main first.
  function pending(c) {
    if (!begun(state) && !Object.keys(c.there).length) return null;
    const docs = toDocs(state);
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
      const c = (cloud = { collection, there: {}, sure: false, busy: false, behind: false, timer: null });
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
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    set,
    update: (fn) => set(fn(state)),
    // Starting over, or going back to a backup: wins over every copy that exists.
    replace: (next) => set({ ...next, gen: Math.max(Date.now(), state.gen + 1) }),
    connect,
    flush() { if (cloud) send(cloud); },
  };
}
