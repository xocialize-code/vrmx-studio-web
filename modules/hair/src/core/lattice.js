// The lattice (PRD H2-21): a cage of control points round some locks' anchors, to bend several locks together. Its
// points are kept apart from the hair: only the locks' anchors follow the cage, and the curves, walls and profiles are
// made through them as ever, so the cage can be coarse (3 × 3 × 3 and up) whatever the mesh's density.
//
// The cage is a box in head space, a little larger than the anchors, with `counts` points along x, y and z. Each anchor
// keeps where it lies in the box (0…1 on each side); its new place is the cage's points blended by Catmull-Rom weights
// on each axis: they pass through the points (a point dragged 20 mm carries the hair at it 20 mm, the hair towards its
// neighbours less, nothing two points away), they bend smoothly between cells, and at rest they give each anchor back
// exactly.

export const LATTICE = Object.freeze({ counts: [3, 3, 3], min: 2, max: 6, pad: 0.12, padAtLeast: 0.004, sizeAtLeast: 0.02 });

const clampCount = (n) => Math.min(LATTICE.max, Math.max(LATTICE.min, Math.round(n) || LATTICE.min));

/**
 * The box round `points` (head space): padded by 12 % of its size on each axis, at least 4 mm, and at least 20 mm across
 * (a flat row of locks has almost no depth). → { min, size, counts } or null for no points
 */
export function fitLattice(points, counts = LATTICE.counts) {
  if (!points.length) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  const min = [], size = [];
  for (let k = 0; k < 3; k++) {
    const span = hi[k] - lo[k], pad = Math.max(span * LATTICE.pad, LATTICE.padAtLeast);
    const s = Math.max(span + 2 * pad, LATTICE.sizeAtLeast), mid = (lo[k] + hi[k]) / 2;
    min.push(mid - s / 2); size.push(s);
  }
  return { min, size, counts: counts.map(clampCount) };
}

/** The flat index of the cage point (i, j, k). */
export const cageIndex = (lat, i, j, k) => (k * lat.counts[1] + j) * lat.counts[0] + i;

/** The cage's points at rest: an even grid over the box, x fastest. */
export function restPoints(lat) {
  const [nx, ny, nz] = lat.counts, out = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    out.push([lat.min[0] + (lat.size[0] * i) / (nx - 1), lat.min[1] + (lat.size[1] * j) / (ny - 1), lat.min[2] + (lat.size[2] * k) / (nz - 1)]);
  }
  return out;
}

/** Where `p` lies in the box: 0…1 on each axis (kept within it). */
export const latticeCoords = (lat, p) => [0, 1, 2].map((k) => Math.min(1, Math.max(0, (p[k] - lat.min[k]) / lat.size[k])));

/**
 * The weights of an axis's `n` points at s (0…1): Catmull-Rom through the points, the ends carried on straight (a point
 * past each end mirrored, so the weights still give back a straight line exactly). → [[index, weight], …]
 */
export function axisWeights(n, s) {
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
