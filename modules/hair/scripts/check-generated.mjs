// A check without a browser: the example generated hair is described correctly, and an edited copy written by
// patchGlb keeps its bones, spring chains, material and licence record, with only the positions changed.
// Run: node scripts/check-generated.mjs
import { readFileSync } from 'node:fs';
import { describeGlb, patchGlb } from '../src/viewport/generated.js';
import { parseGlb, readAccessor } from '../../../../vrmx-core/src/glb.js';

const bytes = new Uint8Array(readFileSync(new URL('../public/samples/hair-mesh.glb', import.meta.url)));
const info = describeGlb(bytes);
console.log('described:', JSON.stringify({ verts: info.verts, tris: info.tris, joints: info.joints, springs: info.springs, chains: `${info.chainMin}-${info.chainMax}`, mtoon: info.mtoon, licence: info.licence, attribution: info.attribution }));

const { json, bin } = parseGlb(bytes);
const prim = json.meshes[0].primitives[0];
const pos = readAccessor(json, bin, prim.attributes.POSITION);
const nor = readAccessor(json, bin, prim.attributes.NORMAL);
const posArr = Float32Array.from(pos.data ?? pos);
const norArr = Float32Array.from(nor.data ?? nor);
for (let i = 0; i < posArr.length; i += 3) posArr[i + 1] += 0.01; // lift everything 1 cm
const out = patchGlb(bytes, [{ mesh: 0, primitive: 0, position: posArr, normal: norArr }]);
const back = parseGlb(out);
const pos2 = readAccessor(back.json, back.bin, back.json.meshes[0].primitives[0].attributes.POSITION);
const p2 = Float32Array.from(pos2.data ?? pos2);
let maxErr = 0;
for (let i = 0; i < p2.length; i++) maxErr = Math.max(maxErr, Math.abs(p2[i] - posArr[i]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const checks = {
  binSameLength: back.bin.length === bin.length, // the JSON grows a little (min/max, editedWith); the binary keeps its layout
  positionsWritten: maxErr < 1e-6,
  minMaxUpdated: Math.abs(back.json.accessors[prim.attributes.POSITION].max[1] - (json.accessors[prim.attributes.POSITION].max[1] + 0.01)) < 1e-5,
  springsKept: same(back.json.extensions.VRMC_springBone, json.extensions.VRMC_springBone),
  skinsKept: same(back.json.skins, json.skins),
  nodesKept: same(back.json.nodes, json.nodes),
  materialKept: same(back.json.materials, json.materials),
  licenceKept: back.json.asset.copyright === json.asset.copyright && same(back.json.asset.extras.mes, json.asset.extras.mes),
};
console.log('export:', JSON.stringify(checks));
if (!Object.values(checks).every(Boolean)) process.exit(1);

// H2-33: the 30 spring chains as locks, and a document made of them that the editor's validator takes
const { chainsFromGlb, addChainsToDocument } = await import('../src/core/fromGenerated.js');
const doc = await import('../src/core/document.js');
const { chains, head } = chainsFromGlb(bytes);
const radii = chains.flatMap((c) => c.radii);
const places = chains.reduce((m, c) => ({ ...m, [c.place]: (m[c.place] || 0) + 1 }), {});
const d = doc.newDocument();
const added = addChainsToDocument(d, chains, doc);
const reread = doc.parseDocument(doc.serializeDocument(doc.fillDefaults(d)));
const lockChecks = {
  head: head === 'J_Bip_C_Head',
  thirtyChains: chains.length === 30,
  anchorsPerChain: chains.every((c) => c.points.length >= 3 && c.points.length <= 9),
  radiiPlausible: radii.every((r) => r >= 0.003 && r <= 0.04),
  rootsOnHead: chains.every((c) => Math.hypot(c.points[0][0], c.points[0][1] - 0.09, c.points[0][2]) < 0.16),
  documentValid: reread.ok,
  locksAdded: added.locks === 30,
};
console.log('locks:', JSON.stringify({ places, radiiMm: [Math.min(...radii) * 1000, Math.max(...radii) * 1000].map((x) => x.toFixed(1)), ...lockChecks }));
if (!reread.ok) console.log(reread.errors.slice(0, 3));
if (!Object.values(lockChecks).every(Boolean)) process.exit(1);

// H2-12: spring colliders fitted to Spec (when the reference copy of 1.0 with Spec is beside this app)
const { existsSync } = await import('node:fs');
// (or the specification's own copy of Spec, beside the VRMX repositories)
const specPath = [new URL('../../reference/hair-editor/public/models/spec.vrm', import.meta.url),
  new URL('../../../../vrmx-specification/assets/spec/spec.vrm', import.meta.url)].find((u) => existsSync(u));
if (specPath) {
  const { fitColliders } = await import('../src/core/colliders.js');
  const spec = parseGlb(new Uint8Array(readFileSync(specPath))).json;
  const cols = fitColliders(spec);
  const shapes = cols.flatMap((c) => c.shapes.map((s) => ({ role: c.role, ...(s.sphere || s.capsule), kind: s.sphere ? 'sphere' : 'capsule' })));
  const colliderChecks = {
    roles: ['head', 'neck', 'upperChest', 'leftUpperArm', 'rightUpperArm'].every((r) => cols.some((c) => c.role === r)),
    // the arms 20 mm, inside the skin (2026-12-05); the eye capsules 12 mm, lying in the eye openings (H2-12, ec6dca4)
    radiiPlausible: shapes.every((s) => s.radius >= (s.kind === 'capsule' && s.role === 'head' ? 0.01 : 0.015) && s.radius < 0.12),
    // the head's spheres and its eye capsules (H2-12, ec6dca4) all below the scalp's top
    headInsideScalp: cols.find((c) => c.role === 'head').shapes.every((s) => s.sphere ? s.sphere.offset[1] + s.sphere.radius < 0.206 : Math.max(s.capsule.offset[1], s.capsule.tail[1]) + s.capsule.radius < 0.206),
  };
  console.log('colliders:', JSON.stringify({ count: shapes.length, byRole: cols.map((c) => `${c.role}:${c.shapes.length}`), ...colliderChecks }));
  if (!Object.values(colliderChecks).every(Boolean)) process.exit(1);
}
