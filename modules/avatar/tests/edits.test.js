// The store's edits, undo and redo (phase 1 step 4), and the look panels' table: every control is an edit vrmx-core
// takes; one drag is one step; a panel's reset touches only its own; an edit undone saves as if never made.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle, writeBundle, setDocument } from '@vrmxa-core/index.js';
import { editProblem, BODY_SLIDERS, FACE_SHAPES, FIGURES } from '@vrmxa-core/edit/index.js';
import { createCharacterStore, COALESCE_MS, UNDO_LIMIT } from '../src/character/store.js';
import {
  BODY_GROUPS, BODY_PRESETS, FACE_GROUPS, HEAD_PICKS, SKIN_COLOURS, BLUSH, FACE_COLOURS, MOUTH_COLOUR, LOOK_PANELS,
  offeredPresets, presetChanges, presetOf, panelPaths, morphGroups, valueOf, sliderValue, toHex, fromHex,
} from '../src/character/look.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const fixture = (p) => new Uint8Array(readFileSync(`${spec}fixtures/${p}`));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const hashes = (bytes) => Object.fromEntries(readZip(bytes).map((e) => [e.name, `${e.crc}:${e.size}`]));

// a store on a clock the test moves
function newStore() {
  const clock = { t: 1000 };
  const store = createCharacterStore({ spec: async () => specVrm, now: () => clock.t });
  return { store, clock };
}

describe('the look table', () => {
  it('offers only edits vrmx-core takes, each once', async () => {
    const { store } = newStore();
    await store.specBytes();
    const sliders = [...BODY_GROUPS, ...FACE_GROUPS, ...morphGroups(store.state.morphs)].flatMap((g) => g.sliders);
    const paths = [...sliders.map((s) => s.path), BLUSH.strength.path, ...[...SKIN_COLOURS, BLUSH.colour, ...FACE_COLOURS, MOUTH_COLOUR].map((c) => c.path)];
    expect(new Set(paths).size).toBe(paths.length);
    for (const s of [...sliders, BLUSH.strength]) {
      expect(editProblem(s.path, s.min), s.path).toBeNull();
      expect(editProblem(s.path, s.max), s.path).toBeNull();
    }
    for (const c of [...SKIN_COLOURS, BLUSH.colour, ...FACE_COLOURS, MOUTH_COLOUR]) expect(editProblem(c.path, [0.5, 0.4, 0.3]), c.path).toBeNull();
    for (const h of HEAD_PICKS) if (h.id !== 'spec') expect(editProblem('face.headShape', h.id), h.id).toBeNull();
  });

  it('has every body slider and every face shape on a panel', () => {
    const body = BODY_GROUPS.flatMap((g) => g.sliders.map((s) => s.key));
    expect(body.sort()).toEqual(Object.keys(BODY_SLIDERS).sort());
    const face = [...FACE_GROUPS.flatMap((g) => g.sliders.map((s) => s.key)), BLUSH.strength.key];
    expect(face.sort()).toEqual(Object.keys(FACE_SHAPES).sort());
  });

  it('offers the published figures with vrmx-core\'s values, and an old one only to a character that stands on it', () => {
    expect(BODY_PRESETS.filter((p) => p.published).map((p) => [p.name, p.values])).toEqual(FIGURES.map((f) => [f.name, f.body]));
    const ids = (now) => offeredPresets(now).map((p) => p.id);
    expect(ids()).toEqual(['neutral', 'spec-f', 'spec-m', 'slender', 'tall', 'petite']);
    expect(ids('spec-f')).toEqual(ids());
    expect(ids('male')).toEqual([...ids(), 'male']);
    // every value of a figure is one its slider can show
    const range = Object.fromEntries(BODY_GROUPS.flatMap((g) => g.sliders.map((s) => [s.key, s])));
    for (const p of BODY_PRESETS) for (const [k, v] of Object.entries(p.values)) { expect(v, `${p.id} ${k}`).toBeGreaterThanOrEqual(range[k].min); expect(v, `${p.id} ${k}`).toBeLessThanOrEqual(range[k].max); }
  });

  it('knows each starting figure again, and Spec as neutral', () => {
    expect(presetOf({})).toBe('neutral');
    for (const p of BODY_PRESETS) {
      const body = Object.fromEntries(presetChanges(p).filter(([, v]) => v != null).map(([path, v]) => [path.slice(5), v]));
      expect(presetOf(body)).toBe(p.id);
    }
    expect(presetOf({ height: 0.33 })).toBeNull();
  });

  it('gives each panel only its own paths', () => {
    const morphs = [{ key: 'EYE_Joy', group: 'EYE', label: 'Joy' }, { key: 'MTH_Small', group: 'MTH', label: 'Small' }, { key: 'HA_Short', group: 'HA', label: 'Short' }];
    const sets = LOOK_PANELS.map((p) => new Set(panelPaths(p.id, morphs)));
    for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) expect([...sets[i]].filter((x) => sets[j].has(x))).toEqual([]);
    expect(panelPaths('face', morphs)).toEqual(expect.arrayContaining(['face.morphs.EYE_Joy']));
    expect(panelPaths('face', morphs)).not.toContain('face.morphs.MTH_Small');
    // the mouth and teeth shapes and the mouth's colour are the Mouth panel's
    expect(panelPaths('mouth', morphs)).toEqual(['face.morphs.MTH_Small', 'face.morphs.HA_Short', 'face.colors.mouth']);
    expect(panelPaths('skin', morphs)).not.toContain('face.colors.mouth');
    // the eyes' colours are the presets' (plan §4), not the edit document's tints
    const all = sets.flatMap((s) => [...s]);
    for (const p of ['face.colors.irisL', 'face.colors.irisR', 'face.colors.eyeWhite', 'face.colors.hair']) expect(all).not.toContain(p);
    expect(panelPaths('eyes')).toEqual(['face.bones.iris']);
  });

  it('reads values, defaults and colours', () => {
    const edits = { face: { shapes: { noseSize: 0.25 }, colors: {}, headShape: 'spec' }, body: { height: -0.5 } };
    expect(valueOf(edits, 'face.shapes.noseSize')).toBe(0.25);
    expect(valueOf(edits, 'face.shapes.canvas', 1)).toBe(1);
    expect(valueOf(edits, 'body.height')).toBe(-0.5);
    expect(sliderValue({ def: 1 }, 1)).toBeNull();
    expect(sliderValue({ def: 0 }, 0.2)).toBe(0.2);
    expect(toHex([1, 0.5, 0])).toBe('#ff8000');
    expect(fromHex('#ff8000')).toEqual([1, 0.502, 0]);
    expect(fromHex('red')).toBeNull();
  });
});

describe('editing with undo and redo', () => {
  it('changes an edit, clamped, shown in the state', async () => {
    const { store } = newStore();
    await store.newCharacter();
    expect(store.setEdit('body.height', 3)).toBe(true);
    expect(store.state.edits.body.height).toBe(1);
    expect(store.state.history.undo).toEqual(['Height']);
    expect(store.setEdit('body.height', 1)).toBe(false); // the same: no step
    expect(store.state.history.undo.length).toBe(1);
    expect(() => store.setEdit('body.wings', 1)).toThrow(/no slider/);
  });

  it('makes one drag one step, and a pause or another control a new one', async () => {
    const { store, clock } = newStore();
    await store.newCharacter();
    for (const v of [0.1, 0.2, 0.3]) { clock.t += 100; store.setEdit('body.height', v); }
    expect(store.state.history.undo).toEqual(['Height']);
    clock.t += 100;
    store.setEdit('face.shapes.noseSize', 0.4);
    clock.t += COALESCE_MS + 1;
    store.setEdit('face.shapes.noseSize', 0.5);
    expect(store.state.history.undo.length).toBe(3);
    expect(store.undo()).toBe('Nose Size');
    expect(store.state.edits.face.shapes.noseSize).toBe(0.4);
    store.undo();
    store.undo();
    expect(store.state.edits.body.height).toBeUndefined();
    expect(store.undo()).toBeNull();
  });

  it('takes several changes as one step, and undoes and redoes them', async () => {
    const { store } = newStore();
    await store.newCharacter();
    const tall = BODY_PRESETS.find((p) => p.id === 'tall');
    store.setEdits(presetChanges(tall), 'Body: Tall');
    expect(presetOf(store.state.edits.body)).toBe('tall');
    expect(store.state.history.undo).toEqual(['Body: Tall']);
    expect(store.undo()).toBe('Body: Tall');
    expect(presetOf(store.state.edits.body)).toBe('neutral');
    expect(store.state.history.redo).toEqual(['Body: Tall']);
    expect(store.redo()).toBe('Body: Tall');
    expect(presetOf(store.state.edits.body)).toBe('tall');
    // a new change after an undo clears what could be redone
    store.undo();
    store.setEdit('body.slender', 0.2);
    expect(store.state.history.redo).toEqual([]);
  });

  it(`keeps at most ${UNDO_LIMIT} steps`, async () => {
    const { store, clock } = newStore();
    await store.newCharacter();
    for (let i = 1; i <= UNDO_LIMIT + 5; i++) { clock.t += COALESCE_MS + 1; store.setEdit('body.height', i / 1000); }
    expect(store.state.history.undo.length).toBe(UNDO_LIMIT);
  });

  it('starts a fresh history on New and on Open', async () => {
    const { store } = newStore();
    await store.newCharacter();
    store.setEdit('body.height', 0.3);
    await store.newCharacter();
    expect(store.state.history).toEqual({ undo: [], redo: [] });
    store.setEdit('body.height', 0.3);
    await store.openCharacter(fixture('characters/full.vrmxa'), 'full.vrmxa');
    expect(store.state.history).toEqual({ undo: [], redo: [] });
    expect(store.state.dirty).toBe(false);
  });

  it('refuses to change an edit document newer than it reads', async () => {
    const b = await readBundle(fixture('characters/full.vrmxa'));
    setDocument(b, 'edits', { ...b.docs.edits, version: 99 });
    const { store } = newStore();
    const r = await store.openCharacter(await writeBundle(b), 'newer.vrmxa');
    expect(r.ok).toBe(true);
    expect(store.state.refusal).toMatch(/version 99/);
    expect(() => store.setEdit('body.height', 0.2)).toThrow(/can't be changed/);
    // and Save keeps it, byte for byte
    const kept = readZip(await writeBundle(b)).find((e) => e.name === 'appearance/edits.json');
    const saved = await store.saveCharacter({ download: false });
    const after = readZip(saved.bytes).find((e) => e.name === 'appearance/edits.json');
    expect(`${after.crc}:${after.size}`).toBe(`${kept.crc}:${kept.size}`);
  });

  it('resets one panel without touching the others', async () => {
    const { store } = newStore();
    await store.openCharacter(fixture('characters/full.vrmxa'), 'full.vrmxa');
    store.setEdit('body.height', 0.4);
    store.setEdit('face.colors.skin', [0.9, 0.8, 0.7]);
    store.setEdit('face.shapes.noseSize', 0.3);
    const before = JSON.parse(JSON.stringify(store.state.edits));
    store.setEdits(panelPaths('face', store.state.morphs).map((p) => [p, null]), 'Reset face to Spec');
    const after = store.state.edits;
    expect(after.face.shapes.noseSize).toBeUndefined();
    expect(after.face.headShape).toBe('spec');
    expect(after.body).toEqual(before.body);
    expect(after.face.colors).toEqual(before.face.colors);
    expect(after.face.bones).toEqual(before.face.bones);
    expect(after.hairDesign).toEqual(before.hairDesign);
  });
});

describe('Save after editing', () => {
  it('draws avatar.vrm again, passes the checker, and opens with the same edits', async () => {
    const { store } = newStore();
    await store.openCharacter(fixture('characters/full.vrmxa'), 'full.vrmxa');
    store.setEdit('body.height', 0.35);
    store.setEdit('face.headShape', 'round');
    store.setEdit('face.colors.cheek', [1, 0.6, 0.6]);
    expect(store.state.dirty).toBe(true);
    const edits = JSON.parse(JSON.stringify(store.state.edits));
    const r = await store.saveCharacter({ download: false });
    expect(r.redrawn).toBe(true);
    // the measurements are taken again on Save (VRMX-A §6): none stale
    expect(r.problems).toEqual([]);
    expect(store.state.dirty).toBe(false);
    const again = newStore().store;
    await again.openCharacter(r.bytes, r.fileName);
    expect(again.state.edits).toEqual(edits);
  });

  it('saves an edit undone as if it was never made: only the manifest changes', async () => {
    const full = fixture('characters/full.vrmxa');
    const { store } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    store.setEdit('body.height', 0.35);
    store.setEdit('face.shapes.noseSize', -0.2);
    store.undo();
    store.undo();
    expect(store.state.dirty).toBe(false);
    const r = await store.saveCharacter({ download: false });
    expect(r.redrawn).toBe(false);
    const was = hashes(full), now = hashes(r.bytes);
    const changed = Object.keys({ ...was, ...now }).filter((k) => was[k] !== now[k]);
    expect(changed).toEqual(['vrmxa.json']);
  });

  it('saves a new character with its edits', async () => {
    const { store } = newStore();
    await store.newCharacter({ name: 'Tall one' });
    store.setEdits(presetChanges(BODY_PRESETS.find((p) => p.id === 'tall')), 'Body: Tall');
    const r = await store.saveCharacter({ download: false });
    expect(r.redrawn).toBe(true);
    expect(r.problems).toEqual([]);
    const again = newStore().store;
    await again.openCharacter(r.bytes, r.fileName);
    expect(presetOf(again.state.edits.body)).toBe('tall');
  });
});
