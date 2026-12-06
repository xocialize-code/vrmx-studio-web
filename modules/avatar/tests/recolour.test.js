// The hair's recolour (phase 1 step 6, plan §5): one colour for the whole hair, as a new item naming the one it came
// from. A designer-made hair is made again from its document; any other has its textures moved by the Lab difference.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { readBundle } from '@vrmxa-core/index.js';
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { checkItem } from '@vrmxa-core/checker.js';
import { toLab } from '@vrmxa-core/layers/flatten.js';
import { createCharacterStore } from '../src/character/store.js';
import { hairColour, recolourItem, hexRgb } from '../src/hair/recolour.js';
import { newDocument } from '../../hair/src/core/document.js';
import { LIBRARY, accessoryFrom } from '../../hair/src/core/accessory.js';
import { accessoryItem } from '../../hair/src/core/accessoryItem.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const lib = fileURLToPath(new URL('../../../src/assets/library/hair/', import.meta.url));
const full = new Uint8Array(readFileSync(`${spec}fixtures/characters/full.vrmxa`));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const preset = new Uint8Array(readFileSync(`${lib}long-bangs/item.vrmxw`));
const presetId = JSON.parse(readFileSync(`${lib}index.json`, 'utf8'))[0].item;
const dE = (a, b) => { const x = toLab(...hexRgb(a)), y = toLab(...hexRgb(b)); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const newStore = () => createCharacterStore({ spec: async () => specVrm, now: () => 1000 });
const errors = async (bytes) => (await checkItem(bytes)).filter((f) => f.severity === 'error');

let fileHair, fileHairId, clip, clipId;
beforeAll(async () => {
  const b = await readBundle(full);
  fileHairId = b.docs.closet.hair;
  fileHair = b.entries.get(b.docs.closet.items.find((e) => e.id === fileHairId).file);
  const doc = newDocument();
  doc.accessories = [accessoryFrom(LIBRARY[0], [0, 0.16, -0.08], [0, 0.3, -1], 'x1')];
  const made = await accessoryItem(doc, { body: specVrm, meta: { authors: ['tests'], licenseUrl: 'https://vrm.dev/licenses/1.0/' }, name: 'Clip', withHair: presetId });
  clip = made.bytes; clipId = made.item.manifest.id;
});

describe('recolourItem', () => {
  it('makes a designer-made hair again in the colour chosen, a new item naming its source', async () => {
    const r = await recolourItem(preset, '#c9a46a', { spec: specVrm });
    const m = (await readItem(r.bytes)).manifest;
    expect(m.id).not.toBe(presetId);
    expect(m).toMatchObject({ name: 'Long, with bangs (#c9a46a)', revision: 1, slot: 'hair' });
    expect(m.origin).toMatchObject({ source: 'Long, with bangs, recoloured', recolourOf: presetId });
    expect(m.madeWith?.[0]?.license?.attribution).toBe('Built with DINOv3');
    expect(dE(await hairColour(r.bytes), '#c9a46a')).toBeLessThan(3);
    expect(await errors(r.bytes)).toEqual([]);
  });

  it('moves any other hair\'s textures by the Lab difference, keeping its model otherwise', async () => {
    const was = await hairColour(fileHair);
    expect(was).toMatch(/^#[0-9a-f]{6}$/);
    const r = await recolourItem(fileHair, '#24201f', { spec: specVrm });
    expect(r.from).toBe(was);
    expect(dE(await hairColour(r.bytes), '#24201f')).toBeLessThan(6);
    const a = await readItem(fileHair), b = await readItem(r.bytes);
    expect(b.manifest.origin.recolourOf).toBe(a.manifest.id);
    expect(b.manifest.extensions).toEqual(a.manifest.extensions);
    expect(await errors(r.bytes)).toEqual([]);
  });

  it('refuses what isn\'t a colour', async () => {
    await expect(recolourItem(preset, 'red', { spec: specVrm })).rejects.toThrow(/not a colour/);
  });
});

describe('recolouring the worn hair', () => {
  it('wears the recolour in one undo step, keeps the accessories worn, starts again from the source, and undoes', async () => {
    const store = newStore();
    await store.newCharacter();
    await store.wearHair(preset, { source: 'the presets' });
    // the clip made with the preset, worn with it
    const it = await readItem(preset);
    await store.wearHair(await writeItem(Object.assign(it, { manifest: { ...it.manifest, revision: 2 } })), { accessories: clip });
    expect(store.state.hair.accessories).toEqual(['Clip']);
    const steps = store.state.history.undo.length;
    const first = await store.recolourHair('#9a4a26');
    expect(store.state.history.undo.length).toBe(steps + 1);
    expect(store.state.history.undo.at(-1)).toBe('Hair colour: #9a4a26');
    expect(store.state.hair).toMatchObject({ id: first.id, recolourOf: presetId, accessories: ['Clip'] });
    // a second colour starts from the preset again, and the first recolour goes
    const second = await store.recolourHair('#24201f');
    expect(store.state.hair.recolourOf).toBe(presetId);
    expect(store.state.hairs.map((h) => h.id).sort()).toEqual([presetId, second.id].sort());
    expect(dE(await store.hairColour(), '#24201f')).toBeLessThan(3);
    store.undo();
    expect(store.state.hair.id).toBe(first.id);
    store.undo();
    expect(store.state.hair.id).toBe(presetId);
    store.redo(); store.redo();
    // back to the preset's own colour: the recolour goes, the clip stays
    expect(await store.wearClosetHair(presetId)).toBe(true);
    expect(store.state.hairs.map((h) => h.id)).toEqual([presetId]);
    expect(store.state.hair.accessories).toEqual(['Clip']);
    const saved = await store.saveCharacter({ download: false });
    expect(saved.problems.filter((p) => p.severity === 'error')).toEqual([]);
  });

  it('takes the source away with the recolour when another hair replaces it', async () => {
    const store = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    await store.wearHair(preset);
    await store.recolourHair('#c9a46a');
    await store.wearClosetHair(fileHairId);
    expect(store.state.hairs.map((h) => h.id)).toEqual([fileHairId]);
  });

  it('keeps the file\'s own hair when its recolour is saved', async () => {
    const store = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    const r = await store.recolourHair('#24201f');
    const saved = await store.saveCharacter({ download: false });
    const b = await readBundle(saved.bytes);
    expect(b.docs.closet.hair).toBe(r.id);
    expect(b.docs.closet.items.some((e) => e.id === fileHairId)).toBe(true);
    expect(saved.problems.map((p) => p.code).filter((c) => c !== 'measurements.stale')).toEqual([]);
    void randomUUID;
  });
});
