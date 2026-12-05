// The shadow line (gap plan B23, src/core/look.js): where the shade starts and how hard its edge is, MToon's shading
// shift and toony, written only when the look sets them; MToon's own 0 and 0.9 otherwise.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, parseDocument, serializeDocument, validateDocument } from '../src/core/document.js';
import { LOOK_DEFAULTS, SHADE_DEFAULTS, lookOf, lookMtoon } from '../src/core/look.js';
import { hairGlb } from '../src/core/export.js';
import { createEditor } from '../src/editor.js';

const sampleDoc = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
function glbJson(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + dv.getUint32(12, true))));
}
const mtoonOf = (doc) => glbJson(hairGlb(doc).glb).materials[0].extensions.VRMC_materials_mtoon;
const SHADING_KEYS = ['shadingShiftFactor', 'shadingToonyFactor', 'shadingShiftTexture'];

describe('the shadow line', () => {
  it('is in the look only when it sets one, the other value filled in and both kept in range', () => {
    expect(lookOf({ look: { shine: 0.4, rim: 0.3 } })).toEqual({ shine: 0.4, rim: 0.3 });
    expect(lookOf({ look: { shadeShift: 0 } })).toEqual({ ...LOOK_DEFAULTS, ...SHADE_DEFAULTS }); // 0 is a shift
    expect(lookOf({ look: { shadeToony: 0.95 } })).toEqual({ ...LOOK_DEFAULTS, shadeShift: 0, shadeToony: 0.95 });
    expect(lookOf({ look: { shadeShift: -3, shadeToony: 1 } })).toMatchObject({ shadeShift: -1, shadeToony: 0.98 }); // toony 1 would divide by 0
    expect(SHADE_DEFAULTS).toEqual({ shadeShift: 0, shadeToony: 0.9 }); // MToon's own
  });

  it('writes MToon\'s shading shift and toony, and nothing without it', () => {
    expect(SHADING_KEYS.some((k) => k in lookMtoon({ shine: 0.5, rim: 0.5 }))).toBe(false);
    expect(lookMtoon({ shine: 0.5, rim: 0.5, shadeShift: -0.05, shadeToony: 0.95 })).toMatchObject({ shadingShiftFactor: -0.05, shadingToonyFactor: 0.95 });
  });

  it('isn\'t in a new hairstyle\'s look or item, and goes into one that sets it beside the outline, the textures where they were', () => {
    expect(Object.keys(newDocument().look).some((k) => k.startsWith('shade'))).toBe(false);
    const sample = sampleDoc();
    expect(SHADING_KEYS.some((k) => k in mtoonOf(sample))).toBe(false); // no look
    sample.look = { ...newDocument().look }; // a new hairstyle's look on the sample's locks: no shadow line written
    const before = mtoonOf(sample);
    expect(SHADING_KEYS.some((k) => k in before)).toBe(false);
    sample.look.shadeShift = -0.2;
    const withIt = mtoonOf(sample);
    expect(withIt).toMatchObject({ shadingShiftFactor: -0.2, shadingToonyFactor: 0.9, outlineWidthFactor: 0.0008 });
    expect('shadingShiftTexture' in withIt).toBe(false);
    for (const k of ['shadeMultiplyTexture', 'rimMultiplyTexture', 'matcapTexture', 'shadeColorFactor']) expect(withIt[k]).toEqual(before[k]);
  });

  it('is checked and saved, negative shifts included', () => {
    const doc = newDocument();
    doc.look.shadeShift = -0.3;
    doc.look.shadeToony = 0.98;
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.look).toEqual(doc.look);
    doc.look.shadeShift = -1.5;
    doc.look.shadeToony = 0.99;
    expect(validateDocument(doc).errors.map((e) => e.path).sort()).toEqual(['look.shadeShift', 'look.shadeToony']);
  });

  it('isn\'t added by changing the highlight; set and reset as undo steps', () => {
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(newDocument()));
    ed.setLook({ shine: 0.6 }, 'Highlight');
    expect('shadeShift' in ed.document.look).toBe(false);
    ed.setLook({ shadeShift: -0.1, shadeToony: 0.9 });
    ed.setLook({ shadeShift: -0.15, shadeToony: 0.9 });
    ed.commitProps('Shade reach');
    expect(lookOf(ed.document)).toMatchObject({ shadeShift: -0.15, shadeToony: 0.9 });
    ed.setLook({ shadeToony: 0.95, shadeShift: -0.15 });
    ed.commitProps('Shadow edge');
    ed.undo();
    expect(ed.document.look.shadeToony).toBe(0.9);
    ed.undo();
    expect('shadeShift' in ed.document.look).toBe(false);
  });
});
