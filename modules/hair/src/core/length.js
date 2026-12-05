// Length on many locks at once (challenge run 3, gap 3): each selected lock made longer or shorter by the same amount in
// one step. Run 3 lengthened its strands with a proportional drag of the tip anchors, which takes a careful pick of
// every tip.
//
// How a lock changes: its root and the part near it stay put. Past `from` (a share of its length, a third unless set),
// its anchors slide along its own line, spread so that the part past `from` grows (or shrinks) by `by` metres. An
// anchor that lands past the old tip carries on straight along the tip's direction. So a lock keeps its path and its
// shape near the head, and only grows at the end: what a haircut, or more hair, would do.
//
// What is left alone: a closed curve, a curve's first anchor (its root), and any anchor another curve also uses (a
// branch's root on its host, a shared tip), which moving would pull the other curve with it.
import { getCurve } from './document.js';
import { sampleCurves, SAMPLES_PER_SPAN } from './wall.js';

export const LENGTH_DEFAULTS = { from: 1 / 3 };
export const LENGTH_LIMITS = {
  by: [-0.4, 0.4], // metres, either way
  from: [0, 0.9], // share of each lock's length
  keep: 0.1, // a lock's part past `from` never shrinks below this share of itself
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Running lengths along a polyline: [0, …, total]. */
function runLengths(P) {
  const L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + dist(P[i], P[i - 1]));
  return L;
}

/** The point `s` metres along a polyline (running lengths `L`); past its end, straight on along its last direction. */
function pointAtLength(P, L, s) {
  const total = L[L.length - 1];
  if (s >= total) {
    // the tip's direction over its last centimetre (or last twentieth), steadier than the last sample pair alone
    const back = Math.min(0.01, total * 0.05);
    const q = pointAtLength(P, L, total - back), t = P[P.length - 1], d = dist(q, t) || 1;
    const e = s - total;
    return [t[0] + ((t[0] - q[0]) / d) * e, t[1] + ((t[1] - q[1]) / d) * e, t[2] + ((t[2] - q[2]) / d) * e];
  }
  let lo = 0, hi = L.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= s) lo = m; else hi = m; }
  const span = L[hi] - L[lo], f = span > 0 ? clamp((s - L[lo]) / span, 0, 1) : 0;
  const a = P[lo], b = P[hi];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** The length of each curve on `curveIds` that has one: Map id → metres. */
export function lockLengths(doc, curveIds) {
  const lines = sampleCurves(doc), out = new Map();
  for (const id of new Set(curveIds)) {
    const P = lines.get(id);
    if (P && P.length > 1) out.set(id, runLengths(P).at(-1));
  }
  return out;
}

/** min, max and mean of the curves' lengths on `curveIds`, or null. */
export function lengthsOf(doc, curveIds) {
  const v = [...lockLengths(doc, curveIds).values()];
  if (!v.length) return null;
  return { count: v.length, min: Math.min(...v), max: Math.max(...v), mean: v.reduce((s, x) => s + x, 0) / v.length };
}

/**
 * What Length needs from the curves on `curveIds` as they are now: each one's line, length, where it starts to change
 * and the anchors that may move, with where they are. Taken once at the start of a change, so a slider's live calls
 * all start from the same place and don't add up.
 */
export function lengthPlan(doc, curveIds, { from = LENGTH_DEFAULTS.from } = {}) {
  const per = SAMPLES_PER_SPAN, lines = sampleCurves(doc, per), f = clamp(from, ...LENGTH_LIMITS.from);
  const uses = new Map();
  for (const c of doc.curves) for (const a of new Set(c.anchors)) uses.set(a, (uses.get(a) || 0) + 1);
  const plan = [];
  for (const id of new Set(curveIds)) {
    const c = getCurve(doc, id), P = lines.get(id);
    if (!c || c.closed || c.anchors.length < 2 || !P || P.length < 2) continue;
    const L = runLengths(P), total = L.at(-1), s0 = f * total;
    if (total < 1e-6) continue;
    // anchor i is sample i·per exactly (sampleCurve starts each span on its anchor and ends on the last)
    const anchors = [];
    c.anchors.forEach((a, i) => {
      const s = L[Math.min(i * per, L.length - 1)];
      if (i > 0 && s > s0 && uses.get(a) === 1 && doc.anchors[a]) anchors.push({ id: a, s, p: doc.anchors[a].slice() });
    });
    if (anchors.length) plan.push({ id, P, L, total, s0, anchors });
  }
  return plan;
}

/**
 * Where the plan's anchors go for each lock to be `by` metres longer (shorter when negative): Map anchor → point. Each
 * lock's part past `from` is stretched evenly along its line, so its tip lands `by` further along it (or past its old
 * tip, straight on). Shortening stops when that part is down to LENGTH_LIMITS.keep of itself.
 */
export function lengthenMoves(plan, by) {
  const moves = new Map();
  for (const e of plan) {
    const part = e.total - e.s0;
    if (part < 1e-9) continue;
    const k = Math.max(LENGTH_LIMITS.keep, (part + by) / part);
    for (const a of e.anchors) moves.set(a.id, k === 1 ? a.p.slice() : pointAtLength(e.P, e.L, e.s0 + (a.s - e.s0) * k));
  }
  return moves;
}
