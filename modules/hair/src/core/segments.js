// A profile lock's mesh budget (PRD H2-22): how many points go round it and how far apart its loops are, set per lock.
// Until now both came from elsewhere: the points round a lock were its profile's (Quad 4, Circle 8), so a round lock
// was as smooth as its drawn profile, and its loops were as far apart as its group's loop length said, for every lock
// in the group alike.
//
//   tube.seg = { split, step }, both optional; absent, the lock meshes exactly as before
//   - split (1–4): each curved edge of the profile is cut into that many, along a curve through the profile's points,
//     so a round lock comes out rounder. An edge between two corners (a point the outline turns more than 55° at, in
//     any of the three profiles) stays straight and isn't cut: a Quad is unchanged. The drawn points are kept, and
//     because each edge is cut on its own, the three profiles stay in step and a mirrored lock is the mirror image.
//     Fewer points than drawn: remove them in the profile.
//   - step (m): this lock's loop length, in place of its group's (core/rows.js spineRows; closer on bends as before).
//
// Profile locks only: a wall lock's points across come from its curves, a flat lock's from its own settings, and a
// braid (H2-20) makes its own strands. Ours; plain data, no three.js.
import { getGroup } from './document.js';
import { CONV_DEFAULTS } from './rows.js';

export const SEG_LIMITS = Object.freeze({ split: [1, 4], step: [0.002, 0.04] });
/** A profile point the outline turns more than this many degrees at is a corner: the edges either side stay straight. */
export const CORNER_TURN = 55;

const turnAt = (P, j) => {
  const n = P.length, a = P[(j + n - 1) % n], b = P[j], c = P[(j + 1) % n];
  const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
  const lu = Math.hypot(...u), lv = Math.hypot(...v);
  if (lu < 1e-9 || lv < 1e-9) return 180;
  return (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (lu * lv)))) * 180) / Math.PI;
};

/** Which of the profiles' points are corners (in any of them): → [boolean] per point. */
export function cornersOf(profs) {
  return profs[0].map((_, j) => profs.some((P) => turnAt(P, j) > CORNER_TURN));
}

/**
 * The three profiles with each curved edge cut into `split` (a cubic through the neighbouring points, one-sided at a
 * corner); an edge between two corners is left alone. → new profiles, the same number of points in each.
 */
export function splitProfiles(profs, split) {
  const s = Math.round(split);
  if (!(s > 1)) return profs;
  const corner = cornersOf(profs), n = profs[0].length;
  return profs.map((P) => {
    const at = (j) => P[((j % n) + n) % n];
    const out = [];
    for (let j = 0; j < n; j++) {
      const p0 = at(j), p1 = at(j + 1);
      out.push([p0[0], p0[1]]);
      if (corner[j] && corner[(j + 1) % n]) continue;
      const chord = [p1[0] - p0[0], p1[1] - p0[1]];
      const m0 = corner[j] ? chord : [(p1[0] - at(j - 1)[0]) / 2, (p1[1] - at(j - 1)[1]) / 2];
      const m1 = corner[(j + 1) % n] ? chord : [(at(j + 2)[0] - p0[0]) / 2, (at(j + 2)[1] - p0[1]) / 2];
      for (let k = 1; k < s; k++) {
        const u = k / s, u2 = u * u, u3 = u2 * u;
        const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
        out.push([0, 1].map((c) => h00 * p0[c] + h10 * m0[c] + h01 * p1[c] + h11 * m1[c]));
      }
    }
    return out;
  });
}

/** The profiles a lock is meshed with: its own, split when it says so. */
export const meshProfiles = (tube) => (tube.seg?.split > 1 ? splitProfiles(tube.profs, tube.seg.split) : tube.profs);

/** How many points go round a lock when it is meshed. */
export const pointsAround = (tube) => meshProfiles(tube)[0].length;

/** How many of a lock's profile edges are curved (so Split changes it). */
export function curvedEdges(tube) {
  const c = cornersOf(tube.profs), n = c.length;
  return c.filter((x, j) => !(x && c[(j + 1) % n])).length;
}

const groupStep = (doc, u) => ({ ...CONV_DEFAULTS, ...(getGroup(doc, u.group)?.conv || {}) }).step;

/** A lock's loop length: its own, else its group's (m). */
export const stepOf = (doc, u) => u.seg?.step ?? groupStep(doc, u);

/**
 * Set the mesh budget of `tubes` together: `split` (1–4) and/or `step` (m; null, or its group's own, goes back to the
 * group's). A lock left with neither loses `seg`. → how many locks there were
 */
export function setSegments(doc, tubes, { split, step } = {}) {
  for (const u of tubes) {
    const seg = { ...(u.seg || {}) };
    if (split !== undefined) {
      const s = Math.round(Math.min(SEG_LIMITS.split[1], Math.max(SEG_LIMITS.split[0], split)));
      if (s > 1) seg.split = s; else delete seg.split;
    }
    if (step !== undefined) {
      if (step == null || Math.abs(step - groupStep(doc, u)) < 1e-6) delete seg.step;
      else seg.step = Math.min(SEG_LIMITS.step[1], Math.max(SEG_LIMITS.step[0], step));
    }
    if (Object.keys(seg).length) u.seg = seg; else delete u.seg;
  }
  return tubes.length;
}

/**
 * What a set of profile locks' mesh budgets are: → { count, split, step ({ min, max, mean }), around ({ min, max }:
 * points round each), own (how many have a loop length of their own), curved (how many have a curved edge) }
 */
export function segmentsOf(doc, tubes) {
  const stat = (xs) => (xs.length ? { min: Math.min(...xs), max: Math.max(...xs), mean: xs.reduce((s, x) => s + x, 0) / xs.length } : null);
  const plain = tubes.filter((u) => !u.braid);
  return {
    count: plain.length,
    split: stat(plain.map((u) => u.seg?.split ?? 1)),
    step: stat(plain.map((u) => stepOf(doc, u))),
    around: stat(plain.map(pointsAround)),
    own: plain.filter((u) => u.seg?.step != null).length,
    curved: plain.filter((u) => curvedEdges(u) > 0).length,
  };
}

/** What is wrong with a lock's `seg`, or null. */
export function segProblem(seg) {
  if (typeof seg !== 'object' || Array.isArray(seg) || !seg) return 'is not { split, step }';
  const extra = Object.keys(seg).filter((k) => k !== 'split' && k !== 'step');
  if (extra.length) return `has ${extra.join(', ')}`;
  if (seg.split !== undefined && !(Number.isInteger(seg.split) && seg.split >= SEG_LIMITS.split[0] && seg.split <= SEG_LIMITS.split[1])) return `split is not ${SEG_LIMITS.split.join('–')}`;
  if (seg.step !== undefined && !(Number.isFinite(seg.step) && seg.step >= SEG_LIMITS.step[0] && seg.step <= SEG_LIMITS.step[1])) return `step is not ${SEG_LIMITS.step.join('–')} m`;
  return null;
}
