// The look of each course: flat colours for the maps, and ground, sky and horizon for the scene.

export const THEMES = {
  furumo: {
    map: { rough: '#2F6B43', fairway: '#7CC06A', green: '#B5E38C', sand: '#F1E2B8', water: '#6FB7D6', tree: '#1F4F33' },
    rough: ['#4B7A35', '#6C9440', '#365F2E'], fairway: ['#8CC152', '#7AB148'], green: ['#A9D96C', '#9DD062'],
    sand: '#F0DFB4', shore: '#6E6245', water: ['#1F5568', '#7DBBC4'], blade: ['#3C6A2C', '#A3BC57'], bloom: '#C77BA6',
    hills: { kind: 'forest', colors: ['#3E6B4E', '#5F8A78', '#8FB0AE'] },
    ball: '#FFFFFF', cloth: '#E5484D', tufts: 1,
  },
  ytterst: {
    map: { rough: '#8C9A5B', fairway: '#9CC46B', green: '#C9E693', sand: '#F3E6C3', water: '#2F7F9E', tree: '#B7AE6A' },
    rough: ['#9A9A55', '#B4A964', '#7B8748'], fairway: ['#A3C35C', '#94B652'], green: ['#B9DB78', '#ADD16D'],
    sand: '#F2E5C4', shore: '#D9C79C', water: ['#14506B', '#6FB6C4'], blade: ['#85883F', '#DCCB84'], bloom: '#E7C9D9',
    hills: { kind: 'islands', colors: ['#5E7F86', '#83A2AA', '#AEC5CB'] },
    ball: '#FFFFFF', cloth: '#F2B632', tufts: 1.3, clouds: 0.75,
  },
  vidda: {
    map: { rough: '#A56A34', fairway: '#93B45A', green: '#C6DC82', sand: '#EADDBB', water: '#5C9BC0', tree: '#C9822E' },
    rough: ['#A3662F', '#C08A3C', '#7E5A33'], fairway: ['#A9B955', '#9BAC4C'], green: ['#C0D470', '#B4C966'],
    sand: '#E6D9B8', shore: '#6B5A45', water: ['#1D4E6E', '#7DB4CC'], blade: ['#8A5A2A', '#DDAF55'], bloom: '#B8433A',
    hills: { kind: 'mountains', colors: ['#7A5F4E', '#7F8794', '#A9B7C6'], snow: '#F4F7FA' },
    ball: '#FFFFFF', cloth: '#D8432F', tufts: 1.1,
  },
  rimfrost: {
    map: { rough: '#C9D9E9', fairway: '#F8FBFF', green: '#BFD9F2', sand: '#93B4D4', water: '#6FA6D4', tree: '#5E86A8' },
    rough: ['#DCE7F2', '#EEF4FA', '#C5D6E8'], fairway: ['#FFFFFF', '#EDF4FB'], green: ['#CFE4F7', '#C1DAF2'],
    sand: '#A9C5E0', shore: '#B9CFE3', water: ['#5E93BE', '#C6E0F2'], blade: ['#B7A98A', '#E3D8BD'], bloom: '#C9B07A',
    hills: { kind: 'forest', colors: ['#8AA6C1', '#A9BFD5', '#C9D8E6'] },
    ball: '#FF7A1A', cloth: '#E5484D', tufts: 0.25, snow: true,
  },
  midnatt: {
    map: { rough: '#5D8B57', fairway: '#97C46B', green: '#C7E68F', sand: '#F5E3C8', water: '#4C7FA6', tree: '#3D6B45' },
    rough: ['#668A4A', '#86A054', '#4C7143'], fairway: ['#9CC45C', '#8DB752'], green: ['#B6DB78', '#AAD16E'],
    sand: '#F3E2C6', shore: '#CDBB9A', water: ['#1C4468', '#86AFC9'], blade: ['#55793C', '#BBBF66'], bloom: '#E58FB0',
    hills: { kind: 'peaks', colors: ['#54627F', '#76809D', '#A79DB3'], snow: '#F6EFF3' },
    ball: '#FFFFFF', cloth: '#E93D6E', tufts: 1.1,
  },
  rodsand: {
    map: { rough: '#CF7B4F', fairway: '#86BE62', green: '#B9E07F', sand: '#F5D9AE', water: '#4FB3C4', tree: '#7C8F4E' },
    rough: ['#CB7647', '#DD9160', '#B25F3A'], fairway: ['#8FC158', '#80B34E'], green: ['#AEDC72', '#A1D167'],
    sand: '#F6DDB2', shore: '#C98A5C', water: ['#1C7383', '#8FD6D6'], blade: ['#B2813F', '#E7C27A'], bloom: '#F4D25A',
    hills: { kind: 'mesas', colors: ['#B35F41', '#C98566', '#DDB299'] },
    ball: '#FFFFFF', cloth: '#1E88A8', tufts: 0.45,
  },
};

// Four kinds of light. It is always early summer here, so the night is never quite dark.
// sun: azimuth from the direction of play (left is negative) and height, in degrees.
const LIGHT = {
  dawn: { top: '#6FA3DA', mid: '#F3C9BC', low: '#FFE6CB', sun: '#FFDDB8', sunSize: 1, az: 66, el: 19, power: 4.6, fill: 2.05, sky: '#CBDCF5', bounce: '#B9A27E', night: 0 },
  day: { top: '#3E8DDB', mid: '#8FC8F0', low: '#DDEEF5', sun: '#FFF4DE', sunSize: 0.6, az: -118, el: 47, power: 3.1, fill: 1.7, sky: '#CFE6FA', bounce: '#8C9A6A', night: 0 },
  dusk: { top: '#5E90CB', mid: '#F2C3A0', low: '#FFE0A8', sun: '#FFC987', sunSize: 1, az: -70, el: 17, power: 5.8, fill: 2.3, sky: '#CFDAF2', bounce: '#BDA66E', night: 0 },
  night: { top: '#24427E', mid: '#748CC4', low: '#F0BBA6', sun: '#D3DAFF', sunSize: 0.4, az: -48, el: 27, power: 1.7, fill: 1.9, sky: '#93A9E2', bounce: '#6E7199', night: 1 },
};
const HOURS = [[0, 'night'], [3.4, 'night'], [5.4, 'dawn'], [8, 'day'], [17, 'day'], [20.2, 'dusk'], [21.6, 'dusk'], [23.2, 'night'], [24, 'night']];

const OVERRIDES = {
  ytterst: { day: { top: '#5B9BD0', mid: '#A9CFE6', low: '#E6EFF1' } },
  vidda: { day: { top: '#2F7ECF', mid: '#86C0EA', low: '#E3EDEF' } },
  rimfrost: {
    dawn: { top: '#7EA4D6', mid: '#EFC9D2', low: '#FBE3DC', bounce: '#B9C6E0' },
    day: { top: '#6FA9DE', mid: '#B4D6F0', low: '#F0F5F9', az: -78, el: 26, sky: '#DCEBFA', bounce: '#DCE8F4', fill: 2.5, power: 3.5 },
    dusk: { top: '#6C8FC6', mid: '#E9BCC4', low: '#FBD9C6', bounce: '#C4C4DC' },
    night: { top: '#1B2F62', mid: '#4C6BAE', low: '#B9C6E6', bounce: '#8FA3D2', fill: 1.9, power: 1.5 },
  },
  midnatt: {
    day: { top: '#4F97D6', mid: '#A6CBE6', low: '#FBE9DB' },
    dusk: { top: '#6B86BE', mid: '#F2B9A4', low: '#FFD6A0' },
    night: { top: '#4C67A6', mid: '#E7A2A5', low: '#FFD09A', sun: '#FFBE94', az: -48, el: 14, power: 5.4, fill: 2.3, sky: '#CFC6E8', bounce: '#C09A92', night: 0.3, sunSize: 1.2 },
  },
  rodsand: { day: { top: '#3B88CC', mid: '#93C3E2', low: '#F8E7CD', bounce: '#C98A5E' } },
};

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a + (b - a) * t;
const mixHex = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(mix(v, rgb(b)[i], t) * 255).toString(16).padStart(2, '0')).join('');

export function lightAt(courseId, hour) {
  const h = ((hour % 24) + 24) % 24;
  let i = HOURS.length - 2;
  while (HOURS[i][0] > h) i--;
  const [t0, a] = HOURS[i], [t1, b] = HOURS[i + 1], t = (h - t0) / (t1 - t0);
  const get = (name) => ({ ...LIGHT[name], ...OVERRIDES[courseId]?.[name] });
  const from = get(a), to = get(b);
  // The sun does not sweep across the sky while the light changes; it is hidden by the mix.
  return Object.fromEntries(Object.keys(from).map((k) => [k, typeof from[k] === 'string' ? mixHex(from[k], to[k], t) : mix(from[k], to[k], t)]));
}
