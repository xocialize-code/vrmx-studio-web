// The hair's look in the item (gap plan B12, src/core/look.js): a highlight (MToon's matcap) and a rim light, set per
// group in grey through a rim mask, written by writeHairGlb when the document has a look and not otherwise.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, parseDocument, serializeDocument, validateDocument } from '../src/core/document.js';
import { LOOK_DEFAULTS, OUTLINE_DEFAULTS, lookOf, highlightOf, matcapPixels, lookMtoon, lookForItem } from '../src/core/look.js';
import { addScalp } from '../src/core/document.js';
import { scalpField } from '../src/core/scalp.js';
import { writeHairGlb, bandAtlas } from '../src/hair-locks/glb.js';
import { hairGlb } from '../src/core/export.js';
import { rigDocument } from '../src/core/rig.js';
import { createEditor } from '../src/editor.js';

const sampleDoc = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
// the JSON chunk of a .glb
function glbJson(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + dv.getUint32(12, true))));
}
const mtoonOf = (json) => json.materials[0].extensions.VRMC_materials_mtoon;

describe('the hair\'s look in the item', () => {
  it('lifts a group\'s lightness towards white for its highlight, a grey, so black shines mid grey', () => {
    const h = highlightOf('#1f1f1f');
    for (const v of h) expect(v).toBeCloseTo(0.1216 + 0.8784 * 0.45, 3);
    const brown = highlightOf('#6b4a3a'), blonde = highlightOf('#e8d29a');
    expect(brown[0]).toBe(brown[2]); // grey: a recolour in the studio repaints the colour, not this
    expect(blonde[0]).toBeGreaterThan(brown[0]);
    expect(blonde[0]).toBeLessThanOrEqual(1);
  });

  it('draws the band of the matcap where the surface faces a little up, and nothing outside the sphere', () => {
    const { width, height, rgba } = matcapPixels(128);
    expect([width, height]).toEqual([128, 128]);
    const at = (x, y) => rgba[(y * 128 + x) * 4];
    const up = (y) => 1 - (2 * (y + 0.5)) / 128; // row → how far up the surface faces
    const bandRow = Math.round(((1 - 0.5) * 128) / 2 - 0.5); // up = 0.5
    let best = 0;
    for (let y = bandRow - 4; y <= bandRow + 4; y++) best = Math.max(best, at(64, y));
    expect(best).toBeGreaterThan(200); // bright in the middle of the band
    expect(at(64, 64)).toBe(0); // facing the view: no band
    expect(at(64, 120)).toBe(0); // facing down
    expect(at(2, 2)).toBe(0); // outside the sphere
    expect(up(bandRow)).toBeCloseTo(0.5, 1);
    for (let i = 3; i < rgba.length; i += 4) expect(rgba[i]).toBe(255);
  });

  it('lays the rim mask out as the colour atlas, and leaves a scalp cover\'s group out while the crown keeps it', () => {
    const atlas = bandAtlas([{ id: 'a' }, { id: 'b' }], (g) => (g.id === 'a' ? [1, 0.5, 0] : [0, 0, 1]), (t) => t, { band: 8, height: 64 });
    const px = (x, y) => [...atlas.rgba.subarray((y * atlas.width + x) * 4, (y * atlas.width + x) * 4 + 4)];
    expect(px(3, 0)).toEqual([0, 0, 0, 255]); // scaled along: none at the root here
    expect(px(3, 63)).toEqual([255, 128, 0, 255]); // group a's tip
    expect(px(11, 63)).toEqual([0, 0, 255, 255]); // group b's tip
    // the editor's own: no fade along (a crown sits at the root of the texture, as the cover does), the cover's group black
    const doc = sampleDoc();
    const { group: cover } = addScalp(doc, scalpField({ rows: 18, cols: 36, r: new Float32Array(18 * 36).fill(0.09) }, [0, 0.08, 0.01]));
    doc.look = { ...LOOK_DEFAULTS };
    const look = lookForItem(doc);
    expect(look.along).toBeUndefined();
    expect(look.rimOf(cover)).toEqual([0, 0, 0]);
    const crown = doc.groups.find((g) => /^Crown/.test(g.name));
    expect(look.rimOf(crown)[0]).toBeGreaterThan(0.4);
  });

  it('reads a document\'s look, kept in range, and has none in a document from before', () => {
    expect(lookOf({})).toBeNull();
    expect(lookOf({ look: null })).toBeNull();
    expect(lookOf({ look: {} })).toEqual(LOOK_DEFAULTS);
    expect(lookOf({ look: { shine: 3, rim: -1 } })).toEqual({ shine: 1, rim: 0 });
    expect(newDocument().look).toEqual({ ...LOOK_DEFAULTS, ...OUTLINE_DEFAULTS }); // a new hairstyle starts with it, outline too (B22)
    expect(sampleDoc().look).toBeUndefined(); // the shipped sample was saved before
  });

  it('keeps the look through saving and refuses one out of range', () => {
    const doc = newDocument();
    doc.look = { shine: 0.3, rim: 0.8 };
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.look).toEqual({ shine: 0.3, rim: 0.8 });
    doc.look.shine = 2;
    expect(validateDocument(doc).ok).toBe(false);
    doc.look = 'bright';
    expect(validateDocument(doc).ok).toBe(false);
    delete doc.look;
    expect(validateDocument(doc).ok).toBe(true);
  });

  it('writes an item without a look exactly as before, and one with it carrying the matcap, rim mask and MToon fields', () => {
    const doc = sampleDoc();
    const hair = rigDocument(doc);
    const before = writeHairGlb(hair, { name: 'Hair' });
    expect(writeHairGlb(hair, { name: 'Hair', look: null })).toEqual(before);
    const plain = glbJson(before);
    expect(plain.images).toHaveLength(1);
    expect(mtoonOf(plain).matcapTexture).toBeUndefined();

    doc.look = { shine: 0.6, rim: 0.4 };
    const json = glbJson(writeHairGlb(rigDocument(doc), { name: 'Hair', look: lookForItem(doc) }));
    expect(json.images.map((i) => i.name)).toEqual(['Hair_colors', 'Hair_rim', 'Hair_matcap']);
    expect(json.textures).toHaveLength(3);
    const mt = mtoonOf(json);
    expect(mt.rimMultiplyTexture).toEqual({ index: 1 });
    expect(mt.matcapTexture).toEqual({ index: 2 });
    expect(mt.shadeMultiplyTexture).toEqual({ index: 0 });
    for (const [k, v] of Object.entries(lookMtoon({ shine: 0.6, rim: 0.4 }))) expect(mt[k]).toEqual(v);
    for (const i of json.images) expect(json.bufferViews[i.bufferView].byteLength).toBeGreaterThan(0);
  });

  it('exports through hairGlb with the document\'s own look, or without one', () => {
    const doc = sampleDoc();
    expect(mtoonOf(glbJson(hairGlb(doc).glb)).matcapTexture).toBeUndefined();
    doc.look = { ...LOOK_DEFAULTS };
    expect(mtoonOf(glbJson(hairGlb(doc).glb)).matcapFactor).toEqual([0.5, 0.5, 0.5]);
  });

  it('sets the look live in the editor, as one undo step, and takes it away', () => {
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(sampleDoc()));
    expect(ed.document.look).toBeUndefined();
    ed.setLook({}, 'Highlight and rim');
    expect(ed.document.look).toEqual(LOOK_DEFAULTS);
    ed.setLook({ shine: 0.8 });
    ed.setLook({ shine: 0.9 });
    ed.commitProps('Highlight');
    expect(ed.document.look.shine).toBe(0.9);
    ed.undo();
    expect(ed.document.look.shine).toBe(LOOK_DEFAULTS.shine);
    ed.setLook(false, 'No highlight or rim');
    expect(ed.document.look).toBeUndefined();
    ed.undo();
    expect(ed.document.look).toEqual(LOOK_DEFAULTS);
  });
});
