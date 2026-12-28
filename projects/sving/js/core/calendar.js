// Reminders without push: the habits with a time of day as a calendar file, with an alert on each.
// A phone neither removes an old event nor swaps it for a new one with the same id. So every file has events of its own,
// and they are meant for a calendar of their own, which can be thrown away whole.

import { addDays, weekday } from './dates.js';

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');

// Lines may hold 75 bytes. A continuation starts with a space, and a letter is never cut in two.
function fold(line) {
  const out = [];
  let cur = '', size = 0;
  const bytes = new TextEncoder();
  for (const ch of line) {
    const n = bytes.encode(ch).length;
    if (size + n > 75) { out.push(cur); cur = ' '; size = 1; }
    cur += ch; size += n;
  }
  return [...out, cur].join('\r\n');
}

function event(h, today, now) {
  let day = today;
  while (!((h.days >> weekday(day)) & 1)) day = addDays(day, 1);
  const about = [h.cue && `Etter ${h.cue}`, h.full, h.lay && `Legg opp: ${h.lay}`].filter(Boolean).join('\n');
  return [
    'BEGIN:VEVENT', `UID:${h.id}-${now.toString(36)}@sving`, `DTSTAMP:${new Date(now).toISOString().replace(/\.\d+|[-:]/g, '')}`,
    `DTSTART:${day.replaceAll('-', '')}T${h.time.replace(':', '')}00`, 'DURATION:PT15M',
    `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY.filter((_, d) => (h.days >> d) & 1).join(',')}`,
    `SUMMARY:${esc(h.name)}`, ...(about ? [`DESCRIPTION:${esc(about)}`] : []), 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(h.name)}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT',
  ];
}

export const timed = (state) => Object.values(state.habits).filter((h) => !h.to && h.time);

// What the reminders say, one line for each. It is kept when a file is saved, and tells when the calendar has fallen behind.
export const reminders = (state) => timed(state).map((h) => `${h.id} ${h.time} ${h.days} ${h.name}`).sort().join('\n');
export const behind = ({ settings, habits }) => settings.filed != null && settings.filed !== reminders({ habits });

export function calendarFile(state, today, now) {
  const on = timed(state);
  if (!on.length) return null;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sving//NO', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Sving', ...on.flatMap((h) => event(h, today, now)), 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}
