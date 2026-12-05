// Flat locks (V1's Lock mode, "ribbons"): a curve that is the middle line of a flat strip, with a width and a rotation
// at each anchor (plan §5, phase 4b). The method is Stylized HairMesh Creator V1 1.0.3's, by catarackta (see NOTICE):
// ribAnchorVals, ribFrame (hair-modeler.html 6834–6897), ribRoot and ribTrunkDir (6800–6832), ribConvert (7157–7181).
//
// Changes from V1: the strip stays live (conversion meshes it, its loops spaced by the group's loop step like a walled
// lock's) and can still be converted into two curves and a wall; extrude, offset, glue and three-anchor (volume)
// branches are not taken yet.
//
// A ribbon: { id, group, name, curve, k: { [anchorId]: { w, r } } (w: half width, m; r: rotation, degrees),
//             smooth (0…1), tip (share of the length that narrows to a point), view: [x, y, z] (the direction the
//             strip faced when drawn), ends: null | [anchorA, anchorB] (a branch: it starts between two anchors),
//             split?: { n, len, spread } (gap plan B9: split tips, below), along?: { width?, twist? } (H2-17, along.js:
//             graphs root to tip on top of the anchors' widths and rotations; a flat strip has no depth) }
//
// Split tips (B9, ours): the strip divides into `n` points over the last `len` of its length, each narrowing straight to
// its own tip, so V-shaped notches open between them; `spread` fans the points out (0: they stay within the lock's
// width; 1: the outer tips twice as far out). The points take the place of the narrowing tip (`tip` is not used while
// split). The mesh has a pair of edge vertices per point on every loop: above the split each point's right edge lies
// on the next point's left, and the welds join them into one strip.
import { resample, polylineLength } from './curve.js';
import { spineRows, atF, CONV_DEFAULTS } from './rows.js';
import { sub, add, scale, dot, cross, normalize, lengthSq, dist, clamp } from './vec.js';
import { lifted } from './volume.js';
import { graphAt } from './along.js';

export const RIBBON_DEFAULTS = Object.freeze({ smooth: 0.4, tip: 0.25 });
export const SPLIT_DEFAULTS = Object.freeze({ n: 3, len: 0.2, spread: 0.2 });
export const SPLIT_LIMITS = Object.freeze({ n: [2, 6], len: [0.05, 0.6], spread: [0, 1] });

/** A flat lock's split tips, kept in range, or null when it has none (fewer than two points). */
export function splitOf(rib) {
  const s = rib?.split;
  if (!s || typeof s !== 'object' || !(s.n >= 2)) return null;
  const k = (key) => clamp(Number.isFinite(s[key]) ? s[key] : SPLIT_DEFAULTS[key], ...SPLIT_LIMITS[key]);
  return { n: Math.round(k('n')), len: k('len'), spread: k('spread') };
}

/**
 * Where a split lock's points lie across it at a share `t` of its length (0 root, 1 tip), in half widths from the middle
 * line: → [[left, right]…] one per point. Above the split the points tile the width edge to edge.
 */
export function splitAcross(split, t) {
  const { n, len, spread } = split;
  const u = t <= 1 - len ? 1 : clamp((1 - t) / len, 0, 1); // 1 where it splits, 0 at the tips
  const out = [];
  for (let j = 0; j < n; j++) {
    const c = (-1 + (2 * j + 1) / n) * (1 + spread * (1 - u)), h = u / n;
    out.push([c - h, c + h]);
  }
  return out;
}
const NS = 160;

/** Width and rotation at each anchor of the curve: set ones as stored, the rest linear between their neighbours. */
export function ribAnchorVals(rib, anchors, fallbackW = 0.005) {
  const n = anchors.length;
  const set = anchors.map((a) => rib.k?.[a] || null);
  const known = set.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  if (!known.length) return anchors.map(() => ({ w: fallbackW, r: 0 }));
  return anchors.map((_, i) => {
    if (set[i]) return { w: set[i].w, r: set[i].r ?? 0 };
    const lo = [...known].reverse().find((k) => k < i), hi = known.find((k) => k > i);
    if (lo === undefined) return { ...set[hi] };
    if (hi === undefined) return { ...set[lo] };
    const t = (i - lo) / (hi - lo);
    return { w: set[lo].w + (set[hi].w - set[lo].w) * t, r: (set[lo].r ?? 0) + ((set[hi].r ?? 0) - (set[lo].r ?? 0)) * t };
  });
}

// monotone cubic Hermite through (xs, ys), Fritsch–Carlson: no overshoot between anchors
function monotone(xs, ys) {
  const n = xs.length;
  if (n === 1) return () => ys[0];
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(xs[i + 1] - xs[i], 1e-12));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && xs[i + 1] < x) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// a Gaussian blur over arc length, the ends extended flat (padded with the end values out to 3 sigma)
function gaussian(vals, L, sigma) {
  const n = vals.length;
  if (sigma <= 0 || n < 2) return vals.slice();
  const dl = (L[n - 1] - L[0]) / (n - 1) || 1e-9, m = Math.min(Math.ceil((3 * sigma) / dl), 4 * n);
  const xs = [], ys = [];
  for (let k = m; k >= 1; k--) { xs.push(L[0] - k * dl); ys.push(vals[0]); }
  for (let i = 0; i < n; i++) { xs.push(L[i]); ys.push(vals[i]); }
  for (let k = 1; k <= m; k++) { xs.push(L[n - 1] + k * dl); ys.push(vals[n - 1]); }
  return vals.map((_, i) => {
    let s = 0, w = 0;
    for (let j = 0; j < xs.length; j++) { const k = Math.exp(-(((xs[j] - L[i]) / sigma) ** 2) / 2); s += ys[j] * k; w += k; }
    return s / w;
  });
}

const rotateAbout = (v, axis, ang) => {
  const c = Math.cos(ang), s = Math.sin(ang);
  return add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)));
};
function rotateBetween(v, a, b) {
  const k = cross(a, b), s = Math.hypot(...k), c = dot(a, b);
  if (s < 1e-12) return c > 0 ? v.slice() : scale(v, -1);
  return rotateAbout(v, scale(k, 1 / s), Math.atan2(s, c));
}

/**
 * The strip's frame along a sampled middle line: at each sample its point, across axis and half width (V1's ribFrame:
 * monotone cubic between the anchors' values, a Gaussian smoothing, the tip narrowing, the across axis carried along
 * without twisting and turned by the rotation). `anchorAt[k]`: the sample index of anchor k.
 * `rootAxis`: for a branch, the axis between its two end anchors, kept at the root. → [{ p, A, w, T }]
 */
export function ribFrame(rib, P, vals, anchorAt, { rootAxis = null, narrow = true } = {}) {
  const n = P.length;
  const L = [0];
  for (let i = 1; i < n; i++) L.push(L[i - 1] + dist(P[i], P[i - 1]));
  const total = L[n - 1] || 1e-9;
  const xs = anchorAt.map((i) => L[i]);
  const fw = monotone(xs, vals.map((v) => v.w)), fr = monotone(xs, vals.map((v) => v.r));
  let w = L.map(fw), r = L.map(fr);
  const sigma = (rib.smooth ?? RIBBON_DEFAULTS.smooth) * 0.12 * total;
  const w0 = w[0];
  w = gaussian(w, L, sigma); r = gaussian(r, L, sigma);
  if (rootAxis) { const bump = w0 - w[0], s2 = sigma * 1.5 || 1e-9; w = w.map((v, i) => v + bump * Math.exp(-((L[i] / s2) ** 2) / 2)); }
  // the graphs along the lock (H2-17), when it has them: a share of the width, degrees on top of the rotation
  const gW = rib.along?.width, gT = rib.along?.twist;
  if (gW) w = w.map((v, i) => v * graphAt(gW, L[i] / total));
  if (gT) r = r.map((v, i) => v + graphAt(gT, L[i] / total));
  const tip = narrow ? clamp(rib.tip ?? RIBBON_DEFAULTS.tip, 0, 0.95) : 0;
  if (tip > 0) w = w.map((v, i) => { const t = L[i] / total; if (t <= 1 - tip) return v; const u = (1 - t) / tip; return v * u * (2 - u); });
  const T = P.map((_, i) => { const t = sub(P[Math.min(i + 1, n - 1)], P[Math.max(i - 1, 0)]); return lengthSq(t) > 1e-20 ? normalize(t) : [0, -1, 0]; });
  const perp = (v, t) => sub(v, scale(t, dot(v, t)));
  let A = rootAxis ? perp(rootAxis, T[0]) : cross(T[0], rib.view || [0, 0, 1]);
  if (lengthSq(A) < 1e-12) A = perp([1, 0, 0], T[0]);
  A = normalize(A);
  const out = [];
  for (let i = 0; i < n; i++) {
    if (i) { A = normalize(perp(rotateBetween(A, T[i - 1], T[i]), T[i])); }
    const turned = rootAxis && i === 0 ? A : normalize(rotateAbout(A, T[i], (r[i] * Math.PI) / 180));
    out.push({ p: P[i], A: turned, w: Math.max(w[i], 0), T: T[i] });
  }
  return out;
}

/** The sample index of each anchor on a curve sampled `per` samples a span (sampleCurves' layout). */
export const anchorSamples = (anchorCount, per) => Array.from({ length: anchorCount }, (_, k) => k * per);

/**
 * The flat strip: its loops placed along the middle line by the group's loop settings, two edges each.
 * `line`: the curve's samples (per samples a span), `anchors`: its anchor ids. → { pos, faces, rows, cols, cent, along } or null
 */
export function ribbonMesh(rib, line, anchors, { conv = CONV_DEFAULTS, per = 16, center = [0, 0, 0], ends = null } = {}) {
  if (!line || line.length < 2 || polylineLength(line) < 1e-6) return null;
  const split = splitOf(rib);
  const F0 = ribFrame(rib, line, ribAnchorVals(rib, anchors), anchorSamples(anchors.length, per), { rootAxis: ends ? sub(ends[1], ends[0]) : null, narrow: !split });
  const P = resample(line, NS);
  // split: a loop where the lock splits, kept whatever its spacing (as a welded trunk's loop is: a short split would
  // otherwise lose it to the tip), and twice as many loops from there to the tips, so the points have a shape
  let guides = [];
  if (split) {
    const LS = [0];
    for (let i = 1; i < NS; i++) LS.push(LS[i - 1] + dist(P[i], P[i - 1]));
    const tot = LS[NS - 1], d = tot * (1 - split.len);
    let i = 0;
    while (i < NS - 2 && LS[i + 1] < d) i++;
    const f = i + clamp((d - LS[i]) / (LS[i + 1] - LS[i] || 1e-9), 0, 1);
    guides = [{ f, dens: 1, rad: 0, trunk: true }, { f: NS - 1, dens: 2, rad: tot * split.len, blend: 0 }];
  }
  const rows = spineRows(P, { ...CONV_DEFAULTS, ...conv }, guides);
  // the frame at a row: from the samples of the curve itself, at the same share of the length
  const L0 = [0];
  for (let i = 1; i < line.length; i++) L0.push(L0[i - 1] + dist(line[i], line[i - 1]));
  const LP = [0];
  for (let i = 1; i < NS; i++) LP.push(LP[i - 1] + dist(P[i], P[i - 1]));
  const frameAt = (s) => {
    let i = 0;
    while (i < line.length - 2 && L0[i + 1] < s) i++;
    const h = L0[i + 1] - L0[i], t = h > 0 ? clamp((s - L0[i]) / h, 0, 1) : 0;
    const a = F0[i], b = F0[i + 1];
    return { A: normalize(add(scale(a.A, 1 - t), scale(b.A, t))), w: a.w + (b.w - a.w) * t };
  };
  const pos = [], cent = [], along = [];
  const total = LP[NS - 1] || 1;
  if (split) return splitMesh(split, rows, { P, LP, total, L0, frameAt, conv, center });
  for (const r of rows) {
    const k = clamp(Math.floor(r.f), 0, NS - 2), s = LP[k] + (LP[k + 1] - LP[k]) * (r.f - k);
    const p = atF(P, r.f), f = frameAt((s / (LP[NS - 1] || 1)) * L0[L0.length - 1]);
    pos.push(sub(p, scale(f.A, f.w)), add(p, scale(f.A, f.w)));
    cent.push(p); along.push(s);
  }
  const R = rows.length, faces = [];
  let vote = 0;
  for (let k = 0; k < R - 1; k++) {
    const q = [k * 2, k * 2 + 1, (k + 1) * 2 + 1, (k + 1) * 2];
    const fn = cross(sub(pos[q[2]], pos[q[0]]), sub(pos[q[3]], pos[q[1]]));
    vote += Math.sign(dot(fn, sub(cent[k], center)));
    faces.push(q);
  }
  if (vote < 0) for (const q of faces) q.reverse(); // the strip's front faces away from the head
  const out = conv.volume > 0 ? pos.map((p, v) => lifted(p, along[Math.floor(v / 2)], conv.volume, center)) : pos;
  return { pos: out, faces, rows: R, cols: 2, cent, along };
}

/**
 * A split flat lock's strip (B9): one strip down to the loop where it splits, there fanned out to the points, and from
 * there a pair of edge vertices per point on each loop (each point's right edge on the next point's left at the split
 * loop, where the welds join them). → ribbonMesh's result, with per-vertex `vrow` (its loop) and `vu` (texture u across),
 * and `splitFrom`, the split loop (cols is 2 above it and 2n from it)
 */
function splitMesh(split, rows, { P, LP, total, L0, frameAt, conv, center }) {
  const n = split.n, R = rows.length;
  const pos = [], cent = [], along = [], vrow = [], vu = [], start = [];
  rows.forEach((r, k) => {
    const i = clamp(Math.floor(r.f), 0, NS - 2), s = LP[i] + (LP[i + 1] - LP[i]) * (r.f - i);
    cent.push(atF(P, r.f)); along.push(s);
  });
  // the split loop: the first at or past where the lock splits (never the root: the split is at most 60 % long)
  const from = Math.max(1, along.findIndex((s) => s / total >= 1 - split.len - 1e-9));
  rows.forEach((_, k) => {
    const p = cent[k], f = frameAt((along[k] / total) * L0[L0.length - 1]);
    start.push(pos.length);
    const put = (x, u) => { pos.push(add(p, scale(f.A, f.w * x))); vrow.push(k); vu.push(u); };
    if (k < from) { put(-1, 0); put(1, 1); return; }
    splitAcross(split, along[k] / total).forEach(([a, b], j) => { put(a, j / n); put(b, (j + 1) / n); });
  });
  const faces = [];
  const at = (k, j) => start[k] + j;
  for (let k = 0; k < R - 1; k++) {
    if (k + 1 < from) { faces.push([at(k, 0), at(k, 1), at(k + 1, 1), at(k + 1, 0)]); continue; }
    if (k + 1 === from && from === R - 1) {
      // the split loop is the tip loop (a split shorter than a fiftieth of a step): a fan straight to the tips
      const L = at(k, 0), Rt = at(k, 1), tipAt = (j) => at(k + 1, 2 * j), mid = Math.floor((n - 1) / 2);
      for (let j = 0; j < mid; j++) faces.push([L, tipAt(j + 1), tipAt(j)]);
      faces.push([L, Rt, tipAt(mid)]);
      for (let j = mid; j < n - 1; j++) faces.push([Rt, tipAt(j + 1), tipAt(j)]);
      continue;
    }
    if (k + 1 === from) {
      // the fan: from the strip's left edge to the points on the left half, from its right edge to those on the right
      const L = at(k, 0), Rt = at(k, 1);
      for (let j = 0; j < n; j++) {
        const bl = at(k + 1, 2 * j), br = at(k + 1, 2 * j + 1), mid = (j + 0.5) / n;
        if (Math.abs(mid - 0.5) < 1e-9) faces.push([L, Rt, br, bl]); // the middle point of an odd number
        else faces.push([mid < 0.5 ? L : Rt, br, bl]);
        if (n % 2 === 0 && j === n / 2 - 1) faces.push([L, Rt, br]); // between the halves, for an even number
      }
      continue;
    }
    for (let j = 0; j < n; j++) faces.push([at(k, 2 * j), at(k, 2 * j + 1), at(k + 1, 2 * j + 1), at(k + 1, 2 * j)]);
  }
  let vote = 0;
  for (const q of faces) {
    const a = pos[q[0]], b = pos[q[1]], c = pos[q[2]];
    vote += Math.sign(dot(cross(sub(b, a), sub(c, a)), sub(cent[vrow[q[0]]], center)));
  }
  if (vote < 0) for (const q of faces) q.reverse(); // the strip's front faces away from the head
  const out = conv.volume > 0 ? pos.map((p, v) => lifted(p, along[vrow[v]], conv.volume, center)) : pos;
  return { pos: out, faces, rows: R, cols: 2 * n, cent, along, vrow, vu, splitFrom: from };
}

/** A branch's root: the middle of its two end anchors, half their distance its half width, the trunk's way on. */
export function ribRoot(a, b) {
  return { p: scale(add(a, b), 0.5), w: dist(a, b) / 2, axis: sub(b, a) };
}

/**
 * V1's convert: the strip's two edges as curves, anchors where the middle line has them (and halfway between when it
 * has fewer than six), one shared anchor at a pointed tip. → { left: [[x,y,z]…], right: […], sharedTip }
 */
export function ribbonEdges(rib, line, anchors, { per = 16, ends = null, tipEps = 2e-5 } = {}) {
  const F = ribFrame(rib, line, ribAnchorVals(rib, anchors), anchorSamples(anchors.length, per), { rootAxis: ends ? sub(ends[1], ends[0]) : null });
  const n = anchors.length, last = line.length - 1, perAnchor = last / Math.max(n - 1, 1);
  const idx = [];
  for (let k = 0; k < n; k++) { idx.push(Math.round(k * perAnchor)); if (n < 6 && k < n - 1) idx.push(Math.round((k + 0.5) * perAnchor)); }
  const left = idx.map((i) => sub(F[i].p, scale(F[i].A, F[i].w))), right = idx.map((i) => add(F[i].p, scale(F[i].A, F[i].w)));
  const sharedTip = F[last].w <= tipEps;
  return { left, right, sharedTip, tipPoint: F[last].p };
}
