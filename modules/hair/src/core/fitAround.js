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
  const matrix = fitMatrix(field, s, t);
  return { matrix, size: s, move: t, before: shellReport(shell, field, IDENTITY, 0), after: shellReport(shell, field, matrix, 0), shell: shell.length };
}

/** Multiply two column-major 4×4 matrices (a · b). */
export function multiply(a, b) {
  const m = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) m[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return m;
}
