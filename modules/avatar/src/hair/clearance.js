// The clearance check (phase 1 plan §5, decision 10): how much of the worn hair has gone into the head, measured on the
// character as it is drawn (its body edits, the hair following the head shape, the hair's fit), and the least change to
// the fit that brings it 1 mm out. Plain functions on bytes, so the tests run them in Node.
//
// The measure: each vertex of the hair piece (the materials merge.js marks `vrmxaHair: 'piece'`) at rest, against the
// head's skin (the face skin, and the body skin within the reach vrmx-core's head scan reads), with vrmx-core's
// triangle index. A vertex is inside when the nearest skin triangle has it on its inner side and a ray from the head's
// centre out through it crosses the skin an odd number of times beyond it (so hair between an ear and the head is not
// inside). Only the head counts (the directions from its centre vrmx-core's head scan calls head, `headCell`), not
// the neck or the shoulders, where long hair resting on the body is the springs' matter, not the fit's.
//
// Two things are not counted. The inner wall of a strand's tube faces the skin and is hidden by the strand itself
// (`hidden`). And a hair may go into the head as it was made: a lock's root planted under the scalp, a ponytail's tie.
// So each vertex is held to where it was with the hair on Spec as made, no edits and no fit (the baseline): one made
// inside is not counted, and one made outside is inside when it is more than the tolerance in (and deeper than it was).
//
// Pushing out: the fit is tried on the hair in memory, as vrmx-core's bake writes it (after the head follow), with each
// way out (a move along the buried points' direction from the head's centre, a larger size, a looser fit, less of the
// whole fit, less of its turn) by the least amount that clears, found by halving. The one that moves the hair least (the 95th percentile of
// its vertices' moves) is kept. Loose alone rarely does it: it swells each strand's tube, so its inner wall goes in.
import { parseGlb, readAccessor } from '@vrmxa-core/glb.js';
import { worldMatrix, parents, multiply, transformPoint, transformDir } from '@vrmxa-core/math.js';
import { faceLandmarks } from '@vrmxa-core/edit/face.js';
import { HAIR_MARK } from '@vrmxa-core/edit/merge.js';
import { TriangleIndex } from '@vrmxa-core/measure/meshIndex.js';
import { fitPositions, turnVectors, FIT_CONTROLS, adjustValue } from '@vrmxa-core/closet/fit.js';

const FACE_SKIN = /(^|_)Face_\d+_SKIN/i;
const BODY_SKIN = /(^|_)Body_\d+_SKIN/i;
/** How far outside the skin the hair should be (1 mm), and how far inside counts as inside: the same 1 mm. */
export const CLEARANCE = 0.001;
const NEAR = 0.03; // hair farther than 30 mm from the skin is not measured (it is outside)

// the head's directions from its centre, as vrmx-core's head scan has them (headShape.js headCell; 0 = forward)
const D2R = Math.PI / 180;
function inHead(c, f, x, y, z) {
  const dx = x - c[0], dy = y - c[1], dz = (z - c[2]) * f, r = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (r < 1e-9) return true;
  const lat = Math.asin(Math.max(-1, Math.min(1, dy / r))) / D2R, lon = Math.atan2(dx, dz) / D2R;
  return lat >= -45 || (lat >= -65 && Math.abs(lon) <= 35);
}

// a primitive's vertices at rest in model space: a skinned one through its joints (Σ w · joint world · inverse bind),
// else through its node. → for each vertex its matrix (16 floats), shared when a primitive has one
export function restMatrices(json, bin, nodeIndex, prim, W, cache = null) {
  const key = `${nodeIndex}:${prim.attributes.POSITION}:${prim.attributes.JOINTS_0}:${prim.attributes.WEIGHTS_0}`;
  if (cache?.has(key)) return cache.get(key);
  const r = restMatricesOf(json, bin, nodeIndex, prim, W);
  cache?.set(key, r);
  return r;
}
function restMatricesOf(json, bin, nodeIndex, prim, W) {
  const node = json.nodes[nodeIndex];
  const count = json.accessors[prim.attributes.POSITION].count;
  const skin = node.skin != null ? json.skins[node.skin] : null;
  if (!skin || prim.attributes.JOINTS_0 == null || prim.attributes.WEIGHTS_0 == null) return { one: W[nodeIndex] };
  const ibm = skin.inverseBindMatrices != null ? readAccessor(json, bin, skin.inverseBindMatrices) : null;
  const mats = skin.joints.map((j, k) => (ibm ? multiply(W[j], Array.from(ibm.slice(k * 16, k * 16 + 16))) : W[j]));
  const J = readAccessor(json, bin, prim.attributes.JOINTS_0), Wt = readAccessor(json, bin, prim.attributes.WEIGHTS_0);
  const wa = json.accessors[prim.attributes.WEIGHTS_0];
  const norm = wa.normalized ? (wa.componentType === 5121 ? 255 : 65535) : 1;
  const each = new Float64Array(count * 16);
  for (let i = 0; i < count; i++) {
    let ws = 0;
    for (let k = 0; k < 4; k++) {
      const w = Wt[i * 4 + k] / norm;
      if (!(w > 0)) continue;
      const m = mats[J[i * 4 + k]];
      for (let e = 0; e < 16; e++) each[i * 16 + e] += m[e] * w;
      ws += w;
    }
    if (ws > 0) for (let e = 0; e < 16; e++) each[i * 16 + e] /= ws;
    else each.set(W[nodeIndex], i * 16);
  }
  return { each };
}
export const matrixOf = (r, i) => r.one || r.each.subarray(i * 16, i * 16 + 16);

/**
 * What the clearance check measures on a drawn character (avatar.vrm's bytes, its hair's fit not yet written, as
 * vrmx-core's bake makes it with `hair.adjust` null). null when the model has no hair piece or no head skin to read.
 * → { c (the head's centre), f (1: faces +Z), index (the head skin's TriangleIndex), parts: [{ pos, nrm, centre,
 *   basis, item, rest }] (each hair primitive's positions and normals in its mesh's space, its fit mark, and its
 *   rest matrices) }
 */
export function clearanceModel(bytes) {
  const { json, bin } = parseGlb(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  const lm = faceLandmarks(json, bin);
  if (!lm?.head) return null;
  const c = lm.head.c, f = lm.fwd || 1;
  const P = parents(json.nodes || []);
  const W = (json.nodes || []).map((_, i) => worldMatrix(json.nodes, i, P));
  // the head's skin: the face skin and the body skin's triangles in the head's directions (and within vrmx-core's reach)
  const reach = 2.4 * lm.d, cy = lm.mid[1] + 0.34 * lm.d;
  const verts = [], tris = [];
  const hairParts = [];
  const cache = new Map();
  (json.nodes || []).forEach((node, ni) => {
    if (node.mesh == null) return;
    for (const p of json.meshes[node.mesh].primitives || []) {
      const mat = json.materials?.[p.material];
      if (mat?.extras?.[HAIR_MARK] === 'piece') { hairParts.push({ ni, p }); continue; }
      const name = mat?.name || '';
      const face = FACE_SKIN.test(name);
      if ((!face && !BODY_SKIN.test(name)) || p.indices == null) continue;
      const pos = readAccessor(json, bin, p.attributes.POSITION), idx = readAccessor(json, bin, p.indices);
      const rest = restMatrices(json, bin, ni, p, W, cache);
      const at = new Map();
      const vertex = (i) => {
        if (at.has(i)) return at.get(i);
        const q = transformPoint(matrixOf(rest, i), [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
        const k = verts.length / 3;
        verts.push(q[0], q[1], q[2]);
        at.set(i, { k, q });
        return at.get(i);
      };
      for (let t = 0; t + 2 < idx.length; t += 3) {
        const a = vertex(idx[t]), b = vertex(idx[t + 1]), d = vertex(idx[t + 2]);
        const corners = [a.q, b.q, d.q];
        // the skin out to vrmx-core's reach (not cut at the head's directions: a cut edge gives the hair near it no side)
        if (!face && !corners.every((q) => Math.abs(q[1] - cy) < reach && Math.abs(q[0] - lm.mid[0]) < reach)) continue;
        tris.push(a.k, b.k, d.k);
      }
    }
  });
  if (!hairParts.length || !tris.length) return null;
  const done = new Set();
  const parts = [];
  for (const { ni, p } of hairParts) {
    const ai = p.attributes.POSITION;
    if (ai == null || done.has(ai)) continue;
    done.add(ai);
    const mark = json.nodes[ni].extras?.vrmxaFit || null;
    parts.push({
      pos: Float32Array.from(readAccessor(json, bin, ai)),
      nrm: p.attributes.NORMAL != null ? Float32Array.from(readAccessor(json, bin, p.attributes.NORMAL)) : null,
      centre: mark?.centre || null, basis: mark?.basis || null, item: mark?.item ?? null,
      rest: restMatrices(json, bin, ni, p, W),
    });
  }
  return { c, f, index: new TriangleIndex(verts, tris), parts, base: null };
}

/**
 * Hold a model to its hair as made: `baseModel` is clearanceModel's for the same hair on Spec with no edits (its
 * vertices in the same order). → model, with `base` (each part's gaps there, NaN where not measured) when they match
 */
export function withBaseline(model, baseModel) {
  if (!model || !baseModel || baseModel.parts.length !== model.parts.length
    || baseModel.parts.some((p, i) => p.pos.length !== model.parts[i].pos.length)) return model;
  model.base = baseModel.parts.map((part) => gapsOf(baseModel, part, part.pos, part.nrm).gap);
  return model;
}

// how many times the skin is crossed on the ray from p outward (away from the head's centre), up to 0.3 m
function crossings(model, q) {
  const { c, index } = model;
  let dx = q[0] - c[0], dy = q[1] - c[1], dz = q[2] - c[2];
  const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (r < 1e-9) return 1;
  dx /= r; dy /= r; dz /= r;
  let t = 0, n = 0;
  const seen = new Set();
  for (let k = 0; k < 16; k++) {
    const hit = index.ray(q[0], q[1], q[2], dx, dy, dz, t, 0.3, (tri) => seen.has(tri));
    if (!hit) break;
    seen.add(hit.tri);
    // two triangles meeting where the ray passes are one crossing
    if (hit.t - t > 1e-6 || n === 0) n++;
    t = hit.t;
  }
  return n;
}

// a part's vertices at rest with these positions and normals, measured: their gap to the skin (metres, positive
// outside; NaN where not measured) and whether each faces the skin
function gapsOf(model, part, pos, nrm) {
  const { c, f, index } = model;
  const max2 = NEAR * NEAR;
  const n = pos.length / 3;
  const gap = new Float32Array(n).fill(NaN), facing = new Uint8Array(n), rest = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const m = matrixOf(part.rest, i);
    const q = transformPoint(m, [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
    rest[i * 3] = q[0]; rest[i * 3 + 1] = q[1]; rest[i * 3 + 2] = q[2];
    if (!inHead(c, f, q[0], q[1], q[2])) continue;
    const hit = index.closest(q[0], q[1], q[2], max2);
    if (!hit || !(hit.d2 <= max2)) continue;
    const tn = index.normal(hit.tri);
    const side = (q[0] - hit.x) * tn[0] + (q[1] - hit.y) * tn[1] + (q[2] - hit.z) * tn[2];
    const d = Math.sqrt(hit.d2);
    // inside by the nearest triangle, and by the crossings outward (odd: inside)
    gap[i] = side < 0 && crossings(model, q) % 2 === 1 ? -d : d;
    const nv = nrm ? transformDir(m, [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]]) : tn;
    facing[i] = nv[0] * tn[0] + nv[1] * tn[1] + nv[2] * tn[2] <= 0 ? 1 : 0;
  }
  return { gap, facing, rest };
}

/**
 * The hair measured with its fit at `adjust` (null: none). A vertex counts as inside when it is more than `tolerance`
 * inside the skin (a negative tolerance: less than that far outside), deeper than its baseline by as much, and faces
 * out. → { measured (vertices near the head), inside, deepest (metres, 0 for none), points (Float32Array, xyz at rest
 *   in model space, of those inside), out ([x, y, z], their mean direction from the head's centre), hidden (inside but
 *   facing the skin) }
 */
export function measureClearance(model, adjust = null, { tolerance = CLEARANCE } = {}) {
  const { c } = model;
  let measured = 0, deepest = 0, hidden = 0;
  const points = [], out = [0, 0, 0];
  model.parts.forEach((part, pi) => {
    const fitted = adjust && part.centre;
    const pos = fitted ? fitPositions(part.pos, part.nrm, adjust, part.centre, part.basis) : part.pos;
    const nrm = fitted && part.nrm ? (turnVectors(part.nrm, adjust, part.basis) || part.nrm) : part.nrm;
    const { gap, facing, rest } = gapsOf(model, part, pos, nrm);
    const base = model.base?.[pi];
    for (let i = 0; i < gap.length; i++) {
      const g = gap[i];
      if (Number.isNaN(g)) continue;
      measured++;
      // held to the hair as made: a vertex made inside the head is hidden there by design and not counted; one made
      // closer to the skin than the room asked for (a tolerance below zero) keeps the room it was made with
      const was = base && !Number.isNaN(base[i]) ? base[i] : Infinity;
      if (was < -Math.abs(tolerance)) continue;
      const limit = tolerance > 0 ? Math.min(-tolerance, was - tolerance) : Math.min(-tolerance, was);
      if (g >= limit) continue;
      if (facing[i]) { hidden++; continue; }
      const q = [rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]];
      points.push(q[0], q[1], q[2]);
      deepest = Math.max(deepest, -g);
      const dx = q[0] - c[0], dy = q[1] - c[1], dz = q[2] - c[2], r = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      out[0] += dx / r; out[1] += dy / r; out[2] += dz / r;
    }
  });
  const ol = Math.hypot(out[0], out[1], out[2]) || 1;
  return { measured, inside: points.length / 3, deepest: Math.max(0, deepest), points: Float32Array.from(points), out: out.map((v) => v / ol), hidden };
}

// how far the hair moves between two fits: the 95th percentile of (every fourth of) its vertices' moves, metres
function shiftOf(model, a, b) {
  const d = [];
  for (const part of model.parts) {
    if (!part.centre) continue;
    const pa = a ? fitPositions(part.pos, part.nrm, a, part.centre, part.basis) : part.pos;
    const pb = b ? fitPositions(part.pos, part.nrm, b, part.centre, part.basis) : part.pos;
    for (let i = 0; i < pa.length; i += 12) d.push(Math.hypot(pa[i] - pb[i], pa[i + 1] - pb[i + 1], pa[i + 2] - pb[i + 2]));
  }
  if (!d.length) return 0;
  d.sort((x, y) => x - y);
  return d[Math.min(d.length - 1, Math.floor(d.length * 0.95))];
}

const CONTROL = Object.fromEntries(FIT_CONTROLS.map((k) => [k.key, k]));
const clampTo = (key, v) => Math.min(CONTROL[key].max, Math.max(CONTROL[key].min, v));
const snap = (key, v) => { const st = CONTROL[key].step; return clampTo(key, Math.round(v / st) * st); };
const tidyFit = (a) => {
  const out = {};
  for (const k of FIT_CONTROLS) {
    const v = a[k.key];
    if (!Number.isFinite(v)) continue;
    const r = Math.round(snap(k.key, v) * 1e6) / 1e6;
    if (Math.abs(r - k.def) > 1e-9) out[k.key] = r;
  }
  return out;
};
const TURNS = ['tilt', 'turn', 'lean'];

// the ways out, each one control (or the move) turned by an amount t in 0 … 1 from the fit `a`; `out` is the buried
// points' mean direction from the head's centre (model space: x left, y up, z forward; `right` moves toward −x)
function levers(a, out) {
  const v = (k) => adjustValue(a, k);
  const list = [
    // up to 6 cm along the way out (the controls' ±3 cm still bound it), so a hair moved to the end of a control can
    // come all the way back even when the way out runs partly forward
    { name: 'move', at: (t) => ({ ...a, up: clampTo('up', v('up') + out[1] * 0.06 * t), forward: clampTo('forward', v('forward') + out[2] * 0.06 * t), right: clampTo('right', v('right') - out[0] * 0.06 * t) }) },
    { name: 'size', at: (t) => ({ ...a, size: clampTo('size', v('size') + (CONTROL.size.max - v('size')) * t) }) },
    { name: 'loose', at: (t) => ({ ...a, loose: clampTo('loose', v('loose') + (CONTROL.loose.max - v('loose')) * t) }) },
  ];
  // less of the whole fit, toward none
  if (FIT_CONTROLS.some((k) => Math.abs(v(k.key) - k.def) > 1e-9)) list.push({ name: 'ease', at: (t) => Object.fromEntries(FIT_CONTROLS.map((k) => [k.key, v(k.key) + (k.def - v(k.key)) * t])) });
  if (TURNS.some((k) => v(k) !== 0)) list.push({ name: 'turn', at: (t) => ({ ...a, ...Object.fromEntries(TURNS.map((k) => [k, v(k) * (1 - t)])) }) });
  return list;
}

// the ways out that keep the hair as large and as close as it is (the operator's word, 2026-12-06: after a hair was
// moved 3 cm down, Push It Out made it 11.5 % larger, which moved its points less but isn't what a person expects)
const KEEPS_SIZE = new Set(['move', 'ease', 'turn']);
// a larger or looser hair is chosen over those only when it moves the hair less than half as far
const GROW_ONLY_UNDER = 0.5;

/**
 * Push the hair out: each way out (a move along the buried points' direction from the head's centre, a larger size, a
 * looser fit, less of the whole fit, less of its turn) is tried, each by the least amount that leaves nothing more than `wanted` inside (found
 * by halving). Of those that clear, the one that moves the hair least (shiftOf) among the ways that keep its size (a
 * move, less of the fit, less of its turn) is kept, unless a larger or looser hair moves it less than half as far; when
 * none clears it, the one that leaves the least inside, if that is less than before. → { adjust (the fit to set, null for none), before, after (measureClearance's,
 *   after at the `wanted` tolerance), lever (the way chosen), cleared }
 */
export function pushOut(model, adjust = null, { wanted = -CLEARANCE } = {}) {
  const a = adjust || {};
  const before = measureClearance(model, adjust);
  if (!before.inside) return { adjust: null, before, after: before, lever: null, cleared: true };
  const at = (fit) => measureClearance(model, fit, { tolerance: wanted });
  const tried = [];
  for (const lever of levers(a, before.out)) {
    const full = tidyFit(lever.at(1));
    const top = at(full);
    if (top.inside) {
      // it does not clear even at its end: the best of a few amounts
      let best = { fit: full, m: top };
      for (const t of [0.125, 0.25, 0.5]) { const fit = tidyFit(lever.at(t)); const m = at(fit); if (m.inside < best.m.inside) best = { fit, m }; }
      tried.push({ lever: lever.name, ...best, cleared: false });
      continue;
    }
    let lo = 0, hi = 1, fit = full, m = top;
    for (let k = 0; k < 8; k++) {
      const mid = (lo + hi) / 2, f2 = tidyFit(lever.at(mid)), m2 = at(f2);
      if (m2.inside) lo = mid; else { hi = mid; fit = f2; m = m2; }
    }
    tried.push({ lever: lever.name, fit, m, cleared: true });
  }
  for (const t of tried) t.shift = shiftOf(model, adjust, t.fit);
  const cleared = tried.filter((t) => t.cleared).sort((x, y) => x.shift - y.shift);
  const keep = cleared.find((t) => KEEPS_SIZE.has(t.lever)), grow = cleared.find((t) => !KEEPS_SIZE.has(t.lever));
  const best = keep && (!grow || grow.shift >= keep.shift * GROW_ONLY_UNDER) ? keep : grow;
  const pick = best || tried.filter((t) => t.m.inside < before.inside).sort((x, y) => x.m.inside - y.m.inside || x.shift - y.shift)[0];
  if (!pick) return { adjust: null, before, after: before, lever: null, cleared: false };
  const fit = Object.keys(pick.fit).length ? pick.fit : null;
  return { adjust: fit, before, after: measureClearance(model, fit), lever: pick.lever, cleared: pick.cleared };
}
