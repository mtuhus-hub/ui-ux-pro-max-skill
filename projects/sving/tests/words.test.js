import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/core/words.js';
import { START, withHabits } from './helpers.js';

test('dagene leses som man sier dem', () => {
  assert.equal(W.daysText(127), 'Hver dag');
  assert.equal(W.daysText(31), 'Hverdager');
  assert.equal(W.daysText(96), 'Helger');
  assert.equal(W.daysText(1), 'Mandager');
  assert.equal(W.daysText(21), 'Mandag, onsdag og fredag');
  assert.equal(W.daysText(127 & ~4), 'Alle dager unntatt onsdag');
  assert.equal(W.daysText(0), 'Ingen dager');
});

test('når på dagen, helst knyttet til noe du allerede gjør', () => {
  assert.equal(W.cueText({ cue: 'frokost', slot: 0, time: null }), 'Etter frokost');
  assert.equal(W.cueText({ cue: '', slot: 2, time: null }), 'Om kvelden');
  assert.equal(W.cueText({ cue: '', slot: 0, time: '06:45' }), 'Kl. 06:45');
  assert.equal(W.cueText({ cue: 'jobb', slot: 1, time: '16:30' }), 'Etter jobb, kl. 16:30');
});

test('cue lagres uten ordet etter', () => {
  assert.equal(W.cleanCue('  Etter morgenkaffen. '), 'morgenkaffen');
  assert.equal(W.cleanCue('frokost'), 'frokost');
});

test('mot par', () => {
  assert.equal(W.toPar(-1), 'Én under par');
  assert.equal(W.toPar(0), 'På par');
  assert.equal(W.toPar(2), 'To over par');
  assert.equal(W.plus(-2), '−2');
  assert.equal(W.plus(0), 'Par');
  assert.equal(W.plus(3), '+3');
});

test('hvor mange slag som er igjen', () => {
  assert.equal(W.left(3), 'Tre slag igjen');
  assert.equal(W.left(1), 'Ett slag igjen');
});

test('dagens beste slag får en grunn', () => {
  const s = withHabits(2, { a: { name: 'Styrke' } });
  assert.deepEqual(W.bestText({ kind: 'water', text: 'Ringe Ola', days: 3 }, s), { name: 'Over vannet', why: '«Ringe Ola» hadde ligget foran deg i tre dager.' });
  assert.equal(W.bestText({ kind: 'water', text: 'Ringe Ola', days: 0 }, s).why, '«Ringe Ola», samme dag som du skrev det opp.');
  assert.equal(W.bestText({ kind: 'water', text: 'Ringe Ola', days: 1 }, s).why, '«Ringe Ola» hadde ligget foran deg i én dag.');
  assert.deepEqual(W.bestText({ kind: 'back', id: 'a', misses: 4 }, s), { name: 'Styrke', why: 'Tilbake etter fire bom på rad.' });
  assert.equal(W.bestText({ kind: 'back', id: 'a', misses: 12 }, s).why, 'Tilbake etter tolv bom på rad.');
  assert.equal(W.bestText({ kind: 'back', id: 'a', misses: 40 }, s).why, 'Første gang på lenge.', 'så mange trenger ingen å få opplest');
  assert.equal(W.bestText({ kind: 'rare', id: 'a', done: 3, planned: 9 }, s).why, 'Den har sittet 3 av 9 ganger. Denne gangen satt den.');
  assert.equal(W.bestText(null, s), null);
});

test('fravær blir fortalt rett fram', () => {
  assert.equal(W.awayText({ away: 1, before: 410, after: 411 }), 'I går ble hullet stående. Handicapet gikk fra 41,0 til 41,1.');
  assert.equal(W.awayText({ away: 6, before: 410, after: 413 }), 'Banen har stått tom i seks dager. Handicapet gikk fra 41,0 til 41,3. Det er alt.');
  assert.equal(W.awayText({ away: 2, before: 540, after: 540 }), 'Banen har stått tom i to dager. Handicapet er uendret.');
});

test('hva dagen gjør med handicapet', () => {
  assert.equal(W.moveText(413, 403), 'Handicapet går fra 41,3 til 40,3 i morgen tidlig.');
  assert.equal(W.moveText(413, 413), 'Handicapet blir stående på 41,3.');
});

test('en dato midt i en setning', () => {
  assert.equal(W.around('2027-02-14', START), 'rundt 14. februar');
  assert.equal(W.around('2028-02-14', START), 'rundt februar 2028');
});

test('en ferdig dag får en setning som sier hva du gjorde', () => {
  assert.equal(W.verdict(0), 'Du gjorde det du sa.');
  assert.equal(W.verdict(-1), 'Du gjorde det du sa, og det du helst ville utsette.');
  assert.equal(W.verdict(-2), 'Alle i full lengde, og over vannet.');
});

test('en dag i én linje: hvor mye, i hva slags vær, og om vannet ble krysset', () => {
  const view = (done, planned, wind = null, carried = false) => ({ planned: Array(planned).fill('x'), wind, result: { done }, strokes: carried ? [{ water: true }] : [] });
  assert.equal(W.dayText(view(1, 5)), 'Ett av fem slag.');
  assert.equal(W.dayText(view(0, 4)), 'Ingen av fire slag.');
  assert.equal(W.dayText(view(4, 5, 2)), 'Fire av fem slag i kuling.');
  assert.equal(W.dayText(view(3, 3, 0)), 'Alle tre slagene i stille vær.');
  assert.equal(W.dayText(view(5, 5, 1, true)), 'Alle fem slagene i bris, og over vannet.');
});

test('hvor mange mulligan som er igjen, sagt med ord', () => {
  assert.equal(W.mulligans(2), 'Du har to igjen på denne banen.');
  assert.equal(W.mulligans(1), 'Du har én igjen på denne banen.');
  assert.equal(W.mulligans(0), 'Du har ingen igjen på denne banen.');
});

test('den som kommer tilbake, får svar på det som stoppet sist', () => {
  assert.equal(W.backText('streak'), 'Her er det ingen rekke å bryte. Ballen ligger der du la den.');
  assert.equal(W.backText('nag'), 'Du fikk være i fred. Nå står ballen på tee.');
  for (const why of ['streak', 'boring', 'nag', 'empty']) { const t = W.backText(why); assert.match(t, /\.$/); assert.ok(t.length <= 80, t); }
  assert.equal(W.backText(null), null);
  assert.equal(W.backText('noe annet'), null);
});

test('antall hull står riktig i entall og flertall', () => {
  assert.equal(W.holesText(1), 'Ett hull spilt.');
  assert.equal(W.holesText(7), 'Sju hull spilt.');
  assert.equal(W.holesText(40), '40 hull spilt.');
});

test('en vane som må vente, får vite hvorfor og til når', () => {
  const h = { slot: 0, days: 127 }; // START er en mandag
  assert.equal(W.lateText('over', h, START), 'Morgenen er over. Den er med fra i morgen.');
  assert.equal(W.lateText('over', { ...h, slot: 1 }, START), 'Det er alt kveld. Den er med fra i morgen.');
  assert.equal(W.lateText('played', h, START), 'Dagens hull er spilt. Den er med fra i morgen.');
  assert.equal(W.lateText('over', { ...h, days: 0b0010001 }, START), 'Morgenen er over. Den er med fra fredag.');
  assert.equal(W.lateText('over', { ...h, days: 1 }, START), 'Morgenen er over. Den er med fra mandag.');
});

test('hvordan det står til med arket Sving deler med widgeten', () => {
  const at = new Date(2027, 0, 4, 7, 12).getTime(), view = (over) => ({ on: true, busy: false, at, last: at, fault: null, ...over });
  assert.equal(W.linkText(view()), 'Vanene, dagens plan og slagene fra den siste uka ligger i regnearket ditt hos Google. Sist hentet kl.\u00a007:12.');
  assert.match(W.linkText(view({ last: null })), /Sist hentet kl\.\s07:12\. Widgeten har ikke skrevet noe ennå\.$/);
  assert.equal(W.linkText(view({ at: null, busy: true })), 'Henter fra regnearket …');
  assert.match(W.linkText(view({ on: false, at: null })), /^Sving og widgeten går hver for seg\./);
});

test('når arket ikke virker, står det hva som er galt og hva du kan gjøre', () => {
  const view = (code, writing = false, at = null) => ({ on: true, busy: false, at, last: null, fault: { code, writing } });
  const mine = ['needs_reauth', 'server_not_connected', 'selection_required', 'not_in_manifest', 'consent_required', 'approval_required', 'tool_error', 'taken'];
  const texts = mine.map((code) => W.linkText(view(code)));
  assert.equal(new Set(texts).size, mine.length - 1, 'én tekst for hver feil, men et nei er et nei');
  for (const code of mine) assert.equal(W.linkNeedsYou(view(code)), true, code);
  for (const code of ['server_unavailable', 'upstream_error', 'unknown', 'odd', 'noe helt nytt']) {
    assert.equal(W.linkText(view(code)), 'Får ikke svar fra Google akkurat nå. Sving prøver igjen av seg selv.');
    assert.equal(W.linkNeedsYou(view(code)), false);
  }
  assert.match(W.linkText(view('server_unavailable', false, new Date(2027, 0, 4, 7, 12).getTime())), /av seg selv\. Sist hentet kl\.\s07:12\.$/);
  assert.match(W.linkText(view('tool_error', true)), /skrive/);
  for (const code of ['absent', 'capability_disabled', 'held_export', 'blocked_by_policy']) assert.equal(W.linkNeedsYou(view(code)), false, 'det er ingenting å gjøre med det her');
  assert.equal(W.linkNeedsYou({ on: true, fault: null }), false);
});

test('hvor det du fører er lagret, står som det er', () => {
  const text = (over) => W.savedText({ viewer: true, status: 'synced', held: true, slow: false, lost: false, ...over });
  assert.equal(text(), 'Lagret på kontoen din.');
  assert.equal(text({ held: false }), 'Lagret på kontoen din, men ikke på denne enheten. Uten nett blir ingenting tatt vare på.');
  assert.equal(text({ status: 'syncing' }), 'Lagrer …');
  assert.equal(text({ status: 'syncing', slow: true }), 'Lagret på denne enheten. Kontoen får det når den svarer.');
  assert.equal(text({ status: 'local' }), 'Bare på denne enheten. Sving prøver kontoen igjen neste gang du åpner.');
  assert.equal(text({ viewer: false, status: 'local' }), 'Alt ligger på denne enheten. Ta en kopi av og til.');
});

test('når ingenting blir lagret, står det hvorfor og hva som skjer', () => {
  const each = [{ viewer: true, status: 'syncing' }, { viewer: true, status: 'local' }, { viewer: false, status: 'local' }], texts = each.map(W.lostText);
  assert.equal(new Set(texts).size, 3);
  assert.match(texts[0], /La Sving stå åpen til du har nett\.$/);
  for (const t of texts.slice(1)) assert.match(t, /borte når du lukker\.$/);
  for (const [i, x] of each.entries()) assert.equal(W.savedText({ ...x, held: false, slow: true, lost: true }), `Ikke lagret. ${texts[i]}`);
});

test('en kopi beskrives med det som er i den', () => {
  const s = withHabits(5);
  assert.equal(W.copyText(s), '5 vaner og ingen slag');
  s.days[START] = { done: { a: { v: 'f' } } };
  assert.equal(W.copyText(s), '5 vaner og 1 dag med slag');
  s.days['2027-01-05'] = { done: { a: { v: 'f' } } };
  s.days['2027-01-06'] = { done: {} };
  assert.equal(W.copyText(s), '5 vaner og 2 dager med slag');
  assert.equal(W.copyText(withHabits(1)), '1 vane og ingen slag');
});
