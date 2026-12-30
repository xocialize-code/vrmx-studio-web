// A swinging garment on the stage (src/outfit/preview.js rigOn) and the motions that show it (src/outfit/motion.js), in
// Node: the garment's own bones on the stage are the item file's, node for node (where each stands at rest, what it
// follows and by how much, every joint's values, the colliders), so what the Item Designer plays is what the item
// does; the preview builds a garment with the swing it is worn with, and takes its bones away with it; the motions'
// clock counts the engine's steps whatever the display's rate. The stage here is three's objects made from Spec's
// file by hand, and the spring classes are stand-ins that keep what they were given (three-vrm's own are loaded by
// the page, src/outfit/springs.js).
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { outfitBody, newRecipe, makeGarment, outfitItem, SWING } from '@vrmxa-core/outfit/index.js';
import { parseGlb, readAccessor } from '@vrmxa-core/glb.js';
import { humanBones } from '@vrmxa-core/measure/bodyMeasure.js';
import { createOutfit } from '../src/outfit/doc.js';
import { rigOn, createOutfitPreview } from '../src/outfit/preview.js';
import { rowsFor } from '../src/outfit/tailor.js';
import { catalogRows, runCatalog } from '../src/outfit/catalog.js';
import { MOTIONS, MOTION_NAMES, MOTION_HELP, MOTION_BLEND, MOTION_STEP, MOTION_CATCH, createStepper, poseAt, mixPose, applyPose } from '../src/outfit/motion.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const META = { authors: ['Test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' };
let body;
beforeAll(() => { body = outfitBody(specVrm); });

// Spec on a stage, as three's loader leaves it: a bone a node, the body's mesh bound to its skin's joints in their order
function stageOf(bytes) {
  const { json, bin } = parseGlb(bytes);
  const nodes = json.nodes.map((n) => {
    const o = new THREE.Bone();
    o.name = n.name;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  json.nodes.forEach((n, i) => (n.children || []).forEach((c) => nodes[i].add(nodes[c])));
  const scene = new THREE.Scene();
  for (const r of json.scenes[json.scene ?? 0].nodes) scene.add(nodes[r]);
  const ibm = readAccessor(json, bin, json.skins[body.skinIndex].inverseBindMatrices);
  const skeleton = new THREE.Skeleton(body.skinJoints.map((j) => nodes[j]), body.skinJoints.map((_, k) => new THREE.Matrix4().fromArray(ibm, k * 16)));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(body.count * 3), 3));
  geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(body.index), 1));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  mesh.userData.piece = `${body.mesh}/${body.primitive}`;
  scene.add(mesh);
  mesh.bind(skeleton, new THREE.Matrix4());
  scene.updateMatrixWorld(true);
  const human = humanBones(json);
  return { scene, mesh, bone: (name) => nodes[human[name]] };
}

// stand-ins for three-vrm's spring classes: they keep what they are given and count what is asked of them
function springs() {
  const asked = { made: 0, inits: 0, updates: [], resets: 0 };
  class Capsule { constructor(p) { Object.assign(this, p); } }
  class Collider extends THREE.Object3D { constructor(shape) { super(); this.shape = shape; } }
  class Joint { constructor(bone, child, settings, colliderGroups) { Object.assign(this, { bone, child, settings, colliderGroups }); } }
  class Manager {
    constructor() { this.joints = new Set(); asked.made++; }
    addJoint(j) { this.joints.add(j); }
    setInitState() { asked.inits++; }
    update(dt) { asked.updates.push(dt); }
    reset() { asked.resets++; }
  }
  return { Manager, Joint, Collider, Capsule, asked };
}

const swung = (id, values = {}) => { const r = newRecipe(id); Object.assign(r.values, values); return r; };
const near = (a, b, eps = 1e-5) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < eps);
// the same turn, whichever of a quaternion's two signs it is written with
const sameTurn = (a, b, eps = 1e-5) => near(a, b, eps) || near(a, b.map((x) => -x), eps);

describe('a swinging garment on the stage', () => {
  it('has the item file\'s own bones, node for node: rest, what each follows, the joints\' values, the colliders', async () => {
    // (and a tail's one chain, rooted on the hips: the nodes it lifts on follow her back, nothing follows a leg)
    for (const [id, values] of [['skirt', { swing: 1 }], ['skirt', { length: 0.9, flare: 0.7, swing: 0.5 }], ['dress', { swing: 1 }], ['apron', { swing: 1 }], ['cattail', { swing: 1 }], ['foxtail', { rise: 0.1, swing: 0.5 }]]) {
      const recipe = swung(id, values), label = `${id} ${JSON.stringify(values)}`;
      const stage = stageOf(specVrm), spring = springs();
      const rig = rigOn(stage.mesh, body, makeGarment(body, recipe).rig, spring);
      // the item, and which of its nodes is which humanoid bone (by Spec's names)
      const { item } = await outfitItem(specVrm, recipe, { meta: META, body });
      const { json } = parseGlb(item.entries.get('model.glb'));
      const specJson = parseGlb(specVrm).json, humanOfName = new Map(Object.entries(humanBones(specJson)).map(([k, v]) => [specJson.nodes[v].name, k]));
      const parentOf = new Map();
      json.nodes.forEach((n, i) => (n.children || []).forEach((c) => parentOf.set(c, i)));
      const nodeOf = new Map(json.nodes.map((n, i) => [n.name, i]));
      const stageHuman = new Map(Object.keys(body.boneIndexOfHuman).map((h) => [stage.mesh.skeleton.bones[body.boneIndexOfHuman[h]], h]));
      // every bone: its place and turn under its parent, and the same parent
      expect(rig.bones.length, label).toBeGreaterThan(id === 'apron' ? 10 : /tail/.test(id) ? 3 : 40);
      if (/tail/.test(id)) { expect(rig.follows.map((f) => stageHuman.get(f.source)), label).toEqual(['spine', 'upperChest', 'spine', 'upperChest', 'spine', 'upperChest']); expect(stageHuman.get(rig.bones[0].parent), label).toBe('hips'); }
      for (const b of rig.bones) {
        const i = nodeOf.get(b.name), n = json.nodes[i];
        expect(n, `${label}: the item has ${b.name}`).toBeTruthy();
        expect(near(b.position.toArray(), n.translation || [0, 0, 0]), `${label}: ${b.name} stands where the file has it`).toBe(true);
        expect(sameTurn(b.quaternion.toArray(), n.rotation || [0, 0, 0, 1]), `${label}: ${b.name} is turned as the file has it`).toBe(true);
        const p = json.nodes[parentOf.get(i)];
        expect(stageHuman.get(b.parent) ?? b.parent.name, `${label}: ${b.name}'s parent`).toBe(humanOfName.get(p.name) ?? p.name);
      }
      // what follows a leg: the same nodes, the same sources, the same weights; and no other node of the file follows
      const constrained = json.nodes.filter((n) => n.extensions?.VRMC_node_constraint);
      expect(rig.follows.length, label).toBe(constrained.length);
      for (const f of rig.follows) {
        const c = json.nodes[nodeOf.get(f.bone.name)].extensions.VRMC_node_constraint.constraint.rotation;
        expect(stageHuman.get(f.source), `${label}: ${f.bone.name} follows`).toBe(humanOfName.get(json.nodes[c.source].name));
        expect(f.weight).toBeCloseTo(c.weight ?? 1, 6);
      }
      // the chains: a joint for each bone of a spring and the one under it, with the file's values, meeting the legs
      const sb = json.extensions.VRMC_springBone;
      const fileJoints = sb.springs.flatMap((sp) => sp.joints.slice(0, -1).map((j, k) => ({ ...j, child: sp.joints[k + 1].node, hits: (sp.colliderGroups || []).length > 0 })));
      const joints = [...rig.manager.joints];
      expect(joints.length, label).toBe(fileJoints.length);
      joints.forEach((j, k) => {
        const f = fileJoints[k];
        expect([j.bone.name, j.child.name], label).toEqual([json.nodes[f.node].name, json.nodes[f.child].name]);
        expect(j.settings.hitRadius).toBeCloseTo(f.hitRadius, 6);
        expect(j.settings.stiffness).toBeCloseTo(f.stiffness, 6);
        expect(j.settings.dragForce).toBeCloseTo(f.dragForce, 6);
        expect(j.settings.gravityPower).toBeCloseTo(f.gravityPower ?? 0, 6);
        expect(near(j.settings.gravityDir.toArray(), f.gravityDir || [0, -1, 0])).toBe(true);
        expect(j.colliderGroups.length > 0, `${label}: ${j.bone.name} meets the legs`).toBe(f.hits);
      });
      // the colliders: on the same bones, the same capsules
      expect(rig.colliders.length, label).toBe(sb.colliders.length);
      rig.colliders.forEach((c, k) => {
        const f = sb.colliders[k];
        expect(stageHuman.get(c.parent), label).toBe(humanOfName.get(json.nodes[f.node].name));
        expect(near(c.shape.offset.toArray(), f.shape.capsule.offset)).toBe(true);
        expect(near(c.shape.tail.toArray(), f.shape.capsule.tail)).toBe(true);
        expect(c.shape.radius).toBeCloseTo(f.shape.capsule.radius, 6);
      });
      // the cloth is bound to the body's bones and then the garment's own, in the order its joints count them
      expect(rig.skeleton.bones.slice(0, body.skinJoints.length)).toEqual(stage.mesh.skeleton.bones);
      expect(rig.skeleton.bones.slice(body.skinJoints.length)).toEqual(rig.bones);
      expect(spring.asked.inits).toBe(1);
    }
  });

  it('is made at rest whatever the body is doing, the nodes that follow a leg turned with it', () => {
    const recipe = swung('skirt', { swing: 1 });
    const still = stageOf(specVrm), moving = stageOf(specVrm);
    const lift = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, 0, 0));
    moving.bone('leftUpperLeg').quaternion.multiply(lift);
    moving.scene.updateMatrixWorld(true);
    const a = rigOn(still.mesh, body, makeGarment(body, recipe).rig, springs());
    const b = rigOn(moving.mesh, body, makeGarment(body, recipe).rig, springs());
    // the same rest: every bone's place, and every bone's turn but those of the nodes that follow the lifted leg
    // (the chain straight to the right follows the left leg by nothing)
    const following = new Set(b.follows.filter((f) => f.source === moving.bone('leftUpperLeg') && f.weight > 0).map((f) => f.bone));
    expect(following.size).toBe(SWING.round - 1);
    let turned = 0;
    b.bones.forEach((bone, i) => {
      expect(near(bone.position.toArray(), a.bones[i].position.toArray()), bone.name).toBe(true);
      const same = sameTurn(bone.quaternion.toArray(), a.bones[i].quaternion.toArray());
      if (following.has(bone)) { if (!same) turned++; } else expect(same, `${bone.name} is at rest`).toBe(true);
    });
    expect(turned).toBeGreaterThan(SWING.round / 2);
    // and the inverse binds are the rest's, not the pose's
    expect(b.skeleton.boneInverses.slice(body.skinJoints.length).every((m, i) => near(m.toArray(), a.skeleton.boneInverses[body.skinJoints.length + i].toArray()))).toBe(true);
    // a step follows the leg again; a reset puts the chains back with no speed
    const spring = springs(), c = rigOn(still.mesh, body, makeGarment(body, recipe).rig, spring);
    const root = c.follows.find((f) => f.source === still.bone('leftUpperLeg') && f.weight > 0.9);
    const before = root.bone.quaternion.clone();
    still.bone('leftUpperLeg').quaternion.multiply(lift);
    c.step(MOTION_STEP);
    expect(root.bone.quaternion.angleTo(before)).toBeGreaterThan(0.5);
    expect(spring.asked.updates).toEqual([MOTION_STEP]);
    c.reset();
    expect(spring.asked.resets).toBe(1);
    // taken away: nothing of it is left on the body's bones
    const kids = (s) => s.mesh.skeleton.bones.reduce((n, o) => n + o.children.length, 0);
    const bare = kids(stageOf(specVrm));
    expect(kids(still)).toBeGreaterThan(bare);
    c.dispose(); a.dispose();
    expect(kids(still)).toBe(bare);
  });

  it('refuses to hang a garment with no spring bones to hang it from', () => {
    const stage = stageOf(specVrm);
    expect(() => rigOn(stage.mesh, body, makeGarment(body, swung('skirt', { swing: 1 })).rig, undefined)).toThrow(/spring/);
  });
});

describe('the preview of a swinging garment', () => {
  const previewOf = () => {
    const stage = stageOf(specVrm), spring = springs();
    const preview = createOutfitPreview({ model: { scene: stage.scene }, body, material: () => new THREE.MeshBasicMaterial(), spring });
    return { stage, spring, preview };
  };
  const plain = (o, id) => { o.commands.setPattern(id, { type: 'none' }); };

  it('hangs the cloth and its lining from the garment\'s own bones, and takes them away with the swing', () => {
    const { stage, preview } = previewOf();
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['skirt'] });
    const id = o.state.garments[0].id;
    plain(o, id);
    o.commands.setLining(id, true);
    preview.update(o.state.garments);
    expect(preview.rig(id)).toBe(null);
    expect(preview.meshes(id)[0].skeleton).toBe(stage.mesh.skeleton);
    const kids = () => stage.mesh.skeleton.bones.reduce((n, b) => n + b.children.length, 0), bare = kids();
    // swing on: the shape is built again, on bones of its own
    o.commands.setValue(id, 'swing', 0.5);
    expect(preview.update(o.state.garments).rebuilt).toEqual([id]);
    const rig = preview.rig(id);
    expect(rig.bones.length).toBeGreaterThan(40);
    expect(preview.built(id).rig.springs.length).toBe(SWING.round);
    for (const m of [...preview.meshes(id), ...preview.linings(id)]) expect(m.skeleton, m.name).toBe(rig.skeleton);
    expect(preview.linings(id).length).toBe(1);
    expect(kids()).toBeGreaterThan(bare);
    // a change of the value alone hangs it from new chains (other values), the old ones gone
    o.commands.setValue(id, 'swing', 1);
    expect(preview.update(o.state.garments).rebuilt).toEqual([id]);
    expect(preview.rig(id)).not.toBe(rig);
    expect(kids() - bare).toBe(SWING.round + preview.rig(id).colliders.length);
    const soft = [...preview.rig(id).manager.joints].at(-1).settings.stiffness, softer = [...rig.manager.joints].at(-1).settings.stiffness;
    expect(soft).toBeLessThan(softer);
    // a change of the look keeps the chains
    const kept = preview.rig(id);
    o.commands.setColour(id, 'base', '#336699');
    expect(preview.update(o.state.garments).rebuilt).toEqual([]);
    expect(preview.rig(id)).toBe(kept);
    // swing off, and the garment dropped: nothing left on the body's bones
    o.commands.setValue(id, 'swing', 0);
    preview.update(o.state.garments);
    expect(preview.rig(id)).toBe(null);
    expect(kids()).toBe(bare);
    expect(preview.meshes(id)[0].skeleton).toBe(stage.mesh.skeleton);
    o.commands.setValue(id, 'swing', 1);
    preview.update(o.state.garments);
    expect(kids()).toBeGreaterThan(bare);
    preview.update([]);
    expect(kids()).toBe(bare);
  });

  it('hangs a tail from its one chain, and pins it again with the swing off', () => {
    const { stage, preview } = previewOf();
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['skirt', 'cattail'] });
    const [skirt, tail] = o.state.garments.map((g) => g.id);
    plain(o, skirt);
    o.commands.setValue(tail, 'swing', 0);
    preview.update(o.state.garments);
    expect(preview.rig(tail)).toBe(null);
    const still = Array.from(preview.built(tail).parts[0].position);
    o.commands.setValue(tail, 'swing', 1);
    expect(preview.update(o.state.garments).rebuilt).toEqual([tail]);
    const rig = preview.rig(tail);
    // (first the six nodes it lifts on)
    expect(rig.bones.map((b) => b.name)).toEqual(rig.bones.map((_, s) => (s < 6 ? `tail_lift_${s >> 1}_${s % 2}` : `tail_swing_${s - 6}`)));
    expect(rig.manager.joints.size).toBe(rig.bones.length - 7);
    for (const m of preview.meshes(tail)) expect(m.skeleton).toBe(rig.skeleton);
    // the same tail, vertex for vertex: only what it hangs from changed
    expect(Array.from(preview.built(tail).parts[0].position)).toEqual(still);
    // a skirt that swings under it: the tail is built again over it (it lies over the skirt), with its own chain still
    o.commands.setValue(skirt, 'swing', 1);
    expect(preview.update(o.state.garments).rebuilt).toEqual([skirt, tail]);
    expect(preview.rig(tail).bones.map((b) => b.name)).toEqual(rig.bones.map((b) => b.name));
    expect(preview.built(tail).rig.springs.map((x) => x.name)).toEqual(['tail_swing']);
    o.commands.setValue(tail, 'swing', 0);
    preview.update(o.state.garments);
    expect(preview.rig(tail)).toBe(null);
    expect(preview.meshes(tail)[0].skeleton).toBe(stage.mesh.skeleton);
  });

  it('builds an apron with the swing of the dress it is worn over', () => {
    const { preview } = previewOf();
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['dress', 'apron'] });
    const [dress, apron] = o.state.garments.map((g) => g.id);
    plain(o, dress); plain(o, apron);
    preview.update(o.state.garments);
    expect([preview.rig(dress), preview.rig(apron)]).toEqual([null, null]);
    // the dress swings: the apron, whose own recipe says nothing, is built again and swings with it
    o.commands.setValue(dress, 'swing', 1);
    expect(preview.update(o.state.garments).rebuilt.sort()).toEqual([dress, apron].sort());
    expect(o.state.garments[1].recipe.values.swing).toBeUndefined();
    expect(preview.rig(dress)).toBeTruthy();
    expect(preview.rig(apron)).toBeTruthy();
    // every chain steps, and stands back at rest, together
    const steps = () => [dress, apron].map((id) => preview.rig(id)).every((r) => r);
    expect(steps()).toBe(true);
    preview.step(MOTION_STEP);
    preview.reset();
    // the dress still again: so is the apron
    o.commands.setValue(dress, 'swing', 0);
    preview.update(o.state.garments);
    expect([preview.rig(dress), preview.rig(apron)]).toEqual([null, null]);
  });
});

describe('the Swing value in the panels', () => {
  it('is a Tailor row of the swept garments, shown as none at 0', () => {
    for (const id of ['skirt', 'dress', 'robe', 'apron']) {
      const row = rowsFor(newRecipe(id)).find((r) => r.field === 'swing');
      expect(row, id).toBeTruthy();
      expect(row.name).toBe('Swing');
      expect(row.group).toBe('cloth');
      expect(row.show(0)).toBe('none');
      expect(row.show(0.5)).toMatch(/50/);
      // typed as a percentage though it shows a word at 0: "60" over "none" is 60 %, not 100 %
      expect(row.percent, id).toBe(true);
    }
    expect(rowsFor(newRecipe('pants')).some((r) => r.field === 'swing')).toBe(false);
    // a cat's and a fox's tail take it too, with their shape's rows (a tail is not cloth); a puff does not
    for (const id of ['cattail', 'foxtail']) {
      const row = rowsFor(newRecipe(id)).find((r) => r.field === 'swing');
      expect([row.name, row.group, row.show(0), row.percent], id).toEqual(['Swing', 'shape', 'none', true]);
      // (its own words: the field's speak of a skirt's cloth first)
      expect(row.means, id).toMatch(/^how freely the tail swings/);
    }
    expect(rowsFor(newRecipe('rabbittail')).some((r) => r.field === 'swing')).toBe(false);
    // (so is a sleeve, which shows "none" too; a count is not)
    const top = rowsFor(newRecipe('tshirt'));
    expect(top.find((r) => r.field === 'sleeve').percent).toBe(true);
    expect(rowsFor(newRecipe('skirt')).find((r) => r.field === 'pleats').percent).toBe(false);
  });

  it('is a command, with the motions that show it', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['skirt'] });
    const ran = [];
    const ctx = {
      outfit: o, menus: [], view: 'front', views: ['front'], panel: 'outfit', panels: ['outfit'],
      motion: 'still', motions: [...MOTIONS], motionNames: MOTION_NAMES, motionHelp: MOTION_HELP,
      // (the page's setMotion refuses a motion it has not, as here)
      act: { setView: () => {}, showPanel: () => {}, runMenu: () => {}, setMotion: (m) => { if (!MOTIONS.includes(m)) throw new Error(`no motion "${m}"`); ran.push(m); } },
    };
    const rows = catalogRows(ctx);
    const swing = rows.find((r) => r.id === 'garment.swing');
    expect(swing).toMatchObject({ kind: 'setting', params: '{"value":0..1}', enabled: true, value: 0 });
    expect(swing.schema.properties.value).toMatchObject({ type: 'number', minimum: 0, maximum: 1 });
    expect(swing.help).toMatch(/chains/);
    expect(runCatalog('garment.swing', { value: 0.5 }, ctx)).toEqual({ ran: true });
    expect(o.state.garments[0].recipe.values.swing).toBe(0.5);
    const motion = rows.find((r) => r.id === 'motion');
    expect(motion.schema.properties.value.enum).toEqual([...MOTIONS]);
    expect(motion.value).toBe('still');
    expect(motion.help).toMatch(/turn/);
    expect(runCatalog('motion', { value: 'turn' }, ctx)).toEqual({ ran: true });
    expect(ran).toEqual(['turn']);
    expect(runCatalog('motion', { value: 'fly' }, ctx)).toMatchObject({ ran: false, why: expect.stringMatching(/no motion/) });
    // a garment that cannot swing has no such command
    o.commands.newOutfit({ presets: ['pants'] });
    expect(catalogRows(ctx).some((r) => r.id === 'garment.swing')).toBe(false);
  });
});

describe('the motions', () => {
  it('are poses of the body at a time: the measure\'s walk and dance, a quick quarter turn, a seat', () => {
    expect(MOTIONS).toEqual(['still', 'walk', 'dance', 'turn', 'sit']);
    for (const m of MOTIONS) { expect(MOTION_NAMES[m], m).toBeTruthy(); expect(MOTION_HELP[m], m).toBeTruthy(); }
    const at = (name, t, bone) => poseAt(name, t).find((r) => r[0] === bone);
    // Walk: the thighs swing opposite ways, 0.5 rad each way, 4.2 rad/s
    const t = Math.PI / 2 / 4.2;
    expect(at('walk', t, 'leftUpperLeg')[1]).toBeCloseTo(-0.5, 6);
    expect(at('walk', t, 'rightUpperLeg')[1]).toBeCloseTo(0.5, 6);
    expect(at('walk', 0, 'leftLowerLeg')[1]).toBeCloseTo(0.8, 6);
    // Turn: the hips a quarter turn in a quarter second, held, and back
    expect(at('turn', 0, 'hips')[2]).toBe(0);
    expect(at('turn', 0.25, 'hips')[2]).toBeCloseTo(Math.PI / 2, 6);
    expect(at('turn', 1.4, 'hips')[2]).toBeCloseTo(Math.PI / 2, 6);
    expect(at('turn', 1.75, 'hips')[2]).toBeCloseTo(0, 6);
    expect(at('turn', 3.25, 'hips')[2]).toBeCloseTo(Math.PI / 2, 6);
    // Sit: thighs forward and shins back by the same, over a second
    expect(at('sit', 1, 'leftUpperLeg')[1]).toBeCloseTo(-1.4, 6);
    expect(at('sit', 1, 'rightLowerLeg')[1]).toBeCloseTo(1.4, 6);
    expect(at('sit', 5, 'leftUpperLeg')[1]).toBeCloseTo(0, 6);
    // Still: only the arms, hanging
    expect(poseAt('still').map((r) => r[0])).toEqual(['leftUpperArm', 'rightUpperArm']);
    expect(() => poseAt('fly')).toThrow(/no motion/);
  });

  it('are mixed bone by bone, and set on a model with every other bone at rest', () => {
    const a = [['hips', 0, 1, 0], ['spine', 0.2, 0, 0]], b = [['hips', 0, 0, 0], ['leftUpperLeg', -1, 0, 0]];
    const half = new Map(mixPose(a, b, 0.5).map((r) => [r[0], r.slice(1)]));
    expect(half.get('hips')).toEqual([0, 0.5, 0]);
    expect(half.get('spine')).toEqual([0.1, 0, 0]);
    expect(half.get('leftUpperLeg')).toEqual([-0.5, 0, 0]);
    expect(mixPose(a, b, 1)).toBe(b);
    const set = [];
    let reset = 0;
    const humanoid = { resetNormalizedPose: () => { reset++; set.length = 0; }, getNormalizedBoneNode: (bone) => (bone === 'tail' ? null : { rotation: { set: (...r) => set.push([bone, ...r]) } }) };
    applyPose(humanoid, [['hips', 0, 1, 0], ['tail', 1, 1, 1]]);
    expect(reset).toBe(1);
    expect(set).toEqual([['hips', 0, 1, 0]]);
  });

  it('count the engine\'s steps, whatever the display\'s rate', () => {
    expect(MOTION_STEP).toBe(1 / 60);
    const run = (frames) => { const s = createStepper(); return frames.map((dt) => s.steps(dt)); };
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    // at 60 frames a second a step a frame, though a frame comes a hair early or late
    expect(run(Array(60).fill(1 / 60))).toEqual(Array(60).fill(1));
    expect(run(Array(60).fill(0.0166))).toEqual(Array(60).fill(1));
    expect(sum(run(Array.from({ length: 600 }, (_, i) => 1 / 60 + (i % 2 ? 0.0004 : -0.0004))))).toBe(600);
    // at 120 a step every other frame; at 30, two a frame; at 20 (the stage's longest frame), three
    expect(run(Array(8).fill(1 / 120))).toEqual([0, 1, 0, 1, 0, 1, 0, 1]);
    expect(run(Array(4).fill(1 / 30))).toEqual([2, 2, 2, 2]);
    expect(run(Array(4).fill(0.05))).toEqual([3, 3, 3, 3]);
    // a frame that comes very late slows the motion down: no more than MOTION_CATCH steps, and nothing owed after it
    expect(run([1, 1 / 60, 1 / 60])).toEqual([MOTION_CATCH, 1, 1]);
    // an odd rate neither gains nor loses time
    expect(Math.abs(sum(run(Array(144).fill(1 / 144))) - 60)).toBeLessThanOrEqual(1);
    const s = createStepper();
    s.steps(0.012); s.reset();
    expect(s.steps(0.012)).toBe(0);
    expect(MOTION_BLEND / MOTION_STEP).toBeCloseTo(18, 6);
  });
});
