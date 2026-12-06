// Accessories that follow a lock (PRD H2-14): an accessory put on the hair keeps to the lock under it, while the lock is
// edited and, in the hair item, while it swings.
//
// An accessory may carry `on`: { ref, at, p, q, flip?, run? }. `ref` is the curve it sits on (a walled lock's curve, a profile or flat
// lock's own; a lock turned into a mesh keeps its curve's id, H2-29), `at` how far along it from the root (a share of its
// length, 0–1), and p, q the lock's frame there (a point and a turn, head-bone space) when the accessory was last put
// down or the document last settled. Where the accessory is now is its stored place carried from that frame to the
// lock's frame as it is now (placeOf): drawing, picking, the panel and both exports read it from here. The editor
// settles the stored place after each step (syncAccessories), so a lock deleted leaves the accessory where it was last
// seen, on the head. Without `on` an accessory follows the head, as before. `flip`: it sits on the lock's mirror image
// (a mirrored group's other half, which the document has no curves of: its line is the lock's reflected across x = 0,
// and in the item it takes the mirrored chain). `run`: the curve's first and last anchors and how many it has, when last
// settled; a curve cut, carried on from its tip or given anchors changes it, and the accessory is then put back on the
// lock nearest where it was (a share of a curve that changed is no longer the same place).
//
// `pair`: for a paired accessory on a lock of a group that isn't mirrored, its copy's own lock (the one nearest the
// copy when it was paired or the accessory last put down) and the copy's settled place on it: { ref, at, p, q, flip?,
// run?, pos, rot }, pos and rot the copy's as a mirror image (its shape is the accessory's turned over, its place its
// own). The copy then follows that lock as the accessory follows its own; without `pair` the copy is the accessory's
// mirror image (a mirrored group's copy is on the lock's other half, so it needs none).
//
// The line of a profile lock that curls or waves is its centre line as curled or waved (tube.js centreLine), so the
// accessory sits on the coil, not on the curve it winds round.
//
// The lock's frame at a point: along the curve (y), out of the head square to it (z), and across (x). Plain maths, no
// three.js.
import { add, sub, scale, dot, cross, length, normalize, dist } from './vec.js';
import { getMesh, meshSpine } from './meshItem.js';
import { boneWhy } from './bones.js';
import { getCurve, getGroup, tubeOfCurve } from './document.js';
import { SPEC_HEAD } from './wall.js';
import { centreLine } from './tube.js';
import { qmul, qrot, quatOfBasis } from './accessory.js';

// reach: how far from a lock's curve a point on the hair may be and still follow it (a wall's middle is about half a
// curve gap from its curves, 1–2 cm on the hairstyles so far)
export const FOLLOW = Object.freeze({ reach: 0.04 });

const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
const unitQ = (q) => { const n = Math.hypot(...q) || 1; return q.map((v) => v / n); };

const reflect = (p) => [-p[0], p[1], p[2]];
/** A turn's mirror image across x = 0 (R → M R M): what turns a mirror-imaged shape as R turns the shape. */
export const mirrorQ = (q) => [q[0], -q[1], -q[2], q[3]];
// a place carried by a frame from where it was (from: { p, q }) to where it is now (to)
function carry(pos, rot, from, to) {
  const inv = conj(from.q);
  return { pos: add(to.p, qrot(to.q, qrot(inv, sub(pos, from.p)))), rot: unitQ(qmul(to.q, qmul(inv, rot))) };
}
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
  else if (getCurve(doc, ref) && !boneWhy(doc, ref)) { // the crown, a loop, a bare curve: they stay on the head
    const u = tubeOfCurve(doc, ref);
    pts = u ? centreLine(u, samples.get(ref), SPEC_HEAD.center) : samples.get(ref);
  }
  if (!pts || pts.length < 2) return null;
  if (!flip) return pts;
  return mirroredLock(doc, ref) ? pts.map(reflect) : null;
}

function measure(pts) {
  const along = [0];
  for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + dist(pts[i], pts[i - 1]));
  return along;
}

/** A curve's run: [first anchor, last anchor, how many]; null for a mesh or no curve. */
export function runOf(doc, ref) {
  const c = getCurve(doc, ref);
  return c && !getMesh(doc, ref) ? [c.anchors[0], c.anchors[c.anchors.length - 1], c.anchors.length] : null;
}
const sameRun = (a, b) => !a || !b || (a[0] === b[0] && a[1] === b[1] && a[2] === b[2]);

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
  // its curve given anchors or cut since it was settled (a curve carried on from its tip, as it grows): a share of it is
  // no longer the same place, so it stays where it was until the step settles it on the lock nearest there
  if (!sameRun(a.on.run, runOf(doc, a.on.ref))) return { pos: a.pos, rot: a.rot, lock: a.on.ref, flip: !!a.on.flip };
  return { ...carry(a.pos, a.rot, a.on, f), lock: a.on.ref, flip: !!a.on.flip };
}

/** The frame of the lock a paired copy follows (`on.pair`), as it is now; null without one or when it is gone. */
export function pairFrame(doc, a, samples) {
  const pr = a.on?.pair;
  if (!pr) return null;
  const pts = lineOf(doc, pr.ref, samples, !!pr.flip);
  return pts ? lineFrame(pts, pr.at) : null;
}

/**
 * Where a paired accessory's copy is now, when it follows a lock of its own (`on.pair`): { pos, rot (as a mirror
 * image), lock, flip }; null when it is the accessory's mirror image.
 */
export function copyPlaceOf(doc, a, samples) {
  if (!a.mirror) return null;
  const f = pairFrame(doc, a, samples), pr = a.on?.pair;
  if (!f) return null;
  const still = !sameRun(pr.run, runOf(doc, pr.ref)); // as placeOf: its curve changed, it waits for the step
  return { ...(still ? { pos: pr.pos, rot: pr.rot } : carry(pr.pos, pr.rot, pr, f)), lock: pr.ref, flip: !!pr.flip };
}

// whether a paired accessory's copy needs a lock of its own: it follows a lock of a group that isn't mirrored
const needsPair = (doc, a) => !!(a.mirror && a.on && !a.on.flip && !mirroredLock(doc, a.on.ref));

// the copy's lock: the one nearest `pos` (a mirror image's place, turned `rot`), or none
function pairAt(doc, pos, rot, samples, lines) {
  const near = nearestLock(doc, pos, samples, FOLLOW.reach, lines);
  if (!near) return null;
  const g = lineFrame(lineOf(doc, near.ref, samples, near.flip), near.at), run = runOf(doc, near.ref);
  return { ref: near.ref, at: near.at, p: g.p, q: g.q, ...(near.flip ? { flip: true } : {}), ...(run ? { run } : {}), pos: pos.slice(), rot: rot.slice() };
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
  const run = runOf(doc, near.ref);
  a.on = { ref: near.ref, at: near.at, p: f.p, q: f.q, ...(near.flip ? { flip: true } : {}), ...(run ? { run } : {}) };
  if (needsPair(doc, a)) { const pr = pairAt(doc, reflect(a.pos), mirrorQ(a.rot), samples, lockLines(doc, samples)); if (pr) a.on.pair = pr; }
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
 * frame where its lock is now; one whose lock has gone stays where it was last seen and follows the head. One whose
 * curve's run changed (cut, carried on, given anchors), or that sat on the mirror image of a group no longer mirrored
 * (Bake Mirror), is put back on the lock nearest where it was last seen. Changes `doc`. → whether anything follows a lock
 */
export function syncAccessories(doc, samples) {
  let any = false;
  let lines = null; // every lock's line, worked out once, when an accessory needs putting back
  for (const a of doc.accessories || []) {
    if (!a.on) continue;
    const ref = a.on.ref, there = !!(getCurve(doc, ref) || getMesh(doc, ref));
    const f = lockFrame(doc, a, samples);
    if (there && (!sameRun(a.on.run, runOf(doc, ref)) || (!f && a.on.flip))) {
      const near = nearestLock(doc, a.pos, samples, FOLLOW.reach, (lines ||= lockLines(doc, samples)));
      if (!near) { delete a.on; continue; }
      const g = lineFrame(lineOf(doc, near.ref, samples, near.flip), near.at), run = runOf(doc, near.ref), pair = a.on.pair;
      a.on = { ref: near.ref, at: near.at, p: g.p, q: g.q, ...(near.flip ? { flip: true } : {}), ...(run ? { run } : {}), ...(pair ? { pair } : {}) };
    } else if (!f) { delete a.on; continue; } else {
      const pl = placeOf(doc, a, samples), run = runOf(doc, ref);
      a.pos = pl.pos; a.rot = pl.rot; a.on.p = f.p; a.on.q = f.q;
      if (run) a.on.run = run; else delete a.on.run;
    }
    any = true;
    syncPair(doc, a, samples, () => (lines ||= lockLines(doc, samples)));
  }
  return any;
}

// settle a paired copy's own lock (syncAccessories): carried where its lock is now, put back on the lock nearest it
// when its curve's run changed, made afresh as the accessory's mirror image when it has none or its lock is gone
function syncPair(doc, a, samples, linesOf) {
  if (!needsPair(doc, a)) { delete a.on?.pair; return; }
  const pr = a.on.pair;
  const fresh = () => { const n = pairAt(doc, reflect(a.pos), mirrorQ(a.rot), samples, linesOf()); if (n) a.on.pair = n; else delete a.on.pair; };
  if (!pr) return fresh();
  const there = !!(getCurve(doc, pr.ref) || getMesh(doc, pr.ref)), f = pairFrame(doc, a, samples);
  if (there && !sameRun(pr.run, runOf(doc, pr.ref))) {
    const n = pairAt(doc, pr.pos, pr.rot, samples, linesOf());
    if (n) a.on.pair = n; else fresh();
    return;
  }
  if (!f) return fresh();
  const pl = carry(pr.pos, pr.rot, pr, f), run = runOf(doc, pr.ref);
  Object.assign(pr, { pos: pl.pos, rot: pl.rot, p: f.p, q: f.q });
  if (run) pr.run = run; else delete pr.run;
}

/**
 * Hand the accessories on lock `from` to `to`, the same lock under a new id (a lock made into a mesh, H2-29, or a mesh
 * back into its lock): each stays where it is (settle first), its frame taken from the new line at the same share.
 * Changes `doc`. → how many were handed over
 */
export function rebaseAccessories(doc, from, to, samples) {
  let n = 0;
  const onto = (o) => { // o: an accessory's `on` or its copy's `pair`, on `from`: → the same on `to`, or null
    const pts = lineOf(doc, to, samples, !!o.flip);
    if (!pts) return null;
    const f = lineFrame(pts, o.at), run = runOf(doc, to);
    const out = { ...o, ref: to, p: f.p, q: f.q };
    if (run) out.run = run; else delete out.run;
    return out;
  };
  for (const a of doc.accessories || []) {
    if (a.on?.pair?.ref === from) { const pr = onto(a.on.pair); if (pr) a.on.pair = pr; else delete a.on.pair; }
    if (a.on?.ref !== from) continue;
    const o = onto(a.on);
    if (o) { a.on = o; n++; } else delete a.on;
  }
  return n;
}
