// Reminders without push: the habits with a time of day as a calendar file, with an alert on each.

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

function event(h, today) {
  let day = today;
  while (!((h.days >> weekday(day)) & 1)) day = addDays(day, 1);
  const about = [h.cue && `Etter ${h.cue}`, h.full, h.lay && `Legg opp: ${h.lay}`].filter(Boolean).join('\n');
  return [
    'BEGIN:VEVENT', `UID:${h.id}@sving`, `DTSTAMP:${today.replaceAll('-', '')}T000000Z`,
    `DTSTART:${day.replaceAll('-', '')}T${h.time.replace(':', '')}00`, 'DURATION:PT15M',
    `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY.filter((_, d) => (h.days >> d) & 1).join(',')}`,
    `SUMMARY:${esc(h.name)}`, ...(about ? [`DESCRIPTION:${esc(about)}`] : []), 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(h.name)}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT',
  ];
}

export function calendarFile(state, today) {
  const timed = Object.values(state.habits).filter((h) => !h.to && h.time);
  if (!timed.length) return null;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sving//NO', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Sving', ...timed.flatMap((h) => event(h, today)), 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}
