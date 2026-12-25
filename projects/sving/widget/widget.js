// The next stroke of the day from Sving, on the Home Screen. The two share a sheet with one row each: the app writes the bag,
// the plan and its strokes in the first, and what is ticked off here goes into the second.
// Without an answer from the sheet a stroke waits here, and goes along with the next one.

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
const OPEN = ["", "Ett slag igjen", "To slag igjen", "Tre slag igjen", "Fire slag igjen", "Fem slag igjen", "Seks slag igjen", "Sju slag igjen", "Åtte slag igjen", "Ni slag igjen", "Ti slag igjen", "Elleve slag igjen", "Tolv slag igjen", "Tretten slag igjen", "Fjorten slag igjen"];
const ALL = ["", "Dagens slag", "Begge slagene", "Alle tre slagene", "Alle fire slagene", "Alle fem slagene", "Alle seks slagene"], WAITS = ["", "Ett usendt slag", "To usendte slag", "Tre usendte slag", "Flere usendte slag"];
// How wide a text is in semibold, near enough to know how it breaks. Regular type is 6 % narrower.
const widthOf = (text, font) => [...text].reduce((sum, c) => sum + (/[ijlI ,.:'\u00a0]/.test(c) ? 0.29 : /[ftr()/-]/.test(c) ? 0.42 : /[csvxyz]/.test(c) ? 0.54 : /[mwæMWÆ]/.test(c) ? 0.95 : /[A-ZØÅ0-9]/.test(c) ? 0.68 : 0.625), 0) * font;
const linesOf = (text, font, room) => text.split(" ").reduce(([n, x], word) => { const w = widthOf(word, font), gap = 0.29 * font; return w > room ? [99, 0] : x && x + w > room ? [n + 1, w + gap] : [n, x + w + gap]; }, [1, 0])[0];
// The first of the texts that stands whole in the room, in the first size that takes it. A size is [font, most lines, least scale].
const fit = (texts, room, sizes) => { const all = texts.flatMap(text => sizes.map(([font, most, minScale = 1]) => { const lines = linesOf(text, font * minScale, room * 0.96); return { text, font, minScale, lineLimit: Math.min(lines, most), whole: lines <= most }; })); return all.find(x => x.whole) ?? all.at(-1); };
const REGULAR = 1.06, NAME = [[28, 1, 0.72], [20, 2, 0.85], [17, 2, 0.9], [15, 2, 0.87], [13, 3], [15, 1, 0.73]], SMALL = [[15, 1, 0.87], [15, 2], [13, 2], [13, 3], [15, 1, 0.73]];

const isMap = x => !!x && typeof x === "object" && !Array.isArray(x), text = (x, n) => (typeof x === "string" ? x.trim().slice(0, n) : "");

// Both rows of the sheet, each a name and then JSON. A sheet that is used for something else is left alone, and what is broken counts as not there.
const NAMES = ["Fra Sving", "Fra widgeten"], DAYS = 14, PATIENCE = 8000;
const rowsOf = ({ data: d }) => {
  if (!isMap(d) || typeof d.range !== "string" || !(d.values === undefined || Array.isArray(d.values))) throw new Error("Arket svarte i en annen form");
  return NAMES.map((name, i) => { const row = d.values?.[i], [a = "", b = ""] = Array.isArray(row) ? row : [];
    if ((a || b) && (a !== name || (b && b[0] !== "{"))) throw new Error("Arket er i bruk til noe annet");
    try { const x = JSON.parse(b); return isMap(x) ? x : {}; } catch { return {}; } }); };
const bagOf = x => (Array.isArray(x) ? x : []).filter(h => isMap(h) && text(h.id, 40) && text(h.name, 40)).slice(0, 14).map(h => ({ id: text(h.id, 40), name: text(h.name, 40), cue: text(h.cue, 120), lay: text(h.lay, 120),
  slot: [0, 1, 2].includes(h.slot) ? h.slot : 0, days: Number.isInteger(h.days) ? h.days : 127, color: Object.hasOwn(TRACE, h.color) ? h.color : "hvit", from: text(h.from, 10) }));
// Strokes are { day: { id: [what, when] } }: "f" is hit, "l" is laid up, and "" is taken back.
const strokesOf = x => Object.fromEntries(Object.entries(isMap(x) ? x : {}).filter(([key, day]) => /^\d{4}-\d\d-\d\d$/.test(key) && isMap(day))
  .map(([key, day]) => [key, Object.fromEntries(Object.entries(day).filter(([, s]) => Array.isArray(s) && ["f", "l", ""].includes(s[0]) && Number.isFinite(s[1])).map(([id, [v, at]]) => [id, [v, at]]))]));
// What was ticked off here, on this phone or another, and the app has not heard of. Whoever was out last is right, but when both say the same the app's stroke stands.
const unheard = (done, ...from) => { const all = {};
  for (const strokes of from) for (const [key, day] of Object.entries(strokes)) for (const [id, [v, at]] of Object.entries(day)) {
    const app = done[key]?.[id];
    if (!(app && (app[0] === v || app[1] >= at)) && !(all[key]?.[id]?.[1] >= at)) all[key] = { ...all[key], [id]: [v, at] };
  }
  return all; };

// The day starts at 4, so a stroke after midnight belongs to the evening before.
const startOf = ctx => { const [, h, m = 0] = /^\s*(\d{1,2})(?:[:.](\d\d))?/.exec(settingsOf(ctx).dayStart) ?? [], at = h * 60 + +m; return at <= 480 ? at : 240; };
const keyOf = day => new Date(day * DAY).toISOString().slice(0, 10), weekday = day => (partsOf(day).weekday + 6) % 7;
const planOf = (s, day) => { const key = keyOf(day);
  return s.plan[key]?.map(id => s.bag.find(h => h.id === id)).filter(Boolean) ?? s.bag.filter(h => (h.days >> weekday(day)) & 1 && h.from <= key).sort((a, b) => a.slot - b.slot); };

const today = ctx => {
  const s = ctx.state, d = new Date(ctx.now), night = d.getHours() * 60 + d.getMinutes() < startOf(ctx), hour = night ? 24 : d.getHours(), short = ctx.family === "small";
  const day = dayOf(ctx.now, ctx.timeZone) - (night ? 1 : 0), key = keyOf(day), slot = hour >= 17 ? 2 : hour >= 11 ? 1 : 0, late = hour >= 21, on = key + (late ? 3 : slot);
  const got = Object.fromEntries(Object.entries({ ...s.done[key], ...s.ticks[key] }).filter(([, [v]]) => v)), plan = planOf(s, day);
  // What was left behind comes before the evening's own strokes, until 9 in the evening.
  const turn = late ? [2, 1, 0] : slot === 1 ? [1, 0, 2] : [0, 1, 2];
  const inTurn = [...plan].sort((a, b) => turn.indexOf(a.slot) - turn.indexOf(b.slot)), open = inTurn.filter(h => !got[h.id]), hits = plan.filter(h => got[h.id]).sort((a, b) => got[a.id][1] - got[b.id][1]);
  // The arrow turns to another stroke. An open one stays until the next part of the day, one that is hit for a few minutes.
  const pick = s.pick?.on === on ? s.pick : null, next = open.find(h => h.id === pick?.id) ?? open[0], seen = (short || ctx.family === "medium") && ctx.now - pick?.at < UNDO ? hits.find(h => h.id === pick.id) : undefined, show = seen ?? next;
  const order = [...open, ...hits], ahead = next ? order[(order.indexOf(show) + 1) % order.length] : seen && hits[hits.indexOf(seen) - 1], last = hits.at(-1);
  const lost = Object.entries(s.ticks).flatMap(([key, day]) => Object.entries(day).filter(([id, [, at]]) => s.sent[key]?.[id]?.[1] !== at)).length, waits = WAITS[Math.min(lost, 4)], brief = /small|large|extra/.test(ctx.family) && waits && [waits];
  const time = at => formatOf(ctx.locale, { hour: "2-digit", minute: "2-digit", hourCycle: ctx.units.hours === 12 ? "h12" : "h23", timeZone: ctx.timeZone }).format(new Date(at));
  // Later in the day the cue has passed. Then it says that the small version will do. What is too long to stand whole has a shorter one after it.
  const say = h => (got[h.id] ? [(got[h.id][0] === "l" ? "Lagt opp " : "Slått ") + time(got[h.id][1])] : h.slot < slot && h.lay ? [h.lay + " holder", "Den lille versjonen holder", "Litt holder"] : h.cue ? ["Etter " + h.cue, WHEN[h.slot]] : [WHEN[h.slot]]);
  const free = [1, 2, 3, 4, 5, 6, 7].find(n => planOf(s, day + n).length), then = free === 1 ? "i morgen" : "på " + formatOf("nb-NO", { weekday: "long", timeZone: "UTC" }).format(new Date((day + (free ?? 0)) * DAY));
  const words = !s.bag.length ? (s.at ? ["Sving", "Ingen bag ennå", ["Den kommer fra Sving"]] : ctx.loadError ? ["Sving", "Ingen bag nå", ["Ikke hentet"]] : ["Sving", "Ingen bag ennå", ["Den kommer om litt"]])
    : show ? [waits || (seen ? "På kortet" : OPEN[open.length]), show.name, !seen && brief || say(show)]
    : plan.length ? [waits || (ALL[plan.length] ?? "Alle slagene"), "I hull", brief || ["Du gjorde det\u00a0du\u00a0sa."]] : ["Ingen slag på planen", "Fri dag", [free ? "Neste hull er " + then : "Legg noe i bagen"]];
  return { day, key, on, hour, slot, got, plan, inTurn, hits, open, pick, next, seen, show, ahead, last, lost, time, words };
};

// Writes the widget's own row, all of it each time, so what did not get there comes along with the next one.
// The phone can want one more tap before it sends. Then the same is sent once more, and nothing is ticked off until it is.
const isArmed = ({ state: { armed }, now }, id, v) => !!armed && armed.id === id && armed.v === v && armed.until > now;
const send = async (ctx, id, v, strokes) => {
  const s = ctx.state, ticks = isArmed(ctx, id, v) ? s.armed.ticks : strokes;
  s.armed = null;
  try {
    const write = connector.call("update_values", { spreadsheetId: s.sheet, range: "A2:B2", values: [[NAMES[1], JSON.stringify({ v: 1, ticks })]] });
    await Promise.race([write, sleep(PATIENCE).then(() => { throw new Error("Arket svarte ikke"); })]);
    s.sent = ticks;
  } catch (e) { if (e?.confirm) s.armed = { id, v, ticks, until: ctx.now + 20000 }; }
  if (!s.armed) s.ticks = ticks;
};
const put = async (ctx, id, v) => {
  const s = ctx.state, { key, on } = today(ctx), { [key]: now = {}, ...rest } = s.ticks;
  await send(ctx, id, v, { ...Object.fromEntries(Object.entries(rest).sort().slice(1 - DAYS)), [key]: { ...now, [id]: [v, ctx.now] } });
  if (!s.armed) s.pick = v ? null : { on, id, at: ctx.now };
};

// The hole from the side: the air, the turf with the cup cut out of it, and a hop for each stroke. A hop is drawn when it is hit, and the ball lies where it ended.
const hole = (w, h, b, z, clear, { hits, open, next, slot }, o) => {
  const row = [...hits, ...(next ? [next] : []), ...open.filter(x => x !== next)], n = row.length, done = hits.length, step = Math.min(0.13, 0.48 / Math.max(1, n - 1)), { air, turf } = HOURS[slot], ball = 11 * z, pole = w - 41 * z, cup = pole - 6 * z;
  const lie = x => b - z * (4 * Math.sin(3.93 * x / w - 0.5) + 1.6 * Math.sin(7.54 * x / w)), under = x => lie(x) + z * (9 + 1.5 * Math.sin(6.28 * x / w + 1));
  const at = (x, y) => [+(x / w).toFixed(4), +(y / h).toFixed(4)], edge = (f, from, to, first = "L") => Array.from({ length: 19 }, (_, i) => { const x = from + (to - from) * i / 18; return [i ? "L" : first, ...at(x, f(x))]; });
  const draw = (d, o) => Path({ d, width: w, height: h, ...o }), up = pole => lie(pole) - 32 * z;
  const share = row.map((_, i) => 1 - i * step), whole = share.reduce((sum, x) => sum + x, 0), spots = share.reduce((all, x) => [...all, all.at(-1) + x / whole * (cup - 28 * z)], [28 * z]);
  const hop = i => { const [a, c] = [spots[i], spots[i + 1]], high = Math.min((c - a) * (n < 3 ? 1 : 0.8), (b - clear) * (1 - i * step)); return [["M", ...at(a, lie(a) - 1)], ["Q", ...at(a + (c - a) * 0.55, Math.min(lie(a), lie(c)) - 2 * high), ...at(c, lie(c) - 1)]]; };
  const x = n && done === n ? cup : spots[done], y = n && done === n ? under(cup) + 0.5 : lie(x);
  return ZStack({ align: "topLeading", width: w, height: h, frameAlign: "topLeading", label: open.length ? OPEN[open.length] : "Dagens hull", animation: { curve: "easeOut", duration: 0.7, value: done }, ...o },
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
  initialState: { sheet: "", at: 0, bag: [], plan: {}, done: {}, ticks: {}, sent: {}, pick: null, armed: null }, refreshMinutes: 30,
  settings: { dayStart: { title: "Dagen starter kl.", type: "text", default: "04:00" } },
  leftOut: { small: ["refresh", "send"], large: ["skip"], extraLarge: ["skip"] },   // the small one has "Send" too, but only when a stroke did not get to the sheet
  async load(ctx) {
    const d = storage.get("data", null), s = ctx.state;
    if (!isMap(d)) return;
    s.sheet = /^[\w-]{20,}$/.test(d.sheet) ? d.sheet : "";
    if (!s.sheet) return;
    const [app, here] = rowsOf(await connector.call("get_values", { spreadsheetId: s.sheet, range: "A1:B2" })), bag = bagOf(app.bag);
    if (bag.length || app.bag?.length === 0) { s.bag = bag; s.done = strokesOf(app.done); s.plan = Object.fromEntries(Object.entries(isMap(app.plan) ? app.plan : {}).filter(([, ids]) => Array.isArray(ids))); }
    s.sent = strokesOf(here.ticks);
    s.ticks = unheard(s.done, s.ticks, s.sent);
    s.at = ctx.now;   // the last good load
  },
  timeline(ctx) {
    const s = ctx.state, d = new Date(ctx.now), { last, got } = today(ctx), soon = [s.armed?.until, last && got[last.id][1] + UNDO, s.pick?.at + UNDO].filter(x => x > ctx.now), at = (minute, plus) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus, 0, minute, 1).getTime();
    const times = [startOf(ctx), 540, 660, 780, 1020, 1260].flatMap(m => [at(m, 0), at(m, 1)]).filter(x => x > ctx.now).sort((a, b) => a - b).slice(0, 6);
    return [...soon, ...times].sort((a, b) => a - b).map(x => ({ at: x, state: { armed: null } }));
  },
  relevantNow(ctx) { const { next, slot, hour } = today(ctx); return !!next && next.slot === slot && (hour < 9 || hour >= 21 || (hour >= 11 && hour < 13)); },
  actions: {
    async hit(ctx, { id, v }) { if (today(ctx).open.some(h => h.id === id)) await put(ctx, id, v); },   // else it was a tap on an old picture
    async undo(ctx, { id }) { if (today(ctx).got[id]) await put(ctx, id, ""); },
    async send(ctx) { await send(ctx, "", "send", ctx.state.ticks); },
    skip(ctx, { id }) { ctx.state.pick = id ? { on: today(ctx).on, id, at: ctx.now } : null; },
    async refresh(ctx) { await widget.load(ctx); },
  },
  render(ctx) {
    const s = ctx.state, W = ctx.width, H = ctx.height, f = ctx.family, small = f === "small", now = today(ctx), { plan, inTurn, hits, pick, next, seen, show, ahead, last, lost, got, time, words: [over, title, lines] } = now, n = plan.length, fresh = h => ctx.now - got[h.id][1] < UNDO;
    const { earth } = HOURS[now.slot], { t, second, main, quiet, round, root } = system({ ground: earth, ink: WHITE, gray: GRAY }), base = { ...root, spacing: 0, padding: 8 };
    // The name and the line under it, as fit() found them.
    const set = ({ text, font, minScale, lineLimit }, weight = "regular", o) => t(text, font, weight, { minScale, lineLimit, lineGap: 0, ...LEFT, privacy: !!show, ...o }), big = head => set(head, small ? "semibold" : "bold", { accentable: true }), sub = line => set(line, "regular", { color: GRAY });
    // What writes in the sheet says so in words, and says when the phone wants one more tap.
    const press = (key, label, action, id, v, o) => (isArmed(ctx, id, v) ? key("Trykk igjen", action, { id, v }, { ...o, font: 13 }) : key(label, action, { id, v }, o));
    const lay = o => press(quiet, "Legg opp", "hit", next.id, "l", o), again = () => (s.bag.length ? round("arrow-clockwise", "Hent på nytt", "refresh", {}) : null);
    // A day that is done has no large key, but for what did not get to the sheet.
    const key = o => (seen ? press(quiet, "Angre", "undo", seen.id, "", { ...o, height: 36 }) : next ? press(main, "Slått", "hit", next.id, "f", o) : !s.bag.length ? main("Hent på nytt", "refresh", {}, o) : lost ? press(main, "Send", "send", "", "send", o) : null);
    // One small key beside it: back to the stroke in the first minutes after it, else on to the next one of the day. When the day is done it goes back, stroke by stroke.
    const right = (label, h) => round("caret-right", label, "skip", { id: h?.id }), left = h => round("caret-left", "Forrige slag", "skip", { id: h.id });
    const turn = seen ? (next ? right("Neste slag", ahead) : ahead ? left(ahead) : right("Tilbake")) : next && n > 1 && (next.id === pick?.id || !last || !fresh(last)) ? right("Neste slag", ahead) : last ? left(last) : null;

    if (small) { const o = { maxWidth: "infinity", padding: 0 }, side = turn ?? (n ? null : again()), keyed = key(o), room = keyed ? 122 : 86, head = fit([title], room, SMALL), line = head.lineLimit < 3 && fit(lines, room * REGULAR, [[13, 3 - head.lineLimit]]);
      const text = VStack({ align: "leading", spacing: 4, ...LEFT }, big(head), line && sub(line)), low = !keyed || head.lineLimit + line.lineLimit !== 2;
      return ZStack({ ...base, padding: 0, align: "topLeading" }, hole(W, H, (low ? 35 : 50) + (keyed ? 0 : 44), 0.82, 12, now), VStack({ align: "leading", spacing: 8, ...FULL, frameAlign: "bottomLeading", padding: { bottom: 16 } },
        keyed ? HStack({ ...LEFT, padding: { horizontal: 20 } }, text) : null, HStack({ spacing: 8, align: keyed ? "center" : "bottom", ...(keyed ? { height: 36 } : {}), maxWidth: "infinity", padding: { leading: keyed ? 16 : 20, trailing: 16 } }, keyed ?? text, side && HStack({ width: 32, height: 36 }, side)))); }

    if (f === "medium") { const o = { maxWidth: "infinity", padding: 0 }, head = fit([title], 166, NAME), tall = head.lineLimit > 1, line = fit(lines, 166 * REGULAR, tall ? [[15, 1, 0.87]] : [[15, 1, 0.87], [15, 2]]);
      return VStack({ ...base, spacing: 8 }, hole(W, 70, 54, 1, 12, now, { margin: -8 }), HStack({ spacing: 12, align: "bottom", ...FULL, padding: { leading: 12, trailing: 8, bottom: 8 } },
        VStack({ align: "leading", spacing: 2, ...FULL, frameAlign: "bottomLeading", padding: { bottom: 4 } }, tall || line.lineLimit > 1 ? null : second(over, 15, LEFT), big(head), sub(line)),
        VStack({ spacing: 8, width: 128, height: 76, frameAlign: "top" }, HStack({ spacing: 8, height: 36, maxWidth: "infinity" }, key(o) ?? Spacer(), turn), HStack({ spacing: 8, height: 32, maxWidth: "infinity" }, next && !seen ? lay(o) : Spacer(), again())))); }

    // What waits in the week ahead: a dot for each stroke, in the color of its habit, in two columns on days with more than seven.
    const days = [1, 2, 3, 4, 5, 6, 7].map(d => planOf(s, now.day + d)), most = Math.max(1, ...days.map(day => day.length)), across = most > 7 ? 2 : 1, down = Math.ceil(most / across), tall = down * 12 - 3;
    const dot = fill => Circle({ fill, width: 9, height: 9 }), pile = list => VStack({ spacing: 3, height: tall, frameAlign: "bottom" }, list.reverse()), column = day => (day.length ? HStack({ spacing: 3 }, [0, 1].slice(0, across).map(i => day.slice(i * down, (i + 1) * down)).filter(list => list.length).map(list => pile(list.map(h => dot(TRACE[h.color]))))) : pile([dot({ color: WHITE, opacity: 0.2 })]));
    const week = VStack({ align: "leading", spacing: 8, height: tall + 67, frameAlign: "topLeading", padding: { horizontal: 12, top: n ? 0 : 10 }, maxWidth: "infinity" }, t("Uka videre", 17, "semibold"), HStack({ spacing: 0, label: "Slag per dag den neste uka" }, days.map((day, i) => VStack({ spacing: 6, maxWidth: "infinity" }, column(day), second(WEEK[weekday(now.day + i + 1)], 13)))));
    // The next stroke stands over the hole, and the rows under it: seven on a page, or six and the page buttons in the large one.
    const wide = f === "extraWide", large = f === "large", paged = n > 7, high = paged ? 34 : Math.min(48, (large || wide ? 60 : 64) - 4 * n), room = paged ? high * (large || wide ? 6 : 7) + 28 : n ? high * n : 10;
    const pill = { width: next ? 88 : 108, padding: 0 }, side = !next ? key(pill) : wide ? null : lay(pill), corner = s.bag.length ? 40 : 0, head = fit([title], W - 40 - corner - (side ? pill.width + 12 : 0), n > 5 ? NAME.filter(([font]) => font !== 20) : NAME), line = fit(lines, (W - 84) * REGULAR, [[15, 1, 0.87]]);
    const least = Math.max(36, Math.ceil(head.font * 1.2) * head.lineLimit) + 42, under = wide && n ? Math.max(room, tall + 131) : room, extra = s.bag.length > 0 && (large ? n < 3 : !wide || !n) && H - under - tall - 73 >= least + 40 ? week : null, top = Math.max(least + 40, H - under - (extra ? tall + 73 : 6) - (s.bag.length ? 0 : 8));
    const above = ZStack({ align: "topTrailing", margin: -8 }, ZStack({ align: "topLeading" }, hole(W, top, top - 22, 1.18, least, now), VStack({ align: "leading", spacing: 2, padding: { top: 16, horizontal: 20 }, ...LEFT }, HStack({ align: "top", spacing: 12, padding: { trailing: corner }, ...LEFT }, big(head), side), HStack({ width: W - 84 }, sub(line)))), HStack({ padding: { top: 16, trailing: 14 } }, again()));
    // A row: the color of the habit, its name, when it was hit, and a box that is ticked and taken back in the same place.
    const row = h => { const is = got[h.id], color = TRACE[h.color], free = (wide ? (W - 24) / 2 : W - 16) - 24 - 22 - 76, name = fit([h.name], free, [[15, 1], [13, 2]]), when = is && [(is[0] === "l" ? "Lagt opp " : "") + time(is[1]), time(is[1])].find(x => widthOf(h.name, 15) + widthOf(x, 13) + 12 < free);
      return HStack({ spacing: 12, height: high, ...LEFT }, Circle({ fill: color, width: 10, height: 10 }), HStack({ spacing: 8, height: high, ...LEFT }, set(name, "semibold", { privacy: true, ...(is ? { color: GRAY } : {}) }), when ? second(when, 13, { privacy: true, layoutPriority: 1 }) : null,
        Toggle({ isOn: !!is, style: "check", tint: color, action: is ? "undo" : "hit", args: { id: h.id, v: "f" }, font: 17, width: 68, height: high, frameAlign: "trailing" }, isArmed(ctx, h.id, is ? "" : "f") ? t("Trykk igjen", 13, "semibold", { lineLimit: 2, lineGap: 0 }) : t("Slått", 15, "semibold", is ? { color: GRAY } : {})))); };
    // On pages, what is left comes first. A row that was just ticked stays under the finger for some minutes. The rows of a page fill it, or the phone makes them all smaller to take in one more.
    const frame = H - top - (extra ? tall + 67 : 0), rest = frame - 24 - Math.floor((frame - 28) / high) * high;
    const rows = n ? List({ id: "slag", spacing: 0, padding: { horizontal: 12, bottom: paged ? rest : 0 } }, (paged ? [...inTurn.filter(h => !got[h.id] || fresh(h)), ...hits.filter(h => !fresh(h))] : plan).map(row)) : null;
    if (wide && n) return VStack({ ...base, frameAlign: "top" }, above, HStack({ align: "top", spacing: 8, ...FULL }, VStack({ align: "leading", spacing: 12, ...FULL, frameAlign: "topLeading", padding: { top: 10 } }, next ? HStack({ spacing: 8, height: 40, padding: { horizontal: 8 } }, key({ height: 40, width: 132, padding: 0 }), lay(pill)) : null, week), rows));
    return VStack({ ...base, frameAlign: "top" }, above, rows, extra);
  },
  // Beside the clock, where the phone is picked up.
  lockScreen: {
    circular: ctx => { const { plan, hits, open } = today(ctx); return open.length ? Gauge({ value: hits.length, max: plan.length, valueLabel: String(open.length), label: "igjen", style: "circularCapacity" }) : plan.length ? Icon("check", { font: 28, weight: "semibold", label: "I hull" }) : Icon("golf", { font: 28, label: "Ingen slag på planen" }); },
    rectangular: ctx => { const { words: [, title, lines], next } = today(ctx), head = fit([title], ctx.width, [[15, 1, 0.87], [15, 2, 0.87], [13, 3], [15, 1, 0.73]]), line = head.lineLimit < 3 && fit(lines, ctx.width * REGULAR, [[15, 1, 0.87], [15, 3 - head.lineLimit]]);
      const set = ({ text, font, minScale, lineLimit }, o) => Text(text, { font, minScale, lineLimit, ...LEFT, privacy: !!next, ...o });
      return VStack({ align: "leading", spacing: 0, ...LEFT }, set(head, { weight: "semibold" }), line && set(line, { color: "secondary" })); },
    inline: ctx => { const { words: [over, title], next } = today(ctx); return Text((next ? ["Neste slag: " + title, "Neste: " + title, over] : [title]).find(x => x.length <= 24) ?? over, { privacy: !!next }); },
  },
};
widget.extraWide = ctx => widget.render(ctx);
