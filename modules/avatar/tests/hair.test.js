// The hair (phase 1 step 6, plan §5): a hair item worn through vrmx-core's closet, one undo step each, undone without a
// trace, a file's own hair kept as a spare, and the model the stage shows.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { readZip, writeZip } from '@vrmxa-core/zip.js';
import { readBundle } from '@vrmxa-core/index.js';
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { checkItem } from '@vrmxa-core/checker.js';
import { createCharacterStore, shownEntries } from '../src/character/store.js';
import { newDocument } from '../../hair/src/core/document.js';
import { LIBRARY, accessoryFrom } from '../../hair/src/core/accessory.js';
import { accessoryItem } from '../../hair/src/core/accessoryItem.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const full = new Uint8Array(readFileSync(`${spec}fixtures/characters/full.vrmxa`));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const hashes = (bytes) => Object.fromEntries(readZip(bytes).map((e) => [e.name, `${e.crc}:${e.size}`]));
const changed = (a, b) => { const x = hashes(a), y = hashes(b); return Object.keys({ ...x, ...y }).filter((k) => x[k] !== y[k]).sort(); };

function newStore() {
  const clock = { t: 1000 };
  return { store: createCharacterStore({ spec: async () => specVrm, now: () => clock.t }), clock };
}

// the full fixture's hair, and a copy of it as another item (a new id and name)
let fileHair, fileHairId, otherHair, otherId, thirdHair, accessory, accId, looseAccessory;
beforeAll(async () => {
  const b = await readBundle(full);
  fileHairId = b.docs.closet.hair;
  const e = b.docs.closet.items.find((x) => x.id === fileHairId);
  fileHair = b.entries.get(e.file);
  const copy = async (name) => {
    const item = await readItem(fileHair);
    item.manifest.id = randomUUID();
    item.manifest.name = name;
    return { id: item.manifest.id, bytes: await writeItem(item) };
  };
  ({ id: otherId, bytes: otherHair } = await copy('Other hair'));
  ({ bytes: thirdHair } = await copy('Third hair'));
  // a head accessory made with "Other hair" (VRMX-W §11 withHair), by the hair designer's own export, and one made
  // with some other hair
  const doc = newDocument();
  doc.accessories = [accessoryFrom(LIBRARY[0], [0, 0.16, -0.08], [0, 0.3, -1], 'x1')];
  const meta = { authors: ['tests'], licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };
  const made = await accessoryItem(doc, { body: specVrm, meta, name: 'Hair clip', withHair: otherId });
  accessory = made.bytes; accId = made.item.manifest.id;
  looseAccessory = (await accessoryItem(doc, { body: specVrm, meta, name: 'Other clip', withHair: randomUUID() })).bytes;
});

describe('wearing hair', () => {
  it('wears a hair item on a new character, shows it, and saves it', async () => {
    const { store } = newStore();
    await store.newCharacter({ name: 'Hair' });
    const key = store.state.shownKey;
    expect(store.state.hair).toBeNull();
    const r = await store.wearHair(fileHair, { source: 'hair.vrmxw' });
    expect(r.changed).toBe(true);
    expect(store.state.hair).toMatchObject({ id: fileHairId, source: 'hair.vrmxw' });
    expect(store.state.shownKey).not.toBe(key);
    expect(store.state.history.undo.at(-1)).toMatch(/^Hair: /);
    // the stage's model: Spec with the hair merged
    const shown = await store.shownModel();
    expect(shown.length).toBeGreaterThan(specVrm.length);
    expect(parseGlb(shown).json.meshes.length).toBeGreaterThan(parseGlb(specVrm).json.meshes.length);
    const saved = await store.saveCharacter({ download: false });
    expect(saved.problems.filter((p) => p.severity === 'error')).toEqual([]);
    const again = newStore().store;
    await again.openCharacter(saved.bytes, 'hair.vrmxa');
    expect(again.state.hair?.id).toBe(fileHairId);
  });

  it('wearing the same hair again changes nothing', async () => {
    const { store } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    const steps = store.state.history.undo.length;
    expect((await store.wearHair(fileHair)).changed).toBe(false);
    expect(store.state.history.undo.length).toBe(steps);
    expect(store.state.dirty).toBe(false);
  });

  it('leaves the file as it was when a change of hair is undone', async () => {
    const { store } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    await store.wearHair(otherHair, { source: 'other.vrmxw' });
    expect(store.state.dirty).toBe(true);
    await store.takeOffHair();
    expect(store.state.hair).toBeNull();
    store.undo();
    expect(store.state.hair?.id).toBe(otherId);
    store.undo();
    expect(store.state.hair?.id).toBe(fileHairId);
    expect(store.state.dirty).toBe(false);
    const saved = await store.saveCharacter({ download: false });
    expect(changed(full, saved.bytes)).toEqual(['vrmxa.json']);
  });

  it('keeps the file\'s own hair as a spare, and drops a hair this session brought when it is replaced', async () => {
    const { store } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    const before = (await readBundle(full)).docs.closet;
    await store.wearHair(otherHair);
    expect(store.state.hairs.map((h) => [h.id, h.worn])).toEqual(expect.arrayContaining([[fileHairId, false], [otherId, true]]));
    await store.wearHair(thirdHair);
    expect(store.state.hairs.some((h) => h.id === otherId)).toBe(false);
    expect(store.state.hairs.some((h) => h.id === fileHairId)).toBe(true);
    // back to the file's own, from the closet
    expect(await store.wearClosetHair(fileHairId)).toBe(true);
    expect(store.state.hairs.length).toBe(1);
    const saved = await store.saveCharacter({ download: false });
    const b = await readBundle(saved.bytes);
    // what else it wears, its outfits and items are as they were
    expect(b.docs.closet.worn).toEqual(before.worn);
    expect(b.docs.closet.outfits).toEqual(before.outfits);
    expect(b.docs.closet.items.map((e) => e.id).sort()).toEqual(before.items.map((e) => e.id).sort());
    expect(saved.problems.map((p) => p.code).filter((c) => c !== 'measurements.stale')).toEqual([]);
  });

  it('saves a change of hair, and opens again wearing it, the rest untouched', async () => {
    const { store } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    await store.wearHair(otherHair, { source: 'other.vrmxw' });
    const saved = await store.saveCharacter({ download: false });
    expect(saved.redrawn).toBe(true);
    expect(saved.problems.map((p) => p.code).filter((c) => c !== 'measurements.stale')).toEqual([]);
    const diff = changed(full, saved.bytes);
    expect(diff).toEqual(expect.arrayContaining(['vrmxa.json', 'avatar.vrm', 'closet/closet.json', `appearance/hair/hair-${otherId}.vrmxw`]));
    expect(diff.filter((p) => p.startsWith('closet/items/') || p.startsWith('animations/') || p.startsWith('voice/'))).toEqual([]);
    const again = newStore().store;
    await again.openCharacter(saved.bytes, 'again.vrmxa');
    expect(again.state.hair).toMatchObject({ id: otherId, source: 'other.vrmxw' });
    expect(again.state.dirty).toBe(false);
  });

  it('a saved outfit is the clothes: the hair, what goes with it and its fit stay as they are', async () => {
    const { store } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    await store.wearHair(otherHair, { accessories: accessory });
    await store.setHairFit({ size: 1.05, up: 0.004, turn: 2 }, { label: 'Hair fit: move' });
    const c = () => store.bundle().docs.closet;
    const fitOf = () => JSON.stringify(c().items.find((e) => e.id === otherId).fitting);
    const fit = fitOf(), clothes = c().worn.items.filter((x) => x !== accId);
    expect(c().worn.items).toContain(accId);
    expect(clothes.length).toBeGreaterThan(1);
    // saved: the clothes only, and it is the outfit worn, unchanged, though the hair's clip is worn too
    const { id } = await store.saveOutfit('Day');
    const held = () => [...c().outfits.find((o) => o.id === id).items].sort();
    expect(held()).toEqual([...clothes].sort());
    expect(store.state.outfits.find((o) => o.id === id)).toMatchObject({ name: 'Day', worn: true, changed: false });
    expect(c().worn.items).toContain(accId);
    // a garment off, and the outfit on again: the clothes are back, and the clip, the hair and its fit are as they were
    await store.takeOffItem(clothes[0]);
    expect(store.state.outfits.find((o) => o.id === id)).toMatchObject({ worn: true, changed: true });
    const r = await store.applyOutfit(id);
    expect(r).toEqual({ removed: [], added: [clothes[0]] });
    expect([...c().worn.items].sort()).toEqual([...clothes, accId].sort());
    expect(c().hair).toBe(otherId);
    expect(fitOf()).toBe(fit);
    expect(store.state.outfits.find((o) => o.id === id)).toMatchObject({ worn: true, changed: false });
    // updated over itself with a garment off: fewer clothes under the same name and id, still no clip in it
    await store.takeOffItem(clothes[0]);
    expect((await store.saveOutfit(null, { over: id })).id).toBe(id);
    expect(held()).toEqual(clothes.slice(1).sort());
    expect(store.state.outfits.find((o) => o.id === id)).toMatchObject({ name: 'Day', worn: true, changed: false });
    // and it saves and opens again with its outfit, hair and clip
    const saved = await store.saveCharacter({ download: false });
    expect(saved.problems.filter((p) => p.severity === 'error')).toEqual([]);
    const again = newStore().store;
    await again.openCharacter(saved.bytes, 'again.vrmxa');
    expect(again.state.outfits.find((o) => o.id === id)).toMatchObject({ name: 'Day', worn: true });
    expect(again.bundle().docs.closet.hair).toBe(otherId);
  });

  it('refuses what is not a hair item, leaving the closet as it was', async () => {
    const { store } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    const b = await readBundle(full);
    const top = b.entries.get(b.docs.closet.items.find((e) => e.slot === 'tops').file);
    await expect(store.wearHair(top)).rejects.toThrow(/not a hair piece/);
    await expect(store.wearHair(new Uint8Array([1, 2, 3]), { source: 'junk.bin' })).rejects.toThrow(/junk\.bin/);
    expect(store.state.dirty).toBe(false);
    expect(store.state.history.undo).toEqual([]);
  });

  it('shows the hair and everything else worn, as a save draws them (slice 8)', async () => {
    const b = await readBundle(full);
    const shown = shownEntries(b.docs.closet);
    expect(shown.map((e) => e.id).sort()).toEqual([...new Set([fileHairId, ...b.docs.closet.worn.items])].sort());
    const closet = structuredClone(b.docs.closet);
    closet.worn.items = [];
    expect(shownEntries(closet).map((e) => e.id)).toEqual([fileHairId]);
  });

  // vrmx-core skips a newer closet document, and its checker then refuses the file: the hair items are listed by no
  // closet (C3). The store's closet lock is for when it opens such a file
  it('opens no file whose closet is newer than vrmx-core reads', async () => {
    const { store } = newStore();
    await store.newCharacter();
    await store.wearHair(fileHair);
    const saved = await store.saveCharacter({ download: false });
    // the closet document from a later draft (version 9: the same size, its hash put in the manifest)
    const sha = (u8) => createHash('sha256').update(u8).digest('hex');
    const entries = readZip(saved.bytes).map((e) => ({ name: e.name, data: e.data }));
    const doc = entries.find((e) => e.name === 'closet/closet.json');
    const text = new TextDecoder().decode(doc.data);
    expect(text).toContain('"version": 1,');
    const was = sha(doc.data);
    doc.data = new TextEncoder().encode(text.replace('"version": 1,', '"version": 9,'));
    const manifest = entries.find((e) => e.name === 'vrmxa.json');
    manifest.data = new TextEncoder().encode(new TextDecoder().decode(manifest.data).replaceAll(was, sha(doc.data)));
    const newer = writeZip(entries);
    const s2 = newStore().store;
    const opened = await s2.openCharacter(newer, 'newer.vrmxa');
    expect(opened.ok).toBe(false);
    expect(opened.error).toMatch(/no closet\.json listing it/);
  });
});

describe('a hair back from the hair designer', () => {
  // Edit in Hair Designer makes a bundled preset's hair a new item; Use on Avatar wears it with the fit the preset had
  // (the operator's word, 2026-12-06). "Other hair" stands in for the designer's new item here.
  it('takes the fit of the hair it came from, in the same undo step', async () => {
    const { store } = newStore();
    await store.newCharacter();
    await store.wearHair(fileHair, { source: 'the presets' });
    await store.setHairFit({ size: 1.05, up: 0.004, turn: 2 }, { label: 'Hair fit: move' });
    const steps = store.state.history.undo.length;
    await store.wearHair(otherHair, { source: 'the hair designer', fitFrom: fileHairId });
    expect(store.state.hair).toMatchObject({ id: otherId, adjust: { size: 1.05, up: 0.004, turn: 2 } });
    expect(store.state.history.undo.length).toBe(steps + 1);
    store.undo();
    expect(store.state.hair).toMatchObject({ id: fileHairId, adjust: { size: 1.05, up: 0.004, turn: 2 } });
  });
  it('starts with no fit when it names no hair to take it from', async () => {
    const { store } = newStore();
    await store.newCharacter();
    await store.wearHair(fileHair, { source: 'the presets' });
    await store.setHairFit({ size: 1.05 });
    await store.wearHair(otherHair, { source: 'a file' });
    expect(store.state.hair.adjust ?? null).toBeNull();
  });
});

describe('the hair\'s accessories (VRMX-W §11 withHair)', () => {
  it('wears them with their hair, takes them off with it, and undoes both as one step', async () => {
    const { store } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    const wornBefore = (await readBundle(full)).docs.closet.worn.items;
    await store.wearHair(otherHair, { source: 'the hair designer', accessories: accessory });
    // putting the clip on takes nothing else off (an accessory displaces nothing, CLOSET §5.2)
    const mid = await readBundle((await store.saveCharacter({ download: false })).bytes);
    expect(mid.docs.closet.worn.items).toEqual(expect.arrayContaining([...wornBefore, accId]));
    expect(store.state.hair?.accessories).toEqual(['Hair clip']);
    expect(store.state.history.undo.length).toBe(1);
    const shown = JSON.parse(store.state.shownKey).map(([id]) => id);
    expect(shown).toEqual(expect.arrayContaining([otherId, accId]));
    // another hair: the clip goes (this session brought it), the file's own items stay
    await store.wearHair(thirdHair);
    expect(JSON.parse(store.state.shownKey).map(([id]) => id)).not.toContain(accId);
    let saved = await store.saveCharacter({ download: false });
    expect((await readBundle(saved.bytes)).docs.closet.items.some((e) => e.id === accId)).toBe(false);
    store.undo();
    expect(store.state.hair?.id).toBe(otherId);
    expect(store.state.hair?.accessories).toEqual(['Hair clip']);
    await store.takeOffHair();
    saved = await store.saveCharacter({ download: false });
    const b = await readBundle(saved.bytes);
    expect(b.docs.closet.worn.items).not.toContain(accId);
    expect(b.docs.closet.items.some((e) => e.id === accId)).toBe(false);
  });

  it('refuses accessories made with another hair, changing nothing', async () => {
    const { store } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    await expect(store.wearHair(otherHair, { accessories: looseAccessory })).rejects.toThrow(/was not made with "Other hair"/);
    expect(store.state.history.undo).toEqual([]);
  });

  it('hands the worn hair and its accessories to the hair designer', async () => {
    const { store } = newStore();
    await store.newCharacter();
    expect(await store.wornHairForDesigner()).toBeNull();
    await store.wearHair(otherHair, { accessories: accessory });
    const worn = await store.wornHairForDesigner();
    expect(worn.bytes).toEqual(otherHair);
    expect(worn.accessories).toMatchObject({ id: accId, revision: 1 });
    // a newer revision of both from the designer updates the same items
    const next = async (bytes) => { const it = await readItem(bytes); it.manifest.revision = 2; it.manifest.name += ' 2'; return writeItem(it); };
    await store.wearHair(await next(otherHair), { accessories: await next(accessory) });
    expect(store.state.hair).toMatchObject({ id: otherId, name: 'Other hair 2', accessories: ['Hair clip 2'] });
    expect(store.state.hairs.length).toBe(1);
    const saved = await store.saveCharacter({ download: false });
    expect(saved.problems.filter((p) => p.severity === 'error')).toEqual([]);
  });
});

describe('the hair presets', () => {
  const lib = fileURLToPath(new URL('../../../src/assets/library/hair/', import.meta.url));
  const list = JSON.parse(readFileSync(`${lib}index.json`, 'utf8'));
  it('are our own hair items, each passing the item checker with its own fixed id', async () => {
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(new Set(list.map((p) => p.item)).size).toBe(list.length);
    for (const p of list) {
      const bytes = new Uint8Array(readFileSync(`${lib}${p.id}/item.vrmxw`));
      expect((await checkItem(bytes)).filter((f) => f.severity === 'error')).toEqual([]);
      const it = await readItem(bytes);
      expect(it.manifest).toMatchObject({ id: p.item, name: p.name, slot: 'hair', revision: 1 });
      expect(it.manifest.meta.authors).toEqual(['VRMX Studio']);
      expect(it.manifest.origin.tool).toMatch(/Hair Editor/);
      // made from our corpus hairs by HairDeck: its licence record travels (DINOv3's attribution)
      expect(it.manifest.madeWith).toEqual([expect.objectContaining({ model: 'HairDeck', seed: 42, license: expect.objectContaining({ attribution: 'Built with DINOv3' }) })]);
      expect(it.manifest.madeWith[0].input).toMatch(/^[0-9a-f]{64}$/);
      expect(readFileSync(`${lib}${p.id}/thumb.png`).subarray(1, 4).toString()).toBe('PNG');
    }
  });
  it('are worn on a new character and saved', async () => {
    const { store } = newStore();
    await store.newCharacter();
    const p = list[0];
    await store.wearHair(new Uint8Array(readFileSync(`${lib}${p.id}/item.vrmxw`)), { source: 'the presets' });
    expect(store.state.hair).toMatchObject({ id: p.item, designer: true });
    const saved = await store.saveCharacter({ download: false });
    expect(saved.problems.filter((x) => x.severity === 'error')).toEqual([]);
  });
});
