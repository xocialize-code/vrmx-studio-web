// Helpers for the fit scripts (fit-report.mjs, check-bake.mjs): a .glb / .vrm at rest, and its head field.
import * as THREE from 'three';
import { parseGlb, readAccessor } from '../src/vendor/vrmxa-core/glb.js';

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

