// A state's eyes from a bundled preset (expression states plan, step 3's gap): the editor makes a named eye state in the
// eyes document (VRMX-A §6.1) from the preset and the state names it. Both documents change in one undo step; an eye
// state no state names any more goes (a file's own never do); Save bakes it and the checker passes; the default eyes
// changing never breaks it.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle, checkBundle } from '@vrmxa-core/index.js';
import { flattenEyes } from '@vrmxa-core/layers/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { decodePng } from '@vrmxa-core/edit/png.js';
import { createCharacterStore } from '../src/character/store.js';
import { createPresetLibrary } from '../src/eyes/presets.js';
import { freeEyeStateName, presetEyeStateOf } from '../src/eyes/eyes.js';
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
const eyeNames = (store) => (store.eyesDoc()?.states || []).map((s) => s.name);

describe('a state\'s eyes from a preset', () => {
  it('makes a named eye state the state names, one undo step, saved, baked and read back', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Moods' });
    expect(store.eyesDoc()).toBe(null);
    expect(await store.setStateEyesPreset('love', 'preset-2')).toBe(true);
    expect(store.state.history.undo.at(-1)).toBe('Love: eyes from Preset 2');
    const eyes = store.eyesDoc();
    expect(eyeNames(store)).toEqual(['default', 'love']);
    expect(eyes.states[0]).toEqual({ name: 'default' }); // the default eyes stay Spec's own
    const love = eyes.states[1];
    expect(love.kind).toBe('love'); // the table's kind for love (§6.4)
    expect(love.baked).toBeUndefined(); // baked on Save
    expect(new Set(love.layers.map((l) => l.target))).toEqual(new Set(['iris', 'highlight'])); // no brow, eyeline or eyelash
    expect(love.layers.find((l) => l.kind === 'fill').fill).toBe('love-irisColour');
    expect(Object.keys(eyes.fills)).toEqual(['love-irisColour']);
    expect(presetEyeStateOf(love)).toEqual({ preset: 'preset-2', name: 'Preset 2', state: 'love', band: null });
    expect(store.state.states).toEqual({ love: { eyes: 'love' } });
    expect(store.stateEyesPreset('love')).toMatchObject({ preset: 'preset-2', eyeState: 'love' });

    // the stage shows it above 0.5
    const show = stateShow('love', 0.7, { json: specJson, eyesDoc: eyes });
    expect(show.eyes).toEqual({ name: 'love' });
    const pics = createStateEyes(store.eyePicture)(eyes, show.eyes);
    expect(Object.keys(pics.pictures).length).toBeGreaterThanOrEqual(2);
    expect(pics.hide).toEqual([]);

    const saved = await store.saveCharacter({ download: false });
    expect(codes(saved.problems)).toEqual([]);
    expect(codes(await checkBundle(saved.bytes))).toEqual([]);
    const b = await readBundle(saved.bytes);
    expect(Object.keys(b.docs.eyes.states[1].baked).sort()).toEqual(['highlight', 'iris']);
    for (const p of Object.values(b.docs.eyes.states[1].baked)) expect(b.entries.has(p)).toBe(true);

    const again = newStore();
    await again.openCharacter(saved.bytes, 'moods.vrmxa');
    expect(again.state.states).toEqual({ love: { eyes: 'love' } });
    expect(again.stateEyesPreset('love')).toMatchObject({ preset: 'preset-2', eyeState: 'love' });
    const resaved = entries((await again.saveCharacter({ download: false })).bytes);
    expect(Buffer.from(resaved.get('appearance/eyes/eyes.json').data)).toEqual(Buffer.from(entries(saved.bytes).get('appearance/eyes/eyes.json').data));
  });

  it('takes the eye state out with the state\'s eyes, on undo and on taking them out, and the file has no eyes section', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Undo' });
    await store.setStateEyesPreset('angry', 'preset-3');
    store.undo();
    expect(store.eyesDoc()).toBe(null);
    expect(store.state.states).toEqual({});
    store.redo();
    expect(eyeNames(store)).toEqual(['default', 'angry']);
    // the eyes set to a kind: the eye state no state names goes, and the document with it
    store.editState('angry', { eyes: { kind: 'angry' } });
    expect(store.eyesDoc()).toBe(null);
    store.undo();
    expect(await store.setStateEyesPreset('angry', null)).toBe(true);
    expect(store.eyesDoc()).toBe(null);
    expect(store.state.states).toEqual({});
    const r = await store.saveCharacter({ download: false });
    expect([...entries(r.bytes).keys()].some((k) => k === 'appearance/eyes/eyes.json' || k.startsWith('appearance/states/'))).toBe(false);
  });

  it('keeps working when the default eyes change, takes their colour, hides a highlight the preset lacks, and a band\'s has no kind', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Colours' });
    await store.setEyePreset('both', 'preset-3');
    store.setEyeSettings('both', { colour: [0.2, 0.6, 0.3] });
    await store.setStateEyesPreset('happy', 'preset-1', { band: 'high' });
    const s = store.eyesDoc().states.find((x) => x.name === 'happy-high');
    expect(s.kind).toBeUndefined();
    expect(s.hide).toEqual(['highlight']); // preset 1 has no highlight
    expect(store.eyesDoc().fills['happy-high-irisColour'].color).toEqual([0.2, 0.6, 0.3]);
    expect(store.state.states).toEqual({ happy: { bands: { high: { eyes: 'happy-high' } } } });
    expect(store.stateEyesPreset('happy')).toBe(null);
    expect(store.stateEyesPreset('happy', 'high')).toMatchObject({ preset: 'preset-1' });
    expect(store.setStateEyesColour('happy', [1, 0, 0], { band: 'high' })).toBe(true);
    expect(store.eyesDoc().fills['happy-high-irisColour'].color).toEqual([1, 0, 0]);
    // the default eyes to another preset, then to Spec's own: the eye state still flattens
    for (const id of ['preset-2', null]) {
      await store.setEyePreset('both', id);
      const doc = store.eyesDoc();
      expect(doc.fills['happy-high-irisColour']).toBeTruthy();
      expect(flattenEyes(doc, (p) => decodePng(store.eyePicture(p)), { states: ['default', 'happy-high'] })['happy-high'].iris.width).toBe(1024);
    }
    expect(store.eyesDoc().states[0]).toEqual({ name: 'default' });
    const r = await store.saveCharacter({ download: false });
    expect(codes(await checkBundle(r.bytes))).toEqual([]);
    // a new preset for the same band replaces it, keeping its colour
    await store.setStateEyesPreset('happy', 'preset-4', { band: 'high' });
    expect(eyeNames(store)).toEqual(['default', 'happy-high']);
    expect(store.eyesDoc().fills['happy-high-irisColour'].color).toEqual([1, 0, 0]);
    await expect(store.setStateEyesPreset('default', 'preset-1')).rejects.toThrow(/Eyes panel/);
  });

  it('on a file: keeps its own eye states and pictures, and an edit of another key leaves its eyes byte for byte', async () => {
    const bytes = full();
    const before = entries(bytes);
    const store = newStore();
    await store.openCharacter(bytes, 'full.vrmxa');
    const own = eyeNames(store);
    // an edit of the voice only: the eyes document isn't touched
    store.editState('angry', { voice: { label: 'angry', style: 'cold' } });
    const same = entries((await store.saveCharacter({ download: false })).bytes);
    expect(Buffer.from(same.get('appearance/eyes/eyes.json').data)).toEqual(Buffer.from(before.get('appearance/eyes/eyes.json').data));
    for (const [k, e] of before) if (k.startsWith('appearance/baked/')) expect(Buffer.from(same.get(k).data)).toEqual(Buffer.from(e.data));

    await store.setStateEyesPreset('angry', 'preset-2');
    expect(eyeNames(store)).toEqual([...own, 'angry']);
    expect(store.state.states.angry.eyes).toBe('angry');
    expect(store.state.states.angry.bands.high.eyes.baked).toBeTruthy(); // its band's own art stays
    const r = await store.saveCharacter({ download: false });
    expect(codes(r.problems)).toEqual([]);
    expect(codes(await checkBundle(r.bytes))).toEqual([]);
    // taken out again: only the editor's goes
    await store.setStateEyesPreset('angry', null);
    expect(eyeNames(store)).toEqual(own);
  });

  it('names around a file\'s own eye state of the same name', () => {
    const doc = { states: [{ name: 'default' }, { name: 'love', baked: { iris: 'x' } }] };
    expect(freeEyeStateName(doc, 'love', { state: 'love', band: null })).toBe('love-2');
    const ours = { name: 'love-2', layers: [{ source: { kind: 'preset', preset: 'preset-1', state: 'love' } }] };
    expect(freeEyeStateName({ states: [...doc.states, ours] }, 'love', { state: 'love', band: null })).toBe('love-2');
    expect(freeEyeStateName({ states: [...doc.states, ours] }, 'love', { state: 'love', band: 'low' })).toBe('love-3');
  });
});
