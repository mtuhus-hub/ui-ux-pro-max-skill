// The next stroke of the day from Sving, on the Home Screen. The bag comes in data.json.
// What is ticked off here is kept here, and goes into the app with the link that opens it.

// From start.js, as they are
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground, ink, gray }) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { font = 15, ...o }) => HStack({ clip: "capsule", ...o }, t(label, font, "semibold", { color }));
  return { t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }), pill,
    main: (label, action, args, o) => Button({ action, args }, pill(label, ground, { height: 36, padding: { horizontal: 16 }, background: ink, ...o })),
    quiet: (label, action, args, o) => Button({ action, args }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.3 }, width: 1 }, ...o })),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    root: { containerBackground: { linear: [ground, ground] }, tint: ink, color: ink, lineGap: 1, padding: 0, fullBleed: true, ...FULL } }; };
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));

// The colors of the habits in the app, and the air, the turf and the earth in the morning, by day and in the evening.
// The air is see-through over the earth: on a tinted Home Screen, where only opacity is left, the lines still stand out from it.
const TRACE = { gul: "#FFD23F", oransje: "#FF9A4D", rod: "#FF6F66", rosa: "#FF86BD", lilla: "#C3A0FF", bla: "#6BB6FF", sjo: "#4FDBEF", mint: "#6CF2BC", hvit: "#FFFFFF" };
const HOURS = [
  { air: { light: "#3CEECE66", dark: "#2FA48F66" }, turf: { light: "#A6E36F", dark: "#6BA84C" }, earth: { light: "#0A3A33", dark: "#07221E" } },
  { air: { light: "#3DE78D66", dark: "#289A5866" }, turf: { light: "#97DB66", dark: "#5E9E43" }, earth: { light: "#0B3A24", dark: "#071F14" } },
  { air: { light: "#4898D666", dark: "#2E638D66" }, turf: { light: "#7CC463", dark: "#4C8748" }, earth: { light: "#0C2A3D", dark: "#081A26" } },
];
const WHITE = "#FFFFFF", GRAY = "#FFFFFFBF", FLAG = "#FF5A52", LEFT = { maxWidth: "infinity", frameAlign: "leading", textAlign: "leading" }, UNDO = 180000;
const WEEK = ["ma", "ti", "on", "to", "fr", "lø", "sø"], WHEN = ["Om morgenen", "Om dagen", "Om kvelden"];
const OPEN = ["", "Ett slag igjen", "To slag igjen", "Tre slag igjen", "Fire slag igjen", "Fem slag igjen"], ALL = ["", "Dagens slag", "Begge slagene", "Alle tre slagene", "Alle fire slagene", "Alle fem slagene"];
const LEFT_TO_HIT = ["Første slag, ikke slått", "Andre slag, ikke slått", "Tredje slag, ikke slått", "Fjerde slag, ikke slått", "Femte slag, ikke slått"], IS_HIT = ["Første slag, slått", "Andre slag, slått", "Tredje slag, slått", "Fjerde slag, slått", "Femte slag, slått"];
const BALL = ["Dagens hull, ingen slag slått", "Dagens hull, ett slag slått", "Dagens hull, to slag slått", "Dagens hull, tre slag slått", "Dagens hull, fire slag slått", "Dagens hull, fem slag slått"];
const widthOf = (text, font) => [...text].reduce((sum, c) => sum + (/[ijlI ,.:|]/.test(c) ? 0.28 : /[ftr1-]/.test(c) ? 0.38 : /[mwMWæÆ]/.test(c) ? 0.91 : 0.585), 0) * font;   // near enough to know if a line breaks

// The day starts at 4, so a stroke after midnight belongs to the evening before. Minutes count on from midnight.
const startOf = ctx => { const [, h, m = 0] = /^\s*(\d{1,2})(?:[:.](\d\d))?/.exec(settingsOf(ctx).dayStart) ?? [], at = h * 60 + +m; return at <= 480 ? at : 240; };
const keyOf = day => new Date(day * DAY).toISOString().slice(0, 10), weekday = day => (partsOf(day).weekday + 6) % 7;
const planOf = (s, day) => { const key = keyOf(day);
  return (s.plan[key]?.map(id => s.bag.find(h => h.id === id)).filter(Boolean) ?? s.bag.filter(h => (h.days >> weekday(day)) & 1 && h.from <= key).sort((a, b) => a.slot - b.slot)).slice(0, 5); };

const today = ctx => {
  const s = ctx.state, d = new Date(ctx.now), clock = d.getHours() * 60 + d.getMinutes(), night = clock < startOf(ctx), hour = night ? 24 : d.getHours();
  const day = dayOf(ctx.now, ctx.timeZone) - (night ? 1 : 0), key = keyOf(day), slot = hour >= 17 ? 2 : hour >= 11 ? 1 : 0, late = hour >= 21, on = key + (late ? 3 : slot);
  const known = s.done[key] ?? {}, own = s.ticks[key] ?? {}, got = { ...own, ...known }, plan = planOf(s, day);
  // What was left behind comes before the evening's own strokes, until 9 in the evening.
  const turn = late ? [2, 1, 0] : slot === 1 ? [1, 0, 2] : [0, 1, 2];
  const hits = plan.filter(h => got[h.id]).sort((a, b) => got[a.id].m - got[b.id].m), open = plan.filter(h => !got[h.id]).sort((a, b) => turn.indexOf(a.slot) - turn.indexOf(b.slot));
  // The arrow turns to another stroke. An open one stays until the next part of the day, one that is hit for a few minutes.
  const pick = s.pick?.on === on ? s.pick : null, next = open.find(h => h.id === pick?.id) ?? open[0], seen = next && ["small", "medium"].includes(ctx.family) && ctx.now - pick?.at < UNDO ? hits.find(h => h.id === pick.id) : undefined, show = seen ?? next;
  const order = [...open, ...hits], ahead = order[(order.indexOf(show) + 1) % order.length], last = Object.entries(own).filter(([id]) => !known[id]).map(([id, { at }]) => ({ id, at })).sort((a, b) => b.at - a.at)[0];
  const time = m => formatOf(ctx.locale, { hour: "2-digit", minute: "2-digit", hourCycle: ctx.units.hours === 12 ? "h12" : "h23", timeZone: "UTC" }).format(new Date(m * 60000));
  // Later in the day the cue has passed. Then it says that the small version will do.
  const say = h => (got[h.id] ? (got[h.id].v === "l" ? "Lagt opp " : "Slått ") + time(got[h.id].m) : h.slot < slot && h.lay ? h.lay + " holder" : h.cue ? "Etter " + h.cue : WHEN[h.slot]);
  const free = [1, 2, 3, 4, 5, 6, 7].find(n => planOf(s, day + n).length), then = free === 1 ? "i morgen" : "på " + formatOf("nb-NO", { weekday: "long", timeZone: "UTC" }).format(new Date((day + (free ?? 0)) * DAY));
  const words = !s.bag.length ? ["Sving", "Ingen bag ennå", "Den kommer om litt"] : next ? [seen ? "På kortet" : OPEN[open.length], show.name, say(show)]
    : plan.length ? [ALL[plan.length], "I hull", "Du gjorde det\u00a0du\u00a0sa."] : ["Ingen slag på planen", "Fri dag", free ? "Neste hull er " + then : "Legg noe i bagen"];
  return { day, key, on, hour, slot, minute: clock + (night ? 1440 : 0), known, got, plan, hits, open, next, seen, ahead, last, say, words };
};

// The way back: "#kort", a digit that gives each habit its own code, then for each day its number and its strokes, in base 62.
// Only 128 characters get through, so the newest days go first. The app skips what it has seen before.
const ABC = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", digits = (n, size) => (size ? digits(Math.floor(n / 62), size - 1) + ABC[n % 62] : "");
const codeOf = (id, salt) => digits([...id].reduce((sum, c) => (sum * (37 + salt) + c.charCodeAt(0)) % 3833, 0), 2);
const wayBack = ({ app, bag, ticks, done }) => {
  const salt = Math.max(0, [...ABC.slice(0, 10)].findIndex(n => new Set(bag.map(h => codeOf(h.id, +n))).size === bag.length));
  let text = "kort" + salt;
  for (const key of Object.keys(ticks).sort().reverse()) {
    const hits = Object.entries(ticks[key]).filter(([id]) => !done[key]?.[id]), part = "-" + digits(dayOf(key), 3) + hits.map(([id, { v, m }]) => codeOf(id, salt) + digits(m * 2 + (v === "l" ? 1 : 0), 2)).join("");
    if (text.length + part.length > 128) break;
    if (hits.length) text += part;
  }
  return text.length > 5 ? app + "#" + text : app;
};

// The hole from the side: the air, the turf with the cup cut out of it, and a hop for each stroke. A hop is drawn when it is hit, and the ball lies where it ended.
const hole = (w, h, b, z, clear, { hits, open, next, slot }, o) => {
  const row = [...hits, ...(next ? [next] : []), ...open.filter(x => x !== next)], n = row.length, done = hits.length, { air, turf } = HOURS[slot], ball = 11 * z, pole = w - 41 * z, cup = pole - 6 * z;
  const lie = x => b - z * (4 * Math.sin(3.93 * x / w - 0.5) + 1.6 * Math.sin(7.54 * x / w)), under = x => lie(x) + z * (9 + 1.5 * Math.sin(6.28 * x / w + 1));
  const at = (x, y) => [+(x / w).toFixed(4), +(y / h).toFixed(4)], edge = (f, from, to, first = "L") => Array.from({ length: 19 }, (_, i) => { const x = from + (to - from) * i / 18; return [i ? "L" : first, ...at(x, f(x))]; });
  const draw = (d, o) => Path({ d, width: w, height: h, ...o }), up = pole => lie(pole) - 32 * z;
  const share = [1, 0.86, 0.74, 0.62, 0.52].slice(0, n), whole = share.reduce((sum, x) => sum + x, 0), spots = share.reduce((all, x) => [...all, all.at(-1) + x / whole * (cup - 28 * z)], [28 * z]);
  const hop = i => { const [a, c] = [spots[i], spots[i + 1]], high = Math.min((c - a) * (n < 3 ? 1 : 0.8), (b - clear) * (1 - 0.12 * i)); return [["M", ...at(a, lie(a) - 1)], ["Q", ...at(a + (c - a) * 0.55, Math.min(lie(a), lie(c)) - 2 * high), ...at(c, lie(c) - 1)]]; };
  const x = n && done === n ? cup : spots[done], y = n && done === n ? under(cup) + 0.5 : lie(x);
  return ZStack({ align: "topLeading", width: w, height: h, frameAlign: "topLeading", label: BALL[done], animation: { curve: "easeOut", duration: 0.7, value: done }, ...o },
    draw([["M", 0, 0], ["L", 1, 0], ...edge(x => lie(x) + 2, w, 0), ["Z"]], { fill: air }),
    draw([...edge(lie, 0, pole - 14 * z, "M"), ...edge(under, pole - 14 * z, 0), ["Z"], ...edge(lie, pole + 2 * z, w, "M"), ...edge(under, w, pole + 2 * z), ["Z"]], { fill: turf }),
    draw([["M", ...at(pole, under(pole) - 1)], ["L", ...at(pole, up(pole))]], { stroke: WHITE, lineWidth: 2.2 * z, lineCap: "round" }),
    draw([["M", ...at(pole, up(pole))], ["L", ...at(pole + 16 * z, up(pole) + 7 * z)], ["L", ...at(pole, up(pole) + 14 * z)], ["Z"]], { fill: FLAG }),
    row.map((one, i) => [draw(hop(i), { stroke: i > done ? { color: WHITE, opacity: 0.4 } : TRACE[one.color], opacity: i < done ? 0 : 1, lineWidth: 2.8 * z, lineCap: "round", dash: [0.1, 7 * z], trim: [0.06, 1] }),
      draw(hop(i), { stroke: TRACE[one.color], lineWidth: 3.6 * z, lineCap: "round", trim: [0, i < done ? 1 : 0] })]),
    Circle({ id: "ball" + done, fill: WHITE, width: ball, height: ball, offset: { x: x - ball / 2, y: y - ball }, transition: "opacity" }));
};

widget = {
  layout: 2,
  initialState: { app: "", bag: [], plan: {}, done: {}, ticks: {}, pick: null }, refreshMinutes: 60,
  settings: { dayStart: { title: "Dagen starter kl.", type: "text", default: "04:00" } },
  leftOut: { large: ["skip"], extraLarge: ["skip"] },
  async load(ctx) {
    const d = storage.get("data", null), s = ctx.state, isMap = x => !!x && typeof x === "object" && !Array.isArray(x), text = (x, n) => (typeof x === "string" ? x.trim().slice(0, n) : "");
    if (!isMap(d)) return;
    s.app = /^https:\/\/claude\.ai\/artifact\/[\w-]+$/.test(d.app) ? d.app : "";
    s.bag = (Array.isArray(d.bag) ? d.bag : []).filter(h => isMap(h) && text(h.id, 40) && text(h.name, 40)).slice(0, 14).map(h => ({ id: text(h.id, 40), name: text(h.name, 40), cue: text(h.cue, 60), lay: text(h.lay, 60),
      slot: [0, 1, 2].includes(h.slot) ? h.slot : 0, days: Number.isInteger(h.days) ? h.days : 127, color: Object.hasOwn(TRACE, h.color) ? h.color : "hvit", from: text(h.from, 10) }));
    s.plan = Object.fromEntries(Object.entries(isMap(d.plan) ? d.plan : {}).filter(([, ids]) => Array.isArray(ids)));
    s.done = Object.fromEntries(Object.entries(isMap(d.done) ? d.done : {}).filter(([, day]) => isMap(day)).map(([key, day]) => [key, Object.fromEntries(Object.entries(day).filter(([, hit]) => Number.isFinite(hit?.m)))]));
  },
  timeline(ctx) {
    const d = new Date(ctx.now), soon = [today(ctx).last?.at + UNDO, ctx.state.pick?.at + UNDO].filter(x => x > ctx.now), at = (minute, plus) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus, 0, minute, 1).getTime();
    const times = [startOf(ctx), 540, 660, 780, 1020, 1260].flatMap(m => [at(m, 0), at(m, 1)]).filter(x => x > ctx.now).sort((a, b) => a - b).slice(0, 6);
    return [...soon, ...times].sort((a, b) => a - b).map(x => ({ at: x, state: {} }));
  },
  relevantNow(ctx) { const { next, slot, hour } = today(ctx); return !!next && next.slot === slot && (hour < 9 || hour >= 21 || (hour >= 11 && hour < 13)); },
  actions: {
    hit(ctx, { id, v }) { const s = ctx.state, { key, minute, open } = today(ctx);
      if (!open.some(h => h.id === id)) return;   // a tap on an old picture
      const { [key]: now = {}, ...rest } = s.ticks;
      s.pick = null;
      s.ticks = { ...Object.fromEntries(Object.entries(rest).sort().slice(-6)), [key]: { ...now, [id]: { v, m: minute, at: ctx.now } } }; },
    undo(ctx, { id }) { const { key, on } = today(ctx), { [id]: gone, ...rest } = ctx.state.ticks[key] ?? {}; ctx.state.ticks = { ...ctx.state.ticks, [key]: rest }; ctx.state.pick = { on, id, at: ctx.now }; },
    skip(ctx, { id }) { ctx.state.pick = { on: today(ctx).on, id, at: ctx.now }; },
    async refresh(ctx) { await widget.load(ctx); },
  },
  render(ctx) {
    const s = ctx.state, W = ctx.width, H = ctx.height, f = ctx.family, small = f === "small", now = today(ctx), { plan, open, hits, next, seen, ahead, last, got, known, say, words: [over, title, line] } = now, n = plan.length;
    const { earth } = HOURS[now.slot], { t, second, pill, main, quiet, round, root } = system({ ground: earth, ink: WHITE, gray: GRAY }), url = wayBack(s), secret = { privacy: !!next }, base = { ...root, spacing: 0, padding: 8 };
    // The picture and the words lead to Sving, and take along what is ticked off here.
    const go = kid => (s.app ? Link(url, kid) : kid), link = (label, o) => (s.app ? Link(url, pill(label, earth, { height: 36, padding: { horizontal: 14 }, background: WHITE, ...o })) : null);
    const fits = (font, least, room) => widthOf(title, font) * least < room, sub = (font, o) => second(line, font, { ...LEFT, ...secret, ...o });
    // A long name takes two lines in place of being cut.
    const name = room => t(title, fits(28, 0.72, room) ? 28 : 20, "bold", { ...LEFT, ...secret, accentable: true, minScale: 0.7, ...(fits(28, 0.72, room) ? {} : { lineLimit: 2, minScale: 0.85 }) });
    const key = o => (seen || (n && !next) ? link("Til kortet", o) : next ? main("Slått", "hit", { id: next.id, v: "f" }, o) : s.bag.length ? link("Åpne Sving", o) : main("Prøv igjen", "refresh", {}, o));
    const back = (h, o) => (h && s.ticks[now.key]?.[h.id] && !known[h.id] ? quiet("Angre", "undo", { id: h.id }, o) : null), lay = o => (next ? quiet("Legg opp", "hit", { id: next.id, v: "l" }, o) : null);
    // One small key beside the large one: undo in the first minutes after a stroke, else the next one of the day.
    const undo = last && (!next || (!seen && ctx.now - last.at < UNDO)), turn = undo ? round("arrow-bend-up-left", "Angre", "undo", { id: last.id }) : next && n > 1 ? round("caret-right", "Neste slag", "skip", { id: ahead.id }) : null;

    if (small) { const tall = !fits(15, 0.88, 122);
      return ZStack({ ...base, padding: 0, align: "topLeading" }, hole(W, H, tall || widthOf(line, 13) > 121 ? 35 : 50, 0.82, 12, now), VStack({ align: "leading", spacing: 8, ...FULL, frameAlign: "bottomLeading", padding: { bottom: 16 } },
        VStack({ align: "leading", spacing: 4, ...LEFT, padding: { horizontal: 20 } }, t(title, 15, "semibold", { ...LEFT, ...secret, accentable: true, minScale: 0.87, lineLimit: tall ? 2 : 1 }), sub(13, { lineLimit: tall ? 1 : 2 })),
        HStack({ spacing: 8, height: 36, maxWidth: "infinity", padding: { horizontal: 16 } }, key({ maxWidth: "infinity", padding: 0 }), turn))); }

    if (f === "medium") { const tall = !fits(28, 0.72, 166), long = !tall && widthOf(line, 15) > 185, wide = { maxWidth: "infinity", padding: 0 };
      return VStack({ ...base, spacing: 8 }, go(hole(W, 70, 54, 1, 12, now, { margin: -8 })), HStack({ spacing: 12, align: "bottom", ...FULL, padding: { leading: 12, trailing: 8, bottom: 8 } },
        go(VStack({ align: "leading", spacing: 2, ...FULL, frameAlign: "bottomLeading", padding: { bottom: 4 } }, tall || long ? null : second(over, 15, LEFT), name(166), sub(15, long ? { lineLimit: 2 } : { minScale: 0.87 }))),
        VStack({ spacing: 8, width: 128, height: 76, frameAlign: "top" }, HStack({ spacing: 8, height: 36, maxWidth: "infinity" }, key(wide), next ? turn : null), seen ? back(seen, wide) : next ? lay(wide) : back(last, wide)))); }

    // What waits in the week ahead: a dot for each stroke, in the color of its habit.
    const days = [1, 2, 3, 4, 5, 6, 7].map(d => planOf(s, now.day + d)), tall = Math.max(1, ...days.map(day => day.length)) * 12 - 3, dot = fill => Circle({ fill, width: 9, height: 9 });
    const week = VStack({ align: "leading", spacing: 8, height: tall + 67, frameAlign: "topLeading", padding: { horizontal: 12 }, maxWidth: "infinity" }, t("Uka videre", 17, "semibold"), HStack({ spacing: 0, label: "Slag per dag den neste uka" }, days.map((day, i) => VStack({ spacing: 6, maxWidth: "infinity" },
      VStack({ spacing: 3, height: tall, frameAlign: "bottom" }, day.length ? day.reverse().map(h => dot(TRACE[h.color])) : dot({ color: WHITE, opacity: 0.2 })), second(WEEK[weekday(now.day + i + 1)], 13)))));
    // The next stroke stands over the hole, and leads to Sving. With nothing to hit, the way there is a button.
    const wide = f === "extraWide", large = f === "large", room = wide ? Math.max(n * 40, n && tall + 131) : n * (large && n > 3 ? 60 - n * 4 : 48), high = n && Math.min(room / n, 56), extra = s.bag.length > 0 && (large ? n < 3 : !wide || !n) ? week : null, top = H - room - (extra ? tall + 73 : 6) - (s.bag.length ? 0 : 8);
    const head = HStack({ align: "top", spacing: 12, padding: { top: 16, leading: 20, trailing: 16 }, ...LEFT }, VStack({ align: "leading", spacing: 2, ...LEFT }, name(W - 40), sub(15)), next || (wide && n) ? null : key());
    const scene = ZStack({ align: "topLeading", margin: -8 }, hole(W, top, top - 22, 1.18, 78, now), head), above = next || (wide && n) ? go(scene) : scene;
    // The ring ticks a stroke off, or takes the tick back, in any order. What the app has already is fixed.
    const row = (h, i) => { const on = !!got[h.id], here = h === next && !wide, ring = Icon(on ? "check-circle" : "circle", { style: on ? "fill" : "bold", label: (on ? IS_HIT : LEFT_TO_HIT)[i], font: 20, color: TRACE[h.color], width: 36, height: high, frameAlign: "leading" });
      const state = here ? undefined : [say(h), WHEN[h.slot]].find(x => widthOf(h.name + x, 15) < (wide ? 270 : 250));
      return HStack({ spacing: 0, height: high, ...LEFT }, known[h.id] ? ring : Button({ action: on ? "undo" : "hit", args: { id: h.id, v: "f" } }, ring),
        go(HStack({ spacing: 12, height: high, ...LEFT }, t(h.name, 15, "semibold", { ...LEFT, lineLimit: state ? 1 : 2, privacy: true, ...(on ? { color: GRAY } : {}) }), state ? second(state, 15, { privacy: true, layoutPriority: 1 }) : null)), here ? lay({ margin: { leading: 8, trailing: -4 } }) : null); };
    const rows = n ? List({ id: "slag", spacing: 0, padding: { horizontal: 12 } }, plan.map(row)) : null;
    if (wide && n) return VStack({ ...base, frameAlign: "top" }, above, HStack({ align: "top", spacing: 8, ...FULL }, VStack({ align: "leading", spacing: 12, ...FULL, frameAlign: "topLeading", padding: { top: 10 } }, HStack({ spacing: 8, height: 40, padding: { horizontal: 8 } }, key({ height: 40, width: 132, padding: 0 }), lay()), week), rows));
    return VStack({ ...base, frameAlign: "top" }, above, rows, extra);
  },
  // Beside the clock, where the phone is picked up.
  lockScreen: {
    circular: ctx => { const { plan, hits, open } = today(ctx); return open.length ? Gauge({ value: hits.length, max: plan.length, valueLabel: String(open.length), label: "igjen", style: "circularCapacity" }) : plan.length ? Icon("check", { font: 28, weight: "semibold", label: "I hull" }) : Icon("golf", { font: 28, label: "Ingen slag på planen" }); },
    rectangular: ctx => { const { words: [, title, line], next } = today(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(title, { font: 15, weight: "semibold", lineLimit: 1, privacy: !!next }), Text(line, { font: 15, color: "secondary", lineLimit: 2, textAlign: "leading", privacy: !!next })); },
    inline: ctx => { const { words: [over, title], next } = today(ctx); return Text((next ? ["Neste slag: " + title, "Neste: " + title, over] : [title]).find(x => x.length <= 24) ?? over, { privacy: !!next }); },
  },
};
widget.extraWide = ctx => widget.render(ctx);
