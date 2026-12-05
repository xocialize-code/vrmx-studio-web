// Keeping drawn hair outside the body (gap plan B1, PRD H2-2). A stroke or a click lands on the head or the body (or on
// a plane facing the view past them), lifted off the surface, so the points themselves are outside it; the straight
// way between two of them can still cut through the body: from beside the ear to the chest it went through the
// shoulder for nearly half its length (measured on Spec). Where a span goes in, a point is put between, on the body's
// surface on the side the view looks from, and each half is checked again.
//
// Adapted from Stylized HairMesh Creator V1's collideBetween (hair-modeler.html; by catarackta, with permission): the
// middle of the stretch pushed out to the mesh's surface seen from the camera, recursively. Ours: the middle of the part
// that is inside rather than of the whole stretch, a floor on how short a span is split, and the body asked through
// two calls so this runs without three.js (the stage answers them on the viewport's posed body; tests use a sphere).
//
//   body.hits(a, b)  → [{ t }] where the straight way from a to b crosses the body's surface (t 0–1 along it), in order
//   body.facing(p)   → the surface on the side the view looks from, on the line of view through p, lifted off it; or null
//
// The document draws a curve through its points, not straight between them, and a stroke that steps between the body and
// the plane behind it zig-zags, so the curve can swing into the body where no straight way does (seen on Spec's
// shoulder). outsideCurve checks the curve itself, as the document samples it, and puts a point where it goes in.
import { newDocument, addCurve } from './document.js';
import { sampleCurves } from './wall.js';

export const BODY_DEFAULTS = Object.freeze({ depth: 4, minSpan: 0.004 });

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The points to put between a and b so the way between them stays outside the body: → [[x, y, z]…] (none if it does). */
export function between(a, b, body, { depth = BODY_DEFAULTS.depth, minSpan = BODY_DEFAULTS.minSpan } = {}, known = null) {
  if (depth <= 0 || dist(a, b) < minSpan) return [];
  const hits = known || body.hits(a, b);
  if (!hits.length) return [];
  // the middle of the stretch that is inside: between the first and the last crossing; with one crossing, from it to the
  // end (a span starts outside, at the last point kept, so one that crosses once ends inside: on the plane, past the
  // body, only — such an end point is left where it was drawn)
  const t0 = hits[0].t, t1 = hits.length > 1 ? hits[hits.length - 1].t : 1;
  const mid = lerp(a, b, (t0 + t1) / 2);
  const q = body.facing(mid);
  if (!q || dist(q, a) < minSpan || dist(q, b) < minSpan) return [];
  return [...between(a, q, body, { depth: depth - 1, minSpan }), q, ...between(q, b, body, { depth: depth - 1, minSpan })];
}

/**
 * A drawn line's points kept outside the body: the same points, with points put between wherever the way between two
 * of them goes in. A point the way to which crosses the surface an odd number of times is inside (the way starts
 * outside): it is moved forward along the view onto the surface, so from where it was drawn it is seen where it was
 * (a point drawn on the plane past the body; a stroke along the body's outline flipping between its front and its side,
 * seen on Spec's shoulder). A point the way to which still goes in where nothing can be put between is left out, unless
 * it is the last. A line that stays outside comes back unchanged (the same values, in a new array).
 */
export function outsidePath(points, body, opts = {}) {
  if (!body || points.length < 2) return points.slice();
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = out[out.length - 1];
    let p = points[i], hits = body.hits(prev, p);
    if (!hits.length) { out.push(p); continue; }
    if (hits.length % 2 === 1) {
      const q = body.facing(p);
      if (q) { p = q; hits = body.hits(prev, p); }
      if (!hits.length) { out.push(p); continue; }
    }
    const ins = between(prev, p, body, opts, hits);
    if (!ins.length && i < points.length - 1) continue;
    out.push(...ins, p);
  }
  return out;
}

const PER = 8; // samples per span when checking the curve

/** The curve the document would draw through `points`: → [{ p, span }] (span: which pair of points it lies between). */
export function curveSamples(points) {
  const doc = newDocument();
  const c = addCurve(doc, points.map((p) => p.slice()));
  const S = sampleCurves(doc, PER).get(c.id) || [];
  const last = points.length - 2;
  return S.map((p, k) => ({ p, span: Math.min(last, Math.floor(k / PER)) }));
}

/**
 * outsidePath, then the curve through the points checked as the document draws it: where it goes into the body, a point
 * is put in that span, on the surface facing the view at the middle of the stretch inside; up to `rounds` times.
 * `sample(points)` → [{ p, span }] (curveSamples by default).
 */
export function outsideCurve(points, body, { rounds = 3, sample = curveSamples, ...opts } = {}) {
  let out = outsidePath(points, body, opts);
  if (!body || out.length < 2) return out;
  for (let r = 0; r < rounds; r++) {
    const S = sample(out);
    const dips = new Map(); // span → [first sample in, last sample in]
    for (let k = 1; k < S.length; k++) {
      if (!body.hits(S[k - 1].p, S[k].p).length) continue;
      const span = S[k - 1].span, d = dips.get(span);
      if (d) d[1] = k; else dips.set(span, [k - 1, k]);
    }
    if (!dips.size) break;
    const add = [];
    for (const [span, [k0, k1]] of dips) {
      const mid = lerp(S[k0].p, S[k1].p, 0.5);
      const q = body.facing(mid);
      const minSpan = opts.minSpan ?? BODY_DEFAULTS.minSpan;
      if (q && dist(q, out[span]) >= minSpan && dist(q, out[span + 1]) >= minSpan) add.push([span, q]);
    }
    if (!add.length) break;
    add.sort((x, y) => y[0] - x[0]); // from the end, so the spans before keep their places
    for (const [span, q] of add) out.splice(span + 1, 0, q);
  }
  return out;
}

/**
 * A sphere as a body, for tests and for a head without a body: centre `c`, radius `r`, seen along the unit direction
 * `view` (from where the camera is towards the scene), points lifted `lift` off it.
 */
export function sphereBody(c, r, view = [0, 0, -1], lift = 0.002) {
  const hitsOnLine = (o, d) => { // the line o + s·d (d not unit): its crossings, s ascending
    const oc = [o[0] - c[0], o[1] - c[1], o[2] - c[2]];
    const A = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, B = 2 * (oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2]), C = oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - r * r;
    const D = B * B - 4 * A * C;
    if (D <= 0 || A === 0) return [];
    const s = Math.sqrt(D);
    return [(-B - s) / (2 * A), (-B + s) / (2 * A)];
  };
  return {
    hits(a, b) { return hitsOnLine(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]]).filter((t) => t > 0 && t < 1).map((t) => ({ t })); },
    facing(p) {
      const s = hitsOnLine(p, view);
      if (!s.length) return null;
      const k = s[0] - lift; // the first surface met coming along the view, lifted back towards the camera
      return [p[0] + view[0] * k, p[1] + view[1] * k, p[2] + view[2] * k];
    },
  };
}
