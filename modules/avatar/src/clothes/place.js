// Placing a worn item on Spec, written into the item (vrmxa-studio's importer gizmo, IMP-9, brought to the Avatar
// Editor): Move, Turn and Size, and Shape (a lattice: a box of points that bends the item, as the reference studio's
// lattice modifier does). Each change is a new revision of the same item (vrmx-core's updateItem, VRMX-W §3), so it
// goes everywhere the item goes, not only on this character; the character's own fine-tuning (fitting.adjust, VRMX-A
// §7.5) is a different thing and is left as it is.
//
// The item's vertices are moved in its model's space: a skinned mesh's bind space is Spec's rest, so that is where it
// sits on Spec; a mesh on a node (a pinned item) is moved in model space and put back under its node. Normals and morph
// deltas follow the change's own stretch (its Jacobian), so a turn turns them and a lattice bends them.
//
// A pair (shoes, gloves, socks: most of its weight on left and right bones, little in the middle) can be changed with
// each side on its own: each half moved, turned and sized about its own middle, the right half mirrored, so one change
// fixes both feet the same way (a move to the side moves them apart, a turn turns both toes out). Without it the item
// is one thing: sized about its middle, a pair of boots would also move apart.
//
// Shoes' lift (VRMX-W §7 fit.lift: how far they raise the figure) follows the soles: moved up 3 mm, they raise her 3 mm
// less.
//
// A garment made from a recipe is not changed in its model: the change is added to its recipe's placement and the
// garment made again (vrmx-core placedItem, VRMX-W W48), so it is still built again for every body. Changing its model
// left a recipe that no longer built it, and it was Spec-fit from then on.
import { parseGlb, buildGlb, readAccessor } from '@vrmxa-core/glb.js';
import { invert, multiply, parents, worldMatrix, transformPoint, IDENTITY } from '@vrmxa-core/math.js';
import { placeMatrix, cleanPlace, placeEdited } from '@vrmxa-core/import/onSpec.js';
import { readItem, writeItem, touchItem } from '@vrmxa-core/vrmxw.js';
import { isPlacedPair, placedItem, recipeOfItem } from '@vrmxa-core/outfit/index.js';

const r5 = (v) => Math.round(v * 1e5) / 1e5;
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

// ---- reading and writing floats ------------------------------------------------------------------------------------

function writeFloats(json, bin, ai, data) {
  const a = json.accessors[ai];
  const bv = json.bufferViews[a.bufferView];
  if (a.componentType !== 5126) throw new Error(`accessor ${ai} is not float, so it can't be moved here`);
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const nc = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const stride = bv.byteStride || nc * 4;
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < nc; c++) dv.setFloat32(off + i * stride + c * 4, data[i * nc + c], true);
  if (a.min && a.max) {
    const mn = Array(nc).fill(Infinity), mx = Array(nc).fill(-Infinity);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < nc; c++) { const v = Math.fround(data[i * nc + c]); if (v < mn[c]) mn[c] = v; if (v > mx[c]) mx[c] = v; }
    a.min = mn; a.max = mx;
  }
}

// ---- the item's meshes, each vertex with its side ------------------------------------------------------------------

const sideOfBone = (b) => (/^left/.test(b) ? 0 : /^right/.test(b) ? 1 : 2); // 0 left, 1 right, 2 middle

/**
 * The item's meshes as the change sees them: per mesh node, its primitives' positions in model space, and per vertex
 * its weight on the left, right and middle (from its skin's joints, each joint the humanoid bone it is, or is under).
 */
function meshesOf(json, bin, humanBones) {
  const nodes = json.nodes || [];
  const pOf = parents(nodes);
  const boneOfNode = new Map(Object.entries(humanBones || {}).map(([b, n]) => [n, b]));
  const sideOfNode = (n) => { for (let p = n; p != null; p = pOf.get(p)) if (boneOfNode.has(p)) return sideOfBone(boneOfNode.get(p)); return 2; };
  const out = [];
  for (const [i, n] of nodes.entries()) {
    if (n.mesh == null) continue;
    const skinned = n.skin != null;
    const world = skinned ? IDENTITY : worldMatrix(nodes, i, pOf);
    const nodeSide = skinned ? null : sideOfNode(i);
    const jointSides = skinned ? json.skins[n.skin].joints.map(sideOfNode) : null;
    for (const p of json.meshes[n.mesh].primitives || []) {
      if (p.attributes?.POSITION == null) continue;
      const local = readAccessor(json, bin, p.attributes.POSITION);
      const count = local.length / 3;
      const pos = new Float64Array(local.length);
      const sides = new Float32Array(count * 3);
      const J = skinned && p.attributes.JOINTS_0 != null ? readAccessor(json, bin, p.attributes.JOINTS_0) : null;
      const W = skinned && p.attributes.WEIGHTS_0 != null ? readAccessor(json, bin, p.attributes.WEIGHTS_0) : null;
      for (let v = 0; v < count; v++) {
        const q = transformPoint(world, [local[v * 3], local[v * 3 + 1], local[v * 3 + 2]]);
        pos[v * 3] = q[0]; pos[v * 3 + 1] = q[1]; pos[v * 3 + 2] = q[2];
        if (J && W) {
          let sum = 0;
          for (let k = 0; k < 4; k++) { const w = W[v * 4 + k]; if (!(w > 0)) continue; sides[v * 3 + jointSides[J[v * 4 + k]]] += w; sum += w; }
          if (sum > 0) for (let s = 0; s < 3; s++) sides[v * 3 + s] /= sum; else sides[v * 3 + 2] = 1;
        } else sides[v * 3 + (nodeSide ?? 2)] = 1;
      }
      out.push({ node: i, prim: p, world, pos, sides, count });
    }
  }
  return out;
}

function boxOf(meshes, pick = null) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let n = 0;
  for (const m of meshes) for (let v = 0; v < m.count; v++) {
    if (pick != null && m.sides[v * 3 + pick] < 0.5) continue;
    n++;
    for (let a = 0; a < 3; a++) { const x = m.pos[v * 3 + a]; if (x < lo[a]) lo[a] = x; if (x > hi[a]) hi[a] = x; }
  }
  if (!n) return null;
  return { min: lo.map(r5), max: hi.map(r5), centre: lo.map((x, a) => r5((x + hi[a]) / 2)), size: lo.map((x, a) => r5(hi[a] - x)), vertices: n };
}

/** How the item's vertices sit: { box, pair, left, right } (left and right: each half's box when it is a pair). */
function frameOf(meshes) {
  const box = boxOf(meshes);
  let total = 0;
  const share = [0, 0, 0];
  for (const m of meshes) for (let v = 0; v < m.count; v++) { total++; for (let s = 0; s < 3; s++) share[s] += m.sides[v * 3 + s]; }
  const f = total ? share.map((x) => x / total) : [0, 0, 1];
  const pair = f[0] > 0.2 && f[1] > 0.2 && f[2] < 0.2;
  return { box, pair, share: f.map((x) => Math.round(x * 1000) / 1000), left: pair ? boxOf(meshes, 0) : null, right: pair ? boxOf(meshes, 1) : null };
}

// ---- the changes ---------------------------------------------------------------------------------------------------

/** A place's mirror across the model's middle (x): the move's x and the turn about y and z change sign. */
const mirrored = (p) => ({ move: [-p.move[0], p.move[1], p.move[2]], turn: [p.turn[0], -p.turn[1], -p.turn[2]], size: p.size });

/**
 * The place as a function of a vertex: (position, its side weights) → new position. Each side on its own: the left
 * half about its own middle, the right half mirrored about its own, the middle about the whole item's.
 */
function placeFn(place, frame, eachSide) {
  const p = cleanPlace(place);
  if (!(eachSide && frame.pair)) {
    const M = placeMatrix(p, frame.box.centre);
    return (q) => transformPoint(M, q);
  }
  const Ms = [placeMatrix(p, frame.left.centre), placeMatrix(mirrored(p), frame.right.centre), placeMatrix(p, frame.box.centre)];
  return (q, w) => {
    const out = [0, 0, 0];
    for (let s = 0; s < 3; s++) {
      if (!(w[s] > 0)) continue;
      const t = transformPoint(Ms[s], q);
      for (let a = 0; a < 3; a++) out[a] += w[s] * t[a];
    }
    return out;
  };
}

const bern = (n, k, t) => { let c = 1; for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i; return c * t ** k * (1 - t) ** (n - k); };

/** A lattice's grid ([nx, ny, nz], each 2 … 6) and its offsets (metres, one [dx, dy, dz] per point, a then b then c). */
export function cleanShape(shape) {
  const grid = (Array.isArray(shape?.grid) ? shape.grid : [3, 3, 3]).slice(0, 3).map((n) => Math.min(6, Math.max(2, Math.round(+n || 3))));
  while (grid.length < 3) grid.push(3);
  const count = grid[0] * grid[1] * grid[2];
  const offsets = new Array(count * 3).fill(0);
  if (Array.isArray(shape?.offsets) && shape.offsets.length === count * 3) shape.offsets.forEach((v, k) => { offsets[k] = finite(v) ? Math.max(-0.2, Math.min(0.2, v)) : 0; });
  for (const pt of shape?.points || []) {
    // { at: [a, b, c], move: [dx, dy, dz] }: one point moved, the rest still
    const [a, b, c] = pt.at || [];
    if (![a, b, c].every((x, i) => Number.isInteger(x) && x >= 0 && x < grid[i])) throw new Error(`lattice point ${JSON.stringify(pt.at)} is not on a ${grid.join('×')} grid`);
    const k = ((a * grid[1] + b) * grid[2] + c) * 3;
    for (let i = 0; i < 3; i++) offsets[k + i] += finite(pt.move?.[i]) ? Math.max(-0.2, Math.min(0.2, pt.move[i])) : 0;
  }
  return { grid, offsets };
}

/** The lattice's displacement at q in a box (Bernstein, as the reference studio's lattice modifier), mirrored for the right half. */
function latticeAt(q, box, grid, offsets, mirror) {
  const [nx, ny, nz] = grid;
  const t = [0, 1, 2].map((a) => (box.size[a] > 1e-6 ? Math.min(1, Math.max(0, (q[a] - box.min[a]) / box.size[a])) : 0.5));
  if (mirror) t[0] = 1 - t[0]; // the right half's point a is the left half's nx − 1 − a, seen from the middle
  const bx = Array.from({ length: nx }, (_, a) => bern(nx - 1, a, t[0]));
  const by = Array.from({ length: ny }, (_, b) => bern(ny - 1, b, t[1]));
  const bz = Array.from({ length: nz }, (_, c) => bern(nz - 1, c, t[2]));
  const d = [0, 0, 0];
  for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) {
    const wab = bx[a] * by[b];
    if (!wab) continue;
    for (let c = 0; c < nz; c++) {
      const w = wab * bz[c];
      if (!w) continue;
      const k = ((a * ny + b) * nz + c) * 3;
      d[0] += w * offsets[k]; d[1] += w * offsets[k + 1]; d[2] += w * offsets[k + 2];
    }
  }
  if (mirror) d[0] = -d[0];
  return d;
}

/**
 * The lattice as a function of a vertex. Its box is the whole item's, or with each side on its own, each half's (the
 * right half mirrored, so one point moved on the left boot moves the same point of the right one).
 */
function shapeFn(shape, frame, eachSide) {
  const { grid, offsets } = cleanShape(shape);
  if (!(eachSide && frame.pair)) return (q) => { const d = latticeAt(q, frame.box, grid, offsets, false); return [q[0] + d[0], q[1] + d[1], q[2] + d[2]]; };
  return (q, w) => {
    const d = [0, 0, 0];
    const parts = [[frame.left, false, w[0]], [frame.right, true, w[1]], [frame.box, false, w[2]]];
    for (const [box, mirror, k] of parts) {
      if (!(k > 0)) continue;
      const e = latticeAt(q, box, grid, offsets, mirror);
      for (let a = 0; a < 3; a++) d[a] += k * e[a];
    }
    return [q[0] + d[0], q[1] + d[1], q[2] + d[2]];
  };
}

/**
 * The change as a function of a vertex, (q, [left, right, middle] weights) → q', for a live look at it before it is
 * written (the stage's gizmo): the same function the item is written with. `frame` is placeInfo's (box, pair, left,
 * right). null when the change moves nothing.
 */
export function changeFunction(change, frame, eachSide = undefined) {
  const sides = eachSide ?? frame.pair;
  if (change?.place) return placeEdited(change.place) ? placeFn(change.place, frame, sides) : null;
  if (change?.shape) { const s = cleanShape(change.shape); return s.offsets.some((v) => v !== 0) ? shapeFn(s, frame, sides) : null; }
  return null;
}

/** The lattice's points at rest, model space: [{ at: [a, b, c], position }] over the box it bends (each side: the left half's). */
export function latticePoints(frame, grid = [3, 3, 3], eachSide = undefined) {
  const box = (eachSide ?? frame.pair) && frame.pair ? frame.left : frame.box;
  const out = [];
  for (let a = 0; a < grid[0]; a++) for (let b = 0; b < grid[1]; b++) for (let c = 0; c < grid[2]; c++) {
    const t = [a / (grid[0] - 1), b / (grid[1] - 1), c / (grid[2] - 1)];
    out.push({ at: [a, b, c], position: t.map((x, i) => box.min[i] + box.size[i] * x) });
  }
  return out;
}

// a direction carried by the change at q: (J⁻ᵀ n for a normal, J d for a delta), J by central differences
function jacobian(fn, q, w, h = 1e-4) {
  const J = [];
  for (let a = 0; a < 3; a++) {
    const p1 = [...q], p0 = [...q];
    p1[a] += h; p0[a] -= h;
    const f1 = fn(p1, w), f0 = fn(p0, w);
    J.push([(f1[0] - f0[0]) / (2 * h), (f1[1] - f0[1]) / (2 * h), (f1[2] - f0[2]) / (2 * h)]); // column a
  }
  return J; // J[a][r]: d out_r / d in_a
}
const applyJ = (J, d) => [0, 1, 2].map((r) => J[0][r] * d[0] + J[1][r] * d[1] + J[2][r] * d[2]);
function normalBy(J, n) {
  // J⁻ᵀ n ∝ cof(J) n
  const m = (r, c) => J[c][r];
  const cof = [
    [m(1, 1) * m(2, 2) - m(1, 2) * m(2, 1), m(1, 2) * m(2, 0) - m(1, 0) * m(2, 2), m(1, 0) * m(2, 1) - m(1, 1) * m(2, 0)],
    [m(0, 2) * m(2, 1) - m(0, 1) * m(2, 2), m(0, 0) * m(2, 2) - m(0, 2) * m(2, 0), m(0, 1) * m(2, 0) - m(0, 0) * m(2, 1)],
    [m(0, 1) * m(1, 2) - m(0, 2) * m(1, 1), m(0, 2) * m(1, 0) - m(0, 0) * m(1, 2), m(0, 0) * m(1, 1) - m(0, 1) * m(1, 0)],
  ];
  const o = [0, 1, 2].map((r) => cof[r][0] * n[0] + cof[r][1] * n[1] + cof[r][2] * n[2]);
  const l = Math.hypot(o[0], o[1], o[2]) || 1;
  return o.map((x) => x / l);
}

/** Every mesh of the model changed by fn (model space → model space). → { json, bin, travel (metres) } */
function deformModel(json, bin, meshes, fn) {
  const done = new Set();
  let travel = 0;
  for (const m of meshes) {
    const ai = m.prim.attributes.POSITION;
    if (done.has(ai)) continue;
    done.add(ai);
    const back = m.world === IDENTITY ? null : invert(m.world);
    const lin = (M, d) => [M[0] * d[0] + M[4] * d[1] + M[8] * d[2], M[1] * d[0] + M[5] * d[1] + M[9] * d[2], M[2] * d[0] + M[6] * d[1] + M[10] * d[2]];
    const out = new Float32Array(m.count * 3);
    const Js = new Array(m.count);
    for (let v = 0; v < m.count; v++) {
      const q = [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]];
      const w = [m.sides[v * 3], m.sides[v * 3 + 1], m.sides[v * 3 + 2]];
      const t = fn(q, w);
      travel = Math.max(travel, Math.hypot(t[0] - q[0], t[1] - q[1], t[2] - q[2]));
      const l = back ? transformPoint(back, t) : t;
      out[v * 3] = l[0]; out[v * 3 + 1] = l[1]; out[v * 3 + 2] = l[2];
      Js[v] = jacobian(fn, q, w);
    }
    writeFloats(json, bin, ai, out);
    // normals and tangents (in the node's space: carried to model space and back)
    for (const name of ['NORMAL', 'TANGENT']) {
      const at = m.prim.attributes[name];
      if (at == null || done.has(`${name}:${at}`)) continue;
      done.add(`${name}:${at}`);
      const a = readAccessor(json, bin, at);
      const nc = name === 'TANGENT' ? 4 : 3;
      const res = new Float32Array(a.length);
      for (let v = 0; v < m.count; v++) {
        let d = [a[v * nc], a[v * nc + 1], a[v * nc + 2]];
        if (back) d = lin(m.world, d);
        let e = name === 'NORMAL' ? normalBy(Js[v], d) : applyJ(Js[v], d);
        if (back) e = lin(back, e);
        const len = Math.hypot(e[0], e[1], e[2]) || 1;
        res[v * nc] = e[0] / len; res[v * nc + 1] = e[1] / len; res[v * nc + 2] = e[2] / len;
        if (nc === 4) res[v * nc + 3] = a[v * nc + 3];
      }
      writeFloats(json, bin, at, res);
    }
    // morph deltas: stretched with the change
    for (const tgt of m.prim.targets || []) {
      for (const name of ['POSITION', 'NORMAL', 'TANGENT']) {
        const at = tgt[name];
        if (at == null || done.has(`t:${at}`)) continue;
        done.add(`t:${at}`);
        const a = readAccessor(json, bin, at);
        const res = new Float32Array(a.length);
        for (let v = 0; v < m.count; v++) {
          let d = [a[v * 3], a[v * 3 + 1], a[v * 3 + 2]];
          if (back) d = lin(m.world, d);
          let e = applyJ(Js[v], d);
          if (back) e = lin(back, e);
          res.set(e, v * 3);
        }
        writeFloats(json, bin, at, res);
      }
    }
  }
  if (json.buffers?.[0]) json.buffers[0].byteLength = bin.length;
  return { json, bin, travel };
}

// ---- the item ------------------------------------------------------------------------------------------------------

const modelPath = (item) => item.manifest.model?.file || 'model.glb';

async function itemOf(input) {
  if (input?.kind === 'vrmxw' && input.manifest) return input;
  return readItem(input instanceof Uint8Array ? input : new Uint8Array(input));
}

/**
 * Where the item sits on Spec, and whether it is a pair: { id, name, slot, type, box, pair, share (left, right,
 * middle), left, right, lift } (boxes in model space, metres).
 */
export async function placeInfo(input) {
  const item = await itemOf(input);
  const { json, bin } = parseGlb(item.entries.get(modelPath(item)));
  const f = frameOf(meshesOf(json, bin, item.manifest.rig?.humanBones));
  const m = item.manifest;
  // a garment made from a recipe: how many changes its placement keeps (VRMX-W W48)
  const doc = await recipeOfItem(item);
  const recipe = doc?.recipe ? { placed: Array.isArray(doc.recipe.place) ? doc.recipe.place.length : 0 } : null;
  // and whether it is a pair is core's to say, as it builds it, so what is shown while placing is what is made
  if (doc?.recipe && isPlacedPair(doc.recipe) !== f.pair) {
    const meshes = meshesOf(json, bin, m.rig?.humanBones);
    f.left = isPlacedPair(doc.recipe) ? boxOf(meshes, 0) : null; f.right = isPlacedPair(doc.recipe) ? boxOf(meshes, 1) : null; f.pair = !!(f.left && f.right);
  }
  return { id: m.id, name: m.name, slot: m.slot, type: m.type, revision: m.revision ?? 1, ...f, lift: finite(m.fit?.lift) ? m.fit.lift : null, recipe };
}

/**
 * The item changed, as its next revision: `change` is { place: { move: [x, y, z] m, turn: [x, y, z] degrees, size } }
 * or { shape: { grid, offsets | points } }; `eachSide` (a pair only; on by default for one) changes each half about
 * its own middle, mirrored. → { item, bytes, travel (metres), lift (the new one, or null), info (placeInfo's, after) }
 */
export async function changeItem(input, change, { eachSide = undefined, spec = null } = {}) {
  const item = await itemOf(input);
  // a garment made from a recipe: the change goes into its recipe (VRMX-W W48d)
  if (spec && (change?.place || change?.shape) && (await recipeOfItem(item))?.recipe) {
    let c;
    if (change.place) { if (!placeEdited(change.place)) return { item, bytes: null, travel: 0, lift: item.manifest.fit?.lift ?? null, info: await placeInfo(item) }; c = cleanPlace(change.place); }
    else { const sh = cleanShape(change.shape); if (sh.offsets.every((v) => v === 0)) return { item, bytes: null, travel: 0, lift: item.manifest.fit?.lift ?? null, info: await placeInfo(item) }; c = { shape: sh }; }
    return placedResult(item, await placedItem(spec, item, c, { eachSide }));
  }
  const path = modelPath(item);
  const parsed = parseGlb(item.entries.get(path));
  const json = JSON.parse(JSON.stringify(parsed.json));
  const bin = parsed.bin.slice();
  const meshes = meshesOf(json, bin, item.manifest.rig?.humanBones);
  const frame = frameOf(meshes);
  if (!frame.box) throw new Error(`"${item.manifest.name}" has no meshes to place`);
  const sides = eachSide ?? frame.pair;
  let fn;
  if (change?.place) {
    if (!placeEdited(change.place)) return { item, bytes: null, travel: 0, lift: item.manifest.fit?.lift ?? null, info: { ...frame } };
    fn = placeFn(change.place, frame, sides);
  } else if (change?.shape) {
    const s = cleanShape(change.shape);
    if (s.offsets.every((v) => v === 0)) return { item, bytes: null, travel: 0, lift: item.manifest.fit?.lift ?? null, info: { ...frame } };
    fn = shapeFn(s, frame, sides);
  } else throw new Error('a change is { place } or { shape }');
  const { travel } = deformModel(json, bin, meshes, fn);
  const next = { kind: 'vrmxw', manifest: JSON.parse(JSON.stringify(item.manifest)), entries: new Map(item.entries), problems: [] };
  next.entries.set(path, buildGlb(json, bin));
  // shoes' lift follows their soles (it is how far below Spec's soles theirs are)
  let lift = null;
  if (finite(next.manifest.fit?.lift)) {
    const after = frameOf(meshesOf(json, bin, next.manifest.rig?.humanBones));
    lift = Math.max(0, Math.round((next.manifest.fit.lift - (after.box.min[1] - frame.box.min[1])) * 1e4) / 1e4);
    next.manifest.fit = { ...next.manifest.fit, lift };
  }
  touchItem(next);
  const bytes = await writeItem(next);
  return { item: next, bytes, travel: r5(travel), lift, info: await placeInfo(next) };
}

// what placedItem made, in changeItem's shape, with the recipes before and after (for the garments built over it)
async function placedResult(item, made) {
  const before = await placeInfo(item), info = await placeInfo(made.item);
  let travel = 0;
  for (const k of ['min', 'max']) for (let a = 0; a < 3; a++) travel = Math.max(travel, Math.abs(info.box[k][a] - before.box[k][a]));
  return { item: made.item, bytes: made.bytes, travel: r5(travel), lift: info.lift, info, was: made.was, recipe: made.recipe };
}

/** A garment made from a recipe with its placement taken away (VRMX-W W48d). → as changeItem, or null for an item with no recipe */
export async function clearPlacement(input, { spec }) {
  const item = await itemOf(input);
  const doc = await recipeOfItem(item);
  if (!doc?.recipe) return null;
  if (!Array.isArray(doc.recipe.place) || !doc.recipe.place.length) return { item, bytes: null, travel: 0, lift: item.manifest.fit?.lift ?? null, info: await placeInfo(item) };
  return placedResult(item, await placedItem(spec, item, null, { clear: true }));
}
