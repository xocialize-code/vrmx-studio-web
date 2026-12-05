// A generated hair as locks (PRD 2.0 H2-33): each spring chain of a HairDeck / Gaea hair (a skinned GLB made for Spec)
// gives a lock's centre line; the vertices weighted most to that chain's bones give its width at the root, the middle
// and the tip. The result is ordinary curves with profile locks, ready for the 1.0 tools. No three.js and no DOM, so it
// runs in Node too (scripts/check-generated.mjs).
//
// Space: the chains' joints hang under the file's head node (J_Bip_C_Head, the head bone of the body the hair was made
// for); their positions relative to it are the editor's head-bone space, the space the document is stored in.
import { parseGlb, readAccessor } from '../vendor/vrmxa-core/glb.js';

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

/**
 * The chains of a generated hair (GLB bytes) as locks. → { chains: [{ name, points: [[x,y,z]…] (head-bone space),
 * radii: [root, middle, tip] (metres, half the lock's width), place: 'fringe' | 'sides' | 'back' }], head, licence }
 */
export function chainsFromGlb(bytes) {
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
    return { name: s.name || `Chain ${k + 1}`, ids, points: ids.map(pos), dists: ids.map(() => []), owned: 0, drawn: 0 };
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
      if (prim.indices != null) { drawn = new Uint8Array(count); for (const i of readAccessor(json, bin, prim.indices)) drawn[i] = 1; }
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
        const p = apply(meshM, [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
        const k2 = Math.min(k, c.points.length - 2);
        c.dists[k].push(toSegment(p, c.points[k2], c.points[k2 + 1]));
      }
    }
  });

  const MIN = 0.003, MAX = 0.04;
  const clamp = (x) => Math.min(MAX, Math.max(MIN, x));
  // a chain whose cards were all deleted makes no lock (one that never carried vertices still does, as before)
  const out = chains.filter((c) => !(c.owned > 0 && c.drawn === 0)).map((c) => {
    // the lock's half-width at each joint: most of its vertices lie within it
    const at = c.dists.map((d) => percentile(d, 0.8));
    const known = at.map((x, i) => [x, i]).filter(([x]) => x != null);
    const near = (i) => (known.length ? known.reduce((b, k) => (Math.abs(k[1] - i) < Math.abs(b[1] - i) ? k : b))[0] : 0.012);
    const r = at.map((x, i) => clamp(x ?? near(i)));
    const last = Math.max(0, r.length - 2); // the end node carries no vertices of its own
    const root = r[0], tip = Math.min(r[last], root), mid = r[Math.floor(last / 2)];
    return { name: c.name, points: c.points, radii: [root, Math.min(mid, root * 1.2), Math.max(MIN, tip)], place: placeOf(c.points[0]) };
  });
  const extras = json.asset?.extras?.mes || json.asset?.extras || {};
  return { chains: out, head: head >= 0 ? nodes[head].name : null, headWorld: head >= 0 ? world(head) : compose(), licence: { copyright: json.asset?.copyright || '', licence: extras.license || '', notice: extras.notice || '' } };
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
    if (tube) { tube.r = [...c.radii]; locks++; }
  }
  return { groups: Object.keys(groups).length, locks };
}
