// The clothes shown in gray beside those that are edited in another module: their shapes (character/store.js restShapes)
// and the meshes they become on that module's stage (stage/rest.js).
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { newRecipe, outfitBody, outfitItems } from '@vrmxa-core/outfit/index.js';
import { shapedSkinning, skinPositions } from '@vrmxa-core/fit/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { createCharacterStore } from '../src/character/store.js';
import { createRest, hides, liesOver, liesUnder, UNDER } from '../src/stage/rest.js';

const spec = new Uint8Array(readFileSync(fileURLToPath(new URL('../../../../vrmx-specification/assets/spec/spec.vrm', import.meta.url))));
const store = createCharacterStore({ spec: async () => spec, now: () => 1000 });
await store.newCharacter();
const items = await outfitItems(spec, [newRecipe('shirt'), newRecipe('skirt'), newRecipe('jacket')], { meta: { authors: ['Mia'], licenseUrl: 'https://vrm.dev/licenses/1.0/' } });
const { ids: [shirt, skirt, jacket] } = await store.wearItems(items.map((i) => i.bytes));
const model = parseGlb(spec), joints = model.json.skins[outfitBody(spec).skinIndex].joints;
function widthOn(s, body) {
  const at = skinPositions(shapedSkinning(model.json, model.bin, { body }).Kof, s.position, Int32Array.from(s.joint, (j) => joints[j]), s.weight);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < at.length; i += 3) { lo = Math.min(lo, at[i]); hi = Math.max(hi, at[i]); }
  return hi - lo;
}

describe('the shapes of what else she wears', () => {
  it('are those of the clothes that aren’t being edited, on the body’s own joints', async () => {
    const lift = store.shownLift(), all = await store.restShapes({ without: [shirt] });
    expect(all.map((s) => [s.id, s.slot])).toEqual([[skirt, 'bottoms'], [jacket, 'outer']]);
    expect(store.shownLift()).toBe(lift);
    expect(all.map((s) => s.over)).toEqual([false, false]);
    for (const s of all) {
      const n = s.position.length / 3;
      expect([s.normal.length, s.joint.length, s.weight.length]).toEqual([3 * n, 4 * n, 4 * n]);
      expect(Math.max(...s.index.slice(0, 3000))).toBeLessThan(n);
      expect(s.joint.every((j) => j < 200)).toBe(true);
      for (let i = 0; i < n; i += 97) expect(s.weight[4 * i] + s.weight[4 * i + 1] + s.weight[4 * i + 2] + s.weight[4 * i + 3]).toBeCloseTo(1, 2);
      expect(s.position.every(Number.isFinite)).toBe(true);
    }
    expect(await store.restShapes({ without: [shirt, skirt, jacket] })).toEqual([]);
  });
  it('are fitted to the figure they are asked for', async () => {
    const [plain] = await store.restShapes({ without: [shirt, jacket] }), [wide] = await store.restShapes({ without: [shirt, jacket], body: { hipSize: 1 } });
    // (a shape is in Spec's bind space: it is as wide as her once her skeleton is on it)
    expect(widthOn(wide, { hipSize: 1 })).toBeGreaterThan(widthOn(plain, {}) + 0.01);
    const [again] = await store.restShapes({ without: [shirt, jacket] });
    expect(again.position).toEqual(plain.position);
  });
});

describe('the gray meshes', () => {
  const stageModel = () => { const bone = new THREE.Bone(), body = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()), scene = new THREE.Group(); scene.add(bone, body); body.userData.piece = '1/0'; body.bind(new THREE.Skeleton([bone])); return { scene, body }; };
  const shape = (slot) => ({ name: slot, slot, piece: '1/0', position: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normal: null, index: new Uint32Array([0, 1, 2]), joint: new Uint16Array(12), weight: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]) });
  const on = (m) => m.scene.children.filter((o) => o.name.startsWith('rest:'));
  it('are see-through only where they would hide what is edited', () => {
    expect(liesOver('outer', ['tops'])).toBe(true);
    expect(liesOver('tops', ['outer'])).toBe(false);
    expect(liesOver('tops', ['bottoms'])).toBe(false);
    const model = stageModel(), rest = createRest(() => model);
    rest.show([shape('outer'), shape('bottoms')], ['tops']);
    expect(on(model).map((o) => o.material.transparent)).toEqual([true, false]);
    expect(on(model).every((o) => o.skeleton === model.body.skeleton)).toBe(true);
    rest.visible = false;
    expect(on(model).some((o) => o.visible)).toBe(false);
    rest.show([shape('shoes')], ['tops']);
    expect(on(model).map((o) => [o.name, o.visible])).toEqual([['rest:shoes', false]]);
  });
  it('show a corset over a blouse, whichever of the two is edited', () => {
    const blouse = { slot: 'tops', over: false }, corset = { slot: 'tops', over: true }, withSkirt = { slot: 'bottoms', over: true }, skirt = { slot: 'bottoms', over: false }, shoes = { slot: 'shoes', over: false };
    expect([corset, withSkirt, skirt, shoes].map((s) => hides(s, ['tops']))).toEqual([true, false, false, false]);
    expect([blouse, skirt, shoes].map((s) => hides(s, ['tops'], true))).toEqual([false, false, false]);
    expect([blouse, skirt, shoes].map((s) => liesUnder(s, ['tops'], true))).toEqual([true, true, false]);
    expect([blouse, shoes].map((s) => liesUnder(s, ['bottoms'], true))).toEqual([true, false]);
    expect([blouse, corset, skirt].some((s) => liesUnder(s, ['tops']))).toBe(false);
    const model = stageModel(), rest = createRest(() => model);
    rest.show([shape('tops'), shape('shoes')], ['tops'], true);
    // (drawn after the body, without depth, so that the corset is seen over it)
    expect(on(model).map((o) => [o.material.transparent, o.material.depthWrite, o.renderOrder])).toEqual([[false, false, UNDER], [false, true, 0]]);
  });
  it('go onto the model that is loaded next, and away', () => {
    let model = stageModel();
    const first = model, rest = createRest(() => model);
    rest.show([shape('shoes')]);
    model = stageModel();
    rest.place();
    expect([on(first).length, on(model).length, on(model)[0].skeleton === model.body.skeleton]).toEqual([0, 1, true]);
    rest.clear();
    expect([on(model).length, rest.count]).toEqual([0, 0]);
  });
});
