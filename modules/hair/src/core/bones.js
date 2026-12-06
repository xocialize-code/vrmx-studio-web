// Bone controls per lock (PRD H2-26): how each lock's spring chain swings, set on the lock itself rather than for the
// whole hairstyle (springs.js, B8).
//
// A curve may carry two fields, both left out when not set, so a document without them reads, writes and rigs as before:
//   swing  'stiff' or 'fixed' ('free', or none: the hairstyle's springs as they are).
//          fixed  no chain: the lock follows the head (or, for a fork's branch, the joint it hangs from).
//          stiff  the chain's stiffness raised (STIFF below). VRM's spring bones have no rotation limits the engine
//                 reads (VRMC_springBone_limit is not read by three-vrm 3.5), so a stiffer spring is what stands in
//                 for "limited" swing: it swings less and comes back sooner, but it has no hard angle.
//   hold   a share of the lock's length, from the root, held by the head (0–0.9); none: hair-locks' own (half the
//          length, at most 20 cm). A spring chain is one run of joints from root to tip, so physics can be off only
//          along a root stretch: that is what this is.
// A walled lock has several curves: the strictest swing among them and the largest hold govern, and the setter writes
// every curve of the lock, so they agree. Profile and flat locks read their one curve.
import { locksOf, getCurve } from './document.js';
import { getMesh } from './meshItem.js';
// a lock turned into a mesh (H2-29) carries them itself, under its own id
const itemOf = (doc, id) => getCurve(doc, id) || getMesh(doc, id);
import { SPRING_LIMITS } from './springs.js';

export const SWINGS = Object.freeze([
  Object.freeze({ value: 'free', label: 'Free', title: 'Swings with the hairstyle\'s springs' }),
  Object.freeze({ value: 'stiff', label: 'Stiff', title: 'A stiffer spring: swings less and comes back sooner (VRM has no hard angle limits, so this stands in for them)' }),
  Object.freeze({ value: 'fixed', label: 'Fixed', title: 'No spring chain: the lock moves with the head only' }),
]);
const RANK = { free: 0, stiff: 1, fixed: 2 };
export const HOLD_LIMITS = Object.freeze([0, 0.9]);
// a stiff lock's stiffness: three times the hairstyle's, at least 2, within the springs' range (0–4)
export const STIFF = Object.freeze({ factor: 3, least: 2 });

const swingOf = (c) => (c && RANK[c.swing] ? c.swing : 'free');
const holdOk = (v) => typeof v === 'number' && Number.isFinite(v) && v >= HOLD_LIMITS[0] && v <= HOLD_LIMITS[1];

/** The bone controls in effect for a lock made of these curves → { swing, hold } (hold null: hair-locks' own). */
export function boneOf(doc, curveIds) {
  let swing = 'free', hold = null;
  for (const id of curveIds) {
    const c = itemOf(doc, id);
    if (!c) continue;
    const s = swingOf(c);
    if (RANK[s] > RANK[swing]) swing = s;
    if (holdOk(c.hold) && (hold === null || c.hold > hold)) hold = c.hold;
  }
  return { swing, hold };
}

/** planChain's settings for a lock with these controls, over the hairstyle's own; null for a fixed lock (no chain). */
export function chainSettings(settings, bone) {
  if (bone.swing === 'fixed') return null;
  const out = { ...settings };
  if (bone.swing === 'stiff') out.stiffness = stiffOf(settings.stiffness);
  if (bone.hold !== null) out.hold = bone.hold;
  return out;
}
/** A stiff lock's stiffness for the hairstyle's (undefined: hair-locks' 0.6). */
export function stiffOf(stiffness = 0.6) {
  return Math.min(SPRING_LIMITS.stiffness[1], Math.max(STIFF.least, stiffness * STIFF.factor));
}

/**
 * The stiffness a swinging joint takes when the hairstyle's changes while trying it on (B8's sliders): a joint the item
 * loaded stiffer than the hairstyle's at load (a Stiff lock) stays raised, at stiffOf(the new value); the rest take it.
 * `raised`: `loaded > base` when first seen.
 */
export const isRaised = (loaded, base) => Number.isFinite(loaded) && Number.isFinite(base) && loaded > base + 1e-6;
export const liveStiffness = (raised, stiffness) => (raised ? stiffOf(stiffness) : stiffness);

/** Every curve of the walled lock this curve is in, or the curve alone (a profile or flat lock, or no lock yet). */
export function lockCurvesOf(doc, curveId) {
  if (getMesh(doc, curveId)) return [curveId];
  return locksOf(doc).find((l) => l.curves.includes(curveId))?.curves || [curveId];
}

/** Why a curve takes no bone controls, or '' when it does: a loop and the crown stay on the head, a bare curve is no lock yet. */
export function boneWhy(doc, curveId) {
  if (getMesh(doc, curveId)) return '';
  const c = getCurve(doc, curveId);
  if (!c) return 'No such curve';
  const tube = (doc.tubes || []).find((u) => u.curve === curveId);
  if (tube && c.closed) return 'A loop stays on the head, with no spring chain';
  if (tube || (doc.ribbons || []).some((r) => r.curve === curveId)) return '';
  if (doc.walls.some((w) => w.a === curveId || w.b === curveId)) return '';
  if ((doc.crowns || []).some((k) => k.part === curveId || k.low === curveId || k.group === c.group)) return 'Part of the crown, which moves with the head';
  return 'Not a lock yet: wall it to another curve, or give it a profile';
}

/**
 * Set swing and/or hold on locks (each curve's whole lock): swing 'free' and hold null take the field away. Returns the
 * curves written. Plain: the editor makes it one undo step.
 */
export function setBones(doc, curveIds, { swing, hold } = {}) {
  const all = new Set();
  for (const id of curveIds) if (!boneWhy(doc, id)) for (const c of lockCurvesOf(doc, id)) all.add(c);
  for (const id of all) {
    const c = itemOf(doc, id);
    if (!c) continue;
    if (swing !== undefined) { if (RANK[swing]) c.swing = swing; else delete c.swing; }
    if (hold !== undefined) { if (hold === null) delete c.hold; else c.hold = Math.min(HOLD_LIMITS[1], Math.max(HOLD_LIMITS[0], hold)); }
  }
  return [...all];
}

/** The controls over some curves for a panel: → { count, swing (one, or '' when mixed), hold: { set, min, max } }. */
export function bonesSummary(doc, curveIds) {
  const locks = [], seen = new Set();
  for (const id of curveIds) {
    if (boneWhy(doc, id) || seen.has(id)) continue;
    const ids = lockCurvesOf(doc, id);
    ids.forEach((x) => seen.add(x));
    locks.push(boneOf(doc, ids));
  }
  const swings = new Set(locks.map((b) => b.swing)), holds = locks.filter((b) => b.hold !== null).map((b) => b.hold);
  return {
    count: locks.length,
    swing: swings.size === 1 ? [...swings][0] : '',
    hold: { set: holds.length, min: holds.length ? Math.min(...holds) : 0, max: holds.length ? Math.max(...holds) : 0 },
  };
}
