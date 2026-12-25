import { html, render } from '../vendor/preact.js';
import { dayKey } from './core/dates.js';
import { createLink } from './core/link.js';
import { createStore } from './core/store.js';
import { Root } from './ui/app.js';
import { askSheet, boot, connectCloud, disk, inViewer, setLook, watchFrame } from './ui/platform.js';

// How long the cloud gets to answer before the app goes on with what it has.
const PATIENCE = { known: 3000, blank: 7000 };

const store = createStore({ local: disk, today: dayKey() }), link = createLink({ store, call: askSheet });
setLook(store.get().settings.look);
watchFrame();

let asking = inViewer;
const draw = () => render(html`<${Root} store=${store} link=${link} asking=${asking} />`, document.getElementById('app'));
const ready = () => { if (asking) { asking = false; draw(); } };

boot(() => {
  draw();
  connectCloud(store).then(ready, ready);
  setTimeout(ready, store.known ? PATIENCE.known : PATIENCE.blank);
});

// What is not sent yet goes out when the page is put away, and what has come in is fetched when it is taken out again.
const away = () => { store.flush(); link.rest(); };
const seen = () => { if (document.hidden) away(); else link.wake(); };
seen();
document.addEventListener('visibilitychange', seen);
addEventListener('pagehide', away);
