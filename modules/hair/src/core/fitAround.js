// Fit around the head (gap plan A1): size and move a generated hair so its inner shell wraps the head with a set gap.
//
// HairDeck makes a hair in the coordinates of the body it was given, but its cap can still be narrower than that head
// (the example hair, made on Spec, sits inside Spec's head from the temples down). So the hair's own inner surface is
// measured, direction by direction over the scalp, and a move plus a size per axis is found that puts it on the head's
// surface plus `gap`: sitting inside the head costs more than floating above it. Plain maths, no three.js, so it can be
// checked without a browser.
//
// A head field (stage.headField) is the head's outer surface seen from a centre: rows × cols directions over the
// sphere in head-bone space, r = distance to the surface (−1 where nothing was hit); centre in world space, basis the
// head bone's world rotation (column-major 4×4).

const DEG = Math.PI / 180;

/** World direction → head-bone direction (the basis is a rotation, so its inverse is its transpose). */
function toHead(basis, x, y, z) {
  const b = basis;
  return [b[0] * x + b[1] * y + b[2] * z, b[4] * x + b[5] * y + b[6] * z, b[8] * x + b[9] * y + b[10] * z];
}
function toWorld(basis, x, y, z) {
  const b = basis;
  return [b[0] * x + b[4] * y + b[8] * z, b[1] * x + b[5] * y + b[9] * z, b[2] * x + b[6] * y + b[10] * z];
}

/** The surface's distance in a head-bone direction (unit), bilinear between the field's samples, skipping misses; null if none. */
export function radiusAt(field, d) {
  const { rows, cols, r } = field;
  const phi = Math.acos(Math.max(-1, Math.min(1, d[1] ?? d.y)));
  let th = Math.atan2(d[0] ?? d.x, d[2] ?? d.z); if (th < 0) th += Math.PI * 2;
  const fi = Math.max(0, Math.min(rows - 1.001, (phi / Math.PI) * rows - 0.5)), fj = (th / (Math.PI * 2)) * cols;
  const i0 = Math.floor(fi), j0 = Math.floor(fj) % cols, i1 = Math.min(rows - 1, i0 + 1), j1 = (j0 + 1) % cols;
  const a = fi - i0, b = fj - Math.floor(fj);
  let sum = 0, wsum = 0;
  for (const [i, j, w] of [[i0, j0, (1 - a) * (1 - b)], [i0, j1, (1 - a) * b], [i1, j0, a * (1 - b)], [i1, j1, a * b]]) {
    const v = r[i * cols + j];
    if (v > 0 && w > 0) { sum += v * w; wsum += w; }
  }
  return wsum > 0 ? sum / wsum : null;
}

/**
 * The scalp: directions (head-bone space) where hair meets the head. The whole cap down to `below` degrees from the top,
 * except the face (in front, lower than `face` degrees from the top, within `faceWidth` degrees either side of straight
 * ahead), where a fringe hangs free of the skin.
 */
export function onScalp(d, { below = 105, face = 55, faceWidth = 55 } = {}) {
  const polar = Math.acos(Math.max(-1, Math.min(1, d[1]))) / DEG;
  if (polar > below) return false;
  const az = Math.abs(Math.atan2(d[0], d[2])) / DEG; // 0 = straight ahead (+z, the way Spec faces)
  return !(polar > face && az < faceWidth);
}

/**
 * The hair's inner shell over the scalp: for each direction bin (in head-bone space, around the field's centre), the
 * vertex at the `share` quantile of distance (a low quantile: the inside layer, not the odd root buried in the skull).
 * points: flat world positions [x, y, z, …]. → [{ p: [x, y, z] world, d: head-bone direction, R: the head's radius }]
 */
export function innerShell(points, field, { rows = 18, cols = 36, share = 0.1, scalp = {} } = {}) {
  const C = field.centre, bins = Array.from({ length: rows * cols }, () => []);
  for (let k = 0; k < points.length; k += 3) {
    const x = points[k] - C[0], y = points[k + 1] - C[1], z = points[k + 2] - C[2];
    const r = Math.hypot(x, y, z);
    if (r < 1e-6) continue;
    const d = toHead(field.basis, x / r, y / r, z / r);
    if (!onScalp(d, scalp)) continue;
    const phi = Math.acos(Math.max(-1, Math.min(1, d[1])));
    let th = Math.atan2(d[0], d[2]); if (th < 0) th += Math.PI * 2;
    const i = Math.min(rows - 1, Math.floor((phi / Math.PI) * rows)), j = Math.min(cols - 1, Math.floor((th / (Math.PI * 2)) * cols));
    bins[i * cols + j].push([r, k]);
  }
  const out = [];
  for (const b of bins) {
    if (b.length < 3) continue;
    b.sort((u, v) => u[0] - v[0]);
    const k = b[Math.min(b.length - 1, Math.floor(share * b.length))][1];
    const p = [points[k], points[k + 1], points[k + 2]];
    const x = p[0] - C[0], y = p[1] - C[1], z = p[2] - C[2], r = Math.hypot(x, y, z);
    const d = toHead(field.basis, x / r, y / r, z / r);
    const R = radiusAt(field, d);
    if (R) out.push({ p, d, R });
  }
  return out;
}

/** The fit as a world matrix (column-major 4×4): about the field's centre C, in head-bone axes, sized by s and moved by t (head-bone axes, metres). */
export function fitMatrix(field, s, t) {
  const B = field.basis, C = field.centre;
  // M = T(C + B t) · B · S · Bᵀ · T(−C)
  const cols = [0, 1, 2].map((a) => { const e = [0, 0, 0]; e[a] = 1; const h = toHead(B, ...e); return toWorld(B, h[0] * s[0], h[1] * s[1], h[2] * s[2]); });
  const L = [cols[0], cols[1], cols[2]]; // the linear part's columns (images of world x, y, z)
  const tw = toWorld(B, ...t);
  const m = new Array(16).fill(0);
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) m[c * 4 + r] = L[c][r];
  for (let r = 0; r < 3; r++) m[12 + r] = C[r] + tw[r] - (L[0][r] * C[0] + L[1][r] * C[1] + L[2][r] * C[2]);
  m[15] = 1;
  return m;
}

function apply(m, p) {
  return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
}

/** How far each shell point sits from where it should be (the head's surface plus gap), after the matrix m: metres, negative inside. */
function misses(shell, field, m, gap) {
  const C = field.centre;
  return shell.map(({ p }) => {
    const q = apply(m, p), x = q[0] - C[0], y = q[1] - C[1], z = q[2] - C[2], r = Math.hypot(x, y, z);
    const R = radiusAt(field, toHead(field.basis, x / r, y / r, z / r));
    return R == null ? 0 : r - (R + gap);
  });
}

/** Nelder–Mead on f over x0 (small problems only). */
function minimise(f, x0, step, iterations = 600) {
  const n = x0.length;
  let pts = [x0.slice()];
  for (let i = 0; i < n; i++) { const p = x0.slice(); p[i] += step[i]; pts.push(p); }
  let vals = pts.map(f);
  for (let it = 0; it < iterations; it++) {
    const order = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]);
    pts = order.map((i) => pts[i]); vals = order.map((i) => vals[i]);
    if (Math.abs(vals[n] - vals[0]) < 1e-12) break;
    const c = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) c[k] += pts[i][k] / n;
    const at = (t) => c.map((v, k) => v + t * (pts[n][k] - v));
    const xr = at(-1), fr = f(xr);
    if (fr < vals[0]) { const xe = at(-2), fe = f(xe); if (fe < fr) { pts[n] = xe; vals[n] = fe; } else { pts[n] = xr; vals[n] = fr; } continue; }
    if (fr < vals[n - 1]) { pts[n] = xr; vals[n] = fr; continue; }
    const xc = at(fr < vals[n] ? -0.5 : 0.5), fc = f(xc);
    if (fc < Math.min(fr, vals[n])) { pts[n] = xc; vals[n] = fc; continue; }
    for (let i = 1; i <= n; i++) { pts[i] = pts[i].map((v, k) => pts[0][k] + 0.5 * (v - pts[0][k])); vals[i] = f(pts[i]); }
  }
  return pts[0];
}

/** Share of shell points inside the head (after m), and the deepest (metres). */
export function shellReport(shell, field, m, gap = 0) {
  const e = misses(shell, field, m, gap);
  const inside = e.filter((v) => v < 0);
  return { points: e.length, inside: e.length ? inside.length / e.length : 0, deepest: inside.length ? -Math.min(...inside) : 0, mean: e.length ? e.reduce((a, b) => a + b, 0) / e.length : 0 };
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/**
 * Fit a hair (its world points as shown) around the head in `field`.
 * gap: metres between the inner shell and the head; axes: false for one size for all three axes.
 * → { matrix (world, column-major, to multiply in front of the hair's placement), size [w, h, d], move [x, y, z] (head-bone
 *   axes, m), before, after (shellReport), shell (point count) } or null when the hair doesn't cover enough of the scalp.
 */
export function fitAroundHead(points, field, { gap = 0.003, axes = true, inside = 6, limits = [0.9, 1.8], reach = 0.03, together = 0 } = {}) {
  const shell = innerShell(points, field);
  if (shell.length < 12) return null;
  const cost = (s, t) => {
    if (s.some((v) => v < limits[0] || v > limits[1]) || t.some((v) => Math.abs(v) > reach)) return 1e9;
    const e = misses(shell, field, fitMatrix(field, s, t), gap);
    let sum = 0;
    for (const v of e) sum += v < 0 ? inside * v * v : v * v;
    // a little pull towards no change, so a well-fitting hair is left alone
    const keep = 1e-6 * ((s[0] - 1) ** 2 + (s[1] - 1) ** 2 + (s[2] - 1) ** 2) + 1e-4 * (t[0] ** 2 + t[1] ** 2 + t[2] ** 2);
    // and towards one size: the axes may differ, but a hair squashed flat to dodge the head is not a fit
    const mean = (s[0] + s[1] + s[2]) / 3;
    const apart = together * 1e-4 * ((s[0] - mean) ** 2 + (s[1] - mean) ** 2 + (s[2] - mean) ** 2) / (mean * mean);
    return sum / e.length + keep + apart * 100;
  };
  // one size first, then (if asked) width, height and depth apart, starting from it
  const one = minimise((x) => cost([x[0], x[0], x[0]], [x[1], x[2], x[3]]), [1, 0, 0, 0], [0.1, 0.01, 0.01, 0.01]);
  let s = [one[0], one[0], one[0]], t = [one[1], one[2], one[3]];
  // the height never goes below 100 % unless the whole hair is shrinking: a lock made shorter to dodge the head is a
  // false fit (the scalp alone would take it: squashed and lifted, the shell clears the head and the lengths are lost)
  const tallest = Math.min(1, one[0]);
  if (axes) {
    // from several starts (one size; no change; one size with the height kept), keeping the best: a hair can also be
    // made to dodge the head by squashing it and lifting it, a false fit the search can settle in from a single start
    const f6 = (x) => (x[1] < tallest ? 1e9 : cost([x[0], x[1], x[2]], [x[3], x[4], x[5]]));
    const starts = [[...s, ...t], [Math.max(1, tallest), Math.max(1, tallest), Math.max(1, tallest), 0, 0, 0], [s[0], Math.max(1, tallest), s[0], ...t]];
    let best = null, bestCost = Infinity;
    for (const x0 of starts) {
      const x = minimise(f6, x0, [0.05, 0.05, 0.05, 0.005, 0.005, 0.005], 1500);
      const c = f6(x);
      if (c < bestCost) { best = x; bestCost = c; }
    }
    s = best.slice(0, 3); t = best.slice(3);
  }
  let matrix = fitMatrix(field, s, t);
  const before = shellReport(shell, field, IDENTITY, 0);
  let after = shellReport(shell, field, matrix, 0);
  // a fit that leaves more of the shell inside the head and none of it less deep is no fit: the hair stays as made
  // (seen on sheet-like hairs, where shrinking and lifting trades floating for sinking)
  const kept = after.inside > before.inside + 0.005 && after.deepest >= before.deepest - 0.002;
  if (kept) { matrix = IDENTITY.slice(); s = [1, 1, 1]; t = [0, 0, 0]; after = before; }
  return { matrix, size: s, move: t, before, after, shell: shell.length, kept };
}

// ---- A hair made off the body (run 3, gap 4) ----
//
// HairDeck makes a hair on Spec, in Spec's coordinates. A mesh made some other way (TRELLIS.2 on a wig sheet, any GLB
// modelled on its own) lands wherever it was made, often centred on the origin and a metre tall, and the fit above can't
// find the scalp in it. So it is first moved and sized to where HairDeck puts a hair, measured over 37 of its hairs
// (challenge runs 1–3, the example hair, run 2's bob):
// - its top (the 99.5th percentile of heights, so a stray point doesn't count) 212–240 mm above Spec's head bone, 220
//   in the middle;
// - its crown (the top 5 cm) in the middle side to side, about 12 mm in front of the bone;
// - 5–8 cm below its top, 186–258 mm wide (200 in the middle) and 213–297 mm deep (235).
// Sized by that band rather than the whole box, so long hair, a cape or plaits don't count. The fit above then does the
// real work: a band a little narrow (a thick sculpted shell) puts it inside the head, which the fit grows out of.
//
// The crown is the wrong anchor for a hair whose top isn't over the head: on a high ponytail (corpus ponytail-wig) the
// top 5 cm are the tie, so lining it up puts the hair about 110 mm too far forward, and the fit, pinned at its width
// limit, leaves a third of the scalp inside. So it can also be anchored by the front of its fringe: the furthest-forward
// point (99th percentile) in the middle 10 cm, 8–12 cm below the top, which is 117–128 mm in front of the bone on 16
// HairDeck hairs (122 in the middle). Fit to Head anchors by the crown, and by the fringe only when that fit is pinned
// at a limit and the fringe's leaves clearly less inside (betterPlacing): the crown is the better anchor for the rest.

/** Where HairDeck puts a hair on Spec: its head bone (world), and the hair's top, crown and the band below the top. */
export const SPEC_HAIR = { bone: [0, 1.3715633, -0.024711], top: 0.22, crownZ: 0.012, band: [0.05, 0.08], width: 0.2, depth: 0.235, frontZ: 0.122 };
// a hair counts as on Spec's head when its top, band and crown (or the front of its fringe) are within these of where
// HairDeck puts them
const ON_SPEC = { top: [0.15, 0.35], crownX: 0.06, crownZ: 0.08, frontZ: 0.03, width: [0.12, 0.4] };

const quantile = (a, t) => { const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.floor(t * s.length)))]; };

/**
 * How a hair's points (flat [x, y, z, …], in its own coordinates, which for a HairDeck hair are Spec's) sit, scaled by s:
 * its top, its crown's middle (x, z), the width, depth and middle (x) of the band 5–8 cm (after scaling) below its top,
 * and the front of its fringe (z; NaN when there is none). Measured on up to 60,000 points.
 */
function hairShape(points, s = 1) {
  const n = points.length / 3, step = Math.max(1, Math.ceil(n / 60000)), ys = [];
  for (let i = 0; i < n; i += step) ys.push(points[i * 3 + 1]);
  const top = quantile(ys, 0.995);
  const xs = [], zs = [];
  let cx = 0, cz = 0, cn = 0;
  for (let i = 0; i < n; i += step) {
    const y = points[i * 3 + 1];
    if (y >= top - 0.05 / s && y <= top) { cx += points[i * 3]; cz += points[i * 3 + 2]; cn++; }
    if (y <= top - SPEC_HAIR.band[0] / s && y >= top - SPEC_HAIR.band[1] / s) { xs.push(points[i * 3]); zs.push(points[i * 3 + 2]); }
  }
  const width = xs.length > 2 ? quantile(xs, 0.99) - quantile(xs, 0.01) : 0;
  const depth = zs.length > 2 ? quantile(zs, 0.99) - quantile(zs, 0.01) : 0;
  const mid = xs.length > 2 ? (quantile(xs, 0.99) + quantile(xs, 0.01)) / 2 : 0;
  // the front of the fringe: the middle 10 cm, 8–12 cm below the top
  const fz = [];
  for (let i = 0; i < n; i += step) {
    const y = points[i * 3 + 1];
    if (Math.abs(points[i * 3] - mid) < 0.05 / s && y <= top - 0.08 / s && y >= top - 0.12 / s) fz.push(points[i * 3 + 2]);
  }
  return { top, crown: cn ? [cx / cn, cz / cn] : [0, 0], width, depth, mid, front: fz.length > 2 ? quantile(fz, 0.99) : NaN };
}

/** Whether a hair's points (its own coordinates) sit where HairDeck puts a hair on Spec, with what was measured. */
export function sitsOnSpec(points) {
  const h = hairShape(points), B = SPEC_HAIR.bone;
  const top = h.top - B[1], x = h.crown[0] - B[0], z = h.crown[1] - B[2], front = h.front - B[2];
  const on = top >= ON_SPEC.top[0] && top <= ON_SPEC.top[1] && Math.abs(x) <= ON_SPEC.crownX
    && (Math.abs(z - SPEC_HAIR.crownZ) <= ON_SPEC.crownZ || Math.abs(front - SPEC_HAIR.frontZ) <= ON_SPEC.frontZ)
    && h.width >= ON_SPEC.width[0] && h.width <= ON_SPEC.width[1];
  return { on, top, crown: [x, z], front, width: h.width, depth: h.depth };
}

/**
 * A hair made off Spec's head moved and sized (one size) to where HairDeck puts one: its top 220 mm above the head bone,
 * its crown in the middle, and the band 5–8 cm below its top 200 mm wide and 235 mm deep (the mean of the two sizes).
 * anchor 'front': the band's middle in the middle and the front of its fringe 122 mm in front of the bone instead of
 * the crown. points: flat, its own coordinates. → null when it already sits on Spec's head (or there is nothing to
 * measure), else { matrix (column-major 4×4, applied before the hair's placement), scale, move [x, y, z] (metres), anchor,
 * was (sitsOnSpec) }
 */
export function placeOnSpec(points, { anchor = 'crown' } = {}) {
  if (!points || points.length < 9) return null;
  const was = sitsOnSpec(points);
  if (was.on) return null;
  // the band is measured at its height after scaling, so the size is found by going round a few times
  let s = 1;
  for (let k = 0; k < 8; k++) {
    const h = hairShape(points, s);
    if (!(h.width > 0 && h.depth > 0)) break;
    const next = (SPEC_HAIR.width / h.width + SPEC_HAIR.depth / h.depth) / 2;
    if (Math.abs(next - s) < 1e-4 * s) { s = next; break; }
    s = next;
  }
  if (!(s > 0) || !Number.isFinite(s)) return null;
  const h = hairShape(points, s), B = SPEC_HAIR.bone;
  if (anchor === 'front' && !Number.isFinite(h.front)) return null;
  const move = anchor === 'front'
    ? [B[0] - s * h.mid, B[1] + SPEC_HAIR.top - s * h.top, B[2] + SPEC_HAIR.frontZ - s * h.front]
    : [B[0] - s * h.crown[0], B[1] + SPEC_HAIR.top - s * h.top, B[2] + SPEC_HAIR.crownZ - s * h.crown[1]];
  const matrix = [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, move[0], move[1], move[2], 1];
  return { matrix, scale: s, move, anchor, was };
}

/** Whether a fit (fitAroundHead's) stopped at one of its limits: a size at 90 % or 180 %, or a move of 30 mm. */
export function fitAtLimit(fit, { limits = [0.9, 1.8], reach = 0.03 } = {}) {
  return !!fit && !fit.kept && (fit.size.some((v) => v <= limits[0] + 1e-3 || v >= limits[1] - 1e-3) || fit.move.some((v) => Math.abs(v) >= reach - 1e-4));
}

/**
 * Which placing of a hair made off the body to keep, from the fits after each: 'front' (the front of the fringe) only
 * when the crown's found no scalp, or stopped at a limit and the front's leaves clearly less of the scalp inside
 * (margin, a share of it); else 'crown'. Fits picked on the share inside alone can be gamed (a fit pushed to its limits
 * can score less inside), and near ties flip with sampling, so the crown, better for most, is kept unless it failed.
 */
export function betterPlacing(crown, front, { margin = 0.05 } = {}) {
  if (!front) return 'crown';
  if (!crown) return 'front';
  return fitAtLimit(crown) && front.after.inside < crown.after.inside - margin ? 'front' : 'crown';
}

/**
 * A hair made off the body, in Spec's coordinates (no other head), placed by its crown or the front of its fringe,
 * whichever betterPlacing keeps, and fitted around the head in `field`. → { place (placeOnSpec, null when it was on
 * Spec already), fit (fitAroundHead or null), points (placed) }
 */
export function placeAndFit(points, field, fitOptions = {}) {
  const apply = (m) => { const P = new Float64Array(points.length); for (let i = 0; i < points.length; i += 3) for (let c = 0; c < 3; c++) P[i + c] = m[c] * points[i] + m[4 + c] * points[i + 1] + m[8 + c] * points[i + 2] + m[12 + c]; return P; };
  const crown = placeOnSpec(points);
  if (!crown) return { place: null, fit: field ? fitAroundHead(points, field, fitOptions) : null, points };
  const Pc = apply(crown.matrix), fc = field ? fitAroundHead(Pc, field, fitOptions) : null;
  const front = field ? placeOnSpec(points, { anchor: 'front' }) : null;
  if (!front) return { place: crown, fit: fc, points: Pc };
  const Pf = apply(front.matrix), ff = fitAroundHead(Pf, field, fitOptions);
  return betterPlacing(fc, ff) === 'front' ? { place: front, fit: ff, points: Pf } : { place: crown, fit: fc, points: Pc };
}

/**
 * The cards of a hair mesh: its connected pieces, joined by shared indices and by shared positions (UV seams).
 * points: flat positions; index: triangle indices or null (unindexed). → Int32Array, a card number per vertex.
 */
export function cardsOf(points, index) {
  const n = points.length / 3, parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };
  const at = new Map();
  for (let i = 0; i < n; i++) {
    const key = `${points[i * 3].toFixed(5)},${points[i * 3 + 1].toFixed(5)},${points[i * 3 + 2].toFixed(5)}`;
    if (at.has(key)) join(i, at.get(key)); else at.set(key, i);
  }
  const tri = index ?? Uint32Array.from({ length: n }, (_, i) => i);
  for (let k = 0; k + 2 < tri.length; k += 3) { join(tri[k], tri[k + 1]); join(tri[k], tri[k + 2]); }
  const id = new Map(), card = new Int32Array(n);
  for (let i = 0; i < n; i++) { const r = find(i); if (!id.has(r)) id.set(r, id.size); card[i] = id.get(r); }
  return card;
}

/**
 * Fit with the lengths kept (gap plan A1): the fit's matrix `F` (world, from fitAroundHead) applied in full over the
 * scalp, and the free lengths of each card moved with the place they leave the scalp, so they keep falling instead of
 * swinging out with the size. A size about the head's centre takes a back lock hanging 30 cm down out by as much again
 * as its depth; here it moves only as far as its root does.
 * - Within `band[0]` of the head's surface a vertex takes F; past `band[1]` it is free; in between it blends
 *   (smoothstep). Measured over the scalp, the face and 10° past the scalp line, where it is or where F takes it,
 *   whichever is closer; not over the neck, where the lengths hang.
 * - A card's free part moves by the mean of F's move over its vertices in the blend band (where it leaves the scalp, up,
 *   sideways or down); a card with none there but some on the scalp, by the move of its scalp vertices furthest out;
 *   a card that never touches the scalp (a loose curl, a tail piece), by the nearest such card's move.
 * points: flat world positions as shown before the fit; index: triangle indices or null.
 * → { points: Float32Array (world, fitted), free: vertices that kept their shape, cards }
 */
export function warpFit(points, index, field, F, { band = [0.035, 0.07], scalp = {} } = {}) {
  const n = points.length / 3, C = field.centre;
  const card = cardsOf(points, index);
  const nCards = card.reduce((a, c) => Math.max(a, c + 1), 0);
  const w = new Float32Array(n), move = new Float32Array(n * 3);
  const scalpWeight = (p) => {
    const x = p[0] - C[0], y = p[1] - C[1], z = p[2] - C[2], r = Math.hypot(x, y, z);
    if (r < 1e-6) return 1;
    const d = toHead(field.basis, x / r, y / r, z / r);
    // every direction the head's surface is measured in counts here, the face and the nape too: hair left free just
    // off the scalp (a fringe over the forehead, the nape below the scalp line) is carried into the head by its card's move
    const R = onScalp(d, { ...scalp, face: 180, below: 115 }) ? radiusAt(field, d) : null;
    if (R == null) return 0;
    const h = r - R;
    if (h <= band[0]) return 1;
    if (h >= band[1]) return 0;
    const u = 1 - (h - band[0]) / (band[1] - band[0]);
    return u * u * (3 - 2 * u);
  };
  for (let i = 0; i < n; i++) {
    const p = [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]], q = apply(F, p);
    move[i * 3] = q[0] - p[0]; move[i * 3 + 1] = q[1] - p[1]; move[i * 3 + 2] = q[2] - p[2];
    // on the scalp where it is, or where the fit takes it: a side lock a too-narrow cap pulls in front of the temples (or
    // below the scalp line) is scalp hair once widened, and left free it would stay inside the head
    w[i] = Math.max(scalpWeight(p), scalpWeight(q));
  }
  // each card's anchor move: its blend band, else its scalp vertices furthest out
  const sum = new Float64Array(nCards * 4), top = new Float64Array(nCards).fill(-Infinity);
  for (let i = 0; i < n; i++) if (w[i] > 0 && w[i] < 1) {
    const c = card[i], k = w[i] * (1 - w[i]);
    sum[c * 4] += move[i * 3] * k; sum[c * 4 + 1] += move[i * 3 + 1] * k; sum[c * 4 + 2] += move[i * 3 + 2] * k; sum[c * 4 + 3] += k;
  }
  const dist = (i) => Math.hypot(points[i * 3] - C[0], points[i * 3 + 1] - C[1], points[i * 3 + 2] - C[2]);
  for (let i = 0; i < n; i++) if (w[i] === 1 && sum[card[i] * 4 + 3] === 0) top[card[i]] = Math.max(top[card[i]], dist(i));
  for (let i = 0; i < n; i++) {
    const c = card[i];
    if (w[i] === 1 && sum[c * 4 + 3] === 0 && dist(i) >= top[c] - 0.005) { sum[c * 4] += move[i * 3] * 1e-3; sum[c * 4 + 1] += move[i * 3 + 1] * 1e-3; sum[c * 4 + 2] += move[i * 3 + 2] * 1e-3; sum[c * 4 + 3] += 1e-3; }
  }
  const anchor = new Float64Array(nCards * 3), has = new Uint8Array(nCards), centroid = new Float64Array(nCards * 4);
  for (let c = 0; c < nCards; c++) if (sum[c * 4 + 3] > 0) { has[c] = 1; for (let k = 0; k < 3; k++) anchor[c * 3 + k] = sum[c * 4 + k] / sum[c * 4 + 3]; }
  for (let i = 0; i < n; i++) { const c = card[i]; for (let k = 0; k < 3; k++) centroid[c * 4 + k] += points[i * 3 + k]; centroid[c * 4 + 3]++; }
  // cards that never touch the scalp take the nearest anchored card's move
  const anchored = [];
  for (let c = 0; c < nCards; c++) if (has[c]) anchored.push(c);
  for (let c = 0; c < nCards; c++) {
    if (has[c]) continue;
    let best = -1, bd = Infinity;
    const cx = centroid[c * 4] / centroid[c * 4 + 3], cy = centroid[c * 4 + 1] / centroid[c * 4 + 3], cz = centroid[c * 4 + 2] / centroid[c * 4 + 3];
    for (const a of anchored) {
      const m = centroid[a * 4 + 3], dd = Math.hypot(centroid[a * 4] / m - cx, centroid[a * 4 + 1] / m - cy, centroid[a * 4 + 2] / m - cz);
      if (dd < bd) { bd = dd; best = a; }
    }
    if (best >= 0) for (let k = 0; k < 3; k++) anchor[c * 3 + k] = anchor[best * 3 + k];
    else { // no card touches the scalp: nothing to anchor to, so the plain fit
      for (let i = 0; i < n; i++) if (card[i] === c) w[i] = 1;
    }
  }
  const out = new Float32Array(points.length);
  let free = 0;
  for (let i = 0; i < n; i++) {
    const c = card[i], a = w[i];
    if (a === 0) free++;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = points[i * 3 + k] + a * move[i * 3 + k] + (1 - a) * anchor[c * 3 + k];
  }
  return { points: out, free, cards: nCards };
}

/** Multiply two column-major 4×4 matrices (a · b). */
export function multiply(a, b) {
  const m = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) m[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return m;
}
