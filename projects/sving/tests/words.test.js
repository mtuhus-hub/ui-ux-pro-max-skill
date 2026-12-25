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
  assert.equal(W.verdict(-2), 'Fem av fem i full lengde, og over vannet.');
});

test('en dag i én linje: hvor mye, i hva slags vær, og om vannet ble krysset', () => {
  const view = (done, planned, wind = null, carried = false) => ({ planned: Array(planned).fill('x'), wind, result: { done }, strokes: carried ? [{ water: true }] : [] });
  assert.equal(W.dayText(view(1, 5)), 'Ett av fem slag.');
  assert.equal(W.dayText(view(0, 4)), 'Ingen av fire slag.');
  assert.equal(W.dayText(view(4, 5, 2)), 'Fire av fem slag i kuling.');
  assert.equal(W.dayText(view(3, 3, 0)), 'Alle tre slagene i stille vær.');
  assert.equal(W.dayText(view(5, 5, 1, true)), 'Alle fem slagene i bris, og over vannet.');
});

test('dager som er fulle, ramses opp som man sier det', () => {
  assert.equal(W.fullText([2]), 'Onsdag har fem slag fra før.');
  assert.equal(W.fullText([0, 4]), 'Mandag og fredag har fem slag fra før.');
  assert.equal(W.fullText([0, 2, 4]), 'Mandag, onsdag og fredag har fem slag fra før.');
  assert.equal(W.fullText([0, 1, 2, 3, 4, 5, 6]), 'Alle dager har fem slag fra før.');
});

test('under dagene står det hvilke som er fulle, og hva som skal til', () => {
  assert.equal(W.daysHint(0b1111111, []), null, 'ingenting å si når alt har plass');
  assert.equal(W.daysHint(0b1111111, [], true), null, 'dagen fikk plass i mellomtiden');
  assert.equal(W.daysHint(0, []), 'Velg minst én dag.');
  assert.equal(W.daysHint(0b1101101, [1, 4]), 'Tirsdag og fredag har fem slag fra før.');
  assert.equal(W.daysHint(0, [1, 4]), 'Velg minst én dag. Tirsdag og fredag har fem slag fra før.');
  assert.equal(W.daysHint(0b1101101, [1, 4], true), 'Tirsdag og fredag har fem slag fra før. En annen vane må gi plass.', 'når noen prøver en full dag');
  assert.equal(W.daysHint(0b0000010, [1, 4]), 'Tirsdag og fredag har fem slag fra før. En annen vane må gi plass.', 'når vanen står på en full dag');
  assert.equal(W.daysHint(0, [0, 1, 2, 3, 4, 5, 6]), 'Alle dager har fem slag fra før. En annen vane må gi plass.');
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
