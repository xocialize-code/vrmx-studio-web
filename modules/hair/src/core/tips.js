// The tips of many profile locks at once (gap plan B19), and how they lie on the head (B20). Challenge run 2's bob was
// 43 strands, each a profile lock with its own "Narrow the tip to a point", "Tip length" and radius at the tip;
// blunting them was 43 edits, and the group's Tips setting (point, gradual, open) shaped wall locks only. Here the
// group's setting is written through to its profile locks when it is chosen, and several selected locks take one change
// together: their tips, their widths at the tip and the root, and whether they lie flat on the head.
//
// Written through, not worked out when converting: a document saved before keeps its shape, and each lock can still be
// set on its own afterwards. Ours; plain data, no three.js.
import { getGroup } from './document.js';
import { clamp } from './vec.js';

/** The profile locks on `curveIds` (an array or Set of curve ids): → [tube…] in document order. */
export function tubesOn(doc, curveIds) {
  const ids = curveIds instanceof Set ? curveIds : new Set(curveIds);
  return (doc.tubes || []).filter((u) => ids.has(u.curve));
}

/** The profile locks of a group: → [tube…]. */
export const tubesOfGroup = (doc, groupId) => (doc.tubes || []).filter((u) => u.group === groupId);

/** A lock's tip width: its radius at the tip as a share of its radius in the middle (1 = as wide as the middle). */
export const tipWidthOf = (u) => (u.r[1] > 1e-9 ? u.r[2] / u.r[1] : 1);
/** A lock's root width, the same way. */
export const rootWidthOf = (u) => (u.r[1] > 1e-9 ? u.r[0] / u.r[1] : 1);
/** Whether a lock lies flat on the head (B20: its frames start facing out from the head's centre). */
export const liesFlat = (u) => u.face === 'head';

/**
 * What a set of profile locks' tips are: → { count, pointed (how many narrow to a point), flat (how many lie flat on
 * the head), tipLen, tipWidth and rootWidth ({ min, max, mean }, or null when there are none) }.
 */
export function tipsOf(tubes) {
  const stat = (xs) => (xs.length ? { min: Math.min(...xs), max: Math.max(...xs), mean: xs.reduce((s, x) => s + x, 0) / xs.length } : null);
  return {
    count: tubes.length,
    pointed: tubes.filter((u) => u.collapse).length,
    flat: tubes.filter(liesFlat).length,
    tipLen: stat(tubes.map((u) => u.tipLen ?? 0.25)),
    tipWidth: stat(tubes.map(tipWidthOf)),
    rootWidth: stat(tubes.map(rootWidthOf)),
  };
}

/**
 * Set the tips of `tubes` together. `props`: any of collapse (true narrows to a point), tipLen (0.01–1, the share of
 * the length that narrows), tipWidth and rootWidth (0.05–1.5: the radius at the tip, or at the root, set to that share
 * of the radius in the middle), flat (true: lie flat on the head, B20; false: V1's frames). → how many locks changed
 */
export function setTips(tubes, { collapse, tipLen, tipWidth, rootWidth, flat } = {}) {
  let n = 0;
  const share = (k) => clamp(k, 0.05, 1.5);
  for (const u of tubes) {
    const before = JSON.stringify([u.collapse, u.tipLen, u.r, u.face ?? null]);
    if (collapse !== undefined) u.collapse = !!collapse;
    if (tipLen !== undefined) u.tipLen = clamp(tipLen, 0.01, 1);
    if (tipWidth !== undefined) u.r = [u.r[0], u.r[1], Math.max(0.0005, u.r[1] * share(tipWidth))];
    if (rootWidth !== undefined) u.r = [Math.max(0.0005, u.r[1] * share(rootWidth)), u.r[1], u.r[2]];
    if (flat !== undefined) { if (flat) u.face = 'head'; else delete u.face; }
    if (JSON.stringify([u.collapse, u.tipLen, u.r, u.face ?? null]) !== before) n++;
  }
  return n;
}

/** Whether a group's Tips setting narrows a profile lock to a point: Point and Gradual do, Open doesn't. */
export const collapsesFor = (tip) => tip !== 'open';

/**
 * Choose a group's Tips (point, gradual, open) for its wall locks and its profile locks alike: the profile locks narrow
 * to a point or are cut open, each keeping its own tip length (they have no gradual of their own; Gradual narrows them
 * as Point does). → { tubes: how many profile locks changed } or null if there's no such group.
 */
export function setGroupTips(doc, groupId, tip) {
  const g = getGroup(doc, groupId);
  if (!g) return null;
  g.conv = { ...(g.conv || {}), tip };
  return { tubes: setTips(tubesOfGroup(doc, groupId), { collapse: collapsesFor(tip) }) };
}
