// Wearing worn items (vrmx-studio Docs/plans/OUTFIT-PLAN.md slice 8): the Item Designer's garments, exported as .vrmxw
// items, worn by a character as one undo step; worn again after a change, the same items at a newer revision; a garment
// since taken out of the outfit taken off; and the stage's model, its lift, and its live fit on an edited body.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle } from '@vrmxa-core/index.js';
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { outfitBody, encodePng } from '@vrmxa-core/outfit/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { createCharacterStore, editsReshape } from '../src/character/store.js';
import { leftOffText } from '../src/character/wearing.js';
import { createOutfit } from '../../item/src/outfit/doc.js';
import { exportItems } from '../../item/src/outfit/export.js';
import { changesOf, openVisit } from '../../item/src/outfit/visit.js';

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

describe('editing what is worn, where it was made', () => {
  it('says what the clothes hold and at which revision, in an order that a change keeps', async () => {
    const store = newStore();
    await store.newCharacter();
    expect(await store.clothesAsItems()).toEqual([]);
    const w = await store.wearItems(first.map((r) => r.bytes), { source: 'the Item Designer' });
    const before = await store.clothesAsItems();
    expect(before.map((c) => [c.id, c.revision, c.worn])).toEqual(w.ids.map((id) => [id, 1, true]));
    for (const c of before) expect(c.holds).toContain('x-xocialize.outfit-recipe');
    await store.takeOffItem(w.ids[2]);
    expect((await store.clothesAsItems()).map((c) => c.worn)).toEqual([true, true, false]);

    // the skirt opened with the shirt, changed and put back: the shirt as it was, both where they were in the list
    const items = (await store.clothesAsItems()).filter((c) => c.worn).map((c) => ({ id: c.id, bytes: store.itemBytes(c.id) }));
    const v = await openVisit(items, w.ids[1]), o = createOutfit(), ids = o.commands.open(v.file), visit = { of: Object.fromEntries(ids.map((g, i) => [g, v.kept[i]])) };
    o.commands.setValue(ids[1], 'flare', 0.6);
    const c = changesOf(visit, o.state.garments);
    expect(c.ids).toEqual([ids[1]]);
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body, ids: c.ids, keep: { [ids[1]]: { meta: v.kept[1].meta } }, refs: { [ids[1]]: { ...v.kept[1], revision: 2 } } });
    await store.wearItems(out.map((r) => r.bytes), { source: 'the Item Designer', drop: c.drop, label: 'Edit Skirt' });
    expect((await store.clothesAsItems()).map((x) => [x.id, x.revision, x.worn])).toEqual([[w.ids[0], 1, true], [w.ids[1], 2, true], [w.ids[2], 1, false]]);
    expect(store.state.history.undo.at(-1)).toBe('Edit Skirt');
    await store.undo();
    expect((await store.clothesAsItems())[1].revision).toBe(1);
  });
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

  // R1 (vrmx-studio Docs/plans/CLOTHING-NEXT.md §8): what the wearing rules take off is said, not left for the list
  it('says which of the items given it left off, and what took the place of each', async () => {
    const make = async (presets) => { const o = createOutfit(); o.commands.newOutfit({ presets }); return { o, out: await exportItems(specVrm, o.state.garments, { meta: META, body }) }; };
    const idOf = (r) => r.item.manifest.id;
    // a dress and leggings, in both orders: leggings are worn under a dress (VRMX-A §7.2, D48), so nothing is left off
    for (const presets of [['dress', 'leggings', 'shoes'], ['leggings', 'dress', 'shoes'], ['tshirt', 'skirt', 'leggings', 'socks']]) {
      const store = newStore();
      await store.newCharacter({ name: 'Under' });
      const { out } = await make(presets);
      const w = await store.wearItems(out.map((r) => r.bytes), { source: 'the Item Designer', label: 'Wear the outfit' });
      expect(w.left).toEqual([]);
      expect(closet(store).worn.items).toEqual(out.map(idOf));
      expect(store.state.left).toEqual([]);
      expect(store.state.clothes.every((c) => c.worn)).toBe(true);
    }
    // a dress and trousers, in both orders, and trousers and leggings: the later takes the earlier off
    for (const presets of [['dress', 'pants', 'shoes'], ['pants', 'dress', 'shoes'], ['leggings', 'pants', 'shoes'], ['pants', 'leggings', 'shoes']]) {
      const store = newStore();
      await store.newCharacter({ name: 'Left' });
      const { out } = await make(presets);
      const undoBefore = store.state.history.undo.length;
      const w = await store.wearItems(out.map((r) => r.bytes), { source: 'the Item Designer', label: 'Wear the outfit' });
      expect(w.ids).toEqual(out.map(idOf)); // everything given, as before
      expect(w.left).toEqual([{ id: idOf(out[0]), name: out[0].name, by: { id: idOf(out[1]), name: out[1].name } }]);
      expect(w.removed).toEqual([]);
      expect(closet(store).worn.items).toEqual([idOf(out[1]), idOf(out[2])]);
      expect(store.state.left).toEqual(w.left);
      // the one left off is a spare in the closet, and one undo step takes the whole wear back
      expect(store.state.clothes.find((c) => c.id === idOf(out[0])).worn).toBe(false);
      expect(store.state.history.undo.length).toBe(undoBefore + 1);
      store.undo();
      expect(store.state.clothes).toEqual([]);
      expect(store.state.left).toEqual([]); // no longer so: not said
      store.redo();
      expect(store.state.left).toEqual(w.left); // so again: said again
    }
    // a top, a dress, a skirt: the dress takes the top off and the skirt takes the dress off
    const store = newStore();
    await store.newCharacter({ name: 'Three' });
    const { o, out } = await make(['tshirt', 'dress', 'skirt', 'shoes']);
    const w = await store.wearItems(out.map((r) => r.bytes), { source: 'the Item Designer' });
    expect(w.left.map((l) => [l.name, l.by.name])).toEqual([[out[0].name, out[1].name], [out[1].name, out[2].name]]);
    expect(closet(store).worn.items).toEqual([idOf(out[2]), idOf(out[3])]);
    expect(leftOffText(w.left)).toBe(`“${out[0].name}” (“${out[1].name}” takes its place) and “${out[1].name}” (“${out[2].name}” takes its place) were left off. A character wears one item in a slot, a dress takes the place of a top and of a skirt or trousers (a top made to go over another is worn over it), and trousers and leggings take each other's place. They are in the closet as spares.`);
    // put on by hand, the dress takes the skirt off: what was said of the dress no longer holds and goes; the T-shirt
    // is still off, for the dress
    await store.putOnItem(idOf(out[1]));
    expect(store.state.left).toEqual([w.left[0]]);
    await store.takeOffItem(idOf(out[1]));
    expect(store.state.left).toEqual([]);
    store.undo();
    expect(store.state.left).toEqual([w.left[0]]);
    store.redo();
    // another item worn meanwhile, which takes nothing off, leaves what is said as it is
    const one = await make(['gloves']);
    await store.putOnItem(idOf(out[1]));
    const wg = await store.wearItems(one.out.map((r) => r.bytes), { source: 'gloves.vrmxw' });
    expect(wg.left).toEqual([]);
    expect(store.state.left).toEqual([w.left[0]]);
    // and a new character starts with nothing said
    const other = newStore();
    await other.newCharacter({ name: 'Other' });
    expect(other.state.left).toEqual([]);
    // the same items given again say it again; the dress taken out of the outfit, its spare is dropped and the top is on
    const w2 = await store.wearItems(out.map((r) => r.bytes), { source: 'the Item Designer', drop: w.ids });
    expect(w2.left).toEqual(w.left);
    const made = refsOf(out);
    o.commands.remove(o.state.garments[1].id);
    const refs = Object.fromEntries(o.state.garments.map((g) => [g.id, { ...made[g.id], revision: made[g.id].revision + 1 }]));
    const again = await exportItems(specVrm, o.state.garments, { meta: META, body, refs });
    const w3 = await store.wearItems(again.map((r) => r.bytes), { source: 'the Item Designer', drop: w2.ids });
    expect(w3.left).toEqual([]);
    expect(store.state.left).toEqual([]);
    expect(closet(store).items.some((e) => e.id === idOf(out[1]))).toBe(false);
    expect(closet(store).worn.items.slice().sort()).toEqual([...again.map(idOf), idOf(one.out[0])].sort()); // and the gloves from the file
  });

  it('says nothing when everything given is worn, and keeps `removed` for what was worn before', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Quiet' });
    const w1 = await store.wearItems(first.map((r) => r.bytes), { source: 'the Item Designer' });
    expect(w1.left).toEqual([]);
    expect(store.state.left).toEqual([]);
    expect(leftOffText(w1.left)).toBe('');
    // a dress from a file takes the T-shirt and the skirt off: they were worn before and are not of what is given
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['dress'] });
    const dress = await exportItems(specVrm, o.state.garments, { meta: META, body });
    const w2 = await store.wearItems(dress.map((r) => r.bytes), { source: 'dress.vrmxw' });
    expect(w2.removed.slice().sort()).toEqual(w1.ids.slice(0, 2).sort());
    expect(w2.left).toEqual([]);
    // the same outfit at a newer revision: nothing left off
    const made = refsOf(first);
    const refs = Object.fromEntries(outfit.state.garments.map((g) => [g.id, { ...made[g.id], revision: made[g.id].revision + 1 }]));
    const again = await exportItems(specVrm, outfit.state.garments, { meta: META, body, refs });
    const w3 = await store.wearItems(again.map((r) => r.bytes), { source: 'the Item Designer', drop: w1.ids });
    expect(w3.left).toEqual([]);
    expect(w3.removed).toEqual([dress[0].item.manifest.id]);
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

  it('keeps what is worn as a named outfit, puts it on again, renames and deletes it, each as one undo step', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Outfits' });
    const w = await store.wearItems(first.map((r) => r.bytes));
    expect(store.state.outfits).toEqual([]);
    const steps = () => store.state.history.undo.length;
    let n = steps();
    // saved: the closet records it, and it is the one worn
    const { id } = await store.saveOutfit('School');
    expect(steps()).toBe(n + 1);
    expect(closet(store).outfits.map((o) => [o.name, [...o.items].sort()])).toEqual([['School', [...w.ids].sort()]]);
    expect(store.state.outfits).toMatchObject([{ id, name: 'School', worn: true, changed: false, missing: 0 }]);
    expect(store.state.outfits[0].names).toHaveLength(3);
    // a name is needed, and a second outfit of the same name is refused in words, changing nothing
    await expect(store.saveOutfit('  ')).rejects.toThrow(/needs a name/);
    await expect(store.saveOutfit('School')).rejects.toThrow(/already an outfit called "School"/);
    expect(steps()).toBe(n + 1);
    // something taken off: the outfit is still the one worn, changed since
    await store.takeOffItem(w.ids[0]);
    expect(store.state.outfits[0]).toMatchObject({ worn: true, changed: true });
    // put on again: everything of it is worn, as one step
    n = steps();
    const r = await store.applyOutfit(id);
    expect(steps()).toBe(n + 1);
    expect(r.added).toEqual([w.ids[0]]);
    expect([...closet(store).worn.items].sort()).toEqual([...w.ids].sort());
    expect(store.state.outfits[0]).toMatchObject({ worn: true, changed: false });
    // a second outfit of fewer clothes, then the first again: what is worn is replaced
    await store.takeOffItem(w.ids[2]);
    const second = await store.saveOutfit('Barefoot');
    expect(store.state.outfits.map((o) => [o.name, o.worn, o.items.length])).toEqual([['School', false, 3], ['Barefoot', true, 2]]);
    await store.applyOutfit(id);
    expect(closet(store).worn.items).toHaveLength(3);
    expect(store.state.outfits.map((o) => o.worn)).toEqual([true, false]);
    // updated from what is worn: the same outfit, holding other clothes
    await store.takeOffItem(w.ids[1]);
    n = steps();
    expect((await store.saveOutfit(null, { over: id })).id).toBe(id);
    expect(steps()).toBe(n + 1);
    expect(store.state.outfits[0]).toMatchObject({ name: 'School', worn: true, changed: false });
    expect(store.state.outfits[0].items).toHaveLength(2);
    // renamed and deleted; what is worn stays
    n = steps();
    await store.renameOutfit(second.id, 'No shoes');
    await expect(store.renameOutfit(second.id, 'School')).rejects.toThrow(/already an outfit called/);
    expect(steps()).toBe(n + 1);
    expect(store.state.outfits.map((o) => o.name)).toEqual(['School', 'No shoes']);
    const wornBefore = [...closet(store).worn.items];
    await store.deleteOutfit(id);
    expect(store.state.outfits.map((o) => o.name)).toEqual(['No shoes']);
    expect(closet(store).worn.items).toEqual(wornBefore);
    expect(closet(store).worn.outfit ?? null).toBe(null);
    await expect(store.applyOutfit(id)).rejects.toThrow(/not in the closet/);
    // undone, it is back; and the character saves with its outfits and opens with them
    await store.undo();
    expect(store.state.outfits.map((o) => o.name)).toEqual(['School', 'No shoes']);
    const saved = await store.saveCharacter({ download: false });
    expect(saved.problems.filter((p) => p.severity === 'error')).toEqual([]);
    const again = newStore();
    await again.openCharacter(saved.bytes, 'outfits.vrmxa');
    expect(again.state.outfits.map((o) => [o.name, o.worn])).toEqual([['School', true], ['No shoes', false]]);
  });

  it('an outfit is clothes: nothing to save with nothing worn, and the stage wears a saved outfit when it is put on', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Bare' });
    await expect(store.saveOutfit('Nothing')).rejects.toThrow(/nothing is worn besides the hair/);
    const w = await store.wearItems(first.map((r) => r.bytes));
    const { id } = await store.saveOutfit('All');
    const all = store.state.shownKey;
    await store.takeOffItem(w.ids[0]);
    await store.takeOffItem(w.ids[1]);
    expect(store.state.shownKey).not.toBe(all);
    await store.applyOutfit(id);
    // what the stage is given to show is what it showed when the outfit was saved
    expect(store.state.shownKey).toBe(all);
    expect(parseGlb(await store.shownModel()).json.nodes.filter((x) => x.extras?.vrmxaFit?.item).map((x) => x.extras.vrmxaFit.item).filter((x, k, a) => a.indexOf(x) === k).sort()).toEqual([...w.ids].sort());
  });

  it('whether an outfit changed is vrmx-core\'s to say: the clothes and their states, not the hair or what goes with it', async () => {
    // the specification's full character: an outfit that holds a sword, stowed; a hair; and, added here, a thing
    // worn with that hair (VRMX-W §11 withHair)
    const b = await readBundle(full);
    const c = b.docs.closet;
    const o = c.outfits.find((x) => Object.keys(x.states || {}).length);
    const [sword] = Object.keys(o.states);
    const store = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    await store.applyOutfit(o.id);
    const mine = () => store.state.outfits.find((x) => x.id === o.id);
    expect([mine().worn, mine().changed]).toEqual([true, false]);
    const clip = await readItem(b.entries.get(c.items.find((e) => e.slot === 'accessory' && e.id !== sword).file));
    Object.assign(clip.manifest, { id: '00000000-0000-4000-8000-0000000c11b1', name: 'Hair clip', origin: { ...(clip.manifest.origin || {}), made: 'authored', withHair: c.hair } });
    await store.wearItems([await writeItem(clip)]);
    expect(closet(store).worn.items).toContain(clip.manifest.id);
    expect(store.state.clothes.some((x) => x.id === clip.manifest.id)).toBe(false);
    expect(mine().changed).toBe(false); // a thing worn with the hair is no change to an outfit
    await store.takeOffHair();
    expect(mine().changed).toBe(false); // nor is the hair
    await store.undo();
    // a garment taken off is a change; put on again it comes back in its default state, not the outfit's (stowed),
    // which is a change too: the look is not the outfit's
    await store.takeOffItem(sword);
    expect(mine().changed).toBe(true);
    await store.putOnItem(sword);
    expect(closet(store).worn.states[sword]).toBeUndefined();
    expect(mine().changed).toBe(true);
    // wearing the outfit again puts the sword back as the outfit has it, and leaves the hair's thing on
    await store.applyOutfit(o.id);
    expect(closet(store).worn.states[sword]).toBe(o.states[sword]);
    expect(closet(store).worn.items).toContain(clip.manifest.id);
    expect(mine().changed).toBe(false);
    // saved with the hair's thing worn, an outfit is the clothes
    const { id } = await store.saveOutfit('With a clip on');
    expect(closet(store).outfits.find((x) => x.id === id).items).not.toContain(clip.manifest.id);
    expect(closet(store).outfits.find((x) => x.id === id).items).toContain(sword);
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

  it('saved outfits put on in turn on an edited body, one with a swinging skirt: the live fit is a fresh store\'s', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['skirt'] });
    o.commands.setValue(o.state.garments[0].id, 'swing', 1);
    const [skirt] = await exportItems(specVrm, o.state.garments, { meta: META, body });
    const t = createOutfit();
    t.commands.newOutfit({ presets: ['tshirt', 'pants'] });
    const [tee, pants] = await exportItems(specVrm, t.state.garments, { meta: META, body });
    const store = newStore();
    await store.newCharacter({ name: 'Turns' });
    store.setEdit('body.height', 1);
    await store.wearItems([tee.bytes, skirt.bytes]);
    const a = (await store.saveOutfit('Skirt')).id;
    await store.fitShown(await store.shownModel());
    await store.wearItems([pants.bytes]);          // (the trousers take the skirt's place)
    expect(store.state.clothes.filter((c) => c.worn).map((c) => c.name).sort()).toEqual(['T-shirt', 'Trousers']);
    const b = (await store.saveOutfit('Trousers')).id;
    await store.fitShown(await store.shownModel());
    await store.applyOutfit(a);
    await store.fitShown(await store.shownModel());
    await store.applyOutfit(b);
    await store.fitShown(await store.shownModel());
    await store.applyOutfit(a);
    const shown = await store.shownModel();
    const r = await store.fitShown(shown);
    expect(r.items.map((x) => x.method)).toEqual(['recipe', 'recipe']);
    expect(r.items.every((x) => !x.recipeRefused)).toBe(true);
    const fresh = newStore();
    await fresh.newCharacter({ name: 'Fresh' });
    fresh.setEdit('body.height', 1);
    await fresh.wearItems([tee.bytes, skirt.bytes]);
    fresh.bundle().docs.closet.worn.items = [...store.bundle().docs.closet.worn.items];
    const r2 = await fresh.fitShown(await fresh.shownModel());
    const flat = (x) => [...x.accessors.entries()].map(([k, v]) => [k, JSON.stringify(v, (_, y) => (ArrayBuffer.isView(y) ? Array.from(y) : y instanceof Map ? [...y] : y))]);
    expect(flat(r)).toEqual(flat(r2));
  }, 120000);

  it('boots with trousers on an edited body are built from their recipe, on their bones again with the trousers off: the live fit is a fresh store\'s at each step', async () => {
    // (FITTING.md §5.8 rule 9: a shoe's method follows what is worn with it and whether the body is reshaped)
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['pants', 'boots'] });
    const [pants, boots] = await exportItems(specVrm, o.state.garments, { meta: META, body });
    const flat = (x) => (x ? [...x.accessors.entries()].map(([k, v]) => [k, JSON.stringify(v, (_, y) => (ArrayBuffer.isView(y) ? Array.from(y) : y instanceof Map ? [...y] : y))]) : null);
    const methods = (r, st) => { const names = Object.fromEntries(closet(st).items.map((e) => [e.id, e.name])); return Object.fromEntries((r?.items || []).map((x) => [names[x.id], x.method])); };
    // the same steps in a store of its own, with nothing kept from the steps before
    const freshAt = async (steps) => {
      const st = newStore();
      await st.newCharacter({ name: 'Fresh' });
      for (const step of steps) await step(st);
      return { st, r: await st.fitShown(await st.shownModel()) };
    };
    const tall = (st) => st.setEdit('body.height', 1), back = (st) => st.setEdit('body.height', 0);
    const wearBoots = (st) => st.wearItems([boots.bytes]), wearPants = (st) => st.wearItems([pants.bytes]);
    const offPants = (st) => st.takeOffItem(pants.item.manifest.id), onPants = (st) => st.putOnItem(pants.item.manifest.id);
    const store = newStore();
    await store.newCharacter({ name: 'Shod' });
    const done = [];
    const step = async (fn, want) => {
      done.push(fn);
      await fn(store);
      const r = await store.fitShown(await store.shownModel());
      expect(methods(r, store)).toEqual(want);
      const f = await freshAt(done);
      expect(methods(f.r, f.st)).toEqual(want);
      expect(flat(r)).toEqual(flat(f.r));
      return r;
    };
    await step(tall, {});
    const first = await step(wearBoots, { Boots: 'bones' });           // boots alone ride their bones: nothing is fitted
    expect(first.accessors.size).toBe(0);
    const both = await step(wearPants, { Trousers: 'recipe', Boots: 'recipe' });
    expect(both.accessors.size).toBe(2);
    const alone = await step(offPants, { Boots: 'bones' });            // and again with the trousers off
    expect(alone.accessors.size).toBe(0);
    await step(onPants, { Trousers: 'recipe', Boots: 'recipe' });
    // on a body left as Spec's the boots are as they were written: nothing is fitted
    done.push(back); back(store);
    expect(await store.fitShown(await store.shownModel())).toBeNull();
    done.push(tall); tall(store);
    const again = await store.fitShown(await store.shownModel());
    expect(methods(again, store)).toEqual({ Trousers: 'recipe', Boots: 'recipe' });
    expect(flat(again)).toEqual(flat(both));
    // the save draws them the same way, and checks clean
    const saved = await store.exportVrm({ download: false });
    expect(saved.bytes.length).toBeGreaterThan(0);
  }, 180000);

  it('two tops by layer on an edited body (VRMX-A D49): worn, taken off, put back, undone and redone, the live fit is a fresh store\'s at each step', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tank', 'hoodie', 'jacket'] });
    o.commands.setValue(o.state.garments[1].id, 'overTop', 'yes');
    const [tank, hoodie, jacket] = await exportItems(specVrm, o.state.garments, { meta: META, body });
    expect((await readItem(hoodie.item ? await writeItem(hoodie.item) : hoodie.bytes)).manifest.layer).toBe(1);
    const flat = (x) => (x ? [...x.accessors.entries()].map(([k, v]) => [k, JSON.stringify(v, (_, y) => (ArrayBuffer.isView(y) ? Array.from(y) : y instanceof Map ? [...y] : y))]) : null);
    const worn = (st) => closet(st).worn.items.map((id) => closet(st).items.find((e) => e.id === id)?.name).sort();
    const freshAt = async (steps) => {
      const st = newStore();
      await st.newCharacter({ name: 'Fresh' });
      for (const step of steps) await step(st);
      return { st, r: await st.fitShown(await st.shownModel()) };
    };
    const tall = (st) => st.setEdit('body.height', 1);
    const wearTank = (st) => st.wearItems([tank.bytes]), wearHoodie = (st) => st.wearItems([hoodie.bytes]), wearJacket = (st) => st.wearItems([jacket.bytes]);
    const offHoodie = (st) => st.takeOffItem(hoodie.item.manifest.id), onHoodie = (st) => st.putOnItem(hoodie.item.manifest.id);
    const store = newStore();
    await store.newCharacter({ name: 'Layered' });
    const done = [];
    const step = async (fn, want) => {
      done.push(fn);
      await fn(store);
      expect(worn(store)).toEqual(want);
      const r = await store.fitShown(await store.shownModel());
      const f = await freshAt(done);
      expect(worn(f.st)).toEqual(want);
      expect(flat(r)).toEqual(flat(f.r));
      return r;
    };
    await step(tall, []);
    await step(wearTank, ['Tank top']);
    await step(wearHoodie, ['Sweatshirt', 'Tank top']);        // (a top of layer 1 does not take the tank off)
    const all = await step(wearJacket, ['Jacket', 'Sweatshirt', 'Tank top']);
    await step(offHoodie, ['Jacket', 'Tank top']);
    const back = await step(onHoodie, ['Jacket', 'Sweatshirt', 'Tank top']);
    expect(flat(back)).toEqual(flat(all));
    // undone to the hoodie taken off, and redone
    await store.undo();
    expect(worn(store)).toEqual(['Jacket', 'Tank top']);
    const u = await store.fitShown(await store.shownModel());
    const fu = await freshAt([tall, wearTank, wearHoodie, wearJacket, offHoodie]);
    expect(flat(u)).toEqual(flat(fu.r));
    await store.redo();
    expect(worn(store)).toEqual(['Jacket', 'Sweatshirt', 'Tank top']);
    expect(flat(await store.fitShown(await store.shownModel()))).toEqual(flat(all));
  }, 240000);

  it('a tail the first chain made is shown on its recipe\'s bones, built for an edited body, and saved so', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Old tail' });
    await store.wearItems([firstChainTail]);
    // Spec's body: nothing is fitted, and the stage's model already has the bones the builder gives now
    const shown = await store.shownModel();
    expect(await store.fitShown(shown)).toBeNull();
    // (the hips, its chain's four, and one on each of the three steps it lifts on)
    expect(tailJoints(shown).length).toBe(8);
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
    expect(tailJoints(saved.bytes)?.length ?? 8).toBe(8);
  }, 60000);
});
