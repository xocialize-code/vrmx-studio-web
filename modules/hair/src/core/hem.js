// Edge lines (gap plan B24): a hem along each free edge of an open sheet, so MToon's outline draws a line there too.
//
// MToon's outline is the hair pushed out along its normals and drawn from behind (B22). A closed lock gets it all round;
// an open sheet (a wall, a flat lock, a flat strand, the crown) has no back to show, so seen flat its edges get no line
// and a fringe of walls shows none along its tips. The hem is a closed bead, three sides round, 0.01 mm across, along
// each such edge: too thin to see itself, but closed, with normals pointing out from the edge, so the outline draws round
// it a line as wide as everywhere else. Its vertices carry the edge's own skin weights and texture coordinates, so it
// moves with the edge and needs no material of its own. Measured on the sample before it was built (B24).
//
// Not every open edge is a free edge. Left out:
//   - a lock's root, and the crown's and a scalp cover's rims: both ends at the root (texture v 0), on the head or
//     under the hair, where a line would draw the seam;
//   - an edge with another open edge within 0.5 mm (two sheets meeting, not welded): a seam, not an edge;
//   - a slit or a small hole: a run of what's left whose two ends meet again within 1 mm and that is shorter than 40 mm,
//     where two sheets part along a seam and meet again (a line there showed as a stray tick, B24) or the weld left a
//     hole in a sheet.
// `keep(a, b)` (optional) names edges that stay whatever their neighbours: a split flat lock's points (B9), whose notch
// sides start closer together than a seam and whose narrow points can be shorter than a slit.
// Ours: plain maths, no three.js.

const SEAM = 0.0005; // m: another open edge this near is the other side of a seam
const SLIT_MOUTH = 0.001; // m: a run of free edges whose ends meet again this near…
const SLIT_LENGTH = 0.04; // m: …and shorter than this along it, is a slit or a hole, not a sheet's outline
const ROOT_V = 1e-6; // texture v at a lock's root (rig.js: along ÷ length)
export const HEM_RADIUS = 0.00001; // m: the bead's radius, 0.01 mm

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const unit = (v) => { const l = len(v); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The distance from p to the segment a–b. */
function toSegment(p, a, b) {
  const ab = sub(b, a), ap = sub(p, a), L = dot(ab, ab);
  const t = L > 1e-18 ? Math.min(1, Math.max(0, dot(ap, ab) / L)) : 0;
  return len(sub(p, [a[0] + t * ab[0], a[1] + t * ab[1], a[2] + t * ab[2]]));
}

/**
 * A mesh's open edges (used by one face), each as its face winds it: [[a, b]…]. `faces`: polygons of vertex indices.
 */
export function openEdges(faces) {
  const count = new Map(), order = [];
  const key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (const f of faces) for (let k = 0; k < f.length; k++) {
    const a = f[k], b = f[(k + 1) % f.length], q = key(a, b);
    if (!count.has(q)) order.push([a, b]);
    count.set(q, (count.get(q) || 0) + 1);
  }
  return order.filter(([a, b]) => count.get(key(a, b)) === 1);
}

/**
 * The free edges of a mesh: its open edges less roots, seams, slits and holes (above). `pos`: [[x, y, z]…]; `vOf(i)`: a
 * vertex's texture v. → { edges: [[a, b]…], left: { root, seam, slit } } (how many of each were left out)
 */
export function freeEdges(pos, faces, vOf, { keep = null } = {}) {
  const open = openEdges(faces);
  const left = { root: 0, seam: 0, slit: 0 };
  const kept = [];
  open.forEach(([a, b], i) => {
    if (vOf(a) <= ROOT_V && vOf(b) <= ROOT_V) { left.root++; return; }
    if (keep && keep(a, b)) { kept.push([a, b]); return; }
    const m = [(pos[a][0] + pos[b][0]) / 2, (pos[a][1] + pos[b][1]) / 2, (pos[a][2] + pos[b][2]) / 2];
    const seam = open.some(([c, d], j) => {
      if (j === i || c === a || c === b || d === a || d === b) return false;
      const lo = [0, 1, 2].map((q) => Math.min(pos[c][q], pos[d][q]) - SEAM), hi = [0, 1, 2].map((q) => Math.max(pos[c][q], pos[d][q]) + SEAM);
      if (m.some((v, q) => v < lo[q] || v > hi[q])) return false;
      return toSegment(m, pos[c], pos[d]) < SEAM;
    });
    if (seam) { left.seam++; return; }
    kept.push([a, b]);
  });
  // slits and holes: the runs of what's left (edges joined end to end) whose two ends meet again within 1 mm, short
  const at = new Map();
  kept.forEach(([a, b], i) => { for (const v of [a, b]) { if (!at.has(v)) at.set(v, []); at.get(v).push(i); } });
  const seen = new Set(), edges = [];
  kept.forEach((_, start) => {
    if (seen.has(start)) return;
    // gather the run: from the start edge both ways, while a vertex joins exactly two of the edges left
    const run = [start], ends = [];
    seen.add(start);
    for (const from of kept[start]) {
      let v = from, i = start;
      for (;;) {
        const there = at.get(v);
        const j = there.length === 2 ? there.find((x) => x !== i) : null;
        if (j == null || seen.has(j)) { ends.push(v); break; }
        seen.add(j); run.push(j); i = j;
        v = kept[j][0] === v ? kept[j][1] : kept[j][0];
      }
    }
    let length = 0;
    for (const i of run) length += len(sub(pos[kept[i][1]], pos[kept[i][0]]));
    if (length < SLIT_LENGTH && len(sub(pos[ends[0]], pos[ends[1]])) < SLIT_MOUTH && !(keep && run.some((i) => keep(...kept[i])))) { left.slit += run.length; return; }
    for (const i of run) edges.push(kept[i]);
  });
  return { edges, left };
}

/**
 * The hem along `edges` (from freeEdges, as their faces wind them): a ring of three vertices round each edge vertex,
 * at `radius` out from it across the edge, the rings joined edge by edge (two triangles per side, wound outwards).
 * `normals`: the mesh's vertex normals, [[x, y, z]…] (the ring's first vertex lies that way). → { rings: [[vertex,
 * [[x, y, z] position, [x, y, z] normal]×3]…], tris: [[ring vertex index, k]…] } — the caller adds the ring vertices
 * (copying each edge vertex's skin and texture coordinates) and maps (vertex, k) to their new indices.
 */
export function hemRings(pos, normals, edges, radius = HEM_RADIUS) {
  // each edge vertex's direction along the edge: the sum of its hemmed edges' directions, as they wind
  const along = new Map();
  for (const [a, b] of edges) {
    const d = unit(sub(pos[b], pos[a]));
    if (!d) continue;
    for (const v of [a, b]) { const t = along.get(v) || [0, 0, 0]; along.set(v, [t[0] + d[0], t[1] + d[1], t[2] + d[2]]); }
  }
  const rings = new Map();
  for (const [v, t0] of along) {
    const T = unit(t0) || [0, 1, 0];
    // the normal made square to the edge; failing that (the normal along the edge), any direction square to it
    let n = normals[v] || [0, 0, 1];
    n = unit(sub(n, T.map((x) => x * dot(n, T)))) || unit(cross(T, Math.abs(T[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const B = cross(T, n); // with n: turning from B towards n goes round T clockwise, so the sides below wind outwards
    const ring = [];
    for (let k = 0; k < 3; k++) {
      const ang = Math.PI / 2 + (k * 2 * Math.PI) / 3;
      const d = [0, 1, 2].map((q) => Math.cos(ang) * B[q] + Math.sin(ang) * n[q]);
      ring.push([[pos[v][0] + radius * d[0], pos[v][1] + radius * d[1], pos[v][2] + radius * d[2]], d]);
    }
    rings.set(v, ring);
  }
  const tris = [];
  for (const [a, b] of edges) {
    if (!rings.has(a) || !rings.has(b)) continue;
    for (let k = 0; k < 3; k++) {
      const k2 = (k + 1) % 3;
      tris.push([a, k], [b, k], [b, k2], [a, k], [b, k2], [a, k2]);
    }
  }
  return { rings: [...rings], tris };
}
