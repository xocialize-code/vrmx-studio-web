// A state's own mouth (VRMX-A 0.42 §6.4, D44), made in the Mouth panel with a state in Edit for: a mouth document in the
// state's folder (mouth.json, mouth-<band>.json for a band), `default` then the state's mouth, made of the base's mouth
// and teeth shapes. It starts from what the state shows of the mouth (a mouth state it names, else its face's mouth
// part), is one undo step a drag, takes the mouth from the face above 0.5, and Save writes it there; one left alone
// stays in the file byte for byte.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle, checkBundle } from '@vrmxa-core/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { createCharacterStore } from '../src/character/store.js';
import { stateShow } from '../src/states/show.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const full = () => new Uint8Array(readFileSync(`${spec}fixtures/characters/full.vrmxa`));
let clock = 0, held = false;
const newStore = () => createCharacterStore({ spec: async () => specVrm, now: () => (held ? clock : (clock += 5000)) });
const entries = (bytes) => new Map(readZip(bytes).map((e) => [e.name, e]));
const codes = (P) => P.filter((p) => p.severity !== 'info').map((p) => p.code);
const specJson = parseGlb(specVrm).json;
const folderOf = (bytes, state) => [...entries(bytes).keys()].filter((k) => k.startsWith(`appearance/states/${state}/`)).sort();
// a bind list as target name → weight
const named = (binds) => Object.fromEntries(binds.map((b) => {
  const m = specJson.meshes[specJson.nodes[b.node].mesh];
  return [(m.extras?.targetNames || m.primitives[0].extras?.targetNames)[b.index], b.weight];
}));

describe('a state\'s own mouth, made in the Mouth panel', () => {
  it('starts from its face, goes into its folder, shows above 0.5, and is saved and read back', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Mouths' });
    expect(store.state.mouthShapes.length).toBe(32); // 19 mouth shapes (the five speech shapes too) and 13 for the teeth
    expect(store.stateMouth('angry')).toBe(null);
    expect(store.stateMouthStart('angry')).toEqual({ morphs: { MTH_Angry: 1 }, from: 'face' });
    const steps = store.state.history.undo.length;
    held = true;
    for (const w of [0.1, 0.25, 0.4]) store.setStateMouth('angry', { MTH_Angry: 1, MTH_Large: w }, { coalesce: 'state.angry..mouth.MTH_Large' });
    held = false;
    expect(store.state.history.undo.length).toBe(steps + 1);
    expect(store.state.history.undo.at(-1)).toBe('Angry: mouth');
    const ref = store.state.states.angry.mouth;
    expect(ref.file).toBe('appearance/states/angry/mouth.json');
    expect(ref.document).toEqual({ format: 'vrmxa-mouth', version: 1, states: [{ name: 'default' }, { name: 'angry', morphs: { MTH_Angry: 1, MTH_Large: 0.4 } }] });
    expect(store.stateMouthStart('angry')).toEqual({ morphs: { MTH_Angry: 1, MTH_Large: 0.4 }, from: 'own' });

    // above 0.5 it takes the mouth: the face shows its brow and eye parts, the mouth its shapes
    const on = stateShow('angry', 0.6, { doc: store.state.states.angry, json: specJson });
    expect(on.mouth).toMatchObject({ file: ref.file, shown: true, shapes: true });
    expect(named(on.binds)).toEqual({ Fcl_BRW_Angry: 1, Fcl_EYE_Angry: 1 });
    expect(named(on.parts)).toEqual({ Fcl_MTH_Angry: 1, Fcl_MTH_Large: 0.4 });
    const off = stateShow('angry', 0.4, { doc: store.state.states.angry, json: specJson });
    expect(off.mouth.shown).toBe(false);
    expect(named(off.binds)).toEqual({ Fcl_ALL_Angry: 1 });

    const saved = await store.saveCharacter({ download: false });
    expect(codes(saved.problems)).toEqual([]);
    expect(codes(await checkBundle(saved.bytes))).toEqual([]);
    const b = await readBundle(saved.bytes);
    expect(JSON.parse(new TextDecoder().decode(b.entries.get('appearance/states/angry/state.json'))).mouth).toEqual({ file: ref.file });
    expect(JSON.parse(new TextDecoder().decode(b.entries.get(ref.file)))).toEqual(ref.document);
    expect(b.docs.mouth ?? null).toBe(null); // the character's own mouth.json doesn't list it

    const again = newStore();
    await again.openCharacter(saved.bytes, 'mouths.vrmxa');
    expect(again.stateMouth('angry')).toMatchObject({ file: ref.file, morphs: { MTH_Angry: 1, MTH_Large: 0.4 } });
    expect(again.state.dirty).toBe(false);
    again.editState('angry', { voice: { label: 'angry', style: 'cold' } });
    const voiced = await again.saveCharacter({ download: false });
    expect(folderOf(voiced.bytes, 'angry')).toEqual(folderOf(saved.bytes, 'angry'));
    expect(Buffer.from(entries(voiced.bytes).get(ref.file).data)).toEqual(Buffer.from(entries(saved.bytes).get(ref.file).data));
  }, 30000);

  it('a band\'s mouth goes in a file of its own; every shape at 0 is still its own; back to its face; default refused', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Bands' });
    store.setStateMouth('sad', { MTH_Sorrow: 0.8 }, { band: 'high' });
    expect(store.state.states).toMatchObject({ sad: { bands: { high: { mouth: { file: 'appearance/states/sad/mouth-high.json' } } } } });
    expect(store.stateMouth('sad')).toBe(null);
    store.setStateMouth('sad', {}, { band: 'high' });
    expect(store.stateMouth('sad', 'high')).toMatchObject({ morphs: {} }); // the default mouth, held as the state's own
    expect(store.resetStateMouth('sad', { band: 'high' })).toBe(true);
    expect(store.state.states).toEqual({});
    const r = await store.saveCharacter({ download: false });
    expect([...entries(r.bytes).keys()].some((k) => k.startsWith('appearance/states/'))).toBe(false);
    expect(() => store.setStateMouth('default', { MTH_Joy: 1 })).toThrow(/character's own mouth/);
  });

  it('on a file: a band\'s own mouth is read, a named mouth state is where it starts, and the rest stays byte for byte', async () => {
    const store = newStore();
    await store.openCharacter(full(), 'full.vrmxa');
    expect(store.stateMouth('angry', 'high')).toEqual({ file: 'appearance/states/angry/mouth-high.json', morphs: { MTH_Angry: 1, MTH_Down: 0.5 }, sculpted: false, painted: false });
    expect(store.stateMouthStart('angry')).toEqual({ morphs: { MTH_Angry: 1, MTH_Down: 0.3 }, from: 'mouth', name: 'scowl' });
    // confused names pout, made of offsets the panel can't edit: it starts from the face's mouth part
    expect(store.stateMouthStart('confused').from).toBe('face');
    store.setStateMouth('angry', { MTH_Angry: 1, MTH_Down: 0.6 });
    const r = await store.saveCharacter({ download: false });
    expect(codes(r.problems)).toEqual([]);
    expect(codes(await checkBundle(r.bytes))).toEqual([]);
    const e = entries(r.bytes);
    expect(e.has('appearance/states/angry/mouth.json')).toBe(true);
    for (const k of [...folderOf(full(), 'angry').filter((x) => !x.endsWith('state.json')), ...folderOf(full(), 'love'), ...folderOf(full(), 'confused'), 'appearance/mouth/mouth.json']) {
      expect(Buffer.from(e.get(k).data), k).toEqual(Buffer.from(entries(full()).get(k).data));
    }
  }, 30000);
});
