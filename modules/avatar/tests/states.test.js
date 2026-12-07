// The expression states (VRMX-A 0.40 §6.4; expression states plan step 3): a state edited in the store is one undo
// step, Save writes only the states that differ from their fallback (and takes out one set back), a file's states are
// kept byte for byte, and what the stage shows of a state: the fallback faces, the bands, the 0.5 switch for eyes and
// mouth, and the mouth rule.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle, checkBundle } from '@vrmxa-core/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { createCharacterStore, normalizeState } from '../src/character/store.js';
import { stateShow, restBlush, resolveEyes, createStateEyes, STATES } from '../src/states/show.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const full = () => new Uint8Array(readFileSync(`${spec}fixtures/characters/full.vrmxa`));
let clock = 0;
const newStore = () => createCharacterStore({ spec: async () => specVrm, now: () => (clock += 5000) });
const entries = (bytes) => new Map(readZip(bytes).map((e) => [e.name, e]));
const codes = (P) => P.filter((p) => p.severity !== 'info').map((p) => p.code);
const specJson = parseGlb(specVrm).json;

// a bind list as target name → weight, on a model's JSON
function named(binds, json = specJson) {
  const out = {};
  for (const b of binds) {
    const m = json.meshes[json.nodes[b.node].mesh];
    const n = (m.extras?.targetNames || m.primitives[0].extras?.targetNames)[b.index];
    out[n] = b.weight;
  }
  return out;
}

describe('the store', () => {
  it('keeps a state\'s edits as undo steps, and Save writes the states that differ from their fallback', async () => {
    const store = newStore();
    await store.newCharacter({ name: 'Moods' });
    expect(store.state.states).toEqual({});
    expect(store.editState('love', { blush: 0.8 })).toBe(true);
    expect(store.editState('angry', { slot: 'emote.angry', voice: { label: 'angry', style: 'serious' } })).toBe(true);
    expect(store.editState('angry', { mouth: null }, { band: 'low' })).toBe(true);
    expect(store.state.states).toEqual({ angry: { slot: 'emote.angry', voice: { label: 'angry', style: 'serious' }, bands: { low: { mouth: null } } }, love: { blush: 0.8 } });
    expect(Object.keys(store.state.states)).toEqual(['angry', 'love']); // §6.4's order
    expect(store.state.history.undo.at(-1)).toBe('Angry (low band): mouth');
    store.undo();
    expect(store.state.states.angry.bands).toBeUndefined();
    store.redo();
    expect(store.state.states.angry.bands.low).toEqual({ mouth: null });
    // nothing changes: no step
    expect(store.editState('love', { blush: 0.8 })).toBe(false);
    // a key taken out again leaves the state at its fallback: nothing kept for it
    store.editState('love', { blush: undefined });
    expect(store.state.states.love).toBeUndefined();
    store.undo();
    expect(() => store.editState('bored', { blush: 1 })).toThrow(/seven/);
    expect(() => store.editState('love', { blush: null })).toThrow(/band/);
    expect(() => store.editState('love', { colour: 1 })).toThrow(/no key/);

    const saved = await store.saveCharacter({ download: false });
    expect(saved.problems.filter((p) => p.severity !== 'info')).toEqual([]);
    const e = entries(saved.bytes);
    expect([...e.keys()].filter((k) => k.startsWith('appearance/states/'))).toEqual(['appearance/states/angry/state.json', 'appearance/states/love/state.json']);
    const love = JSON.parse(new TextDecoder().decode(e.get('appearance/states/love/state.json').data));
    expect(love).toEqual({ format: 'vrmxa-state', version: 1, blush: 0.8, state: 'love' });
    // avatar.vrm carries the three custom faces (§6.4 "Writing avatar.vrm")
    const vrm = parseGlb(e.get('avatar.vrm').data).json;
    const custom = vrm.extensions.VRMC_vrm.expressions.custom;
    expect(Object.keys(custom).sort()).toEqual(['confused', 'love', 'scared']);
    // and love's blush as a colour bind on the blush primitive's material, from none of the character's own (D45)
    const bm = vrm.materials.findIndex((m) => m.extras?.vrmxaBlush === true);
    expect(bm).toBeGreaterThanOrEqual(0);
    expect(vrm.materials[bm].pbrMetallicRoughness.baseColorFactor[3]).toBe(0);
    expect(custom.love.materialColorBinds).toEqual([{ material: bm, type: 'color', targetValue: [1, 1, 1, 0.8] }]);
    expect(custom.scared.materialColorBinds).toBeUndefined();

    // opened again: the same states, and saved unedited, the same state files
    const again = newStore();
    await again.openCharacter(saved.bytes, 'moods.vrmxa');
    expect(again.state.states).toEqual(store.state.states);
    expect(again.state.dirty).toBe(false);
    const resaved = await again.saveCharacter({ download: false });
    const e2 = entries(resaved.bytes);
    for (const k of ['appearance/states/angry/state.json', 'appearance/states/love/state.json']) expect(Buffer.from(e2.get(k).data)).toEqual(Buffer.from(e.get(k).data));

    // set back to its fallback: Save takes the state out
    again.setStateDoc('love', null);
    expect(again.state.dirty).toBe(true);
    const out = await again.saveCharacter({ download: false });
    expect(codes(out.problems)).toEqual([]);
    expect([...entries(out.bytes).keys()].filter((k) => k.startsWith('appearance/states/'))).toEqual(['appearance/states/angry/state.json']);
    expect((await readBundle(out.bytes)).manifest.sections.appearance.states).toEqual({ angry: { file: 'appearance/states/angry/state.json', format: 'vrmxa-state', version: 1 } });
  });

  it('keeps a file\'s states byte for byte, and an edit of one key keeps its picture', async () => {
    const bytes = full();
    const store = newStore();
    await store.openCharacter(bytes, 'full.vrmxa');
    expect(Object.keys(store.state.states)).toEqual(['angry', 'confused', 'love']);
    expect(store.state.statesLock).toBe(null);
    const before = entries(bytes);
    const states = [...before.keys()].filter((k) => k.startsWith('appearance/states/'));
    expect(states).toContain('appearance/states/angry/0c92e8006551.png');
    const same = entries((await store.saveCharacter({ download: false })).bytes);
    for (const k of states) expect(Buffer.from(same.get(k).data)).toEqual(Buffer.from(before.get(k).data));

    store.editState('angry', { voice: { label: 'angry', style: 'cold' } });
    const r = await store.saveCharacter({ download: false });
    expect(codes(r.problems)).toEqual([]);
    const after = entries(r.bytes);
    expect(after.has('appearance/states/angry/0c92e8006551.png')).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(after.get('appearance/states/angry/state.json').data)).voice.style).toBe('cold');
    for (const k of ['appearance/states/love/state.json', 'appearance/states/confused/state.json']) expect(Buffer.from(after.get(k).data)).toEqual(Buffer.from(before.get(k).data));
  });

  it('normalizes a document: no format, version or state, no empty parts', () => {
    expect(normalizeState({ format: 'vrmxa-state', version: 1, state: 'love' })).toBe(null);
    expect(normalizeState({ face: { expressions: {} }, bands: { low: {}, high: { voice: {} } }, voice: {} })).toBe(null);
    expect(normalizeState({ blush: 0, bands: { high: { eyes: null } } })).toEqual({ blush: 0, bands: { high: { eyes: null } } });
  });
});

describe('what the stage shows', () => {
  it('shows a state\'s blush from the character\'s own to the state\'s, as avatar.vrm\'s colour bind (D45)', () => {
    expect(restBlush({ face: { colors: { cheek: [1, 1, 1] }, shapes: { blush: 0.7 } } })).toBe(0);
    const edits = { face: { colors: { cheek: [1, 0.5, 0.5] }, shapes: { blush: 0.3 } } };
    expect(restBlush(edits)).toBe(0.3);
    const doc = { blush: 0.8 };
    expect(stateShow('love', 0.5, { doc, json: specJson, rest: restBlush(edits) }).blush).toBeCloseTo(0.55);
    expect(stateShow('love', 0.5, { doc: { blush: 0.1 }, json: specJson, rest: 0.3 }).blush).toBeCloseTo(0.2);
    expect(stateShow('love', 0.5, { doc, json: specJson }).blush).toBeCloseTo(0.4);
    expect(stateShow('love', 0.5, { json: specJson, rest: 0.3 }).blush).toBeNull();
  });
  it('shows the fallback faces on Spec (§6.4\'s table)', () => {
    expect(named(stateShow('happy', 0.6, { json: specJson }).binds)).toEqual({ Fcl_ALL_Joy: 1 });
    expect(named(stateShow('confused', 0.6, { json: specJson }).binds)).toEqual({ Fcl_ALL_Neutral: 1, Fcl_BRW_Sorrow: 0.5, Fcl_MTH_Small: 0.3 });
    expect(named(stateShow('love', 0.6, { json: specJson }).binds)).toEqual({ Fcl_ALL_Joy: 0.6 });
    expect(named(stateShow('scared', 0.6, { json: specJson }).binds)).toEqual({ Fcl_ALL_Surprised: 0.7, Fcl_ALL_Sorrow: 0.3 });
    for (const s of STATES) expect(stateShow(s, 0.6, { json: specJson }).missing).toEqual([]);
  });

  it('switches the eyes and the mouth above 0.5, and a mouth state takes the mouth', async () => {
    const b = await readBundle(full());
    const eyesDoc = b.docs.eyes, mouthDoc = b.docs.mouth;
    const doc = { mouth: 'scowl', eyes: 'squint' };
    const at = (k) => stateShow('confused', k, { doc, json: specJson, eyesDoc, mouthDoc });
    expect(at(0.5).mouth).toEqual({ name: 'scowl', shown: false, found: true, shapes: true });
    expect(at(0.5).eyes).toBe(null);
    expect(named(at(0.5).binds).Fcl_MTH_Small).toBe(0.3);
    const on = at(0.6);
    expect(on.mouth.shown).toBe(true);
    expect(on.eyes).toEqual({ name: 'squint' });
    // the face keeps its brow and eye parts, the mouth is the mouth state's
    expect(named(on.binds)).toEqual({ Fcl_EYE_Natural: 1, Fcl_BRW_Sorrow: 0.5 });
    expect(named(on.parts)).toMatchObject({ Fcl_MTH_Angry: 1, Fcl_MTH_Down: 0.3 });
    // a band that names a part shows it within the band, whatever the weight
    const low = stateShow('angry', 0.2, { doc: { bands: { low: { mouth: 'pout' } } }, json: specJson, eyesDoc, mouthDoc });
    expect(low.mouth).toMatchObject({ name: 'pout', shown: true, shapes: false }); // pout is made of offsets: not shown on the stage
  });

  it('finds the eyes a state asks for: by name, by kind, its own art; the default eyes otherwise', async () => {
    const b = await readBundle(full());
    const eyesDoc = b.docs.eyes;
    expect(resolveEyes({ kind: 'love' }, eyesDoc)).toEqual({ name: 'smitten' });
    expect(resolveEyes({ kind: 'angry' }, eyesDoc)).toBe(null); // it has none of that kind
    expect(resolveEyes({ kind: 'standard' }, eyesDoc)).toBe(null); // the default eyes
    expect(resolveEyes('nope', eyesDoc)).toBe(null);
    expect(stateShow('love', 0.6, { json: specJson, eyesDoc }).eyes).toEqual({ name: 'smitten' });
    const show = createStateEyes((p) => b.entries.get(p) || null);
    const t = show(eyesDoc, { name: 'smitten' });
    const iris = eyesDoc.targets.iris.material, highlight = eyesDoc.targets.highlight.material;
    expect(t.pictures[iris].width).toBeGreaterThan(0);
    expect(t.hide).toContain(highlight);
    // the angry state's own art for its high band, from its folder
    const angry = (await import('@vrmxa-core/states/index.js')).statesOf(b).angry;
    const own = resolveEyes(angry.bands.high.eyes, eyesDoc);
    expect(own.baked.iris).toMatch(/^appearance\/states\/angry\//);
    const o = show(eyesDoc, own);
    expect(Object.keys(o.pictures)).toEqual([iris]);
    expect(o.hide).toEqual([highlight]);
  });
});

it('a state shown on a checked file has nothing the checker refuses', async () => {
  const store = newStore();
  await store.newCharacter({ name: 'Check' });
  store.editState('scared', { face: { expressions: { surprised: 1 }, morphs: { BRW_Sorrow: 0.4 } }, eyes: { kind: 'standard' } });
  const r = await store.saveCharacter({ download: false });
  expect(codes(await checkBundle(r.bytes))).toEqual([]);
});
