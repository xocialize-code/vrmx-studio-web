// Checks the hair item for the VRMX-A editor (gap plan A4) without a browser: the sample hairstyle, and locks made from
// the example generated hair, each exported on Spec as
// a .vrmxw with a thumbnail, passed by vrmx-core's item checker, then put on a character with vrmx-core's closet
// (addItem, changeHair, drawAvatar), on Spec and on a taller body: the springs and colliders come along, the colliders
// land on the character's own humanoid bones, the chains hang under its head, and the hair follows the head (vrmx-core
// fits a hair piece by its "head" method, so on a taller body, whose head grows too, the hair keeps to the head's top).
// Run: node --import ./scripts/alias.mjs scripts/check-item.mjs   (needs vrmx-core and Spec beside the repository)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hairItem } from '../src/core/export.js';
import { parseDocument, newDocument, fillDefaults, addGroup, addCurve, addTube } from '../src/core/document.js';
import { chainsFromGlb, addChainsToDocument } from '../src/core/fromGenerated.js';
import * as THREE from 'three';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const corePath = here('../../../../vrmx-core/src/');
const specPath = process.env.VRMXA_SPEC_VRM || here('../../../../vrmx-specification/assets/spec/spec.vrm');
if (!existsSync(corePath) || !existsSync(specPath)) { console.log('check-item: skipped (needs vrmx-core and Spec beside the repository)'); process.exit(0); }
const core = (p) => import(new URL(p, `file://${corePath}`).href);
const { checkItem, checkModel } = await core('checker.js');
const { createBundle, setDocument } = await core('vrmxa.js');
const { addItem, changeHair, closetOf } = await core('closet/ops.js');
const { drawAvatar } = await core('closet/avatar.js');
const { readItem } = await core('vrmxw.js');
const { parseGlb, readAccessor } = await core('glb.js');
const { newEdits, setEdits } = await core('edit/index.js');
const { worldMatrix, parents } = await core('math.js');

const spec = new Uint8Array(readFileSync(specPath));
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
// two hairstyles: the sample (made by hand), and locks made from the example generated hair's spring chains, as
// Make Locks from Its Spring Chains does (long hair, the everyday path)
const sample = parseDocument(readFileSync(here('../src/samples/sample-hair.json'), 'utf8')).document;
const fromGenerated = (() => {
  const res = chainsFromGlb(new Uint8Array(readFileSync(here('../public/samples/hair-mesh.glb'))));
  const sj = parseGlb(spec).json, hw = worldMatrix(sj.nodes, sj.extensions.VRMC_vrm.humanoid.humanBones.head.node, parents(sj.nodes));
  const K = new THREE.Matrix4().fromArray(hw).invert().multiply(new THREE.Matrix4().fromArray(res.headWorld)), v = new THREE.Vector3();
  const grow = Math.cbrt(Math.abs(K.determinant())) || 1;
  const chains = res.chains.map((c) => ({ ...c, points: c.points.map((q) => v.set(q[0], q[1], q[2]).applyMatrix4(K).toArray()), radii: c.radii.map((r) => r * grow) }));
  const d = fillDefaults(newDocument());
  addChainsToDocument(d, chains, { addGroup, addCurve, addTube });
  return d;
})();

const roleOf = (json) => Object.fromEntries(Object.entries(json.extensions.VRMC_vrm.humanoid.humanBones).map(([role, v]) => [v.node, role]));
async function wear(bytes, edits = null) {
  const b = createBundle({ avatar: spec });
  const { id } = await addItem(b, bytes);
  await changeHair(b, id);
  if (edits) setDocument(b, 'edits', edits);
  const r = await drawAvatar(b, { spec });
  return { b, id, ...parseGlb(r.bytes), bytes: r.bytes };
}
function measure(w, isb) {
  const { json, bin, id } = w;
  const P = parents(json.nodes), roles = roleOf(json), head = json.extensions.VRMC_vrm.humanoid.humanBones.head.node;
  const sb = json.extensions.VRMC_springBone;
  const under = (n, a) => { for (let p = n, k = 0; p !== undefined && k < 512; p = P.get(p), k++) if (p === a) return true; return false; }; // P: Map
  const hairMeshes = json.nodes.filter((n) => n.mesh != null && n.extras?.vrmxaFit?.item === id);
  let top = -Infinity, bodyTop = -Infinity;
  json.nodes.forEach((n) => {
    if (n.mesh == null) return;
    const hair = n.extras?.vrmxaFit?.item === id;
    for (const p of json.meshes[n.mesh].primitives) { const a = readAccessor(json, bin, p.attributes.POSITION), d = a.data ?? a; for (let i = 1; i < d.length; i += 3) if (hair) top = Math.max(top, d[i]); else bodyTop = Math.max(bodyTop, d[i]); }
  });
  return {
    springs: sb.springs.length, colliders: sb.colliders.length,
    collidersOnOwnBones: sb.colliders.slice(-isb.colliders.length).every((c) => roles[c.node] != null),
    collidersRoles: sb.colliders.slice(-isb.colliders.length).map((c) => roles[c.node]),
    chainsUnderHead: sb.springs.slice(-isb.springs.length).every((s) => s.joints.every((j) => under(j.node, head))),
    headY: worldMatrix(json.nodes, head, P)[13], hairTop: top, bodyTop, hairMeshes: hairMeshes.length,
    modelErrors: checkModel(w.bytes, { kind: 'vrm' }).problems.filter((p) => p.severity === 'error').length,
  };
}
const specSprings = parseGlb(spec).json.extensions?.VRMC_springBone?.springs?.length || 0;
const checks = {};
for (const [label, doc] of [['sample', sample], ['generated', fromGenerated]]) {
  const { bytes } = await hairItem(doc, { body: spec, name: `Check ${label}`, meta: { authors: ['check'], licenseUrl: 'https://vrm.dev/licenses/1.0/' }, colliders: true, thumbnail: png });
  const item = await readItem(bytes);
  const isb = parseGlb(item.entries.get('model.glb')).json.extensions.VRMC_springBone;
  const report = await checkItem(bytes);
  const errors = (report.problems || []).filter((p) => p.severity === 'error');
  const warnings = (report.problems || []).filter((p) => p.severity === 'warning');
  const plain = await wear(bytes), tall = await wear(bytes, setEdits(newEdits(), [['body.height', 1]]));
  const p = measure(plain, isb), t = measure(tall, isb);
  const rise = t.bodyTop - p.bodyTop; // the head's top
  Object.assign(checks, {
    [`${label}ItemPasses`]: errors.length === 0,
    [`${label}ThumbnailInItem`]: item.manifest.thumbnail === 'thumbnail.png' && item.entries.get('thumbnail.png')?.length === png.length,
    [`${label}ThumbnailInCloset`]: closetOf(plain.b).items[0]?.thumbnail === `closet/thumbs/${plain.id}.png`,
    [`${label}SpringsCome`]: p.springs === specSprings + isb.springs.length && isb.springs.length > 0,
    [`${label}CollidersCome`]: p.colliders >= isb.colliders.length && isb.colliders.length > 0,
    [`${label}CollidersOnCharactersBones`]: p.collidersOnOwnBones && t.collidersOnOwnBones,
    [`${label}ChainsUnderHead`]: p.chainsUnderHead && t.chainsUnderHead,
    [`${label}HairMerged`]: p.hairMeshes > 0,
    [`${label}AvatarValid`]: p.modelErrors === 0 && t.modelErrors === 0,
    [`${label}HairFollowsTallerHead`]: rise > 0.02 && Math.abs((t.hairTop - p.hairTop) - rise) < 0.01,
  });
  console.log(`${label}:`, JSON.stringify({ springs: isb.springs.length, colliders: isb.colliders.length, roles: p.collidersRoles, warnings: warnings.map((w) => w.code || w.message).slice(0, 5),
    taller: { headBoneRose: +(t.headY - p.headY).toFixed(4), headTopRose: +rise.toFixed(4), hairTopRose: +(t.hairTop - p.hairTop).toFixed(4) } }));
  if (errors.length) console.log(`${label} item errors:`, JSON.stringify(errors.slice(0, 5)));
}
console.log('checks:', JSON.stringify(checks));
if (!Object.values(checks).every(Boolean)) process.exit(1);
