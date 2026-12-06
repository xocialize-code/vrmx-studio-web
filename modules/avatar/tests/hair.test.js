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
import { createCharacterStore, shownEntries } from '../src/character/store.js';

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
let fileHair, fileHairId, otherHair, otherId, thirdHair;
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

  it('shows the hair and what is pinned to the head, not clothes or a held item', async () => {
    const b = await readBundle(full);
    const shown = shownEntries(b.docs.closet);
    expect(shown.map((e) => e.id)).toEqual([fileHairId]); // the fixture's other worn items: clothes and a sword in the hand
    const closet = structuredClone(b.docs.closet);
    const sword = closet.items.find((e) => e.kind === 'pin');
    sword.bone = 'head';
    closet.worn.items = [...new Set([...closet.worn.items, sword.id])];
    expect(shownEntries(closet).map((e) => e.id).sort()).toEqual([fileHairId, sword.id].sort());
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
