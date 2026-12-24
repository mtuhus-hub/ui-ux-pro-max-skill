// The colours a habit can have. trace is the line in the air, tile the square in the lists.
export const COLORS = {
  gul: { name: 'Gul', trace: '#FFD23F', tile: '#EFA400' },
  oransje: { name: 'Oransje', trace: '#FF9A4D', tile: '#F0701E' },
  rod: { name: 'Rød', trace: '#FF6F66', tile: '#DF3A3E' },
  rosa: { name: 'Rosa', trace: '#FF86BD', tile: '#DE3F86' },
  lilla: { name: 'Lilla', trace: '#C3A0FF', tile: '#7F5BD0' },
  bla: { name: 'Blå', trace: '#6BB6FF', tile: '#2E78E0' },
  sjo: { name: 'Sjøgrønn', trace: '#4FDBEF', tile: '#128FA8' },
  mint: { name: 'Mint', trace: '#6CF2BC', tile: '#17976F' },
  hvit: { name: 'Hvit', trace: '#FFFFFF', tile: '#8E8E93' },
};
export const WATER = { trace: '#9BE7FF', tile: '#1A7FB0' };

export const trace = (c) => (COLORS[c] ?? COLORS.hvit).trace;
export const tile = (c) => (COLORS[c] ?? COLORS.hvit).tile;

// A colour for a new habit: the one it comes with if nobody has it, else the one that is used the least.
export function freeColor(habits, wish) {
  const used = Object.values(habits).filter((h) => !h.to).map((h) => h.color), count = (c) => used.filter((u) => u === c).length;
  if (wish && !count(wish)) return wish;
  return Object.keys(COLORS).reduce((a, b) => (count(b) < count(a) ? b : a));
}
