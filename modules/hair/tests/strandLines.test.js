// Strand lines (PRD H2-11, look.strandLines / strandDepth): darker lines along the locks in the item's colour and shade
// textures; without them the item is written as before.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import path from 'node:path';
import { parseDocument, validateDocument, newDocument, addCurve, addTube } from '../src/core/document.js';
import { strandColumns, colorAtlas, shadeAtlas } from '../src/hair-locks/glb.js';
import { lookOf, lookForItem, STRAND_DEFAULTS } from '../src/core/look.js';
import { rigDocument } from '../src/core/rig.js';
import { sampleCurves } from '../src/core/wall.js';
import { hairGlb, hairItem } from '../src/core/export.js';
import { checkItem } from '@vrmxa-core/checker.js';

const sampleDoc = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
function glbParts(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), jl = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl)));
  const bin = bytes.subarray(20 + jl + 8);
  return { json, bin };
}
/** An image of the GLB as RGBA (our PNGs: 8-bit RGBA, filter 0 on every row). */
function image(bytes, name) {
  const { json, bin } = glbParts(bytes);
  const im = json.images.find((i) => i.name.endsWith(name)), bv = json.bufferViews[im.bufferView];
  const png = bin.subarray(bv.byteOffset, bv.byteOffset + bv.byteLength), dv = new DataView(png.buffer, png.byteOffset);
  const width = dv.getUint32(16), height = dv.getUint32(20);
  let at = 8; const idat = [];
  while (at < png.length) { const len = dv.getUint32(at), type = new TextDecoder().decode(png.subarray(at + 4, at + 8)); if (type === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + len)); at += 12 + len; }
  const raw = inflateSync(Buffer.concat(idat)), rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) rgba.set(raw.subarray(y * (width * 4 + 1) + 1, (y + 1) * (width * 4 + 1)), y * width * 4);
  return { width, height, rgba, px: (x, y) => [0, 1, 2].map((c) => rgba[(y * width + x) * 4 + c]) };
}
const withStrands = (doc, lines = 5, depth = 0.25) => { doc.look = { ...doc.look, strandLines: lines, strandDepth: depth }; return doc; };

describe('strand lines', () => {
  it('lay lines across a band, the same every time, with its middle plain', () => {
    const f = strandColumns(32, { lines: 5, depth: 0.25 });
    expect(f).toEqual(strandColumns(32, { lines: 5, depth: 0.25 }));
    expect(f[15]).toBe(1);
    expect(f[16]).toBe(1);
    expect(Math.min(...f)).toBeGreaterThanOrEqual(0.75 - 1e-9);
    expect(Math.min(...f)).toBeLessThan(0.86);
    // five dips
    let dips = 0;
    for (let x = 1; x < 31; x++) if (f[x] < f[x - 1] && f[x] <= f[x + 1] && f[x] < 0.97) dips++;
    expect(dips).toBeGreaterThanOrEqual(4);
    expect(strandColumns(8, { lines: 0, depth: 0.25 })).toEqual(new Array(8).fill(1));
  });

  it('are in the look only when there is a line or more', () => {
    const doc = sampleDoc();
    doc.look = { shine: 0.5, rim: 0.5 };
    expect(lookOf(doc).strandLines).toBeUndefined();
    expect(lookForItem(doc).strands).toBeUndefined();
    doc.look.strandLines = 0;
    expect(lookOf(doc).strandLines).toBeUndefined();
    doc.look.strandLines = 7;
    expect(lookOf(doc)).toMatchObject({ strandLines: 7, strandDepth: STRAND_DEFAULTS.strandDepth });
    expect(lookForItem(doc).strands).toEqual({ lines: 7, depth: STRAND_DEFAULTS.strandDepth });
  });

  it('leave the item as it was when off', () => {
    const look = { shine: 0.5, rim: 0.5, outline: 0.0008, outlineTone: 0.1 };
    const a = hairGlb({ ...sampleDoc(), look }).glb;
    const doc = sampleDoc(); doc.look = { ...look, strandLines: 0 };
    expect(hairGlb(doc).glb).toEqual(a);
  });

  it('darken columns of the colour texture, and of the shade texture, by the same share', () => {
    const doc = withStrands(sampleDoc());
    doc.groups[0].shade = '#405060';
    const { glb } = hairGlb(doc);
    const col = image(glb, '_colors'), shade = image(glb, '_shade');
    expect(col.width).toBe(32 * doc.groups.filter((g) => doc.tubes.some((u) => u.group === g.id) || doc.walls.some((w) => doc.curves.find((c) => c.id === w.a)?.group === g.id) || doc.ribbons.some((r) => r.group === g.id) || (doc.crowns || []).some((k) => k.group === g.id)).length || col.width);
    const y = 40, row = Array.from({ length: 32 }, (_, x) => col.px(x, y)[0]);
    const plain = row[16];
    expect(Math.min(...row)).toBeLessThan(plain * 0.86);
    const xd = row.indexOf(Math.min(...row));
    const s = shade.px(xd, y)[0] / shade.px(16, y)[0], c = col.px(xd, y)[0] / col.px(16, y)[0];
    expect(s).toBeCloseTo(c, 1);
  });

  it('fold a profile lock\'s U round its ring, so its seam crosses no lines', () => {
    const doc = newDocument();
    const c = addCurve(doc, Array.from({ length: 4 }, (_, i) => [0.05, 0.15 - 0.05 * i, 0.09]));
    addTube(doc, c.id, { samples: sampleCurves(doc), profile: 'Circle' }); // eight points round: neighbours 1/8 apart, folded 1/4
    const span = (d) => {
      const g = rigDocument(d).groups[0].mesh, u = (i) => g.uvs[i * 2], v = (i) => g.uvs[i * 2 + 1];
      const tipV = Math.max(...Array.from({ length: g.vertexCount }, (_, i) => v(i)));
      let most = 0;
      for (let t = 0; t < g.indices.length; t += 3) {
        const tri = [g.indices[t], g.indices[t + 1], g.indices[t + 2]];
        if (tri.some((i) => v(i) >= tipV - 1e-9)) continue; // the tip, welded to a point: its fan meets there, as the lines do
        const [a, b, e] = tri.map(u); most = Math.max(most, Math.abs(a - b), Math.abs(b - e), Math.abs(a - e));
      }
      return most;
    };
    expect(span(doc)).toBeCloseTo(7 / 8, 6); // as it was: the seam strip runs back across the band
    expect(span(withStrands(doc))).toBeCloseTo(2 / 8, 6); // folded: no strip wider than its neighbours
  });

  it('are saved, checked, and make an item the reference checker passes', async () => {
    const doc = withStrands(sampleDoc(), 6, 0.3);
    expect(validateDocument(doc).ok).toBe(true);
    const { bytes } = await hairItem(doc, { meta: { authors: ['Hair Editor tests'], licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' }, name: 'Strands' });
    expect((await checkItem(bytes)).filter((p) => p.severity === 'error')).toEqual([]);
    doc.look.strandLines = 2.5;
    expect(validateDocument(doc).errors.map((e) => e.path).join()).toMatch(/look\.strandLines/);
    doc.look.strandLines = 13;
    expect(validateDocument(doc).ok).toBe(false);
  });

  it('keep the crown and the scalp cover plain: they sample the band\'s middle', () => {
    const atlas = colorAtlas([{ color: { root: [0.5, 0.4, 0.3], tip: [0.8, 0.6, 0.4] } }], { band: 32, lines: { lines: 12, depth: 0.6 } });
    const [x] = atlas.uv(0, 0.5, 0);
    const at = x * atlas.width - 0.5; // the texel position sampled
    for (const k of [Math.floor(at), Math.ceil(at)]) expect(atlas.cols[k]).toBe(1);
    const shade = shadeAtlas([{ color: {}, shade: [0.3, 0.3, 0.4] }], atlas, [1, 1, 1]);
    expect(shade.width).toBe(32);
  });
});
