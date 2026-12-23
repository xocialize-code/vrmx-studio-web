// A straight cut across a group's locks (gap plan: the hem cut): one clean line where the locks' own tips are ragged, as a
// blunt fringe or a bob is cut. HairDeck's hair has pointed, uneven tips however blunt its picture was, and blunting the
// locks one by one (tips.js) still leaves each ending where it did.
//
// A setting of the group, not an edit: the curves stay whole, so a lock is shaped as before and the cut moves with a
// slider or comes off again. It is made on the converted mesh, last of all (convert.js), so Mesh mode, Try On, the eye
// check and the item all have it, and a group without one converts exactly as before.
//
//   group.cut = { y, back, side }   y: the line's height at the middle of the head (head-bone space, metres);
//                                   back: how it slopes front to back, degrees, positive higher at the back;
//                                   side: how it slopes side to side, degrees, positive higher at +x (the character's
//                                   left); in a mirrored group, higher towards both sides, so the middle hangs lowest
//
// - Each face is clipped at the line; a new vertex on an edge gets the edge's own skin weights and texture place there
//   (`mix`), so the hair above the cut looks and moves as it did.
// - Where the cut goes through a closed lock its end is closed with a flat cap, on the cut's own vertices; an open sheet
//   (a wall, a flat lock) keeps an open edge.
// - What falls, falls: a tip that curls back up above the line has nothing left to hang from, and goes with the rest.
// - A scalp cover isn't hair hanging down, and is never cut.
// Not to be confused with hem.js, the thin bead along open edges that the outline draws. Ours: plain maths, no three.js.
import { clamp } from './vec.js';

export const CUT_DEFAULTS = Object.freeze({ back: 0, side: 0 });
export const CUT_SLOPE = 60; // degrees: the steepest slope either way
const ON = 1e-6; // m: a vertex this near the line is on it

/** Why a group's cut can't be used, as [path, message] pairs; none when it can. `far`: the farthest height, metres. */
export function cutProblems(cut, far = 2) {
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!cut || typeof cut !== 'object' || Array.isArray(cut)) return [['', 'is not an object']];
  const out = [];
  if (!num(cut.y) || Math.abs(cut.y) > far) out.push(['.y', `is not a height within ${far} m of the head`]);
  for (const k of ['back', 'side']) if (cut[k] !== undefined && !(num(cut[k]) && Math.abs(cut[k]) <= CUT_SLOPE)) out.push([`.${k}`, `is not an angle from −${CUT_SLOPE} to ${CUT_SLOPE}`]);
  return out;
}

const slope = (deg) => Math.tan((clamp(deg || 0, -CUT_SLOPE, CUT_SLOPE) * Math.PI) / 180);

/** The cut's height over a place: → (x, z) => y. `sym`: a mirrored group's, the same on both sides of the middle. */
export function cutLine(cut, sym = false) {
  const b = slope(cut.back), s = slope(cut.side);
  return (x, z) => cut.y - z * b + (sym ? Math.abs(x) : x) * s; // the front is +z
}

/** The mirror image of a cut, for a mirror made real (bakeMirror) and for the half it leaves behind. */
export const mirrorCut = (cut) => ({ ...cut, side: -(cut.side || 0) || 0 });

// the curves of a group as lines of points, and its mesh items' vertices
function linesOf(doc, groupId, samples) {
  const curves = doc.curves.filter((c) => c.group === groupId).map((c) => samples.get(c.id)).filter((l) => l?.length >= 2);
  return [...curves, ...(doc.meshes || []).filter((k) => k.group === groupId).map((k) => k.pos)];
}

/**
 * How far a group's cut goes: → { count: its curves (and meshes), reached: how many the line cuts, gone: how many start
 * under it, so go whole, low, high: the heights they span, box: [x0, x1, z0, z1] around them }
 */
export function cutReach(doc, group, samples) {
  const lines = linesOf(doc, group.id, samples), at = group.cut ? cutLine(group.cut, !!group.sym) : null;
  if (!lines.length) return { count: 0, reached: 0, gone: 0, low: 0, high: 0, box: [0, 0, 0, 0] };
  const under = (p) => p[1] < at(p[0], p[2]) - ON;
  let low = Infinity, high = -Infinity, reached = 0, gone = 0;
  const box = [Infinity, -Infinity, Infinity, -Infinity];
  for (const l of lines) {
    for (const [x, y, z] of l) {
      low = Math.min(low, y); high = Math.max(high, y);
      box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x); box[2] = Math.min(box[2], z); box[3] = Math.max(box[3], z);
    }
    if (at && under(l[0])) gone++; else if (at && l.some(under)) reached++;
  }
  return { count: lines.length, reached, gone, low, high, box };
}

/** The cut drawn over its group: the pairs of points of a grid lying on it, a little wider than the locks. */
export function cutGrid(cut, sym, [x0, x1, z0, z1], { pad = 0.015, lines = 4 } = {}) {
  const at = cutLine(cut, sym), r = Math.max(Math.abs(x0), Math.abs(x1));
  const [a, b, c, d] = [(sym ? -r : x0) - pad, (sym ? r : x1) + pad, z0 - pad, z1 + pad];
  const xs = Array.from({ length: lines + 1 }, (_, i) => a + ((b - a) * i) / lines), zs = Array.from({ length: lines + 1 }, (_, i) => c + ((d - c) * i) / lines);
  const p = (x, z) => [x, at(x, z), z], out = [];
  for (const z of zs) for (let i = 0; i < lines; i++) out.push([p(xs[i], z), p(xs[i + 1], z)]); // bent at the middle, a point of xs
  for (const x of xs) out.push([p(x, c), p(x, d)]);
  return out;
}

/**
 * A level cut to start from: at the highest of the long locks' ends, those within 3 cm of the longest, so they all end on
 * the line and lose little. Shorter locks (the ones framing the face, in a group with long sides) don't pull it up, nor
 * one or two stray long ones down. → { y, back, side } or null when the group has nothing to cut
 */
export function suggestCut(doc, groupId, samples) {
  const lows = linesOf(doc, groupId, samples).map((l) => Math.min(...l.map((p) => p[1]))).sort((a, b) => a - b);
  if (!lows.length) return null;
  const longest = lows[Math.floor(lows.length * 0.15)];
  return { y: Math.round(lows.filter((v) => v <= longest + 0.03).at(-1) * 1e4) / 1e4, ...CUT_DEFAULTS };
}

/**
 * Cut a mesh. `mesh`: { pos, faces, src (one per face), attrs? (one per vertex) }; `roots(i)`: whether a vertex is on a
 * lock's root (what is left without one has fallen off); `spare(src)`: a face that is never cut; `mix(a, b, t)`: the
 * attr `t` of the way from a to b.
 * → { pos, faces, src, attrs?, cut: { faces: clipped, caps: closed ends, fell: loose pieces gone } }
 */
export function cutMesh(mesh, cut, { sym = false, roots = () => true, spare = () => false, mix = (a) => a } = {}) {
  const line = cutLine(cut, sym);
  const above = (p) => { const d = p[1] - line(p[0], p[2]); return Math.abs(d) < ON ? 0 : d; };
  const pos = mesh.pos.slice(), attrs = mesh.attrs ? mesh.attrs.slice() : null;
  const d = pos.map(above);
  const stats = { faces: 0, caps: 0, fell: 0 };

  // ---- the faces above the line, clipped where they cross it -----------------------------------------------------
  const made = new Map(); // an edge (its two vertices) → the vertex where the line crosses it
  const crossing = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (made.has(key)) return made.get(key);
    const [i, j] = a < b ? [a, b] : [b, a], p = pos[i], q = pos[j];
    const go = (t) => p.map((v, k) => v + (q[k] - v) * t);
    let t = d[i] / (d[i] - d[j]);
    if (sym && cut.side && p[0] * q[0] < 0) { // the line bends at the middle: cross on the side it crosses
      const m = p[0] / (p[0] - q[0]), dm = above(go(m));
      t = dm === 0 ? m : dm > 0 === d[i] > 0 ? m + ((1 - m) * dm) / (dm - d[j]) : (m * d[i]) / (d[i] - dm);
    }
    const n = pos.length;
    pos.push(go(t)); d.push(0);
    if (attrs) attrs.push(mix(attrs[i], attrs[j], t));
    made.set(key, n);
    return n;
  };
  let faces = [], src = [];
  const put = (f, s) => { // no face has more than four corners (sources.js, the item's writer)
    for (let k = 1; k + 1 < f.length; k += 2) { faces.push(f[k + 2] === undefined ? [f[0], f[k], f[k + 1]] : [f[0], f[k], f[k + 1], f[k + 2]]); src.push(s); }
  };
  mesh.faces.forEach((f, fi) => {
    const s = mesh.src[fi];
    if (spare(s) || f.every((i) => d[i] >= 0)) { faces.push(f); src.push(s); return; }
    if (f.every((i) => d[i] <= 0)) return;
    const out = [];
    f.forEach((a, k) => {
      const b = f[(k + 1) % f.length];
      if (d[a] >= 0) out.push(a);
      if (d[a] * d[b] < 0) out.push(crossing(a, b));
    });
    if (out.length >= 3) { put(out, s); stats.faces++; }
  });

  // ---- what no longer hangs from a root --------------------------------------------------------------------------
  const up = Array.from(pos, (_, i) => i);
  const top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (const f of faces) for (let k = 1; k < f.length; k++) up[top(f[k])] = top(f[0]);
  const held = new Set(), touched = new Set();
  for (const f of faces) for (const i of f) { if (i < mesh.pos.length && roots(i)) held.add(top(i)); if (d[i] === 0) touched.add(top(i)); }
  const stays = faces.map((f) => { const t = top(f[0]); return held.has(t) || !touched.has(t); });
  stats.fell = [...touched].filter((t) => !held.has(t)).length;
  src = src.filter((_, i) => stays[i]);
  faces = faces.filter((_, i) => stays[i]);

  // ---- the cut ends, closed --------------------------------------------------------------------------------------
  const edges = new Map(); // an edge lying on the line → [a, b, its face's source], or null when two faces share it
  faces.forEach((f, fi) => {
    if (spare(src[fi])) return;
    f.forEach((a, k) => {
      const b = f[(k + 1) % f.length];
      if (d[a] !== 0 || d[b] !== 0) return;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, edges.has(key) ? null : [a, b, src[fi]]);
    });
  });
  for (const { loop, s } of loopsOf([...edges.values()].filter(Boolean))) {
    for (const t of fillLoop(loop, pos)) { faces.push(t); src.push(s); }
    stats.caps++;
  }

  // ---- the vertices still used, in their order -------------------------------------------------------------------
  const used = new Uint8Array(pos.length), to = new Int32Array(pos.length);
  for (const f of faces) for (const i of f) used[i] = 1;
  let n = 0;
  for (let i = 0; i < pos.length; i++) if (used[i]) to[i] = n++;
  return {
    pos: pos.filter((_, i) => used[i]), faces: faces.map((f) => f.map((i) => to[i])), src,
    ...(attrs ? { attrs: attrs.filter((_, i) => used[i]) } : {}), cut: stats,
  };
}

/**
 * The closed loops among some edges ([a, b, source]…), whichever way each runs: → [{ loop: [vertex…], s }]. Runs with a
 * loose end (an open sheet's cut edge) make none; where loops touch in a vertex each comes out on its own.
 */
export function loopsOf(edges) {
  const at = new Map();
  edges.forEach(([a, b], e) => { for (const v of [a, b]) { if (!at.has(v)) at.set(v, []); at.get(v).push(e); } });
  const gone = new Uint8Array(edges.length);
  const live = (v) => at.get(v).filter((e) => !gone[e]);
  const prune = (from) => { // take loose ends away, back to where the run joins something
    for (let v of from) for (let l = live(v); l.length === 1; l = live(v)) { gone[l[0]] = 1; const [a, b] = edges[l[0]]; v = a === v ? b : a; }
  };
  prune([...at.keys()]);
  const out = [];
  for (let e0 = 0; e0 < edges.length; e0++) {
    while (!gone[e0]) {
      const path = [edges[e0][0]], used = []; // walk until a vertex comes round again: the loop is from there on
      let loop = null;
      while (!loop) {
        const v = path[path.length - 1];
        const e = used.length ? live(v).find((x) => !used.includes(x)) : e0;
        if (e === undefined) break;
        used.push(e);
        const w = edges[e][0] === v ? edges[e][1] : edges[e][0], k = path.indexOf(w);
        if (k >= 0) loop = { verts: path.slice(k), edges: used.slice(k) }; else path.push(w);
      }
      if (!loop) { gone[e0] = 1; break; }
      for (const e of loop.edges) gone[e] = 1;
      if (loop.verts.length >= 3) out.push({ loop: loop.verts, s: edges[loop.edges[0]][2] });
      prune(loop.verts);
    }
  }
  return out;
}

/**
 * A loop filled with triangles facing down, by cutting off ears seen from above, the best-shaped first: a lock's cross-section
 * may be hollow on a side, where a fan would lie outside it. Always `n − 2` triangles, so the end is closed.
 */
export function fillLoop(loop, pos) {
  const P = (i) => [pos[i][0], pos[i][2]];
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const area = loop.reduce((s, i, k) => { const a = P(i), b = P(loop[(k + 1) % loop.length]); return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  const ring = area >= 0 ? loop.slice() : loop.slice().reverse(); // so that (x, z) runs the way that faces down
  const len2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  const out = [];
  while (ring.length > 3) {
    const n = ring.length;
    let best = -1, score = -Infinity;
    for (let k = 0; k < n; k++) {
      const ids = [ring[(k + n - 1) % n], ring[k], ring[(k + 1) % n]], [a, b, c] = ids.map(P);
      const t = turn(a, b, c);
      const shape = t / (len2(a, b) + len2(b, c) + len2(c, a) || 1);
      const clear = t > 0 && ring.every((i) => { if (ids.includes(i)) return true; const p = P(i); return turn(a, b, p) < 0 || turn(b, c, p) < 0 || turn(c, a, p) < 0; });
      const v = clear ? 1 + shape : shape; // with no clean ear (a loop crossing itself), the least bad one
      if (v > score) { score = v; best = k; }
    }
    const n1 = ring.length;
    out.push([ring[(best + n1 - 1) % n1], ring[best], ring[(best + 1) % n1]]);
    ring.splice(best, 1);
  }
  out.push(ring);
  return out;
}
