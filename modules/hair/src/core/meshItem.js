// Locks turned into editable meshes (PRD H2-29): a profile or flat lock's converted mesh kept in the document as a mesh
// of its own, shaped vertex by vertex with the brushes, with the lock it came from kept inside it to go back to.
//
// A mesh item (`doc.meshes`, left out when there are none):
//   { id, group, name, from: 'tube' | 'ribbon', rows, cols,
//     pos: [[x, y, z]…], faces: [[i, j, k(, l)]…],      the lock's converted mesh, welded as conversion welds it
//     vrow: [r…], vcol: [j…], vu?: [u…], split?: r,       each vertex's loop (row) and place round it, for the rig;
//                                                          a split flat lock's u and first split row (B9)
//     cent: [[x, y, z]…], base: [[x, y, z]…], radius,     the chain's line and the rows' means when it was made, and the
//                                                          chain's half width: a row moved by the brushes moves its
//                                                          point of the line with it
//     card?, solo?, swing?, hold?,                         a hair card's U (H2-18), a mesh budget of its own (H2-22),
//                                                          the bone controls (H2-26)
//     lock: { anchors, curves, tubes | ribbons, shared? } | null }  the lock as it was, to go back to (null: none, as a
//                                                          baked mirror's copy); shared: its root, when other curves
//                                                          kept it, taken again on the way back if it is still there
// Made from a lock, it is the very mesh conversion made of it: its vertices, faces, rows and chain are the same, so
// the item exported doesn't change until it is brushed (its vertices only go later in the group's list).
// Locks that share anchors past their root with other curves (a fork, a weld), that guides cross, loops, braids and
// flat locks started between two anchors are not turned: going back could not put them as they were.
import { getGroup, getCurve, ribbonOfCurve, tubeOfCurve, newId } from './document.js';
import { convOf, weld } from './convert.js';
import { tubeMesh } from './tube.js';
import { ribbonMesh } from './ribbon.js';
import { sampleCurves, SPEC_HEAD, SAMPLES_PER_SPAN } from './wall.js';

// total: about 125 characters a vertex in each undo snapshot (history.js), so 24 000 is some 3 MB a step
export const MESH_LIMITS = Object.freeze({ meshes: 200, vertices: 8000, total: 24000 });
export const getMesh = (doc, id) => (doc.meshes || []).find((m) => m.id === id) || null;
// a mesh vertex as the brushes address it, beside the anchors
export const vertexKey = (meshId, i) => `m:${meshId}:${i}`;
const parseKey = (k) => { const m = /^m:([^:]+):(\d+)$/.exec(k); return m ? [m[1], +m[2]] : null; };
const round = (v) => Math.round(v * 1e6) / 1e6; // a brushed vertex to a micrometre, so undo snapshots stay small

/** Why a curve's lock can't become a mesh, or '' when it can. */
export function meshWhy(doc, curveId) {
  const c = getCurve(doc, curveId);
  if (!c) return 'No such curve';
  const tube = tubeOfCurve(doc, curveId), rib = ribbonOfCurve(doc, curveId);
  if (!tube && !rib) return doc.walls.some((w) => w.a === curveId || w.b === curveId) ? 'Walled locks can\'t be made into a mesh yet: only profile and flat locks' : 'Not a lock: give the curve a profile or make it a flat lock first';
  if (c.closed) return 'A loop can\'t be made into a mesh';
  if (tube?.braid) return 'A braid can\'t be made into a mesh';
  if (rib?.ends) return 'A flat lock started between two anchors can\'t be made into a mesh';
  // its root may be shared (a lock rooted on the crown's anchor, or beside another at one root): it stays for the others
  if (doc.curves.some((o) => o.id !== c.id && o.anchors.some((a) => a !== c.anchors[0] && c.anchors.includes(a)))) return 'It shares anchors with another curve past its root (a fork or a weld)';
  if ((doc.guides || []).some((g) => g.hits.some((h) => h.curve === c.id))) return 'A guide crosses it: take the guide away first';
  // a flat lock started between two of its anchors would lose them (its root stays only when other curves share it)
  const stays = (a) => a === c.anchors[0] && doc.curves.some((o) => o.id !== c.id && o.anchors.includes(a));
  if ((doc.ribbons || []).some((r) => r.curve !== c.id && r.ends?.some((a) => c.anchors.includes(a) && !stays(a)))) return 'Another flat lock starts between its anchors';
  return '';
}

// the lock's converted mesh, exactly as convertDocument makes it (before and after its weld)
function lockMesh(doc, curveId, { head, samples }) {
  const c = getCurve(doc, curveId), tube = tubeOfCurve(doc, curveId), rib = ribbonOfCurve(doc, curveId);
  const item = tube || rib, conv = convOf(getGroup(doc, item.group));
  const m = tube
    ? tubeMesh(tube, samples.get(c.id), { conv, center: head.center, closed: false })
    : ribbonMesh(rib, samples.get(c.id), c.anchors, { conv, per: SAMPLES_PER_SPAN, center: head.center, ends: null });
  if (!m) return null;
  const eps = tube?.seg ? 1e-6 : conv.step * 0.04;
  return { m, item, tube, rib, eps };
}

/**
 * Turn the lock on `curveId` into a mesh item: the lock goes, kept inside the mesh. → the mesh, or { error } with the
 * document unchanged.
 */
export function makeMesh(doc, curveId, { head = SPEC_HEAD, samples = sampleCurves(doc) } = {}) {
  const why = meshWhy(doc, curveId);
  if (why) return { error: why };
  const got = lockMesh(doc, curveId, { head, samples });
  if (!got) return { error: 'The lock has no mesh to keep (too short?)' };
  const { m, item, tube, rib, eps } = got;
  const split = m.vrow ? m.splitFrom : null;
  // each vertex's row, column and u before the weld; a welded vertex takes its first's (as the rig's merge does)
  const at = m.pos.map((_, v) => (m.vrow ? { r: m.vrow[v], j: 0, u: m.vu[v] } : { r: Math.floor(v / m.cols), j: v % m.cols }));
  const w = weld(m.pos, m.faces, eps, at, (l) => l[0]);
  if (w.pos.length > MESH_LIMITS.vertices) return { error: `Too many vertices for a mesh (${w.pos.length}; at most ${MESH_LIMITS.vertices})` };
  const total = (doc.meshes || []).reduce((s, x) => s + x.pos.length, 0) + w.pos.length;
  if (total > MESH_LIMITS.total || (doc.meshes || []).length >= MESH_LIMITS.meshes) return { error: 'The hairstyle has as many mesh vertices as it may' };
  // the chain's half width, as the rig works it out from the mesh before its weld (the tip row left out)
  let rs = 0, rn = 0;
  m.pos.forEach((p, v) => { const r = at[v].r; if (r < m.rows - 1) { rs += dist(p, m.cent[r]); rn++; } });
  const pos = w.pos; // exact, so the item doesn't change (brushed vertices are rounded: setMeshVertices)
  const c = getCurve(doc, curveId);
  const shared = doc.curves.some((o) => o.id !== c.id && o.anchors.includes(c.anchors[0]));
  const mesh = {
    id: newId(doc, 'm'), group: item.group, name: meshName(doc, item.name), from: tube ? 'tube' : 'ribbon',
    rows: m.rows, cols: m.cols, pos, faces: w.faces,
    vrow: w.attrs.map((a) => a.r), vcol: w.attrs.map((a) => a.j),
    ...(m.vrow ? { vu: w.attrs.map((a) => a.u), split } : {}),
    cent: m.cent.map((p) => p.slice()), base: rowMeans(pos, w.attrs.map((a) => a.r), m.rows), radius: rn ? rs / rn : 0.01,
    ...(tube?.card ? { card: true } : {}), ...(tube?.seg ? { solo: true } : {}),
    ...(c.swing ? { swing: c.swing } : {}), ...(c.hold !== undefined ? { hold: c.hold } : {}),
    lock: {
      anchors: Object.fromEntries(c.anchors.map((a) => [a, doc.anchors[a].slice()])),
      ...(shared ? { shared: [c.anchors[0]] } : {}),
      curves: [structuredClone(c)],
      ...(tube ? { tubes: [structuredClone(tube)] } : { ribbons: [structuredClone(rib)] }),
    },
  };
  // the lock goes (a root other curves share stays theirs)
  for (const a of c.anchors) if (!(shared && a === c.anchors[0])) delete doc.anchors[a];
  doc.curves = doc.curves.filter((x) => x.id !== c.id);
  if (tube) doc.tubes = doc.tubes.filter((x) => x.id !== tube.id);
  else doc.ribbons = doc.ribbons.filter((x) => x.id !== rib.id);
  (doc.meshes ||= []).push(mesh);
  return mesh;
}

// "<lock> mesh", or "<lock> mesh 2"… when that is taken
function meshName(doc, lockName) {
  const base = `${lockName} mesh`.slice(0, 70), taken = new Set((doc.meshes || []).map((k) => k.name));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
}

/** Why a mesh can't go back to its lock, or ''. */
export function lockWhy(doc, meshId) {
  const k = getMesh(doc, meshId);
  if (!k) return 'No such mesh';
  if (!k.lock) return 'It has no lock to go back to (a mirror\'s copy)';
  if (!getGroup(doc, k.group)) return 'Its group is gone';
  return '';
}

/**
 * Put the lock back in place of the mesh (the brushing done on the mesh is lost), in the mesh's group, with fresh ids.
 * → { curve } (the restored curve's id) or { error }
 */
export function backToLock(doc, meshId) {
  const why = lockWhy(doc, meshId);
  if (why) return { error: why };
  const k = getMesh(doc, meshId), L = k.lock;
  // a shared root still there is taken again; every other anchor comes back new
  const keep = new Set((L.shared || []).filter((a) => doc.anchors[a]));
  const amap = new Map(Object.keys(L.anchors).map((a) => [a, keep.has(a) ? a : newId(doc, 'a')]));
  for (const [a, p] of Object.entries(L.anchors)) if (!keep.has(a)) doc.anchors[amap.get(a)] = p.slice();
  const c0 = L.curves[0], cid = newId(doc, 'c');
  doc.curves.push({ ...structuredClone(c0), id: cid, group: k.group, anchors: c0.anchors.map((a) => amap.get(a)), ...(k.swing ? { swing: k.swing } : {}), ...(k.hold !== undefined ? { hold: k.hold } : {}) });
  const c = doc.curves[doc.curves.length - 1];
  if (!k.swing) delete c.swing;
  if (k.hold === undefined) delete c.hold;
  if (L.tubes) (doc.tubes ||= []).push({ ...structuredClone(L.tubes[0]), id: newId(doc, 't'), group: k.group, curve: cid });
  else {
    const r = structuredClone(L.ribbons[0]);
    // a flat lock's per-anchor settings are keyed by anchor
    const kk = Object.fromEntries(Object.entries(r.k || {}).map(([a, v]) => [amap.get(a) || a, v]));
    (doc.ribbons ||= []).push({ ...r, id: newId(doc, 'r'), group: k.group, curve: cid, k: kk });
  }
  doc.meshes = doc.meshes.filter((x) => x.id !== meshId);
  if (!doc.meshes.length) delete doc.meshes;
  return { curve: cid };
}

/** Each row's mean point. */
export function rowMeans(pos, vrow, rows) {
  const s = Array.from({ length: rows }, () => [0, 0, 0, 0]);
  pos.forEach((p, v) => { const t = s[vrow[v]]; t[0] += p[0]; t[1] += p[1]; t[2] += p[2]; t[3]++; });
  return s.map((t) => (t[3] ? [t[0] / t[3], t[1] / t[3], t[2] / t[3]] : [0, 0, 0]));
}

/**
 * The chain's line and half width for a mesh now: as it was made while no row has moved; else each point of the line
 * moved with its row's mean, and the half width measured again from the vertices (the tip row left out).
 */
export function meshSpine(k) {
  const mean = rowMeans(k.pos, k.vrow, k.rows);
  const moved = mean.some((p, r) => p[0] !== k.base[r][0] || p[1] !== k.base[r][1] || p[2] !== k.base[r][2]);
  if (!moved) return { cent: k.cent, radius: k.radius };
  const cent = k.cent.map((c, r) => [c[0] + mean[r][0] - k.base[r][0], c[1] + mean[r][1] - k.base[r][1], c[2] + mean[r][2] - k.base[r][2]]);
  let rs = 0, rn = 0;
  k.pos.forEach((p, v) => { const r = k.vrow[v]; if (r < k.rows - 1) { rs += dist(p, cent[r]); rn++; } });
  return { cent, radius: rn ? rs / rn : k.radius };
}

// ---- the brushes on mesh vertices (sculpt.js works on anchors: these give it the vertices as anchors too) ----

/**
 * A view of the document the brushes can work on: `anchors` answers a mesh vertex's key with its position, and
 * `curves` is the document's. → { anchors, curves }
 */
export function brushDoc(doc) {
  return {
    curves: doc.curves,
    anchors: new Proxy(doc.anchors, {
      get(t, key) {
        if (typeof key === 'string' && key.startsWith('m:')) { const at = parseKey(key); return at ? getMesh(doc, at[0])?.pos[at[1]] : undefined; }
        return t[key];
      },
    }),
  };
}

/** The mesh vertices a brush may touch: those of `meshIds` (every mesh's when null), without the root row when `holdRoots`. */
export function meshBrushable(doc, { meshIds = null, holdRoots = true } = {}) {
  const out = new Set();
  for (const k of doc.meshes || []) {
    if (meshIds && !meshIds.includes(k.id)) continue;
    k.pos.forEach((_, i) => { if (!(holdRoots && k.vrow[i] === 0)) out.add(vertexKey(k.id, i)); });
  }
  return out;
}

/** Each mesh vertex's neighbours along the faces' edges (the root row's left out: it stays), for smoothing. */
export function meshNeighbours(doc, nb = new Map()) {
  for (const k of doc.meshes || []) {
    for (const f of k.faces) f.forEach((a, q) => {
      const b = f[(q + 1) % f.length];
      for (const [x, y] of [[a, b], [b, a]]) {
        if (k.vrow[x] === 0) continue;
        const key = vertexKey(k.id, x);
        if (!nb.has(key)) nb.set(key, new Set());
        nb.get(key).add(vertexKey(k.id, y));
      }
    });
  }
  return nb;
}

/** Put brushed positions on the mesh vertices they name; → the entries that were for anchors (the rest). */
export function setMeshVertices(doc, positions) {
  const rest = [];
  for (const [key, p] of positions) {
    const at = typeof key === 'string' && key.startsWith('m:') ? parseKey(key) : null;
    if (!at) { rest.push([key, p]); continue; }
    const k = getMesh(doc, at[0]);
    if (k && k.pos[at[1]]) k.pos[at[1]] = p.map(round);
  }
  return rest;
}

/** A mirror's copy of a mesh (bakeMirror): reflected across x = 0, its faces turned, without a lock to go back to. */
export function mirrorMesh(k, id, group, name) {
  const fx = (p) => [-p[0], p[1], p[2]];
  return { ...structuredClone(k), id, group, name, pos: k.pos.map(fx), faces: k.faces.map((f) => f.slice().reverse()), cent: k.cent.map(fx), base: k.base.map(fx), lock: null };
}

/** Problems with a document's meshes (validateDocument): [[path, message]…]. */
export function meshProblems(doc, groups, far = 2) {
  const out = [], err = (p, m) => out.push([p, m]);
  if (doc.meshes === undefined) return out;
  if (!Array.isArray(doc.meshes)) return [['meshes', 'is not a list']];
  if (doc.meshes.length > MESH_LIMITS.meshes) err('meshes', `more than ${MESH_LIMITS.meshes}`);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const pt = (p) => Array.isArray(p) && p.length === 3 && p.every((v) => num(v) && Math.abs(v) <= far); // far: LIMITS.coordinate
  const ints = (a, n, hi) => Array.isArray(a) && a.length === n && a.every((x) => Number.isInteger(x) && x >= 0 && x < hi);
  const ids = new Set();
  let total = 0;
  doc.meshes.forEach((k, i) => {
    const p = `meshes[${i}]`;
    if (!k || typeof k !== 'object' || typeof k.id !== 'string' || !k.id) return err(p, 'bad id');
    if (ids.has(k.id)) err(p, 'id used twice'); ids.add(k.id);
    if (!groups.has(k.group)) err(`${p}.group`, 'no such group');
    if (typeof k.name !== 'string' || k.name.length > 80) err(`${p}.name`, 'bad name');
    if (k.from !== 'tube' && k.from !== 'ribbon') err(`${p}.from`, 'is not tube or ribbon');
    if (!Number.isInteger(k.rows) || k.rows < 2 || k.rows > 10000) err(`${p}.rows`, 'is not 2 or more');
    if (!Number.isInteger(k.cols) || k.cols < 1 || k.cols > 1000) err(`${p}.cols`, 'is not 1 or more');
    if (!Array.isArray(k.pos) || !k.pos.length || k.pos.length > MESH_LIMITS.vertices || !k.pos.every(pt)) return err(`${p}.pos`, `is not 1–${MESH_LIMITS.vertices} points`);
    total += k.pos.length;
    const n = k.pos.length;
    if (!Array.isArray(k.faces) || !k.faces.length || !k.faces.every((f) => Array.isArray(f) && (f.length === 3 || f.length === 4) && f.every((x) => Number.isInteger(x) && x >= 0 && x < n))) err(`${p}.faces`, 'bad faces');
    if (!ints(k.vrow, n, k.rows)) err(`${p}.vrow`, 'is not a row for each vertex');
    if (!ints(k.vcol, n, Math.max(1, k.cols))) err(`${p}.vcol`, 'is not a column for each vertex');
    if (k.vu !== undefined && !(Array.isArray(k.vu) && k.vu.length === n && k.vu.every(num))) err(`${p}.vu`, 'is not a number for each vertex');
    if (k.split !== undefined && k.split !== null && !(Number.isInteger(k.split) && k.split >= 0 && k.split <= k.rows)) err(`${p}.split`, 'is not a row');
    for (const key of ['cent', 'base']) if (!Array.isArray(k[key]) || k[key].length !== k.rows || !k[key].every(pt)) err(`${p}.${key}`, 'is not a point for each row');
    if (!num(k.radius) || k.radius < 0 || k.radius > 1) err(`${p}.radius`, 'is not 0–1');
    for (const key of ['card', 'solo']) if (k[key] !== undefined && typeof k[key] !== 'boolean') err(`${p}.${key}`, 'is not true or false');
    if (k.swing !== undefined && !['free', 'stiff', 'fixed'].includes(k.swing)) err(`${p}.swing`, 'is not free, stiff or fixed');
    if (k.hold !== undefined && (!num(k.hold) || k.hold < 0 || k.hold > 0.9)) err(`${p}.hold`, 'is not 0–0.9');
    if (k.lock !== null && k.lock !== undefined) {
      const L = k.lock;
      const ok = L && typeof L === 'object' && L.anchors && typeof L.anchors === 'object' && Object.values(L.anchors).every(pt)
        && Array.isArray(L.curves) && L.curves.length === 1 && Array.isArray(L.curves[0]?.anchors) && L.curves[0].anchors.every((a) => L.anchors[a])
        && ((Array.isArray(L.tubes) && L.tubes.length === 1) || (Array.isArray(L.ribbons) && L.ribbons.length === 1))
        && (L.shared === undefined || (Array.isArray(L.shared) && L.shared.every((a) => L.anchors[a])));
      if (!ok) err(`${p}.lock`, 'is not a lock to go back to');
    }
  });
  if (total > MESH_LIMITS.total) err('meshes', `more than ${MESH_LIMITS.total} vertices in all`);
  return out;
}

function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
