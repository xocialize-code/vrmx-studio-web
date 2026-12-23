// The rig: bones, skin weights and spring bones for a converted document, in the shape hair-locks' GLB writer takes
// (plan §4, §7 step 3; phase 5).
//
// The mesh is the very one conversion makes (convert.js: the same row tables, walls, welds and mirror), with each
// vertex carrying its weights through the welds. Each lock gets one chain along the centres of its loops, planned by
// hair-locks (planChain: the root stretch held by the head, a joint about every 4.5 cm, VRoid-like springs). Its
// vertices are weighted by the loop they sit on, so a whole loop moves together.
//
// Forks make a tree of chains. A lock whose loops were taken over from a lock built before it (a welded trunk:
// rowMeta { host, hostRow }) gives its trunk loops the host's weights at the host's own loops, so the two surfaces
// stay together; its own chain starts at the fork, hangs from the host's last moving joint before the fork, and holds
// nothing at its root. A lock with no chain of its own (too short, or over the bone budget) follows that parent joint.
// Crowns follow the head. A mirrored group gets mirrored chains; vertices welded on the mirror plane share the weights
// of both sides.
//
// A wide lock moves in clumps (gap plan B7, H2-13): with its group's conv.clump set to n, a lock whose walls run in one
// open line of curves (a curtain, a wide fringe) gets a chain per run of about n curves, along the mean of that run's
// loops. A vertex is weighted by the clump of the curve it sits on; across a wall between two clumps it blends from
// one to the other, so the surface bends between clumps rather than tearing. A ring of walls, a branching lock, and any
// lock a fork joins (host or branch) keep one chain: a fork's shared loops must carry one skin. A lock's clump chains
// go into the skeleton together or not at all.
//
// Bone controls per lock (H2-26, bones.js): a lock set Fixed has no chain and follows its parent (the head, or the
// joint a branch hangs from); Stiff raises its chain's stiffness; its own hold sets how much of it, from the root, the
// head holds. A walled lock takes the strictest swing and the largest hold of its curves. A fixed lock is no chain
// dropped for the bone budget: it is not counted in fixedForBudget.
import { planChain, chainWeights, LIMITS, SHADE_FACTOR } from '@hair-locks';
import { convertDocument, lockTables } from './convert.js';
import { sampleCurves, SPEC_HEAD } from './wall.js';
import { getGroup, getCurve } from './document.js';
import { dist } from './vec.js';
import { freeEdges, hemRings } from './hem.js';
import { springsOf } from './springs.js';
import { lookOf } from './look.js';
import { boneOf, chainSettings } from './bones.js';
import { meshSpine, getMesh } from './meshItem.js';
import { accessoryMeshes } from './accessory.js';
import { placeOf, copyPlaceOf, lockFrame, lockLines, nearestLock, nearestOn, FOLLOW } from './accessoryFollow.js';

const HEAD = 'head';
// a joint key's mirror image: c3:1 ↔ c3~m:1, a clump's c3.1:2 ↔ c3.1~m:2 (the head is its own)
const mirrorKey = (k) => (k === HEAD ? HEAD : k.replace(/^([ctrm]\d+(?:\.\d+)?)(~m)?(:\d+)?$/, (s, c, m, j) => `${c}${m ? '' : '~m'}${j || ''}`));

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
/**
 * '#rrggbb' → the root and tip colours of the GLB writer's ramp (sRGB 0…1): the tip as picked, the root a shade darker,
 * or `rootHex` when the group has a root colour of its own (B6).
 */
export function colorRamp(hex, rootHex = null) {
  const c = rgb(hex);
  return { root: rootHex ? rgb(rootHex) : c.map((v) => v * 0.8), tip: c };
}
/** A group's shade colour of its own (sRGB 0…1), or null: the writer's shade then follows its colour as before. */
export const shadeOf = (group) => (group?.shade ? rgb(group.shade) : null);

const hex = (c) => `#${c.map((v) => Math.round(255 * Math.min(1, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** A group's root colour as written: its own, or worked out from its colour ('#rrggbb'). */
export const rootHexOf = (group) => group.root || hex(colorRamp(group.color).root);
/** A group's shade at the tip as written: its own, or its colour with MToon's default shade on it ('#rrggbb'). */
export const shadeHexOf = (group) => group.shade || hex(rgb(group.color).map((v, i) => srgb(lin(v) * SHADE_FACTOR[i])));

// a vertex's weights: [[jointKey, weight], …]; merging averages them and keeps the four strongest
function mergeWeights(lists) {
  const sum = new Map();
  for (const l of lists) for (const [k, w] of l) sum.set(k, (sum.get(k) || 0) + w / lists.length);
  return normalizeTop(sum);
}
function normalizeTop(sum) {
  const top = [...sum.entries()].filter(([, w]) => w > 1e-6).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = top.reduce((s, [, w]) => s + w, 0) || 1;
  return top.map(([k, w]) => [k, w / total]);
}

/**
 * The clumps of a lock whose walls run in one open line of curves: → { count, of: Map(curveId → clump) } with `count`
 * runs of consecutive curves, about `per` each; null for one chain (per 0, too few curves, a ring, a branching lock).
 */
export function clumpsOf(lock, per) {
  if (!(per >= 1)) return null;
  const adj = new Map(lock.curves.map((id) => [id, []]));
  for (const w of lock.walls) { adj.get(w.a)?.push(w.b); adj.get(w.b)?.push(w.a); }
  if ([...adj.values()].some((l) => l.length > 2)) return null;
  const ends = lock.curves.filter((id) => adj.get(id).length === 1);
  if (ends.length !== 2) return null;
  const order = [ends[0]];
  while (order.length < lock.curves.length) {
    const next = adj.get(order[order.length - 1]).find((id) => !order.includes(id));
    if (!next) return null;
    order.push(next);
  }
  const n = order.length, count = Math.round(n / per);
  if (count < 2) return null;
  return { count, order, of: new Map(order.map((id, i) => [id, Math.min(count - 1, Math.floor((i * count) / n))])) };
}

// the per-row mean of some curves' loop points
const meanRows = (T, ids) => T.cent.map((_, r) => [0, 1, 2].map((d) => ids.reduce((s, id) => s + T.rows.get(id)[r][d], 0) / ids.length));
// a blend of two weight lists, `s` of the way from the first to the second
function blend(a, b, s) {
  const sum = new Map();
  for (const [k, w] of a) sum.set(k, (sum.get(k) || 0) + w * (1 - s));
  for (const [k, w] of b) sum.set(k, (sum.get(k) || 0) + w * s);
  return normalizeTop(sum);
}

function spineOf(points) {
  const along = [0];
  for (let r = 1; r < points.length; r++) along.push(along[r - 1] + dist(points[r], points[r - 1]));
  return { points, along, length: along[along.length - 1] };
}

/**
 * Rig a document. → { groups: [{ id, name, color, mesh }], rig: { joints, springs }, stats, chains }
 * `groups[].mesh` and `rig` are what hair-locks' writeHairGlb takes: positions in the head bone's space, quads split
 * into triangles, joint 0 the head bone itself.
 * `settings`: spring settings over the document's own (`springs`, B8, springs.js) over hair-locks' defaults (SPRING_DEFAULTS).
 * `hem`: add a hem along the free edges of open sheets, so the outline lines them too (B24, hem.js); `stats.hem` then
 * counts what it added.
 * `accessories`: the accessories that follow a lock (H2-14, accessoryFollow.js) as `accessories: [{ id, name, color,
 * mesh }]`, each skinned to its lock's chain with the weights the lock's hair has where it sits, the same on every
 * vertex, so it moves with the lock as one piece; a paired copy takes the mirrored chain when its lock's group is
 * mirrored, else the lock nearest the copy, else the head.
 */
export function rigDocument(doc, { head = SPEC_HEAD, samples = sampleCurves(doc), settings: given = {}, hem = false, accessories = false } = {}) {
  const settings = { ...springsOf(doc), ...given };
  const strands = !!lookOf(doc)?.strandLines; // strand lines in the texture (H2-11): profile locks' U folded
  const chains = []; // { key, name, joints: [{ position, along }], spring, parent (joint key), group, mirrorOf }
  const locks = []; // per lock table index: { along, weightAt(a), jointBefore(a) }
  // a lock's weights at a point near it, by the id of a curve of it (or of the mesh it was made into): for accessories
  const follow = new Map();
  const onLine = (points, len, weightAt) => (p) => weightAt(nearestOn(points, p).at * len);
  const sym = (groupId) => !!getGroup(doc, groupId)?.sym;
  // the locks a fork joins, as host or branch: they keep one chain (their shared loops carry one skin)
  const forked = new Set();
  lockTables(doc, { samples }).forEach((l, li) => (l.table.rowMeta || []).forEach((m) => { if (m && m.host != null) { forked.add(li); forked.add(m.host); } }));

  // `part`: a clump's number (its chain is one of a set, keyed c3.0, c3.1…, named HairLock_03a, HairLock_03b…)
  const addChain = (lock, li, plan, parent, kind = 'c', part = null) => {
    if (!plan) return null;
    const n = String(li + 1).padStart(2, '0') + (part == null ? '' : part < 26 ? String.fromCharCode(97 + part) : `z${part}`);
    const label = kind === 't' ? 'HairProfile' : kind === 'r' ? 'HairFlat' : kind === 'm' ? 'HairMesh' : 'HairLock';
    const key = part == null ? `${kind}${li}` : `${kind}${li}.${part}`, set = part == null ? null : `${kind}${li}`;
    const c = { key, set, name: `${label}_${n}`, joints: plan.joints, spring: plan.spring, parent, group: lock.group };
    chains.push(c);
    if (sym(lock.group)) {
      chains.push({
        key: `${key}~m`, set, name: `${label}_${n}m`, mirrorOf: c.key, group: lock.group, parent: mirrorKey(parent),
        joints: plan.joints.map((j) => ({ ...j, position: [-j.position[0], j.position[1], j.position[2]] })),
        spring: { ...plan.spring, gravityDir: [-plan.spring.gravityDir[0], plan.spring.gravityDir[1], plan.spring.gravityDir[2]] },
      });
    }
    return c;
  };
  // weights against a planned chain at a distance along it; local joint 0 (before the first peak) is the parent
  const onChain = (plan, chain, parent, a) => {
    if (!plan) return [[parent, 1]];
    const { skinIndex, skinWeight } = chainWeights(1, () => a, plan);
    const out = [];
    for (let q = 0; q < 4; q++) if (skinWeight[q] > 0) out.push([skinIndex[q] === 0 ? parent : `${chain.key}:${skinIndex[q] - 1}`, skinWeight[q]]);
    return out;
  };

  const lockAttr = (lock, li, parts) => {
    const T = lock.table, R = T.count;
    const spine = spineOf(T.cent);
    const { along } = spine;
    // the half width the chain carries: the loops' mean distance from their centre (the tip loop left out)
    let wsum = 0, wn = 0;
    for (let r = 0; r < R - 1; r++) for (const id of lock.curves) { wsum += dist(T.rows.get(id)[r], T.cent[r]); wn++; }
    const radius = wn ? wsum / wn : 0.01;
    const meta = T.rowMeta || [];
    let fork = -1;
    meta.forEach((m, r) => { if (m && m.host != null && locks[m.host]) fork = r; });

    const bone = boneOf(doc, lock.curves), own = chainSettings(settings, bone); // own: null for a fixed lock
    const clumps = own && fork < 0 && !forked.has(li) ? clumpsOf(lock, lock.conv?.clump) : null;
    if (clumps) return clumpAttr(lock, li, parts, clumps, spine, own);

    let info;
    if (fork < 0) {
      const plan = own && planChain(spine, radius, own);
      const chain = addChain(lock, li, plan, HEAD);
      const mine = (a) => onChain(plan, chain, HEAD, a);
      info = {
        along, rowWeights: along.map(mine), weightAt: mine,
        jointBefore: (a) => lastJointBefore(plan, chain, a, HEAD),
      };
    } else {
      const H = locks[meta[fork].host];
      const forkA = along[fork], hostForkA = H.along[meta[fork].hostRow];
      const parent = H.jointBefore(hostForkA);
      const branch = fork < R - 1 ? spineOf(T.cent.slice(fork)) : null;
      // a branch holds nothing at its root (it starts where it leaves its host) unless it has a hold of its own
      const plan = own && branch && branch.length > 0 ? planChain(branch, radius, { ...own, hold: bone.hold ?? 0 }) : null;
      const chain = addChain(lock, li, plan, parent);
      const mine = (a) => onChain(plan, chain, parent, a - forkA);
      // a trunk loop takes the host's weights at the host's own loop; a loop between trunk loops, at its distance
      // back from the fork along the host
      const rowWeights = along.map((a, r) => {
        if (r > fork) return mine(a);
        const m = meta[r];
        return H.weightAt(m && m.host === meta[fork].host ? H.along[m.hostRow] : hostForkA - (forkA - a));
      });
      info = {
        along, rowWeights,
        weightAt: (a) => (a <= forkA ? H.weightAt(hostForkA - (forkA - a)) : mine(a)),
        jointBefore: (a) => (a <= forkA ? H.jointBefore(hostForkA - (forkA - a)) : lastJointBefore(plan, chain, a - forkA, parent)),
      };
    }
    locks[li] = info;
    for (const id of lock.curves) follow.set(id, onLine(T.cent, along[R - 1] || 0, info.weightAt));
    const L = along[R - 1] || 1;
    const out = [];
    parts.forEach((p, pi) => {
      for (let v = 0; v < p.pos.length; v++) {
        const r = Math.floor(v / p.cols), j = v % p.cols;
        out.push({ w: info.rowWeights[r], uv: [(pi + j / Math.max(p.cols - 1, 1)) / parts.length, along[r] / L] });
      }
    });
    return out;
  };

  // a lock in clumps: a chain per clump along its curves' mean loops, each vertex weighted by the clump of its curve,
  // blended across a wall between two clumps
  function clumpAttr(lock, li, parts, { count, order, of }, spine, own) {
    const T = lock.table, R = T.count, { along } = spine;
    // the gap between neighbouring curves, so a clump's hit radius covers half of it either side
    let gs = 0, gn = 0;
    for (let i = 1; i < order.length; i++) for (let r = 0; r < R - 1; r++) { gs += dist(T.rows.get(order[i])[r], T.rows.get(order[i - 1])[r]); gn++; }
    const gap = gn ? gs / gn : 0;
    const rowW = [], plans = [], made = [], spines = [];
    for (let k = 0; k < count; k++) {
      const ids = order.filter((id) => of.get(id) === k);
      const sp = spineOf(meanRows(T, ids));
      let ws = 0, wn = 0;
      for (let r = 0; r < R - 1; r++) for (const id of ids) { ws += dist(T.rows.get(id)[r], sp.points[r]); wn++; }
      const plan = planChain(sp, (wn ? ws / wn : 0) + gap / 2, own);
      const chain = addChain(lock, li, plan, HEAD, 'c', k);
      // each clump weighted by its own distance along: a curtain's curves differ in length
      rowW.push(sp.along.map((a) => onChain(plan, chain, HEAD, a)));
      plans.push(plan); made.push(chain); spines.push(sp);
      for (const id of ids) follow.set(id, onLine(sp.points, sp.length, (a) => onChain(plan, chain, HEAD, a)));
    }
    // what a fork would hang from, were one to (none does: forked locks keep one chain): the middle clump
    const mid = Math.floor(count / 2), L = along[R - 1] || 1, scale = (spines[mid].length || L) / L;
    locks[li] = {
      along, weightAt: (a) => onChain(plans[mid], made[mid], HEAD, a * scale),
      jointBefore: (a) => lastJointBefore(plans[mid], made[mid], a * scale, HEAD),
    };
    const out = [];
    parts.forEach((p, pi) => {
      const w = lock.walls[pi], ka = of.get(w.a), kb = of.get(w.b);
      for (let v = 0; v < p.pos.length; v++) {
        const r = Math.floor(v / p.cols), j = v % p.cols, s = j / Math.max(p.cols - 1, 1);
        out.push({ w: ka === kb ? rowW[ka][r] : blend(rowW[ka][r], rowW[kb][r], s), uv: [(pi + s) / parts.length, along[r] / L] });
      }
    });
    return out;
  }

  function alongChain(item, index, m, kind, uOf) {
    const spine = spineOf(m.cent);
    let rs = 0, rn = 0;
    if (m.vrow) m.pos.forEach((p, v) => { if (m.vrow[v] < m.rows - 1) { rs += dist(p, m.cent[m.vrow[v]]); rn++; } }); // rows of their own sizes (a split flat lock)
    else for (let k = 0; k < m.rows - 1; k++) for (let j = 0; j < m.cols; j++) { rs += dist(m.pos[k * m.cols + j], m.cent[k]); rn++; }
    const own = chainSettings(settings, boneOf(doc, [item.curve]));
    const plan = own && planChain(spine, rn ? rs / rn : 0.01, own);
    const chain = addChain(item, index, plan, HEAD, kind);
    const rowW = spine.along.map((a) => onChain(plan, chain, HEAD, a));
    follow.set(item.curve, onLine(spine.points, spine.length, (a) => onChain(plan, chain, HEAD, a)));
    const L = spine.length || 1;
    if (m.vrow) return m.pos.map((_, v) => { const r = m.vrow[v]; return { w: rowW[r], uv: [m.vu[v], spine.along[r] / L], ...(r >= m.splitFrom ? { split: true } : {}) }; });
    return m.pos.map((_, v) => { const r = Math.floor(v / m.cols), j = v % m.cols; return { w: rowW[r], uv: [uOf(j), spine.along[r] / L] }; });
  }

  function meshChain(k, ki) {
    const { cent, radius } = meshSpine(k), spine = spineOf(cent);
    const own = chainSettings(settings, boneOf(doc, [k.id]));
    const plan = own && planChain(spine, radius, own);
    const chain = addChain(k, ki, plan, HEAD, 'm');
    const rowW = spine.along.map((a) => onChain(plan, chain, HEAD, a));
    follow.set(k.id, onLine(spine.points, spine.length, (a) => onChain(plan, chain, HEAD, a)));
    const L = spine.length || 1;
    // its U as its lock's was: a split flat lock's own, a hair card's edges, a profile round (folded with strand lines), a flat lock's two edges
    const uOf = k.vu ? (v) => k.vu[v] : k.from === 'ribbon' ? (v) => k.vcol[v] : k.card ? (v) => k.vcol[v] / Math.max(1, k.cols - 1) : strands ? (v) => 1 - Math.abs((2 * k.vcol[v]) / k.cols - 1) : (v) => k.vcol[v] / k.cols;
    return k.pos.map((_, v) => { const r = k.vrow[v]; return { w: rowW[r], uv: [uOf(v), spine.along[r] / L], ...(k.split != null && r >= k.split ? { split: true } : {}) }; });
  }

  const converted = convertDocument(doc, {
    head, samples,
    attr: {
      lock: lockAttr,
      crown: (_k, m) => m.pos.map(() => ({ w: [[HEAD, 1]], uv: [0.5, 0] })),
      // a scalp cover: on the head, in the root colour
      scalp: (_s, m) => m.pos.map(() => ({ w: [[HEAD, 1]], uv: [0.5, 0] })),
      // a profile lock or a flat lock: one chain along its loop centres, weighted by loop like a walled lock
      // with strand lines (H2-11) its U folds 0 → 1 → 0 round the ring, so the seam's strip runs between neighbouring
      // columns instead of across the whole band; without them it is as it was
      // a hair card's two columns are its two edges, across the band (H2-18); a profile's go round it
      // a loop (H2-9) has no root to hang from: it stays on the head, no chain, its V running out from the join and back
      tube: (u, ti, m) => {
        const uOf = u.card ? (j) => j / Math.max(1, m.cols - 1) : strands ? (j) => 1 - Math.abs((2 * j) / m.cols - 1) : (j) => j / m.cols;
        if (m.closed) return m.pos.map((_, v) => ({ w: [[HEAD, 1]], uv: [uOf(v % m.cols), m.shares[Math.floor(v / m.cols)]] }));
        return alongChain(u, ti, m, 't', uOf);
      },
      // a split flat lock (B9) comes with its rows and u per vertex, its points' vertices marked so Edge lines keeps them
      ribbon: (r, ri, m) => alongChain(r, ri, m, 'r', (j) => j),
      // a lock turned into a mesh (H2-29): one chain along its line, which follows its rows as they are brushed
      mesh: (k, ki) => meshChain(k, ki),
      mirror: (a) => ({ ...a, w: a.w.map(([k, w]) => [mirrorKey(k), w]) }),
      merge: (list) => ({ w: mergeWeights(list.map((a) => a.w)), uv: list[0].uv, ...(list.some((a) => a.split) ? { split: true } : {}) }),
      // a vertex a straight cut makes on an edge (straightCut.js): the edge's own weights and texture place there
      mix: (a, b, t) => ({ w: blend(a.w, b.w, t), uv: a.uv.map((v, q) => v + (b.uv[q] - v) * t), ...(a.split && b.split ? { split: true } : {}) }),
    },
  });

  shortenCutChains(chains, converted);

  // ---- the skeleton: the head, then each chain under its parent, within the bone budget -------------------------
  const joints = [{ name: null, parent: -1, position: [0, 0, 0] }];
  const springs = [];
  const index = new Map([[HEAD, 0]]); // joint key → skeleton index
  const dropped = new Map(); // chain key → its parent's key (the chain had no room: its hair follows the parent)
  const resolve = (key) => {
    if (index.has(key)) return index.get(key);
    const [ck, k] = key.split(':');
    if (index.has(`${ck}:0`)) return resolve(`${ck}:${k - 1}`); // past a cut chain's end: its last joint
    return dropped.has(ck) ? resolve(dropped.get(ck)) : 0;
  };
  let fixedForBudget = 0;
  // a lock's clump chains go in together or not at all: one clump fixed to the head while its neighbours swing would tear
  const setJoints = new Map(), setFits = new Map();
  for (const c of chains) if (c.set) setJoints.set(c.set, (setJoints.get(c.set) || 0) + c.joints.length);
  for (const c of chains) {
    if (c.set && !setFits.has(c.set)) setFits.set(c.set, joints.length + setJoints.get(c.set) <= LIMITS.maxJoints);
    if ((c.set && !setFits.get(c.set)) || joints.length + c.joints.length > LIMITS.maxJoints || (!index.has(c.parent) && c.parent !== HEAD && !dropped.has(c.parent.split(':')[0]))) {
      dropped.set(c.key, c.parent);
      fixedForBudget++;
      continue;
    }
    const parentIndex = resolve(c.parent);
    const base = joints.length;
    c.joints.forEach((j, k) => {
      const tail = k === c.joints.length - 1;
      joints.push({ name: `${c.name}_${tail ? 'end' : String(k).padStart(2, '0')}`, parent: k === 0 ? parentIndex : base + k - 1, position: j.position.slice() });
      index.set(`${c.key}:${k}`, base + k);
    });
    springs.push({
      name: c.name.replace('_', ' '),
      joints: c.joints.map((_, k) => (k === c.joints.length - 1 ? { joint: base + k } : { joint: base + k, ...c.spring, gravityDir: [...c.spring.gravityDir] })),
    });
  }

  // ---- the meshes ---------------------------------------------------------------------------------------------
  let vertices = 0, triangles = 0;
  const hemStats = { edges: 0, vertices: 0, triangles: 0 };
  const groups = converted.map((g) => {
    const grp = getGroup(doc, g.group);
    const V = g.pos.length;
    const tris = [];
    for (const f of g.faces) for (let k = 1; k < f.length - 1; k++) tris.push(f[0], f[k], f[k + 1]);
    const positions = new Float32Array(V * 3), normals = new Float32Array(V * 3), uvs = new Float32Array(V * 2);
    const skinIndex = new Uint16Array(V * 4), skinWeight = new Float32Array(V * 4);
    g.pos.forEach((p, i) => positions.set(p, i * 3));
    // vertex normals: the faces' area-weighted normals (faces point outward: convert.js)
    for (let t = 0; t < tris.length; t += 3) {
      const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]].map((i) => g.pos[i]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const i of [tris[t], tris[t + 1], tris[t + 2]]) for (let q = 0; q < 3; q++) normals[i * 3 + q] += n[q];
    }
    for (let i = 0; i < V; i++) {
      const l = Math.hypot(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]) || 1;
      for (let q = 0; q < 3; q++) normals[i * 3 + q] /= l;
      const a = g.attrs[i];
      uvs.set(a.uv, i * 2);
      const sum = new Map();
      for (const [k, w] of a.w) { const j = resolve(k); sum.set(j, (sum.get(j) || 0) + w); }
      normalizeTop(sum).forEach(([j, w], q) => { skinIndex[i * 4 + q] = j; skinWeight[i * 4 + q] = w; });
    }
    vertices += V; triangles += tris.length / 3;
    let mesh = { vertexCount: V, positions, normals, uvs, skinIndex, skinWeight, indices: new Uint32Array(tris) };
    if (hem) mesh = withHem(mesh, g, hemStats);
    return {
      id: g.group, name: grp?.name || g.group, color: colorRamp(grp?.color || '#5a4036', grp?.root), shade: shadeOf(grp),
      mesh,
      quads: g.quads, tris: g.tris,
    };
  });
  // ---- accessories that follow a lock (H2-14) ------------------------------------------------------------------
  const extras = [];
  if (accessories && doc.accessories?.length) {
    const lines = lockLines(doc, samples);
    const groupOf = (ref) => getCurve(doc, ref)?.group ?? getMesh(doc, ref)?.group;
    const list = accessoryMeshes(doc, { place: (a) => placeOf(doc, a, samples), copy: (a) => copyPlaceOf(doc, a, samples), only: (a) => !!lockFrame(doc, a, samples) });
    // a lock's weights at a point, or its mirror image's (flip: the mirrored chain, at the point reflected back)
    const at = (ref, flip, p) => (flip ? follow.get(ref)?.([-p[0], p[1], p[2]])?.map(([k, x]) => [mirrorKey(k), x]) : follow.get(ref)?.(p));
    for (const m of list) {
      let w = null;
      if (!m.mirror || m.own) w = at(m.lock, m.flip, m.centre); // the accessory, or a copy on a lock of its own
      else if (sym(groupOf(m.lock))) w = at(m.lock, !m.flip, m.centre); // the copy on the lock's other half
      else { const n = nearestLock(doc, m.centre, samples, FOLLOW.reach, lines); w = n ? at(n.ref, n.flip, m.centre) : null; }
      const sum = new Map();
      for (const [k, x] of w || [[HEAD, 1]]) { const j = resolve(k); sum.set(j, (sum.get(j) || 0) + x); }
      const top = normalizeTop(sum), V = m.pos.length / 3;
      const skinIndex = new Uint16Array(V * 4), skinWeight = new Float32Array(V * 4);
      for (let i = 0; i < V; i++) top.forEach(([j, x], q) => { skinIndex[i * 4 + q] = j; skinWeight[i * 4 + q] = x; });
      extras.push({
        id: m.id, name: m.name, color: rgb(m.colour), joints: top.map(([j]) => j),
        mesh: { vertexCount: V, positions: new Float32Array(m.pos), normals: new Float32Array(m.nrm), skinIndex, skinWeight, indices: new Uint32Array(m.idx) },
      });
    }
  }
  return {
    ...(accessories ? { accessories: extras } : {}),
    groups, rig: { joints, springs }, chains,
    stats: { vertices, triangles, joints: joints.length, chains: springs.length, fixedForBudget, ...(hem ? { hem: hemStats } : {}) },
  };
}

// a group's mesh with the hem added after its own vertices and triangles (hem.js): each ring vertex takes its edge
// vertex's texture coordinates and skin, so it moves with it and is coloured as it is
function withHem(mesh, g, count) {
  const at = (arr, n) => (i) => Array.from(arr.subarray(i * n, i * n + n));
  const marked = g.attrs?.some((a) => a?.split);
  const { edges } = freeEdges(g.pos, g.faces, (i) => mesh.uvs[i * 2 + 1], marked ? { keep: (a, b) => !!(g.attrs[a]?.split && g.attrs[b]?.split) } : {});
  if (!edges.length) return mesh;
  const { rings, tris } = hemRings(g.pos, Array.from({ length: mesh.vertexCount }, (_, i) => at(mesh.normals, 3)(i)), edges);
  const V = mesh.vertexCount, R = rings.length * 3, N = V + R;
  const grow = (arr, n) => { const out = new arr.constructor(N * n); out.set(arr); return out; };
  const out = {
    vertexCount: N, positions: grow(mesh.positions, 3), normals: grow(mesh.normals, 3), uvs: grow(mesh.uvs, 2),
    skinIndex: grow(mesh.skinIndex, 4), skinWeight: grow(mesh.skinWeight, 4),
  };
  const slot = new Map();
  rings.forEach(([v, ring], r) => ring.forEach(([p, n], k) => {
    const i = V + r * 3 + k;
    slot.set(`${v}:${k}`, i);
    out.positions.set(p, i * 3); out.normals.set(n, i * 3);
    out.uvs.set(at(mesh.uvs, 2)(v), i * 2);
    out.skinIndex.set(at(mesh.skinIndex, 4)(v), i * 4); out.skinWeight.set(at(mesh.skinWeight, 4)(v), i * 4);
  }));
  const indices = new Uint32Array(mesh.indices.length + tris.length);
  indices.set(mesh.indices);
  tris.forEach(([v, k], t) => { indices[mesh.indices.length + t] = slot.get(`${v}:${k}`); });
  out.indices = indices;
  count.edges += edges.length; count.vertices += R; count.triangles += tris.length / 3;
  return out;
}

/**
 * The chains of groups cut straight, ended where their hair now does: an unseen bone hanging below the cut would still
 * touch the shoulders and push the hair above it about. A chain keeps each joint its hair (or a fork from it) uses and
 * one more, the end its last joint points at; a chain whose locks are cut off whole goes.
 */
function shortenCutChains(chains, converted) {
  const cut = new Map(converted.filter((g) => g.cut).map((g) => [g.group, g]));
  if (!cut.size) return;
  const last = new Map(); // chain key → its last joint in use
  const use = (key) => { const [ck, k] = key.split(':'); if (k !== undefined) last.set(ck, Math.max(last.get(ck) ?? -1, Number(k))); };
  for (const g of converted) for (const a of g.attrs) for (const [key] of a.w) use(key);
  for (let i = chains.length - 1; i >= 0; i--) { // a fork comes after the lock it grows from
    const c = chains[i], n = last.get(c.key);
    if (cut.has(c.group)) {
      if (n === undefined) { chains.splice(i, 1); continue; }
      c.joints = c.joints.slice(0, n + 2);
    }
    use(c.parent);
  }
}

// the last moving joint (not the tail) at or before `a` along a planned chain; else the chain's parent
function lastJointBefore(plan, chain, a, parent) {
  if (!plan || !chain) return parent;
  let best = null;
  for (let k = 0; k < plan.joints.length - 1; k++) if (plan.joints[k].along <= a + 1e-9) best = `${chain.key}:${k}`;
  return best || parent;
}
