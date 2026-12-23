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
import { BODY_PRESETS, presetChanges, presetOf } from '../src/character/look.js';
import { createCharacterStore } from '../src/character/store.js';
import { askToKeep } from '../src/host.js';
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

  it.each(['spec-f', 'spec-m'])('saves a character on %s and opens it again the same, with the figure\'s published measurements', async (id) => {
    const figure = BODY_PRESETS.find((p) => p.id === id);
    const published = JSON.parse(readFileSync(`${spec}assets/spec/${id}.measurements.json`, 'utf8'));
    const store = newStore();
    await store.newCharacter({ name: figure.name });
    store.setEdits(presetChanges(figure), `Body: ${figure.name}`);
    await store.wearHair(preset('long-bangs'));
    const r = await store.saveCharacter({ download: false });
    expect(r.problems).toEqual([]);
    expect(await checkBundle(r.bytes)).toEqual([]);
    const m = (await readBundle(r.bytes)).docs.measurements;
    for (const [k, v] of Object.entries(published.lengths)) expect(m.lengths[k], k).toBeCloseTo(v, 3);
    const again = newStore();
    await again.openCharacter(r.bytes, r.fileName);
    expect(again.state.edits.body).toEqual(figure.values);
    expect(presetOf(again.state.edits.body)).toBe(id);
    expect(again.state.hair.name).toBe(store.state.hair.name);
    const e1 = entries(r.bytes), e2 = entries((await again.saveCharacter({ download: false })).bytes);
    expect([...e2.keys()].filter((k) => e2.get(k).crc !== e1.get(k)?.crc)).toEqual(['vrmxa.json']);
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

describe('Save to a host that says what became of the file', () => {
  const withHost = (answers, seen = []) => ({ seen, store: createCharacterStore({ spec: async () => specVrm, now: () => 1000, presets: library(),
    download: async (bytes, name, type) => { seen.push({ bytes, name, type }); const a = answers.shift(); return typeof a === 'function' ? a() : a; } }) });

  it('a cancelled or failed Save leaves the character as it was, and the next Save gives the same file', async () => {
    const { store, seen } = withHost([{ cancelled: true }, { failed: 'the disk is full' }, { saved: true, name: 'Mira 2.vrmxa' }]);
    await store.newCharacter({ name: 'Mira' });
    await dress(store);
    store.editState('angry', { face: { expressions: { angry: 0.5 } } });
    const b = store.bundle(), before = { revision: b.manifest.revision, updated: b.manifest.updated, paths: [...b.entries.keys()], docs: JSON.stringify(b.docs) };
    const asItWas = () => {
      expect(store.state).toMatchObject({ dirty: true, revision: 0 });
      expect(store.state.lastSave).toBe(null);
      expect({ revision: b.manifest.revision, updated: b.manifest.updated, paths: [...b.entries.keys()], docs: JSON.stringify(b.docs) }).toEqual(before);
    };
    expect(await store.saveCharacter()).toEqual({ cancelled: true });
    asItWas();
    expect(store.state.error).toBe('');
    await expect(store.saveCharacter()).rejects.toThrow('the disk is full');
    asItWas();
    expect(store.state.error).toContain('the disk is full');
    const r = await store.saveCharacter();
    expect(r).toMatchObject({ fileName: 'Mira 2.vrmxa', problems: [] });
    expect(store.state).toMatchObject({ dirty: false, revision: 1, fileName: 'Mira 2.vrmxa', error: '' });
    expect(seen[1].bytes).toEqual(seen[0].bytes);
    expect(seen[2].bytes).toEqual(seen[0].bytes);
    // and the same as a store that was never refused
    const plain = newStore();
    await plain.openCharacter(r.bytes, 'x.vrmxa');
    expect(plain.state.edits.body).toEqual(store.state.edits.body);
  });

  it('an opened character keeps its revision through a cancelled Save, and can be undone after it', async () => {
    const first = newStore();
    await first.newCharacter({ name: 'Ada' });
    await dress(first);
    const { bytes } = await first.saveCharacter({ download: false });
    const { store } = withHost([{ cancelled: true }, { saved: true }]);
    await store.openCharacter(bytes, 'Ada.vrmxa');
    store.setEdit('body.height', -0.3);
    await store.setEyePreset('both', 'preset-1');
    await store.takeOffHair();
    await store.saveCharacter();
    expect(store.state).toMatchObject({ dirty: true, revision: 1 });
    while (store.undo());
    expect(store.state.dirty).toBe(false);
    expect(store.state.hair).toBeTruthy();
    store.setEdit('body.height', 0.1);
    await store.saveCharacter();
    expect(store.state).toMatchObject({ dirty: false, revision: 2 });
  });

  it('a change made while the person chooses a place is still unsaved', async () => {
    let store; // eslint-disable-line prefer-const
    const host = withHost([() => { store.setEdit('body.height', 0.2); return { saved: true }; }]);
    store = host.store;
    await store.newCharacter({ name: 'Ada' });
    store.setEdit('body.height', 0.5);
    const r = await store.saveCharacter();
    expect(store.state.dirty).toBe(true);
    const again = newStore();
    await again.openCharacter(r.bytes, r.fileName);
    expect(again.state.edits.body.height).toBe(0.5);
  });

  it('a closet changed while the person chooses, then cancels: the bundle is as before with that change on it', async () => {
    let store; // eslint-disable-line prefer-const
    const host = withHost([async () => { await store.wearHair(preset('long-bangs')); return { cancelled: true }; }, { saved: true }]);
    store = host.store;
    await store.newCharacter({ name: 'Ada' });
    await store.saveCharacter({ download: false });
    store.setEdit('body.height', 0.5);
    expect(await store.saveCharacter()).toEqual({ cancelled: true });
    expect(store.state).toMatchObject({ dirty: true, revision: 1 });
    expect(store.state.hair).toBeTruthy();
    // back to the saved height, and saved: the cancelled height must not be in the file
    store.setEdit('body.height', null);
    const r = await store.saveCharacter();
    expect(r.problems).toEqual([]);
    const again = newStore();
    await again.openCharacter(r.bytes, r.fileName);
    expect(again.state.edits.body?.height ?? 0).toBe(0);
    expect(again.state.hair).toBeTruthy();
  });

  it('only a clear yes from the host is a save', async () => {
    const file = { name: 'a.vrmxa', base64: '', type: 'application/zip' };
    expect(await askToKeep(async () => ({ saved: true, name: 'b.vrmxa' }), file)).toEqual({ saved: true, name: 'b.vrmxa' });
    expect(await askToKeep(async () => ({ cancelled: true }), file)).toEqual({ cancelled: true });
    expect(await askToKeep(async () => { throw new Error('gone'); }, file)).toEqual({ failed: 'gone' });
    for (const a of [undefined, null, {}, { taken: false }, { saved: false }, 'ok']) expect(await askToKeep(async () => a, file)).toEqual({ failed: 'the app gave no answer' });
  });

  it('a cancelled Export VRM says nothing was exported', async () => {
    const { store } = withHost([{ cancelled: true }]);
    await store.newCharacter({ name: 'Ada' });
    expect(await store.exportVrm()).toEqual({ cancelled: true });
    expect(store.state.lastExport).toBe(null);
    expect(store.state.notice).toBe('');
  });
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
