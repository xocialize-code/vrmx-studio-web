// Sketching (PRD H2-31): freehand strokes drawn in the viewport to plan a hairstyle before any lock is made, the way a
// designer roughs the shape over the reference pictures. A stroke belongs to the side it was drawn from (front, back,
// left, right, top or bottom, whichever the view looks from most nearly) and lies on that side's plane through the
// head's middle, so seen from its side it sits where it was drawn, over the picture and the head alike. It shows while
// its side is the one the view looks from most nearly: the same rule as drawing, so a stroke is always seen where it
// was drawn, and its plane is never more than 55° off the view. Strokes are the
// project's, kept with the reference pictures, never the hairstyle's: nothing about them goes into the document or the
// item. A stroke can be traced into a lock: each of its points carried along the side's direction onto the body, the
// points that miss the body staying on the plane, as the 2D plane's drawing does.

export const SKETCH = Object.freeze({
  colours: Object.freeze(['#ff5d73', '#ffd166', '#4cc9f0', '#80ed99', '#ffffff']),
  widths: Object.freeze([2, 4, 8]),
  width: 4,
  stepPx: 3, // a point kept every 3 px of the pointer's travel
  tolerance: 0.0006, // the stroke simplified to within 0.6 mm
  most: 4000, // points in one stroke
});

/** The sides a stroke can belong to, and the way each looks from (head-bone space, towards the viewer; VRM faces +Z). */
export const SKETCH_SIDES = Object.freeze({ front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0] });

/** The side a view looks from: `toViewer`, the direction from the head towards the camera (head-bone space). */
export function sideOfView(toViewer) {
  let best = 'front', bd = -Infinity;
  for (const [s, n] of Object.entries(SKETCH_SIDES)) {
    const d = n[0] * toViewer[0] + n[1] * toViewer[1] + n[2] * toViewer[2];
    if (d > bd) { bd = d; best = s; }
  }
  return best;
}

/** Whether a stroke of `side` shows for a view looking from `toViewer`: always, or only while its side is the one the
 *  view looks from most nearly (where a stroke drawn now would go). */
export function sketchShows(side, toViewer, ownView = true) {
  if (!ownView) return true;
  return !!SKETCH_SIDES[side] && sideOfView(toViewer) === side;
}

/** The side's plane through `centre`: → { normal, point }; a point is on it when (p − point)·normal = 0. */
export function sidePlane(side, centre = [0, 0.09, 0]) {
  return { normal: [...(SKETCH_SIDES[side] || SKETCH_SIDES.front)], point: [...centre] };
}

/** Where the line from `origin` along `dir` meets the plane, or null if it runs along it (or meets it behind). */
export function onPlane(plane, origin, dir) {
  const n = plane.normal, den = n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2];
  if (Math.abs(den) < 1e-9) return null;
  const t = (n[0] * (plane.point[0] - origin[0]) + n[1] * (plane.point[1] - origin[1]) + n[2] * (plane.point[2] - origin[2])) / den;
  if (t < 0) return null;
  return [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t];
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);

/** How far p is from the segment a–b. */
function fromSegment(p, a, b) {
  const ab = sub(b, a), ap = sub(p, a), l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  if (l2 < 1e-18) return len(ap);
  const t = Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2));
  return len(sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]));
}

/** The stroke with points dropped where it runs straight to within `tol` metres (Ramer–Douglas–Peucker). Ends kept. */
export function simplifyStroke(points, tol = SKETCH.tolerance) {
  if (points.length <= 2) return points.map((p) => p.slice());
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let far = -1, fd = tol;
    for (let k = i + 1; k < j; k++) { const d = fromSegment(points[k], points[i], points[j]); if (d > fd) { fd = d; far = k; } }
    if (far >= 0) { keep[far] = 1; stack.push([i, far], [far, j]); }
  }
  return points.filter((_, k) => keep[k]).map((p) => p.slice());
}

const round = (v) => Math.round(v * 1e5) / 1e5; // 0.01 mm: what the project keeps

/**
 * A stroke as kept: `points` simplified and rounded, its side, colour and width checked. → the stroke, or null when it
 * has fewer than two points apart (a click, not a stroke).
 * @param {number[][]} points
 * @param {{ side?: string, colour?: string, width?: number, id?: string }} [o]
 */
export function makeStroke(points, { side = 'front', colour = SKETCH.colours[0], width = SKETCH.width, id } = {}) {
  const pts = simplifyStroke((Array.isArray(points) ? points : []).filter((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)).slice(0, SKETCH.most))
    .map((p) => p.map(round));
  if (pts.length < 2 || len(sub(pts[0], pts[pts.length - 1])) + pts.slice(1).reduce((t, p, k) => t + len(sub(p, pts[k])), 0) < 1e-4) return null;
  return {
    id: id || `s${Math.random().toString(36).slice(2, 10)}`,
    side: SKETCH_SIDES[side] ? side : 'front',
    colour: /^#[0-9a-f]{6}$/i.test(colour) ? colour.toLowerCase() : SKETCH.colours[0],
    width: SKETCH.widths.includes(width) ? width : SKETCH.width,
    points: pts,
  };
}

/** Strokes read back from a project, anything unreadable left out (they are a plan, never worth refusing a file for). */
export function readSketches(list) {
  if (!Array.isArray(list)) return [];
  const out = [], seen = new Set();
  for (const s of list) {
    const k = s && makeStroke(s.points, s);
    if (!k) continue;
    if (seen.has(k.id)) k.id = makeStroke(k.points, { ...k, id: undefined }).id;
    seen.add(k.id);
    out.push(k);
  }
  return out;
}

/** The strokes as the project keeps them (the order they were drawn in). */
export const writeSketches = (strokes) => (strokes || []).map((s) => ({ id: s.id, side: s.side, colour: s.colour, width: s.width, points: s.points.map((p) => p.slice()) }));

/**
 * The strokes under the pointer: any of whose segments passes within `px` of (x, y) on screen. `project(p)` → [x, y]
 * in client pixels; only strokes `shown(stroke)` count. → [ids]
 */
export function strokesAt(strokes, project, x, y, px = 8, shown = () => true) {
  const ids = [];
  for (const s of strokes) {
    if (!shown(s)) continue;
    const scr = s.points.map(project);
    for (let k = 1; k < scr.length; k++) {
      const [ax, ay] = scr[k - 1], [bx, by] = scr[k], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 < 1e-9 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l2));
      if (Math.hypot(ax + dx * t - x, ay + dy * t - y) <= px) { ids.push(s.id); break; }
    }
  }
  return ids;
}

/**
 * A stroke traced onto the body: each point carried along its side's direction (from the viewer, towards the head) to
 * the first surface it meets, by `facing(p, dir)` (→ the surface point, lifted off it, or null); points that miss stay
 * where they are, on the plane. The points come back a few millimetres apart, for strokeAnchors to fit.
 */
export function traceStroke(stroke, facing, step = 0.003) {
  const n = SKETCH_SIDES[stroke.side] || SKETCH_SIDES.front, dir = [-n[0], -n[1], -n[2]];
  const dense = [];
  const pts = stroke.points;
  for (let k = 0; k < pts.length; k++) {
    if (k === 0) { dense.push(pts[0]); continue; }
    const a = pts[k - 1], b = pts[k], m = Math.max(1, Math.ceil(len(sub(b, a)) / step));
    for (let i = 1; i <= m; i++) dense.push([a[0] + (b[0] - a[0]) * (i / m), a[1] + (b[1] - a[1]) * (i / m), a[2] + (b[2] - a[2]) * (i / m)]);
  }
  return dense.map((p) => facing(p, dir) || p.slice());
}
