// Hair accessories (PRD H2-14; src/core/accessory.js, accessoryItem.js): the library's shapes, placing on a surface,
// the checks, and the accessory item: pinned under the head, passing checkItem, in the head bone's space.
import { describe, it, expect } from 'vitest';
import { newDocument, validateDocument } from '../src/core/document.js';
import { LIBRARY, KINDS, accessoryFrom, accessoryShape, accessoryMeshes, frameOnSurface, qrot, turnOf, accessoryProblems } from '../src/core/accessory.js';
import { accessoryItem, accessoryGlb } from '../src/core/accessoryItem.js';
import { checkItem } from '@vrmxa-core/checker.js';
import { readItem } from '@vrmxa-core/vrmxw.js';
import { parseGlb, readAccessor } from '@vrmxa-core/glb.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { serializeDocument, parseDocument } from '../src/core/document.js';
import { createEditor } from '../src/editor.js';
import { hairItem, documentFromItem, hairGlb } from '../src/core/export.js';
import { attachAccessory, placeOf, lockFrame, lineOf, lineFrame, nearestLock, syncAccessories } from '../src/core/accessoryFollow.js';
import { sampleCurves } from '../src/core/wall.js';
import { locksOf } from '../src/core/document.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const sampleText = () => readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8');

const META = { authors: ['Hair Editor tests'], licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };
const docWith = (...entries) => {
  const doc = newDocument();
  doc.accessories = entries.map((e, i) => accessoryFrom(e, [0.02 * i, 0.16, -0.08], [0, 0.3, -1], `x${i + 1}`));
  return doc;
};

describe('hair accessories', () => {
  it('makes every library shape: finite, closed triangles, its size, sitting on the surface', () => {
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
    for (const e of LIBRARY) {
      expect(KINDS[e.kind]).toBeTruthy();
      const s = accessoryShape(e), n = s.pos.length / 3;
      expect(n).toBeGreaterThan(20);
      expect(s.pos.every(Number.isFinite) && s.nrm.every(Number.isFinite)).toBe(true);
      expect(s.idx.every((i) => i >= 0 && i < n)).toBe(true);
      let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < s.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], s.pos[i + k]); hi[k] = Math.max(hi[k], s.pos[i + k]); }
      const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      expect(span).toBeGreaterThan(e.size * 0.6);
      expect(span).toBeLessThan(e.size * 1.6);
      expect(lo[2]).toBeGreaterThan(-e.size * 0.05); // on the surface, not into it
    }
  });

  it('faces out of the surface it is put on, head-up where it can be', () => {
    for (const n of [[0, 0, 1], [0, 0, -1], [1, 0.2, 0], [0, 1, 0]]) {
      const q = frameOnSurface(n), z = qrot(q, [0, 0, 1]), nn = Math.hypot(...n);
      n.forEach((v, k) => expect(z[k]).toBeCloseTo(v / nn, 9));
      if (Math.abs(n[1]) < 0.9) expect(qrot(q, [0, 1, 0])[1]).toBeGreaterThan(0.9);
    }
    const a = accessoryFrom(LIBRARY[0], [0, 0, 0], [0, 0, 1], 'x1');
    a.spin = 90;
    expect(qrot(turnOf(a), [1, 0, 0])[1]).toBeCloseTo(1, 9); // spun a quarter about its z: across becomes up
  });

  it('is checked when read, and a mirrored one gives a reflected copy', () => {
    const doc = docWith(LIBRARY[3]);
    expect(validateDocument(doc).errors).toEqual([]);
    doc.accessories[0].mirror = true;
    const ms = accessoryMeshes(doc);
    expect(ms).toHaveLength(2);
    expect(ms[1].pos[0]).toBeCloseTo(-ms[0].pos[0], 12);
    const bad = structuredClone(doc);
    Object.assign(bad.accessories[0], { kind: 'hat', size: 9 });
    expect(JSON.stringify(validateDocument(bad).errors)).toMatch(/kind/);
    const bad2 = structuredClone(doc);
    Object.assign(bad2.accessories[0], { size: 9, colour: 'red', pos: [3, 0, 0], rot: [0, 0, 0, 2] });
    const e2 = JSON.stringify(accessoryProblems(bad2));
    for (const f of ['size', 'colour', 'pos', 'rot']) expect(e2).toMatch(new RegExp(f));
  });

  it('exports an accessory item, pinned under the head, that passes checkItem', async () => {
    const doc = docWith(...LIBRARY);
    const { bytes, item } = await accessoryItem(doc, { name: 'Accessories', meta: META });
    // vrmx-core's full checker (since 2026-12-06; the vendored stand-in only looked for a manifest) notes the vendor type,
    // as VRMX-W W15 says to, and finds nothing else
    expect(await checkItem(bytes)).toEqual([expect.objectContaining({ severity: 'info', code: 'item.type-vendor' })]);
    const back = await readItem(bytes);
    expect(back.manifest.slot).toBe('accessory');
    expect(back.manifest.kind).toBe('pin');
    expect(back.manifest.attach).toEqual({ bone: 'head' });
    expect(item.manifest.type).toBe('x-xocialize.hairAccessory');
  });

  it('names the hair made with it (VRMX-W §11 withHair) and keeps its id from one export to the next', async () => {
    const doc = docWith(LIBRARY[0]);
    const hair = 'a7f0c2d4-1b3e-4c5a-9d6f-0e1f2a3b4c5d';
    const first = await accessoryItem(doc, { meta: META, withHair: hair });
    expect(first.item.manifest.origin.withHair).toBe(hair);
    expect((await checkItem(first.bytes)).filter((f) => f.severity === 'error')).toEqual([]);
    const next = await accessoryItem(doc, { meta: META, withHair: hair, previous: first.item.manifest });
    expect(next.item.manifest).toMatchObject({ id: first.item.manifest.id, revision: 2 });
    expect((await readItem(next.bytes)).manifest.origin.withHair).toBe(hair);
  });

  it('keeps the head bone\'s space: on a body whose head is moved and turned, the head node carries it', () => {
    const doc = docWith(LIBRARY[0]);
    const t = [0.1, 1.4, -0.03], h = Math.SQRT1_2, r = [0, h, 0, h]; // a quarter turn about up
    const body = { asset: { version: '2.0' }, nodes: [{ name: 'J_Head', translation: t, rotation: r }], extensions: { VRMC_vrm: { humanoid: { humanBones: { head: { node: 0 } } } } } };
    const { json, bin } = parseGlb(accessoryGlb(doc, { body }));
    expect(json.nodes[0].translation).toEqual(t);
    expect(json.nodes[0].rotation).toEqual(r);
    expect(json.nodes[0].children).toEqual([1]);
    expect(json.nodes[1].translation).toBeUndefined();
    // the vertices are the document's own (head-bone space), not moved again
    const P = readAccessor(json, bin, json.meshes[0].primitives[0].attributes.POSITION), want = accessoryMeshes(doc)[0].pos;
    for (let i = 0; i < 30; i++) expect(P[i]).toBeCloseTo(want[i], 6);
  });

  it('keeps the accessories through saving, undo and redo, and the hair item\'s document', async () => {
    const ed = createEditor({ storage: memory(), key: 'accessory-test' });
    ed.open(sampleText());
    const a = ed.addAccessory('bow-ribbon', [0.04, 0.17, 0.07], [0, 0.4, 1]);
    expect(ed.ui.undoName).toBe('Add Ribbon bow');
    ed.setAccessory(a.id, { spin: 30, mirror: true, colour: '#336699' }, 'Spin accessory');
    const kept = JSON.parse(JSON.stringify(ed.document.accessories));
    expect(kept[0]).toMatchObject({ kind: 'bow', spin: 30, mirror: true, colour: '#336699' });
    // saved and opened again, in another editor
    const ed2 = createEditor({ storage: memory(), key: 'accessory-test-2' });
    ed2.open(ed.saveText());
    expect(ed2.document.accessories).toEqual(kept);
    expect(parseDocument(serializeDocument(ed.document)).document.accessories).toEqual(kept);
    // Delete, then Undo and Redo
    ed.select('accessory', a.id);
    ed.deleteSelected();
    expect(ed.document.accessories).toBeUndefined();
    ed.undo();
    expect(ed.document.accessories).toEqual(kept);
    ed.redo();
    expect(ed.document.accessories).toBeUndefined();
    ed.undo(); ed.undo();
    expect(ed.document.accessories[0].spin).toBe(0);
    ed.undo();
    expect(ed.document.accessories).toBeUndefined();
    ed.redo(); ed.redo();
    expect(ed.document.accessories).toEqual(kept);
    // the hair item carries the document with them, so opening it brings them back to edit; the item stays hair only
    const { bytes } = await hairItem(ed.document, { name: 'Hair with a bow', meta: META });
    const back = await documentFromItem(bytes);
    expect(back.ok).toBe(true);
    expect(back.document.accessories).toEqual(kept);
    const hair = await readItem(bytes);
    const model = parseGlb(hair.entries.get(hair.manifest.model?.file || 'model.glb')).json;
    expect(model.meshes.length).toBeGreaterThan(0);
    expect(model.meshes.some((m) => /ribbon bow/i.test(m.name || ''))).toBe(false);
  });

  it('puts an accessory on a lock into the hair item, skinned to that lock\'s chain, which checkItem passes', async () => {
    const doc = parseDocument(sampleText()).document, samples = sampleCurves(doc);
    // the sample's longest walled lock, a point 80 % down one of its curves
    const lock = locksOf(doc).map((l) => ({ l, n: samples.get(l.curves[0]).length })).sort((a, b) => b.n - a.n)[0].l;
    const ref = lock.curves[0], pts = samples.get(ref), at = pts[Math.round(0.8 * (pts.length - 1))];
    const a = accessoryFrom(LIBRARY.find((e) => e.kind === 'bow'), at, [0, 0, 1], 'x1');
    doc.accessories = [a];
    attachAccessory(doc, a, samples, true);
    expect(a.on?.ref).toBeTruthy(); // this curve, or another as near (the sample's locks touch there)
    expect(lineOf(doc, a.on.ref, samples)).toBeTruthy();
    expect(a.on.at).toBeGreaterThan(0.3);
    expect(validateDocument(doc).ok).toBe(true);
    // where it is now: where it was put, the lock unchanged
    const pl = placeOf(doc, a, samples);
    pl.pos.forEach((v, k) => expect(v).toBeCloseTo(a.pos[k], 9));
    // the hair item: a second primitive on the hair's skin, every vertex on the same joints, which are the lock's
    const { glb, hair } = hairGlb(doc, {});
    expect(hair.accessories.length).toBe(1);
    const js = hair.accessories[0].joints;
    expect(js.some((j) => j > 0)).toBe(true);
    const names = js.map((j) => hair.rig.joints[j].name || 'head');
    expect(names.some((n) => /^Hair/.test(n))).toBe(true);
    const { json, bin } = parseGlb(glb);
    expect(json.meshes[0].primitives.length).toBe(2);
    expect(json.materials.length).toBe(2);
    const J = readAccessor(json, bin, json.meshes[0].primitives[1].attributes.JOINTS_0), Jd = J.data ?? J;
    for (let i = 4; i < Jd.length; i += 4) for (let q = 0; q < 4; q++) expect(Jd[i + q]).toBe(Jd[q]);
    const { bytes } = await hairItem(doc, { name: 'Hair with a bow on a lock', meta: META });
    expect(await checkItem(bytes)).toEqual([]);
    // and not in the accessory item, which then has nothing to carry
    await expect(accessoryItem(doc, { meta: META })).rejects.toThrow(/follows the head/);
  });
});
