import { html, render } from '../vendor/preact.js';
import { dayKey } from './core/dates.js';
import { createStore } from './core/store.js';
import { Root } from './ui/app.js';
import { connectCloud, disk, inViewer, setLook, watchFrame } from './ui/platform.js';

const PATIENCE = 7000; // how long a device that has nothing waits for the cloud before starting fresh

const store = createStore({ local: disk, today: dayKey() });
setLook(store.get().settings.look);
watchFrame();

let waiting = inViewer && !store.known;
const draw = () => render(html`<${Root} store=${store} waiting=${waiting} />`, document.getElementById('app'));
const ready = () => { if (waiting) { waiting = false; draw(); } };
draw();

connectCloud(store).then(ready, ready);
setTimeout(ready, PATIENCE);

const flush = () => { if (document.hidden) store.flush(); };
document.addEventListener('visibilitychange', flush);
addEventListener('pagehide', () => store.flush());
