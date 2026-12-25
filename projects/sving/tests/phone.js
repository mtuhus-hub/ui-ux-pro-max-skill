// A stand-in for the app that runs the widget on the phone. The parts are plain objects,
// and a tap runs the action and leaves the state for the next picture. The sheet is the one the widget shares with Sving.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const CODE = readFileSync(new URL('../widget/widget.js', import.meta.url), 'utf8');
const TYPES = 'VStack HStack ZStack Group Spacer Divider Text Icon Rectangle RoundedRectangle Circle Ellipse Capsule Path Dots Gauge Progress Button Toggle Link List Header'.split(' ');
const NAMED = { Icon: 'name', Link: 'url' };
const SIZE = { small: [162, 162], medium: [342, 162], large: [342, 358], extraLarge: [342, 554], extraWide: [742, 358] };
const isProps = (a) => a && typeof a === 'object' && !Array.isArray(a) && !a.type;

const make = (type) => (...args) => {
  const node = { type, props: {}, kids: [] };
  for (const a of args.flat(3)) {
    if (a == null || typeof a === 'boolean') continue;
    if (isProps(a)) Object.assign(node.props, a);
    else if (NAMED[type] && typeof a === 'string' && node.props[NAMED[type]] === undefined) node.props[NAMED[type]] = a;
    else node.kids.push(a);
  }
  return node;
};
const all = (node) => (node.type ? [node, ...node.kids.flatMap(all)] : []);
// The words of a part. A box that is ticked reads "✓ Slått".
const words = (node) => (node.type === 'Text' ? [node.kids.join('')] : node.type === 'Icon' ? [node.props.label].filter(Boolean)
  : (node.kids ?? []).flatMap(words).map((text) => (node.type === 'Toggle' && node.props.isOn ? '✓ ' + text : text)));
export const seen = (node) => all(node).filter((n) => n.type === 'Text').map((n) => n.kids.join(''));

// A sheet as the connector shows it. ours, theirs: the cells B1 and B2. next: what goes wrong with the calls to come, in turn:
// 'offline', 'silent' (never answers), 'confirm' (the phone wants one more tap) or an answer of another shape.
export function sheet(ours = '', theirs = '') {
  const me = {
    cells: [ours ? ['Fra Sving', ours] : [], theirs ? ['Fra widgeten', theirs] : []], next: [], calls: [],
    get ours() { return me.cells[0]?.[1] ?? ''; }, get theirs() { return me.cells[1]?.[1] ?? ''; },
    fromSving(text) { me.cells[0] = ['Fra Sving', text]; },
    async call(tool, input) {
      me.calls.push([tool, JSON.parse(JSON.stringify(input))]);
      const wrong = me.next.shift();
      if (wrong === 'offline') throw new Error('The Internet connection appears to be offline.');
      if (wrong === 'silent') return new Promise(() => {});
      if (wrong === 'confirm') throw Object.assign(new Error(tool + ' needs a second tap'), { confirm: true });
      if (wrong) return { text: '', data: wrong };
      if (input.spreadsheetId !== 'et-ark-som-ikke-finnes-noe-sted') throw new Error('Requested entity was not found.');
      if (tool === 'update_values') { me.cells[+/^A(\d):B\1$/.exec(input.range)[1] - 1] = input.values[0]; return { text: 'ok', data: { updatedCells: 2 } }; }
      const rows = me.cells.map((row) => [...row]);
      while (rows.length && !rows.at(-1).length) rows.pop();
      return { text: '', data: { range: `'Ark1'!${input.range}`, ...(rows.length ? { values: rows } : {}) } };
    },
    count: (tool) => me.calls.filter(([name]) => name === tool).length,
  };
  return me;
}

export async function phone(data, now, { family = 'medium', settings, units = { hours: 24 }, sheet: paper = sheet(), wait = true } = {}) {
  const box = vm.createContext({
    ...Object.fromEntries(TYPES.map((t) => [t, make(t)])), storage: { get: (key, other) => (key === 'data' ? data ?? other : other) }, console,
    connector: { call: (tool, input) => paper.call(tool, input) }, sleep: (ms) => { me.waits.push(ms); return new Promise((done) => { setTimeout(done, ms / 400); }); },
  });
  vm.runInContext(CODE, box);
  const { widget } = box;
  const me = {
    widget, now, family, sheet: paper, failed: null, waits: [], state: JSON.parse(JSON.stringify(widget.initialState)),
    ctx: () => ({ state: me.state, family: me.family, width: SIZE[me.family]?.[0] ?? 148, height: SIZE[me.family]?.[1] ?? 58, now: me.now, locale: 'nb-NO', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, units, settings, ...(me.failed ? { loadError: me.failed } : {}) }),
    // What throws saves no state, and load() leaves word of it to the next picture.
    async run(f) { const ctx = me.ctx(); await f(ctx); me.state = JSON.parse(JSON.stringify(ctx.state)); },
    async load() { me.failed = null; try { await me.run((ctx) => widget.load(ctx)); } catch (e) { me.failed = e.message; } },
    draw: () => (widget.lockScreen[me.family] ?? widget.render)(me.ctx()),
    texts: () => words(me.draw()),
    nodes: (type) => all(me.draw()).filter((n) => n.type === type),
    buttons: () => all(me.draw()).filter((n) => (n.type === 'Button' || n.type === 'Toggle') && !n.props.hidden),
    names: () => me.buttons().flatMap(words),
    list: () => me.nodes('List').flatMap(words),
    async tap(label, nth = 0) {
      const button = me.buttons().filter((b) => words(b).includes(label))[nth];
      if (!button) throw new Error(`Ingen knapp heter «${label}». Her står det: ${me.texts().join(' | ')}`);
      const args = JSON.parse(JSON.stringify(button.props.args ?? {}));
      if (button.type === 'Toggle') args.value = !button.props.isOn;
      await me.run((ctx) => widget.actions[button.props.action](ctx, args));
    },
  };
  if (wait) await me.load();
  return me;
}
