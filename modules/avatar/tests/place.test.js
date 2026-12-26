// Placing a worn item on Spec, written into the item (clothes/place.js; vrmxa-studio's importer gizmo brought to the
// Avatar Editor): Move, Turn, Size and Shape as the item's next revision, one undo step each; a pair's halves each
// about their own middle; shoes' lift following their soles; the hair refused.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readItem } from '@vrmxa-core/vrmxw.js';
import { checkItem } from '@vrmxa-core/checker.js';
import { outfitBody, recipeOfItem } from '@vrmxa-core/outfit/index.js';
import { createCharacterStore } from '../src/character/store.js';
import { placeInfo, changeItem } from '../src/clothes/place.js';
import { changeFunction, cleanShape } from '@/stage/placing.js';
import { createOutfit } from '../../item/src/outfit/doc.js';
import { exportItems } from '../../item/src/outfit/export.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const META = { authors: ['Test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' };
const newStore = () => createCharacterStore({ spec: async () => specVrm, now: () => 1000 });
const near = (a, b, tol = 1e-4) => a.every((v, i) => Math.abs(v - b[i]) < tol);

let items, shoes, skirt;
beforeAll(async () => {
  const outfit = createOutfit();
  outfit.commands.newOutfit({ presets: ['tshirt', 'skirt', 'shoes'] });
  items = await exportItems(specVrm, outfit.state.garments, { meta: META, body: outfitBody(specVrm) });
  shoes = items.find((r) => r.item.manifest.slot === 'shoes');
  skirt = items.find((r) => r.item.manifest.slot === 'bottoms');
});

describe('the placement of an item, in the item', () => {
  it('knows a pair from one thing', async () => {
    const s = await placeInfo(shoes.bytes);
    expect(s.pair).toBe(true);
    expect(s.left.centre[0]).toBeGreaterThan(0.03);
    expect(s.right.centre[0]).toBeLessThan(-0.03);
    expect(s.lift).toBeGreaterThan(0.01);
    const k = await placeInfo(skirt.bytes);
    expect(k.pair).toBe(false);
    expect(k.left).toBe(null);
  });

  it('moves an item as its next revision, which still passes the checker, and the shoes\' lift follows their soles', async () => {
    const before = await placeInfo(shoes.bytes);
    const r = await changeItem(shoes.bytes, { place: { move: [0, 0.004, 0.01] } });
    expect(r.item.manifest.revision).toBe((shoes.item.manifest.revision ?? 1) + 1);
    expect(r.item.manifest.id).toBe(shoes.item.manifest.id);
    expect(near(r.info.box.min, [before.box.min[0], before.box.min[1] + 0.004, before.box.min[2] + 0.01], 2e-5)).toBe(true);
    expect(r.lift).toBeCloseTo(before.lift - 0.004, 4);
    expect(r.travel).toBeCloseTo(Math.hypot(0.004, 0.01), 4);
    expect((await checkItem(r.bytes)).filter((p) => p.severity === 'error')).toEqual([]);
    expect((await readItem(r.bytes)).manifest.fit.lift).toBeCloseTo(r.lift, 6);
  });

  it('sizes each half of a pair about its own middle; sized as one thing, the halves move apart', async () => {
    const before = await placeInfo(shoes.bytes);
    const each = await changeItem(shoes.bytes, { place: { size: 1.1 } });
    expect(near(each.info.left.centre, before.left.centre, 2e-4)).toBe(true);
    expect(near(each.info.right.centre, before.right.centre, 2e-4)).toBe(true);
    expect(each.info.left.size[2]).toBeCloseTo(before.left.size[2] * 1.1, 3);
    const whole = await changeItem(shoes.bytes, { place: { size: 1.1 } }, { eachSide: false });
    expect(whole.info.left.centre[0] - whole.info.right.centre[0]).toBeGreaterThan((before.left.centre[0] - before.right.centre[0]) * 1.09);
  });

  it('turns a pair mirrored, so both toes turn out, and moves the halves apart along x', async () => {
    const before = await placeInfo(shoes.bytes);
    const r = await changeItem(shoes.bytes, { place: { move: [0.01, 0, 0] } });
    expect(r.info.left.centre[0]).toBeCloseTo(before.left.centre[0] + 0.01, 4);
    expect(r.info.right.centre[0]).toBeCloseTo(before.right.centre[0] - 0.01, 4);
    const t = await changeItem(shoes.bytes, { place: { turn: [0, 15, 0] } });
    // the left toe goes one way, the right toe the mirror of it: the boxes stay mirror images in x
    expect(t.info.left.min[0]).toBeCloseTo(-t.info.right.max[0], 2);
    expect(t.info.left.max[0]).toBeCloseTo(-t.info.right.min[0], 2);
  });

  it('bends an item with a lattice point, and a pair\'s right half mirrors it', async () => {
    const before = await placeInfo(shoes.bytes);
    // the point at the front, top, outer corner pulled 5 mm forward (a low toe box is far from the top: it moves less)
    const r = await changeItem(shoes.bytes, { shape: { grid: [2, 2, 2], points: [{ at: [1, 1, 1], move: [0, 0, 0.005] }] } });
    expect(r.travel).toBeGreaterThan(0.001);
    expect(r.travel).toBeLessThanOrEqual(0.0051);
    expect(r.info.left.max[2] - before.left.max[2]).toBeCloseTo(r.info.right.max[2] - before.right.max[2], 4);
    expect(() => cleanShape({ grid: [3, 3, 3], points: [{ at: [3, 0, 0], move: [0, 0, 0.01] }] })).toThrow(/not on a 3×3×3 grid/);
    const none = await changeItem(shoes.bytes, { shape: { grid: [3, 3, 3] } });
    expect(none.bytes).toBe(null);
  });
});

describe('placing a worn item in the Avatar Editor', () => {
  it('shows a recipe garment\'s change as it is then made: bands on both arms or legs each side on its own, a belt whole', async () => {
    const outfit = createOutfit();
    outfit.commands.newOutfit({ presets: ['armcovers', 'belt', 'garter'] });
    const made = await exportItems(specVrm, outfit.state.garments, { meta: META, body: outfitBody(specVrm) });
    const pairs = {};
    for (const r of made) pairs[r.item.manifest.name] = (await placeInfo(r.bytes)).pair;
    expect(pairs).toEqual({ 'Arm covers': true, Belt: false, Garter: false });
    const covers = made.find((r) => r.item.manifest.name === 'Arm covers'), was = await placeInfo(covers.bytes);
    const change = { place: { move: [0.01, 0, 0] } }, after = (await changeItem(covers.bytes, change, { spec: specVrm })).info, fn = changeFunction(change, was);
    for (const [half, w] of [['left', [1, 0, 0]], ['right', [0, 1, 0]]]) expect(after[half].centre[0]).toBeCloseTo(fn(was[half].centre, w)[0], 2);
  });

  it('is one undo step that updates the item worn in place, and undo puts the old revision back', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Place' });
    await store.wearItems(items.map((r) => r.bytes), { source: 'the Item Designer' });
    const id = shoes.item.manifest.id;
    const was = store.state.clothes.find((c) => c.id === id);
    await store.shownModel();
    const liftBefore = store.state.lift;
    const info = await store.placeInfoOf(id);
    expect(info.pair).toBe(true);
    const r = await store.changeItemPlace(id, { place: { move: [0, 0.003, 0.008], size: 1.04 } });
    expect(r.changed).toBe(true);
    expect(r.revision).toBe((shoes.item.manifest.revision ?? 1) + 1);
    expect(store.state.history.undo.at(-1)).toBe(`Place ${shoes.item.manifest.name}: move, size`);
    const now = store.state.clothes.find((c) => c.id === id);
    expect(now.worn).toBe(true);
    expect(now.model).not.toBe(was.model);
    expect((await readItem(store.itemBytes(id))).manifest.revision).toBe(r.revision);
    await store.shownModel();
    expect(store.state.lift).toBeCloseTo(r.lift, 4);
    expect(store.state.lift).not.toBeCloseTo(liftBefore, 4);
    store.undo();
    expect(store.state.clothes.find((c) => c.id === id).model).toBe(was.model);
    expect((await readItem(store.itemBytes(id))).manifest.revision).toBe(shoes.item.manifest.revision ?? 1);
    await store.shownModel();
    expect(store.state.lift).toBeCloseTo(liftBefore, 4);
  });

  it('keeps a recipe garment\'s change in its recipe (VRMX-W W48), remakes what was built over it, and clears it, each one undo step', async () => {
    const outfit = createOutfit();
    outfit.commands.newOutfit({ presets: ['socks', 'boots'] });
    const made = await exportItems(specVrm, outfit.state.garments, { meta: META, body: outfitBody(specVrm) });
    const socks = made.find((r) => r.item.manifest.slot === 'socks'), boots = made.find((r) => r.item.manifest.slot === 'shoes');
    expect((await recipeOfItem(boots.bytes)).build.over.length).toBe(1);
    const store = newStore();
    await store.newCharacter({ name: 'Recipe' });
    await store.wearItems(made.map((r) => r.bytes), { source: 'the Item Designer' });
    const id = socks.item.manifest.id, over = boots.item.manifest.id;
    const steps = store.state.history.undo.length;
    const r = await store.changeItemPlace(id, { place: { move: [0, 0.005, 0] } });
    expect(r.changed).toBe(true);
    expect(r.remade).toEqual([over]);
    expect(store.state.history.undo.length).toBe(steps + 1);
    const place = (await recipeOfItem(store.itemBytes(id))).recipe.place;
    expect(place).toEqual([{ move: [0, 0.005, 0], turn: [0, 0, 0], size: 1 }]);
    expect((await recipeOfItem(store.itemBytes(over))).build.over[0].place).toEqual(place);
    expect((await store.placeInfoOf(id)).recipe).toEqual({ placed: 1 });
    const c = await store.clearItemPlace(id);
    expect(c.remade).toEqual([over]);
    expect((await recipeOfItem(store.itemBytes(id))).recipe.place).toBe(undefined);
    expect((await recipeOfItem(store.itemBytes(over))).build.over[0].place).toBe(undefined);
    store.undo();
    expect((await recipeOfItem(store.itemBytes(id))).recipe.place).toEqual(place);
    expect((await recipeOfItem(store.itemBytes(over))).build.over[0].place).toEqual(place);
  });

  it('a change that moves nothing is no step; the hair and an item not in the closet are refused', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Nothing' });
    await store.wearItems([shoes.bytes]);
    const steps = store.state.history.undo.length;
    const r = await store.changeItemPlace(shoes.item.manifest.id, { place: { move: [0, 0, 0] } });
    expect(r.changed).toBe(false);
    expect(store.state.history.undo.length).toBe(steps);
    await expect(store.changeItemPlace('no-such-item', { place: { size: 1.05 } })).rejects.toThrow(/not in the closet/);
  });
});
