// Hair accessories (PRD H2-14; src/core/accessory.js, accessoryItem.js): the library's shapes, placing on a surface,
// the checks, and the accessory item: pinned under the head, passing checkItem, in the head bone's space.
import { describe, it, expect } from 'vitest';
import { newDocument, validateDocument } from '../src/core/document.js';
import { LIBRARY, KINDS, accessoryFrom, accessoryShape, accessoryMeshes, frameOnSurface, qrot, turnOf, accessoryProblems } from '../src/core/accessory.js';
import { accessoryItem, accessoryGlb } from '../src/core/accessoryItem.js';
import { checkItem } from '@vrmxa-core/checker.js';
import { readItem } from '@vrmxa-core/vrmxw.js';
import { parseGlb, readAccessor } from '@vrmxa-core/glb.js';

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
    expect(await checkItem(bytes)).toEqual([]);
    const back = await readItem(bytes);
    expect(back.manifest.slot).toBe('accessory');
    expect(back.manifest.kind).toBe('pin');
    expect(back.manifest.attach).toEqual({ bone: 'head' });
    expect(item.manifest.type).toBe('x-xocialize.hairAccessory');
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
});
