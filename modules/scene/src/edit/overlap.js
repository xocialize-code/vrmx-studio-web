// What stands in what: two things whose collision shapes run into each other. They are the shapes the engine bumps things with, so
// what is said here is what a game would feel. Nothing here needs the physics.
//
//   overlaps(world, only?)  → [{ a, b, deep, way }]   a, b: things; deep: how far they would have to move apart, metres; way: which way b would go
import { Vector3 } from 'three';

/** Less than this is touching: a rug under a sofa, a plate on a table. */
export const TOUCH = 0.02;

/** A shape as it lies in the world: { c, u: [x, y, z axes], kind, h: half sizes | r, l: half its length without its ends }. */
function shapesOf(node) {
  const out = /** @type {any[]} */ ([]), scale = node.object3d.getWorldScale(new Vector3()).x;
  for (const k of node.file?.plan?.colliders ?? []) {
    const o = k.sensor ? null : node.part(k.name); if (!o) continue;
    o.updateWorldMatrix(true, false);
    const e = o.matrixWorld, s = k.shape, u = [0, 1, 2].map((i) => new Vector3().setFromMatrixColumn(e, i).normalize()), c = new Vector3().setFromMatrixPosition(e);
    out.push(s.size ? { c, u, kind: 'box', h: s.size.map((/** @type {number} */ v) => (v / 2) * scale) } : { c, u, kind: s.shape, r: s.radius * scale, l: ((s.height ?? 0) / 2) * scale });
  }
  return out;
}
/** How far a shape reaches from its middle along `n`. */
function reach(s, n) {
  if (s.kind === 'box') return s.h[0] * Math.abs(n.dot(s.u[0])) + s.h[1] * Math.abs(n.dot(s.u[1])) + s.h[2] * Math.abs(n.dot(s.u[2]));
  const up = Math.abs(n.dot(s.u[1]));
  return s.kind === 'sphere' ? s.r : s.kind === 'capsule' ? s.l * up + s.r : s.l * up + s.r * Math.sqrt(Math.max(0, 1 - up * up));
}
/** The middle of the underside of each of a thing's collision shapes. */
export const undersides = (/** @type {any} */ node) => shapesOf(node).map((s) => s.c.clone().setY(s.c.y - reach(s, new Vector3(0, 1, 0))));
/** The point of a shape's box that is nearest to p. */
function nearest(s, p) {
  const h = s.kind === 'box' ? s.h : [s.r, s.l + (s.kind === 'capsule' ? s.r : 0), s.r], d = p.clone().sub(s.c), out = s.c.clone();
  s.u.forEach((/** @type {Vector3} */ u, /** @type {number} */ i) => out.addScaledVector(u, Math.max(-h[i], Math.min(h[i], d.dot(u)))));
  return out;
}
/** How deep two shapes are in each other, and which way out is shortest, by the directions in which a gap could be. → null when there is one */
function deep(a, b) {
  const d = b.c.clone().sub(a.c), ways = [...a.u, ...b.u]; let best = { deep: Infinity, way: new Vector3() };
  for (const p of a.u) for (const q of b.u) ways.push(new Vector3().crossVectors(p, q));
  // a round one can miss a corner
  if (a.kind !== 'box' || b.kind !== 'box') ways.push(d.clone(), nearest(b, a.c).sub(a.c), nearest(a, b.c).sub(b.c), ...(a.u[1].y > 0.99 || b.u[1].y > 0.99 ? [nearest(b, a.c).sub(a.c).setY(0), nearest(a, b.c).sub(b.c).setY(0)] : []));
  for (const w of ways) {
    const long = w.length(); if (long < 1e-6) continue;
    const n = w.divideScalar(long), far = d.dot(n), in_ = reach(a, n) + reach(b, n) - Math.abs(far);
    if (in_ <= TOUCH) return null;
    if (in_ < best.deep) best = { deep: in_, way: n.clone().multiplyScalar(far < 0 ? -1 : 1) };
  }
  return best.deep < Infinity ? best : null;
}
/** The thing a piece belongs to: a door of a room, its ceiling. */
function whole(world, node) { let top = node; for (let p = node.parent; p; p = p.parent) if (world.byObject.has(p.object3d)) top = p; return top; }

/** @param {import('../scene/world.js').World} world @param {Set<any> | null} [only] pairs with one of these alone */
export function overlaps(world, only = null) {
  const all = world.things.map((/** @type {any} */ n) => ({ n, top: whole(world, n), box: world.boxOf(n), shapes: /** @type {any} */ (null) })), out = [];
  const of = (/** @type {any} */ t) => (t.shapes ??= shapesOf(t.n));
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j]; if (a.top === b.top || (only && !only.has(a.n) && !only.has(b.n)) || !a.box.intersectsBox(b.box)) continue;
    let most = /** @type {any} */ (null);
    for (const s of of(a)) for (const t of of(b)) { const r = deep(s, t); if (r && (!most || r.deep > most.deep)) most = r; }
    if (most) out.push({ a: a.n, b: b.n, deep: most.deep, way: most.way });
  }
  return out;
}
