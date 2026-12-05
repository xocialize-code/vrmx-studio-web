// Proportional editing (gap plan B13, PRD H2-23): moving anchors drags their neighbours with a falloff. Until now a move
// (the Select tool's drag or the Move tool's handles) took only the anchors picked, so turning a lock's end in moved its
// last anchor alone and left a kink, and bending the lower half of a lock was an anchor at a time.
//
// With it on, every other anchor within `radius` of the moving ones moves too, as far as its weight: 1 next to them,
// easing to 0 at the radius by the falloff's shape. The distance is measured along the locks (the curves through the
// anchors, joined where curves share an anchor and across a wall between two curves, so a wall lock moves as one), so
// a neighbouring lock stays where it is, or straight through space, so nearby locks move together. The crown's curves
// (its parting, crown curves and connector) aren't dragged: the crown is placed by its own tool. A held root (each curve's first anchor) stays, and the distance doesn't run through
// it, so a lock's move doesn't reach a hairline or a parting it's rooted on. An anchor on the middle plane of a mirrored
// group keeps to the plane, so the seam stays shut.
//
// Weighted moves are the Move brush's (sculpt.js moveDab), and are kept off the head the same way (keepOff). What this
// gives that the brush doesn't: the anchors that move fully are exactly the ones picked, moved by the handles or the
// pointer as any move is, and the falloff runs along the lock from them. Ours: plain maths, no three.js.

// the reach starts at 60 mm: anchors drawn by hand lie about 25 mm apart (strokeAnchors), locks made from a generated
// hair's strands about 38 mm (run 2's back strands), so 30 mm reached nothing on them
export const PROPORTIONAL_DEFAULTS = Object.freeze({ on: false, radius: 0.06, falloff: 'smooth', along: true, holdRoots: true });
export const PROPORTIONAL_LIMITS = Object.freeze({ radius: [0.003, 0.2] });

/** The falloff shapes: weight at t = distance ÷ radius, 1 at 0, 0 at 1. */
export const FALLOFFS = Object.freeze({
  smooth: (t) => (1 - t) * (1 - t) * (1 + 2 * t), // 1 − smoothstep
  linear: (t) => 1 - t,
  sharp: (t) => (1 - t) * (1 - t),
  round: (t) => Math.sqrt(Math.max(0, 1 - t * t)), // a sphere's profile
});
export const FALLOFF_NAMES = Object.freeze({ smooth: 'Smooth', linear: 'Linear', sharp: 'Sharp', round: 'Round' });

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const MID = 1e-4; // within 0.1 mm of x = 0: on a mirrored group's middle plane (bakeMirror's rule)

/** Each curve's first anchor. → Set */
export function rootsOf(doc) {
  return new Set((doc.curves || []).map((c) => c.anchors[0]).filter(Boolean));
}

/**
 * Every anchor's distance from the nearest of `movingIds`, up to `radius`: along the curves (`along`), or straight.
 * Anchors in `blocked` get no distance and pass none on. → Map id → metres (the moving ones left out)
 */
export function distancesFrom(doc, movingIds, radius, { along = true, blocked = new Set() } = {}) {
  const A = doc.anchors, moving = new Set(movingIds), out = new Map();
  if (!along) {
    const from = [...moving].map((id) => A[id]).filter(Boolean);
    for (const [id, p] of Object.entries(A)) {
      if (moving.has(id) || blocked.has(id)) continue;
      let best = Infinity;
      for (const q of from) best = Math.min(best, dist(p, q));
      if (best < radius) out.set(id, best);
    }
    return out;
  }
  // the graph of anchors joined along each curve (a closed curve's ends joined too), shared anchors joining curves
  const edges = new Map();
  const join = (a, b) => {
    if (!A[a] || !A[b] || a === b) return;
    const w = dist(A[a], A[b]);
    (edges.get(a) || edges.set(a, []).get(a)).push([b, w]);
    (edges.get(b) || edges.set(b, []).get(b)).push([a, w]);
  };
  for (const c of doc.curves || []) {
    for (let i = 1; i < c.anchors.length; i++) join(c.anchors[i - 1], c.anchors[i]);
    if (c.closed && c.anchors.length > 2) join(c.anchors[c.anchors.length - 1], c.anchors[0]);
  }
  // a wall joins its two curves into one lock: each anchor to the one at the same place along the other curve
  const curve = new Map((doc.curves || []).map((c) => [c.id, c.anchors]));
  for (const w of doc.walls || []) {
    const a = curve.get(w.a), b = curve.get(w.b);
    if (!a?.length || !b?.length) continue;
    const at = (from, to, i) => to[Math.round((i * (to.length - 1)) / Math.max(1, from.length - 1))];
    a.forEach((id, i) => join(id, at(a, b, i)));
    b.forEach((id, i) => join(id, at(b, a, i)));
  }
  // Dijkstra from every moving anchor at once (the graphs are small: a few thousand anchors)
  const best = new Map([...moving].map((id) => [id, 0])), done = new Set();
  const queue = [...moving].map((id) => [0, id]);
  while (queue.length) {
    let k = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i][0] < queue[k][0]) k = i;
    const [d, id] = queue[k];
    queue[k] = queue[queue.length - 1]; queue.pop();
    if (done.has(id)) continue;
    done.add(id);
    if (!moving.has(id)) out.set(id, d);
    for (const [n, w] of edges.get(id) || []) {
      if (blocked.has(n) || moving.has(n)) continue;
      const nd = d + w;
      if (nd < radius && nd < (best.get(n) ?? Infinity)) { best.set(n, nd); queue.push([nd, n]); }
    }
  }
  return out;
}

/**
 * The anchors a move of `movingIds` drags with it, each with its weight (0–1). → [[id, w]…], the moving ones left out
 * opts: { radius, falloff, along, holdRoots } (PROPORTIONAL_DEFAULTS)
 */
export function proportionalWeights(doc, movingIds, opts = {}) {
  const { radius, falloff, along, holdRoots } = { ...PROPORTIONAL_DEFAULTS, ...opts };
  if (!(radius > 0) || !movingIds.length) return [];
  const f = FALLOFFS[falloff] || FALLOFFS.smooth, moving = new Set(movingIds);
  const blocked = new Set([...(holdRoots ? rootsOf(doc) : []), ...crownAnchors(doc)].filter((id) => !moving.has(id)));
  const out = [];
  for (const [id, d] of distancesFrom(doc, movingIds, radius, { along, blocked })) {
    const w = f(d / radius);
    if (w > 1e-4) out.push([id, Math.min(1, w)]);
  }
  return out;
}

/** The anchors on the crown's curves (the curves of a crown's group). → Set */
export function crownAnchors(doc) {
  const groups = new Set((doc.crowns || []).map((k) => k.group)), out = new Set();
  for (const c of doc.curves || []) if (groups.has(c.group)) for (const id of c.anchors) out.add(id);
  return out;
}

/**
 * The anchors on a mirrored group's middle plane: on a curve of a `sym` group and within 0.1 mm of x = 0. A weighted
 * move keeps them there, so the group's seam stays shut. → Set
 */
export function onMirrorPlane(doc) {
  const sym = new Set((doc.groups || []).filter((g) => g.sym).map((g) => g.id)), out = new Set();
  for (const c of doc.curves || []) if (sym.has(c.group)) for (const id of c.anchors) if (Math.abs(doc.anchors[id]?.[0] ?? 1) < MID) out.add(id);
  return out;
}

/**
 * A weighted move: each anchor from where it was at the press (`start`: Map id → [x, y, z]) by `delta` × its weight,
 * an anchor in `plane` keeping its x. → [[id, [x, y, z]]…]
 */
export function proportionalMove(start, weights, delta, plane = new Set()) {
  return weights.map(([id, w]) => {
    const s = start.get(id);
    return [id, [plane.has(id) ? s[0] : s[0] + delta[0] * w, s[1] + delta[1] * w, s[2] + delta[2] * w]];
  });
}
