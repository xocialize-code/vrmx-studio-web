// Checks bakePlacement (Export Edited Hair with the fit baked in) without a browser: the example generated hair, fitted
// around Spec's head as Fit to head does, written out and read back.
// Run: node scripts/check-bake.mjs   (needs Spec beside the repository, or $VRMXA_SPEC_VRM; otherwise a fixed fit)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { bakePlacement } from '../src/viewport/generated.js';
import { parseGlb, readAccessor } from '../src/vendor/vrmxa-core/glb.js';
import { fitAroundHead, innerShell, shellReport } from '../src/core/fitAround.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const bytes = new Uint8Array(readFileSync(here('../public/samples/hair-mesh.glb')));
const specPath = process.env.VRMXA_SPEC_VRM || here('../../../../vrmx-specification/assets/spec/spec.vrm');
const read = (g, ai) => { const a = readAccessor(g.json, g.bin, ai); return Float32Array.from(a.data ?? a); };
const localOf = (n) => (n.matrix ? new THREE.Matrix4().fromArray(n.matrix)
  : new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1]))));
function worlds(json) {
  const w = [];
  const visit = (i, P) => { w[i] = P.clone().multiply(localOf(json.nodes[i])); for (const c of json.nodes[i].children || []) visit(c, w[i]); };
  for (const r of json.scenes[json.scene || 0].nodes) visit(r, new THREE.Matrix4());
  return w;
}
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const before = parseGlb(bytes);
const pos0 = read(before, before.json.meshes[0].primitives[0].attributes.POSITION);

// the fit: as Fit to head finds it on Spec, or a fixed one like it
let matrix, field = null, expected = null;
if (existsSync(specPath)) {
  const { loadAtRest, headField } = await import('./fit-report-lib.mjs');
  field = headField(loadAtRest(new Uint8Array(readFileSync(specPath))));
  const f = fitAroundHead(pos0, field, { axes: true });
  matrix = f.matrix; expected = f.after;
} else {
  const C = new THREE.Vector3(0, 1.46, -0.025);
  matrix = new THREE.Matrix4().makeTranslation(C.x, C.y + 0.008, C.z - 0.03).multiply(new THREE.Matrix4().makeScale(1.49, 1, 1.68)).multiply(new THREE.Matrix4().makeTranslation(-C.x, -C.y, -C.z)).toArray();
}
const M = new THREE.Matrix4().fromArray(matrix);
const out = bakePlacement(bytes, matrix);
const after = parseGlb(out);
const prim = after.json.meshes[0].primitives[0];
const pos1 = read(after, prim.attributes.POSITION);
const W0 = worlds(before.json), W1 = worlds(after.json);
const skin = after.json.skins[0];
const ibm = read(after, skin.inverseBindMatrices);
const joints = readAccessor(after.json, after.bin, prim.attributes.JOINTS_0), J = joints.data ?? joints;
const wts = read(after, prim.attributes.WEIGHTS_0);

// positions moved by the matrix
let posErr = 0;
const v = new THREE.Vector3();
for (let k = 0; k < pos0.length; k += 3) { v.set(pos0[k], pos0[k + 1], pos0[k + 2]).applyMatrix4(M); posErr = Math.max(posErr, v.distanceTo(new THREE.Vector3(pos1[k], pos1[k + 1], pos1[k + 2]))); }
// at rest, skinning gives the mesh back: Σ w · joint world · inverse bind · p = p
const jm = skin.joints.map((j, k) => W1[j].clone().multiply(new THREE.Matrix4().fromArray(ibm, k * 16)));
let restErr = 0;
for (let i = 0; i < pos1.length / 3; i += 7) {
  const p = new THREE.Vector3(pos1[i * 3], pos1[i * 3 + 1], pos1[i * 3 + 2]), sum = new THREE.Vector3();
  for (let c = 0; c < 4; c++) { const w = wts[i * 4 + c]; if (w) sum.addScaledVector(p.clone().applyMatrix4(jm[J[i * 4 + c]]), w); }
  restErr = Math.max(restErr, sum.distanceTo(p));
}
// the head stays; the other bones move with the matrix
const head = skin.joints[0];
const at = (W, i) => new THREE.Vector3().setFromMatrixPosition(W[i]);
let boneErr = 0;
for (const j of skin.joints.slice(1)) boneErr = Math.max(boneErr, at(W0, j).applyMatrix4(M).distanceTo(at(W1, j)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const strip = (sb) => JSON.stringify(sb, (k, x) => (k === 'hitRadius' ? undefined : x));
const grow = Math.cbrt(Math.abs(new THREE.Matrix3().setFromMatrix4(M).determinant()));
const checks = {
  positionsMoved: posErr < 1e-5,
  restPoseKept: restErr < 1e-5,
  headStays: at(W0, head).distanceTo(at(W1, head)) < 1e-9 && same(before.json.nodes[head].rotation, after.json.nodes[head].rotation),
  bonesMoved: boneErr < 1e-5,
  springsKept: strip(after.json.extensions.VRMC_springBone) === strip(before.json.extensions.VRMC_springBone),
  radiiGrown: Math.abs(after.json.extensions.VRMC_springBone.springs[0].joints[0].hitRadius - before.json.extensions.VRMC_springBone.springs[0].joints[0].hitRadius * grow) < 1e-9,
  materialKept: same(after.json.materials, before.json.materials) && same(after.json.images, before.json.images),
  licenceKept: after.json.asset.copyright === before.json.asset.copyright && same(after.json.asset.extras.mes, before.json.asset.extras.mes),
  binSameLength: after.bin.length === before.bin.length,
};
// measured again on Spec, the baked file fits as the fit promised
if (field) {
  const r = shellReport(innerShell(pos1, field), field, I);
  checks.fitsAsPromised = Math.abs(r.inside - expected.inside) < 0.03 && r.inside < 0.2;
  console.log('on Spec:', JSON.stringify({ promised: +expected.inside.toFixed(3), baked: +r.inside.toFixed(3) }));
}
console.log('bake:', JSON.stringify({ posErr, restErr, boneErr, grow: +grow.toFixed(3) }));
console.log('checks:', JSON.stringify(checks));
if (!Object.values(checks).every(Boolean)) process.exit(1);
