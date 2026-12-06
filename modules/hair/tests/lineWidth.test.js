// The line's thickness (PRD H2-27, look.outlineTip and group.line): MToon's outlineWidthMultiplyTexture, laid out as the
// colour atlas is, thinning the outline towards each lock's tip and for whole groups; written only when it thins
// something, after every other texture.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import path from 'node:path';
import { parseDocument, validateDocument, newDocument, bakeMirror, serializeDocument } from '../src/core/document.js';
import { lookOf, lineAlong, groupLine, LINE_TAPER, OUTLINE_DEFAULTS } from '../src/core/look.js';
import { rigDocument } from '../src/core/rig.js';
import { hairGlb, hairItem } from '../src/core/export.js';
import { checkItem } from '@vrmxa-core/checker.js';

const sampleDoc = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
/** The sample with a new hairstyle's look (the outline on) and `more` on top. */
const lined = (more = {}) => { const d = sampleDoc(); d.look = { ...newDocument().look, ...more }; return d; };
function glbParts(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), jl = dv.getUint32(12, true);
  return { json: JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl))), bin: bytes.subarray(20 + jl + 8) };
}
/** An image of the GLB by its texture index, as RGBA (our PNGs: 8-bit RGBA, filter 0 on every row). */
function textureImage(bytes, index) {
  const { json, bin } = glbParts(bytes);
  const im = json.images[json.textures[index].source], bv = json.bufferViews[im.bufferView];
  const png = bin.subarray(bv.byteOffset, bv.byteOffset + bv.byteLength), dv = new DataView(png.buffer, png.byteOffset);
  const width = dv.getUint32(16), height = dv.getUint32(20);
  let at = 8; const idat = [];
  while (at < png.length) { const len = dv.getUint32(at), type = new TextDecoder().decode(png.subarray(at + 4, at + 8)); if (type === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + len)); at += 12 + len; }
  const raw = inflateSync(Buffer.concat(idat)), rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) rgba.set(raw.subarray(y * (width * 4 + 1) + 1, (y + 1) * (width * 4 + 1)), y * width * 4);
  return { name: im.name, width, height, g: (x, y) => rgba[(y * width + x) * 4 + 1] };
}
const mtoonOf = (bytes) => glbParts(bytes).json.materials[0].extensions.VRMC_materials_mtoon;

describe('the line\'s thickness', () => {
  it('is in the look only with the outline on and thinner at the tip than the root', () => {
    expect(lookOf({ look: { outline: 0.001, outlineTip: 0.4 } }).outlineTip).toBe(0.4);
    expect('outlineTip' in lookOf({ look: { outline: 0.001, outlineTip: 1 } })).toBe(false);
    expect('outlineTip' in lookOf({ look: { outline: 0, outlineTip: 0.4 } })).toBe(false);
    expect(lookOf({ look: { outline: 0.001, outlineTip: 0.01 } }).outlineTip).toBe(0.1); // kept in range
  });

  it('keeps the full line to 30 % of the way along, then thins straight to the tip', () => {
    const f = lineAlong(0.4);
    expect(f(0)).toBe(1);
    expect(f(LINE_TAPER.from)).toBe(1);
    expect(f(1)).toBeCloseTo(0.4, 9);
    expect(f((1 + LINE_TAPER.from) / 2)).toBeCloseTo(0.7, 9);
    expect(lineAlong()(1)).toBe(1);
    expect(groupLine({})).toBe(1);
    expect(groupLine({ line: 0.1 })).toBe(0.25);
    expect(groupLine({ line: 3 })).toBe(1);
  });

  it('writes a width texture laid out as the colour atlas: each group\'s weight, thinning along the lock', () => {
    const doc = lined({ outlineTip: 0.4 });
    const order = rigDocument(doc).groups.filter((g) => g.mesh.vertexCount > 0).map((g) => g.id);
    expect(order.length).toBeGreaterThan(1);
    doc.groups.find((g) => g.id === order[1]).line = 0.5;
    const { glb } = hairGlb(doc), mt = mtoonOf(glb), { json } = glbParts(glb);
    expect(mt.outlineWidthFactor).toBe(OUTLINE_DEFAULTS.outline); // the widest line, as before
    expect(mt.outlineWidthMultiplyTexture.index).toBe(json.textures.length - 1); // after every other texture
    const im = textureImage(glb, mt.outlineWidthMultiplyTexture.index), band = im.width / order.length;
    expect(im.name).toMatch(/_line$/);
    expect(im.g(0, 0)).toBe(255);
    expect(im.g(0, im.height - 1)).toBe(Math.round(255 * 0.4));
    expect(im.g(band, 0)).toBe(Math.round(255 * 0.5));
    expect(im.g(band, im.height - 1)).toBe(Math.round(255 * 0.5 * 0.4));
    const mid = Math.round(((1 + LINE_TAPER.from) / 2) * (im.height - 1));
    expect(Math.abs(im.g(0, mid) - 255 * lineAlong(0.4)(mid / (im.height - 1)))).toBeLessThanOrEqual(1);
  });

  it('writes nothing new when nothing thins, or without the outline, and keeps the other textures where they were', () => {
    const plain = hairGlb(lined()).glb;
    expect(mtoonOf(plain).outlineWidthMultiplyTexture).toBeUndefined();
    expect(hairGlb(lined({ outlineTip: 1 })).glb).toEqual(plain);
    const off = lined({ outline: 0, outlineTip: 0.4 }), offWeight = lined({ outline: 0 });
    offWeight.groups[0].line = 0.5;
    expect(mtoonOf(hairGlb(off).glb).outlineWidthMultiplyTexture).toBeUndefined();
    expect(mtoonOf(hairGlb(offWeight).glb).outlineWidthMultiplyTexture).toBeUndefined();
    // with a shade texture of its own (B6) too: colour, rim, matcap and shade keep their indices
    const shaded = lined(), shadedThin = lined({ outlineTip: 0.4 });
    for (const d of [shaded, shadedThin]) d.groups[0].shade = '#3a4460';
    const a = mtoonOf(hairGlb(shaded).glb), b = mtoonOf(hairGlb(shadedThin).glb);
    for (const k of ['shadeMultiplyTexture', 'rimMultiplyTexture', 'matcapTexture']) expect(b[k]).toEqual(a[k]);
    expect(b.outlineWidthMultiplyTexture.index).toBe(a.shadeMultiplyTexture.index + 1);
  });

  it('lines up with the colour atlas\'s wider bands when strand lines are on', () => {
    const doc = lined({ outlineTip: 0.4, strandLines: 5, strandDepth: 0.25 });
    const order = rigDocument(doc).groups.filter((g) => g.mesh.vertexCount > 0).map((g) => g.id);
    doc.groups.find((g) => g.id === order[1]).line = 0.5;
    const { glb } = hairGlb(doc), mt = mtoonOf(glb);
    const colour = textureImage(glb, glbParts(glb).json.materials[0].pbrMetallicRoughness.baseColorTexture.index), line = textureImage(glb, mt.outlineWidthMultiplyTexture.index);
    expect(line.width).toBe(colour.width);
    expect(line.width / order.length).toBe(32);
    expect(line.g(31, 0)).toBe(255);
    expect(line.g(32, 0)).toBe(Math.round(255 * 0.5));
  });

  it('survives saving and opening the hairstyle', () => {
    const d = lined({ outlineTip: 0.4 });
    d.groups[0].line = 0.6;
    const back = parseDocument(serializeDocument(d)).document;
    expect(back.look.outlineTip).toBe(0.4);
    expect(back.groups[0].line).toBe(0.6);
  });

  it('checks the values, keeps a group\'s weight in a baked mirror, and makes an item the checker passes', async () => {
    expect(validateDocument(lined({ outlineTip: 0 })).errors.map((e) => e.path)).toEqual(['look.outlineTip']);
    const heavy = lined();
    heavy.groups[0].line = 2; // lighter only
    expect(validateDocument(heavy).errors.map((e) => e.path)).toEqual(['groups[0].line']);
    const d = lined({ outlineTip: 0.4 });
    d.groups[0].line = 0.6;
    expect(validateDocument(d).ok).toBe(true);
    const m = bakeMirror(d, d.groups[0].id);
    expect(m.group?.line ?? d.groups[1].line).toBe(0.6);
    const { bytes } = await hairItem(d, { name: 'Lined', meta: { authors: ['test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' } });
    expect((await checkItem(bytes)).filter((p) => p.severity === 'error')).toEqual([]);
  });
});
