import { html, render } from '../vendor/preact.js';
import { dayKey } from './core/dates.js';
import { createStore } from './core/store.js';
import { Root } from './ui/app.js';
import { boot, connectCloud, disk, inViewer, setLook, watchFrame } from './ui/platform.js';

// How long the cloud gets to answer before the app goes on with what it has.
const PATIENCE = { known: 3000, blank: 7000 };

const store = createStore({ local: disk, today: dayKey() });
setLook(store.get().settings.look);
watchFrame();

let asking = inViewer;
const draw = () => render(html`<${Root} store=${store} asking=${asking} />`, document.getElementById('app'));
const ready = () => { if (asking) { asking = false; draw(); } };

boot(() => {
  draw();
  connectCloud(store).then(ready, ready);
  setTimeout(ready, store.known ? PATIENCE.known : PATIENCE.blank);
});

const flush = () => { if (document.hidden) store.flush(); };
document.addEventListener('visibilitychange', flush);
addEventListener('pagehide', () => store.flush());
