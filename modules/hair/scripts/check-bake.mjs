// Checks bakePlacement (Export Edited Hair with the fit baked in) without a browser: the example generated hair, fitted
// around Spec's head as Fit to head does, written out and read back.
// Run: node scripts/check-bake.mjs   (needs Spec beside the repository, or $VRMXA_SPEC_VRM; otherwise a fixed fit)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { bakePlacement, patchGlb } from '../src/viewport/generated.js';
import { parseGlb, readAccessor } from '../../../../vrmx-core/src/glb.js';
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
// bones follow the mesh: with no vertex edits, giving the file as its own original changes nothing
checks.noEditsSameBytes = Buffer.from(bakePlacement(bytes, matrix, { original: bytes })).equals(Buffer.from(out));
// spring radii follow their own piece of lock: the vertices one spring joint carries made twice as wide about their
// weighted centre double that joint's radius (on top of the fit's size); a joint in a spring left alone keeps the fit's
{
  const sb0 = before.json.extensions.VRMC_springBone, skinJ = before.json.skins[0].joints;
  const J0 = readAccessor(before.json, before.bin, before.json.meshes[0].primitives[0].attributes.JOINTS_0), Jd = J0.data ?? J0;
  const weightOf = (node) => { const k = skinJ.indexOf(node); let w = 0; for (let i = 0; i < wts.length; i++) if (Jd[i] === k) w += wts[i]; return w; };
  const touches = (node, other) => { const a = skinJ.indexOf(node), b = skinJ.indexOf(other); // any vertex weighted to both
    for (let v = 0; v < wts.length / 4; v++) { let x = false, y = false; for (let c = 0; c < 4; c++) if (wts[v * 4 + c]) { if (Jd[v * 4 + c] === a) x = true; if (Jd[v * 4 + c] === b) y = true; } if (x && y) return true; } return false; };
  const sp = sb0.springs.findIndex((q) => q.joints.length > 2 && weightOf(q.joints[1].node) > 1);
  const node = sb0.springs[sp].joints[1].node, k = skinJ.indexOf(node);
  const c = [0, 0, 0, 0];
  for (let v = 0; v < pos0.length / 3; v++) for (let q = 0; q < 4; q++) if (Jd[v * 4 + q] === k && wts[v * 4 + q]) { const w = wts[v * 4 + q]; c[0] += pos0[v * 3] * w; c[1] += pos0[v * 3 + 1] * w; c[2] += pos0[v * 3 + 2] * w; c[3] += w; }
  const wide = Float32Array.from(pos0);
  for (let v = 0; v < pos0.length / 3; v++) {
    let mine = false; for (let q = 0; q < 4; q++) if (Jd[v * 4 + q] === k && wts[v * 4 + q]) mine = true;
    if (mine) for (let a = 0; a < 3; a++) wide[v * 3 + a] = c[a] / c[3] + 2 * (pos0[v * 3 + a] - c[a] / c[3]);
  }
  const g = parseGlb(bakePlacement(patchGlb(bytes, [{ mesh: 0, primitive: 0, position: wide }]), matrix, { original: bytes }));
  const sb1 = g.json.extensions.VRMC_springBone;
  const other = sb0.springs.findIndex((q, i) => i !== sp && q.joints.every((j) => !touches(j.node, node)) && q.joints.some((j) => weightOf(j.node) > 1));
  const ratio = (s, j) => sb1.springs[s].joints[j].hitRadius / sb0.springs[s].joints[j].hitRadius;
  checks.radiiFollowOwnLock = Math.abs(ratio(sp, 1) / (2 * grow) - 1) < 1e-4
    && other >= 0 && sb1.springs[other].joints.every((j, i) => !sb0.springs[other].joints[i].hitRadius || Math.abs(ratio(other, i) / grow - 1) < 1e-6);
  console.log("radii:", JSON.stringify({ widened: +ratio(sp, 1).toFixed(4), want: +(2 * grow).toFixed(4), other }));
}
// measured again on Spec, the baked file fits as the fit promised
if (field) {
  const r = shellReport(innerShell(pos1, field), field, I);
  checks.fitsAsPromised = Math.abs(r.inside - expected.inside) < 0.03 && r.inside < 0.2;
  console.log('on Spec:', JSON.stringify({ promised: +expected.inside.toFixed(3), baked: +r.inside.toFixed(3) }));
}
// with Fit to head's warp (the lengths kept), each bone keeps its place in its lock: its offset from the weighted centre
// of the vertices it carries is the old offset under the matrix, and the rest pose still gives the mesh back
if (field) {
  const { fitAndBake } = await import('./fit-report-lib.mjs');
  const r = await fitAndBake(bytes, field);
  const g = parseGlb(r.bytes), pr = g.json.meshes[0].primitives[0], sk = g.json.skins[0];
  const P1 = read(g, pr.attributes.POSITION), Wg = worlds(g.json), ib = read(g, sk.inverseBindMatrices);
  const ib0 = read(before, before.json.skins[0].inverseBindMatrices);
  const Fm = new THREE.Matrix4().fromArray(r.fit.matrix), lin = new THREE.Matrix3().setFromMatrix4(Fm);
  const centres = (P, Wn, ibm) => { // per joint: weighted centre of its vertices, in world
    const bind = Wn[skin.joints[0]].clone().multiply(new THREE.Matrix4().fromArray(ibm, 0)), acc = skin.joints.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < P.length / 3; i++) for (let c = 0; c < 4; c++) { const w = wts[i * 4 + c]; if (!w) continue; const e = acc[J[i * 4 + c]]; e[0] += P[i * 3] * w; e[1] += P[i * 3 + 1] * w; e[2] += P[i * 3 + 2] * w; e[3] += w; }
    return acc.map(([x, y, z, w]) => (w < 1e-3 ? null : new THREE.Vector3(x / w, y / w, z / w).applyMatrix4(bind)));
  };
  const c0 = centres(pos0, W0, ib0), c1 = centres(P1, Wg, ib);
  let followErr = 0, followed = 0;
  skin.joints.forEach((j, k) => {
    if (k === 0 || !c0[k]) return;
    const want = at(W0, j).sub(c0[k]).applyMatrix3(lin), got = at(Wg, j).sub(c1[k]);
    followErr = Math.max(followErr, want.distanceTo(got)); followed++;
  });
  const jm2 = sk.joints.map((j, k) => Wg[j].clone().multiply(new THREE.Matrix4().fromArray(ib, k * 16)));
  let rest2 = 0;
  for (let i = 0; i < P1.length / 3; i += 7) {
    const p = new THREE.Vector3(P1[i * 3], P1[i * 3 + 1], P1[i * 3 + 2]), sum = new THREE.Vector3();
    for (let c = 0; c < 4; c++) { const w = wts[i * 4 + c]; if (w) sum.addScaledVector(p.clone().applyMatrix4(jm2[J[i * 4 + c]]), w); }
    rest2 = Math.max(rest2, sum.distanceTo(p));
  }
  // and it sits inside the head no more than the plain fit does (a fringe or a nape left free once went into the head)
  const plainBytes = (await fitAndBake(bytes, field, { warp: false })).bytes, pg = parseGlb(plainBytes);
  const share = (P) => shellReport(innerShell(P, field), field, I).inside;
  const sharePlain = share(read(pg, pg.json.meshes[0].primitives[0].attributes.POSITION)), shareWarp = share(P1);
  checks.warpNoDeeperThanPlain = shareWarp <= sharePlain + 0.02;
  // each spring's radius grows about as much as the piece of lock it carries did (its spread, as made → as baked),
  // closer than the fit's one size for all
  const spreadOf = (P, Wn, ibm) => { const bind = Wn[skin.joints[0]].clone().multiply(new THREE.Matrix4().fromArray(ibm, 0)), acc = new Map(), q = new THREE.Vector3();
    for (let i = 0; i < P.length / 3; i++) { q.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(bind);
      for (let c = 0; c < 4; c++) { const w = wts[i * 4 + c]; if (!w) continue; const n = skin.joints[J[i * 4 + c]]; let e = acc.get(n); if (!e) acc.set(n, e = [0, 0, 0, 0, 0]); e[0] += w; e[1] += q.x * w; e[2] += q.y * w; e[3] += q.z * w; e[4] += q.lengthSq() * w; } }
    return new Map([...acc].filter(([, e]) => e[0] > 1e-3).map(([n, e]) => [n, Math.sqrt(e[4] / e[0] - (e[1] ** 2 + e[2] ** 2 + e[3] ** 2) / e[0] ** 2)])); };
  const s0 = spreadOf(pos0, W0, ib0), s1 = spreadOf(P1, Wg, ib), rb0 = before.json.extensions.VRMC_springBone, rb1 = g.json.extensions.VRMC_springBone;
  const gw = Math.cbrt(Math.abs(lin.determinant()));
  let offNew = 0, offOld = 0, nr = 0;
  rb1.springs.forEach((q, si) => q.joints.forEach((j, k) => { if (!s0.has(j.node)) return;
    const real = s1.get(j.node) / s0.get(j.node), got = j.hitRadius / rb0.springs[si].joints[k].hitRadius;
    offNew += Math.abs(got / real - 1); offOld += Math.abs(gw / real - 1); nr++; }));
  checks.warpRadiiFollowLocks = nr > 0 && offNew / nr < 0.6 * (offOld / nr);
  checks.warpBonesFollow = followed > 0 && followErr < 1e-3;
  checks.warpRestPoseKept = rest2 < 1e-5;
  checks.warpHeadStays = at(W0, head).distanceTo(at(Wg, head)) < 1e-9;
  console.log('warp:', JSON.stringify({ free: r.free, followed, followErr, rest2, inside: [+sharePlain.toFixed(3), +shareWarp.toFixed(3)], radiusOff: { springs: nr, now: +(offNew / nr).toFixed(3), oneSize: +(offOld / nr).toFixed(3) } }));
}
console.log('bake:', JSON.stringify({ posErr, restErr, boneErr, grow: +grow.toFixed(3) }));
console.log('checks:', JSON.stringify(checks));
if (!Object.values(checks).every(Boolean)) process.exit(1);
