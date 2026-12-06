// The hair's fit (phase 1 step 6, plan §5): the worn hair's `fitting.adjust` (VRMX-A §7.5, with the turn, D41) set as
// one undo step, its head accessories taking its moves, and the fit kept across a recolour and its Reset.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readBundle } from '@vrmxa-core/index.js';
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { createCharacterStore } from '../src/character/store.js';
import { newDocument } from '../../hair/src/core/document.js';
import { LIBRARY, accessoryFrom } from '../../hair/src/core/accessory.js';
import { accessoryItem } from '../../hair/src/core/accessoryItem.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const lib = fileURLToPath(new URL('../../../src/assets/library/hair/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const preset = new Uint8Array(readFileSync(`${lib}long-bangs/item.vrmxw`));
const presetId = JSON.parse(readFileSync(`${lib}index.json`, 'utf8'))[0].item;
const newStore = () => createCharacterStore({ spec: async () => specVrm, now: () => 1000 });

let clip, clipId;
beforeAll(async () => {
  const doc = newDocument();
  doc.accessories = [accessoryFrom(LIBRARY[0], [0, 0.16, -0.08], [0, 0.3, -1], 'x1')];
  const made = await accessoryItem(doc, { body: specVrm, meta: { authors: ['tests'], licenseUrl: 'https://vrm.dev/licenses/1.0/' }, name: 'Clip', withHair: presetId });
  clip = made.bytes; clipId = made.item.manifest.id;
});

async function wearing() {
  const store = newStore();
  await store.newCharacter();
  const it = await readItem(preset);
  await store.wearHair(await writeItem(Object.assign(it, { manifest: { ...it.manifest, revision: 2 } })), { accessories: clip });
  return store;
}

describe('the hair\'s fit', () => {
  it('is one undo step, clamped, with the accessories taking its moves only', async () => {
    const store = await wearing();
    const steps = store.state.history.undo.length;
    const shownKey = store.state.shownKey;
    expect(await store.setHairFit({ up: 0.01, size: 1.05, tilt: 25, turn: -3 }, { label: 'Hair fit: move' })).toBe(true);
    expect(store.state.history.undo.length).toBe(steps + 1);
    expect(store.state.history.undo.at(-1)).toBe('Hair fit: move');
    expect(store.state.hair.adjust).toEqual({ up: 0.01, size: 1.05, tilt: 10, turn: -3 });
    expect(store.state.shownKey).toBe(shownKey); // no reload: the stage fits it live
    const shown = store.shownAdjusts();
    expect(shown[presetId]).toEqual({ up: 0.01, size: 1.05, tilt: 10, turn: -3 });
    expect(shown[clipId]).toEqual({ up: 0.01 });
    // what a drag shows before it lands
    expect(store.adjustsWithHairFit({ forward: -0.004, lean: 2 })).toMatchObject({ [presetId]: { forward: -0.004, lean: 2 }, [clipId]: { forward: -0.004 } });
    store.undo();
    expect(store.state.hair.adjust).toBe(null);
    expect(store.shownAdjusts()).toEqual({});
    store.redo();
    expect(await store.setHairFit(null)).toBe(true);
    expect(store.shownAdjusts()).toEqual({});
  });

  it('stays with the hair through a recolour and its Reset', async () => {
    const store = await wearing();
    await store.setHairFit({ up: 0.006, turn: 4 });
    const r = await store.recolourHair('#9a4a26');
    expect(store.state.hair).toMatchObject({ id: r.id, adjust: { up: 0.006, turn: 4 } });
    expect(store.shownAdjusts()[clipId]).toEqual({ up: 0.006 });
    await store.setHairFit({ up: 0.008, turn: 4 });
    expect(await store.wearClosetHair(presetId, { carryFit: true })).toBe(true);
    expect(store.state.hair).toMatchObject({ id: presetId, adjust: { up: 0.008, turn: 4 } });
  });

  it('is saved, and avatar.vrm passes the checker', async () => {
    const store = await wearing();
    await store.setHairFit({ up: 0.005, tilt: -4, lean: 1.5 });
    const saved = await store.saveCharacter({ download: false });
    expect(saved.problems.filter((p) => p.severity === 'error')).toEqual([]);
    const b = await readBundle(saved.bytes);
    expect(b.docs.closet.items.find((e) => e.id === presetId).fitting.adjust).toEqual({ up: 0.005, tilt: -4, lean: 1.5 });
  });
});
