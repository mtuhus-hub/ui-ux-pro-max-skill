// A stand-in for the app that runs the widget on the phone. The parts are plain objects,
// and a tap runs the action and leaves the state for the next picture.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const CODE = readFileSync(new URL('../widget/widget.js', import.meta.url), 'utf8');
const TYPES = 'VStack HStack ZStack Group Spacer Divider Text Icon Rectangle RoundedRectangle Circle Ellipse Capsule Path Dots Gauge Progress Button Link List Header'.split(' ');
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
const words = (node) => all(node).flatMap((n) => (n.type === 'Text' ? [n.kids.join('')] : n.type === 'Icon' && n.props.label ? [n.props.label] : []));

export async function phone(data, now, { family = 'medium', settings, units = { hours: 24 } } = {}) {
  const box = vm.createContext({ ...Object.fromEntries(TYPES.map((t) => [t, make(t)])), storage: { get: (key, other) => (key === 'data' ? data ?? other : other) }, console });
  vm.runInContext(CODE, box);
  const { widget } = box;
  const me = {
    widget, now, family, state: JSON.parse(JSON.stringify(widget.initialState)),
    ctx: () => ({ state: me.state, family: me.family, width: SIZE[me.family]?.[0] ?? 148, height: SIZE[me.family]?.[1] ?? 58, now: me.now, locale: 'nb-NO', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, units, settings }),
    async run(f) { const ctx = me.ctx(); await f(ctx); me.state = JSON.parse(JSON.stringify(ctx.state)); },
    load: () => me.run((ctx) => widget.load(ctx)),
    draw: () => (widget.lockScreen[me.family] ?? widget.render)(me.ctx()),
    texts: () => words(me.draw()),
    nodes: (type) => all(me.draw()).filter((n) => n.type === type),
    buttons: () => me.nodes('Button').filter((n) => !n.props.hidden),
    async tap(label, nth = 0) {
      const button = me.buttons().filter((b) => words(b).includes(label))[nth];
      if (!button) throw new Error(`Ingen knapp heter «${label}». Her står det: ${me.texts().join(' | ')}`);
      await me.run((ctx) => widget.actions[button.props.action](ctx, JSON.parse(JSON.stringify(button.props.args ?? {}))));
    },
    links: () => me.nodes('Link').map((n) => n.props.url),
    link: () => me.links()[0],
    hash: () => { const url = me.link() ?? ''; return url.includes('#') ? url.slice(url.indexOf('#')) : ''; },
  };
  await me.load();
  return me;
}
