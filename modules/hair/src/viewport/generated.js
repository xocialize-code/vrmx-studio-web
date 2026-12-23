// A generated hair (PRD 2.0 §2.7, H2-32): a GLB or VRM hair from the generative hair creator (HairDeck through Gaea, a
// skinned mesh with spring chains and an MToon material), opened into the viewport as a guide to draw over, shown
// see-through, solid or as wires, hidden like a reference, and never written into the hair item.
//
// It can also be shaped with three brushes (move, smooth, inflate) and written back out as a GLB: only its vertex
// positions and normals change, written into the file it came from, so its bones, spring chains, material and licence
// record ("Built with DINOv3") travel with it unchanged.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parseGlb, buildGlb, bufferViewRange, readAccessor } from '../../../../../vrmx-core/src/glb.js';
import { radiusAt, warpFit } from '../core/fitAround.js';
import { cardTable, withoutCards, withoutInnerWalls, trianglesOf, shortenCards as shortenCardPoints } from '../core/cards.js';

/** What a GLB says about itself, read from its JSON: meshes, size, bones, spring chains and its licence record. */
export function describeGlb(bytes) {
  const { json } = parseGlb(bytes);
  let verts = 0, tris = 0;
  for (const m of json.meshes || []) for (const p of m.primitives || []) {
    verts += json.accessors?.[p.attributes?.POSITION]?.count || 0;
    tris += Math.floor((p.indices != null ? json.accessors[p.indices].count : json.accessors?.[p.attributes?.POSITION]?.count || 0) / 3);
  }
  const springs = json.extensions?.VRMC_springBone?.springs || [];
  const chainLens = springs.map((s) => (s.joints || []).length);
  const extras = json.asset?.extras?.mes || json.asset?.extras || {};
  return {
    meshes: (json.meshes || []).length,
    verts, tris,
    joints: (json.skins || []).reduce((s, k) => s + (k.joints?.length || 0), 0),
    springs: springs.length,
    chainMin: chainLens.length ? Math.min(...chainLens) : 0,
    chainMax: chainLens.length ? Math.max(...chainLens) : 0,
    colliders: (json.extensions?.VRMC_springBone?.colliders || []).length,
    materials: (json.materials || []).map((m) => m.name || 'material'),
    mtoon: (json.extensionsUsed || []).includes('VRMC_materials_mtoon'),
    generator: json.asset?.generator || '',
    copyright: json.asset?.copyright || '',
    licence: extras.license || extras.licence || '',
    attribution: extras.attribution || '',
    notice: extras.notice || '',
    model: extras.model || '',
    aiGenerated: !!extras.ai_generated,
  };
}

/** Load a generated hair from its bytes. → the guide: { object, meshes, info, name, setLook(o), exportGlb(), … } */
export async function loadGenerated(bytes, name = 'Generated hair') {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const info = describeGlb(u8);
  const { exactPictures, drawable } = await import('@vrmxg/pictures'); // here: the checks read this file in plain Node, without the engine
  const loader = new GLTFLoader();
  loader.register(exactPictures);
  const gltf = await loader.parseAsync(u8.slice().buffer, '');
  const object = gltf.scene;
  object.name = 'generated-hair';
  const meshes = [];
  object.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    // the brushes and the writer work on plain arrays: interleaved attributes are copied out
    for (const a of ['position', 'normal']) { const att = o.geometry.attributes[a]; if (att?.isInterleavedBufferAttribute) o.geometry.setAttribute(a, att.clone()); }
    o.userData.original = o.material;
    meshes.push(o);
  });
  // which primitive of the file each mesh came from: written back to by exportGlb
  const assoc = gltf.parser.associations;
  for (const m of meshes) {
    const a = assoc.get(m);
    m.userData.source = a ? { mesh: a.meshes, primitive: a.primitives ?? 0 } : null;
  }
  // its cards (gap plan B15), numbered once from the file's own mesh so the numbers stay through every later edit
  for (const m of meshes) {
    const g = m.geometry, idx = g.index?.array || null;
    const uv = g.attributes.uv?.array || null;
    let rank = null;
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    if (m.isSkinnedMesh && si && sw) {
      const depth = m.skeleton.bones.map((b) => { let d = 0; for (let o = b.parent; o?.isBone; o = o.parent) d++; return d; });
      rank = new Float32Array(si.count);
      for (let v = 0; v < si.count; v++) {
        let sum = 0, w = 0;
        for (let k = 0; k < 4; k++) { const wk = sw.getComponent(v, k); sum += (depth[si.getComponent(v, k)] ?? 0) * wk; w += wk; }
        rank[v] = w > 0 ? sum / w : 0;
      }
    }
    m.userData.cards = { table: cardTable(g.attributes.position.array, idx, uv, rank), indexCount: idx ? idx.length : 0 };
  }
  const picked = new Map(); // mesh → Set of card numbers
  const lightMat = new THREE.MeshBasicMaterial({ color: '#ffb020', wireframe: true, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
  function relight() {
    for (const m of meshes) {
      let l = m.userData.cardLight;
      const set = picked.get(m);
      if (!set?.size || !m.geometry.index) { if (l) { l.removeFromParent(); l.geometry.dispose(); m.userData.cardLight = null; } continue; }
      if (!l) {
        l = new THREE.Mesh(new THREE.BufferGeometry(), lightMat);
        l.name = 'card-light'; l.renderOrder = 20; l.frustumCulled = false; l.userData.overlay = true;
        m.add(l); m.userData.cardLight = l;
      }
      l.geometry.setAttribute('position', m.geometry.attributes.position);
      l.geometry.setIndex(new THREE.BufferAttribute(trianglesOf(m.geometry.index.array, m.userData.cards.table, set), 1));
    }
  }
  const looks = new Map();
  const ghostColour = new THREE.Color('#b9c4d6');
  function material(o, mode, opacity, tint) {
    const base = o.userData.original;
    const map = base?.map || null;
    if (mode === 'wire') return new THREE.MeshBasicMaterial({ color: '#7fd0ff', wireframe: true, transparent: true, opacity: Math.max(0.15, opacity * 0.8), depthWrite: false });
    const m = new THREE.MeshStandardMaterial({ map, color: tint ? ghostColour : '#ffffff', roughness: 0.7, metalness: 0, side: THREE.DoubleSide, transparent: mode === 'ghost', opacity: mode === 'ghost' ? opacity : 1, depthWrite: mode !== 'ghost' });
    return m;
  }
  const guide = {
    name, object, meshes, info, bytes: u8,
    look: { mode: 'ghost', opacity: 0.45, visible: true, tint: false },
    edited: false,
    /** The hair's texture as a 2D canvas draws it, or null. */
    get picture() { return drawable(meshes[0]?.userData.original?.map?.image ?? null); },
    get vertCount() { return meshes.reduce((s, m) => s + m.geometry.attributes.position.count, 0); },
    get triCount() { return meshes.reduce((s, m) => s + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0); },
    setLook(o = {}) {
      Object.assign(guide.look, o);
      object.visible = guide.look.visible;
      for (const m of meshes) {
        const old = looks.get(m);
        const next = material(m, guide.look.mode, guide.look.opacity, guide.look.tint);
        m.material = next;
        m.renderOrder = guide.look.mode === 'ghost' ? 5 : 0;
        looks.set(m, next);
        if (old && old !== m.userData.original) old.dispose();
      }
    },
    /**
     * Where the guide sits: { t: [x, y, z] metres, r: [x, y, z] degrees, s } moved, turned about Spec's head bone and
     * sized there; null puts it back where it was made. Only the guide moves; exportGlb({ bake: true }) writes it in.
     */
    // pl: { t: [x, y, z] metres, r: [x, y, z] degrees, s: a number or [x, y, z], pivot: [x, y, z] (world; the head bone),
    // fit: a column-major 4×4 applied first (Fit to head) or null }: M = T(pivot + t) · R · S · T(−pivot) · fit
    setPlacement(pl) {
      if (!pl) { object.matrixAutoUpdate = true; object.position.set(0, 0, 0); object.rotation.set(0, 0, 0); object.scale.set(1, 1, 1); object.updateMatrix(); return; }
      const pivot = new THREE.Vector3(...(pl.pivot || [0, 1.3716, -0.0247]));
      const d = THREE.MathUtils.degToRad;
      const s = Array.isArray(pl.s) ? pl.s : [pl.s ?? 1, pl.s ?? 1, pl.s ?? 1];
      const m = new THREE.Matrix4().makeTranslation(pl.t[0] + pivot.x, pl.t[1] + pivot.y, pl.t[2] + pivot.z)
        .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(d(pl.r[0]), d(pl.r[1]), d(pl.r[2]), 'XYZ')))
        .multiply(new THREE.Matrix4().makeScale(s[0], s[1], s[2]))
        .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
      if (pl.fit) m.multiply(new THREE.Matrix4().fromArray(pl.fit));
      object.matrixAutoUpdate = false;
      object.matrix.copy(m);
      object.matrixWorldNeedsUpdate = true;
    },
    /** Whether it has been moved, turned or sized from where it was made. */
    get placed() { return !object.matrixAutoUpdate && !object.matrix.equals(new THREE.Matrix4()); },
    /**
     * The GLB it came from with its positions and normals as they are now (min/max updated); nothing else changes.
     * With `bake`, its placement (Fit to head, the handles, the sliders) is baked in too: the file then sits where the
     * guide is shown (bakePlacement). With `walls: false`, HairDeck's walls inside the cards are left out (core/cards.js
     * withoutInnerWalls): for a file that is finished. The project's own copy keeps them, as the file it came from does.
     */
    exportGlb({ bake = false, walls = true } = {}) {
      const edits = meshes.filter((m) => m.userData.source).map((m) => {
        const now = m.geometry.index?.array, cards = m.userData.cards;
        const index = now && cards && !walls ? withoutInnerWalls(now, cards.table) : now;
        return {
          mesh: m.userData.source.mesh, primitive: m.userData.source.primitive,
          position: m.geometry.attributes.position?.array, normal: m.geometry.attributes.normal?.array,
          index: cards && index && index.length !== cards.indexCount ? index : null,
        };
      });
      const patched = patchGlb(u8, edits);
      return bake && guide.placed ? bakePlacement(patched, object.matrix.toArray(), { original: u8 }) : patched;
    },
    // ---- cards (gap plan B15) ----
    /** How many cards are picked. */
    get cardsPicked() { let n = 0; for (const s of picked.values()) n += s.size; return n; },
    /** How many cards the hair has (deleted ones included). */
    get cardCount() { return meshes.reduce((n, m) => n + (m.userData.cards?.table.count || 0), 0); },
    /**
     * Pick the card of a hit ({ object: a guide mesh, face }, three.js's raycast): alone, or added to the others (`add`; a picked card
     * is let go). → the card number, or null.
     */
    pickCard(hit, add = false) {
      const m = hit?.object, info = m?.userData.cards;
      if (!info || !hit.face) return null;
      const c = info.table.card[hit.face.a];
      if (c == null) return null;
      if (!add) picked.clear();
      const set = picked.get(m) || new Set();
      if (add && set.has(c)) set.delete(c); else set.add(c);
      picked.set(m, set);
      relight();
      return c;
    },
    clearCards() { if (picked.size) { picked.clear(); relight(); } },
    /** Re-draw the light after the mesh changed under it (undo, redo, the brushes). */
    relightCards: relight,
    /**
     * Delete the picked cards: their triangles leave the index, their vertices stay (so the file's other parts keep
     * their numbers). Refused if it would leave a mesh with nothing. → undo records [{ mesh, index, kind }] or null.
     */
    deleteCards() {
      const plan = [];
      for (const [m, set] of picked) {
        if (!set.size || !m.geometry.index) continue;
        const next = withoutCards(m.geometry.index.array, m.userData.cards.table, set);
        if (!next) return null;
        plan.push([m, next]);
      }
      if (!plan.length) return null;
      const records = plan.map(([m, next]) => {
        const old = m.geometry.index.array;
        m.geometry.setIndex(new THREE.BufferAttribute(next, 1));
        m.geometry.computeBoundingSphere();
        return { mesh: m, index: old, kind: 'cards' };
      });
      picked.clear(); relight();
      guide.edited = true;
      return records;
    },
    /** Shorten the picked cards to `keep` (0–1) of their length (core/cards.js). → { records, skipped } or null. */
    shortenCards(keep) {
      const records = [];
      let skipped = 0;
      for (const [m, set] of picked) {
        if (!set.size) continue;
        const pos = m.geometry.attributes.position;
        const before = pos.array.slice();
        const r = shortenCardPoints(before, m.userData.cards.table, set, keep);
        skipped += r.skipped;
        if (!r.shortened) continue;
        pos.array.set(r.points);
        pos.needsUpdate = true;
        m.geometry.computeVertexNormals();
        m.geometry.computeBoundingSphere();
        records.push({ mesh: m, before, kind: 'shorten' });
      }
      if (!records.length) return null;
      guide.edited = true;
      return { records, skipped };
    },
    dispose() {
      picked.clear(); relight(); lightMat.dispose();
      object.removeFromParent();
      object.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach((x) => x.dispose()); } });
    },
  };
  guide.setLook();
  return guide;
}

/**
 * A GLB with new vertex positions and normals written over its own (Float32 VEC3 accessors of the same count only), the
 * POSITION min/max updated, and nothing else touched: bones, spring chains, materials, textures and the licence record
 * stay as they were. edits: [{ mesh, primitive, position: Float32Array, normal?: Float32Array, index? }].
 * A normal of no length isn't written: worked out again, a vertex has none when no triangle with an area uses it (a card
 * HairDeck made with no size, a deleted card), and glTF allows only unit ones. The file's own stays there, or up if that
 * has no length either.
 * `index` (gap plan B15, cards deleted): triangle indices no more than the file's, written over the start of its own
 * index accessor, whose count (and min/max) change to match; the bytes after stay, unused.
 */
export function patchGlb(bytes, edits) {
  const { json, bin } = parseGlb(bytes);
  const out = new Uint8Array(bin);
  const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const jsonOut = structuredClone(json);
  for (const e of edits) {
    const prim = jsonOut.meshes?.[e.mesh]?.primitives?.[e.primitive];
    if (!prim) continue;
    for (const [name, data] of [['POSITION', e.position], ['NORMAL', e.normal]]) {
      const ai = prim.attributes[name];
      if (ai == null || !data) continue;
      const acc = jsonOut.accessors[ai];
      if (acc.componentType !== 5126 || acc.type !== 'VEC3' || acc.count * 3 !== data.length || acc.sparse) continue;
      const range = bufferViewRange(json, bin, acc.bufferView);
      const stride = range.stride || 12;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < acc.count; i++) {
        const at = range.start + (acc.byteOffset || 0) + i * stride;
        if (name === 'NORMAL' && !(Math.hypot(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]) > 0)) {
          const own = [0, 4, 8].map((k) => dv.getFloat32(at + k, true));
          if (!(Math.hypot(...own) > 0)) [0, 1, 0].forEach((val, k) => dv.setFloat32(at + k * 4, val, true));
          continue;
        }
        for (let k = 0; k < 3; k++) {
          const val = data[i * 3 + k];
          dv.setFloat32(at + k * 4, val, true);
          if (val < lo[k]) lo[k] = val;
          if (val > hi[k]) hi[k] = val;
        }
      }
      if (name === 'POSITION') { acc.min = lo; acc.max = hi; }
    }
    if (e.index && prim.indices != null) {
      const acc = jsonOut.accessors[prim.indices];
      const set = { 5121: 'setUint8', 5123: 'setUint16', 5125: 'setUint32' }[acc.componentType];
      const size = { 5121: 1, 5123: 2, 5125: 4 }[acc.componentType];
      if (set && !acc.sparse && e.index.length && e.index.length <= json.accessors[prim.indices].count && e.index.length % 3 === 0) {
        const range = bufferViewRange(json, bin, acc.bufferView);
        const at = range.start + (acc.byteOffset || 0);
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < e.index.length; i++) { const v = e.index[i]; dv[set](at + i * size, v, true); if (v < lo) lo = v; if (v > hi) hi = v; }
        acc.count = e.index.length;
        if (acc.min) acc.min = [lo];
        if (acc.max) acc.max = [hi];
      }
    }
  }
  jsonOut.asset = { ...jsonOut.asset, extras: { ...(jsonOut.asset?.extras || {}), editedWith: 'VRMXA Hair Editor 2.0 (web)' } };
  return buildGlb(jsonOut, out);
}

// ---- baking the placement into the file (gap plan A1) ----
/**
 * A GLB with a placement (`matrix`, world, column-major 4×4: where Fit to head, the handles and the sliders put it)
 * baked in, so the file sits where the guide is shown:
 * - vertex positions and normals move by the matrix (normals by its inverse transpose);
 * - the skin's root bone (the head, which merges onto the wearer's head) stays where it is; every other bone moves to
 *   where the matrix takes it and keeps its world rotation (a size per axis has no rotation to carry);
 * - the inverse bind matrices are worked out again, so the mesh is bound at rest exactly as before;
 * - colliders' radii scale by the matrix's average size; each spring joint's by that size times how much the piece of
 *   lock it carries grew or shrank under the vertex edits, measured where the hair ends up (Fit to head's warp keeps a
 *   free length's size, so its springs keep about theirs).
 * Materials, textures, spring settings and the licence record are untouched. Throws if the file's skins don't share
 * one bind space (not seen in a generated hair). → Uint8Array
 */
export function bakePlacement(bytes, matrix, { original = null } = {}) {
  const { json, bin } = parseGlb(bytes);
  const M = new THREE.Matrix4().fromArray(matrix);
  const out = new Uint8Array(bin);
  const jsonOut = structuredClone(json);
  const nodes = jsonOut.nodes || [];
  const localOf = (n) => (n.matrix ? new THREE.Matrix4().fromArray(n.matrix)
    : new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1]))));
  const parent = new Array(nodes.length).fill(-1);
  nodes.forEach((n, i) => (n.children || []).forEach((c) => { parent[c] = i; }));
  const order = []; // parents before children
  const visit = (i) => { order.push(i); for (const c of nodes[i].children || []) visit(c); };
  nodes.forEach((n, i) => { if (parent[i] < 0) visit(i); });
  const world = new Array(nodes.length);
  for (const i of order) world[i] = parent[i] < 0 ? localOf(nodes[i]) : world[parent[i]].clone().multiply(localOf(nodes[i]));

  const write = (ai, data) => {
    const acc = jsonOut.accessors[ai];
    if (acc.componentType !== 5126 || acc.sparse) throw new Error(`accessor ${ai} isn't plain float data`);
    const nc = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
    const range = bufferViewRange(json, bin, acc.bufferView);
    const stride = range.stride || nc * 4;
    const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
    for (let i = 0; i < acc.count; i++) for (let k = 0; k < nc; k++) dv.setFloat32(range.start + (acc.byteOffset || 0) + i * stride + k * 4, data[i * nc + k], true);
    if (acc.min && acc.max && nc <= 4) {
      const lo = new Array(nc).fill(Infinity), hi = new Array(nc).fill(-Infinity);
      for (let i = 0; i < acc.count; i++) for (let k = 0; k < nc; k++) { const v = data[i * nc + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
      acc.min = lo; acc.max = hi;
    }
  };
  const readF = (ai) => { const a = readAccessor(json, bin, ai); return Float32Array.from(a.data ?? a); };

  // the bones: each skin's root stays; the rest move with the matrix, keeping their world rotation, and with the mesh
  // where it was edited (`original`: the file before its vertex edits): a joint first follows the weighted mean move of
  // the vertices it carries, so a chain stays inside its lock after Fit to head's warp, Fit to scalp or a brush
  const moved = new Map(); // node → its new world matrix
  const bindOf = new Map(); // skin → { B: joint world · inverse bind, per joint }
  const followed = original ? meshFollow(json, bin, original, M) : null;
  const follow = followed?.moves; // skin → per joint: world move, or null
  for (const [si, skin] of (jsonOut.skins || []).entries()) {
    const ibm = skin.inverseBindMatrices != null ? readF(skin.inverseBindMatrices) : null;
    const B = skin.joints.map((j, k) => world[j].clone().multiply(ibm ? new THREE.Matrix4().fromArray(ibm, k * 16) : new THREE.Matrix4()));
    bindOf.set(si, B);
    const joints = new Set(skin.joints);
    const ofJoint = follow?.get(si);
    const shift = new Map(); // node → world move it follows (inherited down a chain where a joint carries no vertices)
    for (const j of order) {
      if (!joints.has(j) || !joints.has(parent[j])) continue; // not in this skin, or the root (the head): stays
      const own = ofJoint?.[skin.joints.indexOf(j)];
      const d = own || shift.get(parent[j]) || null;
      if (d) shift.set(j, d);
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
      world[j].decompose(p, q, sc);
      if (d) p.add(d);
      moved.set(j, new THREE.Matrix4().compose(p.applyMatrix4(M), q, new THREE.Vector3(1, 1, 1)));
    }
  }
  const world2 = new Array(nodes.length);
  for (const i of order) {
    world2[i] = moved.get(i) || (parent[i] < 0 ? world[i].clone() : world2[parent[i]].clone().multiply(localOf(nodes[i])));
    if (!moved.has(i)) continue;
    const local = (parent[i] < 0 ? new THREE.Matrix4() : world2[parent[i]].clone().invert()).multiply(world2[i]);
    const t = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    local.decompose(t, q, sc);
    const n = nodes[i];
    delete n.matrix;
    n.translation = t.toArray();
    if (Math.abs(q.w) < 1 - 1e-9) n.rotation = q.toArray(); else delete n.rotation;
    if ([sc.x, sc.y, sc.z].some((v) => Math.abs(v - 1) > 1e-5)) n.scale = sc.toArray(); else delete n.scale;
  }
  for (const [si, skin] of (jsonOut.skins || []).entries()) {
    if (skin.inverseBindMatrices == null) continue;
    const B = bindOf.get(si), ibm = new Float32Array(skin.joints.length * 16);
    skin.joints.forEach((j, k) => world2[j].clone().invert().multiply(B[k]).toArray(ibm, k * 16));
    write(skin.inverseBindMatrices, ibm);
  }

  // the vertices: in a skinned mesh's bind space (B: the same for every joint), else in the mesh node's own space
  const done = new Set();
  nodes.forEach((n, i) => {
    if (n.mesh == null) return;
    let space;
    if (n.skin != null) {
      const B = bindOf.get(n.skin);
      if (B.some((b) => !b.equals(B[0]) && b.elements.some((v, k) => Math.abs(v - B[0].elements[k]) > 1e-4))) throw new Error('the skin\'s joints are bound in different spaces');
      space = B[0];
    } else space = world[i];
    const L = space.clone().invert().multiply(M).multiply(space); // the move, in the vertices' own space
    const N = new THREE.Matrix3().getNormalMatrix(L);
    for (const prim of jsonOut.meshes[n.mesh].primitives) {
      for (const [name, normal] of [['POSITION', false], ['NORMAL', true]]) {
        const ai = prim.attributes[name];
        if (ai == null || done.has(ai)) continue;
        done.add(ai);
        const a = readF(ai), v = new THREE.Vector3();
        for (let k = 0; k < a.length; k += 3) {
          v.set(a[k], a[k + 1], a[k + 2]);
          if (normal) v.applyMatrix3(N).normalize(); else v.applyMatrix4(L);
          a[k] = v.x; a[k + 1] = v.y; a[k + 2] = v.z;
        }
        write(ai, a);
      }
    }
  });

  // radii grow with the hair: a spring joint's with its own piece of lock (its spread under the edits, times the
  // matrix's size); a joint that carries no vertices takes the one before it in its spring, else the one after
  const grow = Math.cbrt(Math.abs(new THREE.Matrix3().setFromMatrix4(M).determinant())) || 1;
  const sb = jsonOut.extensions?.VRMC_springBone;
  const spread = followed?.spread;
  for (const sp of sb?.springs || []) {
    const js = sp.joints || [], own = js.map((j) => spread?.get(j.node) ?? null);
    let last = own.find((r) => r != null) ?? 1;
    js.forEach((j, k) => {
      if (own[k] != null) last = own[k];
      if (typeof j.hitRadius === 'number') j.hitRadius *= grow * last;
    });
  }
  for (const c of sb?.colliders || []) {
    const sh = c.shape?.sphere || c.shape?.capsule;
    if (sh && typeof sh.radius === 'number') sh.radius *= grow;
  }
  jsonOut.asset = { ...jsonOut.asset, extras: { ...(jsonOut.asset?.extras || {}), editedWith: 'VRMXA Hair Editor 2.0 (web)', placementBaked: matrix.map((v) => +v.toFixed(7)) } };
  return buildGlb(jsonOut, out);
}

/**
 * How the vertices of each skinned mesh moved between `original` and the file (`json`, `bin`, the same layout with new
 * positions), as a world move per skin joint: the mean of its vertices' moves, weighted by their skin weights; null for
 * a joint that carries (almost) no weight. Vertices are in the skin's bind space (joint world · inverse bind).
 * Also, per joint node, how much the piece of mesh it carries grew under the edits: its weighted spread (RMS distance
 * from its weighted centre) now over before, both under `M` (the placement), so a piece the edits left alone reads
 * exactly 1; kept within ¼–4; none for a joint with (almost) no weight or no spread.
 * → { moves: Map(skin → (THREE.Vector3 | null)[]), spread: Map(node → ratio) }
 */
function meshFollow(json, bin, original, M = new THREE.Matrix4()) {
  const o = parseGlb(original);
  const read = (g, ai) => { const a = readAccessor(g.json, g.bin, ai); return a.data ?? a; };
  const localOf = (n) => (n.matrix ? new THREE.Matrix4().fromArray(n.matrix)
    : new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1]))));
  const parent = new Array(json.nodes.length).fill(-1);
  json.nodes.forEach((n, i) => (n.children || []).forEach((c) => { parent[c] = i; }));
  const worldOf = (i) => (parent[i] < 0 ? localOf(json.nodes[i]) : worldOf(parent[i]).multiply(localOf(json.nodes[i])));
  const out = new Map(), stats = new Map(); // stats: node → [Σw, Σw·was (3), Σw·|was|², Σw·now (3), Σw·|now|²]
  json.nodes.forEach((n) => {
    if (n.mesh == null || n.skin == null || out.has(n.skin)) return;
    const skin = json.skins[n.skin];
    const ibm = skin.inverseBindMatrices != null ? read({ json, bin }, skin.inverseBindMatrices) : null;
    const bind = worldOf(skin.joints[0]).multiply(ibm ? new THREE.Matrix4().fromArray(ibm, 0) : new THREE.Matrix4());
    const lin = new THREE.Matrix3().setFromMatrix4(bind);
    const placed = new THREE.Matrix3().setFromMatrix4(M).multiply(lin); // bind space → where the hair ends up
    const acc = skin.joints.map(() => [0, 0, 0, 0]);
    for (const prim of json.meshes[n.mesh].primitives) {
      const a = prim.attributes;
      if (a.POSITION == null || a.JOINTS_0 == null || a.WEIGHTS_0 == null) continue;
      const now = read({ json, bin }, a.POSITION), was = read(o, o.json.meshes[n.mesh].primitives[json.meshes[n.mesh].primitives.indexOf(prim)].attributes.POSITION);
      const J = read({ json, bin }, a.JOINTS_0), W = read({ json, bin }, a.WEIGHTS_0);
      const a0 = new THREE.Vector3(), a1 = new THREE.Vector3();
      for (let v = 0; v < now.length / 3; v++) {
        const dx = now[v * 3] - was[v * 3], dy = now[v * 3 + 1] - was[v * 3 + 1], dz = now[v * 3 + 2] - was[v * 3 + 2];
        a0.set(was[v * 3], was[v * 3 + 1], was[v * 3 + 2]).applyMatrix3(placed);
        a1.set(now[v * 3], now[v * 3 + 1], now[v * 3 + 2]).applyMatrix3(placed);
        for (let c = 0; c < 4; c++) {
          const wt = W[v * 4 + c]; if (!wt) continue;
          const e = acc[J[v * 4 + c]]; e[0] += dx * wt; e[1] += dy * wt; e[2] += dz * wt; e[3] += wt;
          const node = skin.joints[J[v * 4 + c]];
          let st = stats.get(node); if (!st) stats.set(node, st = new Float64Array(9));
          st[0] += wt; st[1] += a0.x * wt; st[2] += a0.y * wt; st[3] += a0.z * wt; st[4] += a0.lengthSq() * wt;
          st[5] += a1.x * wt; st[6] += a1.y * wt; st[7] += a1.z * wt; st[8] += a1.lengthSq() * wt;
        }
      }
    }
    out.set(n.skin, acc.map(([x, y, z, wt]) => {
      if (wt < 1e-3) return null;
      const d = new THREE.Vector3(x / wt, y / wt, z / wt).applyMatrix3(lin);
      return d.lengthSq() > 0 ? d : null;
    }));
  });
  const spread = new Map();
  for (const [node, st] of stats) {
    const w = st[0]; if (w < 1e-3) continue;
    const varOf = (o) => st[o + 3] / w - ((st[o] / w) ** 2 + (st[o + 1] / w) ** 2 + (st[o + 2] / w) ** 2);
    const v0 = varOf(1), v1 = varOf(5);
    if (!(v0 > 1e-12) || !(v1 > 0)) continue;
    spread.set(node, Math.min(4, Math.max(0.25, Math.sqrt(v1 / v0))));
  }
  return { moves: out, spread };
}

// ---- fitting a generated hair to a head ----
/**
 * Fit a generated hair to the head (`field` from stage.headField): every vertex closer to the head's centre than its
 * surface plus `margin` (inside the head, or touching it) is pushed out to that distance along the line from the centre;
 * with `snug` (0–1), vertices floating within `band` above it are drawn in towards it, most at the surface, none at the
 * band's edge. Vertices more than `reach` under the surface are left: the field holds the outermost surface along each
 * line, so a point in the open between the head and a shoulder or a T-posed arm reads as deep "inside"; hair really in
 * the head is close under its surface once Fit to head has placed it. Works on the guide as it is placed.
 * → { pushed, snugged, tooDeep, deepest (m), records: undo records per mesh }
 */
export function fitToScalp(guide, field, { margin = 0.002, snug = 0, band = 0.025, reach = 0.03 } = {}) {
  const C = new THREE.Vector3(...field.centre);
  const inv = new THREE.Matrix4().fromArray(field.basis).invert(); // world → head-bone directions
  const v = new THREE.Vector3(), d = new THREE.Vector3(), dh = new THREE.Vector3();
  let pushed = 0, snugged = 0, tooDeep = 0, deepest = 0;
  const records = [];
  guide.object.updateMatrixWorld(true);
  for (const mesh of guide.meshes) {
    const pos = mesh.geometry.attributes.position;
    const before = pos.array.slice();
    const toLocal = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
    let changed = false;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      d.subVectors(v, C);
      const dist = d.length();
      if (dist < 1e-6) continue;
      d.divideScalar(dist);
      dh.copy(d).applyMatrix4(inv).normalize();
      const R = radiusAt(field, dh);
      if (R == null) continue;
      const want = R + margin;
      let next = dist;
      if (dist < want - reach) { tooDeep++; continue; }
      if (dist < want) { next = want; pushed++; deepest = Math.max(deepest, want - dist); }
      else if (snug > 0 && dist < want + band) { const t = 1 - (dist - want) / band; next = dist - (dist - want) * snug * t * t; snugged++; }
      if (next === dist) continue;
      v.copy(C).addScaledVector(d, next).applyMatrix4(toLocal);
      pos.setXYZ(i, v.x, v.y, v.z);
      changed = true;
    }
    if (changed) {
      pos.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
      records.push({ mesh, before, kind: 'fit' });
    }
  }
  if (records.length) guide.edited = true;
  return { pushed, snugged, tooDeep, deepest, records };
}

/**
 * Fit to head with the lengths kept (gap plan A1): the fit's matrix `F` (world) goes on as the guide's placement, as
 * before, and each mesh's vertices are reshaped under it so that, shown, the scalp takes F in full while the free lengths
 * of each card move with their roots instead of swinging out with the size (core/fitAround.js warpFit).
 * place(): puts F on (the caller's placement); called between measuring and writing, so the edits land under it.
 * → { records (one undo step, with Fit to scalp's and the brushes'), free, after: per mesh the positions written }
 */
export function warpGuide(guide, field, F, place) {
  const wasEdited = !!guide.edited;
  guide.object.updateMatrixWorld(true);
  const plans = guide.meshes.map((mesh) => {
    const pos = mesh.geometry.attributes.position, pts = new Float32Array(pos.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); pts[i * 3] = v.x; pts[i * 3 + 1] = v.y; pts[i * 3 + 2] = v.z; }
    return { mesh, w: warpFit(pts, mesh.geometry.index ? mesh.geometry.index.array : null, field, F) };
  });
  place();
  guide.object.updateMatrixWorld(true);
  const records = [], after = [];
  let free = 0;
  for (const { mesh, w } of plans) {
    const pos = mesh.geometry.attributes.position, before = pos.array.slice();
    const toLocal = new THREE.Matrix4().copy(mesh.matrixWorld).invert(), v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.set(w.points[i * 3], w.points[i * 3 + 1], w.points[i * 3 + 2]).applyMatrix4(toLocal); pos.setXYZ(i, v.x, v.y, v.z); }
    pos.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    records.push({ mesh, before, kind: 'fit' });
    after.push(pos.array.slice());
    free += w.free;
  }
  guide.edited = true;
  return { records, free, after, wasEdited };
}

/** Puts back what warpGuide changed, if nothing has touched the meshes since (`after` still matches). → whether it did. */
export function unwarpGuide(guide, warp) {
  if (!warp || warp.records.length !== warp.after.length) return false;
  const same = warp.records.every((r, k) => { const a = r.mesh.geometry.attributes.position.array, b = warp.after[k]; if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; });
  if (!same) return false;
  for (const r of warp.records) {
    const g = r.mesh.geometry;
    g.attributes.position.array.set(r.before);
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
  }
  guide.edited = warp.wasEdited;
  return true;
}

/**
 * Takes warpGuide's reshaping out after other edits (Fit to scalp, the brushes) have changed the hair: each vertex loses
 * the warp's own move, so the later edits stay, and the later undo records (`later`, oldest first) lose it too, so
 * undoing them doesn't bring it back.
 */
export function peelWarp(guide, warp, later = []) {
  warp.records.forEach((r, k) => {
    const g = r.mesh.geometry, pos = g.attributes.position.array, was = r.before, now = warp.after[k];
    for (let i = 0; i < pos.length; i++) pos[i] -= now[i] - was[i];
    for (const rec of later) if (rec.mesh === r.mesh && rec.before?.length === pos.length) for (let i = 0; i < pos.length; i++) rec.before[i] -= now[i] - was[i];
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
  });
}

// ---- brushes on a guide mesh ----
// Points that share a position (UV seams) move as one, so the surface never tears. The brush works in the mesh's own
// space; a skinned hair is edited in its rest pose (which is how the stage shows it).
const _v = new THREE.Vector3();

function weld(geometry) {
  const pos = geometry.attributes.position;
  const key = new Map();
  const ofVert = new Int32Array(pos.count);
  const members = [];
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`;
    let w = key.get(k);
    if (w === undefined) { w = members.length; key.set(k, w); members.push([]); }
    members[w].push(i);
    ofVert[i] = w;
  }
  const nb = Array.from({ length: members.length }, () => new Set());
  const idx = geometry.index ? geometry.index.array : null;
  const triN = idx ? idx.length : pos.count;
  for (let t = 0; t < triN; t += 3) {
    const a = ofVert[idx ? idx[t] : t], b = ofVert[idx ? idx[t + 1] : t + 1], c = ofVert[idx ? idx[t + 2] : t + 2];
    nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b);
  }
  return { ofVert, members, nb: nb.map((s) => [...s]) };
}

/**
 * A brush stroke tool for the guide's meshes. → { begin(hit, e), drag(e), end() → undo record | null }
 * kind: 'move' | 'smooth' | 'inflate'; radius in metres; strength 0–1.
 */
export function createBrush(stage) {
  const cache = new WeakMap();
  let stroke = null;
  const ray = new THREE.Raycaster();
  const ndcOf = (e) => {
    const r = stage.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  function topo(mesh) {
    const key = mesh.geometry.index || mesh.geometry; // a new index (cards deleted) is a new topology
    let t = cache.get(key);
    if (!t) { t = weld(mesh.geometry); cache.set(key, t); }
    return t;
  }
  /** The guide mesh under the pointer: { mesh, point (world), local } or null. */
  function hitAt(meshes, e) {
    ray.setFromCamera(ndcOf(e), stage.camera);
    const h = ray.intersectObjects(meshes.filter((m) => m.visible && m.parent?.visible !== false), false)[0];
    if (!h) return null;
    return { mesh: h.object, point: h.point.clone(), local: h.object.worldToLocal(h.point.clone()) };
  }
  function weightsAround(mesh, local, radius, hardness) {
    const { members } = topo(mesh);
    const pos = mesh.geometry.attributes.position;
    const out = [];
    for (let w = 0; w < members.length; w++) {
      const i = members[w][0];
      _v.fromBufferAttribute(pos, i);
      const d = _v.distanceTo(local);
      if (d >= radius) continue;
      const t = d / radius;
      const f = t < hardness ? 1 : 1 - ((t - hardness) / (1 - hardness));
      out.push([w, f * f * (3 - 2 * f)]);
    }
    return out;
  }
  function setWelded(mesh, w, x, y, z) {
    const pos = mesh.geometry.attributes.position;
    for (const i of topo(mesh).members[w]) pos.setXYZ(i, x, y, z);
  }
  function finish(mesh) {
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    mesh.geometry.computeBoundingBox();
    if (mesh.isSkinnedMesh) mesh.computeBoundingSphere?.();
  }
  function dab(e) {
    const { mesh, kind, radius, strength, hardness } = stroke;
    const pos = mesh.geometry.attributes.position;
    if (kind === 'move') {
      ray.setFromCamera(ndcOf(e), stage.camera);
      const p = ray.ray.intersectPlane(stroke.plane, new THREE.Vector3());
      if (!p) return;
      const local = mesh.worldToLocal(p.clone());
      const d = local.sub(stroke.startLocal);
      for (const [w, f] of stroke.weights) {
        const i = topo(mesh).members[w][0];
        const s = stroke.before.subarray(i * 3, i * 3 + 3);
        setWelded(mesh, w, s[0] + d.x * f, s[1] + d.y * f, s[2] + d.z * f);
      }
      finish(mesh);
      return;
    }
    const h = hitAt([mesh], e);
    if (!h) return;
    const weights = weightsAround(mesh, h.local, radius, hardness);
    const { members, nb } = topo(mesh);
    const nor = mesh.geometry.attributes.normal;
    const next = [];
    for (const [w, f] of weights) {
      const i = members[w][0];
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (kind === 'smooth') {
        let ax = 0, ay = 0, az = 0;
        for (const n of nb[w]) { const j = members[n][0]; ax += pos.getX(j); ay += pos.getY(j); az += pos.getZ(j); }
        const k = nb[w].length || 1, s = f * strength * 0.6;
        next.push([w, x + (ax / k - x) * s, y + (ay / k - y) * s, z + (az / k - z) * s]);
      } else {
        const sign = e.altKey ? -1 : 1, amt = sign * f * strength * radius * 0.05;
        next.push([w, x + nor.getX(i) * amt, y + nor.getY(i) * amt, z + nor.getZ(i) * amt]);
      }
    }
    for (const [w, x, y, z] of next) setWelded(mesh, w, x, y, z);
    finish(mesh);
  }
  return {
    hitAt,
    get active() { return !!stroke; },
    begin(meshes, e, { kind = 'move', radius = 0.02, strength = 0.5, hardness = 0.25 } = {}) {
      const h = hitAt(meshes, e);
      if (!h) return false;
      const mesh = h.mesh;
      const before = mesh.geometry.attributes.position.array.slice();
      const n = stage.camera.getWorldDirection(new THREE.Vector3());
      stroke = { mesh, kind, radius, strength, hardness, before, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, h.point), startLocal: h.local.clone(), weights: kind === 'move' ? weightsAround(mesh, h.local, radius, hardness) : null };
      if (kind !== 'move') dab(e);
      return true;
    },
    drag(e) { if (stroke) dab(e); },
    end() {
      if (!stroke) return null;
      const rec = { mesh: stroke.mesh, before: stroke.before, kind: stroke.kind };
      stroke = null;
      return rec;
    },
    /** Put a mesh's positions back, or its index (cards deleted): an undo record. → the record that undoes this. */
    restore(rec) {
      const g = rec.mesh.geometry;
      if (rec.index) {
        const now = g.index.array;
        g.setIndex(new THREE.BufferAttribute(rec.index, 1));
        finish(rec.mesh);
        return { ...rec, index: now };
      }
      const pos = g.attributes.position;
      const now = pos.array.slice();
      pos.array.set(rec.before);
      finish(rec.mesh);
      return { ...rec, before: now };
    },
  };
}
