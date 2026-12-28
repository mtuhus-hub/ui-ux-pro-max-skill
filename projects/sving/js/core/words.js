// The caddie's sentences. Short, dry and to the point.

import { addDays, clock, parse, WEEKDAYS, weekday } from './dates.js';
import { cap, fmtHcp, word } from './score.js';

export { cap };
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} og ${a.at(-1)}`);

export function daysText(mask) {
  const on = WEEKDAYS.filter((_, d) => (mask >> d) & 1), off = WEEKDAYS.filter((_, d) => !((mask >> d) & 1));
  if (!off.length) return 'Hver dag';
  if (!on.length) return 'Ingen dager';
  if (mask === 31) return 'Hverdager';
  if (mask === 96) return 'Helger';
  if (on.length === 1) return `${cap(on[0])}er`;
  if (off.length === 1) return `Alle dager unntatt ${off[0]}`;
  return cap(list(on));
}

export const SLOTS = ['Om morgenen', 'Om dagen', 'Om kvelden'];

export function cueText({ cue, slot, time }) {
  const at = time && `kl. ${time}`;
  if (cue) return `Etter ${cue}${at ? `, ${at}` : ''}`;
  return at ? cap(at) : SLOTS[slot];
}

const AIR = ['stille vær', 'bris', 'kuling'];

// A whole day in one line, for the card.
export function dayText({ planned, result, wind, strokes }) {
  const all = planned.length, n = result.done, hit = n === all ? `Alle ${word(all)} slagene` : `${{ 0: 'Ingen', 1: 'Ett' }[n] ?? cap(word(n))} av ${word(all)} slag`;
  return `${hit}${wind == null ? '' : ` i ${AIR[wind]}`}${strokes.some((s) => s.water) ? ', og over vannet' : ''}.`;
}

// Why a new habit is not on today's hole, and when it is first met.
export function lateText(why, habit, today) {
  let next = addDays(today, 1);
  for (let i = 0; i < 6 && !((habit.days >> weekday(next)) & 1); i++) next = addDays(next, 1);
  const reason = why === 'played' ? 'Dagens hull er spilt' : habit.slot === 0 ? 'Morgenen er over' : 'Det er alt kveld';
  return `${reason}. Den er med fra ${next === addDays(today, 1) ? 'i morgen' : WEEKDAYS[weekday(next)]}.`;
}

export const cleanCue = (s) => s.trim().replace(/^etter\s+/i, '').replace(/\.$/, '');

export const toPar = (n) => (n === 0 ? 'På par' : `${cap(word(Math.abs(n)))} ${n < 0 ? 'under' : 'over'} par`);
// What to say when nothing was missed.
export const verdict = (n) => (n < -1 ? 'Alle i full lengde, og over vannet.' : n < 0 ? 'Du gjorde det du sa, og det du helst ville utsette.' : 'Du gjorde det du sa.');
export const plus = (n) => (n === 0 ? 'Par' : n < 0 ? `−${-n}` : `+${n}`);
export const left = (n) => (n === 1 ? 'Ett slag igjen' : `${cap(word(n))} slag igjen`);
export const fromWidget = (n) => `${n === 1 ? 'Ett' : cap(word(n))} slag fra widgeten`;
export const holesText = (n) => `${n === 1 ? 'Ett' : cap(word(n))} hull spilt.`;
export const mulligans = (n) => `Du har ${n ? word(n) : 'ingen'} igjen på denne banen.`;
export const days = (n) => (n === 1 ? 'én dag' : `${word(n)} dager`);

export function bestText(best, state) {
  if (!best) return null;
  if (best.kind === 'water') {
    const why = best.days === 0 ? `«${best.text}», samme dag som du skrev det opp.`
      : `«${best.text}» hadde ligget foran deg i ${days(best.days)}.`;
    return { name: 'Over vannet', why };
  }
  const why = {
    back: () => (best.misses > 12 ? 'Første gang på lenge.' : `Tilbake etter ${word(best.misses)} bom på rad.`),
    first: () => 'Første gang den sitter.',
    rare: () => `Den har sittet ${best.done} av ${best.planned} ganger. Denne gangen satt den.`,
    wind: () => 'Slått i kuling.',
    pure: () => 'Rent treff.',
    solid: () => 'Gjort er gjort.',
  }[best.kind]();
  return { name: state.habits[best.id].name, why };
}

export function awayText({ away, before, after }) {
  const moved = before === after ? 'Handicapet er uendret.' : `Handicapet gikk fra ${fmtHcp(before)} til ${fmtHcp(after)}.`;
  if (away === 1) return `I går ble hullet stående. ${moved}`;
  return `Banen har stått tom i ${word(away)} dager. ${moved}${before === after ? '' : ' Det er alt.'}`;
}

// What stopped you the last time, answered on the day it matters: when you are back after some empty days.
const BACK = {
  streak: 'Her er det ingen rekke å bryte. Ballen ligger der du la den.',
  boring: 'Det venter et hull du ikke har spilt ferdig.',
  nag: 'Du fikk være i fred. Nå står ballen på tee.',
  empty: 'Det du gjorde før pausen, ligger fortsatt i handicapet.',
};
export const backText = (why) => BACK[why] ?? null;

export const moveText = (now, next) => (now === next ? `Handicapet blir stående på ${fmtHcp(now)}.` : `Handicapet går fra ${fmtHcp(now)} til ${fmtHcp(next)} i morgen tidlig.`);

// What stands between Sving and the sheet it shares with the widget, and what the player can do about it.
const NOT_CONNECTED = 'Google Sheets er ikke koblet til i Claude. Det gjør du under Settings og Connectors.';
const SAID_NO = 'Sving har ikke lov til å bruke Google Sheets. Slå det på under Permissions i menyen øverst, og åpne Sving på nytt.';
const YOURS = {
  needs_reauth: 'Google Sheets må kobles til på nytt i Claude. Det gjør du under Settings og Connectors.',
  server_not_connected: NOT_CONNECTED, server_not_found: NOT_CONNECTED,
  selection_required: 'Du har flere koblinger til Google Sheets. Åpne Sving på nytt, og velg den som eier regnearket.',
  not_in_manifest: SAID_NO, consent_required: SAID_NO, not_granted: SAID_NO, user_changed: SAID_NO,
  approval_required: 'Claude må få ja fra deg før Sving kan bruke regnearket. Trykk Prøv igjen, og velg at det alltid er lov.',
  tool_error: 'Finner ikke regnearket. Det må ligge på den Google-kontoen som er koblet til i Claude.',
  taken: 'Regnearket er i bruk til noe annet, så Sving rører det ikke. Tøm det første arket, og trykk Prøv igjen.',
};
const HERE = 'Her får ikke Sving brukt Google Sheets. Prøv i den nyeste Claude-appen eller på claude.ai.';
const NOBODYS = { absent: HERE, capability_disabled: HERE, capability_removed: HERE, held_export: HERE, blocked_by_policy: HERE };
const WAIT = 'Får ikke svar fra Google akkurat nå. Sving prøver igjen av seg selv.';

export const linkNeedsYou = ({ fault }) => !!fault && Object.hasOwn(YOURS, fault.code);

export function linkText({ on, at, last, fault }) {
  if (!on) return 'Sving og widgeten går hver for seg. Det som står i regnearket, blir liggende.';
  const { code, writing } = fault ?? {}, when = at ? ` Sist hentet kl.\u00a0${clock(at)}.` : '';
  if (code === 'tool_error' && writing) return `Sving får ikke skrive i regnearket. Det må ligge på den Google-kontoen som er koblet til i Claude.${when}`;
  if (fault) return `${YOURS[code] ?? NOBODYS[code] ?? WAIT}${when}`;
  if (!at) return 'Henter fra regnearket …';
  return `Vanene, dagens plan og slagene fra den siste uka ligger i regnearket ditt hos Google.${when}${last ? '' : ' Widgeten har ikke skrevet noe ennå.'}`;
}

// What is in a copy of everything.
export function copyText({ habits, days: all }) {
  const n = Object.keys(habits).length, d = Object.values(all).filter((x) => Object.keys(x.done ?? {}).length).length;
  return `${n} ${n === 1 ? 'vane' : 'vaner'} og ${d ? `${d} ${d === 1 ? 'dag' : 'dager'} med slag` : 'ingen slag'}`;
}

// Neither the device nor the account has what was done last.
const GONE = 'Det du fører nå, er borte når du lukker.';
export const lostText = ({ viewer, status }) =>
  !viewer ? `Nettleseren lar ikke Sving lagre noe her. ${GONE}`
    : status === 'syncing' ? 'Enheten tar ikke imot, og kontoen svarer ikke. La Sving stå åpen til du har nett.'
      : `Enheten tar ikke imot, og Sving når ikke kontoen din. ${GONE}`;

// Where it all is. held: this device took the last change. slow: the account has been waited for, and has not answered.
export function savedText({ viewer, status, held, slow, lost }) {
  if (lost) return `Ikke lagret. ${lostText({ viewer, status })}`;
  if (!viewer) return 'Alt ligger på denne enheten. Ta en kopi av og til.';
  if (status === 'synced') return held ? 'Lagret på kontoen din.' : 'Lagret på kontoen din, men ikke på denne enheten. Uten nett blir ingenting tatt vare på.';
  if (status === 'local') return 'Bare på denne enheten. Sving prøver kontoen igjen neste gang du åpner.';
  return slow && held ? 'Lagret på denne enheten. Kontoen får det når den svarer.' : 'Lagrer …';
}

// Far ahead a day means nothing, so the month will do.
export function around(key, today) {
  const far = parse(key) - parse(today) > 300 * 864e5;
  return `rundt ${parse(key).toLocaleDateString('nb-NO', far ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' })}`;
}
