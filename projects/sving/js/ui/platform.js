// What depends on where the app runs: inside a viewer that offers storage and downloads, as a
// page in a browser, or as an icon on the home screen.

import { useEffect, useState } from '../../vendor/preact.js';

const use = async (name) => { try { return (await window.claude?.use?.(name)) ?? null; } catch { return null; } };
const downloads = use('downloads');

// The user's own private corner of the storage, when there is one.
export async function connectCloud(store) {
  const [db, user] = await Promise.all([use('db'), use('user')]);
  const id = db && user && (await user.id().catch(() => null));
  return id ? store.connect(db.collection(`data/users/${id}`)) : false;
}

export const inViewer = !!window.claude?.use;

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

// Kept on the page while the picker is open, or an iPhone may forget who asked.
export const pickFile = (accept) => new Promise((done) => {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept, hidden: true });
  const end = (text) => { input.remove(); done(text); };
  input.onchange = async () => end(input.files[0] ? await input.files[0].text() : null);
  input.oncancel = () => end(null);
  document.body.append(input);
  input.click();
});

// This device. Storage can be shut in some frames, and then the app simply goes without.
export const disk = {
  read: () => localStorage.getItem('sving'),
  write: (text) => localStorage.setItem('sving', text),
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
