// The store's New, Open and Save on the specification's own fixtures (vrmx-specification/fixtures, made from Spec):
// what Save writes passes vrmx-core's checker and keeps every section it was not asked to change, byte for byte.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from '@vrmxa-core/zip.js';
import { readBundle, standardBase, sha256 } from '@vrmxa-core/index.js';
import * as closetOps from '@vrmxa-core/closet/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { createCharacterStore, refusalText, fileNameFor, editsSummary, GENERATOR } from '../src/character/store.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const fixture = (p) => new Uint8Array(readFileSync(`${spec}fixtures/${p}`));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
// each entry's CRC-32 and size as the ZIP's directory gives them: what the bytes inside are, without inflating them
const entriesOf = async (bytes) => new Map(readZip(bytes).map((e) => [e.name, e]));
const hashes = async (bytes) => Object.fromEntries([...(await entriesOf(bytes))].map(([name, e]) => [name, `${e.crc}:${e.size}`]));

const newStore = () => {
  const given = [];
  const store = createCharacterStore({ spec: async () => specVrm, download: (bytes, name) => given.push({ bytes, name }) });
  return { store, given };
};

describe('the Spec this app carries', () => {
  it('is the standard base the bundles name', async () => {
    expect(await sha256(specVrm)).toBe(standardBase('human').sha256);
  });
});

describe('Open and Save', () => {
  let full, before;
  beforeAll(async () => {
    full = fixture('characters/full.vrmxa');
    before = await hashes(full);
  });

  it('opens the full character with everything it holds', async () => {
    const { store } = newStore();
    const r = await store.openCharacter(full, 'full.vrmxa');
    expect(r.ok).toBe(true);
    const s = store.state;
    expect(s.name).toBe('Mira');
    expect(s.base.known).toBe(true);
    expect(s.database).toBe(true);
    expect(s.worn.items).toBeGreaterThan(0);
    expect(s.worn.hair).toBeTruthy();
    expect(Object.keys(s.edits)).toEqual(expect.arrayContaining(['face', 'body']));
    expect(s.refusal).toBeFalsy();
  });

  it('saves it unedited: a new revision, no findings, every other entry byte for byte', async () => {
    const { store, given } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    const was = store.state.revision;
    const r = await store.saveCharacter();
    expect(r.problems).toEqual([]);
    expect(r.redrawn).toBe(false);
    expect(store.state.revision).toBe(was + 1);
    expect(given.map((g) => g.name)).toEqual(['full.vrmxa']);
    const after = await hashes(r.bytes);
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
    const changed = Object.keys(after).filter((k) => after[k] !== before[k]).sort();
    // only the manifest moves (revision, updated); avatar.vrm, the closet, the eyes, the database and the rest stay
    expect(changed).toEqual(['vrmxa.json']);
  });

  it('opens what it saved with the same edits and closet', async () => {
    const { store } = newStore();
    await store.openCharacter(full, 'full.vrmxa');
    const edits = JSON.stringify(store.state.edits);
    const r = await store.saveCharacter({ download: false });
    const again = newStore().store;
    expect((await again.openCharacter(r.bytes, r.fileName)).ok).toBe(true);
    expect(JSON.stringify(again.state.edits)).toBe(edits);
    expect(again.state.worn).toEqual(store.state.worn);
    expect(await closetOps.avatarIsCurrent(await readBundle(r.bytes))).toBe(true);
  });

  // Its permissions are Spec's, never chosen: Save writes them as shown, the strictest (vrmx-core writeShownPermissions,
  // the old studio's LIC-3), so the file never claims more than its parts. That is the one change inside avatar.vrm.
  it('saves the minimal character without giving it an edit document, its permissions written as shown, with the measurements it lacked', async () => {
    const { store } = newStore();
    const min = fixture('characters/minimal.vrmxa');
    await store.openCharacter(min, 'minimal.vrmxa');
    const r = await store.saveCharacter({ download: false });
    expect(r.problems.filter((p) => p.severity !== 'info')).toEqual([]);
    const names = [...(await entriesOf(r.bytes)).keys()];
    expect(names).not.toContain('edits.json');
    const was = await hashes(min), now = await hashes(r.bytes);
    // it had no measurements: Save adds them; its thumbnail stays, as its look didn't change
    expect(Object.keys(now).filter((k) => !(k in was)).sort()).toEqual(['appearance/measurements.json']);
    expect(Object.keys(was).every((k) => k in now)).toBe(true);
    expect(Object.keys(was).filter((k) => now[k] !== was[k]).sort()).toEqual(['avatar.vrm', 'vrmxa.json']);
    expect(r.redrawn).toBe(false);
    const meta = parseGlb((await readBundle(r.bytes)).entries.get('avatar.vrm')).json.extensions.VRMC_vrm.meta;
    expect(meta.avatarPermission).toBe('onlyAuthor');
    expect(meta.modification).toBe('prohibited');
    const b = await readBundle(r.bytes);
    expect(b.docs.edits).toBeNull();
  });

  it('refuses a broken file whole, with the checker\'s reason', async () => {
    const { store } = newStore();
    const r = await store.openCharacter(fixture('invalid/hash-mismatch.vrmxa'), 'hash-mismatch.vrmxa');
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/^hash-mismatch\.vrmxa was not opened: /);
    expect(store.state.open).toBe(false);
  });
});

describe('New', () => {
  // Save draws the thumbnail (the stage's in the browser, vrmx-core's here) and measures the body: no findings at all.
  it('makes a character from Spec that saves with no findings', async () => {
    const { store } = newStore();
    await store.newCharacter({ name: 'Test Figure' });
    expect(store.state.open).toBe(true);
    expect(store.state.revision).toBe(0);
    expect(store.state.dirty).toBe(true);
    const r = await store.saveCharacter({ download: false });
    expect(r.redrawn).toBe(true);
    expect(r.problems).toEqual([]);
    expect(r.fileName).toBe('Test Figure.vrmxa');
    const b = await readBundle(r.bytes);
    expect(b.manifest.generator).toBe(GENERATOR);
    expect(b.manifest.base.sha256).toBe(standardBase('human').sha256);
    expect(b.docs.edits.editor).toBe(GENERATOR);
    expect(store.state.dirty).toBe(false);
    // revision counts saves, from 1 (the hand test found the first save at 2)
    expect(b.manifest.revision).toBe(1);
    expect(store.state.revision).toBe(1);
    expect((await readBundle((await store.saveCharacter({ download: false })).bytes)).manifest.revision).toBe(2);
  });
});

describe('helpers', () => {
  it('sums up what the edits change from Spec', async () => {
    const { store } = newStore();
    await store.newCharacter();
    expect(editsSummary(store.state.edits)).toEqual({ face: 0, body: 0, hair: false });
    await store.openCharacter(fixture('characters/full.vrmxa'), 'full.vrmxa');
    const e = editsSummary(store.state.edits);
    expect(e.face).toBeGreaterThan(0);
    expect(e.body).toBeGreaterThan(0);
    expect(e.hair).toBe(true);
  });
  it('names files from the character', () => {
    expect(fileNameFor('Mira', null)).toBe('Mira.vrmxa');
    expect(fileNameFor('a/b:c', null)).toBe('a-b-c.vrmxa');
    expect(fileNameFor('Mira', 'old.vrmxa')).toBe('old.vrmxa');
    expect(fileNameFor('', 'x.zip')).toBe('Untitled.vrmxa');
  });
  it('says the first three errors', () => {
    const p = [1, 2, 3, 4].map((n) => ({ severity: 'error', message: `m${n}`, where: n === 1 ? 'w' : undefined }));
    expect(refusalText([...p, { severity: 'warning', message: 'no' }])).toBe('w: m1 · m2 · m3 (and 1 more)');
  });
});
