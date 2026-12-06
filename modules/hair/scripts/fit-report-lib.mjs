// Helpers for the fit scripts (fit-report.mjs, check-bake.mjs): a .glb / .vrm at rest, and its head field.
import * as THREE from 'three';
import { parseGlb, readAccessor } from '../../../../vrmx-core/src/glb.js';

/** The meshes of a .glb / .vrm at rest, in world space, and its head bone's world matrix. */
export function loadAtRest(bytes) {
  const { json, bin } = parseGlb(bytes);
  const read = (a) => { const x = readAccessor(json, bin, a); return x.data ?? x; };
  const world = new Array(json.nodes.length);
  const local = (n) => n.matrix ? new THREE.Matrix4().fromArray(n.matrix)
    : new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])));
  const visit = (i, parent) => { world[i] = parent.clone().multiply(local(json.nodes[i])); for (const c of json.nodes[i].children || []) visit(c, world[i]); };
  for (const r of json.scenes[json.scene || 0].nodes) visit(r, new THREE.Matrix4());
  const geometries = [];
  json.nodes.forEach((n, i) => {
    if (n.mesh == null) return;
    for (const p of json.meshes[n.mesh].primitives) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(read(p.attributes.POSITION)), 3));
      if (p.indices != null) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(read(p.indices)), 1));
      if (n.skin == null) g.applyMatrix4(world[i]); // a skinned mesh's positions are its rest pose in the skeleton's space
      geometries.push(g);
    }
  });
  const vrmHead = json.extensions?.VRMC_vrm?.humanoid?.humanBones?.head?.node;
  const head = vrmHead ?? json.nodes.findIndex((n) => /^(J_Bip_C_Head|head)$/i.test(n.name || ''));
  return { geometries, head: head >= 0 ? world[head] : null };
}

/** The head's outer surface seen from 9 cm above its head bone, as the stage measures it (stage.headField). */
export function headField(body, { centre = [0, 0.09, 0], rows = 36, cols = 72, reach = 0.7 } = {}) {
  const C = new THREE.Vector3(...centre).applyMatrix4(body.head);
  const basis = new THREE.Matrix4().extractRotation(body.head);
  const meshes = body.geometries.map((g) => new THREE.Mesh(g));
  const r = new Float32Array(rows * cols).fill(-1), ray = new THREE.Raycaster(), d = new THREE.Vector3();
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const phi = ((i + 0.5) / rows) * Math.PI, th = (j / cols) * Math.PI * 2;
    d.set(Math.sin(phi) * Math.sin(th), Math.cos(phi), Math.sin(phi) * Math.cos(th)).applyMatrix4(basis).normalize();
    ray.set(C.clone().addScaledVector(d, reach), d.clone().negate()); ray.far = reach;
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) r[i * cols + j] = reach - hit.distance;
  }
  return { centre: C.toArray(), basis: basis.toArray(), rows, cols, r };
}


/**
 * A hair file fitted around the head in `field` as the editor's Fit to head does, and written out with the fit baked in:
 * the fit's matrix F, the lengths kept (warpFit) unless `warp` is false, stored as vertex edits under F, then baked with
 * the bones following the mesh. → { bytes, fit (fitAroundHead's result), free (vertices that kept their shape) }
 */
export async function fitAndBake(bytes, field, { warp = true, axes = true } = {}) {
  const { fitAroundHead, warpFit } = await import('../src/core/fitAround.js');
  const { patchGlb, bakePlacement } = await import('../src/viewport/generated.js');
  const { json, bin } = parseGlb(bytes);
  const read = (a) => { const x = readAccessor(json, bin, a); return x.data ?? x; };
  const local = (n) => n.matrix ? new THREE.Matrix4().fromArray(n.matrix)
    : new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])));
  const world = new Array(json.nodes.length);
  const visit = (i, P) => { world[i] = P.clone().multiply(local(json.nodes[i])); for (const c of json.nodes[i].children || []) visit(c, world[i]); };
  for (const r of json.scenes[json.scene || 0].nodes) visit(r, new THREE.Matrix4());
  const prims = []; // { mesh, primitive, space (vertex space → world), pos (world), index }
  json.nodes.forEach((n, i) => {
    if (n.mesh == null) return;
    json.meshes[n.mesh].primitives.forEach((p, k) => {
      const space = n.skin == null ? world[i] : new THREE.Matrix4(); // a skinned hair's positions are its rest pose in world space
      const pos = Float32Array.from(read(p.attributes.POSITION));
      const v = new THREE.Vector3();
      for (let q = 0; q < pos.length; q += 3) { v.set(pos[q], pos[q + 1], pos[q + 2]).applyMatrix4(space); pos[q] = v.x; pos[q + 1] = v.y; pos[q + 2] = v.z; }
      prims.push({ mesh: n.mesh, primitive: k, space, pos, index: p.indices != null ? Uint32Array.from(read(p.indices)) : null });
    });
  });
  const all = new Float32Array(prims.reduce((s, p) => s + p.pos.length, 0));
  let o = 0; for (const p of prims) { all.set(p.pos, o); o += p.pos.length; }
  const fit = fitAroundHead(all, field, { axes });
  if (!fit) return { bytes, fit: null, free: 0 };
  const F = new THREE.Matrix4().fromArray(fit.matrix), Finv = F.clone().invert();
  let free = 0;
  const edits = prims.map((p) => {
    const g = new THREE.BufferGeometry();
    let next = p.pos;
    if (warp) { const w = warpFit(p.pos, p.index, field, fit.matrix); next = w.points; free += w.free; }
    else { next = Float32Array.from(p.pos); const v = new THREE.Vector3(); for (let q = 0; q < next.length; q += 3) { v.set(next[q], next[q + 1], next[q + 2]).applyMatrix4(F); next[q] = v.x; next[q + 1] = v.y; next[q + 2] = v.z; } }
    // stored as the editor stores it: under F, in the vertices' own space
    const toVert = p.space.clone().invert().multiply(Finv), v = new THREE.Vector3(), out = new Float32Array(next.length);
    for (let q = 0; q < next.length; q += 3) { v.set(next[q], next[q + 1], next[q + 2]).applyMatrix4(toVert); out[q] = v.x; out[q + 1] = v.y; out[q + 2] = v.z; }
    g.setAttribute('position', new THREE.BufferAttribute(out, 3)); if (p.index) g.setIndex(new THREE.BufferAttribute(p.index, 1));
    g.computeVertexNormals();
    return { mesh: p.mesh, primitive: p.primitive, position: out, normal: g.attributes.normal.array };
  });
  const patched = warp ? patchGlb(bytes, edits) : bytes;
  return { bytes: bakePlacement(patched, fit.matrix, { original: bytes }), fit, free };
}
