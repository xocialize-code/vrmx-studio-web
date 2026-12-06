// Curves along a profile lock (gap plan B10, PRD H2-17): its width, depth and twist as graphs from root to tip, each
// starting from a named shape. Until now a lock's size came from three values (root, middle and tip radius) eased
// between, so a narrowed root took half the lock to widen (set to 40 %, it was still 79 % wide 30 % of the way down),
// and nothing could pinch or swell between the middle and an end.
//
// A tube's `along: { width?, depth?, twist? }`, each a graph [[t, v]…]: t the share of the curve from root (0) to tip
// (1), the first point at 0 and the last at 1, in order; v a factor on top of the lock's own (width: across the profile,
// depth: its outward side, both 0.05–2, 1 leaving it as it is) or, for twist, degrees added to its rotation (−720–720).
// Between points the value follows a monotone cubic (Fritsch–Carlson), so it never overshoots the points: a graph that
// stays at or under 1 never widens the lock. A tube without `along`, or a channel left out, builds as before.
//
// Flat locks take width and twist too (H2-17, ribbon.js ribFrame: on top of the anchors' widths and rotations); a flat
// strip has no depth.
//
// Ours: V1 has the three values only. Plain maths, no three.js.

export const ALONG_CHANNELS = Object.freeze({
  // width and depth stop at 5 %: both at 0 in the middle of a lock made one vertex between two cones, its faces facing
  // both ways, and so no normal; a point is the tip's job (Narrow the tip to a point)
  width: Object.freeze({ neutral: 1, min: 0.05, max: 2, label: 'Width' }),
  depth: Object.freeze({ neutral: 1, min: 0.05, max: 2, label: 'Depth' }),
  twist: Object.freeze({ neutral: 0, min: -720, max: 720, label: 'Twist' }),
});
export const ALONG_LIMITS = Object.freeze({ points: [2, 16] });

const P = (...xs) => Object.freeze(xs.map((p) => Object.freeze(p)));
/** The named shapes to start from, per channel: { name: [[t, v]…] }. "Even" leaves the lock as it is. */
export const ALONG_SHAPES = Object.freeze({
  width: Object.freeze({
    Even: P([0, 1], [1, 1]),
    'Thin root': P([0, 0.35], [0.12, 1], [1, 1]),
    Taper: P([0, 1], [1, 0.35]),
    'Late taper': P([0, 1], [0.65, 1], [1, 0.3]),
    Swell: P([0, 0.8], [0.45, 1.3], [1, 0.8]),
    Pinch: P([0, 1], [0.5, 0.55], [1, 1]),
    'Clump end': P([0, 1], [0.7, 0.75], [0.88, 1.15], [1, 0.6]),
  }),
  depth: Object.freeze({
    Even: P([0, 1], [1, 1]),
    'Soft depth': P([0, 0.7], [0.45, 1.15], [1, 0.7]),
    'Flat root': P([0, 0.3], [0.2, 1], [1, 1]),
    'Flat end': P([0, 1], [0.6, 1], [1, 0.35]),
    Thin: P([0, 0.5], [1, 0.5]),
  }),
  twist: Object.freeze({
    None: P([0, 0], [1, 0]),
    'Half turn': P([0, 0], [1, 180]),
    'Full turn': P([0, 0], [1, 360]),
    'Turn at the tip': P([0, 0], [0.6, 0], [1, 120]),
    'S turn': P([0, 0], [0.5, 90], [1, 0]),
  }),
});

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Whether `g` is a graph for `channel`; → '' when it is, else what's wrong. */
export function graphProblem(channel, g) {
  const ch = ALONG_CHANNELS[channel];
  if (!ch) return `${channel} is not width, depth or twist`;
  const [lo, hi] = ALONG_LIMITS.points;
  if (!Array.isArray(g) || g.length < lo || g.length > hi) return `is not ${lo}–${hi} points`;
  if (!g.every((p) => Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]))) return 'is not [share, value] points';
  if (g[0][0] !== 0 || g[g.length - 1][0] !== 1) return 'does not run from 0 (root) to 1 (tip)';
  for (let i = 1; i < g.length; i++) if (!(g[i][0] > g[i - 1][0])) return 'has its shares out of order';
  if (!g.every((p) => p[1] >= ch.min && p[1] <= ch.max)) return `has a value outside ${ch.min}–${ch.max}`;
  return '';
}

/** A graph's value at share t (monotone cubic between its points, held flat past the ends). */
export function graphAt(g, t) {
  const n = g.length;
  if (t <= g[0][0]) return g[0][1];
  if (t >= g[n - 1][0]) return g[n - 1][1];
  let i = 0;
  while (i < n - 2 && t > g[i + 1][0]) i++;
  if (n === 2) { const [a, b] = g; return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]); }
  // slopes: Fritsch–Carlson
  const d = [], m = new Array(n);
  for (let k = 0; k < n - 1; k++) d.push((g[k + 1][1] - g[k][1]) / (g[k + 1][0] - g[k][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let k = 1; k < n - 1; k++) m[k] = d[k - 1] * d[k] <= 0 ? 0 : (d[k - 1] + d[k]) / 2;
  for (let k = 0; k < n - 1; k++) {
    if (d[k] === 0) { m[k] = 0; m[k + 1] = 0; continue; }
    const a = m[k] / d[k], b = m[k + 1] / d[k], s = a * a + b * b;
    if (s > 9) { const f = 3 / Math.sqrt(s); m[k] = f * a * d[k]; m[k + 1] = f * b * d[k]; }
  }
  const h = g[i + 1][0] - g[i][0], u = (t - g[i][0]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * g[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * g[i + 1][1] + (u3 - u2) * h * m[i + 1];
}

/** A tube's graph for a channel, or null (the channel left as it is). */
export const alongOf = (tube, channel) => tube?.along?.[channel] || null;

/** The factor (width, depth) or degrees (twist) at share t of a tube, its channel's neutral value without a graph. */
export function alongAt(tube, channel, t) {
  const g = alongOf(tube, channel);
  return g ? graphAt(g, t) : ALONG_CHANNELS[channel].neutral;
}

/** Whether a graph changes nothing (every point at the channel's neutral value). */
export const isNeutral = (channel, g) => !g || g.every((p) => p[1] === ALONG_CHANNELS[channel].neutral);

/**
 * Set one channel's graph on several tubes (null, or a neutral graph, takes it away). The points are copied, kept in
 * range and in order, the ends pinned to 0 and 1. → how many tubes changed
 */
export function setAlong(tubes, channel, g) {
  const ch = ALONG_CHANNELS[channel];
  if (!ch) return 0;
  const clean = g && !isNeutral(channel, g) ? tidy(channel, g) : null;
  let n = 0;
  for (const u of tubes) {
    const before = JSON.stringify(u.along?.[channel] ?? null);
    if (clean) u.along = { ...(u.along || {}), [channel]: clean.map((p) => p.slice()) };
    else if (u.along) { const { [channel]: _, ...rest } = u.along; if (Object.keys(rest).length) u.along = rest; else delete u.along; }
    if (JSON.stringify(u.along?.[channel] ?? null) !== before) n++;
  }
  return n;
}

/** A graph made valid: sorted, shares in 0–1 and apart, ends at 0 and 1, values in range, at most the limit of points. */
export function tidy(channel, g) {
  const ch = ALONG_CHANNELS[channel], [, hi] = ALONG_LIMITS.points;
  const pts = g.map(([t, v]) => [Math.min(1, Math.max(0, t)), Math.min(ch.max, Math.max(ch.min, v))]).sort((a, b) => a[0] - b[0]).slice(0, hi);
  pts[0][0] = 0;
  pts[pts.length - 1][0] = 1;
  for (let i = 1; i < pts.length - 1; i++) pts[i][0] = Math.min(Math.max(pts[i][0], pts[i - 1][0] + 0.01), 0.99);
  return pts.length >= 2 ? pts : [[0, ch.neutral], [1, ch.neutral]];
}

// Your own shapes (H2-17, 2026-12-05): a graph saved under a name, offered beside the built-in shapes of its channel.
// { width: { name: graph }, depth: { … }, twist: { … } }, kept in this browser (ownShapes.js), not in the hairstyle.
// A name the channel's built-in shapes use is refused, so a built-in shape always reads as itself; saving a name again
// replaces that shape. Read back, anything that isn't a valid graph is dropped, not repaired.
export const OWN_SHAPES = Object.freeze({ perChannel: 24, name: 40 });

/** Your own shapes as read back from storage, kept to what is valid: → { width, depth, twist }, each { name: graph }. */
export function cleanOwnShapes(raw) {
  const out = { width: {}, depth: {}, twist: {} };
  if (!raw || typeof raw !== 'object') return out;
  for (const channel of Object.keys(out)) {
    const list = raw[channel];
    if (!list || typeof list !== 'object' || Array.isArray(list)) continue;
    for (const [name, g] of Object.entries(list)) {
      if (Object.keys(out[channel]).length >= OWN_SHAPES.perChannel) break;
      if (ownNameProblem(channel, name) || graphProblem(channel, g)) continue;
      out[channel][name] = g.map((p) => [p[0], p[1]]);
    }
  }
  return out;
}

/** Whether `name` can be one of your own shapes for `channel`; → '' when it can, else why not. */
export function ownNameProblem(channel, name) {
  if (!ALONG_CHANNELS[channel]) return `${channel} is not width, depth or twist`;
  if (typeof name !== 'string' || !name.trim()) return 'give the shape a name';
  if (name !== name.trim()) return 'the name starts or ends with a space';
  if (name.length > OWN_SHAPES.name) return `keep the name to ${OWN_SHAPES.name} letters`;
  if (Object.hasOwn(ALONG_SHAPES[channel], name)) return `${name} is a built-in shape`;
  return '';
}

/**
 * Your own shapes with `g` saved as `name` in `channel` (a new object; `own` is left as it is). The graph is tidied as
 * setAlong tidies it. → { own, replaced } or { error } (a bad name, a full channel, or nothing to save)
 */
export function withOwnShape(own, channel, name, g) {
  const clean = cleanOwnShapes(own), why = ownNameProblem(channel, typeof name === 'string' ? name.trim() : name);
  if (why) return { error: why };
  const n = name.trim(), replaced = Object.hasOwn(clean[channel], n);
  if (!Array.isArray(g) || g.length < 2) return { error: 'there is no graph to save' };
  if (!replaced && Object.keys(clean[channel]).length >= OWN_SHAPES.perChannel) return { error: `you have ${OWN_SHAPES.perChannel} ${ALONG_CHANNELS[channel].label.toLowerCase()} shapes already: delete one first` };
  clean[channel][n] = tidy(channel, g.map((p) => [p[0], p[1]]));
  return { own: clean, replaced };
}

/** Your own shapes without `name` in `channel` (a new object). */
export function withoutOwnShape(own, channel, name) {
  const clean = cleanOwnShapes(own);
  if (clean[channel]) delete clean[channel][name];
  return clean;
}
