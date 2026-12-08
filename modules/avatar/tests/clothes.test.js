// Wearing worn items (vrmx-studio Docs/plans/OUTFIT-PLAN.md slice 8): the Item Designer's garments, exported as .vrmxw
// items, worn by a character as one undo step; worn again after a change, the same items at a newer revision; a garment
// since taken out of the outfit taken off; and the stage's model, its lift, and its live fit on an edited body.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle } from '@vrmxa-core/index.js';
import { outfitBody } from '@vrmxa-core/outfit/index.js';
import { createCharacterStore, editsReshape } from '../src/character/store.js';
import { createOutfit } from '../../item/src/outfit/doc.js';
import { exportItems } from '../../item/src/outfit/export.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const full = new Uint8Array(readFileSync(`${spec}fixtures/characters/full.vrmxa`));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const META = { authors: ['Test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' };
const newStore = () => createCharacterStore({ spec: async () => specVrm, now: () => 1000 });
const closet = (store) => store.bundle().docs.closet || { items: [], worn: { items: [] } };
const refsOf = (out) => Object.fromEntries(out.map((r) => [r.id, { id: r.item.manifest.id, revision: r.item.manifest.revision ?? 1, created: r.item.manifest.created }]));

let body, outfit, first;
beforeAll(async () => {
  body = outfitBody(specVrm);
  outfit = createOutfit();
  outfit.commands.newOutfit({ presets: ['tshirt', 'skirt', 'shoes'] });
  first = await exportItems(specVrm, outfit.state.garments, { meta: META, body });
});

describe('wearing the Item Designer\'s items', () => {
  it('wears an outfit as one undo step, lists it, lifts the figure by the shoes, and undoes without a trace', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Clothes' });
    const before = closet(store).items.length;
    const w = await store.wearItems(first.map((r) => r.bytes), { source: 'the Item Designer', label: 'Wear the outfit' });
    expect(w.changed).toBe(true);
    expect(w.ids).toEqual(first.map((r) => r.item.manifest.id));
    expect(store.state.history.undo.at(-1)).toBe('Wear the outfit');
    expect(closet(store).items.length).toBe(before + 3);
    expect(store.state.clothes.filter((c) => c.worn).map((c) => c.id).sort()).toEqual([...w.ids].sort());
    const shown = await store.shownModel();
    expect(shown.length).toBeGreaterThan(specVrm.length);
    expect(store.state.lift).toBeGreaterThan(0.02); // the shoes' soles
    expect(store.shownLift()).toBe(store.state.lift);
    store.undo();
    expect(closet(store).items.length).toBe(before);
    expect(store.state.clothes).toEqual([]);
    await store.shownModel();
    expect(store.state.lift).toBe(0);
  });

  it('wearing again after a change updates the same items, and drops a garment since taken out', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Again' });
    const w1 = await store.wearItems(first.map((r) => r.bytes), { source: 'the Item Designer' });
    const count = closet(store).items.length;
    const models = Object.fromEntries(closet(store).items.map((e) => [e.id, e.model]));
    // the same outfit, the skirt recoloured and the shoes taken out, made again with the identities kept
    const o = createOutfit();
    o.commands.open(outfit.commands.toFile());
    const ids = o.state.garments.map((g) => g.id);
    const made = refsOf(first);
    const refs = Object.fromEntries(outfit.state.garments.map((g, i) => [ids[i], { ...made[g.id], revision: made[g.id].revision + 1 }]));
    o.commands.setColour(ids[1], 'base', '#335577');
    o.commands.remove(ids[2]);
    const again = await exportItems(specVrm, o.state.garments, { meta: META, body, refs });
    expect(again.map((r) => r.item.manifest.id)).toEqual(w1.ids.slice(0, 2));
    expect(again.every((r) => r.item.manifest.revision === 2)).toBe(true);
    const w2 = await store.wearItems(again.map((r) => r.bytes), { source: 'the Item Designer', drop: w1.ids });
    expect(w2.ids).toEqual(w1.ids.slice(0, 2));
    // the shoes this session brought are gone; the other two updated in place
    expect(closet(store).items.length).toBe(count - 1);
    const skirt = closet(store).items.find((e) => e.id === w1.ids[1]);
    expect(skirt.model).not.toBe(models[w1.ids[1]]); // recoloured: the newer revision's model
    expect(closet(store).worn.items).not.toContain(w1.ids[2]);
    // wearing the very same items once more changes nothing
    const w3 = await store.wearItems(again.map((r) => r.bytes), { source: 'the Item Designer', drop: w2.ids });
    expect(w3.changed).toBe(false);
    expect(closet(store).items.length).toBe(count - 1);
  });

  it('takes an item off as a spare and puts it on again', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Off' });
    const w = await store.wearItems(first.map((r) => r.bytes));
    await store.takeOffItem(w.ids[0]);
    expect(store.state.clothes.find((c) => c.id === w.ids[0])?.worn).toBe(false);
    expect(closet(store).items.some((e) => e.id === w.ids[0])).toBe(true);
    await store.putOnItem(w.ids[0]);
    expect(store.state.clothes.find((c) => c.id === w.ids[0])?.worn).toBe(true);
    await expect(store.takeOffItem('no-such-item')).rejects.toThrow(/not in the closet/);
  });

  it('refuses a hair piece, changing nothing', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Hair' });
    const b = await readBundle(full);
    const hair = b.entries.get(b.docs.closet.items.find((e) => e.id === b.docs.closet.hair).file);
    await expect(store.wearItems([hair])).rejects.toThrow(/hair piece/);
    expect(store.state.history.undo).toEqual([]);
  });

  it('saves the worn outfit in a file that checks clean', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Saved' });
    await store.wearItems(first.map((r) => r.bytes));
    const saved = await store.saveCharacter({ download: false });
    expect(saved.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(readZip(saved.bytes).filter((e) => e.name.endsWith('.vrmxw')).length).toBeGreaterThanOrEqual(3);
  });
});

describe('the live fit on an edited body', () => {
  it('knows which edits reshape the body', () => {
    expect(editsReshape({})).toBe(false);
    expect(editsReshape({ body: { height: 0 }, face: { bones: {} } })).toBe(false);
    expect(editsReshape({ body: { height: 0.5 } })).toBe(true);
    expect(editsReshape({ face: { bones: { jaw: { scale: 0.1 } } } })).toBe(true);
  });

  it('fits nothing on an unedited body, and moves the Spec-fitted clothes once it is taller', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Fit' });
    await store.wearItems(first.map((r) => r.bytes));
    const shown = await store.shownModel();
    expect(await store.fitShown(shown)).toBeNull();
    store.setEdit('body.height', 1);
    const shown2 = await store.shownModel();
    const r = await store.fitShown(shown2);
    expect(r).not.toBeNull();
    expect(r.accessors.size).toBeGreaterThan(0);
  }, 30000);
});
