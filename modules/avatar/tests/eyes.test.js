// The eyes (phase 1 step 5, plan §4): the bundled presets drawn as the Mac's Eye Designer draws them, each eye its own,
// put in the file only on Save, undone without a trace, and a file's own eye states kept.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle, checkBundle } from '@vrmxa-core/index.js';
import { decodePng, encodePng } from '@vrmxa-core/edit/png.js';
import { materialPicture } from '@vrmxa-core/layers/documents.js';
import { createCharacterStore } from '../src/character/store.js';
import { createPresetLibrary } from '../src/eyes/presets.js';
import { createEyeShow } from '../src/eyes/show.js';
import { designId, hostDesign, hostDesigns } from '../src/eyes/host-eyes.js';
import { sameLook, baseEyes, presetState, withPresetState, presetDefaults, readEyes, withSideSettings } from '../src/eyes/eyes.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const lib = fileURLToPath(new URL('../../../src/assets/library/eyes/', import.meta.url));
const macFixture = fileURLToPath(new URL('./fixtures/eyes/', import.meta.url));
const fixture = (p) => new Uint8Array(readFileSync(`${spec}fixtures/characters/${p}`));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const hashes = (bytes) => Object.fromEntries(readZip(bytes).map((e) => [e.name, `${e.crc}:${e.size}`]));

const list = JSON.parse(readFileSync(`${lib}index.json`, 'utf8'));
const library = () => createPresetLibrary({ list, read: async (id, f) => new Uint8Array(readFileSync(`${lib}${id}/${f}`)) });

function newStore() {
  const clock = { t: 1000 };
  const store = createCharacterStore({ spec: async () => specVrm, now: () => clock.t, presets: library() });
  return { store, clock };
}

// how far apart two pictures are: alpha must match; colour is compared where the pixel shows
function compare(a, b) {
  expect([a.width, a.height]).toEqual([b.width, b.height]);
  let alpha = 0, shown = 0, faint = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    alpha = Math.max(alpha, Math.abs(a.data[i + 3] - b.data[i + 3]));
    const d = Math.max(...[0, 1, 2].map((k) => Math.abs(a.data[i + k] - b.data[i + k])));
    if (a.data[i + 3] > 32) shown = Math.max(shown, d); else if (a.data[i + 3] > 0) faint = Math.max(faint, d);
  }
  return { alpha, shown, faint };
}
const half = (p, right) => {
  const w = p.width / 2, data = new Uint8ClampedArray(w * p.height * 4);
  for (let y = 0; y < p.height; y++) data.set(p.data.subarray((y * p.width + (right ? w : 0)) * 4, (y * p.width + (right ? p.width : w)) * 4), y * w * 4);
  return { width: w, height: p.height, data };
};

let base, presets;
beforeAll(async () => {
  base = baseEyes(specVrm);
  const l = library();
  presets = await Promise.all(list.map((p) => l.load(p.id)));
});

async function shown(choice) {
  const made = await presetState(choice, base);
  const doc = withPresetState(null, made, base);
  const show = createEyeShow((p) => made.pictures.get(p));
  return { doc, made, pictures: show(doc) };
}

describe('the bundled presets', () => {
  it('are four, Preset 1 to 4, with nothing but generic names', () => {
    expect(list.map((p) => p.name)).toEqual(['Preset 1', 'Preset 2', 'Preset 3', 'Preset 4']);
    for (const p of presets) expect(p.template.finished.map((f) => f.texture).sort()).toEqual(['brow', 'eyelash', 'eyeline']);
  });

  it('draw as the Mac draws them, at their own colours', async () => {
    for (const p of presets) {
      const d = presetDefaults(p);
      const { pictures } = await shown({ left: { preset: p, ...d }, right: { preset: p, ...d } });
      for (const t of p.template.textures) {
        const mac = decodePng(new Uint8Array(readFileSync(`${macFixture}${p.id}/${t.texture}.png`)));
        const r = compare(mac, pictures[base.targets[t.texture].material]);
        expect(r.alpha, `${p.id} ${t.texture} alpha`).toBe(0);
        expect(r.shown, `${p.id} ${t.texture} colour`).toBeLessThanOrEqual(3);
        expect(r.faint, `${p.id} ${t.texture} faint colour`).toBeLessThanOrEqual(15);
      }
    }
  });

  it('put a different preset on each eye, each half its own', async () => {
    const [a, b] = [presets[1], presets[3]];
    const both = (p) => ({ left: { preset: p, ...presetDefaults(p) }, right: { preset: p, ...presetDefaults(p) } });
    const mixed = await shown({ left: { preset: a, ...presetDefaults(a) }, right: { preset: b, ...presetDefaults(b) } });
    const onlyA = await shown(both(a)), onlyB = await shown(both(b));
    for (const t of ['iris', 'highlight', 'brow', 'eyeline', 'eyelash']) {
      const m = base.targets[t].material;
      // the character's left eye is the texture's right half
      expect(compare(half(mixed.pictures[m], true), half(onlyA.pictures[m], true)).shown, `${t} left`).toBe(0);
      expect(compare(half(mixed.pictures[m], false), half(onlyB.pictures[m], false)).shown, `${t} right`).toBe(0);
    }
  });

  it('leave Spec\'s own on the eye a preset does not make', async () => {
    const p1 = presets[0]; // an iris, no highlight
    const { pictures } = await shown({ left: { preset: p1, ...presetDefaults(p1) }, right: null });
    // no preset makes a highlight here: the stage keeps Spec's own texture
    expect(pictures[base.targets.highlight.material]).toBeUndefined();
    expect(compare(half(pictures[base.targets.iris.material], false), half(base.art.iris, false)).shown).toBe(0);
  });
});

describe('the store\'s eyes', () => {
  it('saves a preset in the file: the iris drawn into avatar.vrm, the edit document untouched', async () => {
    const { store } = newStore();
    await store.newCharacter({ name: 'Eyes' });
    const first = await store.saveCharacter({ download: false });
    expect(await store.setEyePreset('both', 'preset-2')).toBe(true);
    expect(store.state.dirty).toBe(true);
    expect(store.state.eyes.kind).toBe('presets');
    const saved = await store.saveCharacter({ download: false });
    expect(saved.redrawn).toBe(true);
    expect(saved.problems.filter((p) => p.severity === 'error')).toEqual([]);
    expect(await checkBundle(saved.bytes)).toEqual(saved.problems.map((p) => expect.objectContaining({ code: p.code })));
    expect(hashes(saved.bytes)['edits.json']).toBe(hashes(first.bytes)['edits.json']);
    const b = await readBundle(saved.bytes);
    expect(b.docs.eyes.states[0].name).toBe('default');
    // the iris in avatar.vrm is the one the stage shows
    const vrm = b.entries.get('avatar.vrm');
    const shown = createEyeShow((p) => b.entries.get(p))(b.docs.eyes);
    const iris = base.targets.iris.material;
    expect(compare(materialPicture(vrm, iris), shown[iris]).shown).toBeLessThanOrEqual(1);
  });

  it('leaves the file as it was when a preset is undone', async () => {
    const { store } = newStore();
    const opened = fixture('full.vrmxa');
    await store.openCharacter(opened, 'full.vrmxa');
    await store.setEyePreset('left', 'preset-3');
    store.undo();
    expect(store.state.dirty).toBe(false);
    const saved = await store.saveCharacter({ download: false });
    const before = hashes(opened), after = hashes(saved.bytes);
    const changed = Object.keys({ ...before, ...after }).filter((k) => before[k] !== after[k]);
    expect(changed).toEqual(['vrmxa.json']);
  });

  it('keeps a file\'s other eye states, and reopens as it was saved', async () => {
    const { store } = newStore();
    await store.openCharacter(fixture('full.vrmxa'), 'full.vrmxa');
    expect(store.state.eyes.kind).toBe('own');
    const others = store.state.eyes.states.filter((n) => n !== 'default');
    expect(others.length).toBeGreaterThan(0);
    await store.setEyePreset('right', 'preset-4');
    store.setEyeSettings('right', { colour: [0.2, 0.5, 0.3] });
    const saved = await store.saveCharacter({ download: false });
    expect(saved.problems.map((p) => p.code).filter((c) => c !== 'measurements.stale')).toEqual([]);
    const b = await readBundle(saved.bytes);
    expect(b.docs.eyes.states.map((s) => s.name)).toEqual(expect.arrayContaining(['default', ...others]));
    const again = newStore().store;
    await again.openCharacter(saved.bytes, 'again.vrmxa');
    expect(again.state.eyes.right?.preset).toBe('preset-4');
    expect(again.state.eyes.right?.colour).toEqual([0.2, 0.5, 0.3]);
    expect(again.state.eyes.left).toBeNull();
  });

  it('clears the iris and eye-white tints in the same step', async () => {
    const { store } = newStore();
    await store.openCharacter(fixture('full.vrmxa'), 'full.vrmxa');
    expect(store.doc().face?.colors?.irisL).toBeTruthy();
    await store.setEyePreset('both', 'preset-1');
    expect(store.doc().face?.colors?.irisL).toBeUndefined();
    expect(store.state.history.undo.at(-1)).toBe('Eyes: Preset 1');
    store.undo();
    expect(store.doc().face?.colors?.irisL).toBeTruthy();
    expect(store.state.eyes.kind).toBe('own');
  });

  it('joins a colour drag into one step, and reads each eye back', async () => {
    const { store, clock } = newStore();
    await store.newCharacter();
    await store.setEyePreset('left', 'preset-2');
    const steps = store.state.history.undo.length;
    for (const g of [0.1, 0.2, 0.3]) { clock.t += 100; store.setEyeSettings('left', { colour: [0.5, g, 0.5] }); }
    store.setEyeSettings('left', { highlight: 0.5 });
    expect(store.state.history.undo.length).toBe(steps + 2);
    const e = readEyes(store.eyesDoc(), presets);
    expect(e.left).toMatchObject({ preset: 'preset-2', colour: [0.5, 0.3, 0.5], highlight: 0.5 });
    expect(e.right).toBeNull();
  });

  it('refuses a newer eyes document, and keeps it on Save', async () => {
    const { store } = newStore();
    await store.newCharacter();
    await store.setEyePreset('both', 'preset-2');
    const saved = await store.saveCharacter({ download: false });
    // the same file, with an eyes document from a later draft (version 9: the same size, its hash put in the manifest)
    const { writeZip } = await import('@vrmxa-core/zip.js');
    const { createHash } = await import('node:crypto');
    const sha = (u8) => createHash('sha256').update(u8).digest('hex');
    const entries = readZip(saved.bytes).map((e) => ({ name: e.name, data: e.data }));
    const eyes = entries.find((e) => e.name === 'appearance/eyes/eyes.json');
    const text = new TextDecoder().decode(eyes.data);
    expect(text).toContain('"version": 1,');
    const was = sha(eyes.data);
    eyes.data = new TextEncoder().encode(text.replace('"version": 1,', '"version": 9,'));
    const manifest = entries.find((e) => e.name === 'vrmxa.json');
    manifest.data = new TextEncoder().encode(new TextDecoder().decode(manifest.data).replaceAll(was, sha(eyes.data)));
    const newer = writeZip(entries);
    const s2 = newStore().store;
    expect((await s2.openCharacter(newer, 'newer.vrmxa')).ok).toBe(true);
    expect(s2.state.eyesLock).toBeTruthy();
    await expect(s2.setEyePreset('left', 'preset-1')).rejects.toThrow(/can't be changed/);
    s2.setEdit('body.height', 0.3);
    const again = await s2.saveCharacter({ download: false });
    expect(hashes(again.bytes)['appearance/eyes/eyes.json']).toBe(hashes(newer)['appearance/eyes/eyes.json']);
  });

  it('puts the eyes back to Spec, dropping the document it made', async () => {
    const { store } = newStore();
    await store.newCharacter();
    await store.setEyePreset('both', 'preset-3');
    await store.setEyePreset('both', null, { also: [['face.bones.iris', null]], label: 'Reset eyes to Spec' });
    expect(store.eyesDoc()).toBeNull();
    expect(store.state.eyes.kind).toBe('spec');
    const saved = await store.saveCharacter({ download: false });
    expect(Object.keys(hashes(saved.bytes)).filter((n) => /^appearance\/(eyes|layers|baked)\//.test(n))).toEqual([]);
  });
});

// A design of the person's own, from the Mac's Eye Designer (eyes/host-eyes.js): the same template, with an eye white in greys that has a colour, and documents taken as they are drawn.
describe('a design of one\'s own', () => {
  const picture = (w, h, at) => { const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) data.set(at(i % w, Math.floor(i / w)), i * 4); return encodePng({ width: w, height: h, data }); };
  const disc = (rgba) => picture(1024, 512, (x, y) => (Math.hypot((x < 512 ? 258 : 766) - x, 261 - y) < 60 ? rgba : [0, 0, 0, 0]));
  const design = ({ white = '#8080FF', opacity = 0.6, name = 'Night' } = {}) => ({
    id: designId('A1'), name,
    template: { format: 'vrmx-studio-eye-template', version: 1, finished: [{ texture: 'brow', file: 'brow.png' }], textures: [
      { texture: 'white', layers: [{ role: 'sclera', file: 'sclera.png', blend: 'normal', opacity: 1, colour: white }] },
      { texture: 'iris', layers: [{ role: 'irisColour', file: 'irisColour.png', blend: 'normal', opacity: 1, colour: '#3366CC', fill: true }, { role: 'irisOverlay', file: 'irisOverlay.png', blend: 'normal', opacity }] }] },
    files: { 'sclera.png': disc([200, 100, 50, 255]), 'irisColour.png': disc([255, 255, 255, 255]), 'irisOverlay.png': disc([10, 20, 30, 255]), 'brow.png': picture(1024, 256, () => [9, 8, 7, 255]) },
  });

  it('goes on both eyes with the colour of its eye white in the picture, and is kept in the file', async () => {
    const { store } = newStore();
    await store.newCharacter({ name: 'Own' });
    await store.presets.add(design());
    expect(await store.setEyePreset('both', designId('A1'))).toBe(true);
    expect(store.state.history.undo.at(-1)).toBe('Eyes: Night');
    expect(store.state.eyes.left).toMatchObject({ preset: 'design:A1', name: 'Night', overlay: 1, highlight: null, has: { overlay: true, highlight: false } });
    const saved = await store.saveCharacter({ download: false }), b = await readBundle(saved.bytes), layers = b.docs.eyes.states[0].layers;
    expect(saved.problems.filter((p) => p.severity === 'error')).toEqual([]);
    const white = decodePng(b.entries.get(layers.find((l) => l.id === 'left-sclera').image)), at = (261 * 1024 + 766) * 4;
    expect([...white.data.slice(at, at + 4)]).toEqual([Math.round(200 * 0.502), Math.round(100 * 0.502), 50, 255]);
    expect(layers.find((l) => l.id === 'left-sclera').role).toBe('sclera'); // no strength touches it
    expect(layers.find((l) => l.id === 'left-irisOverlay')).toMatchObject({ opacity: 0.6, source: { kind: 'preset', preset: 'design:A1', name: 'Night', opacity: 0.6 } });
    // its strength is read and set without the design, as in another app
    const bare = readEyes(b.docs.eyes); expect(bare.left.overlay).toBe(1);
    expect(readEyes(withSideSettings(b.docs.eyes, 'left', { overlay: 0.5 })).left.overlay).toBe(0.5);
  });

  it('is kept on one eye as it is when the other changes, also after it was painted on, or where it isn\'t known', async () => {
    const { store } = newStore();
    await store.newCharacter({ name: 'Own' });
    await store.presets.add(design());
    await store.setEyePreset('both', designId('A1')); store.setEyeSettings('right', { overlay: 0.5, colour: [0.1, 0.2, 0.3] });
    const right = (doc) => doc.states[0].layers.filter((l) => l.eye === 'right' && l.source.kind === 'preset').map((l) => [l.id, l.image ?? l.mask, l.opacity ?? 1, l.role]);
    const saved = await store.saveCharacter({ download: false }), was = (await readBundle(saved.bytes)).docs.eyes;
    await store.presets.add({ ...design({ white: '#FFFFFF' }), name: 'Night' }); // painted on since
    await store.setEyePreset('left', 'preset-2');
    const next = (await readBundle((await store.saveCharacter({ download: false })).bytes)).docs.eyes;
    expect(right(next)).toEqual(right(was)); expect(next.fills['irisColour-right']).toEqual({ type: 'solid', color: [0.1, 0.2, 0.3] });
    // the same file opened where nobody has the design
    const other = newStore().store; await other.openCharacter(saved.bytes, 'own.vrmxa');
    await other.setEyePreset('left', 'preset-3'); const b = await readBundle((await other.saveCharacter({ download: false })).bytes);
    expect(right(b.docs.eyes)).toEqual(right(was)); expect(other.state.eyes).toMatchObject({ left: { preset: 'preset-3' }, right: { preset: 'design:A1', name: 'Night' } });
    const brow = decodePng(b.entries.get(b.docs.eyes.states[0].baked.brow)); expect([...brow.data.slice(400, 404)]).toEqual([9, 8, 7, 255]);
    // and a state of its own beside it
    await other.setStateEyePreset('happy', 'left', 'preset-2'); expect(other.stateEyes('happy').right).toMatchObject({ preset: 'design:A1' });
  });

  it('tells the panel when its iris is drawn over its colour', async () => {
    const whole = library(), a = await whole.add(design({ opacity: 1 })), b = await whole.add({ ...design(), id: designId('B2') });
    expect([a.covered, b.covered]).toEqual([true, false]); // at full strength it hides the colour, at 60 % it doesn't
    const partly = design({ opacity: 1 }); partly.files['irisOverlay.png'] = picture(1024, 512, (x, y) => (Math.hypot((x < 512 ? 258 : 766) - x, 261 - y) < 30 ? [1, 2, 3, 255] : [0, 0, 0, 0]));
    expect((await whole.add({ ...partly, id: designId('C3') })).covered).toBe(false);
    for (const id of ['preset-1', 'preset-2', 'preset-3', 'preset-4']) expect((await whole.load(id)).covered, id).toBe(false);
    const { store } = newStore(); await store.newCharacter({ name: 'Own' }); await store.presets.add(design({ opacity: 1 })); await store.setEyePreset('both', designId('A1'));
    expect(store.state.eyes.left.covered).toBe(true);
  });

  it('is told apart from a bundled preset once it was painted on', async () => {
    const all = library(), preset = await all.load('preset-2'), files = Object.fromEntries(Object.entries(preset.pictures).map(([f, p]) => [f, encodePng(p.picture)]));
    const copy = await all.add({ id: designId('P2'), name: 'Preset 2', template: preset.template, files });
    expect(sameLook(preset, copy)).toBe(true);
    const other = structuredClone(preset.template); other.textures.flatMap((t) => t.layers).find((l) => l.fill).colour = '#EBA900';
    expect(sameLook(preset, await all.add({ id: designId('P2'), name: 'Preset 2', template: other, files }))).toBe(false);
    const p = preset.pictures['irisShading.png'].picture, data = new Uint8ClampedArray(p.data); data[(261 * 1024 + 766) * 4] ^= 64;
    expect(sameLook(preset, await all.add({ id: designId('P2'), name: 'Preset 2', template: preset.template, files: { ...files, 'irisShading.png': encodePng({ ...p, data }) } }))).toBe(false);
    expect(sameLook(preset, await all.load('preset-3'))).toBe(false);
  });

  it('says what is wrong with one that doesn\'t fit', async () => {
    const wrong = design(); wrong.files['irisOverlay.png'] = picture(64, 64, () => [0, 0, 0, 255]);
    await expect(library().add(wrong)).rejects.toThrow('its irisOverlay picture is 64 × 64 pixels, and the character\'s is 1024 × 512');
    await expect(library().add({ ...design(), id: 'preset-1' })).rejects.toThrow('bundled');
    expect(() => hostDesign({ id: 'x', name: 'Old' }, { failed: 'Open it once' }, () => new Uint8Array())).toThrow('Open it once');
    expect(hostDesigns({ designs: [{ id: 'B', name: 'Dawn', icon: 'AAAA' }, { name: 'no id' }] })).toEqual([{ id: 'design:B', name: 'Dawn', icon: 'data:image/png;base64,AAAA' }]);
    expect(hostDesigns(null)).toEqual([]);
  });
});
