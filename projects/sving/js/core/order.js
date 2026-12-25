// The list where the habits are put in order: a heading and a card for each part of the day, and every row the same height.
// It is worked out here instead of measured on the screen, so the row under the finger never has to be moved in the page.
// parts holds the ids of the morning, the day and the evening.

export const ROW = 58, HEAD = 34, GAP = 24;

// Where everything lies, from the top. A part with nothing in it keeps room for one row, so there is somewhere to drop.
export function arrange(parts) {
  const cards = [], tops = {};
  let y = 0;
  for (const ids of parts) {
    const top = y + HEAD, height = Math.max(1, ids.length) * ROW;
    ids.forEach((id, i) => { tops[id] = top + i * ROW; });
    cards.push({ head: y, top, height });
    y = top + height + GAP;
  }
  return { cards, tops, height: y - GAP };
}

// The same list with a habit in every place it could have, from the top.
function places(parts, id) {
  const rest = parts.map((ids) => ids.filter((x) => x !== id));
  return rest.flatMap((ids, slot) => Array.from({ length: ids.length + 1 }, (_, i) => rest.map((l, s) => (s === slot ? [...l.slice(0, i), id, ...l.slice(i)] : l))));
}

// A habit is held with its top at y, and goes where that is closest.
export function drop(parts, id, y) {
  const off = (p) => Math.abs(arrange(p).tops[id] - y);
  return places(parts, id).reduce((best, p) => (off(p) < off(best) ? p : best));
}

// One step up or down, and on into the next part of the day.
export function step(parts, id, by) {
  const all = places(parts, id), at = all.findIndex((p) => p.every((ids, s) => ids.join() === parts[s].join()));
  return all[Math.max(0, Math.min(all.length - 1, at + by))];
}
