// A state's own eyes (VRMX-A 0.41 §6.4, D43): with a state picked, the Eyes panel's tools make that state's eyes, kept
// as an eyes document in the state's folder (eyes.json, eyes-<band>.json for a band) with its pictures beside it. It
// starts as a copy of the character's eyes, never changes the character's eyes or edits, is one undo step, and Save
// writes and bakes it there; one left alone stays in the file byte for byte.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle, checkBundle } from '@vrmxa-core/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { createCharacterStore, splitStateEyes } from '../src/character/store.js';
import { createPresetLibrary } from '../src/eyes/presets.js';
import { picturesNamed } from '../src/eyes/eyes.js';
import { stateShow, createStateEyes } from '../src/states/show.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const lib = fileURLToPath(new URL('../../../src/assets/library/eyes/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const full = () => new Uint8Array(readFileSync(`${spec}fixtures/characters/full.vrmxa`));
const list = JSON.parse(readFileSync(`${lib}index.json`, 'utf8'));
const library = () => createPresetLibrary({ list, read: async (id, f) => new Uint8Array(readFileSync(`${lib}${id}/${f}`)) });
let clock = 0;
const newStore = () => createCharacterStore({ spec: async () => specVrm, now: () => (clock += 5000), presets: library() });
const entries = (bytes) => new Map(readZip(bytes).map((e) => [e.name, e]));
const codes = (P) => P.filter((p) => p.severity !== 'info').map((p) => p.code);
const specJson = parseGlb(specVrm).json;
const folderOf = (bytes, state) => [...entries(bytes).keys()].filter((k) => k.startsWith(`appearance/states/${state}/`)).sort();

describe('a state\'s own eyes, made with the Eyes panel\'s tools', () => {
  it('goes into the state\'s folder as an eyes document, one undo step, saved, baked and read back', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Moods' });
    expect(await store.setStateEyePreset('love', 'both', 'preset-2')).toBe(true);
    expect(store.state.history.undo.at(-1)).toBe('Love: eyes: Preset 2');
    expect(store.eyesDoc()).toBe(null); // the character's eyes are untouched
    const ref = store.state.states.love.eyes;
    expect(ref.file).toBe('appearance/states/love/eyes.json');
    const doc = ref.document;
    expect(doc.format).toBe('vrmxa-eyes');
    expect(doc.states.map((s) => s.name)).toEqual(['default']);
    for (const p of picturesNamed(doc)) expect(p).toMatch(/^appearance\/states\/love\/[0-9a-f]{12}\.png$/);
    expect(store.stateEyes('love')).toMatchObject({ file: ref.file, kind: 'presets', left: { preset: 'preset-2' }, right: { preset: 'preset-2' } });
    expect(store.stateEyes('love', 'high')).toBe(null);

    // the stage shows it above 0.5
    const show = stateShow('love', 0.7, { doc: store.state.states.love, json: specJson, eyesDoc: store.eyesDoc() });
    expect(show.eyes).toMatchObject({ file: ref.file });
    const pics = createStateEyes(store.eyePicture)(store.eyesDoc(), show.eyes);
    expect(Object.keys(pics.pictures).length).toBeGreaterThanOrEqual(2);
    expect(stateShow('love', 0.4, { doc: store.state.states.love, json: specJson }).eyes).toBe(null);

    const saved = await store.saveCharacter({ download: false });
    expect(codes(saved.problems)).toEqual([]);
    expect(codes(await checkBundle(saved.bytes))).toEqual([]);
    const b = await readBundle(saved.bytes);
    const written = JSON.parse(new TextDecoder().decode(b.entries.get('appearance/states/love/state.json')));
    expect(written.eyes).toEqual({ file: 'appearance/states/love/eyes.json' });
    const ed = JSON.parse(new TextDecoder().decode(b.entries.get('appearance/states/love/eyes.json')));
    expect(ed.states[0].baked.iris).toMatch(/^appearance\/states\/love\//); // baked by vrmx-core beside it
    expect([...b.entries.keys()].some((k) => k === 'appearance/eyes/eyes.json')).toBe(false);

    const again = newStore();
    await again.openCharacter(saved.bytes, 'moods.vrmxa');
    expect(again.stateEyes('love')).toMatchObject({ kind: 'presets', left: { preset: 'preset-2' } });
    expect(again.state.dirty).toBe(false);
    const resaved = await again.saveCharacter({ download: false });
    for (const k of folderOf(saved.bytes, 'love')) expect(Buffer.from(entries(resaved.bytes).get(k).data)).toEqual(Buffer.from(entries(saved.bytes).get(k).data));
    // a voice edit leaves the eyes document and its pictures as they were
    again.editState('love', { voice: { style: 'soft' } });
    const voiced = await again.saveCharacter({ download: false });
    expect(folderOf(voiced.bytes, 'love')).toEqual(folderOf(saved.bytes, 'love'));
    for (const k of folderOf(saved.bytes, 'love')) if (!k.endsWith('state.json')) expect(Buffer.from(entries(voiced.bytes).get(k).data)).toEqual(Buffer.from(entries(saved.bytes).get(k).data));
  }, 30000); // three saves and two opens: past the 5 s default when the whole repository's tests run at once

  it('starts from the character\'s eyes: one eye changed, the other the character\'s; the character never changes', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'One eye' });
    await store.setEyePreset('both', 'preset-3');
    store.setEyeSettings('both', { colour: [0.2, 0.6, 0.3] });
    store.setEdit('face.colors.irisL', [0.9, 0.9, 1]); // a tint the character keeps
    const charEyes = store.eyesDoc(), charEdits = store.doc();
    await store.setStateEyePreset('angry', 'left', 'preset-1');
    const v = store.stateEyes('angry');
    expect(v.left.preset).toBe('preset-1');
    expect(v.right).toMatchObject({ preset: 'preset-3', colour: [0.2, 0.6, 0.3] });
    expect(store.eyesDoc()).toBe(charEyes);
    expect(store.doc()).toBe(charEdits);
    // the state's colour is its own
    expect(store.setStateEyeSettings('angry', 'right', { colour: [1, 0, 0] })).toBe(true);
    expect(store.stateEyes('angry').right.colour).toEqual([1, 0, 0]);
    expect(store.eyesDoc()).toBe(charEyes);
    // the character's eyes changing later leave the state's as they were
    await store.setEyePreset('both', 'preset-4');
    expect(store.stateEyes('angry').right.preset).toBe('preset-3');
    const r = await store.saveCharacter({ download: false });
    expect(codes(await checkBundle(r.bytes))).toEqual([]);
  });

  it('a band\'s eyes go in a file of their own; undo and As the character take them out; default is the character\'s', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Bands' });
    await store.setStateEyePreset('sad', 'both', 'preset-4', { band: 'high' });
    expect(store.state.states).toMatchObject({ sad: { bands: { high: { eyes: { file: 'appearance/states/sad/eyes-high.json' } } } } });
    expect(store.stateEyes('sad')).toBe(null);
    store.undo();
    expect(store.state.states).toEqual({});
    store.redo();
    expect(store.resetStateEyes('sad', { band: 'high' })).toBe(true);
    expect(store.state.states).toEqual({});
    const r = await store.saveCharacter({ download: false });
    expect([...entries(r.bytes).keys()].some((k) => k.startsWith('appearance/states/'))).toBe(false);
    await expect(store.setStateEyePreset('default', 'both', 'preset-1')).rejects.toThrow(/character's own eyes/);
    expect(() => store.setStateEyeSettings('happy', 'both', { colour: [1, 1, 1] })).toThrow(/choose a preset/);
  });

  it('on a file: its own band eyes document is read, a new one for angry is written, and the checker passes', async () => {
    const store = newStore();
    await store.openCharacter(full(), 'full.vrmxa');
    // the fixture's love has an eyes document for its high band (layers made in another app: not presets)
    expect(store.stateEyes('love', 'high')).toMatchObject({ file: 'appearance/states/love/eyes-high.json', kind: 'own' });
    await store.setStateEyePreset('angry', 'both', 'preset-2');
    expect(store.state.states.angry.bands.high.eyes.baked).toBeTruthy(); // its band's own art stays
    const { doc, docs } = splitStateEyes(store.state.states.angry);
    expect(doc.eyes).toEqual({ file: 'appearance/states/angry/eyes.json' });
    expect(Object.keys(docs).sort()).toEqual(['appearance/states/angry/eyes.json', 'appearance/states/angry/mouth-high.json']); // its high band's own mouth too (D44)
    const r = await store.saveCharacter({ download: false });
    expect(codes(r.problems)).toEqual([]);
    expect(codes(await checkBundle(r.bytes))).toEqual([]);
    for (const k of folderOf(full(), 'love')) expect(Buffer.from(entries(r.bytes).get(k).data)).toEqual(Buffer.from(entries(full()).get(k).data));
  });
});
