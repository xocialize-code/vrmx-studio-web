// The outline (gap plan B22, src/core/look.js): MToon's own outline in the item, as wide as Spec's line, a darker shade
// of each group's lit colour; in a new hairstyle, never added to one saved before it.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, parseDocument, serializeDocument, validateDocument } from '../src/core/document.js';
import { LOOK_DEFAULTS, OUTLINE_DEFAULTS, lookOf, lookMtoon } from '../src/core/look.js';
import { hairGlb } from '../src/core/export.js';
import { createEditor } from '../src/editor.js';

const sampleDoc = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
function glbJson(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + dv.getUint32(12, true))));
}
const mtoonOf = (doc) => glbJson(hairGlb(doc).glb).materials[0].extensions.VRMC_materials_mtoon;
const OUTLINE_KEYS = ['outlineWidthMode', 'outlineWidthFactor', 'outlineColorFactor', 'outlineLightingMixFactor', 'outlineWidthMultiplyTexture'];

describe('the outline', () => {
  it('is there only when the look has one wider than nothing, its tone filled in', () => {
    expect(lookOf({ look: { shine: 0.4, rim: 0.3 } })).toEqual({ shine: 0.4, rim: 0.3 }); // saved before B22
    expect(lookOf({ look: { outline: 0 } })).toEqual(LOOK_DEFAULTS);
    expect(lookOf({ look: { outline: 0.001 } })).toEqual({ ...LOOK_DEFAULTS, outline: 0.001, outlineTone: OUTLINE_DEFAULTS.outlineTone });
    expect(lookOf({ look: { outline: 0.05, outlineTone: 2 } })).toMatchObject({ outline: 0.003, outlineTone: 0.5 }); // kept in range
  });

  it('writes MToon\'s outline in world units, the line made from the lit colour', () => {
    expect(OUTLINE_KEYS.some((k) => k in lookMtoon({ shine: 0.5, rim: 0.5 }))).toBe(false);
    expect(lookMtoon({ shine: 0.5, rim: 0.5, outline: 0.0008, outlineTone: 0.1 })).toMatchObject({
      outlineWidthMode: 'worldCoordinates', outlineWidthFactor: 0.0008, outlineColorFactor: [0.1, 0.1, 0.1], outlineLightingMixFactor: 1,
    });
  });

  it('is in a new hairstyle\'s item, as wide as Spec\'s own line, and in no item saved before it', () => {
    const fresh = newDocument();
    expect(fresh.look).toMatchObject({ outline: 0.0008, outlineTone: 0.1 });
    // the sample (no look), and the sample with a look from before B22: no outline
    const sample = sampleDoc();
    expect(OUTLINE_KEYS.some((k) => k in mtoonOf(sample))).toBe(false);
    sample.look = { shine: 0.8, rim: 0.5 };
    const before = mtoonOf(sample);
    expect(OUTLINE_KEYS.some((k) => k in before)).toBe(false);
    // with an outline: its fields, and the textures where they were
    sample.look = { ...sample.look, ...OUTLINE_DEFAULTS };
    const withIt = mtoonOf(sample);
    expect(withIt).toMatchObject({ outlineWidthMode: 'worldCoordinates', outlineWidthFactor: 0.0008, outlineColorFactor: [0.1, 0.1, 0.1], outlineLightingMixFactor: 1 });
    expect('outlineWidthMultiplyTexture' in withIt).toBe(false);
    for (const k of ['shadeMultiplyTexture', 'rimMultiplyTexture', 'matcapTexture']) expect(withIt[k]).toEqual(before[k]);
  });

  it('is checked and saved', () => {
    const doc = newDocument();
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.look).toEqual(doc.look);
    doc.look.outline = 0.01;
    doc.look.outlineTone = 0.6;
    expect(validateDocument(doc).errors.map((e) => e.path).sort()).toEqual(['look.outline', 'look.outlineTone']);
  });

  it('isn\'t added to an old hairstyle by changing its highlight; turned on and off as undo steps', () => {
    const doc = sampleDoc();
    doc.look = { shine: 0.8, rim: 0.5 };
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    ed.setLook({ shine: 0.6 }, 'Highlight');
    expect('outline' in ed.document.look).toBe(false);
    ed.setLook({ ...OUTLINE_DEFAULTS }, 'Outline');
    expect(lookOf(ed.document).outline).toBe(0.0008);
    ed.setLook({ outline: 0.0015 });
    ed.commitProps('Outline width');
    ed.setLook({ outline: 0 }, 'No outline');
    expect(lookOf(ed.document).outline).toBeUndefined();
    ed.undo();
    expect(ed.document.look.outline).toBe(0.0015);
    ed.undo();
    ed.undo();
    expect('outline' in ed.document.look).toBe(false);
  });
});
