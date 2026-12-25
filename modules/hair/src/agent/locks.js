// The open hairstyle as an AI agent sees it (agent.js): its locks by name, each with where it grows, how long it is and where it ends. Plain maths, no three.js and no page.
//
// Two ways to say where something is, the same in every step and every answer:
//   on the head   around: degrees from the front, to the character's own left: 0 the forehead, 90 the left ear, 180 the back, -90 the right ear
//                 down: degrees from the top of the head: 0 the top, about 50 the hairline in front, 85 at the ears, 105 at the back
//   in the air    [x, y, z] in centimeters from the chin: x to the character's left, y up, z to the front. A height is a y: below the chin it is negative
// The document keeps metres from the head bone; only this file turns the one into the other.
import { sampleCurves } from '../core/wall.js';
import { locksOf, getGroup, getCurve } from '../core/document.js';
import { polylineLength } from '../core/curve.js';
import { add, sub, scale, length, normalize } from '../core/vec.js';

const DEG = Math.PI / 180;
export const no = (/** @type {string} */ text) => { throw new Error(text); };
export const said = (/** @type {number} */ v, digits = 1) => `${+v.toFixed(digits) + 0}`;
export const listed = (/** @type {any[]} */ all, most = 40) => (all.length ? all.slice(0, most).join(', ') + (all.length > most ? ` and ${all.length - most} more` : '') : 'none');
export const many = (/** @type {number} */ n, /** @type {string} */ one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const same = (/** @type {string} */ a, /** @type {string} */ b) => a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'base' }) === 0;

// ---- places ----
/** Head-bone metres → centimeters from the chin, and back. */
export const toCm = (/** @type {any} */ head, /** @type {number[]} */ p) => [p[0] * 100, (p[1] - head.chin) * 100, p[2] * 100];
export const fromCm = (/** @type {any} */ head, /** @type {number[]} */ p) => [p[0] / 100, head.chin + p[1] / 100, p[2] / 100];
export const heightOf = (/** @type {any} */ head, /** @type {number} */ y) => (y - head.chin) * 100;
/** The unit direction from the middle of the head at `around` and `down` degrees. */
export const wayTo = (/** @type {number} */ around, /** @type {number} */ down) => [Math.sin(down * DEG) * Math.sin(around * DEG), Math.cos(down * DEG), Math.sin(down * DEG) * Math.cos(around * DEG)];
/** Where a point is on the head: { around, down } in whole degrees. */
export function onHead(head, /** @type {number[]} */ p) {
  const v = sub(p, head.centre), r = length(v) || 1, down = Math.acos(Math.max(-1, Math.min(1, v[1] / r))) / DEG;
  return { around: Math.round(down < 1 ? 0 : Math.atan2(v[0], v[2]) / DEG) + 0, down: Math.round(down) };
}
/** The head's surface that way, `lift` metres off it. Where nothing was measured, a round head's. */
export function atHead(head, around, down, lift = 0) { const d = wayTo(around, down), r = head.surface?.radius(d) ?? head.surface?.size ?? 0.1; return add(head.centre, scale(d, r + lift)); }
/** A point kept `gap` metres off the head: moved straight out when it is nearer. */
export function offHead(head, /** @type {number[]} */ p, gap = 0.002) {
  const v = sub(p, head.centre), L = length(v), u = L > 1e-9 ? scale(v, 1 / L) : null, r = u && head.surface?.radius(u);
  return u && r && L < r + gap ? add(head.centre, scale(u, r + gap)) : p;
}
const SIDES = ['front', 'front left', 'left', 'back left', 'back', 'back right', 'right', 'front right'];
export const sideSaid = (/** @type {{ around: number, down: number }} */ w) => (w.down < 15 ? 'top' : SIDES[((Math.round(w.around / 45) % 8) + 8) % 8]);
/** A height in words, by what of the body is nearest to it. */
export function heightSaid(head, /** @type {number} */ y) {
  const near = (head.marks ?? []).map((/** @type {any} */ m) => ({ ...m, off: Math.abs(m.y - y) })).sort((/** @type {any} */ a, /** @type {any} */ b) => a.off - b.off)[0];
  return `${said(heightOf(head, y))}${near && near.off < 0.05 ? ` (${near.name})` : ''}`;
}

// ---- locks ----
/**
 * Every lock of a document. A lock is a profile lock (`lock`), a flat one (`flat`), a sheet of curves with walls between them (`sheet`) or a mesh (`mesh`). Its id is its curve's, of a sheet its first wall's.
 * → [{ id, name, kind, group, curves, tube?, ribbon?, mesh?, root, low, length, width }], metres
 */
export function allLocks(doc, lines = sampleCurves(doc)) {
  const out = /** @type {any[]} */ ([]);
  const push = (/** @type {any} */ l) => {
    const all = l.curves.map((/** @type {string} */ c) => lines.get(c)).filter((/** @type {any} */ P) => P?.length > 1); if (!all.length) return;
    const roots = all.map((/** @type {any} */ P) => P[0]), mid = scale(roots.reduce((/** @type {any} */ a, /** @type {any} */ p) => add(a, p), [0, 0, 0]), 1 / roots.length);
    out.push({ ...l, lines: all, root: mid, low: Math.min(...all.flatMap((/** @type {any} */ P) => P.map((/** @type {any} */ p) => p[1]))), length: Math.max(...all.map(polylineLength)) });
  };
  for (const u of doc.tubes || []) push({ id: u.curve, name: u.name, kind: 'lock', group: u.group, curves: [u.curve], tube: u, width: 2 * Math.max(...u.r) });
  for (const r of doc.ribbons || []) push({ id: r.curve, name: r.name, kind: 'flat', group: r.group, curves: [r.curve], ribbon: r, width: 2 * Math.max(0, ...Object.values(r.k).map((/** @type {any} */ k) => k.w)) });
  for (const s of locksOf(doc)) { const w = doc.walls.find((/** @type {any} */ x) => x.id === s.walls[0]); push({ id: s.walls[0], name: w.name, kind: 'sheet', group: w.group, curves: s.curves, walls: s.walls, width: null }); }
  for (const m of doc.meshes || []) { const ys = m.pos.map((/** @type {any} */ p) => p[1]); out.push({ id: m.id, name: m.name, kind: 'mesh', group: m.group, curves: [], mesh: m, lines: [], root: m.base ?? m.pos[0], low: Math.min(...ys), length: 0, width: null }); }
  const order = new Map(doc.groups.map((/** @type {any} */ g, /** @type {number} */ i) => [g.id, i]));
  return out.sort((a, b) => (order.get(a.group) ?? 0) - (order.get(b.group) ?? 0));
}
/** Lines nothing grows on yet: no lock, and nothing a game shows. Those a crown is made of don't count. */
export function bareLines(doc) {
  const used = new Set([...(doc.tubes || []).map((/** @type {any} */ u) => u.curve), ...(doc.ribbons || []).map((/** @type {any} */ r) => r.curve), ...doc.walls.flatMap((/** @type {any} */ w) => [w.a, w.b]), ...(doc.crowns || []).flatMap((/** @type {any} */ k) => [k.part, k.low])]);
  const crowns = new Set((doc.crowns || []).map((/** @type {any} */ k) => k.group)); return doc.curves.filter((/** @type {any} */ c) => !used.has(c.id) && !crowns.has(c.group));
}
export const groupNamed = (doc, /** @type {string} */ ref) => getGroup(doc, ref) ?? doc.groups.find((/** @type {any} */ g) => same(g.name, ref)) ?? null;
/** Groups with something in them, as names. */
export const filled = (doc, locks = allLocks(doc)) => doc.groups.filter((/** @type {any} */ g) => locks.some((l) => l.group === g.id) || (doc.scalps || []).some((/** @type {any} */ s) => s.group === g.id) || (doc.crowns || []).some((/** @type {any} */ k) => k.group === g.id));

/** The locks a step is about. of: "all", a group, a lock, or several of these; side: only those that grow on that half of the head */
export function pick(doc, of = /** @type {any} */ ('all'), side = /** @type {string | undefined} */ (undefined), head = /** @type {any} */ (null)) {
  const locks = allLocks(doc), asked = [of].flat(), got = new Set();
  for (const ref of asked) {
    const g = ref === 'all' ? null : groupNamed(doc, String(ref));
    const hits = ref === 'all' ? locks : g ? locks.filter((l) => l.group === g.id) : locks.filter((l) => l.id === ref || l.tube?.id === ref || l.ribbon?.id === ref || same(l.name, String(ref)));
    if (g && !hits.length) no(`the group ${g.name} has no locks`);
    if (!hits.length) no(ref === 'all' ? 'the hairstyle has no locks yet' : `there is no group and no lock called ${JSON.stringify(ref)}. Groups: ${listed(filled(doc, locks).map((/** @type {any} */ x) => x.name))}. \`hair_read\` lists the locks`);
    for (const l of hits) got.add(l);
  }
  const all = [...got]; if (!side) return all;
  const c = head.centre, on = all.filter((l) => ({ left: l.root[0] > 0.004, right: l.root[0] < -0.004, front: l.root[2] > c[2], back: l.root[2] <= c[2] })[side]);
  return on.length ? on : no(`none of ${many(all.length, 'that lock', 'those locks')} grows at the ${side}`);
}
/** The groups a step is about, all of them when it doesn't say. */
export function pickGroups(doc, of, what) {
  if (of === undefined || of === 'all') return doc.groups;
  return [of].flat().map((ref) => {
    const g = groupNamed(doc, String(ref)); if (g) return g;
    const l = pick(doc, ref)[0]; return no(`${what} is the whole group’s, and ${JSON.stringify(ref)} is one lock of ${getGroup(doc, l.group).name}. Give it a group of its own first: { "do": "group", "of": ${JSON.stringify(ref)}, "name": "…" }`);
  });
}
export const curvesOf = (/** @type {any[]} */ locks) => [...new Set(locks.flatMap((l) => l.curves))];
export { getCurve, normalize };
