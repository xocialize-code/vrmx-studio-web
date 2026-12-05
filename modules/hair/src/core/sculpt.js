// Brushes on the locks (gap plan B5, PRD H2-24): move, smooth and inflate, brushed over the anchors of several locks at
// once. Until now the three brushes shaped only the generated hair shown as a guide; once its chains were made into
// locks, a change of shape across many of them was one anchor at a time. Challenge run 2's bob wanted its 43 strand ends
// turned in a little, which with the Select tool is a drag per end (or the gizmo, which moves them all the same way).
//
// The brush works on anchors, so the walls, profile locks and flat locks on them follow, as they do when an anchor is
// dragged. Each brush stroke is one undo step (the editor's setAnchors, then a commit). Ours: the guide's brushes
// (viewport/generated.js) work on a mesh's vertices; these work on the document's anchors, in head-bone space:
//   - move: the anchors under the brush when the stroke starts follow the pointer, each as far as its weight
//   - smooth: each anchor goes part of the way to the middle of its neighbours along its curves; the ends of a curve
//     stay where they are, so a lock keeps its root and its tip
//   - inflate: each anchor goes out from the head's centre (in towards it, inward), or below the centre out from its
//     upright axis: hanging hair's volume is sideways, and pulled in towards the centre a hem rose as much as it tucked
//     in (run 2's back ends: 11 mm up for 8 mm in)
// The roots (each curve's first anchor) can be held, so a lock's root stays on the scalp while its length is brushed.
// With the body kept out (B1), no brushed anchor goes nearer the head's surface than `gap`. Plain maths, no three.js.

export const SCULPT_DEFAULTS = Object.freeze({ radius: 0.02, strength: 0.5, hardness: 0.25, gap: 0.003 });

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const smooth = (f) => f * f * (3 - 2 * f);

/**
 * The anchors a brush may touch: those of `curveIds` when some are given (the selected locks), else every curve's;
 * without the roots (each curve's first anchor) when `holdRoots`. → Set of anchor ids
 */
export function brushable(doc, { curveIds = null, holdRoots = true } = {}) {
  const only = curveIds && curveIds.length ? new Set(curveIds) : null;
  const out = new Set(), roots = new Set();
  for (const c of doc.curves || []) {
    if (holdRoots && c.anchors.length) roots.add(c.anchors[0]);
    if (only && !only.has(c.id)) continue;
    for (const a of c.anchors) out.add(a);
  }
  for (const r of roots) out.delete(r);
  return out;
}

/**
 * Where the brush is: on the pointer's ray (head space: `origin`, unit `dir`), at the depth of the first brushable anchor
 * along it (the nearest the camera) of those within `radius` of the ray, so a stroke from behind lands on the back hair
 * even where a front anchor lies closer to the ray. → [x, y, z] or null
 */
export function brushCentre(doc, origin, dir, radius, allowed) {
  let best = null;
  for (const id of allowed) {
    const p = doc.anchors[id];
    if (!p) continue;
    const v = sub(p, origin), t = dot(v, dir);
    if (t <= 0) continue;
    const off = len([v[0] - dir[0] * t, v[1] - dir[1] * t, v[2] - dir[2] * t]);
    if (off >= radius) continue;
    if (!best || t < best.t) best = { t };
  }
  return best ? [origin[0] + dir[0] * best.t, origin[1] + dir[1] * best.t, origin[2] + dir[2] * best.t] : null;
}

/** The brushable anchors within `radius` of `centre`, each with its weight (1 inside `hardness`, easing to 0). → [[id, w]…] */
export function brushWeights(doc, centre, radius, allowed, hardness = SCULPT_DEFAULTS.hardness) {
  const out = [];
  for (const id of allowed) {
    const p = doc.anchors[id];
    if (!p) continue;
    const t = len(sub(p, centre)) / radius;
    if (t >= 1) continue;
    out.push([id, smooth(t < hardness ? 1 : 1 - (t - hardness) / (1 - hardness))]);
  }
  return out;
}

/** Move: each anchor from where it was when the stroke began (`start`: Map id → [x, y, z]) by `delta`, as far as its weight. */
export function moveDab(start, weights, delta) {
  return weights.map(([id, w]) => { const s = start.get(id); return [id, [s[0] + delta[0] * w, s[1] + delta[1] * w, s[2] + delta[2] * w]]; });
}

/** Each anchor's neighbours along every curve it's on; an anchor at the open end of any curve has none (it stays). */
export function neighbours(doc) {
  const nb = new Map(), ends = new Set();
  for (const c of doc.curves || []) {
    const A = c.anchors, n = A.length;
    for (let i = 0; i < n; i++) {
      const prev = i > 0 ? A[i - 1] : c.closed ? A[n - 1] : null, next = i < n - 1 ? A[i + 1] : c.closed ? A[0] : null;
      if (!prev || !next) { ends.add(A[i]); continue; }
      const s = nb.get(A[i]) || new Set();
      s.add(prev).add(next);
      nb.set(A[i], s);
    }
  }
  for (const e of ends) nb.delete(e);
  return nb;
}

/** Smooth: each anchor part of the way (weight × strength × 0.6) to the middle of its neighbours. */
export function smoothDab(doc, weights, strength, nb = neighbours(doc)) {
  const out = [];
  for (const [id, w] of weights) {
    const n = nb.get(id);
    if (!n || !n.size) continue;
    const p = doc.anchors[id], m = [0, 0, 0];
    for (const j of n) { const q = doc.anchors[j]; m[0] += q[0]; m[1] += q[1]; m[2] += q[2]; }
    const k = w * strength * 0.6;
    out.push([id, [p[0] + (m[0] / n.size - p[0]) * k, p[1] + (m[1] / n.size - p[1]) * k, p[2] + (m[2] / n.size - p[2]) * k]]);
  }
  return out;
}

/**
 * Inflate: each anchor out from `centre` (in when `inward`) by weight × strength × radius × 0.05; below the centre, out
 * from the upright line through it, so hanging hair keeps its length.
 */
export function inflateDab(doc, weights, { centre, strength, radius, inward = false }) {
  const s = inward ? -1 : 1, out = [];
  for (const [id, w] of weights) {
    const p = doc.anchors[id], d = sub(p, centre);
    if (d[1] < 0) d[1] = 0;
    const l = len(d);
    if (l < 1e-6) continue;
    const a = (s * w * strength * radius * 0.05) / l;
    out.push([id, [p[0] + d[0] * a, p[1] + d[1] * a, p[2] + d[2] * a]]);
  }
  return out;
}

/**
 * Keep brushed anchors off the head: any nearer its surface than `gap` goes out along its direction from the centre,
 * but never further out than it was before (`before(id)` → [x, y, z]): the floor stops an anchor going in, it doesn't
 * push out one that already lay closer (locks fitted to the scalp sit 2 mm off it, and the field is coarse).
 * `head`: { centre, radius(d) → metres or null } (scalp.js headSurface); where the surface isn't known (null: below the
 * ears, where the field reads the body as a miss) a point is left. → the positions, changed where needed
 */
export function keepOff(positions, head, gap = SCULPT_DEFAULTS.gap, before = null) {
  if (!head) return positions;
  return positions.map(([id, p]) => {
    const d = sub(p, head.centre), l = len(d);
    if (l < 1e-9) return [id, p];
    const u = [d[0] / l, d[1] / l, d[2] / l], r = head.radius(u);
    if (r == null) return [id, p];
    const was = before?.(id), k = Math.min(r + gap, was ? len(sub(was, head.centre)) : Infinity);
    if (l >= k) return [id, p];
    return [id, [head.centre[0] + u[0] * k, head.centre[1] + u[1] * k, head.centre[2] + u[2] * k]];
  });
}
