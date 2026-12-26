// Moving, turning, sizing and bending a thing on the stage, as functions of a place: what the stage's gizmo shows while it is
// dragged, and what the Avatar Editor then writes into the item (modules/avatar/src/clothes/place.js), so the two are the
// same. Plain functions, in Node as in the browser.
import { transformPoint } from '@vrmxa-core/math.js';
import { placeMatrix, cleanPlace, placeEdited } from '@vrmxa-core/import/onSpec.js';

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** A place's mirror across the model's middle (x): the move's x and the turn about y and z change sign. */
const mirrored = (p) => ({ move: [-p.move[0], p.move[1], p.move[2]], turn: [p.turn[0], -p.turn[1], -p.turn[2]], size: p.size });

/**
 * The place as a function of a vertex: (position, its side weights) → new position. Each side on its own: the left
 * half about its own middle, the right half mirrored about its own, the middle about the whole item's.
 */
export function placeFn(place, frame, eachSide) {
  const p = cleanPlace(place);
  if (!(eachSide && frame.pair)) {
    const M = placeMatrix(p, frame.box.centre);
    return (q) => transformPoint(M, q);
  }
  const Ms = [placeMatrix(p, frame.left.centre), placeMatrix(mirrored(p), frame.right.centre), placeMatrix(p, frame.box.centre)];
  return (q, w) => {
    const out = [0, 0, 0];
    for (let s = 0; s < 3; s++) {
      if (!(w[s] > 0)) continue;
      const t = transformPoint(Ms[s], q);
      for (let a = 0; a < 3; a++) out[a] += w[s] * t[a];
    }
    return out;
  };
}

const bern = (n, k, t) => { let c = 1; for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i; return c * t ** k * (1 - t) ** (n - k); };

/** A lattice's grid ([nx, ny, nz], each 2 … 6) and its offsets (metres, one [dx, dy, dz] per point, a then b then c). */
export function cleanShape(shape) {
  const grid = (Array.isArray(shape?.grid) ? shape.grid : [3, 3, 3]).slice(0, 3).map((n) => Math.min(6, Math.max(2, Math.round(+n || 3))));
  while (grid.length < 3) grid.push(3);
  const count = grid[0] * grid[1] * grid[2];
  const offsets = new Array(count * 3).fill(0);
  if (Array.isArray(shape?.offsets) && shape.offsets.length === count * 3) shape.offsets.forEach((v, k) => { offsets[k] = finite(v) ? Math.max(-0.2, Math.min(0.2, v)) : 0; });
  for (const pt of shape?.points || []) {
    // { at: [a, b, c], move: [dx, dy, dz] }: one point moved, the rest still
    const [a, b, c] = pt.at || [];
    if (![a, b, c].every((x, i) => Number.isInteger(x) && x >= 0 && x < grid[i])) throw new Error(`lattice point ${JSON.stringify(pt.at)} is not on a ${grid.join('×')} grid`);
    const k = ((a * grid[1] + b) * grid[2] + c) * 3;
    for (let i = 0; i < 3; i++) offsets[k + i] += finite(pt.move?.[i]) ? Math.max(-0.2, Math.min(0.2, pt.move[i])) : 0;
  }
  return { grid, offsets };
}

/** The lattice's displacement at q in a box (Bernstein, as the reference studio's lattice modifier), mirrored for the right half. */
function latticeAt(q, box, grid, offsets, mirror) {
  const [nx, ny, nz] = grid;
  const t = [0, 1, 2].map((a) => (box.size[a] > 1e-6 ? Math.min(1, Math.max(0, (q[a] - box.min[a]) / box.size[a])) : 0.5));
  if (mirror) t[0] = 1 - t[0]; // the right half's point a is the left half's nx − 1 − a, seen from the middle
  const bx = Array.from({ length: nx }, (_, a) => bern(nx - 1, a, t[0]));
  const by = Array.from({ length: ny }, (_, b) => bern(ny - 1, b, t[1]));
  const bz = Array.from({ length: nz }, (_, c) => bern(nz - 1, c, t[2]));
  const d = [0, 0, 0];
  for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
    const wab = bx[a] * by[b];
    if (!wab) continue;
    for (let c = 0; c < nz; c++) {
      const w = wab * bz[c];
      if (!w) continue;
      const k = ((a * ny + b) * nz + c) * 3;
      d[0] += w * offsets[k]; d[1] += w * offsets[k + 1]; d[2] += w * offsets[k + 2];
    }
  }
  if (mirror) d[0] = -d[0];
  return d;
}

/**
 * The lattice as a function of a vertex. Its box is the whole item's, or with each side on its own, each half's (the
 * right half mirrored, so one point moved on the left boot moves the same point of the right one).
 */
export function shapeFn(shape, frame, eachSide) {
  const { grid, offsets } = cleanShape(shape);
  if (!(eachSide && frame.pair)) return (q) => { const d = latticeAt(q, frame.box, grid, offsets, false); return [q[0] + d[0], q[1] + d[1], q[2] + d[2]]; };
  return (q, w) => {
    const d = [0, 0, 0];
    const parts = [[frame.left, false, w[0]], [frame.right, true, w[1]], [frame.box, false, w[2]]];
    for (const [box, mirror, k] of parts) {
      if (!(k > 0)) continue;
      const e = latticeAt(q, box, grid, offsets, mirror);
      for (let a = 0; a < 3; a++) d[a] += k * e[a];
    }
    return [q[0] + d[0], q[1] + d[1], q[2] + d[2]];
  };
}

/**
 * The change as a function of a vertex, (q, [left, right, middle] weights) → q', for a live look at it before it is
 * written (the stage's gizmo): the same function the item is written with. `frame` is placeInfo's (box, pair, left,
 * right). null when the change moves nothing.
 */
export function changeFunction(change, frame, eachSide = undefined) {
  const sides = eachSide ?? frame.pair;
  if (change?.place) return placeEdited(change.place) ? placeFn(change.place, frame, sides) : null;
  if (change?.shape) { const s = cleanShape(change.shape); return s.offsets.some((v) => v !== 0) ? shapeFn(s, frame, sides) : null; }
  return null;
}

/** The lattice's points at rest, model space: [{ at: [a, b, c], position }] over the box it bends (each side: the left half's). */
export function latticePoints(frame, grid = [3, 3, 3], eachSide = undefined) {
  const box = (eachSide ?? frame.pair) && frame.pair ? frame.left : frame.box;
  const out = [];
  for (let a = 0; a < grid[0]; a++) for (let b = 0; b < grid[1]; b++) for (let c = 0; c < grid[2]; c++) {
    const t = [a / (grid[0] - 1), b / (grid[1] - 1), c / (grid[2] - 1)];
    out.push({ at: [a, b, c], position: t.map((x, i) => box.min[i] + box.size[i] * x) });
  }
  return out;
}
