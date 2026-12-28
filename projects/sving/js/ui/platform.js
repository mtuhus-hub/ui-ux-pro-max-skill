// What depends on where the app runs: inside a viewer that offers storage and downloads, as a
// page in a browser, or as an icon on the home screen.

import { useEffect, useRef, useState } from '../../vendor/preact.js';

const use = async (name) => { try { return (await window.claude?.use?.(name)) ?? null; } catch { return null; } };
const downloads = use('downloads');

// The user's own private corner of the storage, when there is one.
export async function connectCloud(store) {
  const [db, user] = await Promise.all([use('db'), use('user')]);
  const id = db && user && (await user.id().catch(() => null));
  return id ? store.connect(db.collection(`data/users/${id}`)) : false;
}

export const inViewer = !!window.claude?.use;

// The sheet that is shared with the widget lies in the player's own Google account, and is reached through their connector.
export async function askSheet(tool, input) {
  const mcp = await use('mcp');
  if (!mcp) throw Object.assign(new Error('No connectors here'), { code: 'absent' });
  return (await mcp.callTool('Google Sheets', tool, input, { cache: false })).payload;
}

// ---------- When a new version arrives ----------

// The viewer then loads the page again under the user's hands. What is written but not saved yet is
// handed from the old page to the new one.
const hot = window.claude?.hot, kept = {};
let left = {};

export const keep = (name, value) => { kept[name] = value; };
export const take = (name) => { const v = left[name]; delete left[name]; return v; };

export function useKept(name, first) {
  const [v, set] = useState(() => take(name) ?? (typeof first === 'function' ? first() : first)), mine = useRef(v);
  keep(name, (mine.current = v));
  useEffect(() => () => { if (kept[name] === mine.current) delete kept[name]; }, []);
  return [v, set];
}

// Starts the app with what the last page left behind, and does not wait forever for it.
export function boot(start) {
  let on = false;
  const go = (data) => { if (on) return; on = true; left = { ...data }; hot?.snapshot?.(() => kept); start(); };
  if (hot?.ready) { hot.ready(go); setTimeout(go, 1500); } else go(hot?.data);
}

// ---------- Links ----------

// The card that came with the link from the widget, if there is one. It is read once, and then the address is clean again.
export function takeCard() {
  const { hash, pathname, search } = location;
  if (hash.startsWith('#kort')) history.replaceState(history.state, '', pathname + search);
  return hash;
}

// ---------- Files ----------

// Resolves to true if the file was handed over, false if the user said no, and throws otherwise.
export async function saveFile(name, text, type) {
  const d = await downloads;
  if (d) {
    try { await d.save({ filename: name, data: text }); return true; } catch (e) { if (e?.code === 'declined') return false; throw e; }
  }
  if (inViewer) throw new Error('unavailable');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

export const saveCopy = (state, today) => saveFile(`sving-${today}.json`, JSON.stringify(state), 'application/json');

// Kept on the page while the picker is open, or an iPhone may forget who asked.
export const pickFile = (accept) => new Promise((done) => {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept, hidden: true });
  const end = (text) => { input.remove(); done(text); };
  input.onchange = async () => end(input.files[0] ? await input.files[0].text() : null);
  input.oncancel = () => end(null);
  document.body.append(input);
  input.click();
});

// ---------- The device ----------

// This device. Storage can be shut in some frames, and then the account has to do.
const spot = (name) => (name ? `sving-${name}` : 'sving');
export const disk = {
  read: (name) => localStorage.getItem(spot(name)),
  write: (text, name) => localStorage.setItem(spot(name), text),
};

export function setLook(look) {
  if (look === 'auto') delete document.documentElement.dataset.look;
  else document.documentElement.dataset.look = look;
}

// Room for the keyboard, and for a frame that reaches further down than the screen.
export function watchFrame() {
  const root = document.documentElement.style, vv = window.visualViewport;
  if (vv) {
    const fit = () => root.setProperty('--vvh', `${Math.round(vv.height)}px`);
    vv.addEventListener('resize', fit);
    fit();
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  new IntersectionObserver(([e]) => {
    const below = e.boundingClientRect.bottom - e.intersectionRect.bottom;
    root.setProperty('--lift', `${e.intersectionRect.height ? Math.max(0, Math.min(120, Math.round(below))) : 0}px`);
  }, { threshold: Array.from({ length: 41 }, (_, i) => i / 40) }).observe(probe);
  document.addEventListener('touchstart', () => {}, { passive: true }); // lets :active work on an iPhone
}

export function useNow() {
  const [now, set] = useState(() => new Date());
  useEffect(() => {
    const update = () => { if (!document.hidden) set(new Date()); };
    const timer = setInterval(update, 30000);
    document.addEventListener('visibilitychange', update);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, []);
  return now;
}
