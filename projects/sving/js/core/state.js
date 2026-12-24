// The shape of everything the app remembers. Each entity carries t, the time it was last changed,
// so two devices can be merged one entity at a time.

export const VERSION = 1;
export const MAX_PER_DAY = 5;
export const MAX_IN_BAG = 14;
export const HOLES = 18;
export const MULLIGANS = 2;

export function emptyState(start) {
  return {
    v: VERSION,
    gen: 0, // goes up when everything is started over or restored, so old copies elsewhere give way
    start,
    settings: { golf: null, why: null, dayStart: 4, sound: true, haptics: true, look: 'auto', tips: {}, seen: null, t: 0 },
    habits: {},
    days: {},
    waters: {},
    courses: ['furumo'],
    signed: {},
    closed: [],
  };
}
