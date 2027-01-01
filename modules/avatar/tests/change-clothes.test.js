// Changing what she wears beside her (src/wardrobe/clothes.js `choices`, `changeGarment`), with the Item Designer's own maker:
// one undo step, the garment hers from then on, the latest wish made when several come at once.
import { afterEach, describe, expect, it } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OUTFITS, withCuts } from '../src/wardrobe/catalog.js';
import { createClothes } from '../src/wardrobe/clothes.js';
import { createCharacterStore } from '../src/character/store.js';
import designer from '../../item/src/wardrobe/index.js';

const spec = new Uint8Array(readFileSync(fileURLToPath(new URL('../../../../vrmx-specification/assets/spec/spec.vrm', import.meta.url))));
const cards = withCuts();
const scopes = [];
afterEach(() => { for (const s of scopes.splice(0)) s.stop(); });
async function start() {
  const store = createCharacterStore({ spec: async () => spec, now: () => 1000 }), scope = effectScope(), made = [];
  scopes.push(scope);
  await store.newCharacter();
  const more = { item: { ...designer, module: 'item', change: { ...designer.change, make: async (id, set, o) => { made.push(set); return designer.change.make(id, set, o); } } } };
  const clothes = scope.run(() => createClothes({ store, makers: [{ id: 'item', holds: 'x-xocialize.outfit-recipe', verb: 'Edit Shape' }], load: async () => ({ cards, outfits: OUTFITS, more }) }));
  await clothes.open();
  // (the rows of the same garment stay while its next revision is read, so a test says what it waits for)
  const choices = async (there = () => true) => { for (let i = 0; i < 1500; i++) { await nextTick(); await new Promise((r) => setTimeout(r, 2)); if (clothes.choices.value && there(clothes.choices.value)) break; } await new Promise((r) => setTimeout(r, 30)); return clothes.choices.value; };
  const steps = () => store.state.history.undo.length, entry = (id) => store.state.clothes.find((c) => c.id === id);
  return { store, clothes, made, choices, steps, entry };
}

describe('changing a garment beside her', () => {
  it('shows what there is to change of the chosen one, and changes it in one undo step', async () => {
    const t = await start();
    expect(t.clothes.choices.value).toBe(null);
    await t.clothes.wearCut('shirt/close');
    const { id } = await t.clothes.wearCut('trousers/close');
    const c = await t.choices(), n = t.steps();
    expect([c.id, c.parts[0].print, c.length.name]).toEqual([id, 'denim', 'Length']);
    expect(t.entry(id).asMade).toBe(true);
    const r = await t.clothes.changeGarment(id, { color: { id: 'base', hex: '#a03040' } });
    expect(r.changed).toBe(true);
    expect(t.steps()).toBe(n + 1);
    expect(t.store.state.history.undo.at(-1)).toBe('Change Trousers: color');
    const red = (c) => c.parts[0].colors[0].hex === '#a03040';
    expect((await t.choices(red)).parts[0].colors[0].hex).toBe('#a03040');
    // hers now, on the card it was made from still, and kept when it comes off
    expect([t.entry(id).asMade, t.entry(id).worn, t.entry(id).source]).toEqual([false, true, 'the wardrobe, changed']);
    expect(t.clothes.ofCard.value[id].cut).toBe('trousers/close');
    expect(t.clothes.own.value.of[id]).toBe(`closet:${id}`);
    await t.store.undo();
    expect([t.entry(id).asMade, red(await t.choices((c) => !red(c)))]).toEqual([true, false]);
    await t.store.redo();
    await t.store.takeOffItem(id);
    expect(t.entry(id).worn).toBe(false);
    expect(await (async () => { await nextTick(); return t.clothes.choices.value; })()).toBe(null);
    await expect(t.clothes.changeGarment(id, { length: 0.3 })).rejects.toThrow(/can’t be changed here/);
  });
  it('leaves what hangs over it what it was, and is no step when nothing is different', async () => {
    const t = await start();
    const { id } = await t.clothes.wearCut('shirt/close'), robe = (await t.clothes.wearCut('robe/plain')).id, n = t.steps();
    await t.clothes.changeGarment(id, { size: 0.9 });
    expect([t.entry(id).asMade, t.entry(robe).asMade, t.entry(robe).worn]).toEqual([false, true, true]);
    expect((await t.store.clothesAsItems()).find((c) => c.id === robe).revision).toBeGreaterThan(1);
    expect((await t.clothes.changeGarment(id, { size: 0.9 })).changed).toBe(false);
    expect(t.steps()).toBe(n + 1);
  });
  it('makes the latest wish when several come while one is being made', async () => {
    const t = await start(), { id } = await t.clothes.wearCut('trousers/close');
    await t.choices();
    const first = t.clothes.changeGarment(id, { length: 0.1 });
    await new Promise((r) => setTimeout(r, 1));
    const rest = [0.2, 0.3, 0.4].map((length) => t.clothes.changeGarment(id, { length })), also = t.clothes.changeGarment(id, { print: 'dots' });
    expect(t.clothes.changing.value).toBe(id);
    await Promise.all([first, ...rest, also]);
    expect(t.clothes.changing.value).toBe(null);
    expect(t.made).toEqual([{ length: 0.1 }, { length: 0.4, print: 'dots' }]);
    const c = await t.choices();
    expect([c.length.value, c.parts[0].print]).toEqual([0.4, 'dots']);
    // one that fails doesn't stand in the way of the next
    const bad = t.clothes.changeGarment(id, { color: { id: 'base', hex: 'red' } }), good = t.clothes.changeGarment(id, { length: 0.5 }).catch(() => null);
    await expect(bad).rejects.toThrow();
    await good;
    expect((await t.clothes.changeGarment(id, { length: 0.6 })).changed).toBe(true);
  });
  it('changes the sleeves of a garment that can have others, as one undo step that says so', async () => {
    const list = [{ id: 'short', name: 'Short' }, { id: 'long', name: 'Long' }], made = [];
    let now = 'short';
    const sewn = { ...designer, module: 'item', change: { ...designer.change, choices: async (b) => ({ ...(await designer.change.choices(b)), sleeves: { value: now, start: 'short', list } }), make: async (id, set, o) => { made.push(set); now = set.sleeves; return designer.change.make(id, { size: 0.7 }, o); } } };
    const store = createCharacterStore({ spec: async () => spec, now: () => 1000 }), scope = effectScope();
    scopes.push(scope);
    await store.newCharacter();
    const clothes = scope.run(() => createClothes({ store, makers: [{ id: 'item', holds: 'x-xocialize.outfit-recipe', verb: 'Edit Shape' }], load: async () => ({ cards, outfits: OUTFITS, more: { item: sewn } }) }));
    await clothes.open();
    const { id } = await clothes.wearCut('shirt/close'), n = store.state.history.undo.length;
    expect((await clothes.choicesOf(id)).sleeves).toEqual({ value: 'short', start: 'short', list });
    expect((await clothes.changeGarment(id, { sleeves: 'long' })).changed).toBe(true);
    expect([made, store.state.history.undo.length, store.state.history.undo.at(-1)]).toEqual([[{ sleeves: 'long' }], n + 1, 'Change Shirt: sleeves']);
    expect((await clothes.choicesOf(id)).sleeves.value).toBe('long');
  });
  it('asks for a place where the hem ends, and of a place and a length the later counts', async () => {
    const hems = [{ id: 'knee', name: 'Knee', at: 'the knee' }, { id: 'ankle', name: 'Ankle' }], made = [];
    let hem = null, size = 0.7;
    const sewn = { ...designer, module: 'item', change: { ...designer.change, choices: async (b) => { const c = await designer.change.choices(b); return { ...c, length: { ...c.length, hem, hems } }; }, make: async (id, set, o) => { made.push(set); hem = set.hem ?? null; return designer.change.make(id, { size: (size -= 0.05) }, o); } } };
    const store = createCharacterStore({ spec: async () => spec, now: () => 1000 }), scope = effectScope();
    scopes.push(scope);
    await store.newCharacter();
    const clothes = scope.run(() => createClothes({ store, makers: [{ id: 'item', holds: 'x-xocialize.outfit-recipe', verb: 'Edit Shape' }], load: async () => ({ cards, outfits: OUTFITS, more: { item: sewn } }) }));
    await clothes.open();
    const { id } = await clothes.wearCut('trousers/close');
    expect((await clothes.changeGarment(id, { hem: 'knee' })).changed).toBe(true);
    expect([made, store.state.history.undo.at(-1)]).toEqual([[{ hem: 'knee' }], 'Change Trousers: hem']);
    expect((await clothes.choicesOf(id)).length).toMatchObject({ hem: 'knee', hems });
    // asked for while another is being made
    const busy = clothes.changeGarment(id, { size: 0.5 });
    await new Promise((r) => setTimeout(r, 1));
    await Promise.all([busy, clothes.changeGarment(id, { length: 0.3 }), clothes.changeGarment(id, { hem: 'ankle' })]);
    const again = clothes.changeGarment(id, { size: 0.4 });
    await new Promise((r) => setTimeout(r, 1));
    await Promise.all([again, clothes.changeGarment(id, { hem: 'knee' }), clothes.changeGarment(id, { length: 0.2 })]);
    expect(made.slice(1)).toEqual([{ size: 0.5 }, { hem: 'ankle' }, { size: 0.4 }, { length: 0.2 }]);
  });
});
