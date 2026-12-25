// The time of day of a scene: one slider that sets the sun, the sky and the light that comes from all round. The scene keeps
// only the settings that come of it (VRMX-S: a DirectionalLight and an Environment), and the hour is read back from them, so
// there is nothing beside them that could disagree. A scene whose light somebody set another way has no hour.
import { Color, Matrix4, Quaternion, Vector3 } from 'three';

/**
 * The day, by the hour: the sun's strength and colour, the sky over it and at the horizon, and what comes from all round.
 * Between two of these everything goes over evenly.
 */
const DAY = [
  { h: 0, sun: 0.35, color: '#9db4dd', top: '#0b1430', low: '#1d2a4a', round: 0.12, tint: '#8fa3cc', room: 0.1 },
  { h: 5, sun: 0.3, color: '#9db4dd', top: '#131d40', low: '#39436a', round: 0.14, tint: '#93a4cc', room: 0.1 },
  { h: 6.25, sun: 0.7, color: '#ffb27a', top: '#4a6296', low: '#f0b99a', round: 0.3, tint: '#d9c4cc', room: 0.2 },
  { h: 8, sun: 1.9, color: '#ffe0b8', top: '#6f9bd1', low: '#e6e2dc', round: 0.55, tint: '#fff6ea', room: 0.36 },
  { h: 12, sun: 2.6, color: '#fff4e2', top: '#5f93d3', low: '#dbe7f2', round: 0.72, tint: '#ffffff', room: 0.42 },
  { h: 16, sun: 2.3, color: '#ffe9c4', top: '#6a97cf', low: '#e8e4da', round: 0.65, tint: '#fff8ec', room: 0.4 },
  { h: 18.75, sun: 1.1, color: '#ff9d5c', top: '#4d5f97', low: '#f2ab7c', round: 0.32, tint: '#e6c3b4', room: 0.22 },
  { h: 20, sun: 0.35, color: '#a9b4dd', top: '#18224a', low: '#4a4a72', round: 0.16, tint: '#98a4cc', room: 0.12 },
  { h: 24, sun: 0.35, color: '#9db4dd', top: '#0b1430', low: '#1d2a4a', round: 0.12, tint: '#8fa3cc', room: 0.1 },
];
/** The day's length: before and after it the light is the moon's, which stands still. */
const RISE = 5.6, SET = 19.4;
export const STEP = 0.25;
/** The times people name, for buttons and menus. */
export const TIMES = [{ id: 'morning', name: 'Morning', hour: 8 }, { id: 'noon', name: 'Noon', hour: 12.5 }, { id: 'evening', name: 'Evening', hour: 18.75 }, { id: 'night', name: 'Night', hour: 23 }];

const two = (/** @type {number} */ v) => Math.round(v * 100) / 100;

/** Where the light comes from at an hour: up in the east (+X), over the front (+Z) at noon, down in the west. */
function sunAt(hour) {
  if (hour <= RISE || hour >= SET) return new Vector3(-0.45, 0.75, 0.55).normalize();
  const k = (hour - RISE) / (SET - RISE), a = Math.PI * k, up = Math.max(0.16, Math.sin(a) * 0.86);
  return new Vector3(Math.cos(a) * 0.9, up, 0.5).normalize();
}

/**
 * What the scene's nodes are set to at an hour.
 * @param {number} hour 0 to 24
 * @returns {{ sun: { q: number[], props: any }, sky: any }}
 */
export function daylight(hour) {
  const h = Math.round(Math.min(24, Math.max(0, hour)) / STEP) * STEP, i = Math.max(1, DAY.findIndex((d) => d.h >= h)), a = DAY[i - 1], b = DAY[i], k = (h - a.h) / (b.h - a.h);
  const mix = (/** @type {'sun' | 'round' | 'room'} */ key) => two(a[key] + (b[key] - a[key]) * k), shade = (/** @type {'color' | 'top' | 'low' | 'tint'} */ key) => `#${new Color(a[key]).lerp(new Color(b[key]), k).getHexString()}`;
  // a light shines along its node's -Z, so +Z looks at the sun
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(sunAt(h), new Vector3(), new Vector3(0, 1, 0)));
  return {
    sun: { q: q.toArray().map((v) => Math.round(v * 1e6) / 1e6 + 0), props: { color: shade('color'), intensity: mix('sun') } },
    sky: { background: 'gradient', skyTopColor: shade('top'), skyHorizonColor: shade('low'), ambientColor: shade('tint'), ambientIntensity: mix('round'), environmentIntensity: mix('room') },
  };
}

/** The hour a scene's light is that of, or null when it is none of these. @param {any} sun its DirectionalLight node @param {any} sky its Environment node */
export function hourOf(sun, sky) {
  if (!sun || !sky || sky.props?.background !== 'gradient') return null;
  const all = /** @type {number[]} */ ([]);
  for (let h = 0; h < 24; h += STEP) {
    const d = daylight(h), q = sun.transform?.q ?? [0, 0, 0, 1];
    if (d.sun.props.color === sun.props?.color && d.sun.props.intensity === sun.props?.intensity && d.sky.skyTopColor === sky.props.skyTopColor && d.sky.ambientIntensity === sky.props.ambientIntensity && d.sun.q.every((v, i) => Math.abs(v - q[i]) < 2e-5)) all.push(h);
  }
  return all.length ? all[0] : null;
}

/** 18.75 → "6:45 PM" */
export function clock(hour) { const m = Math.round(hour * 60) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }

/** Give a scene the light of an hour: its sun and its sky, new ones where it has none. @param {import('./furnish.js').Furnishing} f */
export function setHour(f, hour, label = 'Time of Day') {
  const d = daylight(hour), root = f.session.defaultParent(), sun = f.first('DirectionalLight'), sky = f.first('Environment'), under = root ? { parent: root } : {};
  f.steps(label, [
    ...(sun ? [f.with(sun.id, d.sun.props), { op: 'set', id: sun.id, path: 'transform', value: { ...sun.transform, q: d.sun.q } }]
      : [{ op: 'add', node: { id: free(f, 'sun'), type: 'DirectionalLight', name: 'Sun', ...under, transform: { q: d.sun.q }, props: { shadowPreset: 'high', shadowExtent: extent(f), ...d.sun.props } } }]),
    sky ? f.with(sky.id, d.sky) : { op: 'add', node: { id: free(f, 'sky'), type: 'Environment', name: 'Sky', ...under, props: d.sky } },
  ]);
}
const free = (/** @type {any} */ f, /** @type {string} */ id) => { let n = id, i = 2; while (f.node(n)) n = `${id}-${i++}`; return n; };
/** Half the width of what the sun's shadows cover: all of the scene. */
const extent = (/** @type {any} */ f) => { const s = f.world.box.getSize(new Vector3()); return Math.min(40, Math.max(6, Math.ceil(Math.hypot(s.x, s.z) / 2 + 1))); };
