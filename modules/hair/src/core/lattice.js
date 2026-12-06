// The lattice (PRD H2-21): a cage of control points round some locks' anchors, to bend several locks together. Its
// points are kept apart from the hair: only the locks' anchors follow the cage, and the curves, walls and profiles are
// made through them as ever, so the cage can be coarse (3 × 3 × 3 and up) whatever the mesh's density.
//
// The cage is a box in head space, a little larger than the anchors, with `counts` points along x, y and z. Each anchor
// keeps where it lies in the box (0…1 on each side); its new place is the cage's points blended by Catmull-Rom weights
// on each axis: they pass through the points (a point dragged 20 mm carries the hair at it 20 mm, the hair towards its
// neighbours less, nothing two points away), they bend smoothly between cells, and at rest they give each anchor back
// exactly.
//
// A sheet's cage (H2-21's blank cage, core/sheet.js) lies in the sheet's own frame (`axes`: across, down and out of the
// sheet, unit and square to each other) rather than head space's, and is one point deep: each of its points carries
// the sheet at it all the way, and it lies on the sheet unpadded, its edge points on the sheet's edges.

export const LATTICE = Object.freeze({ counts: [3, 3, 3], min: 2, max: 6, pad: 0.12, padAtLeast: 0.004, sizeAtLeast: 0.02 });

const clampCount = (n) => Math.min(LATTICE.max, Math.max(LATTICE.min, Math.round(n) || LATTICE.min));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// a point in the cage's frame, and back (head space itself when it has no axes)
const toLocal = (lat, p) => (lat.axes ? lat.axes.map((a) => dot(p, a)) : p);
const toWorld = (lat, l) => (lat.axes ? [0, 1, 2].map((q) => lat.axes[0][q] * l[0] + lat.axes[1][q] * l[1] + lat.axes[2][q] * l[2]) : l);

/**
 * The box round `points` (head space): padded by 12 % of its size on each axis, at least 4 mm, and at least 20 mm across
 * (a flat row of locks has almost no depth). With `axes` (a sheet's frame), the box lies along them and is one point
 * deep. → { min, size, counts, axes? } or null for no points
 */
export function fitLattice(points, counts = LATTICE.counts, axes = null) {
  if (!points.length) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const frame = axes ? { axes } : {};
  for (const w of points) { const p = toLocal(frame, w); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } }
  const min = [], size = [];
  for (let k = 0; k < 3; k++) {
    // a sheet's cage lies on the sheet, its edge points on the sheet's edges: unpadded across and down
    const span = hi[k] - lo[k], pad = axes && k < 2 ? 0 : Math.max(span * LATTICE.pad, LATTICE.padAtLeast);
    const s = Math.max(span + 2 * pad, LATTICE.sizeAtLeast), mid = (lo[k] + hi[k]) / 2;
    min.push(mid - s / 2); size.push(s);
  }
  const n = counts.map(clampCount);
  return axes ? { min, size, counts: [n[0], n[1], 1], axes: axes.map((a) => a.slice()) } : { min, size, counts: n };
}

/** The flat index of the cage point (i, j, k). */
export const cageIndex = (lat, i, j, k) => (k * lat.counts[1] + j) * lat.counts[0] + i;

/** The cage's points at rest: an even grid over the box, x fastest (one point on an axis: its middle). */
export function restPoints(lat) {
  const [nx, ny, nz] = lat.counts, out = [];
  const at = (k, i, n) => lat.min[k] + (n > 1 ? (lat.size[k] * i) / (n - 1) : lat.size[k] / 2);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    out.push(toWorld(lat, [at(0, i, nx), at(1, j, ny), at(2, k, nz)]));
  }
  return out;
}

/** Where `p` lies in the box: 0…1 on each axis (kept within it). */
export const latticeCoords = (lat, p) => { const l = toLocal(lat, p); return [0, 1, 2].map((k) => Math.min(1, Math.max(0, (l[k] - lat.min[k]) / lat.size[k]))); };

/**
 * The weights of an axis's `n` points at s (0…1): Catmull-Rom through the points, the ends carried on straight (a point
 * past each end mirrored, so the weights still give back a straight line exactly). → [[index, weight], …]
 */
export function axisWeights(n, s) {
  if (n === 1) return [[0, 1]]; // a sheet's one point deep
  const x = Math.min(1, Math.max(0, s)) * (n - 1), i = Math.min(Math.floor(x), n - 2), f = x - i;
  const f2 = f * f, f3 = f2 * f;
  const w = [(-f + 2 * f2 - f3) / 2, (2 - 5 * f2 + 3 * f3) / 2, (f + 4 * f2 - 3 * f3) / 2, (-f2 + f3) / 2];
  const out = new Map();
  const add = (q, v) => { if (v !== 0) out.set(q, (out.get(q) || 0) + v); };
  [i - 1, i, i + 1, i + 2].forEach((q, m) => {
    if (q < 0) { add(0, 2 * w[m]); add(1, -w[m]); } // the point before the first: 2 P0 − P1
    else if (q > n - 1) { add(n - 1, 2 * w[m]); add(n - 2, -w[m]); } // after the last: 2 Pn−1 − Pn−2
    else add(q, w[m]);
  });
  return [...out];
}

/** The place for box coordinates `uvw` with the cage's points `ctrl`. */
export function latticePoint(lat, ctrl, uvw) {
  const [wx, wy, wz] = [0, 1, 2].map((k) => axisWeights(lat.counts[k], uvw[k]));
  const p = [0, 0, 0];
  for (const [k, c] of wz) for (const [j, b] of wy) for (const [i, a] of wx) {
    const w = a * b * c, q = ctrl[cageIndex(lat, i, j, k)];
    p[0] += w * q[0]; p[1] += w * q[1]; p[2] += w * q[2];
  }
  return p;
}
