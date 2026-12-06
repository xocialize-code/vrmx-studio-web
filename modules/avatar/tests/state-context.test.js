// State context for the Face and Skin panels (expression states plan; VRMX-A §6.4 `face`, `blush`): with a state picked
// in Edit for, the Face panel shows the state's face (its own, a band's, or the table's) and the Skin panel its blush
// strength (its own, or the character's), and a change writes the whole key into the state's document. A face or blush
// edit keeps the state's own eyes document as it was, so the stage doesn't flatten it again.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkBundle, readBundle } from '@vrmxa-core/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { createCharacterStore, cloneState } from '../src/character/store.js';
import { createPresetLibrary } from '../src/eyes/presets.js';
import { stateKeyOf, stateShow } from '../src/states/show.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const lib = fileURLToPath(new URL('../../../src/assets/library/eyes/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const list = JSON.parse(readFileSync(`${lib}index.json`, 'utf8'));
const library = () => createPresetLibrary({ list, read: async (id, f) => new Uint8Array(readFileSync(`${lib}${id}/${f}`)) });
let clock = 0, held = false; // a drag's changes come within a second: the clock stands still while held
const newStore = () => createCharacterStore({ spec: async () => specVrm, now: () => (held ? clock : (clock += 5000)), presets: library() });
const codes = (P) => P.filter((p) => p.severity !== 'info').map((p) => p.code);
const specJson = parseGlb(specVrm).json;

describe('what a state shows in the Face and Skin panels', () => {
  it('reads the face and blush: its own, a band\'s, the state\'s for a band, the table\'s or the character\'s', () => {
    const states = { angry: { blush: 0.2, bands: { high: { face: { morphs: { BRW_Angry: 1 } } } } }, love: { face: { expressions: { happy: 0.3 } } } };
    expect(stateKeyOf(states, 'angry', null, 'face')).toEqual({ value: { expressions: { angry: 1 } }, own: false }); // §6.4's table
    expect(stateKeyOf(states, 'angry', 'high', 'face')).toEqual({ value: { morphs: { BRW_Angry: 1 } }, own: true });
    expect(stateKeyOf(states, 'angry', 'low', 'blush')).toEqual({ value: 0.2, own: false }); // the state's own, for a band
    expect(stateKeyOf(states, 'angry', null, 'blush')).toEqual({ value: 0.2, own: true });
    expect(stateKeyOf(states, 'sad', null, 'blush')).toEqual({ value: null, own: false }); // the character's own
    expect(stateKeyOf(states, 'love', 'low', 'face')).toEqual({ value: { expressions: { happy: 0.3 } }, own: false });
  });

  it('keeps a state\'s own eyes document as it was through a copy', () => {
    const document = { format: 'vrmxa-eyes', version: 1, states: [{ name: 'default' }] };
    const d = { blush: 0.4, eyes: { file: 'appearance/states/love/eyes.json', document }, bands: { high: { eyes: { file: 'appearance/states/love/eyes-high.json', document } } } };
    const c = cloneState(d);
    expect(c).toEqual(d);
    expect(c).not.toBe(d);
    expect(c.eyes).not.toBe(d.eyes);
    expect(c.eyes.document).toBe(document);
    expect(c.bands.high.eyes.document).toBe(document);
  });
});

describe('the store, as the panels use it', () => {
  it('a face and a blush for a state: one step a drag, its eyes document kept, saved and checked', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Context' });
    await store.setStateEyePreset('angry', 'both', 'preset-2');
    const eyes = store.state.states.angry.eyes.document;
    // the Face panel writes the whole face, starting from the table's
    const start = stateKeyOf(store.state.states, 'angry', null, 'face').value;
    const drag = (w) => store.editState('angry', { face: { ...start, morphs: { BRW_Angry: w } } }, { label: 'Angry: face', coalesce: 'state.angry..face.morphs.BRW_Angry' });
    const steps = store.state.history.undo.length;
    held = true; drag(0.2); drag(0.5); drag(0.8); held = false;
    expect(store.state.history.undo.length).toBe(steps + 1);
    expect(store.state.history.undo.at(-1)).toBe('Angry: face');
    expect(store.state.states.angry.face).toEqual({ expressions: { angry: 1 }, morphs: { BRW_Angry: 0.8 } });
    expect(store.state.states.angry.eyes.document).toBe(eyes);
    // the Skin panel's blush strength
    store.editState('angry', { blush: 0.45 }, { label: 'Angry: blush', coalesce: 'state.angry..blush' });
    expect(stateKeyOf(store.state.states, 'angry', null, 'blush')).toEqual({ value: 0.45, own: true });
    expect(store.state.states.angry.eyes.document).toBe(eyes);
    // every weight at 0 is still the state's own face, not the table's
    store.editState('angry', { face: { expressions: { neutral: 0 } } });
    const shown = stateShow('angry', 0.6, { doc: store.state.states.angry, json: specJson });
    expect(shown.binds.filter((b) => b.weight > 0)).toEqual([]);
    // a band's face, and back to the fallback
    store.editState('angry', { face: { morphs: { MTH_Angry: 0.6 } } }, { band: 'low' });
    expect(stateKeyOf(store.state.states, 'angry', 'low', 'face').own).toBe(true);
    store.editState('angry', { face: undefined });
    expect(stateKeyOf(store.state.states, 'angry', null, 'face')).toEqual({ value: { expressions: { angry: 1 } }, own: false });

    const r = await store.saveCharacter({ download: false });
    expect(codes(r.problems)).toEqual([]);
    expect(codes(await checkBundle(r.bytes))).toEqual([]);
    const b = await readBundle(r.bytes);
    const written = JSON.parse(new TextDecoder().decode(b.entries.get('appearance/states/angry/state.json')));
    expect(written).toMatchObject({ blush: 0.45, eyes: { file: 'appearance/states/angry/eyes.json' }, bands: { low: { face: { morphs: { MTH_Angry: 0.6 } } } } });
    expect(written.face).toBeUndefined();
  });
});
