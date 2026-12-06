// Checks the hair item for the VRMX-A editor (gap plan A4) without a browser: the sample hairstyle, locks made from the
// example generated hair, as strands, as strands cut blunt (B19) and as strands shaped along their length (B10), the same locks with a scalp cover (B4), and a crown with a curtain (B3), each exported on Spec as
// a .vrmxw with a thumbnail, passed by vrmx-core's item checker, then put on a character with vrmx-core's closet
// (addItem, changeHair, drawAvatar), on Spec and on a taller body: the springs and colliders come along, the colliders
// land on the character's own humanoid bones, the chains hang under its head, and the hair follows the head (vrmx-core
// fits a hair piece by its "head" method, so on a taller body, whose head grows too, the hair keeps to the head's top).
// Run: node --import ./scripts/alias.mjs scripts/check-item.mjs   (needs vrmx-core and Spec beside the repository)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hairItem } from '../src/core/export.js';
import { parseDocument, newDocument, fillDefaults, addGroup, addCurve, addTube, addScalp, addCrown, addRibbon } from '../src/core/document.js';
import { scalpField, scalpMesh, headSurface } from '../src/core/scalp.js';
import { makeCurtain } from '../src/core/curtain.js';
import { placeCrown } from '../src/core/crown.js';
import { convertDocument } from '../src/core/convert.js';
import { rigDocument } from '../src/core/rig.js';
import { chainsFromGlb, strandsFromGlb, addChainsToDocument } from '../src/core/fromGenerated.js';
import { setGroupTips, setTips } from '../src/core/tips.js';
import { setAlong, ALONG_SHAPES } from '../src/core/along.js';
import { tubeRings, makeDrill } from '../src/core/tube.js';
import { makeBraid } from '../src/core/braid.js';
import { polylineLength } from '../src/core/curve.js';
import { sampleCurves } from '../src/core/wall.js';
import { lookOf, lookMtoon, lineAlong } from '../src/core/look.js';
import { BUILT_IN_ELEMENTS, builtInElement } from '../src/core/presets.js';
import { insertElement } from '../src/core/element.js';
import { LIBRARY, accessoryFrom, qrot } from '../src/core/accessory.js';
import { attachAccessory, lineFrame } from '../src/core/accessoryFollow.js';
const lookMtoonOf = (doc) => { const l = lookOf(doc); return l && lookMtoon(l); };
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
const { parseGlb, readAccessor, bufferViewBytes } = await core('glb.js');
const { decodePng } = await core('edit/png.js');
const { newEdits, setEdits } = await core('edit/index.js');
const { worldMatrix, parents } = await core('math.js');

const spec = new Uint8Array(readFileSync(specPath));
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
// two hairstyles: the sample (made by hand), and locks made from the example generated hair's spring chains, as
// Make Locks from Its Spring Chains does (long hair, the everyday path)
const sample = parseDocument(readFileSync(here('../src/samples/sample-hair.json'), 'utf8')).document;
const generatedBytes = new Uint8Array(readFileSync(here('../public/samples/hair-mesh.glb')));
const locksOf = (res) => {
  const sj = parseGlb(spec).json, hw = worldMatrix(sj.nodes, sj.extensions.VRMC_vrm.humanoid.humanBones.head.node, parents(sj.nodes));
  const K = new THREE.Matrix4().fromArray(hw).invert().multiply(new THREE.Matrix4().fromArray(res.headWorld)), v = new THREE.Vector3();
  const grow = Math.cbrt(Math.abs(K.determinant())) || 1;
  const chains = res.chains.map((c) => ({ ...c, points: c.points.map((q) => v.set(q[0], q[1], q[2]).applyMatrix4(K).toArray()), radii: c.radii.map((r) => r * grow) }));
  const d = fillDefaults(newDocument());
  addChainsToDocument(d, chains, { addGroup, addCurve, addTube });
  return d;
};
const fromGenerated = locksOf(chainsFromGlb(generatedBytes));
// the same hair as strands (B17): a lock per strand of nearby cards, each on its own chain
const strands = locksOf(strandsFromGlb(generatedBytes));
// the same strands cut blunt (B19): every group's Tips Open, and each lock as wide at the tip as in the middle
const blunt = (() => {
  const d = structuredClone(strands);
  for (const g of d.groups) setGroupTips(d, g.id, 'open');
  setTips(d.tubes, { tipWidth: 1 });
  return d;
})();
// the same strands shaped along their length (B10): a thin root, a soft depth and a half turn on every lock
const shaped = (() => {
  const d = structuredClone(strands);
  setAlong(d.tubes, 'width', ALONG_SHAPES.width['Thin root']);
  setAlong(d.tubes, 'depth', ALONG_SHAPES.depth['Soft depth']);
  setAlong(d.tubes, 'twist', ALONG_SHAPES.twist['Half turn']);
  return d;
})();
// the same strands with a root and a shade colour of their own (B6): dark roots and a blue-grey shade, every group
const coloured = (() => {
  const d = structuredClone(strands);
  for (const g of d.groups) { g.root = '#1a1410'; g.shade = '#3a4460'; }
  d.look = { ...d.look, shadeShift: -0.2, shadeToony: 0.95 }; // and a shadow line of its own (B23)
  d.springs = { stiffness: 1.1, gravityPower: 0.15, dragForce: 0.55 }; // and spring settings of its own (B8)
  return d;
})();
// the coloured strands with the line thinned (H2-27): to 30 % at the tips, and the first group's line at half weight
const lined = (() => {
  const d = structuredClone(coloured);
  d.look = { ...d.look, outlineTip: 0.3 };
  d.groups.find((g) => g.id === d.tubes[0].group).line = 0.5; // the item's first band: the first group with hair
  return d;
})();
// the same locks with a scalp cover (B4) under them; the cover's head is a sphere about Spec's head (the stage measures
// the real head; here the point is that a cover goes through the export and onto a character)
const covered = (() => {
  const d = structuredClone(fromGenerated);
  addScalp(d, scalpField({ rows: 36, cols: 72, r: new Float32Array(36 * 72).fill(0.09) }, [0, 0.08, 0.01]));
  return d;
})();
// a crown and a back curtain (B3) hung from its lower connector, the hem alternating, on the same sphere head
const curtained = (() => {
  const d = fillDefaults(newDocument());
  const { crown } = addCrown(d, placeCrown({ scale: 0.0125, back: [0, 0.17, -0.1] }), { step: 0.0094 });
  const low = d.curves.find((c) => c.id === crown.low);
  const field = scalpField({ rows: 36, cols: 72, r: new Float32Array(36 * 72).fill(0.09) }, [0, 0.08, 0.01]);
  makeCurtain(d, { curve: low.id }, { length: 0.25, hem: 0.03, shape: 'alternate' }, headSurface(field));
  return d;
})();
// edge lines (B24): the sample with the outline and edge lines on, and the curtain (open walls) with edge lines
const edged = (() => { const d = structuredClone(sample); d.look = { shine: 0.5, rim: 0.5, outline: 0.0008, outlineTone: 0.1, edgeLines: true }; return d; })();
const curtainEdged = (() => { const d = structuredClone(curtained); d.look = { ...d.look, edgeLines: true }; return d; })();
// split tips (B9): the sample with a flat lock down the left side, and the same lock split into three points
const flatLocked = (() => {
  const d = structuredClone(sample), g = addGroup(d, { name: 'Flat' });
  const c = addCurve(d, [[0.05, 0.175, 0.085], [0.052, 0.15, 0.1], [0.05, 0.125, 0.108], [0.047, 0.1, 0.112], [0.043, 0.075, 0.113]], { group: g.id });
  addRibbon(d, c.id, { w: 0.008, view: [0, 0, 1] });
  return d;
})();
const splitTipped = (() => { const d = structuredClone(flatLocked); d.ribbons.at(-1).split = { n: 3, len: 0.2, spread: 0.2 }; return d; })();
// the drill ringlet (B11): the sample with a drill hanging from behind its right ear to below the shoulder, eight turns
const drilled = (() => {
  const d = structuredClone(sample), g = addGroup(d, { name: 'Drill' });
  const c = addCurve(d, [[-0.07, 0.15, -0.03], [-0.085, 0.1, -0.04], [-0.095, 0.04, -0.045], [-0.1, -0.03, -0.045], [-0.1, -0.1, -0.04], [-0.1, -0.17, -0.035]], { group: g.id });
  const t = addTube(d, c.id, { samples: sampleCurves(d) });
  makeDrill(t, polylineLength(sampleCurves(d).get(c.id)));
  return d;
})();
// the braid (H2-20): the sample with twin plaits, a mirrored group's one plait from behind the right ear to 60 cm down,
// gathered into a tuft
const braided = (() => {
  const d = structuredClone(sample), g = addGroup(d, { name: 'Plaits' });
  g.sym = true;
  const c = addCurve(d, [[-0.075, 0.12, -0.06], [-0.095, 0.05, -0.075], [-0.11, -0.03, -0.08], [-0.12, -0.13, -0.075], [-0.125, -0.25, -0.07], [-0.125, -0.36, -0.065], [-0.125, -0.46, -0.06]], { group: g.id });
  const t = addTube(d, c.id, { samples: sampleCurves(d) });
  makeBraid(t, polylineLength(sampleCurves(d).get(c.id)), { tail: 0.15 });
  return d;
})();
// the Preset Library (B14): the sample with every built-in element added to it
const presetted = (() => {
  const d = structuredClone(sample);
  for (const p of BUILT_IN_ELEMENTS) { const r = insertElement(d, builtInElement(p.id, structuredClone(sample))); if (r.error) throw new Error(`${p.id}: ${r.error}`); }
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
// the hair's material on the worn character (B12): its MToon, and whether its matcap and rim mask reach real images
// …and (B6) its colour and shade textures, decoded: the first pixel of each row, root (row 0) to tip
function hairLook({ json, bin, id }) {
  const node = json.nodes.find((n) => n.mesh != null && n.extras?.vrmxaFit?.item === id);
  const mat = node ? json.materials[json.meshes[node.mesh].primitives[0].material] : null;
  const mt = mat?.extensions?.VRMC_materials_mtoon || {};
  const image = (t) => (t && json.textures[t.index] ? json.images[json.textures[t.index].source] : null);
  const ok = (t) => { const im = image(t); return !!im && (im.bufferView != null || !!im.uri); };
  const column = (t) => { const im = image(t); if (im?.bufferView == null) return null; const p = decodePng(bufferViewBytes(json, bin, im.bufferView)); return Array.from({ length: p.height }, (_, y) => Array.from(p.data.slice(y * p.width * 4, y * p.width * 4 + 3))); };
  const base = mat?.pbrMetallicRoughness?.baseColorTexture;
  return { mtoon: mt, matcap: ok(mt.matcapTexture), rimMask: ok(mt.rimMultiplyTexture), ownShade: !!base && image(mt.shadeMultiplyTexture) !== image(base), colours: column(base), shades: column(mt.shadeMultiplyTexture), line: column(mt.outlineWidthMultiplyTexture) };
}
const looks = {};
const checks = {};
// the item's vertices, and those weighted wholly to its head joint
// the worn hair's vertex count: every primitive of the item's meshes on the drawn character
function wornVertices({ json, bin, id }) {
  let n = 0;
  for (const node of json.nodes) if (node.mesh != null && node.extras?.vrmxaFit?.item === id) for (const p of json.meshes[node.mesh].primitives) n += json.accessors[p.attributes.POSITION].count;
  return n;
}
function itemVertices(glb) {
  const { json, bin } = parseGlb(glb);
  const headNode = json.nodes.findIndex((n) => /head/i.test(n.name || ''));
  let all = 0, onHead = 0;
  json.nodes.forEach((n) => {
    if (n.mesh == null) return;
    const joints = n.skin != null ? json.skins[n.skin].joints : [];
    for (const p of json.meshes[n.mesh].primitives) {
      const pos = readAccessor(json, bin, p.attributes.POSITION), count = (pos.data ?? pos).length / 3;
      all += count;
      if (p.attributes.JOINTS_0 == null) continue;
      const j = readAccessor(json, bin, p.attributes.JOINTS_0), w = readAccessor(json, bin, p.attributes.WEIGHTS_0), jd = j.data ?? j, wd = w.data ?? w;
      for (let i = 0; i < count; i++) if (joints[jd[i * 4]] === headNode && wd[i * 4] > 0.999) onHead++;
    }
  });
  return { all, onHead };
}
const verts = {}, warned = {}, worn = {}, wornSprings = {};
for (const [label, doc] of [['sample', sample], ['generated', fromGenerated], ['strands', strands], ['blunt', blunt], ['shaped', shaped], ['coloured', coloured], ['lined', lined], ['covered', covered], ['curtain', curtained], ['edged', edged], ['curtainEdged', curtainEdged], ['flat', flatLocked], ['split', splitTipped], ['presets', presetted], ['drill', drilled], ['braid', braided]]) {
  const { bytes } = await hairItem(doc, { body: spec, name: `Check ${label}`, meta: { authors: ['check'], licenseUrl: 'https://vrm.dev/licenses/1.0/' }, colliders: true, thumbnail: png });
  const item = await readItem(bytes);
  const isb = parseGlb(item.entries.get('model.glb')).json.extensions.VRMC_springBone;
  verts[label] = itemVertices(item.entries.get('model.glb'));
  const report = await checkItem(bytes); // an array of findings (vrmx-core checker.js Report.done)
  const errors = report.filter((p) => p.severity === 'error');
  const warnings = report.filter((p) => p.severity === 'warning');
  warned[label] = warnings.map((w) => w.code || w.message).sort();
  const plain = await wear(bytes), tall = await wear(bytes, setEdits(newEdits(), [['body.height', 1]]));
  const p = measure(plain, isb), t = measure(tall, isb);
  looks[label] = { doc: lookMtoonOf(doc), worn: hairLook(plain) };
  worn[label] = wornVertices(plain);
  // the hair's spring settings as the character carries them: its springs come after the body's own
  wornSprings[label] = [...new Set(plain.json.extensions.VRMC_springBone.springs.slice(-isb.springs.length).flatMap((sp) => sp.joints).filter((j) => 'stiffness' in j).map((j) => `${j.stiffness}/${j.gravityPower}/${j.dragForce}`))];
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
// the look (B12): a document with one wears its highlight and rim, images and all, exactly as written; one without (the
// sample, saved before) wears neither
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
checks.lookWorn = ['strands', 'blunt', 'covered', 'curtain'].every((k) => {
  const { doc, worn } = looks[k];
  return doc && worn.matcap && worn.rimMask && Object.entries(doc).every(([f, v]) => same(worn.mtoon[f], v));
});
// the outline (B22): a new hairstyle's item wears MToon's outline on the character, as wide as Spec's own line; the
// sample (saved before) wears none
checks.outlineWorn = ['strands', 'blunt', 'covered', 'curtain'].every((k) => looks[k].worn.mtoon.outlineWidthMode === 'worldCoordinates' && looks[k].worn.mtoon.outlineWidthFactor === 0.0008)
  && looks.sample.worn.mtoon.outlineWidthMode === undefined;
// the line's thickness (H2-27): the thinned item wears its width texture, the first group's band at half weight and
// thinning to 30 % at the tip, the outline as wide as before; the others wear none
checks.lineWidthWorn = (() => {
  const col = looks.lined.worn.line, along = lineAlong(0.3);
  return !!col && looks.lined.worn.mtoon.outlineWidthFactor === 0.0008 && col.every((px, y) => Math.abs(px[1] - Math.round(255 * 0.5 * along(y / (col.length - 1)))) <= 1)
    && ['sample', 'strands', 'coloured', 'curtain'].every((k) => !looks[k].worn.line && looks[k].worn.mtoon.outlineWidthMultiplyTexture === undefined);
})();
console.log('line width worn:', JSON.stringify(looks.lined.worn.line?.filter((_, y) => y % 9 === 0).map((px) => px[1])));
// the shadow line (B23): the coloured strands, which set one, wear it as written; the others, which don't, leave MToon's
// own (no field written)
checks.shadowWorn = looks.coloured.worn.mtoon.shadingShiftFactor === -0.2 && looks.coloured.worn.mtoon.shadingToonyFactor === 0.95
  && ['sample', 'strands', 'blunt', 'covered', 'curtain'].every((k) => looks[k].worn.mtoon.shadingShiftFactor === undefined && looks[k].worn.mtoon.shadingToonyFactor === undefined);
// the spring settings (B8): the coloured strands, which set their own, wear them on every hair joint as written; the
// others carry hair-locks' defaults
checks.springsWorn = same(wornSprings.coloured, ['1.1/0.15/0.55']) && same(wornSprings.strands, ['0.6/0/0.4']) && same(wornSprings.sample, ['0.6/0/0.4']);
console.log('springs worn:', JSON.stringify({ coloured: wornSprings.coloured, strands: wornSprings.strands }));
checks.noLookWithout = !looks.sample.doc && !looks.sample.worn.matcap && !looks.sample.worn.rimMask && looks.sample.worn.mtoon.parametricRimColorFactor === undefined;
console.log('look:', JSON.stringify({ strands: { ...looks.strands.worn, colours: undefined, shades: undefined }, sample: { ...looks.sample.worn, colours: undefined, shades: undefined } }));
// root and shade colours (B6): worn with a shade texture of its own, the chosen root at its root end and the chosen
// shade at its tip (within the PNG's rounding and the bake's), the shade factor 1; the plain strands keep the shared one
const near = (a, hex, d = 3) => !!a && a.every((v, i) => Math.abs(v - parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16)) <= d);
{
  const w = looks.coloured.worn;
  checks.colouredShadeOwn = w.ownShade && same(w.mtoon.shadeColorFactor, [1, 1, 1]) && !looks.strands.worn.ownShade;
  checks.colouredRootWorn = near(w.colours?.[0], '#1a1410');
  checks.colouredShadeWorn = near(w.shades?.at(-1), '#3a4460');
  console.log('coloured:', JSON.stringify({ root: w.colours?.[0], tip: w.colours?.at(-1), shadeRoot: w.shades?.[0], shadeTip: w.shades?.at(-1), factor: w.mtoon.shadeColorFactor, plainFactor: looks.strands.worn.mtoon.shadeColorFactor }));
}
// the cover reaches the item: its vertices on top of the same locks', all on the head joint
const coverVerts = scalpMesh(covered.scalps[0]).pos.length;
checks.coverInItem = verts.covered.all - verts.generated.all === coverVerts;
checks.coverOnHead = verts.covered.onHead - verts.generated.onHead === coverVerts;
console.log('cover:', JSON.stringify({ coverVerts, generated: verts.generated, covered: verts.covered }));
// the curtain reaches the item whole: as many vertices as the conversion makes
const curtainVerts = convertDocument(curtained).reduce((s, g) => s + g.pos.length, 0);
checks.curtainInItem = verts.curtain.all === curtainVerts;
console.log('curtain:', JSON.stringify({ converted: curtainVerts, item: verts.curtain, curves: curtained.curves.length, walls: curtained.walls.length }));
// the blunt strands reach the item whole, their caps included: as many vertices as the conversion makes, and the open
// tips add triangles (a fan over each tip's ring) but no vertices
const bluntConv = convertDocument(blunt), strandsConv = convertDocument(strands);
const tris = (conv) => conv.reduce((s, g) => s + g.faces.reduce((t, f) => t + f.length - 2, 0), 0);
checks.bluntInItem = verts.blunt.all === bluntConv.reduce((s, g) => s + g.pos.length, 0);
checks.bluntCapped = blunt.tubes.every((u) => !u.collapse) && tris(bluntConv) > tris(strandsConv);
console.log('blunt:', JSON.stringify({ locks: blunt.tubes.length, item: verts.blunt, tris: { pointed: tris(strandsConv), blunt: tris(bluntConv) } }));
// the shaped strands reach the item whole (as many vertices as the conversion makes), and every lock is shaped: its
// root ring about 35 % as wide as the plain strand's ("Thin root")
const shapedConv = convertDocument(shaped);
checks.shapedInItem = verts.shaped.all === shapedConv.reduce((s, g) => s + g.pos.length, 0);
const rootWidths = (() => {
  const a = sampleCurves(shaped), b = sampleCurves(strands), w = (R) => Math.hypot(...R.rings[0][1].map((v, k) => v - R.rings[0][0][k]));
  return shaped.tubes.map((u, i) => w(tubeRings(u, a.get(u.curve))) / w(tubeRings(strands.tubes[i], b.get(u.curve))));
})();
checks.shapedChanged = rootWidths.every((k) => Math.abs(k - 0.35) < 0.02);
// …and the shape reaches the mesh: most converted vertices lie off every plain one (the half turn moves them), and the
// counts stay within a few (near a closed tip a thinner ring brings a pair within the weld's 4 % of a step)
const meshMoved = (() => {
  const all = (conv) => conv.flatMap((g) => g.pos), q = 1e-4, key = (p) => p.map((v) => Math.round(v / q)).join(',');
  const plain = new Set(all(strandsConv).map(key)), moved = all(shapedConv).filter((p) => !plain.has(key(p))).length;
  return { moved, of: all(shapedConv).length, plain: all(strandsConv).length };
})();
checks.shapedInMesh = meshMoved.moved > 0.8 * meshMoved.of && Math.abs(meshMoved.of - meshMoved.plain) < 0.002 * meshMoved.plain;
console.log('shaped:', JSON.stringify({ locks: shaped.tubes.length, item: verts.shaped, rootWidth: [Math.min(...rootWidths), Math.max(...rootWidths)].map((k) => +k.toFixed(3)), mesh: meshMoved }));
// edge lines (B24): the hem reaches the item, as many vertices as rig.js adds on top of the plain item's, every ring
// vertex on its edge vertex's joints; the item checker finds nothing more to warn of; the plain cases have none
{
  const plain = { sample: rigDocument(sample), curtain: rigDocument(curtained) };
  const hemmed = { sample: rigDocument(edged, { hem: true }), curtain: rigDocument(curtainEdged, { hem: true }) };
  checks.edgesInItem = verts.edged.all === verts.sample.all + hemmed.sample.stats.hem.vertices && hemmed.sample.stats.hem.edges > 100
    && verts.curtainEdged.all === verts.curtain.all + hemmed.curtain.stats.hem.vertices && hemmed.curtain.stats.hem.edges > 0;
  // …and on the character: the worn hair has the hem's vertices on top of the plain item's
  checks.edgesWorn = worn.edged - worn.sample === hemmed.sample.stats.hem.vertices && worn.curtainEdged - worn.curtain === hemmed.curtain.stats.hem.vertices;
  checks.edgesNoNewWarnings = same(warned.edged, warned.sample) && same(warned.curtainEdged, warned.curtain);
  checks.edgesOnlyWhenAsked = !('hem' in plain.sample.stats) && looks.edged.worn.mtoon.outlineWidthFactor === 0.0008;
  console.log('edges:', JSON.stringify({ sample: { plain: plain.sample.stats.triangles, hem: hemmed.sample.stats.hem }, curtain: { plain: plain.curtain.stats.triangles, hem: hemmed.curtain.stats.hem }, worn: { sample: worn.sample, edged: worn.edged, curtain: worn.curtain, curtainEdged: worn.curtainEdged }, warnings: { sample: warned.sample, edged: warned.edged, curtain: warned.curtain, curtainEdged: warned.curtainEdged } }));
}
// split tips (B9): the split lock's item passes and is worn like the unsplit one, with the points' vertices on top and no
// new warnings; its springs are as many
{
  const a = rigDocument(flatLocked).stats, b = rigDocument(splitTipped).stats;
  checks.splitInItem = verts.split.all - verts.flat.all === b.vertices - a.vertices && b.vertices > a.vertices && b.chains === a.chains;
  checks.splitWorn = worn.split - worn.flat === verts.split.all - verts.flat.all;
  checks.splitNoNewWarnings = same(warned.split, warned.flat);
  console.log('split:', JSON.stringify({ item: { flat: verts.flat.all, split: verts.split.all }, triangles: { flat: a.triangles, split: b.triangles }, worn: { flat: worn.flat, split: worn.split }, warnings: warned.split }));
}
// the Preset Library (B14): every built-in element added to the sample makes an item that passes, worn with the added
// locks' vertices on top of the sample's, and no new warnings
{
  const a = rigDocument(sample).stats, b = rigDocument(presetted).stats;
  checks.presetsInItem = verts.presets.all - verts.sample.all === b.vertices - a.vertices && b.chains > a.chains;
  checks.presetsWorn = worn.presets - worn.sample === verts.presets.all - verts.sample.all;
  checks.presetsNoNewWarnings = same(warned.presets, warned.sample);
  console.log('presets:', JSON.stringify({ elements: BUILT_IN_ELEMENTS.length, item: { sample: verts.sample.all, presets: verts.presets.all }, chains: { sample: a.chains, presets: b.chains }, warnings: warned.presets }));
}
// the drill ringlet (B11): its item passes, worn with its vertices on top of the sample's, no new warnings, one more
// spring chain
{
  const a = rigDocument(sample).stats, b = rigDocument(drilled).stats;
  checks.drillInItem = verts.drill.all - verts.sample.all === b.vertices - a.vertices && b.vertices - a.vertices > 400 && b.chains === a.chains + 1;
  checks.drillWorn = worn.drill - worn.sample === verts.drill.all - verts.sample.all;
  checks.drillNoNewWarnings = same(warned.drill, warned.sample);
  console.log('drill:', JSON.stringify({ added: { vertices: b.vertices - a.vertices, triangles: b.triangles - a.triangles, chains: b.chains - a.chains }, warnings: warned.drill }));
}
// the braid (H2-20): its item passes, worn with its vertices on top of the sample's, no new warnings, a spring chain for
// each plait of the pair
{
  const a = rigDocument(sample).stats, b = rigDocument(braided).stats;
  checks.braidInItem = verts.braid.all - verts.sample.all === b.vertices - a.vertices && b.vertices - a.vertices > 2000 && b.chains === a.chains + 2;
  checks.braidWorn = worn.braid - worn.sample === verts.braid.all - verts.sample.all;
  checks.braidNoNewWarnings = same(warned.braid, warned.sample);
  console.log('braid:', JSON.stringify({ added: { vertices: b.vertices - a.vertices, triangles: b.triangles - a.triangles, chains: b.chains - a.chains }, warnings: warned.braid }));
}
// an accessory that follows a lock (H2-14): in the hair item as another primitive on the hair's skin, and worn on Spec
// it keeps its own material and stays on the lock's spring joints
{
  const d = structuredClone(sample), sm = sampleCurves(d), f = lineFrame(sm.get('c241'), 0.85);
  const a = accessoryFrom(LIBRARY.find((e) => e.id === 'bow-ribbon'), f.p, qrot(f.q, [0, 0, 1]), 'x1');
  d.accessories = [a];
  attachAccessory(d, a, sm, true);
  const { bytes } = await hairItem(d, { body: spec, name: 'Check accessory', meta: { authors: ['check'], licenseUrl: 'https://vrm.dev/licenses/1.0/' }, colliders: true, thumbnail: png });
  const findings = await checkItem(bytes);
  const w = await wear(bytes), { json, bin } = w;
  const isRibbon = (p) => /^Ribbon bow/.test(json.materials[p.material]?.name || '');
  const node = json.nodes.find((n) => n.mesh != null && n.extras?.vrmxaFit?.item === w.id && json.meshes[n.mesh].primitives.some(isRibbon));
  const prim = node && json.meshes[node.mesh].primitives.find(isRibbon);
  const springNodes = new Set(json.extensions.VRMC_springBone.springs.flatMap((sp) => sp.joints.map((j) => j.node)));
  let onChain = false, names = [];
  if (prim && node.skin != null) {
    const joints = json.skins[node.skin].joints, J = readAccessor(json, bin, prim.attributes.JOINTS_0), W = readAccessor(json, bin, prim.attributes.WEIGHTS_0), jd = J.data ?? J, wd = W.data ?? W;
    const used = new Set();
    for (let i = 0; i < jd.length; i++) if (wd[i] > 0) used.add(joints[jd[i]]);
    names = [...used].map((n) => json.nodes[n].name);
    onChain = [...used].some((n) => springNodes.has(n));
  }
  checks.accessoryOnLockItem = Array.isArray(findings) && findings.length === 0;
  checks.accessoryOnLockWorn = !!prim && onChain && json.materials[prim.material]?.extensions?.VRMC_materials_mtoon != null;
  console.log('accessory:', JSON.stringify({ findings, worn: !!prim, joints: names }));
}
console.log('checks:', JSON.stringify(checks));
if (!Object.values(checks).every(Boolean)) process.exit(1);
