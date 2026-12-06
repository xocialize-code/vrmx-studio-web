// Profile locks ("tubes"): a lock made from ONE curve by sweeping a cross-section along it, and twist painted along it
// (plan §5, phase 4a). The method is Stylized HairMesh Creator V1 1.0.3's, by catarackta (see NOTICE): its profile
// modifier and Twist extra (hair-modeler.html 9574–10153: BUILTIN_PROFILES, tri, tubeRadius, framesAlong, profAt,
// tubeRings, the twist branch of applyExtras, maskAt).
//
// Changes from V1: the tube stays live (V1 converts it into curves and walls to make the mesh; here conversion meshes
// it directly, so it stays editable); its loops are placed by the group's loop settings like a walled lock's
// (spineRows), not 96 or 200 even rings; one twist per tube, stored on it, instead of a list of extras.
//
// A tube: { id, group, name, curve, profs: [start, middle, end], r: [start, middle, end] (m), rot: [start, middle,
// end] (degrees), collapse, tipLen, twist: { deg, mask: [MASK_N numbers −1…1] }, along: { width, depth, twist } (B10,
// along.js: graphs root to tip on top of the rest), braid: { tight, depth, tail, hand } (H2-20, braid.js: three strands
// in place of the one sweep), seg: { split, step } (H2-22, segments.js: the points round it and its loop length) }
// A profile is [[x, y], …] in −1…1: x across the lock, y outward (away from the head's vertical axis); the three
// profiles have the same number of points, and each point goes from one to the next along the lock.
import { resample, polylineLength } from './curve.js';
import { spineRows, atF, CONV_DEFAULTS } from './rows.js';
import { sub, add, scale, dot, cross, normalize, lengthSq, dist, clamp } from './vec.js';
import { lifted } from './volume.js';
import { graphAt } from './along.js';
import { braidMesh } from './braid.js';
import { meshProfiles } from './segments.js';

export const PROFILES = Object.freeze({
  Quad: [[-1, -0.35], [1, -0.35], [1, 0.35], [-1, 0.35]],
  Trapezoid: [[-1, -0.35], [1, -0.35], [0.55, 0.35], [-0.55, 0.35]],
  Triangle: [[-1, -0.35], [1, -0.35], [0, 0.5]],
  Circle: [...Array(8).keys()].map((k) => [Math.cos((k * Math.PI) / 4 - Math.PI / 2), Math.sin((k * Math.PI) / 4 - Math.PI / 2)]),
  'Half circle': [...Array(6).keys()].map((k) => [Math.cos((k * Math.PI) / 5), Math.sin((k * Math.PI) / 5) * 0.8 - 0.35]),
});
export const TUBE_DEFAULTS = Object.freeze({ rot: [0, 0, 0], collapse: true, tipLen: 0.25 });
// The profile library's rest (H2-18, 2026-12-05). `lift`: the profile moved out from its curve (+) or in towards the
// head (−), a share of the lock's depth, −1–1, so the lock sits off the line it was drawn on; absent, 0. `card`: the lock
// built as a hair card, one flat strip as wide as the profile, lying along the head as a flat profile does, with no
// ends: two vertices a ring instead of the profile's, for characters that must cost little. Its profiles are kept, so
// turning it off gives the lock back.
export const LIFT_LIMITS = Object.freeze([-1, 1]);
export const CARD_PROFILE = Object.freeze([Object.freeze([-1, 0]), Object.freeze([1, 0])]);
const liftOf = (tube) => (typeof tube.lift === 'number' && Number.isFinite(tube.lift) ? Math.min(LIFT_LIMITS[1], Math.max(LIFT_LIMITS[0], tube.lift)) : 0);
export const TWIST_DEFAULTS = Object.freeze({ deg: 180 });
export const TWIST_MAX = 4320; // degrees at full weight: twelve turns (1440, four, until B11: a drill wraps about eight)
export const MASK_N = 96; // V1's MASK_N: weights at even shares of the curve's length
export const TWIST_CW = -1; // V1: weight +1 turns the profile `deg` clockwise, seen from the root
const NS = 160;

const ease = (s) => s * s * (3 - 2 * s);
/** Start → middle → end, smooth in between (V1's tri). */
export const tri = (a, b, c, t) => (t < 0.5 ? a + (b - a) * ease(t * 2) : b + (c - b) * ease(t * 2 - 1));

/** The radius at a share t of the length; with the tip collapsing, the last `tipLen` narrows to a point. */
export function tubeRadius(tube, t) {
  let r = tri(tube.r[0], tube.r[1], tube.r[2], t);
  const L = clamp(tube.tipLen ?? 0.25, 0.01, 1);
  if (tube.collapse && t > 1 - L) { const u = (1 - t) / L; r *= u * (2 - u); }
  return Math.max(r, 0);
}

export function profAt(tube, t, profs = tube.profs) {
  const [A, B, C] = profs;
  return A.map((q, j) => [tri(q[0], B[j][0], C[j][0], t), tri(q[1], B[j][1], C[j][1], t)]);
}

/** The twist weight at a share t of the length (V1's maskAt: linear between the samples). */
export function maskAt(mask, t) {
  if (!mask?.length) return 0;
  const x = clamp(t, 0, 1) * (mask.length - 1), i = Math.min(Math.floor(x), mask.length - 2);
  return mask[i] + (mask[i + 1] - mask[i]) * (x - i);
}

/**
 * Frames along a polyline, carried without twisting (parallel transport). The first normal points away from the head's
 * vertical axis through `center` (up when the line runs along that axis): V1's framesAlong. With `outward`, it points
 * away from `center` itself, so the profile's thin side faces out from the head and its wide side lies along it, on top
 * of the head too, where "away from the vertical axis" is along the scalp (gap plan B20); V1's start when the line
 * leaves the head nearly straight out. → [{ p, T, N, B }]
 */
export function framesAlong(P, center = [0, 0, 0], { outward = false, closed = false } = {}) {
  const n = P.length;
  // a closed line (H2-9) ends on its first point: its ends' tangents are the one across the join
  const wrap = closed && n > 3;
  const T = P.map((_, i) => {
    const t = wrap && (i === 0 || i === n - 1) ? sub(P[1], P[n - 2]) : sub(P[Math.min(i + 1, n - 1)], P[Math.max(i - 1, 0)]);
    return lengthSq(t) > 1e-20 ? normalize(t) : [0, -1, 0];
  });
  const perp = (v, t) => sub(v, scale(t, dot(v, t)));
  let N = null;
  if (outward) {
    const o = sub(P[0], center), No = perp(o, T[0]);
    if (lengthSq(o) > 1e-12 && lengthSq(No) >= 0.09 * lengthSq(o)) N = No;
  }
  if (!N) { // V1's start
    const h = [P[0][0] - center[0], 0, P[0][2] - center[2]];
    N = perp(h, T[0]);
    if (lengthSq(h) < 1e-12 || lengthSq(N) < 0.09 * lengthSq(h)) N = perp([0, 1, 0], T[0]);
  }
  if (lengthSq(N) < 1e-12) N = perp([1, 0, 0], T[0]);
  N = normalize(N);
  const F = P.map((p, i) => {
    if (i) {
      N = rotateBetween(N, T[i - 1], T[i]);
      N = perp(N, T[i]);
      if (lengthSq(N) < 1e-12) N = perp([0, 1, 0], T[i]);
      N = normalize(N);
    }
    return { p, T: T[i], N, B: normalize(cross(N, T[i])) };
  });
  if (!wrap) return F;
  // carried round a loop, the frame comes back turned about the tangent (the loop's holonomy): the turn is taken back
  // a little at each sample, so the last frame is the first and the ring has no seam
  const a = F[0], z = F[n - 1];
  const miss = Math.atan2(dot(cross(z.N, a.N), a.T), dot(z.N, a.N));
  if (Math.abs(miss) < 1e-9) return F;
  return F.map((f, i) => {
    const q = (miss * i) / (n - 1), c = Math.cos(q), s = Math.sin(q);
    const Nq = normalize(add(scale(f.N, c), scale(cross(f.T, f.N), s)));
    return { p: f.p, T: f.T, N: Nq, B: normalize(cross(Nq, f.T)) };
  });
}

// v turned by the rotation that takes unit vector a onto unit vector b (Rodrigues)
function rotateBetween(v, a, b) {
  const k = cross(a, b), s = Math.hypot(...k), c = dot(a, b);
  if (s < 1e-12) return c > 0 ? v.slice() : scale(v, -1);
  const u = scale(k, 1 / s);
  return add(add(scale(v, c), scale(cross(u, v), s)), scale(u, dot(u, v) * (1 - c)));
}

/** A sensible start radius: half the median wall width in the document, else 6 % of the curve; 2–20 % of its length. */
export function autoRadius(doc, line, samples) {
  const L = polylineLength(line) || 0.1;
  const widths = [];
  for (const w of doc.walls) {
    const A = samples.get(w.a), B = samples.get(w.b);
    if (A?.length && B?.length) widths.push(dist(A[Math.floor(A.length / 2)], B[Math.floor(B.length / 2)]));
  }
  widths.sort((a, b) => a - b);
  const r = widths.length ? widths[Math.floor(widths.length / 2)] / 2 : L * 0.06;
  return clamp(r, L * 0.02, L * 0.2);
}

// ---- the drill ringlet (gap plan B11, PRD H2-6) ---------------------------------------------------------------------
// A flat ribbon twisted about its line, so it wraps like a drill: the 2026-11 walkthrough's drill, made by hand there
// (a Quad profile, wide at the root and narrowing, twist painted rising from 0 at the root to 1 at the tip; about
// eight wraps for a drill to the waist, past the old four-turn cap). Ours: the walkthrough's recipe as numbers. The
// width comes from the lock's length (3.2 cm across on a 50 cm drill, as there), narrowing to 3/8 of it at the tip.
export const DRILL_DEFAULTS = Object.freeze({ turns: 8 });
export const DRILL_LIMITS = Object.freeze({ turns: [0.25, TWIST_MAX / 360] });
/** The drill's half width at the root for a lock `length` metres long. */
export const drillRadius = (length) => clamp(length * 0.032, 0.003, 0.025);
/**
 * Make `tube` a drill ringlet (in place): Quad profiles, the width narrowing root to tip, twist rising evenly to `turns`
 * full turns at the tip, smooth (twistRows); curls, waves, rotation and the graphs along it are taken off (they would
 * fight the wraps).
 * `length`: the lock's length (m). → the tube
 */
export function makeDrill(tube, length, { turns = DRILL_DEFAULTS.turns } = {}) {
  const w = drillRadius(length), n = clamp(turns, ...DRILL_LIMITS.turns);
  tube.profs = profilesOf('Quad');
  tube.r = [w, w * 0.7, w * 0.375];
  tube.rot = [0, 0, 0];
  tube.twist = { deg: n * 360, mask: [...Array(MASK_N).keys()].map((i) => i / (MASK_N - 1)), smooth: true };
  tube.curl = null;
  tube.wave = null;
  delete tube.along;
  delete tube.braid; // a drill is one ribbon, not a plait
  return tube;
}
/** A loop's share of its shape at a share t round it (H2-9): out from the join to the far side and back. */
export const loopShare = (t) => 1 - Math.abs(2 * t - 1);
/** Where weight i of n lies along a curve, as shares of it: twice round a loop (out and back), once along a lock. */
export const maskPlaces = (i, n, loop = false) => { const s = i / (n - 1); return loop ? [s / 2, 1 - s / 2] : [s]; };
const TWIST_STEP = 30; // degrees: with twist.smooth, no loop turns further than this from the one before
/**
 * The loops with more put in where the twist turns more than TWIST_STEP between two (twist.smooth, B11): between each
 * pair, as many as its turning needs, spaced by how far it has turned (the weights are straight between their samples,
 * so a painted step or peak between two loops gets its loops where it turns, not spread evenly).
 */
function twistRows(rows, tw, n, loop = false) {
  const share = loop ? loopShare : (t) => t;
  const out = [rows[0]], ang = (f) => Math.abs(tw.deg) * maskAt(tw.mask, share(f / (n - 1)));
  const knot = (n - 1) / (tw.mask.length - 1) / (loop ? 2 : 1); // samples between two weights (a loop's come twice)
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1].f, b = rows[i].f;
    const at = [a];
    for (let q = Math.floor(a / knot) + 1; q * knot < b; q++) at.push(q * knot);
    at.push(b);
    const run = [0];
    for (let j = 1; j < at.length; j++) run.push(run[j - 1] + Math.abs(ang(at[j]) - ang(at[j - 1])));
    const tot = run[run.length - 1], k = Math.ceil(tot / TWIST_STEP - 1e-9);
    for (let m = 1, j = 1; m < k; m++) {
      const want = (tot * m) / k;
      while (run[j] < want) j++;
      const s = run[j] > run[j - 1] ? (want - run[j - 1]) / (run[j] - run[j - 1]) : 0;
      out.push({ f: at[j - 1] + (at[j] - at[j - 1]) * s });
    }
    out.push(rows[i]);
  }
  return out;
}
/** Is this twist a drill's: smooth, its weights rising evenly from 0 at the root to 1 at the tip? */
export const isDrillTwist = (tw) => !!tw?.smooth && tw.mask.every((v, i) => Math.abs(v - i / (tw.mask.length - 1)) < 1e-6);
/** How many full turns a twist makes at its strongest weight. */
export const twistTurns = (tw) => (tw ? (Math.abs(tw.deg) * Math.max(0, ...tw.mask.map(Math.abs))) / 360 : 0);

// ---- curls and waves (V1's Curls and Noise extras, hair-modeler.html 9652–9750) -----------------------------------
// curl: { r: [4 coil radii, m], d: [4 turns per quarter], phase (degrees), follow, flat } — the centre line winds round its
// path: r and d at the root, 1/3, 2/3 and the tip, smooth between (V1's four); with follow the profile turns with it.
// wave: { amp (m), freq (waves over the lock), rot (degrees: the plane it waves in, turned about the line), pure (0…1:
// from V1's irregular mix of waves to one clean sine), seed } — the centre line waves to and fro in one plane.
// curl.flat (H2-8): the profile lies flat round the coil, its depth out from the coil's axis and its width along the
// coil, as a ribbon wound round a rod, instead of carried on the line's own frames (where a flat profile turns every
// way round the coil and stands out like a frill); `follow` then has nothing to add. New curls lie flat; a curl saved
// without `flat` keeps its old shape.
export const CURL_DEFAULTS = Object.freeze({ d: [1.5, 1.5, 1.5, 1.5], phase: 0, follow: false, flat: true }); // r: 1.5 × the radius
export const WAVE_DEFAULTS = Object.freeze({ freq: 3, rot: 0, pure: 1, seed: 1 }); // amp: the radius
const four = (v, t) => { const u = clamp(t, 0, 1) * 3, k = Math.min(Math.floor(u), 2), s = ease(u - k); return v[k] + (v[k + 1] - v[k]) * s; };
const rootIn = (t) => ease(clamp(t / 0.08, 0, 1)); // the root stays where it is
export const curlTurns = (c) => c.d.reduce((s, v) => s + v, 0);

// the centre line displaced by the curl and wave, and the extra turn of the profile: V1's applyExtras (curl, noise)
/**
 * The turn that lays the profile flat round its coil (H2-8): at each sample, the angle about the line from the carried
 * frame's normal to the direction out from the coil's axis, unwound so it never jumps a whole turn, and eased in as the
 * coil opens: none where its radius is 0 (the root, or a place set to 0, so the profile doesn't spin where nothing
 * coils), all of it once the radius is the lock's own.
 */
function flatTurn(tube, F, out, coilR) {
  const n = F.length, turn = new Array(n).fill(0);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const f = F[i], o = sub(out[i], scale(f.T, dot(out[i], f.T)));
    if (lengthSq(o) < 1e-12) { turn[i] = i ? turn[i - 1] : 0; continue; }
    let a = Math.atan2(dot(cross(f.N, o), f.T), dot(f.N, o));
    while (a - prev > Math.PI) a -= 2 * Math.PI;
    while (a - prev < -Math.PI) a += 2 * Math.PI;
    prev = a;
    const rad = Math.max(tubeRadius(tube, i / (n - 1)), 1e-6);
    turn[i] = -a * ease(clamp(coilR[i] / rad, 0, 1)); // the rings turn from N towards B = N × T, the other way about T
  }
  return turn;
}

export function applyCurlWave(tube, F) {
  const n = F.length, off = F.map(() => [0, 0, 0]), turn = new Array(n).fill(0);
  let out = null, coilR = null; // with curl.flat: out from the coil's axis at each sample, and the coil's radius there
  const w = tube.wave;
  if (w && w.amp > 0) {
    const seed = (w.seed ?? 1) * 12.9898, ph = (k) => (Math.sin(seed * (k + 1) * 78.233) * 43758.5453) % (2 * Math.PI);
    const a = ((w.rot || 0) * Math.PI) / 180, k1 = clamp(w.pure ?? 1, 0, 1);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), q = 2 * Math.PI * (w.freq || 1) * t, f = F[i];
      const U = add(scale(f.N, Math.cos(a)), scale(f.B, Math.sin(a)));
      const s1 = (0.75 * Math.sin(q + ph(0)) + 0.25 * Math.sin(2.13 * q + ph(1))) * (1 - k1) + Math.sin(q + ph(0)) * k1;
      off[i] = add(off[i], scale(U, w.amp * rootIn(t) * s1));
    }
  }
  const c = tube.curl;
  if (c) {
    let th = ((c.phase || 0) * Math.PI) / 180;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      if (i) th += (2 * Math.PI * four(c.d, t) * 4) / (n - 1); // d turns per quarter of the lock
      const R = four(c.r, t) * rootIn(t), f = F[i];
      off[i] = add(off[i], add(scale(f.N, R * Math.cos(th)), scale(f.B, R * Math.sin(th))));
      if (c.flat) { (out ||= [])[i] = add(scale(f.N, Math.cos(th)), scale(f.B, Math.sin(th))); (coilR ||= [])[i] = R; }
      else if (c.follow) turn[i] += th;
    }
  }
  return { P: F.map((f, i) => add(f.p, off[i])), turn, ...(out ? { out, coilR } : {}) };
}

// more samples for a lock that curls or waves a lot (V1's extraRings); a loop neither curls nor waves
function samplesOf(tube, loop = false) {
  let n = NS;
  if (!loop && tube.curl) n = Math.max(n, curlTurns(tube.curl) * 24 + 24);
  if (!loop && tube.wave?.amp > 0) n = Math.max(n, (tube.wave.freq || 1) * 16 + 24);
  return Math.min(Math.round(n), 900);
}

/**
 * A tube's centre line as its rings are carried on (tubeRings): the curve's samples resampled, curled and waved when
 * it curls or waves; null when the line is too short. Accessories on the lock (H2-14) follow this line.
 */
export function centreLine(tube, line, center = [0, 0, 0]) {
  if (!line || line.length < 2 || polylineLength(line) < 1e-6) return null;
  if (tube.braid || !(tube.curl || tube.wave?.amp > 0)) return line;
  const F = framesAlong(resample(line, samplesOf(tube)), center, { outward: tube.face === 'head' });
  return applyCurlWave(tube, F).P;
}

/**
 * The rings of a tube: its loops placed along its centre line (curled and waved when it has them) by the group's loop
 * settings, each the profile at that share of the curve, sized, turned (rotation, twist, a following curl) and carried
 * on the line's frames. → { rings: [[[x, y, z], …], …], cent: ring centres, along: distance along the line (m) } or null
 */
export function tubeRings(tube, line, { conv = CONV_DEFAULTS, center = [0, 0, 0], closed = false } = {}) {
  if (!line || line.length < 2 || polylineLength(line) < 1e-6) return null;
  // a loop (H2-9): a closed curve whose samples end on its first point
  const loop = !!closed && line.length >= 4 && dist(line[0], line[line.length - 1]) < 1e-6;
  const n = samplesOf(tube, loop);
  const P0 = resample(line, n);
  const outward = tube.face === 'head';
  let F = framesAlong(P0, center, { outward, closed: loop }), turn = null;
  if (!loop && (tube.curl || tube.wave?.amp > 0)) {
    const r = applyCurlWave(tube, F);
    F = framesAlong(r.P, center, { outward });
    turn = r.turn;
    if (r.out) turn = flatTurn(tube, F, r.out, r.coilR);
  }
  const P = F.map((f) => f.p);
  const L = [0];
  for (let i = 1; i < n; i++) L.push(L[i - 1] + dist(P[i], P[i - 1]));
  // its own loop length, when it has one (H2-22)
  let rows = spineRows(P, { ...CONV_DEFAULTS, ...conv, ...(tube.seg?.step ? { step: tube.seg.step } : {}) });
  const profs = meshProfiles(tube); // its curved edges split, when it says so (H2-22)
  const tw = tube.twist;
  if (tw?.smooth) rows = twistRows(rows, tw, n, loop);
  const gW = tube.along?.width, gD = tube.along?.depth, gT = tube.along?.twist; // B10's graphs, when it has them
  const lift = liftOf(tube), card = !!tube.card; // H2-18
  // a loop's last row is its first again: left out, and its faces wrap round (tubeMesh). Its shape runs out from the
  // join and back (the profiles' start at the join, their end on the far side), so nothing steps at the join, and it
  // has no tip to narrow
  if (loop && rows.length > 2) rows = rows.slice(0, -1);
  const share = loop ? loopShare : (t) => t;
  const radiusOf = loop ? (t) => tubeRadius({ ...tube, collapse: false }, t) : (t) => tubeRadius(tube, t);
  const rings = [], cent = [], along = [], shares = [];
  for (const r of rows) {
    const i = clamp(Math.floor(r.f), 0, n - 2), s = r.f - i;
    const p = atF(P, r.f);
    // t: the share of the curve (the samples are even along it), which the profiles, radius and painted weights follow
    const t = share(r.f / (n - 1)), a0 = L[i] + (L[i + 1] - L[i]) * s;
    // the frame between samples i and i+1, carried on (no twist of its own)
    const f0 = F[i], f1 = F[i + 1];
    const T = normalize(add(scale(f0.T, 1 - s), scale(f1.T, s)));
    const Nm = add(scale(f0.N, 1 - s), scale(f1.N, s));
    const N = normalize(sub(Nm, scale(T, dot(Nm, T))));
    const B = normalize(cross(N, T));
    const ang = (tri(tube.rot[0], tube.rot[1], tube.rot[2], t) * Math.PI) / 180
      + (tw ? ((tw.deg ?? 180) * Math.PI / 180) * TWIST_CW * maskAt(tw.mask, t) : 0)
      + (turn ? turn[i] + (turn[i + 1] - turn[i]) * s : 0)
      + (gT ? (graphAt(gT, t) * Math.PI) / 180 : 0);
    const nn = add(scale(N, Math.cos(ang)), scale(B, Math.sin(ang))), b = sub(scale(B, Math.cos(ang)), scale(N, Math.sin(ang)));
    const rad = radiusOf(t);
    const rw = gW ? rad * graphAt(gW, t) : rad, rd = gD ? rad * graphAt(gD, t) : rad;
    rings.push((card ? CARD_PROFILE : profAt(tube, t, profs)).map(([x, y]) => add(add(p, scale(b, x * rw)), scale(nn, (y + lift) * rd))));
    cent.push(p);
    along.push(a0);
    shares.push(t);
  }
  return { rings, cent, along, ...(loop ? { closed: true, shares, length: L[n - 1] } : {}) };
}

/**
 * The tube's surface: rings × profile points, closed around, open at the root (closed when it lies flat on the head),
 * the tip closed when it isn't narrowed to a point; faces turned outward. Along a closed curve, with `opts.closed`
 * (H2-9), a loop: the last ring joined to the first, no ends.
 * → { pos, faces, rows, cols, cent, along, closed?, shares?, length? } or null
 */
export function tubeMesh(tube, line, opts = {}) {
  if (tube.braid) return braidMesh(tube, line, opts); // a plait of three strands (H2-20, braid.js)
  const R = tubeRings(tube, line, opts);
  if (!R || R.rings.length < 2) return null;
  const n = R.rings[0].length, rows = R.rings.length;
  const pos = R.rings.flat();
  const faces = [];
  let vote = 0;
  // a hair card (H2-18) is one open strip: no face back from its last vertex to its first, and it faces away from the
  // head's centre (its centre line lies in it, so the ring's centre can't say which way is out)
  const card = !!tube.card, head = opts.center || [0, 0, 0];
  // a loop (H2-9): its last ring joins its first, and it has no ends to close
  const loop = !!R.closed;
  for (let k = 0; k < (loop ? rows : rows - 1); k++) for (let j = 0; j < (card ? n - 1 : n); j++) {
    const k1 = (k + 1) % rows;
    const q = [k * n + j, k * n + ((j + 1) % n), k1 * n + ((j + 1) % n), k1 * n + j];
    const fn = cross(sub(pos[q[2]], pos[q[0]]), sub(pos[q[3]], pos[q[1]]));
    const mid = scale(q.reduce((acc, i) => add(acc, pos[i]), [0, 0, 0]), 0.25);
    vote += Math.sign(dot(fn, sub(mid, card ? head : R.cent[k])));
    faces.push(q);
  }
  if (vote < 0) for (const q of faces) q.reverse();
  // a fan of triangles over ring `k`, facing `out`, using the ring's own vertices
  const capRing = (k, out) => {
    const o = k * n, cap = [];
    for (let j = 1; j < n - 1; j++) cap.push([o, o + j, o + j + 1]);
    const fn = cap.reduce((acc, [a, b, c]) => add(acc, cross(sub(pos[b], pos[a]), sub(pos[c], pos[a]))), [0, 0, 0]);
    if (dot(fn, out) < 0) for (const t of cap) t.reverse();
    faces.push(...cap);
  };
  // an open tip (not narrowed to a point) is closed, facing on along the line, so a cut end reads solid rather than
  // hollow (gap plan B19; the hair is double-sided, so a hole shows)
  if (!loop && !card && !tube.collapse && n >= 3) capRing(rows - 1, sub(R.cent[rows - 1], R.cent[rows - 2]));
  // so is the root of a lock lying flat on the head (B20), facing back along the line: a strand from a generated hair
  // starts on the scalp, where an open root showed as a hollow end; V1's locks keep their open root
  if (!loop && !card && tube.face === 'head' && n >= 3) capRing(0, sub(R.cent[0], R.cent[1]));
  // volume lifts a lock from its root up to full; a loop has no root on the head, so it is lifted fully all round
  const vol = opts.conv?.volume;
  const out = vol > 0 ? pos.map((p, v) => lifted(p, loop ? Infinity : R.along[Math.floor(v / n)], vol, opts.center || [0, 0, 0])) : pos;
  return { pos: out, faces, rows, cols: n, cent: R.cent, along: R.along, ...(loop ? { closed: true, shares: R.shares, length: R.length } : {}) };
}

/** A new tube's profiles: three copies of a preset. */
export const profilesOf = (name) => [0, 1, 2].map(() => (PROFILES[name] || PROFILES.Quad).map((q) => [...q]));

/**
 * A point inserted after point j in every profile (they keep the same count): halfway along the edge j → j+1.
 */
export function insertProfilePoint(profs, j) {
  return profs.map((P) => { const a = P[j], b = P[(j + 1) % P.length]; const out = P.map((q) => [...q]); out.splice(j + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); return out; });
}
/** Point j removed from every profile; a profile keeps at least three. */
export function removeProfilePoint(profs, j) {
  if (profs[0].length <= 3) return profs;
  return profs.map((P) => P.filter((_, k) => k !== j).map((q) => [...q]));
}

/** Paint the twist mask: samples within `reach(i)` (0…1, a falloff) move toward `target` by `amount` (V1's Absolute mode)
 *  or, with `smooth`, toward their neighbours' average. → a new mask */
export function paintMask(mask, weightOf, { target = 0.5, amount = 0.5, smooth = false } = {}) {
  const m = (mask?.length === MASK_N ? mask : new Array(MASK_N).fill(0)).slice();
  const src = m.slice();
  for (let i = 0; i < MASK_N; i++) {
    const w = weightOf(i);
    if (w <= 0) continue;
    if (smooth) {
      let s = 0, c = 0;
      for (let k = Math.max(0, i - 3); k <= Math.min(MASK_N - 1, i + 3); k++) { s += src[k]; c++; }
      m[i] = src[i] + (s / c - src[i]) * w * 0.5;
    } else m[i] = clamp(src[i] + (target - src[i]) * w * amount, -1, 1);
  }
  return m.map((v) => Math.round(v * 1000) / 1000);
}
