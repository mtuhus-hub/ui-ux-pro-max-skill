// Reminders in the phone's own calendar, and how the old ones are thrown out.

import { html, useState } from '../../vendor/preact.js';
import { setSettings } from '../core/actions.js';
import { behind, calendarFile, reminders, timed } from '../core/calendar.js';
import { tap } from './haptics.js';
import { Btn, Row, Section, Sheet, useApp } from './kit.js';
import { saveFile } from './platform.js';

export function RemindersSheet({ onClose }) {
  const { state, today, act } = useApp(), any = timed(state).length > 0, [said, say] = useState(null);
  const [{ old, late }] = useState({ old: state.settings.filed != null, late: behind(state) }); // the steps stay as they were while they are followed
  const file = (filed) => act((s, t) => setSettings(s, { filed }, t));
  const save = async () => {
    const mark = reminders(state);
    try { if (await saveFile('sving.ics', calendarFile(state, today, Date.now()), 'text/calendar')) { file(mark); say('Filen er lagret.'); } } catch { say('Fikk ikke lagret filen her. Prøv i en nettleser.'); }
  };
  const steps = [
    old && ['Slett kalenderen Sving', 'Da går alle de gamle påminnelsene med.'],
    any && [old ? 'Lag kalenderen på nytt' : 'Lag en egen kalender', 'I Kalender-appen. Kall den Sving.'],
    any && ['Lagre filen og åpne den', 'Kommer ikke kalenderen opp, finn filen i Filer, trykk på del og velg Kalender.'],
    any && ['Legg til alle', 'Velg Sving som kalender.'],
  ].filter(Boolean);
  return html`
    <${Sheet} title="Påminnelser" onClose=${onClose}>${(leave) => html`
      <p class="dim balance sure">${!old ? 'Sving kan ikke varsle deg selv. Det kan kalenderen på telefonen.'
        : !any ? 'Ingen av vanene har fast klokkeslett lenger, men kalenderen husker de gamle.'
        : late ? 'Vanene er endret siden sist. Kalenderen bytter ikke ut de gamle påminnelsene selv.'
        : 'Ingenting er endret siden sist. Endrer du noe, byttes alt ut slik.'}</p>
      <${Section} foot=${said}><div class="group">${steps.map(([title, text], i) => html`<${Row} lead=${html`<span class="tile off num">${i + 1}</span>`} title=${title} sub=${text} />`)}</div><//>
      ${any && html`<${Btn} kind="main" wide onClick=${() => { tap(); save(); }}>Lagre filen<//>`}
      ${old && html`<${Btn} kind=${any ? '' : 'main'} wide onClick=${() => { tap(); leave(() => file(null)); }}>${any ? 'Jeg bruker den ikke lenger' : 'Kalenderen er slettet'}<//>`}`}<//>`;
}
