// The curtain (gap plan B3, PRD H2-4): one action that makes one wide lock from a run of anchors. A curve hangs from
// each anchor and from points between each pair, and neighbouring curves are walled in a chain, so the lock is one
// open sheet: a blunt fringe, or a back that doesn't show the head between clumps (the 2026-11 walkthrough built it by
// hand, and challenge run 1 needed it for a fringe).
//
// Ours. The walls take the walkthrough's settings (2 segments, bulge 0.12), and the curtain gets its own group with
// open tips: a group's pointed tip pulls every curve's last loop to the lock's middle, which would gather the whole hem
// into one point.
//
// The run is either the selected anchors or one curve's anchors (a hairline drawn for the purpose, or a crown's lower
// connector). When the run is consecutive anchors of one curve, the roots between them are put into that curve, on it,
// so a curtain on the crown's lower connector starts on the crown and the crown builds its loops to meet it.
//
// Each curve hangs from its root: it steps down, drifting away from the middle of the head while it touches the head,
// kept `gap` off the head's surface (scalp.js headSurface: the head measured on the stage, the body's hits ignored);
// once it leaves the head it falls straight. The head's centre and shape come from the stage. Plain maths, no three.js.
import { add, sub, scale, normalize, length, dist, lerp, addScaled } from './vec.js';
import { sampleCurve, resample, polylineLength } from './curve.js';
import { addGroup, addAnchor, addCurveFrom, appendAnchor, addWall, getCurve, nextName, hairColours } from './document.js';

const PER = 16; // samples per span when putting roots onto a host curve

export const CURTAIN_DEFAULTS = Object.freeze({ length: 0.08, hem: 0, shape: 'point', between: 1, spacing: 0.025, gap: 0.004 });
export const CURTAIN_SHAPES = Object.freeze(['point', 'round', 'alternate']);
export const CURTAIN_WALL = Object.freeze({ segs: 2, bulge: 0.12 });
export const CURTAIN_LIMITS = Object.freeze({ length: [0.02, 0.6], hem: [-0.15, 0.3], between: [0, 3], roots: 64 });

/**
 * The run of anchors a curtain hangs from, in order. `anchors`: selected anchor ids; or `curve`: a curve id (its anchors).
 * → { ids, host (a curve id the run follows anchor by anchor, or null) }, or null for fewer than two anchors.
 */
export function curtainRun(doc, { anchors = [], curve = null } = {}, centre = [0, 0.09, 0]) {
  if (curve) {
    const c = getCurve(doc, curve);
    return c && c.anchors.length >= 2 ? { ids: c.anchors.slice(), host: c.id } : null;
  }
  const ids = [...new Set(anchors)].filter((id) => doc.anchors[id]);
  if (ids.length < 2) return null;
  // all on one curve: in its order, and the host when they are consecutive there
  for (const c of doc.curves) {
    const at = ids.map((id) => c.anchors.indexOf(id));
    if (at.some((i) => i < 0)) continue;
    const order = ids.map((id, k) => [id, at[k]]).sort((x, y) => x[1] - y[1]);
    const consecutive = order.every(([, i], k) => k === 0 || i === order[k - 1][1] + 1);
    return { ids: order.map(([id]) => id), host: consecutive ? c.id : null };
  }
  // otherwise round the head: by the angle about the head's vertical axis, starting after the widest gap
  const ang = ids.map((id) => { const p = doc.anchors[id]; return [id, Math.atan2(p[0] - centre[0], p[2] - centre[2])]; }).sort((x, y) => x[1] - y[1]);
  let cut = 0, widest = -1;
  ang.forEach(([, a], k) => { const next = k + 1 < ang.length ? ang[k + 1][1] : ang[0][1] + Math.PI * 2; if (next - a > widest) { widest = next - a; cut = k + 1; } });
  return { ids: [...ang.slice(cut), ...ang.slice(0, cut)].map(([id]) => id), host: null };
}

/** Each root's length: `length` with the hem's shape across the run (t from 0 to 1). */
export function curtainLengths(n, s) {
  const { length: L, hem: H, shape } = { ...CURTAIN_DEFAULTS, ...s };
  return Array.from({ length: n }, (_, i) => {
    const t = n > 1 ? i / (n - 1) : 0.5;
    const extra = shape === 'round' ? H * Math.sin(Math.PI * t) : shape === 'alternate' ? (i % 2 ? -Math.abs(H) : 0) : H * (1 - Math.abs(2 * t - 1));
    return Math.max(0.01, L + extra);
  });
}

/**
 * A curve hanging from `root` for `len` metres, kept `gap` off the head: → points (the root first).
 * `surface`: { centre, radius(d) } (scalp.js headSurface).
 */
export function drape(root, len, surface, { gap = CURTAIN_DEFAULTS.gap, step = 0.002 } = {}) {
  const C = surface.centre, down = [0, -1, 0];
  let away = [root[0] - C[0], 0, root[2] - C[2]];
  away = length(away) > 1e-6 ? normalize(away) : [0, 0, 1];
  const pts = [root.slice()];
  let p = root, s = 0, touching = true;
  for (let k = 0; k < 4000 && s < len; k++) {
    const d = touching ? normalize(addScaled(down, away, 0.35)) : down;
    let q = addScaled(p, d, step);
    const v = sub(q, C), r = length(v), R = r > 0 ? surface.radius(scale(v, 1 / r)) : null;
    touching = R != null && r < R + gap;
    if (touching) q = addScaled(C, v, (R + gap) / r);
    const moved = dist(q, p);
    if (s + moved > len) q = lerp(p, q, (len - s) / moved);
    s += dist(q, p);
    p = q;
    pts.push(q);
  }
  return pts;
}

/**
 * What a curtain would add, without changing the document: the roots in order (an anchor id, or a new point with where
 * it goes in the host curve) and each root's hanging curve. → { run, roots: [{ id?, p, host?: { curve, after } }],
 * lines: [[p…]…] }, or null.
 */
export function planCurtain(doc, input, settings, surface) {
  const s = { ...CURTAIN_DEFAULTS, ...settings };
  const run = curtainRun(doc, input, surface.centre);
  if (!run) return null;
  const between = Math.max(0, Math.min(CURTAIN_LIMITS.between[1], s.between | 0));
  const C = surface.centre;
  const hostSamples = run.host ? sampleCurve(getCurve(doc, run.host), { pos: (id) => doc.anchors[id], curves: doc.curves }, PER).map((x) => x.p) : null;
  const hostAt = run.host ? getCurve(doc, run.host).anchors : null;
  const roots = [];
  run.ids.forEach((id, k) => {
    roots.push({ id, p: doc.anchors[id].slice() });
    if (k === run.ids.length - 1) return;
    const a = doc.anchors[id], b = doc.anchors[run.ids[k + 1]];
    for (let m = 1; m <= between; m++) {
      const t = m / (between + 1);
      if (hostSamples) {
        // on the host curve itself, between its two anchors
        const at = (hostAt.indexOf(id) + t) * PER; // the run follows the host's order
        const j = Math.floor(at), f = at - j;
        const p = lerp(hostSamples[j], hostSamples[Math.min(j + 1, hostSamples.length - 1)], f);
        roots.push({ p, host: { curve: run.host, after: id, before: run.ids[k + 1] } });
      } else {
        // round the head between the two: the direction and the distance from the centre each blended
        const da = sub(a, C), db = sub(b, C), ra = length(da), rb = length(db);
        const d = normalize(lerp(scale(da, 1 / ra), scale(db, 1 / rb), t));
        roots.push({ p: add(C, scale(d, ra + (rb - ra) * t)) });
      }
    }
  });
  if (roots.length > CURTAIN_LIMITS.roots) return null;
  const lens = curtainLengths(roots.length, s);
  const lines = roots.map((r, i) => drape(r.p, lens[i], surface, { gap: s.gap }));
  return { run, roots, lens, lines };
}

/**
 * Make a curtain: a new group "Curtain N" (tips open, coloured like the hair), a curve from each root with anchors about
 * `spacing` apart, and walls between neighbours. → { group, curves, walls, roots } or null.
 */
export function makeCurtain(doc, input, settings, surface) {
  const s = { ...CURTAIN_DEFAULTS, ...settings };
  const plan = planCurtain(doc, input, s, surface);
  if (!plan) return null;
  const colours = hairColours(doc);
  const group = addGroup(doc, { name: nextName(doc.groups, 'Curtain') });
  if (colours) Object.assign(group, colours);
  group.conv.tip = 'open';
  group.conv.clump = 3; // a chain per three curves, so it moves in clumps rather than as one sheet (B7)
  // the roots: anchors that are there, and new ones (put into the host curve between its two anchors, in order)
  const rootIds = plan.roots.map((r) => {
    if (r.id) return r.id;
    const id = addAnchor(doc, r.p);
    if (r.host) {
      // just before the span's far anchor: after any put in on this span already (they come in order along it)
      const c = getCurve(doc, r.host.curve);
      c.anchors.splice(c.anchors.indexOf(r.host.before), 0, id);
    }
    return id;
  });
  const curves = plan.lines.map((line, i) => {
    const c = addCurveFrom(doc, rootIds[i], { group: group.id });
    const L = polylineLength(line), count = Math.max(2, Math.round(L / s.spacing) + 1);
    for (const p of resample(line, count).slice(1)) appendAnchor(doc, c.id, p);
    return c;
  });
  const walls = [];
  for (let i = 0; i < curves.length - 1; i++) walls.push(addWall(doc, curves[i].id, curves[i + 1].id, { ...CURTAIN_WALL }));
  return { group, curves, walls, roots: rootIds, lens: plan.lens };
}

