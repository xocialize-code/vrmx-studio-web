// Braids (PRD H2-20): a three-strand plait along one curve. Challenge run 3 found two of its three pictures plaited and
// the editor with no braid; a drill ringlet stood in, a twist standing up like a crest, not a plait lying in the hair.
//
// A braid is a profile lock (tube.js) with `braid` set: { tight, depth, tail, hand }. Its curve is the plait's middle;
// its radius (r, with the tip narrowing and the width graph) is the plait's half width; its profile is each strand's
// cross-section. The three strands swing side to side out of step by a third of a turn, and in and out at twice that
// rate, so each passes over, then under, the strand it crosses: a strand crosses the middle every stitch, and a stitch is
// half as long as the plait is wide at tightness 1, the strands wide and flat enough to touch (stacked V's, not a rope). Over the last `tail` share the strands are gathered at a tie and come out
// as a loose tuft narrowing to points. Rotation, the twist, curls, waves and the graphs along the lock act on the plait
// as a whole. Ours: the geometry here is our own, from the shape of a plait, not from any other tool.
import { resample, polylineLength } from './curve.js';
import { sub, add, scale, dot, cross, normalize, lengthSq, dist, clamp } from './vec.js';
import { CONV_DEFAULTS } from './rows.js';
import { lifted } from './volume.js';
import { graphAt } from './along.js';
import { tubeRadius, profAt, framesAlong, maskAt, tri, applyCurlWave, curlTurns, TWIST_CW } from './tube.js';

export const BRAID_DEFAULTS = Object.freeze({ tight: 1, depth: 0.8, tail: 0.1, hand: 1 });
export const BRAID_LIMITS = Object.freeze({ tight: [0.25, 4], depth: [0.3, 2], tail: [0, 0.4] });
/** A strand's swing to either side, in strand half widths: the plait's half width is (1 + SWING) of them. */
export const SWING = 0.9;
const STITCH = Math.PI / 3; // the phase between two crossings of the middle (six a full turn of the phase)
const PER_STITCH = 4; // loops per stitch at the least: smooth close up on a crown plait in the browser, two thirds of six's triangles
const NS = 160;
/** The most stitches a plait is given, whatever its settings: 640 loops, about 15,000 vertices. */
export const MAX_STITCHES = 160;

/** A strand's radius in a plait of half width `R`. */
export const strandRadius = (R) => R / (1 + SWING);
/** A braid's half width at the root for a lock `length` metres long. */
export const braidRadius = (length) => clamp(length * 0.03, 0.006, 0.025);
/** A strand's cross-section: a circle pressed to 0.43 of its width, the flat side lying in the plait. */
export const STRAND_PROFILE = Object.freeze([...Array(8).keys()].map((k) => {
  const a = (k * Math.PI) / 4 - Math.PI / 2;
  return Object.freeze([Math.round(Math.cos(a) * 1000) / 1000, Math.round(Math.sin(a) * 430) / 1000]);
}));

const ease = (s) => s * s * (3 - 2 * s);

/**
 * How the plait is gathered at a share t: → the share of its swing it keeps (1 in the plait; easing in at the root, down
 * to the tie and out again in the tuft) and whether t is in the tuft.
 */
function gather(t, tail) {
  const root = ease(clamp(t / 0.03, 0, 1));
  if (!(tail > 0)) return { g: root, tuft: false };
  const tie = 1 - tail, c = Math.min(0.05, tie * 0.5);
  if (t <= tie - c) return { g: root, tuft: false };
  if (t <= tie) return { g: root * (1 - 0.7 * ease((t - (tie - c)) / c)), tuft: false };
  return { g: 0.3 + 0.5 * ease((t - tie) / tail), tuft: true };
}

/**
 * The rings of a braid: at each loop, the three strands' rings one after another. → { rings: [[[x, y, z], …] (3 × the
 * profile's points), …], cent: the plait's middle at each loop, along: distance along it (m), strand: points per strand,
 * scent: [[3 strand centres], …] } or null
 */
export function braidRings(tube, line, { conv = CONV_DEFAULTS, center = [0, 0, 0] } = {}) {
  if (!line || line.length < 2) return null;
  const length = polylineLength(line);
  if (length < 1e-6) return null;
  const b = { ...BRAID_DEFAULTS, ...tube.braid }, hand = b.hand < 0 ? -1 : 1;
  const depth = clamp(b.depth, ...BRAID_LIMITS.depth), tail = clamp(b.tail, ...BRAID_LIMITS.tail), tie = 1 - tail;
  const gW = tube.along?.width, gD = tube.along?.depth, gT = tube.along?.twist;
  const R0 = Math.max(tubeRadius(tube, 0) * (gW ? graphAt(gW, 0) : 1), 1e-4);
  const widthAt = (t) => Math.max(tubeRadius(tube, t) * (gW ? graphAt(gW, t) : 1), 0.35 * R0); // a stitch's half width
  // the stitches the settings ask for, kept to MAX_STITCHES: a long, narrow, tight plait would otherwise ask for
  // thousands (a 1 m plait 4 mm wide at tightness 4: 2,000), more loops than the samples can carry
  let asked = 0;
  for (let k = 0; k < 200; k++) { const tm = (k + 0.5) / 200; if (tail > 0 && tm > tie) break; asked += length / 200 / widthAt(tm); }
  asked *= clamp(b.tight, ...BRAID_LIMITS.tight);
  const tight = clamp(b.tight, ...BRAID_LIMITS.tight) * Math.min(1, MAX_STITCHES / Math.max(asked, 1e-9));
  // enough samples for four a loop, the loops being at least PER_STITCH a stitch and one a loop step
  const step = Math.max((conv && conv.step) || CONV_DEFAULTS.step, 1e-4);
  let n = Math.max(NS, (Math.min(asked, MAX_STITCHES) * PER_STITCH + length / step) * 4 + 24);
  if (tube.curl) n = Math.max(n, curlTurns(tube.curl) * 24 + 24);
  if (tube.wave?.amp > 0) n = Math.max(n, (tube.wave.freq || 1) * 16 + 24);
  n = Math.min(Math.round(n), 3000);
  const outward = tube.face === 'head';
  let F = framesAlong(resample(line, n), center, { outward }), turn = null;
  if (tube.curl || tube.wave?.amp > 0) { const r = applyCurlWave(tube, F); F = framesAlong(r.P, center, { outward }); turn = r.turn; }
  const tw = tube.twist;
  // along the plait: distance, phase, and the half width, depth and gathering at each sample
  const L = [0], ph = [0], half = [], deep = [], gth = [];
  let rTie = null;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    if (i) {
      const dl = dist(F[i].p, F[i - 1].p);
      L.push(L[i - 1] + dl);
      const tm = (i - 0.5) / (n - 1);
      if (tm <= tie || !(tail > 0)) {
        ph.push(ph[i - 1] + (STITCH * dl) / (widthAt(tm) / tight));
      } else ph.push(ph[i - 1]); // the tuft: the strands no longer cross
    }
    const G = gather(t, tail);
    let R = tubeRadius(tube, t) * (gW ? graphAt(gW, t) : 1);
    if (G.tuft) { rTie ??= tubeRadius(tube, tie) * (gW ? graphAt(gW, tie) : 1); R = rTie * Math.pow(Math.max(0, 1 - (t - tie) / tail), 0.8); }
    half.push(R);
    deep.push(gD ? graphAt(gD, t) : 1);
    gth.push(G.g);
  }
  // the plait's frame at each sample, turned by its rotation, twist, a following curl and the twist graph
  const frame = F.map((f, i) => {
    const t = i / (n - 1);
    const ang = (tri(tube.rot[0], tube.rot[1], tube.rot[2], t) * Math.PI) / 180
      + (tw ? ((tw.deg ?? 180) * Math.PI / 180) * TWIST_CW * maskAt(tw.mask, t) : 0)
      + (turn ? turn[i] : 0)
      + (gT ? (graphAt(gT, t) * Math.PI) / 180 : 0);
    return { nn: add(scale(f.N, Math.cos(ang)), scale(f.B, Math.sin(ang))), bb: sub(scale(f.B, Math.cos(ang)), scale(f.N, Math.sin(ang))) };
  });
  // each strand's centre line: side to side by the swing, in and out at twice the rate
  const strands = [0, 1, 2].map((k) => F.map((f, i) => {
    const q = ph[i] + (2 * Math.PI * k) / 3, rs = strandRadius(half[i]), g = gth[i];
    return add(add(f.p, scale(frame[i].bb, hand * SWING * rs * g * Math.sin(q))), scale(frame[i].nn, depth * deep[i] * rs * g * Math.sin(2 * q)));
  }));
  // the loops: at least PER_STITCH a stitch, and no further apart than the group's loop step (what a sample carries
  // past a loop counts towards the next, so none is lost between samples)
  const at = [0];
  let q = 0;
  for (let i = 1; i < n; i++) {
    q += Math.max((ph[i] - ph[i - 1]) / (STITCH / PER_STITCH), (L[i] - L[i - 1]) / step);
    if (q >= 1 || i === n - 1) { at.push(i); q = Math.min(q - 1, 0.999); }
  }
  const rings = [], cent = [], along = [], scent = [];
  for (const i of at) {
    const t = i / (n - 1), prof = profAt(tube, t), rs = strandRadius(half[i]), ring = [], sc = [];
    for (const S of strands) {
      const c = S[i], T0 = sub(S[Math.min(i + 1, n - 1)], S[Math.max(i - 1, 0)]);
      const Ts = lengthSq(T0) > 1e-20 ? normalize(T0) : F[i].T;
      // the strand's flat side lies in the plait: its "out" is the plait's, square to the strand
      let ys = sub(frame[i].nn, scale(Ts, dot(frame[i].nn, Ts)));
      ys = lengthSq(ys) > 1e-12 ? normalize(ys) : frame[i].nn;
      const xs = normalize(cross(ys, Ts));
      for (const [x, y] of prof) ring.push(add(add(c, scale(xs, x * rs)), scale(ys, y * rs)));
      sc.push(c);
    }
    rings.push(ring); cent.push(F[i].p); along.push(L[i]); scent.push(sc);
  }
  return { rings, cent, along, strand: rings[0].length / 3, scent };
}

/**
 * A braid's surface: each strand rings × profile points, closed around; a strand's tip closed when it isn't narrowed to
 * a point, its root closed when the lock lies flat on the head (as a profile lock's); each strand's faces turned outward
 * from its own centre line. Laid out as one ring of 3 × `strand` points a loop, with `vrow` and `vu` per vertex, so the
 * rig's chain along the lock and each strand's u run as a split flat lock's do. → { pos, faces, rows, cols, strand,
 * cent, along, vrow, vu } or null
 */
export function braidMesh(tube, line, opts = {}) {
  const R = braidRings(tube, line, opts);
  if (!R || R.rings.length < 2) return null;
  const pc = R.strand, cols = pc * 3, rows = R.rings.length;
  const pos = R.rings.flat(), faces = [];
  for (let s = 0; s < 3; s++) {
    const mine = [], o = s * pc;
    let vote = 0;
    for (let k = 0; k < rows - 1; k++) for (let j = 0; j < pc; j++) {
      const a = k * cols + o, b = (k + 1) * cols + o, f = [a + j, a + ((j + 1) % pc), b + ((j + 1) % pc), b + j];
      const fn = cross(sub(pos[f[2]], pos[f[0]]), sub(pos[f[3]], pos[f[1]]));
      const mid = scale(f.reduce((acc, i) => add(acc, pos[i]), [0, 0, 0]), 0.25);
      vote += Math.sign(dot(fn, sub(mid, R.scent[k][s])));
      mine.push(f);
    }
    if (vote < 0) for (const f of mine) f.reverse();
    faces.push(...mine);
    // a fan over strand s's ring at loop k, facing `out`, unless the ring has narrowed to a point
    const cap = (k, out) => {
      const v0 = k * cols + o;
      if (dist(pos[v0], R.scent[k][s]) < 1e-7) return;
      const fan = [];
      for (let j = 1; j < pc - 1; j++) fan.push([v0, v0 + j, v0 + j + 1]);
      const fn = fan.reduce((acc, [a, b, c]) => add(acc, cross(sub(pos[b], pos[a]), sub(pos[c], pos[a]))), [0, 0, 0]);
      if (dot(fn, out) < 0) for (const t of fan) t.reverse();
      faces.push(...fan);
    };
    if (pc >= 3) cap(rows - 1, sub(R.scent[rows - 1][s], R.scent[rows - 2][s]));
    if (pc >= 3 && tube.face === 'head') cap(0, sub(R.scent[0][s], R.scent[1][s]));
  }
  const vol = opts.conv?.volume;
  const out = vol > 0 ? pos.map((p, v) => lifted(p, R.along[Math.floor(v / cols)], vol, opts.center || [0, 0, 0])) : pos;
  const vrow = pos.map((_, v) => Math.floor(v / cols)), vu = pos.map((_, v) => (v % pc) / pc);
  return { pos: out, faces, rows, cols, strand: pc, cent: R.cent, along: R.along, vrow, vu };
}

/**
 * Make `tube` a braid (in place): each strand's cross-section the pressed circle, the plait `length` metres long as wide
 * as braidRadius at the root, narrowing a little to the tie, the tip left open (the tuft makes the points); rotation,
 * twist, curls, waves and the graphs along it taken off, as for a drill, and `props` over the defaults. A plait keeps
 * its hand (a mirrored one stays mirrored). → the tube
 */
export function makeBraid(tube, length, props = {}) {
  const w = braidRadius(length);
  tube.profs = [0, 1, 2].map(() => STRAND_PROFILE.map((q) => [...q]));
  tube.r = [w, w * 0.92, w * 0.8];
  tube.rot = [0, 0, 0];
  tube.collapse = false;
  tube.twist = null;
  tube.curl = null;
  tube.wave = null;
  delete tube.along;
  tube.braid = { ...BRAID_DEFAULTS, hand: tube.braid?.hand ?? BRAID_DEFAULTS.hand };
  setBraid(tube.braid, props);
  return tube;
}

/** Set a braid's tightness, depth and tail (kept to BRAID_LIMITS); → whether anything changed. */
export function setBraid(braid, { tight, depth, tail } = {}) {
  const before = JSON.stringify(braid);
  if (tight !== undefined) braid.tight = clamp(tight, ...BRAID_LIMITS.tight);
  if (depth !== undefined) braid.depth = clamp(depth, ...BRAID_LIMITS.depth);
  if (tail !== undefined) braid.tail = clamp(tail, ...BRAID_LIMITS.tail);
  return JSON.stringify(braid) !== before;
}
