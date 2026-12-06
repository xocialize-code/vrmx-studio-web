// Save, measurements, the thumbnail and Export VRM (phase 1 step 7, plan §7): a character with edits, eye presets and a
// hair saves with no findings and opens again the same; the same inputs give the same bytes; Export VRM gives the look
// as it is now, saved or not, and changes nothing of the character.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle, checkBundle } from '@vrmxa-core/index.js';
import { checkModel } from '@vrmxa-core/checker.js';
import { editsHash } from '@vrmxa-core/edit/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { decodePng } from '@vrmxa-core/edit/png.js';
import { BODY_PRESETS, presetChanges } from '../src/character/look.js';
import { createCharacterStore } from '../src/character/store.js';
import { createPresetLibrary } from '../src/eyes/presets.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const eyes = fileURLToPath(new URL('../../../src/assets/library/eyes/', import.meta.url));
const hair = fileURLToPath(new URL('../../../src/assets/library/hair/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const list = JSON.parse(readFileSync(`${eyes}index.json`, 'utf8'));
const library = () => createPresetLibrary({ list, read: async (id, f) => new Uint8Array(readFileSync(`${eyes}${id}/${f}`)) });
const preset = (id) => new Uint8Array(readFileSync(`${hair}${id}/item.vrmxw`));
const newStore = () => createCharacterStore({ spec: async () => specVrm, now: () => 1000, presets: library() });
const entries = (bytes) => new Map(readZip(bytes).map((e) => [e.name, e]));
const hairNodes = (vrm) => { const { json } = parseGlb(vrm); return (json.materials || []).filter((m) => m.extras?.vrmxaHair === 'piece').length; };

// the same script on a store: a body preset, an eye preset on both eyes, a hair preset with a fit
async function dress(store) {
  store.setEdits(presetChanges(BODY_PRESETS.find((p) => p.id === 'tall')), 'Body: Tall');
  await store.setEyePreset('both', 'preset-2');
  await store.wearHair(preset('long-bangs'));
  await store.setHairFit({ up: 0.002, size: 1.01 });
}

describe('Save', () => {
  it('saves a dressed character with no findings, its thumbnail and measurements, and opens it again the same', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Dressed' });
    await dress(store);
    const r = await store.saveCharacter({ download: false });
    expect(r.problems).toEqual([]);
    expect(await checkBundle(r.bytes)).toEqual([]);
    const b = await readBundle(r.bytes);
    // the thumbnail: vrmx-core's drawing here (no stage), 512 square
    const thumb = b.entries.get(b.manifest.thumbnail);
    expect(decodePng(thumb).width).toBe(512);
    // the measurements: of Spec and the edit document as stored, the tall body taller than Spec
    const m = b.docs.measurements;
    expect(m.of).toEqual({ base: store.specSha(), edits: await editsHash(b.docs.edits) });
    expect(m.lengths.stature).toBeGreaterThan(store.state.specMeasurements.lengths.stature + 0.02);
    expect(hairNodes(b.entries.get('avatar.vrm'))).toBeGreaterThan(0);
    const again = newStore();
    await again.openCharacter(r.bytes, r.fileName);
    expect(again.state.edits.body).toEqual(store.state.edits.body);
    expect(again.state.eyes.left?.preset).toBe('preset-2');
    expect(again.state.hair).toMatchObject({ name: store.state.hair.name, adjust: { up: 0.002, size: 1.01 } });
    // saved again unchanged: only the manifest changes (the measurements and the thumbnail are kept)
    const r2 = await again.saveCharacter({ download: false });
    const e1 = entries(r.bytes), e2 = entries(r2.bytes);
    expect([...e2.keys()].sort()).toEqual([...e1.keys()].sort());
    expect([...e2.keys()].filter((k) => e2.get(k).crc !== e1.get(k).crc)).toEqual(['vrmxa.json']);
  }, 120000);

  it('gives the same bytes for the same inputs', async () => {
    const first = newStore();
    await first.newCharacter({ name: 'Twice' });
    const start = (await first.saveCharacter({ download: false })).bytes;
    const made = [];
    for (let k = 0; k < 2; k++) {
      const s = newStore();
      await s.openCharacter(start, 'Twice.vrmxa');
      await dress(s);
      made.push((await s.saveCharacter({ download: false })).bytes);
    }
    const [a, b] = made.map(entries);
    expect([...b.keys()].sort()).toEqual([...a.keys()].sort());
    expect([...a.keys()].filter((k) => a.get(k).crc !== b.get(k).crc)).toEqual([]);
    expect(Buffer.from(made[0]).equals(Buffer.from(made[1]))).toBe(true);
  }, 120000);
});

describe('Export VRM', () => {
  it('exports the look as it is now, unsaved, and leaves the character as it was', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Exported' });
    await store.saveCharacter({ download: false });
    await dress(store);
    const before = { revision: store.state.revision, dirty: store.state.dirty, undo: [...store.state.history.undo], bundle: store.bundle().manifest.revision };
    const r = await store.exportVrm({ download: false });
    expect(r.fileName).toBe('Exported.vrm');
    expect(checkModel(r.bytes, { kind: 'vrm' }).problems.filter((p) => p.severity === 'error')).toEqual([]);
    // the unsaved hair and body are in it
    expect(hairNodes(r.bytes)).toBeGreaterThan(0);
    expect(hairNodes(store.bundle().entries.get('avatar.vrm'))).toBe(0);
    expect(r.leavesOut.length).toBeGreaterThan(0);
    expect({ revision: store.state.revision, dirty: store.state.dirty, undo: store.state.history.undo, bundle: store.bundle().manifest.revision }).toEqual(before);
    // and Save afterwards still saves it all
    const s = await store.saveCharacter({ download: false });
    expect(s.problems).toEqual([]);
    expect(hairNodes((await readBundle(s.bytes)).entries.get('avatar.vrm'))).toBeGreaterThan(0);
  }, 120000);
});
