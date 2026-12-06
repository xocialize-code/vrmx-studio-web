// Accessories that follow a lock (PRD H2-14): an accessory put on the hair keeps to the lock under it, while the lock is
// edited and, in the hair item, while it swings.
//
// An accessory may carry `on`: { ref, at, p, q, flip? }. `ref` is the curve it sits on (a walled lock's curve, a profile or flat
// lock's own; a lock turned into a mesh keeps its curve's id, H2-29), `at` how far along it from the root (a share of its
// length, 0–1), and p, q the lock's frame there (a point and a turn, head-bone space) when the accessory was last put
// down or the document last settled. Where the accessory is now is its stored place carried from that frame to the
// lock's frame as it is now (placeOf): drawing, picking, the panel and both exports read it from here. The editor
// settles the stored place after each step (syncAccessories), so a lock deleted leaves the accessory where it was last
// seen, on the head. Without `on` an accessory follows the head, as before. `flip`: it sits on the lock's mirror image
// (a mirrored group's other half, which the document has no curves of: its line is the lock's reflected across x = 0,
// and in the item it takes the mirrored chain).
//
// The lock's frame at a point: along the curve (y), out of the head square to it (z), and across (x). Plain maths, no
// three.js.
import { add, sub, scale, dot, cross, length, normalize, dist } from './vec.js';
import { getMesh, meshSpine } from './meshItem.js';
import { boneWhy } from './bones.js';
import { getCurve, getGroup } from './document.js';
import { SPEC_HEAD } from './wall.js';
import { qmul, qrot, quatOfBasis } from './accessory.js';

// reach: how far from a lock's curve a point on the hair may be and still follow it (a wall's middle is about half a
// curve gap from its curves, 1–2 cm on the hairstyles so far)
export const FOLLOW = Object.freeze({ reach: 0.04 });

const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
const unitQ = (q) => { const n = Math.hypot(...q) || 1; return q.map((v) => v / n); };

const reflect = (p) => [-p[0], p[1], p[2]];
/** Whether a lock is in a mirrored group (its other half drawn, and rigged on mirrored chains). */
export const mirroredLock = (doc, ref) => !!getGroup(doc, getCurve(doc, ref)?.group ?? getMesh(doc, ref)?.group)?.sym;

/**
 * A lock's line, root to tip: its curve's samples, or the spine of the mesh it was turned into; null when no lock.
 * `flip`: its mirror image, for a mirrored group's other half (null when the group isn't mirrored).
 */
export function lineOf(doc, ref, samples, flip = false) {
  const k = getMesh(doc, ref);
  let pts = null;
  if (k) pts = meshSpine(k).cent;
  else if (getCurve(doc, ref) && !boneWhy(doc, ref)) pts = samples.get(ref); // the crown, a loop, a bare curve: they stay on the head
  if (!pts || pts.length < 2) return null;
  if (!flip) return pts;
  return mirroredLock(doc, ref) ? pts.map(reflect) : null;
}

function measure(pts) {
  const along = [0];
  for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + dist(pts[i], pts[i - 1]));
  return along;
}

/** The nearest point of a line to `p`. → { at (share of its length), d (distance), point } */
export function nearestOn(pts, p) {
  const along = measure(pts), L = along[along.length - 1] || 1;
  let best = { at: 0, d: Infinity, point: pts[0] };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], seg = sub(pts[i], a), ll = dot(seg, seg);
    const t = ll > 0 ? Math.min(1, Math.max(0, dot(sub(p, a), seg) / ll)) : 0;
    const q = add(a, scale(seg, t)), d = dist(p, q);
    if (d < best.d) best = { at: (along[i - 1] + t * (along[i] - along[i - 1])) / L, d, point: q };
  }
  return best;
}

/** A line's frame `at` (share of its length): → { p, q } (y along it, z out of the head, x across). */
export function lineFrame(pts, at, centre = SPEC_HEAD.center) {
  const along = measure(pts), L = along[along.length - 1], s = Math.min(1, Math.max(0, at)) * L;
  let i = 1;
  while (i < pts.length - 1 && along[i] < s) i++;
  const span = along[i] - along[i - 1], t = span > 0 ? (s - along[i - 1]) / span : 0;
  const p = add(pts[i - 1], scale(sub(pts[i], pts[i - 1]), t));
  let y = sub(pts[i], pts[i - 1]);
  if (length(y) < 1e-9) y = [0, -1, 0];
  y = normalize(y);
  let z = sub(p, centre);
  z = sub(z, scale(y, dot(z, y)));
  if (length(z) < 1e-6) { z = cross(y, [1, 0, 0]); if (length(z) < 1e-6) z = cross(y, [0, 0, 1]); } // a lock straight out of the head
  z = normalize(z);
  return { p, q: quatOfBasis(cross(y, z), y, z) };
}

/** The frame of the lock an accessory follows, as the lock is now; null when it follows the head or its lock is gone. */
export function lockFrame(doc, a, samples) {
  if (!a.on) return null;
  const pts = lineOf(doc, a.on.ref, samples, !!a.on.flip);
  return pts ? lineFrame(pts, a.on.at) : null;
}

/**
 * Where an accessory is now. → { pos, rot, lock } (lock: the ref it follows, or null for the head). Its stored place is
 * carried by its lock's frame from where it was settled (on.p, on.q) to where the lock is now.
 */
export function placeOf(doc, a, samples) {
  const f = lockFrame(doc, a, samples);
  if (!f) return { pos: a.pos, rot: a.rot, lock: null, flip: false };
  const inv = conj(a.on.q);
  const local = qrot(inv, sub(a.pos, a.on.p)), turn = qmul(inv, a.rot);
  return { pos: add(f.p, qrot(f.q, local)), rot: unitQ(qmul(f.q, turn)), lock: a.on.ref, flip: !!a.on.flip };
}

/**
 * Every lock's line, for nearestLock: [[ref, points, flip]…] (meshes and the curves of locks, and the mirror images of
 * those in mirrored groups; the crown, loops and bare curves left out).
 */
export function lockLines(doc, samples) {
  const out = [];
  const add2 = (ref) => {
    const pts = lineOf(doc, ref, samples);
    if (!pts) return;
    out.push([ref, pts, false]);
    if (mirroredLock(doc, ref)) out.push([ref, pts.map(reflect), true]);
  };
  for (const k of doc.meshes || []) add2(k.id);
  for (const c of doc.curves) if (!getMesh(doc, c.id)) add2(c.id);
  return out;
}

/** The lock nearest a point, within `reach`. → { ref, at, d, flip } or null */
export function nearestLock(doc, p, samples, reach = FOLLOW.reach, lines = lockLines(doc, samples)) {
  let best = null;
  for (const [ref, pts, flip] of lines) {
    const n = nearestOn(pts, p);
    if (n.d <= reach && (!best || n.d < best.d)) best = { ref, at: n.at, d: n.d, flip };
  }
  return best;
}

/** Make an accessory follow the lock nearest its stored place (`hair`: the place is on the hair), or the head. Changes `a`. */
export function attachAccessory(doc, a, samples, hair = true) {
  const near = hair ? nearestLock(doc, a.pos, samples) : null;
  if (!near) { delete a.on; return a; }
  const f = lineFrame(lineOf(doc, near.ref, samples, near.flip), near.at);
  a.on = { ref: near.ref, at: near.at, p: f.p, q: f.q, ...(near.flip ? { flip: true } : {}) };
  return a;
}

/** Leave the lock: the accessory stays where it is now, on the head. Changes `a`. */
export function detachAccessory(doc, a, samples) {
  const pl = placeOf(doc, a, samples);
  a.pos = pl.pos.slice(); a.rot = pl.rot.slice();
  delete a.on;
  return a;
}

/**
 * Settle every following accessory (the editor, after each step): its stored place becomes where it is now and its
 * frame where its lock is now; one whose lock has gone stays where it was last seen and follows the head. Changes `doc`.
 * → whether anything follows a lock
 */
export function syncAccessories(doc, samples) {
  let any = false;
  for (const a of doc.accessories || []) {
    if (!a.on) continue;
    const f = lockFrame(doc, a, samples);
    if (!f) { delete a.on; continue; }
    const pl = placeOf(doc, a, samples);
    a.pos = pl.pos; a.rot = pl.rot; a.on.p = f.p; a.on.q = f.q;
    any = true;
  }
  return any;
}

/**
 * Hand the accessories on lock `from` to `to`, the same lock under a new id (a lock made into a mesh, H2-29, or a mesh
 * back into its lock): each stays where it is (settle first), its frame taken from the new line at the same share.
 * Changes `doc`. → how many were handed over
 */
export function rebaseAccessories(doc, from, to, samples) {
  let n = 0;
  for (const a of doc.accessories || []) {
    if (a.on?.ref !== from) continue;
    const flip = !!a.on.flip, pts = lineOf(doc, to, samples, flip);
    if (!pts) { delete a.on; continue; }
    const f = lineFrame(pts, a.on.at);
    a.on = { ref: to, at: a.on.at, p: f.p, q: f.q, ...(flip ? { flip: true } : {}) };
    n++;
  }
  return n;
}
