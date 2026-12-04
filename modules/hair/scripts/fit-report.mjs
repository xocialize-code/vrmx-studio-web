// How a generated hair sits on a head, without a browser (gap plan A1/A1b): how much of its inner shell over the scalp
// is inside the head, and the move and size Fit to head would give it (one size, and width / height / depth).
// Run it on each hair Gaea makes, to see whether HairDeck's fit is off by the same amount every time (then it belongs
// in the HairDeck port) or differs from hair to hair (then it belongs in the editor).
//
//   node scripts/fit-report.mjs HAIR.glb [BODY.vrm] [--json]
//
// BODY defaults to Spec (../../../vrmx-specification/assets/spec/spec.vrm, or $VRMXA_SPEC_VRM).
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { parseGlb, readAccessor } from '../src/vendor/vrmxa-core/glb.js';
import { fitAroundHead, innerShell, shellReport } from '../src/core/fitAround.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const asJson = process.argv.includes('--json');
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const hairPath = args[0];
const bodyPath = args[1] || process.env.VRMXA_SPEC_VRM || here('../../../../vrmx-specification/assets/spec/spec.vrm');
if (!hairPath) { console.error('usage: node scripts/fit-report.mjs HAIR.glb [BODY.vrm] [--json]'); process.exit(2); }
if (!existsSync(bodyPath)) { console.error(`no body at ${bodyPath} (give one, or set VRMXA_SPEC_VRM)`); process.exit(2); }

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

const body = loadAtRest(new Uint8Array(readFileSync(bodyPath)));
const hair = loadAtRest(new Uint8Array(readFileSync(hairPath)));
if (!body.head) { console.error(`${bodyPath} has no head bone`); process.exit(1); }
const field = headField(body);
const points = Float32Array.from(hair.geometries.flatMap((g) => Array.from(g.attributes.position.array)));
const one = fitAroundHead(points, field, { axes: false });
const axes = fitAroundHead(points, field, { axes: true });
const shell = innerShell(points, field);
const report = {
  hair: hairPath, body: bodyPath,
  sameHeadBone: hair.head ? new THREE.Vector3().setFromMatrixPosition(hair.head).distanceTo(new THREE.Vector3().setFromMatrixPosition(body.head)) < 1e-3 : null,
  shellPoints: shell.length,
  asMade: shellReport(shell, field, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  oneSize: one && { size: one.size[0], move: one.move, after: one.after },
  perAxis: axes && { size: axes.size, move: axes.move, after: axes.after },
};
if (asJson) console.log(JSON.stringify(report, null, 1));
else {
  const pc = (v) => `${Math.round(v * 100)} %`, mm = (v) => `${Math.round(v * 1000)} mm`;
  console.log(`${hairPath} on ${bodyPath.split('/').pop()}${report.sameHeadBone === false ? ' (made for another head bone)' : ''}`);
  console.log(`  as made:  ${pc(report.asMade.inside)} of the scalp shell inside the head, up to ${mm(report.asMade.deepest)} (${report.shellPoints} directions)`);
  if (one) console.log(`  one size: ${pc(one.size[0])}, moved ${one.move.map(mm).join(' / ')} → ${pc(one.after.inside)} inside, up to ${mm(one.after.deepest)}`);
  if (axes) console.log(`  per axis: width ${pc(axes.size[0])}, height ${pc(axes.size[1])}, depth ${pc(axes.size[2])}, moved ${axes.move.map(mm).join(' / ')} → ${pc(axes.after.inside)} inside, up to ${mm(axes.after.deepest)}`);
  if (!one) console.log('  covers too little of the scalp to fit around it');
}
