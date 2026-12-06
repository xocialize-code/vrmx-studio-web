// A generated hair as locks (PRD 2.0 H2-33): each spring chain of a HairDeck / Gaea hair (a skinned GLB made for Spec)
// gives a lock's centre line; the vertices weighted most to that chain's bones give its width at the root, the middle
// and the tip. The result is ordinary curves with profile locks, ready for the 1.0 tools. No three.js and no DOM, so it
// runs in Node too (scripts/check-generated.mjs).
//
// Space: the chains' joints hang under the file's head node (J_Bip_C_Head, the head bone of the body the hair was made
// for); their positions relative to it are the editor's head-bone space, the space the document is stored in.
//
// Strands (gap plan B17): one lock per chain is as wide as all the cards the chain moves (up to 76 mm across on the
// sample), so the sides and back come out as broad slabs moving as one. With `strand` set, a chain's cards are put
// together into strands of cards lying near one another all along (every card of a strand within `strand` of every
// other, on average along their length), and each strand becomes its own lock along the mean of its cards' centre
// lines, as wide as its own cards. Each lock gets its own spring chain in the rig, so the 1024-joint budget bounds how
// many: `strandsFromGlb` widens the cap until the strands' joints fit their share. Ours.
import { parseGlb, readAccessor } from '../../../../../vrmx-core/src/glb.js';
import { cardTable } from './cards.js';
import { heldLength, RIG_LIMITS } from '../hair-locks/rig.js'; // by path: this file runs in Node without the alias

// ---- small affine maths: column-major 4×4 as glTF writes them ----
function compose(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
function invertAffine(m) {
  const [a, b, c, , d, e, f, , g, h, i] = m;
  const det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e);
  const k = 1 / det;
  const r = [
    (e * i - f * h) * k, (c * h - b * i) * k, (b * f - c * e) * k, 0,
    (f * g - d * i) * k, (a * i - c * g) * k, (c * d - a * f) * k, 0,
    (d * h - e * g) * k, (b * g - a * h) * k, (a * e - b * d) * k, 0,
    0, 0, 0, 1,
  ];
  const t = [m[12], m[13], m[14]];
  r[12] = -(r[0] * t[0] + r[4] * t[1] + r[8] * t[2]);
  r[13] = -(r[1] * t[0] + r[5] * t[1] + r[9] * t[2]);
  r[14] = -(r[2] * t[0] + r[6] * t[1] + r[10] * t[2]);
  return r;
}
const apply = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const localOf = (n) => (n.matrix ? n.matrix.slice() : compose(n.translation, n.rotation, n.scale));

/** The distance from p to the segment a–b. */
function toSegment(p, a, b) {
  const ab = sub(b, a), L2 = dot(ab, ab) || 1e-12;
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / L2));
  return len(sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]));
}
function percentile(xs, q) {
  if (!xs.length) return null;
  const s = [...xs].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))];
}

/** Which group a lock belongs in, from where its root sits on the head (head-bone space, metres; +Z is the face). */
export function placeOf(root) {
  if (root[2] < -0.03) return 'back';
  if (Math.abs(root[0]) < 0.055 && root[2] > -0.005) return 'fringe';
  return 'sides';
}

const N = 16; // points along a card's centre line when comparing cards and averaging them

/** A polyline resampled to `n` points evenly along its length. → { line, length } */
function resample(pts, n = N) {
  const s = [0];
  for (let k = 1; k < pts.length; k++) s.push(s[k - 1] + len(sub(pts[k], pts[k - 1])));
  const L = s[s.length - 1];
  const line = Array.from({ length: n }, (_, i) => {
    const x = (i / (n - 1)) * L;
    let k = 0;
    while (k < s.length - 2 && s[k + 1] < x) k++;
    const u = s[k + 1] > s[k] ? (x - s[k]) / (s[k + 1] - s[k]) : 0;
    return [0, 1, 2].map((d) => pts[k][d] + (pts[k + 1][d] - pts[k][d]) * u);
  });
  return { line, length: L };
}
// two resampled lines' mean distance, point by point
const lineGap = (a, b) => a.reduce((t, p, i) => t + len(sub(p, b[i])), 0) / a.length;

/** Cards put together so every card of a group is within `cap` of every other (lineGap); nearest pairs first. */
export function groupCards(cards, cap) {
  let groups = cards.map((c) => [c]);
  const far = (g, h) => Math.max(...g.flatMap((a) => h.map((b) => lineGap(a.line, b.line))));
  for (;;) {
    let best = null;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const d = far(groups[i], groups[j]);
      if (d < cap && (!best || d < best[0])) best = [d, i, j];
    }
    if (!best) return groups;
    const [, i, j] = best;
    groups[i] = groups[i].concat(groups[j]);
    groups.splice(j, 1);
  }
}

/** The joints the rig would give a lock this long (hair-locks' planChain with its defaults): its moving joints and tail. */
export function jointsFor(length) {
  if (length < RIG_LIMITS.minLength) return 0;
  const count = Math.min(RIG_LIMITS.maxJoints, Math.max(1, Math.round((length - heldLength(length)) / RIG_LIMITS.jointSpacing)));
  return count + 1;
}

/**
 * The chains of a generated hair (GLB bytes) as locks. → { chains: [{ name, points: [[x,y,z]…] (head-bone space),
 * radii: [root, middle, tip] (metres, half the lock's width), place: 'fringe' | 'sides' | 'back', from (the chain's
 * name), cards (how many it is made of; 0 for a lock along the chain's joints) }], head, licence }
 * `strand` (metres): 0 for one lock per chain along its joints; else a lock per strand of the chain's cards (above).
 */
export function chainsFromGlb(bytes, { strand = 0 } = {}) {
  const { json, bin } = parseGlb(bytes);
  const nodes = json.nodes || [];
  const springs = json.extensions?.VRMC_springBone?.springs || [];
  if (!springs.length) throw new Error('this hair has no spring chains (VRMC_springBone)');
  const parent = new Map();
  nodes.forEach((n, i) => (n.children || []).forEach((c) => parent.set(c, i)));
  const worldCache = new Map();
  const world = (i) => {
    if (worldCache.has(i)) return worldCache.get(i);
    const m = parent.has(i) ? mul(world(parent.get(i)), localOf(nodes[i])) : localOf(nodes[i]);
    worldCache.set(i, m);
    return m;
  };
  // the head: the node named as a head bone, else the parent of the first chain's first joint
  let head = nodes.findIndex((n) => /^(J_Bip_C_Head|Head|head)$/.test(n.name || ''));
  if (head < 0) head = parent.get(springs[0].joints?.[0]?.node) ?? -1;
  const toHead = head >= 0 ? invertAffine(world(head)) : compose();
  const pos = (i) => apply(toHead, apply(world(i), [0, 0, 0]));

  const chains = springs.map((s, k) => {
    const ids = (s.joints || []).map((j) => j.node).filter((i) => Number.isInteger(i) && nodes[i]);
    return { name: s.name || `Chain ${k + 1}`, ids, points: ids.map(pos), dists: ids.map(() => []), owned: 0, drawn: 0, cards: [] };
  }).filter((c) => c.points.length >= 2);

  // each skinned vertex, by the joint that moves it most, to its chain and the segment from that joint
  const owner = new Map(); // node index -> [chain, joint position in it]
  chains.forEach((c, ci) => c.ids.forEach((id, k) => owner.set(id, [ci, k])));
  nodes.forEach((n, ni) => {
    if (n.mesh == null || n.skin == null) return;
    const skin = json.skins?.[n.skin];
    const meshM = mul(toHead, world(ni));
    for (const prim of json.meshes[n.mesh].primitives || []) {
      const a = prim.attributes || {};
      if (a.POSITION == null || a.JOINTS_0 == null || a.WEIGHTS_0 == null) continue;
      const P = readAccessor(json, bin, a.POSITION), J = readAccessor(json, bin, a.JOINTS_0), W = readAccessor(json, bin, a.WEIGHTS_0);
      const count = P.length / 3;
      // only vertices a triangle still uses: a card deleted in the editor (gap plan B15) keeps its vertices, not its faces
      let drawn = null;
      const index = prim.indices != null ? readAccessor(json, bin, prim.indices) : null;
      if (index) { drawn = new Uint8Array(count); for (const i of index) drawn[i] = 1; }
      // strands: each card the index still draws, by the chain most of its vertices hang on
      const table = strand > 0 ? cardTable(P, index, a.TEXCOORD_0 != null ? readAccessor(json, bin, a.TEXCOORD_0) : null) : null;
      const votes = table ? Array.from({ length: table.count }, () => new Map()) : null;
      for (let v = 0; v < count; v++) {
        let best = 0;
        for (let q = 1; q < 4; q++) if (W[v * 4 + q] > W[v * 4 + best]) best = q;
        const node = skin.joints[J[v * 4 + best]];
        const o = owner.get(node);
        if (!o) continue;
        const [ci, k] = o, c = chains[ci];
        c.owned++;
        if (drawn && !drawn[v]) continue;
        c.drawn++;
        if (votes) { const m = votes[table.card[v]]; m.set(ci, (m.get(ci) || 0) + 1); }
        const p = apply(meshM, [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
        const k2 = Math.min(k, c.points.length - 2);
        c.dists[k].push(toSegment(p, c.points[k2], c.points[k2 + 1]));
      }
      if (!table) continue;
      const at = (i) => apply(meshM, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
      votes.forEach((m, card) => {
        if (!m.size) return; // not drawn, or on no chain
        const ci = [...m.entries()].reduce((b, e) => (e[1] > b[1] ? e : b))[0];
        let rings = table.rings[card];
        if (!rings || rings.length < 2) { chains[ci].unread = true; return; }
        const centre = (r) => { const q = [0, 0, 0]; for (const i of r) { const p = at(i); for (let d = 0; d < 3; d++) q[d] += p[d] / r.length; } return q; };
        let cen = rings.map(centre);
        // root first: the end farther from the chain's tip (HairDeck's chains start partway down, below the crown where
        // the cards start, so the end nearer the first joint can be the tip)
        const tip = chains[ci].points[chains[ci].points.length - 1];
        if (len(sub(cen[cen.length - 1], tip)) > len(sub(cen[0], tip))) { rings = [...rings].reverse(); cen = cen.reverse(); }
        const { line, length } = resample(cen);
        // each vertex with how far along the card it sits (0 root … 1 tip), by its ring
        const verts = rings.flatMap((r, k) => r.map((i) => [at(i), k / (rings.length - 1)]));
        chains[ci].cards.push({ line, length, verts });
      });
    }
  });

  const MIN = 0.003, MAX = 0.04;
  const clamp = (x) => Math.min(MAX, Math.max(MIN, x));
  // a strand: the mean of its cards' lines (each resampled root to tip), as wide as its cards' vertices lie from it
  const strandOf = (c, group, n) => {
    const line = Array.from({ length: N }, (_, i) => [0, 1, 2].map((d) => group.reduce((t, g) => t + g.line[i][d], 0) / group.length));
    const L = group.reduce((t, g) => t + g.length, 0) / group.length;
    const parts = [[], [], []]; // root, middle and tip thirds
    for (const g of group) for (const [p, f] of g.verts) {
      const x = f * (N - 1), i = Math.min(N - 2, Math.floor(x));
      parts[Math.min(2, Math.floor(f * 3))].push(toSegment(p, line[i], line[i + 1]));
    }
    const [root, mid, tip] = parts.map((d) => clamp(percentile(d, 0.8) ?? MIN));
    // anchors about every 4 cm along it, 3 to 10 (the document draws a smooth curve through them)
    const anchors = Math.max(3, Math.min(10, Math.round(L / 0.04) + 1));
    return {
      name: n > 1 ? `${c.name}.${String.fromCharCode(97 + Math.min(25, n - 1))}` : c.name, points: resample(line, anchors).line,
      radii: [root, Math.min(mid, root * 1.2), Math.max(MIN, Math.min(tip, root))], place: placeOf(c.points[0]), from: c.name, cards: group.length, length: L,
    };
  };
  // a chain whose cards were all deleted makes no lock (one that never carried vertices still does, as before)
  const out = chains.filter((c) => !(c.owned > 0 && c.drawn === 0)).flatMap((c) => {
    if (strand > 0 && c.cards.length && !c.unread) {
      const groups = groupCards(c.cards, strand);
      groups.sort((g, h) => Math.min(...g.map((x) => x.line[0][0])) - Math.min(...h.map((x) => x.line[0][0]))); // left to right
      return groups.map((g, i) => strandOf(c, g, groups.length > 1 ? i + 1 : 1));
    }
    // the lock's half-width at each joint: most of its vertices lie within it
    const at = c.dists.map((d) => percentile(d, 0.8));
    const known = at.map((x, i) => [x, i]).filter(([x]) => x != null);
    const near = (i) => (known.length ? known.reduce((b, k) => (Math.abs(k[1] - i) < Math.abs(b[1] - i) ? k : b))[0] : 0.012);
    const r = at.map((x, i) => clamp(x ?? near(i)));
    const last = Math.max(0, r.length - 2); // the end node carries no vertices of its own
    const root = r[0], tip = Math.min(r[last], root), mid = r[Math.floor(last / 2)];
    return [{ name: c.name, points: c.points, radii: [root, Math.min(mid, root * 1.2), Math.max(MIN, tip)], place: placeOf(c.points[0]), from: c.name, cards: 0 }];
  });
  const extras = json.asset?.extras?.mes || json.asset?.extras || {};
  return { chains: out, head: head >= 0 ? nodes[head].name : null, headWorld: head >= 0 ? world(head) : compose(), licence: { copyright: json.asset?.copyright || '', licence: extras.license || '', notice: extras.notice || '' } };
}

/** The joints a set of locks would take in the rig (jointsFor each, by its length along its points). */
export function jointsOf(chains) {
  return chains.reduce((t, c) => {
    let L = 0;
    for (let k = 1; k < c.points.length; k++) L += len(sub(c.points[k], c.points[k - 1]));
    return t + jointsFor(L);
  }, 0);
}

export const STRAND_DEFAULTS = Object.freeze({ cap: 0.015, budget: 512, step: 1.5, widest: 0.1 });

/**
 * A generated hair as strands (B17): chainsFromGlb with `strand` at `cap`, widened by `step` while the locks' joints
 * would take more than `budget` (half the rig's 1024, leaving the rest for drawn locks, crowns and curtains) or a place
 * would have more locks than a group holds (128); past `widest`, one lock per chain. → chainsFromGlb's result, with
 * `strand` (the cap used, 0 for one per chain) and `joints`.
 */
export function strandsFromGlb(bytes, { cap = STRAND_DEFAULTS.cap, budget = STRAND_DEFAULTS.budget, step = STRAND_DEFAULTS.step, widest = STRAND_DEFAULTS.widest } = {}) {
  const fits = (r) => jointsOf(r.chains) <= budget && ['fringe', 'sides', 'back'].every((pl) => r.chains.filter((c) => c.place === pl).length <= 128);
  for (let s = cap; s <= widest; s *= step) {
    const r = chainsFromGlb(bytes, { strand: s });
    if (fits(r)) return { ...r, strand: s, joints: jointsOf(r.chains) };
  }
  const r = chainsFromGlb(bytes);
  return { ...r, strand: 0, joints: jointsOf(r.chains) };
}

export const GENERATED_GROUPS = Object.freeze([
  { place: 'fringe', name: 'Fringe (generated)' },
  { place: 'sides', name: 'Sides (generated)' },
  { place: 'back', name: 'Back (generated)' },
]);

/**
 * Add a generated hair's chains to a document as profile locks, one non-mirrored group per place named for where they
 * came from (PRD Q7: the origin stays visible). `api`: document.js's { addGroup, addCurve, addTube }. → counts
 */
export function addChainsToDocument(doc, chains, api, { color = '#6b4a3a', profile = 'Quad' } = {}) {
  const groups = {};
  for (const g of GENERATED_GROUPS) {
    if (!chains.some((c) => c.place === g.place)) continue;
    groups[g.place] = api.addGroup(doc, { name: g.name, color });
  }
  let locks = 0;
  for (const c of chains) {
    const g = groups[c.place];
    const curve = api.addCurve(doc, c.points, { group: g.id });
    const tube = api.addTube(doc, curve.id, { profile, radius: c.radii[0] });
    // lying flat on the head (B20): a strand starts at the crown, where V1's frames stand its profile up like a fin
    if (tube) { tube.r = [...c.radii]; tube.face = 'head'; locks++; }
  }
  return { groups: Object.keys(groups).length, locks };
}
