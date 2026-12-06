// The scalp cover (gap plan B4, PRD H2-5): a surface over the scalp under the locks, so no scalp shows between them,
// most of all under locks made from a generated hair's chains, which start below the crown (challenge run 1).
//
// Ours, not adapted from V1: V1's "skin" item is Fill holes, which fills gaps between a group's wall curves; that is a
// different tool, left for later. The cover is a cap from the top of the head down to a hairline, `gap` above the
// head's surface, weighted wholly to the head bone (no springs).
//
// The head's shape comes from the stage's head field (stage.headField, core/fitAround.js), resampled small and kept
// in the document with the cover, so the cover builds the same way without a stage (in the checks, in the export) and
// a stored document rebuilds as it was. Measure again after changing the head.
//
//   scalps: [{ id, group, name, gap, front, side, back, field: { centre: [x, y, z], rows, cols, r: [mm…] } }]
//     gap:    metres above the head's surface
//     front, side, back: the hairline, in degrees from the top of the head, straight ahead, at either side, behind
//     line:   (H2-28, optional) the hairline as an outline of LINE_POINTS points, degrees from the top at azimuths 0°,
//             30° … 330° (0 straight ahead, 90° the left side), a smooth closed curve through them; when present it
//             takes the place of front, side and back
//     field:  the head's surface seen from `centre` (head-bone space, metres): rows × cols directions, r in millimetres
//             to one decimal, −1 where nothing was hit (core/fitAround.js radiusAt reads it)
// Plain maths, no three.js.
import { radiusAt } from './fitAround.js';

const DEG = Math.PI / 180;
export const SCALP_DEFAULTS = Object.freeze({ gap: 0.002, front: 50, side: 85, back: 105 });
export const SCALP_FIELD = Object.freeze({ rows: 18, cols: 36 });
export const SCALP_LIMITS = Object.freeze({ gap: [0, 0.02], line: [10, 150], fieldSize: 4096 });
/** The outline's points (H2-28): one every 30° round the head. */
export const LINE_POINTS = 12;

/** The azimuth of outline point k (radians). */
export const lineAzimuth = (k) => (k / LINE_POINTS) * Math.PI * 2;
/** The point mirrored across the head's middle (azimuth −az): 0 and 6 are their own. */
export const mirrorPoint = (k) => (LINE_POINTS - k) % LINE_POINTS;

/** The three-number hairline as an outline to shape point by point. → [degrees × LINE_POINTS] */
export function outlineOf(s) {
  const t = { ...SCALP_DEFAULTS, ...s, line: undefined };
  return Array.from({ length: LINE_POINTS }, (_, k) => Math.round(hairlineAt(t, lineAzimuth(k)) * 10) / 10);
}

/** The hairline at an azimuth (radians, 0 straight ahead, +x to the left side): degrees from the top of the head. */
export function hairlineAt(s, az) {
  if (Array.isArray(s.line) && s.line.length === LINE_POINTS) {
    // a closed Catmull-Rom curve through the outline's points: it passes through each, and turns smoothly between
    const u = (((az / (Math.PI * 2)) % 1) + 1) % 1 * LINE_POINTS, k = Math.floor(u) % LINE_POINTS, t = u - Math.floor(u);
    const P = (i) => s.line[((i % LINE_POINTS) + LINE_POINTS) % LINE_POINTS];
    const p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2);
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  }
  const c = Math.cos(az);
  return s.side + ((s.front - s.back) / 2) * c + ((s.front + s.back) / 2 - s.side) * c * c;
}

/** A direction (head-bone space) from the top-of-head angle (radians) and the azimuth. */
const dirOf = (polar, az) => [Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)];

/**
 * The stage's head field, resampled for the document: `centre` is the field's centre in head-bone space (the stage's
 * field keeps it in world space). → { centre, rows, cols, r: [mm…] }
 */
export function scalpField(field, centre, { rows = SCALP_FIELD.rows, cols = SCALP_FIELD.cols } = {}) {
  const r = [];
  for (let i = 0; i < rows; i++) {
    const phi = ((i + 0.5) / rows) * Math.PI;
    for (let j = 0; j < cols; j++) {
      const v = radiusAt(field, dirOf(phi, (j / cols) * Math.PI * 2));
      r.push(v == null ? -1 : Math.round(v * 10000) / 10);
    }
  }
  return { centre: centre.map((v) => Math.round(v * 1e5) / 1e5), rows, cols, r };
}

// Below the ears and at the nape a ray from the head's centre can pass the head and land on the shoulders or the
// chest: 190–680 mm on Spec, against a head of 90–120 mm. Such a radius is read as a miss: anything more than
// OUTLIER × the head's size (the median of the hits on the upper half, which are all head).
const OUTLIER = 1.4;
function headSize(f) {
  const hits = [];
  for (let i = 0; i < f.rows / 2; i++) for (let j = 0; j < f.cols; j++) { const v = f.r[i * f.cols + j]; if (v > 0) hits.push(v); }
  hits.sort((a, b) => a - b);
  return hits.length ? hits[Math.floor(hits.length / 2)] : 100;
}
// the field as radiusAt reads it (metres), with misses and outliers as −1; and the head's size (metres)
function asMetres(f) {
  const size = headSize(f), most = size * OUTLIER;
  return { rows: f.rows, cols: f.cols, r: f.r.map((v) => (v > 0 && v <= most ? v / 1000 : -1)), size: size / 1000 };
}

/**
 * The head's surface from a stored field ({ centre, rows, cols, r: [mm…] }, as scalpField makes it), with the body hits
 * read as misses: { centre, size (m), radius(d) → metres from the centre along unit direction d, or null }.
 * The curtain (curtain.js) hangs its curves off it.
 */
export function headSurface(field) {
  const f = asMetres(field);
  return { centre: field.centre.slice(), size: f.size, radius: (d) => radiusAt(f, d) };
}

// the point on the cover at a top-of-head angle and an azimuth (radians): `gap` above the head's surface
function coverAt(s) {
  const f = asMetres(s.field), C = s.field.centre, gap = s.gap ?? SCALP_DEFAULTS.gap;
  // a direction nothing was hit in (or only the body) takes the mean of the hits on its ring, so a miss doesn't pull the
  // cover in or throw it out; a ring with no hits, the head's size
  const ringMean = (polar) => {
    let sum = 0, n = 0;
    for (let j = 0; j < 36; j++) { const v = radiusAt(f, dirOf(polar, (j / 36) * Math.PI * 2)); if (v != null) { sum += v; n++; } }
    return n ? sum / n : f.size;
  };
  return (polar, az) => {
    const d = dirOf(polar, az), r = radiusAt(f, d) ?? ringMean(polar), k = r + gap;
    return [C[0] + d[0] * k, C[1] + d[1] * k, C[2] + d[2] * k];
  };
}

/** The outline's points on the cover's edge (head-bone space), for its handles: → [[x, y, z] × LINE_POINTS], or null. */
export function outlinePoints(s) {
  if (!s?.field?.r?.length) return null;
  const at = coverAt(s), line = { ...SCALP_DEFAULTS, ...s };
  return Array.from({ length: LINE_POINTS }, (_, k) => at(hairlineAt(line, lineAzimuth(k)) * DEG, lineAzimuth(k)));
}

/** The hairline as the cover follows it, `n` points round the head (for drawing the outline smooth), or null. */
export function outlineCurve(s, n = 96) {
  if (!s?.field?.r?.length) return null;
  const at = coverAt(s), line = { ...SCALP_DEFAULTS, ...s };
  return Array.from({ length: n + 1 }, (_, i) => { const az = (i / n) * Math.PI * 2; return at(hairlineAt(line, az) * DEG, az); });
}

/**
 * The outline's angle for a point on or near the head (head-bone space): degrees from the top, seen from the field's
 * centre, kept within the limits. Where a dragged handle is let go.
 */
export function outlineAngle(s, p) {
  const C = s.field.centre, d = [p[0] - C[0], p[1] - C[1], p[2] - C[2]], l = Math.hypot(...d) || 1;
  const a = Math.acos(Math.max(-1, Math.min(1, d[1] / l))) / DEG;
  return Math.round(Math.min(SCALP_LIMITS.line[1], Math.max(SCALP_LIMITS.line[0], a)) * 10) / 10;
}

/**
 * The cover's mesh (head-bone space): a pole at the top and `rows` rings down to the hairline, `cols` around.
 * half: only the left half (x ≥ 0), for a mirrored group, which adds the other half itself.
 * → { pos: [[x, y, z]…], faces: [[i…]…] } (faces facing out), or null without a field
 */
export function scalpMesh(s, { rows = 14, cols = 48, half = false } = {}) {
  if (!s?.field?.r?.length) return null;
  const at = coverAt(s), line = { ...SCALP_DEFAULTS, ...s };
  const n = half ? Math.floor(cols / 2) + 1 : cols; // half: from straight ahead round the left to straight behind
  const azOf = (j) => (j / cols) * Math.PI * 2;
  const pos = [at(0, 0)];
  for (let i = 1; i <= rows; i++) for (let j = 0; j < n; j++) { const az = azOf(j); pos.push(at((hairlineAt(line, az) * DEG * i) / rows, az)); }
  const v = (i, j) => 1 + (i - 1) * n + j;
  const faces = [];
  const spans = half ? n - 1 : n;
  for (let j = 0; j < spans; j++) {
    const j1 = (j + 1) % n;
    faces.push([0, v(1, j), v(1, j1)]);
    for (let i = 1; i < rows; i++) faces.push([v(i, j), v(i + 1, j), v(i + 1, j1), v(i, j1)]);
  }
  return { pos, faces };
}

/** Is a scalp entry well formed? → a message, or null */
export function scalpProblem(s) {
  const num = (x) => typeof x === 'number' && Number.isFinite(x);
  const [g0, g1] = SCALP_LIMITS.gap, [l0, l1] = SCALP_LIMITS.line;
  if (!num(s.gap) || s.gap < g0 || s.gap > g1) return `gap is not ${g0}–${g1} m`;
  for (const k of ['front', 'side', 'back']) if (!num(s[k]) || s[k] < l0 || s[k] > l1) return `${k} is not ${l0}–${l1}°`;
  if (s.line !== undefined && (!Array.isArray(s.line) || s.line.length !== LINE_POINTS || !s.line.every((x) => num(x) && x >= l0 && x <= l1))) return `line is not ${LINE_POINTS} angles of ${l0}–${l1}°`;
  const f = s.field;
  if (!f || !Array.isArray(f.centre) || f.centre.length !== 3 || !f.centre.every(num)) return 'field has no centre';
  if (!Number.isInteger(f.rows) || !Number.isInteger(f.cols) || f.rows < 2 || f.cols < 3 || f.rows * f.cols > SCALP_LIMITS.fieldSize) return 'field size is wrong';
  if (!Array.isArray(f.r) || f.r.length !== f.rows * f.cols || !f.r.every((x) => num(x) && x <= 2000)) return 'field radii are wrong';
  if (!f.r.some((x) => x > 0)) return 'field hit nothing';
  return null;
}
