// Root and shade colours per group (gap plan B6, PRD H2-10): a group's root colour and shade colour of its own, written
// into the item's colour texture and a shade texture of its own; without them the item is written as before.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, parseDocument, serializeDocument, validateDocument, bakeMirror, addScalp, addCurve, addTube, hairColours } from '../src/core/document.js';
import { scalpField } from '../src/core/scalp.js';
import { sampleCurves } from '../src/core/wall.js';
import { colorAtlas, shadeAtlas, SHADE_FACTOR } from '../src/hair-locks/glb.js';
import { colorRamp, shadeOf, rootHexOf, shadeHexOf, rigDocument } from '../src/core/rig.js';
import { hairGlb } from '../src/core/export.js';
import { createEditor } from '../src/editor.js';

const sampleDoc = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
function glbJson(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + dv.getUint32(12, true))));
}
const mtoonOf = (json) => json.materials[0].extensions.VRMC_materials_mtoon;
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const px = (img, x, y) => [0, 1, 2].map((c) => img.rgba[(y * img.width + x) * 4 + c] / 255);

describe('root and shade colours', () => {
  it('work out a root and a shade from the colour, or take the group\'s own', () => {
    expect(colorRamp('#ff8040').root).toEqual([0.8, (0x80 / 255) * 0.8, (0x40 / 255) * 0.8]);
    expect(colorRamp('#ff8040', '#102030').root).toEqual([0x10 / 255, 0x20 / 255, 0x30 / 255]);
    expect(rootHexOf({ color: '#ffffff' })).toBe('#cccccc');
    expect(rootHexOf({ color: '#ffffff', root: '#123456' })).toBe('#123456');
    expect(shadeOf({ color: '#ffffff' })).toBeNull();
    expect(shadeOf({ color: '#ffffff', shade: '#ff0000' })).toEqual([1, 0, 0]);
    // MToon's default shade on white: linear 0.68 / 0.64 / 0.72, in sRGB
    expect(shadeHexOf({ color: '#ffffff' })).toBe('#d7d1dd');
    expect(shadeHexOf({ color: '#ffffff', shade: '#334455' })).toBe('#334455');
  });

  it('paint the shade texture: the group\'s own shade darkened to the root as its colour is, the rest as MToon shaded them', () => {
    const groups = [
      { color: { root: [0.2, 0.15, 0.1], tip: [0.9, 0.8, 0.6] }, shade: [0.5, 0.45, 0.6] }, // dark roots on blonde, own shade
      { color: { root: [0.3, 0.3, 0.3], tip: [0.6, 0.5, 0.4] } }, // no shade of its own
    ];
    const atlas = colorAtlas(groups), S = shadeAtlas(groups, atlas, SHADE_FACTOR);
    expect([S.width, S.height]).toEqual([atlas.width, atlas.height]);
    const top = atlas.height - 1;
    // the own shade at the tip, as chosen
    px(S, 0, top).forEach((v, c) => expect(v).toBeCloseTo(groups[0].shade[c], 2));
    // at the root, darker by the colour's own root-to-tip luminance
    expect(L(px(S, 0, 0)) / L(px(S, 0, top))).toBeCloseTo(L(px(atlas, 0, 0)) / L(px(atlas, 0, top)), 1);
    expect(L(px(S, 0, 0))).toBeLessThan(L(px(atlas, 0, 0))); // the shaded root no lighter than the lit root here
    // the other group: its colour times the factor in linear light, as MToon multiplies, to within a step of the PNG
    for (const y of [0, 20, top]) {
      const base = px(atlas, 8, y), shade = px(S, 8, y);
      shade.forEach((v, c) => expect(Math.abs(lin(v) - lin(base[c]) * SHADE_FACTOR[c])).toBeLessThan(0.004));
    }
  });

  it('write the item as before without them, and a shade texture of its own with one', () => {
    const doc = sampleDoc();
    const plain = glbJson(hairGlb(doc).glb);
    expect(mtoonOf(plain).shadeColorFactor).toEqual([...SHADE_FACTOR]);
    expect(mtoonOf(plain).shadeMultiplyTexture).toEqual({ index: 0 });
    expect(plain.images.some((i) => i.name.endsWith('_shade'))).toBe(false);
    doc.groups[1].shade = '#2a3048';
    doc.groups[0].root = '#201810';
    const own = glbJson(hairGlb(doc).glb);
    const m = mtoonOf(own);
    expect(m.shadeColorFactor).toEqual([1, 1, 1]);
    const t = own.textures[m.shadeMultiplyTexture.index];
    expect(own.images[t.source].name).toMatch(/_shade$/);
    expect(m.shadeMultiplyTexture.index).toBe(own.textures.length - 1);
    // with the look, its images keep their places and the shade comes after them
    doc.look = {};
    const looked = mtoonOf(glbJson(hairGlb(doc).glb));
    expect([looked.rimMultiplyTexture.index, looked.matcapTexture.index, looked.shadeMultiplyTexture.index]).toEqual([1, 2, 3]);
    // the root reaches the rig's colour ramp
    const hair = rigDocument(doc);
    expect(hair.groups.find((g) => g.id === doc.groups[0].id).color.root).toEqual([0x20 / 255, 0x18 / 255, 0x10 / 255]);
  });

  it('are checked, saved, and kept by a baked mirror, a cover and a curtain\'s group', () => {
    const doc = newDocument();
    const c = addCurve(doc, [[0.05, 0.16, 0.09], [0.06, 0.11, 0.1], [0.07, 0.06, 0.1]]);
    addTube(doc, c.id, { samples: sampleCurves(doc) });
    const g = doc.groups[0];
    g.root = '#101010'; g.shade = '#203040';
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.groups[0]).toMatchObject({ root: '#101010', shade: '#203040' });
    expect(hairColours(doc)).toEqual({ color: g.color, root: '#101010', shade: '#203040' });
    const m = bakeMirror(doc, g.id);
    expect(m).toMatchObject({ color: g.color, root: '#101010', shade: '#203040' });
    const { group: cover } = addScalp(doc, scalpField({ rows: 18, cols: 36, r: new Float32Array(18 * 36).fill(0.09) }, [0, 0.08, 0.01]));
    expect(cover).toMatchObject({ color: g.color, root: '#101010', shade: '#203040' }); // the cover sits at the roots
    g.root = 'black';
    expect(validateDocument(doc).errors.map((e) => e.path)).toEqual(['groups[0].root']);
    delete g.root; delete g.shade;
    expect(hairColours(doc)).toEqual({ color: g.color });
  });

  it('set live in the editor, taken away again, each as an undo step', () => {
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(sampleDoc()));
    const id = ed.document.groups[0].id;
    ed.setGroupColour(id, 'shade', '#112233');
    ed.setGroupColour(id, 'shade', '#223344');
    ed.commitProps('Colour');
    expect(ed.document.groups[0].shade).toBe('#223344');
    ed.setGroupColour(id, 'shade', null, 'Shade from the colour');
    expect('shade' in ed.document.groups[0]).toBe(false);
    ed.undo();
    expect(ed.document.groups[0].shade).toBe('#223344');
    ed.undo();
    expect('shade' in ed.document.groups[0]).toBe(false);
    ed.setGroupColour(id, 'color', '#000000', 'x'); // only root and shade
    expect(ed.document.groups[0].color).not.toBe('#000000');
  });

  it('are absent from the shipped sample (saved before them)', () => {
    expect(sampleDoc().groups.some((g) => g.root || g.shade)).toBe(false);
  });
});
