// The root area (PRD H2-28): where on the head hair may root, painted with the Paint Roots brush. The head is seen from
// a centre (the head's middle, head-bone space) as a grid of directions, ROWS from the top of the head down to below
// the chin and COLS round it (0 straight ahead, the left side at 90°, as the scalp cover's azimuths); a cell is in the
// area or not. It is kept in the hairstyle document, so painting undoes with the hairstyle, but it changes nothing the
// locks make: it is a guide for drawing, and Select Locks Rooted Outside finds the locks that start where no hair grows.
//
//   rootArea: { centre: [x, y, z], rows, cols, on: hex }
//     on: the cells as a bit string, row by row from the top, four cells to a hex digit (the first cell the digit's
//         highest bit); a cell is in the area when its bit is 1
// Plain maths, no three.js.
import { hairlineAt, SCALP_DEFAULTS } from './scalp.js';

export const ROOT_AREA = Object.freeze({ rows: 36, cols: 72 });
export const ROOT_LIMITS = Object.freeze({ cells: 8192, brush: [0.003, 0.06] });
export const ROOT_BRUSH = Object.freeze({ radius: 0.012 });

const dirOf = (polar, az) => [Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)];

/** An empty area seen from `centre` (head-bone space, metres). */
export function newRootArea(centre, { rows = ROOT_AREA.rows, cols = ROOT_AREA.cols } = {}) {
  return { centre: centre.map((v) => Math.round(v * 1e5) / 1e5), rows, cols, on: '0'.repeat(Math.ceil((rows * cols) / 4)) };
}

/** The cells as booleans. */
export function cellsOf(area) {
  const n = area.rows * area.cols, out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (parseInt(area.on[i >> 2], 16) >> (3 - (i & 3))) & 1;
  return out;
}

/** The area with these cells. */
export function withCells(area, cells) {
  let on = '';
  for (let i = 0; i < cells.length; i += 4) on += ((cells[i] << 3) | ((cells[i + 1] || 0) << 2) | ((cells[i + 2] || 0) << 1) | (cells[i + 3] || 0)).toString(16);
  return { ...area, on };
}

/** How many cells are in the area. */
export const areaSize = (area) => (area ? cellsOf(area).reduce((t, v) => t + v, 0) : 0);

/** The direction of a cell's middle (unit, head-bone space). */
export function cellDir(area, i) {
  const row = Math.floor(i / area.cols), col = i % area.cols;
  return dirOf(((row + 0.5) / area.rows) * Math.PI, ((col + 0.5) / area.cols) * Math.PI * 2);
}

/** The cell a point (head-bone space) lies in, seen from the area's centre; −1 at the centre itself. */
export function cellAt(area, p) {
  const C = area.centre, d = [p[0] - C[0], p[1] - C[1], p[2] - C[2]], l = Math.hypot(...d);
  if (l < 1e-9) return -1;
  const polar = Math.acos(Math.max(-1, Math.min(1, d[1] / l)));
  let az = Math.atan2(d[0], d[2]);
  if (az < 0) az += Math.PI * 2;
  const row = Math.min(area.rows - 1, Math.floor((polar / Math.PI) * area.rows));
  const col = Math.min(area.cols - 1, Math.floor((az / (Math.PI * 2)) * area.cols));
  return row * area.cols + col;
}

/**
 * Paint (or with `on` false, rub out) every cell whose middle lies within `radius` metres of `p` on the head: measured
 * as the angle between the cell's direction and p's, times p's distance from the centre. → { area, changed }
 */
export function paintArea(area, p, radius, on = true) {
  const C = area.centre, d = [p[0] - C[0], p[1] - C[1], p[2] - C[2]], l = Math.hypot(...d);
  if (l < 1e-9) return { area, changed: 0 };
  const u = d.map((v) => v / l), reach = Math.cos(Math.min(Math.PI, radius / l));
  const cells = cellsOf(area);
  let changed = 0;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === (on ? 1 : 0)) continue;
    const c = cellDir(area, i);
    if (c[0] * u[0] + c[1] * u[1] + c[2] * u[2] >= reach) { cells[i] = on ? 1 : 0; changed++; }
  }
  // the cell under the brush's middle always, so a small brush on a coarse grid still paints
  const at = cellAt(area, p);
  if (at >= 0 && cells[at] !== (on ? 1 : 0)) { cells[at] = on ? 1 : 0; changed++; }
  return { area: changed ? withCells(area, cells) : area, changed };
}

/** The area above a hairline (a scalp cover's, or the default one): every cell whose middle is above it. */
export function areaFromHairline(area, hairline = SCALP_DEFAULTS) {
  const cells = cellsOf(area);
  for (let i = 0; i < cells.length; i++) {
    const row = Math.floor(i / area.cols), col = i % area.cols;
    const polar = ((row + 0.5) / area.rows) * 180, az = ((col + 0.5) / area.cols) * Math.PI * 2;
    cells[i] = polar <= hairlineAt({ ...SCALP_DEFAULTS, ...hairline }, az) ? 1 : 0;
  }
  return withCells(area, cells);
}

/** The area's cells mirrored across the head's middle (azimuth −az) and joined to it: for a mirrored hairstyle. */
export function mirroredArea(area) {
  const cells = cellsOf(area), out = cells.slice();
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const row = Math.floor(i / area.cols), col = i % area.cols;
    out[row * area.cols + ((area.cols - 1 - col) % area.cols)] = 1;
  }
  return withCells(area, out);
}

/** Is a point (head-bone space) where hair may root? With no area painted, everywhere is. */
export function rootsHere(area, p) {
  if (!area || !areaSize(area)) return true;
  const i = cellAt(area, p);
  return i >= 0 && cellsOf(area)[i] === 1;
}

/**
 * The locks rooted outside the area: curves whose first anchor lies in a cell not painted. A crown's own curves are
 * left out (the parting line, the lower connector and the curves between: a surface, not locks), and so is
 * everything when nothing is painted. → [curve ids]
 */
export function rootsOutside(doc) {
  const area = doc.rootArea;
  if (!area || !areaSize(area)) return [];
  const cells = cellsOf(area), crown = new Set((doc.crowns || []).flatMap((k) => [k.part, k.low]));
  const crownGroups = new Set((doc.crowns || []).map((k) => k.group));
  return doc.curves.filter((c) => {
    if (crown.has(c.id) || crownGroups.has(c.group) || !c.anchors.length) return false;
    const i = cellAt(area, doc.anchors[c.anchors[0]]);
    return i < 0 || !cells[i];
  }).map((c) => c.id);
}

/** The painted cells' middles on the head (for showing the area): `radius(d)` → metres from the centre, or null. */
export function areaPoints(area, radius, lift = 0.001) {
  if (!area) return [];
  const cells = cellsOf(area), C = area.centre, out = [];
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const d = cellDir(area, i), r = radius(d);
    if (r == null) continue;
    out.push([C[0] + d[0] * (r + lift), C[1] + d[1] * (r + lift), C[2] + d[2] * (r + lift)]);
  }
  return out;
}

/** Is a stored root area well formed? → a message, or null. */
export function rootAreaProblem(a) {
  const num = (x) => typeof x === 'number' && Number.isFinite(x);
  if (!a || typeof a !== 'object') return 'is not an object';
  if (!Array.isArray(a.centre) || a.centre.length !== 3 || !a.centre.every(num)) return 'has no centre';
  if (!Number.isInteger(a.rows) || !Number.isInteger(a.cols) || a.rows < 2 || a.cols < 4 || a.rows * a.cols > ROOT_LIMITS.cells) return 'size is wrong';
  if (typeof a.on !== 'string' || a.on.length !== Math.ceil((a.rows * a.cols) / 4) || !/^[0-9a-f]*$/.test(a.on)) return 'cells are wrong';
  return null;
}

