// Days are plain strings, YYYY-MM-DD, in local time. A day lasts until 04:00 the next morning,
// so a habit done after midnight still counts for the evening it belongs to.

const pad = (n) => String(n).padStart(2, '0');
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Noon, so adding days never lands on the wrong side of a clock change.
export function parse(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function dayKey(date = new Date(), dayStart = 4) {
  const d = new Date(date);
  d.setHours(d.getHours() - dayStart);
  return toKey(d);
}

export function addDays(key, n) {
  const d = parse(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);

// 0 is Monday, 6 is Sunday.
export const weekday = (key) => (parse(key).getDay() + 6) % 7;

export const WEEKDAYS = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];
export const WD_SHORT = ['ma', 'ti', 'on', 'to', 'fr', 'lø', 'sø'];

export const longDate = (key) => parse(key).toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'long' });
export const dateText = (key) => parse(key).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' });
export const shortDate = (key) => parse(key).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' });

export function relDay(key, today) {
  const n = diffDays(key, today);
  if (n === 0) return 'i dag';
  if (n === 1) return 'i går';
  if (n > 1 && n < 7) return WEEKDAYS[weekday(key)];
  return shortDate(key);
}

export const clock = (ms) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
