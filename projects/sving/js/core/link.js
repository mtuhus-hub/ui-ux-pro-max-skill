// Keeps Sving and the widget in step through the sheet they share. It reads when the page is opened or comes into
// view again, and every minute while it stays there. It writes its own row a moment after something in it has changed.

import { dayKey } from './dates.js';
import { BOTH, NAMES, ourRow, OURS, read, takeIn } from './rows.js';

// After one of these, asking again would only put a question in front of the player, or could never help.
// So it waits until somebody asks it to try.
const NO = ['consent_required', 'not_granted', 'approval_required', 'absent', 'blocked_by_policy', 'not_in_manifest', 'capability_disabled', 'capability_removed', 'user_changed', 'held_export'];

// call(tool, input): asks the connector, and rejects with a code. every: how long between each time it reads.
export function createLink({ store, call, wait = 1500, every = 60000, now = Date.now }) {
  const listeners = new Set(), fresh = [];
  let id = null, awake = false, minute = null, soon = null, line = Promise.resolve(), reading = line;
  let there = null; // our row as it stands in the sheet, once the sheet has been read
  let sent = null; // our row when the sheet and this page last agreed
  let wrong = { read: null, write: null };
  let view = { on: false, busy: false, at: null, last: null, fault: null };

  const today = () => dayKey(new Date(now()), store.get().settings.dayStart);

  // What was wrong stands until it is known whether it still is.
  function show(patch) {
    const side = wrong.read ? 'read' : 'write';
    view = { ...view, ...patch };
    if (!view.busy) view.fault = wrong[side] && { code: wrong[side], writing: side === 'write' };
    for (const fn of listeners) fn(view);
  }

  // One call at a time, in the order they were asked for.
  const step = (work) => (line = line.then(async () => {
    if (!id || NO.includes(wrong.read)) return;
    show({ busy: true });
    try { await work(); } catch (e) { if (!e?.gone) wrong = { ...wrong, [e?.side ?? 'read']: e?.code ?? 'unknown' }; }
    show({ busy: false });
  }));

  async function ask(side, tool, input) {
    const sheet = id;
    let answer = null, no = null;
    try { answer = await call(tool, { spreadsheetId: sheet, ...input }); } catch (e) { no = { side, code: e?.code ?? 'unknown' }; }
    if (sheet !== id) throw { gone: true }; // switched off, or another sheet, while it waited
    if (no) throw no;
    return answer;
  }

  // Reads, and then writes if our row is not as it should be.
  // anew: the page has been away, so the row is put right even if it was another device that wrote it last.
  function look(anew) {
    reading = step(async () => {
      there = null;
      const rows = read(await ask('read', 'get_values', { range: BOTH })), got = takeIn(store.get(), rows.theirs, today(), now());
      there = rows.ours;
      wrong = { ...wrong, read: null };
      fresh.push(...got.fresh);
      show({ at: now(), last: got.last });
      store.set(got.state);
      if (anew) sent = null;
    });
    return step(push);
  }

  // Never writes in a sheet it has not seen. When two devices do not agree, only the one where something changes writes.
  async function push() {
    clearTimeout(soon);
    soon = null;
    if (there === null || NO.includes(wrong.write)) return;
    for (let text; (text = ourRow(store.get(), today())) !== sent; sent = text) {
      if (text === there) continue;
      await ask('write', 'update_values', { range: OURS, values: [[NAMES[0], text]] });
      there = text;
    }
    wrong = { ...wrong, write: null };
  }

  function changed() {
    const { sheet = null, off = false } = store.link ?? {}, next = off ? null : sheet;
    if (next !== id) {
      id = next;
      there = sent = null;
      wrong = { read: null, write: null };
      clearTimeout(soon);
      soon = null;
      show({ on: !!id, at: null, last: null });
      if (awake) look(true);
    } else if (id && !soon && ourRow(store.get(), today()) !== sent) soon = setTimeout(step, wait, push);
  }

  store.subscribe(changed);
  changed();

  return {
    get view() { return view; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // The page is in front of somebody. Resolves when both rows are as they should be, or could not be.
    wake() {
      awake = true;
      clearInterval(minute);
      minute = setInterval(() => { if (!view.busy) look(false); }, every);
      return look(true);
    },
    // The page is put away.
    rest() {
      awake = false;
      clearInterval(minute);
      if (soon) step(push);
    },
    look: () => look(false),
    // Resolves when the strokes in the sheet are on the card, or could not be fetched.
    heard: () => reading,
    retry() {
      wrong = { read: null, write: null };
      return look(true);
    },
    // The strokes that have come in since the last time somebody asked.
    take: () => fresh.splice(0),
  };
}
