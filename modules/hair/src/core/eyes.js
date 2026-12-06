// The eye check: hair inside the eye socket, and moving it clear (2026-12-05).
//
// A VRoid head's eye whites sit a few millimetres behind the face's surface, in a socket the skin opens onto. The head
// field (stage.headField) measures the head from outside, so the socket reads as a dent and Fit and Keep outside let a
// lock pass through it: a thick side lock can lie inside the face in front of the eye white, and shows as hair in the
// eye from the front and from three-quarters (BEST-PRACTICES, "Check the eyes"). Measured on Spec: legitimate fringe lies
// 14–18 mm in front of the eye white along the view, hair inside the socket 0.5–5 mm, the eyelids' skin 0–2 mm.
//
// So the check looks at the eyes from several angles round the head: on each ray that reaches an eye white or iris the
// skin doesn't hide, every hair face within `depth` of the eye along the view is inside the socket (in front of the eye
// white) or inside the eyeball (just behind it, where no hair belongs either). Each face says which lock
// made it (convertDocument's `src`), so the locks responsible can be named, selected and moved: each one's anchors at
// eye height out to the side and back (or forward, if back doesn't help), tapered above and below, a step at a time
// until the check reads clear. Plain maths, no three.js: the stage hands over the eyes (stage.eyeParts) as triangles in
// head-bone space.
import { getWall, getCurve, followEnds } from './document.js';
import { getMesh } from './meshItem.js';

export const EYE_CHECK = Object.freeze({
  angles: [-40, -25, -12, 0, 12, 25, 40], // degrees round the head; + views from the character's left (+X)
  depth: 0.006, // hair nearer the eye than this, along the view, is inside the socket (or just behind the eye white)
  step: 0.0005, // between rays (m)
  least: 2, // rays a lock must cross, at some angle, to count (one is a graze)
});
export const EYE_CLEAR = Object.freeze({ step: 0.002, most: 0.02, pad: 0.004, fall: 0.02 });

const CELL = 0.002;

/** Triangles (9 numbers each) seen along yaw `a`: screen x, y and depth (larger is further from the viewer). */
function viewOf(a) {
  const s = Math.sin(a), c = Math.cos(a);
  return { r: [c, 0, -s], u: [0, 1, 0], d: [-s, 0, -c] };
}

/** A set of triangles projected for one view and binned over a box, for "what covers this point, how deep". */
function layer(tris, v, box, tag = null) {
  const n = tris.length / 9, X = new Float64Array(n * 3), Y = new Float64Array(n * 3), T = new Float64Array(n * 3);
  const nx = Math.max(1, Math.ceil((box[2] - box[0]) / CELL)), ny = Math.max(1, Math.ceil((box[3] - box[1]) / CELL));
  const cells = new Map();
  for (let t = 0; t < n; t++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k < 3; k++) {
      const o = t * 9 + k * 3, px = tris[o], py = tris[o + 1], pz = tris[o + 2], i = t * 3 + k;
      X[i] = px * v.r[0] + py * v.r[1] + pz * v.r[2];
      Y[i] = px * v.u[0] + py * v.u[1] + pz * v.u[2];
      T[i] = px * v.d[0] + py * v.d[1] + pz * v.d[2];
      x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]);
    }
    if (x1 < box[0] || x0 > box[2] || y1 < box[1] || y0 > box[3]) continue;
    const i0 = Math.max(0, Math.floor((x0 - box[0]) / CELL)), i1 = Math.min(nx - 1, Math.floor((x1 - box[0]) / CELL));
    const j0 = Math.max(0, Math.floor((y0 - box[1]) / CELL)), j1 = Math.min(ny - 1, Math.floor((y1 - box[1]) / CELL));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = j * nx + i; let l = cells.get(key); if (!l) cells.set(key, (l = [])); l.push(t); }
  }
  /** Each triangle covering (x, y): f(t, depth). */
  function each(x, y, f) {
    const i = Math.floor((x - box[0]) / CELL), j = Math.floor((y - box[1]) / CELL);
    if (i < 0 || j < 0 || i >= nx || j >= ny) return;
    for (const t of cells.get(j * nx + i) || []) {
      const a = t * 3, b = a + 1, c = a + 2;
      const v0x = X[b] - X[a], v0y = Y[b] - Y[a], v1x = X[c] - X[a], v1y = Y[c] - Y[a], v2x = x - X[a], v2y = y - Y[a];
      const den = v0x * v1y - v1x * v0y;
      if (Math.abs(den) < 1e-14) continue;
      const b1 = (v2x * v1y - v1x * v2y) / den, b2 = (v0x * v2y - v2x * v0y) / den, b0 = 1 - b1 - b2;
      if (b0 < -1e-9 || b1 < -1e-9 || b2 < -1e-9) continue;
      f(t, b0 * T[a] + b1 * T[b] + b2 * T[c]);
    }
  }
  /** The nearest covering depth, or Infinity. */
  const near = (x, y) => { let m = Infinity; each(x, y, (t, d) => { if (d < m) m = d; }); return m; };
  return { each, near, tag };
}

/** The converted hair as triangles, each with the mesh and face it came from. */
function hairTriangles(meshes) {
  const tris = [], from = [];
  meshes.forEach((g, gi) => g.faces.forEach((f, fi) => {
    for (let k = 1; k + 1 < f.length; k++) {
      for (const i of [f[0], f[k], f[k + 1]]) tris.push(g.pos[i][0], g.pos[i][1], g.pos[i][2]);
      from.push(gi, fi);
    }
  }));
  return { tris: Float64Array.from(tris), from };
}

/** The eye whites and irises split into the character's left eye (+X) and right, each as one triangle list. */
function eyesOf(eyes) {
  const left = [], right = [];
  for (const list of [eyes.white, eyes.iris]) {
    if (!list) continue;
    for (let o = 0; o + 8 < list.length; o += 9) {
      const side = list[o] + list[o + 3] + list[o + 6] > 0 ? left : right;
      for (let k = 0; k < 9; k++) side.push(list[o + k]);
    }
  }
  return { left: Float64Array.from(left), right: Float64Array.from(right) };
}

/** A lock, as the check names it: what made the face (a curve, a wall's two curves, a crown or scalp cover). */
function lockOf(doc, groupId, src) {
  if (src?.curve) { const c = getCurve(doc, src.curve); return { key: `curve:${src.curve}`, kind: 'curve', id: src.curve, group: c?.group ?? groupId, curves: [src.curve], name: c?.name ?? src.curve }; }
  if (src?.wall) { const w = getWall(doc, src.wall); const names = w ? [w.a, w.b].map((id) => getCurve(doc, id)?.name ?? id) : []; return { key: `wall:${src.wall}`, kind: 'wall', id: src.wall, group: groupId, curves: w ? [w.a, w.b] : [], name: names.join(' + ') || src.wall }; }
  // a lock made a mesh (H2-29) has no anchors to move: it is brushed by hand
  if (src?.mesh) { const k = getMesh(doc, src.mesh); return { key: `mesh:${src.mesh}`, kind: 'mesh', id: src.mesh, group: k?.group ?? groupId, curves: [], name: k?.name ?? src.mesh }; }
  if (src?.crown) return { key: `crown:${src.crown}`, kind: 'crown', id: src.crown, group: groupId, curves: [], name: 'Crown' };
  if (src?.scalp) return { key: `scalp:${src.scalp}`, kind: 'scalp', id: src.scalp, group: groupId, curves: [], name: 'Scalp cover' };
  return { key: `group:${groupId}`, kind: 'group', id: groupId, group: groupId, curves: [], name: groupId };
}

/**
 * Hair inside the eye sockets, seen from each angle.
 * @param {object} doc the document (to name what made each face)
 * @param {Array<{ group: string, pos: number[][], faces: number[][], src: object[] }>} meshes convertDocument(doc)
 * @param {{ white: ArrayLike<number>, iris?: ArrayLike<number>, skin?: ArrayLike<number> }} eyes stage.eyeParts()
 * @param {{ angles?: number[], depth?: number, step?: number, least?: number }} [o]
 * @returns {{ clear: boolean, locks: Array<object>, views: Array<{ angle: number, left: number, right: number }>, rays: number }}
 *   locks: { key, kind, id, group, curves, name, movable, rays (most at any angle), angles, eyes ('left' | 'right', the
 *   character's), gap (nearest to the eye, either side, m) }, most first; views: the rays at each angle that met hair in the socket.
 */
export function eyeCheck(doc, meshes, eyes, { angles = EYE_CHECK.angles, depth = EYE_CHECK.depth, step = EYE_CHECK.step, least = EYE_CHECK.least } = {}) {
  const sides = eyesOf(eyes), hair = hairTriangles(meshes), skin = eyes.skin ? Float64Array.from(eyes.skin) : new Float64Array(0);
  const found = new Map(), views = [];
  let rays = 0;
  for (const deg of angles) {
    const v = viewOf((deg * Math.PI) / 180), view = { angle: deg, left: 0, right: 0 };
    for (const side of ['left', 'right']) {
      const eye = sides[side];
      if (!eye.length) continue;
      let box = [Infinity, Infinity, -Infinity, -Infinity];
      for (let o = 0; o < eye.length; o += 3) {
        const x = eye[o] * v.r[0] + eye[o + 1] * v.r[1] + eye[o + 2] * v.r[2], y = eye[o + 1];
        box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
      }
      box = [box[0] - CELL, box[1] - CELL, box[2] + CELL, box[3] + CELL];
      const E = layer(eye, v, box), S = layer(skin, v, box), H = layer(hair.tris, v, box);
      for (let x = box[0] + step / 2; x < box[2]; x += step) {
        for (let y = box[1] + step / 2; y < box[3]; y += step) {
          const e = E.near(x, y);
          if (e === Infinity || S.near(x, y) < e - 0.0003) continue; // no eye here, or the lids hide it
          rays++;
          const hit = new Map();
          H.each(x, y, (t, d) => {
            if (d >= e + depth || d <= e - depth) return;
            const gi = hair.from[t * 2], fi = hair.from[t * 2 + 1], g = meshes[gi];
            const lock = lockOf(doc, g.group, g.src?.[fi]);
            const was = hit.get(lock.key);
            if (!was || Math.abs(e - d) < was.gap) hit.set(lock.key, { lock, gap: Math.abs(e - d) });
          });
          if (hit.size) view[side]++;
          for (const { lock, gap } of hit.values()) {
            let f = found.get(lock.key);
            if (!f) found.set(lock.key, (f = { ...lock, per: new Map(), eyes: new Set(), gap: Infinity }));
            const k = `${deg}`;
            f.per.set(k, (f.per.get(k) || 0) + 1);
            f.eyes.add(side);
            f.gap = Math.min(f.gap, gap);
          }
        }
      }
    }
    views.push(view);
  }
  const locks = [...found.values()]
    .map(({ per, eyes: e, ...f }) => ({ ...f, movable: f.curves.length > 0, rays: Math.max(...per.values()), angles: [...per.entries()].filter(([, n]) => n >= least).map(([a]) => Number(a)), eyes: [...e].sort() }))
    .filter((f) => f.rays >= least)
    .sort((a, b) => b.rays - a.rays);
  return { clear: locks.length === 0, locks, views, rays };
}

/**
 * Move the locks the eye check flags clear of the eyes: each one's anchors at eye height (the eye whites' height,
 * `pad` more above and below, tapering to nothing over `fall`; never a curve's root) out to the side and back, `step`
 * further each round while the lock still meets an eye, at most `most`. A lock that going back doesn't help after three
 * steps goes forward instead. `keepOut(p)` keeps a moved anchor outside the head (the page's, from the head field: the
 * field's surface at an eye is the eye white, so a lock moved back can't sink into the eyeball and read as clear). Locks
 * the moves uncover (behind a lock that hid them) join in. The document isn't changed.
 * @param {object} doc
 * @param {{ eyes: object, convert: (doc: object) => any[], keepOut?: (p: number[]) => number[], check?: object, step?: number, most?: number, pad?: number, fall?: number }} o
 *   convert: the converted hair of a document (convertDocument with the page's head).
 * @returns {{ moves: Array<[string, number[]]>, before: object, after: object, cleared: boolean, locks: Array<{ key: string, name: string, out: number, way: number }>, unmovable: object[] }}
 *   moves: [anchor id, position] for the editor's setAnchors; locks: how far each moved (m) and which way (−1 back, +1 forward).
 */
export function clearEyes(doc, { eyes, convert, keepOut = (p) => p, check = {}, step = EYE_CLEAR.step, most = EYE_CLEAR.most, pad = EYE_CLEAR.pad, fall = EYE_CLEAR.fall } = {}) {
  const before = eyeCheck(doc, convert(doc), eyes, check);
  const unmovable = before.locks.filter((l) => !l.movable);
  if (before.clear || !before.locks.some((l) => l.movable)) return { moves: [], before, after: before, cleared: before.clear, locks: [], unmovable };
  let ylo = Infinity, yhi = -Infinity;
  for (let o = 1; o < eyes.white.length; o += 3) { ylo = Math.min(ylo, eyes.white[o]); yhi = Math.max(yhi, eyes.white[o]); }
  const weight = (y) => {
    const off = y < ylo - pad ? ylo - pad - y : y > yhi + pad ? y - yhi - pad : 0;
    return off >= fall ? 0 : 0.5 * (1 + Math.cos((Math.PI * off) / fall));
  };
  const states = new Map();
  const join = (lock) => {
    if (!lock.movable || states.has(lock.key)) return;
    const anchors = new Set();
    for (const id of lock.curves) (getCurve(doc, id)?.anchors || []).slice(1).forEach((a) => anchors.add(a));
    states.set(lock.key, { lock, anchors: [...anchors], side: lock.eyes.includes('left') && !lock.eyes.includes('right') ? 1 : lock.eyes.includes('right') && !lock.eyes.includes('left') ? -1 : 0, out: 0, way: -1, flipped: false, start: lock.rays, active: true, done: false });
  };
  before.locks.forEach(join);
  let after = before, work = doc, set = new Map();
  for (let round = 0; round < Math.ceil(most / step) * 2 + 2; round++) {
    const moving = [...states.values()].filter((s) => s.active);
    if (!moving.length) break;
    for (const s of moving) s.out += step;
    // each anchor's move: from the lock that moves it furthest
    set = new Map();
    for (const s of states.values()) {
      if (!s.out) continue;
      for (const a of s.anchors) {
        const p = doc.anchors[a];
        if (!p) continue;
        const w = weight(p[1]) * s.out;
        if (!w || (set.get(a)?.w ?? 0) >= w) continue;
        const sx = Math.abs(p[0]) > 0.003 ? Math.sign(p[0]) : s.side || 1;
        set.set(a, { w, p: keepOut([p[0] + sx * w, p[1], p[2] + s.way * w]) });
      }
    }
    work = structuredClone(doc);
    for (const [a, { p }] of set) work.anchors[a] = p;
    followEnds(work);
    after = eyeCheck(work, convert(work), eyes, check);
    const now = new Map(after.locks.map((l) => [l.key, l]));
    for (const s of states.values()) {
      if (!s.active) { if (now.has(s.lock.key) && s.out < most) s.active = true; continue; } // pulled back in by a neighbour
      const n = now.get(s.lock.key)?.rays ?? 0;
      if (!n) { s.active = false; s.done = true; continue; }
      if (!s.flipped && s.way < 0 && s.out >= 3 * step - 1e-9 && n >= s.start) { s.way = 1; s.out = 0; s.flipped = true; continue; }
      if (s.out >= most) s.active = false;
    }
    after.locks.forEach(join); // uncovered, or moved into the socket by a shared anchor
    if (after.clear) break;
  }
  const moves = [...set].map(([a, { p }]) => [a, p]);
  return { moves, before, after, cleared: after.clear, locks: [...states.values()].filter((s) => s.out).map((s) => ({ key: s.lock.key, name: s.lock.name, out: s.out, way: s.way })), unmovable: after.locks.filter((l) => !l.movable) };
}
