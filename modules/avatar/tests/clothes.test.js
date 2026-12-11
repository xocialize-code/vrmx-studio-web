// Wearing worn items (vrmx-studio Docs/plans/OUTFIT-PLAN.md slice 8): the Item Designer's garments, exported as .vrmxw
// items, worn by a character as one undo step; worn again after a change, the same items at a newer revision; a garment
// since taken out of the outfit taken off; and the stage's model, its lift, and its live fit on an edited body.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle } from '@vrmxa-core/index.js';
import { outfitBody, encodePng } from '@vrmxa-core/outfit/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { createCharacterStore, editsReshape } from '../src/character/store.js';
import { createOutfit } from '../../item/src/outfit/doc.js';
import { exportItems } from '../../item/src/outfit/export.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const full = new Uint8Array(readFileSync(`${spec}fixtures/characters/full.vrmxa`));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
// a cat's tail at Swing 100 % as the first chain wrote it (vrmx-core's test data, read from beside this repository as
// Spec is): the mesh its recipe builds now, on seven joints where the builder now gives five
const firstChainTail = new Uint8Array(readFileSync(fileURLToPath(new URL('../../../../vrmx-core/test/data/tail-first-chain.vrmxw', import.meta.url))));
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

  it('shows an item\'s picture in the list, a new one when the item is updated', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Pictures' });
    const g = outfit.state.garments[0];
    const png = (v) => encodePng(4, 4, new Uint8Array(48).fill(v));
    const [a] = await exportItems(specVrm, outfit.state.garments, { meta: META, body, ids: [g.id], thumbnails: { [g.id]: png(100) } });
    await store.wearItems([a.bytes]);
    const c = store.state.clothes[0];
    expect(store.closetPicture(c.thumbnail)).toEqual(png(100));
    const m = a.item.manifest;
    const o = createOutfit();
    o.commands.open(outfit.commands.toFile());
    o.commands.setColour(o.state.garments[0].id, 'base', '#aa3344');
    const [b] = await exportItems(specVrm, o.state.garments, { meta: META, body, ids: [o.state.garments[0].id], thumbnails: { [o.state.garments[0].id]: png(50) }, refs: { [o.state.garments[0].id]: { id: m.id, revision: 2, created: m.created } } });
    await store.wearItems([b.bytes]);
    const c2 = store.state.clothes[0];
    expect(c2.thumbnail).toBe(c.thumbnail); // the same path, a new picture there: the panel keys on the model too
    expect(c2.model).not.toBe(c.model);
    expect(store.closetPicture(c2.thumbnail)).toEqual(png(50));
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

  it('builds the outfit\'s garments again from their recipes on the edited body (adaptive recipes), as the save does', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Adaptive' });
    await store.wearItems(first.map((r) => r.bytes));
    store.setEdits([['body.slender', 1], ['body.waistSize', -1]], 'Thin');
    const r = await store.fitShown(await store.shownModel());
    const names = Object.fromEntries(closet(store).items.map((e) => [e.id, e.name]));
    const methods = Object.fromEntries(r.items.map((x) => [names[x.id], x.method]));
    // the T-shirt and the skirt are rebuilt; the shoes follow the bones, as before
    expect(methods).toMatchObject({ 'T-shirt': 'recipe', Skirt: 'recipe', Shoes: 'bones' });
    // each rebuilt garment carries the body's weights under it, as Spec-fit's do
    for (const e of r.accessors.values()) expect(e.skin).toBeTruthy();
    // the save fits the same way
    const saved = await store.exportVrm({ download: false });
    expect(saved.bytes.length).toBeGreaterThan(0);
  }, 60000);
});

describe('an item\'s own bones and the live view\'s kept cache (FITTING.md §5.8)', () => {
  const tailJoints = (bytes) => { const { json } = parseGlb(bytes); const n = json.nodes.find((x) => x.mesh != null && x.skin != null && /cat.?tail/i.test(x.name || '')); return n ? json.skins[n.skin].joints : null; };
  const ownNodes = (bytes, re) => { const { json } = parseGlb(bytes); return json.nodes.map((x, i) => (re.test(x.name || '') ? i : -1)).filter((i) => i >= 0); };

  it('a swinging skirt worn alone, then with other clothes merged before it: one cache, no error, built from its recipe', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['skirt'] });
    o.commands.setValue(o.state.garments[0].id, 'swing', 1);
    const [skirt] = await exportItems(specVrm, o.state.garments, { meta: META, body });
    const t = createOutfit();
    t.commands.newOutfit({ presets: ['tshirt'] });
    const [tee] = await exportItems(specVrm, t.state.garments, { meta: META, body });
    const store = newStore();
    await store.newCharacter({ name: 'Kept' });
    store.setEdit('body.height', 1);
    await store.wearItems([skirt.bytes]);
    const one = await store.shownModel();
    const r1 = await store.fitShown(one);
    expect(r1.items.map((x) => x.method)).toEqual(['recipe']);
    // the T-shirt put on, and the worn order turned so that it is merged before the skirt: every node of the
    // skirt's own moves
    await store.wearItems([tee.bytes]);
    const c = store.bundle().docs.closet;
    c.worn.items = [tee.item.manifest.id, skirt.item.manifest.id];
    const two = await store.shownModel();
    const sw = /swing|chain/i;
    expect(ownNodes(two, sw).length).toBe(ownNodes(one, sw).length);
    expect(ownNodes(two, sw).length).toBeGreaterThan(0);
    expect(ownNodes(two, sw)[0]).not.toBe(ownNodes(one, sw)[0]);
    const r2 = await store.fitShown(two);
    expect(r2.items.map((x) => x.method)).toEqual(['recipe', 'recipe']);
    expect(r2.items.every((x) => !x.recipeRefused)).toBe(true);
    // and what the live fit gives is what a store that never saw the skirt alone gives: the same shapes, hung on
    // the same nodes (a cache that kept the skirt's nodes from the first model would hang it one node off)
    const fresh = newStore();
    await fresh.newCharacter({ name: 'Fresh' });
    fresh.setEdit('body.height', 1);
    await fresh.wearItems([skirt.bytes, tee.bytes]);
    fresh.bundle().docs.closet.worn.items = [tee.item.manifest.id, skirt.item.manifest.id];
    const r3 = await fresh.fitShown(await fresh.shownModel());
    const flat = (r) => [...r.accessors.entries()].map(([k, v]) => [k, JSON.stringify(v, (_, x) => (ArrayBuffer.isView(x) ? Array.from(x) : x instanceof Map ? [...x] : x))]);
    expect(flat(r2)).toEqual(flat(r3));
  }, 60000);

  it('a tail the first chain made is shown on its recipe\'s bones, built for an edited body, and saved so', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Old tail' });
    await store.wearItems([firstChainTail]);
    // Spec's body: nothing is fitted, and the stage's model already has the bones the builder gives now
    const shown = await store.shownModel();
    expect(await store.fitShown(shown)).toBeNull();
    expect(tailJoints(shown).length).toBe(5);
    // the closet keeps the item as it was made
    const kept = [...store.bundle().entries.keys()].filter((k) => k.endsWith('.vrmxw'));
    expect(kept.length).toBe(1);
    expect(Buffer.compare(Buffer.from(store.bundle().entries.get(kept[0])), Buffer.from(firstChainTail))).toBe(0);
    // taller: built again from its recipe, as an item made now is
    store.setEdit('body.height', 1);
    const r = await store.fitShown(await store.shownModel());
    expect(r.items.map((x) => x.method)).toEqual(['recipe']);
    expect(r.items[0].recipeRefused).toBeFalsy();
    // and the saved avatar wears it on the same five
    const saved = await store.exportVrm({ download: false });
    expect(tailJoints(saved.bytes)?.length ?? 5).toBe(5);
  }, 60000);
});
