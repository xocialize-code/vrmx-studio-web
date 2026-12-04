// A generated hair (PRD 2.0 §2.7, H2-32): a GLB or VRM hair from the generative hair creator (HairDeck through Gaea, a
// skinned mesh with spring chains and an MToon material), opened into the viewport as a guide to draw over, shown
// see-through, solid or as wires, hidden like a reference, and never written into the hair item.
//
// It can also be shaped with three brushes (move, smooth, inflate) and written back out as a GLB: only its vertex
// positions and normals change, written into the file it came from, so its bones, spring chains, material and licence
// record ("Built with DINOv3") travel with it unchanged.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parseGlb, buildGlb, bufferViewRange } from '../vendor/vrmxa-core/glb.js';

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
  const loader = new GLTFLoader();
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
     * sized there; null puts it back where it was made. Only the guide moves: exportGlb keeps the file's placement.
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
    /** The GLB it came from with its positions and normals as they are now (min/max updated); nothing else changes. */
    exportGlb() {
      const edits = meshes.filter((m) => m.userData.source).map((m) => ({
        mesh: m.userData.source.mesh, primitive: m.userData.source.primitive,
        position: m.geometry.attributes.position?.array, normal: m.geometry.attributes.normal?.array,
      }));
      return patchGlb(u8, edits);
    },
    dispose() {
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
 * stay as they were. edits: [{ mesh, primitive, position: Float32Array, normal?: Float32Array }].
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
        for (let k = 0; k < 3; k++) {
          const val = data[i * 3 + k];
          dv.setFloat32(at + k * 4, val, true);
          if (val < lo[k]) lo[k] = val;
          if (val > hi[k]) hi[k] = val;
        }
      }
      if (name === 'POSITION') { acc.min = lo; acc.max = hi; }
    }
  }
  jsonOut.asset = { ...jsonOut.asset, extras: { ...(jsonOut.asset?.extras || {}), editedWith: 'VRMXA Hair Editor 2.0 (web)' } };
  return buildGlb(jsonOut, out);
}

// ---- fitting a generated hair to a head ----
/** The surface radius in a direction (head-bone space, unit) from a headField, bilinear, skipping misses; null if none. */
function radiusAt(field, d) {
  const { rows, cols, r } = field;
  const phi = Math.acos(Math.max(-1, Math.min(1, d.y)));
  let th = Math.atan2(d.x, d.z); if (th < 0) th += Math.PI * 2;
  const fi = Math.max(0, Math.min(rows - 1.001, (phi / Math.PI) * rows - 0.5)), fj = (th / (Math.PI * 2)) * cols;
  const i0 = Math.floor(fi), j0 = Math.floor(fj) % cols, i1 = Math.min(rows - 1, i0 + 1), j1 = (j0 + 1) % cols;
  const a = fi - i0, b = fj - Math.floor(fj);
  let sum = 0, wsum = 0;
  for (const [i, j, w] of [[i0, j0, (1 - a) * (1 - b)], [i0, j1, (1 - a) * b], [i1, j0, a * (1 - b)], [i1, j1, a * b]]) {
    const v = r[i * cols + j];
    if (v > 0 && w > 0) { sum += v * w; wsum += w; }
  }
  return wsum > 0 ? sum / wsum : null;
}

/**
 * Fit a generated hair to the head (`field` from stage.headField): every vertex closer to the head's centre than its
 * surface plus `margin` (inside the head, or touching it) is pushed out to that distance along the line from the centre;
 * with `snug` (0–1), vertices floating within `band` above it are drawn in towards it, most at the surface, none at the
 * band's edge. Works on the guide as it is placed. → { pushed, snugged, deepest (m), records: undo records per mesh }
 */
export function fitToScalp(guide, field, { margin = 0.002, snug = 0, band = 0.025 } = {}) {
  const C = new THREE.Vector3(...field.centre);
  const inv = new THREE.Matrix4().fromArray(field.basis).invert(); // world → head-bone directions
  const v = new THREE.Vector3(), d = new THREE.Vector3(), dh = new THREE.Vector3();
  let pushed = 0, snugged = 0, deepest = 0;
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
  return { pushed, snugged, deepest, records };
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
    let t = cache.get(mesh.geometry);
    if (!t) { t = weld(mesh.geometry); cache.set(mesh.geometry, t); }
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
    /** Put a mesh's positions back (an undo record from end()). */
    restore(rec) {
      const pos = rec.mesh.geometry.attributes.position;
      const now = pos.array.slice();
      pos.array.set(rec.before);
      finish(rec.mesh);
      return { ...rec, before: now };
    },
  };
}
