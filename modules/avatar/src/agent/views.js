// What an agent looks at (agent.js): from where, how near, and with which expression.
import { listed, no, said, same } from '@/words.js';
import { pictureSheet } from '@/stage/sheet.js';
import { STATES } from '../states/show.js';
import { named, wornNow } from './steps.js';

/** Where one looks from, as degrees round her to her own left and up from level. */
const FROM = /** @type {Record<string, number[]>} */ ({ front: [0, 0], left: [90, 0], back: [180, 0], right: [-90, 0], 'front-left': [40, 8], 'front-right': [-40, 8], 'back-left': [140, 8], 'back-right': [-140, 8] });
/** The usual ones that come near. */
const NEAR = /** @type {Record<string, { from: string, near: string }>} */ ({ face: { from: 'front', near: 'face' }, 'face-left': { from: 'left', near: 'face' }, eyes: { from: 'front', near: 'eyes' }, hands: { from: 'front', near: 'hands' }, feet: { from: 'front-left', near: 'feet' } });
export const VIEWS = [...Object.keys(FROM), ...Object.keys(NEAR)];
export const USUAL = ['front', 'left', 'back'];
const PLACES = ['face', 'eyes', 'hands', 'feet'];

const wayTo = (/** @type {number} */ around, /** @type {number} */ up) => { const a = (around * Math.PI) / 180, u = (up * Math.PI) / 180; return [Math.sin(a) * Math.cos(u), Math.sin(u), Math.cos(a) * Math.cos(u)]; };

/**
 * One view an agent asks for → { name, way, at?, size?, state?: the expression she has in it }. It throws with what is wrong.
 * whereIs: the stage's; ch: the character's state
 */
export function viewOf(/** @type {any} */ v, /** @type {{ whereIs: (what: string | string[]) => { at: number[], size: number } | null, ch: any }} */ { whereIs, ch }) {
  const wrong = () => no(`There is no view ${JSON.stringify(v)}. There are: ${VIEWS.join(', ')}, or { "around": 60, "up": 10, "near": "face", "expression": "happy" }`);
  const o = typeof v === 'string' ? (NEAR[v] ? { ...NEAR[v] } : FROM[v] ? { from: v } : wrong()) : v && typeof v === 'object' ? v : wrong();
  let name = typeof v === 'string' ? v : '', a = 0, up = 0;
  if (o.from !== undefined || o.view !== undefined) { const w = String(o.from ?? o.view); if (NEAR[w]) return viewOf({ ...o, view: undefined, ...NEAR[w] }, { whereIs, ch }); const f = FROM[w] ?? wrong(); [a, up] = f; name ||= w; }
  else if (o.around !== undefined || o.up !== undefined) { a = Number(o.around ?? 0); up = Number(o.up ?? 0); if (!Number.isFinite(a) || !Number.isFinite(up) || Math.abs(up) > 89) wrong(); name = `${said(a, 0)}° round, ${said(up, 0)}° up`; }
  const view = /** @type {any} */ ({ name: name || 'front', way: wayTo(a, up) });
  if (o.near !== undefined) {
    const near = String(o.near), place = PLACES.find((p) => same(p, near)), of = place ? null : named(wornNow(ch), near, `part of her or thing she wears (${PLACES.join(', ')})`), p = whereIs(place === 'eyes' || place === 'face' ? 'head' : place ?? [of.id]);
    if (!p) no(`${of?.name ?? place} can’t be found on the stage`);
    const at = [...(/** @type {any} */ (p)).at]; if (place === 'eyes') at[1] -= 0.035;
    Object.assign(view, { at, size: place === 'eyes' ? 0.15 : place === 'face' ? 0.3 : Math.max(0.12, /** @type {any} */ (p).size * 1.2) }); if (typeof v !== 'string') view.name = `${of?.name ?? place}, ${view.name}`;
  }
  if (o.expression !== undefined) { view.state = STATES.find((/** @type {string} */ s) => same(s, String(o.expression))) ?? no(`\`expression\` is one of ${listed([...STATES])}`); view.name += `, ${view.state}`; }
  return view;
}

/** Several views in one picture. shots: the stage's; mood: (state | null) => void, shows her with an expression → a PNG in base64 */
export async function sheetOf(shots, /** @type {any[]} */ views, { width, plain, mood }) {
  const near = views.every((v) => v.size), height = Math.round(width * (near ? 1 : 1.5)), sheet = pictureSheet(views.map((v) => v.name), width, height);
  await shots({ width, height, plain, views: views.map((v) => ({ way: v.way, at: v.at, size: v.size, before: () => mood(v.state ?? null) })), each: (/** @type {any} */ canvas, /** @type {number} */ i) => sheet.put(canvas, i) });
  return sheet.picture();
}
