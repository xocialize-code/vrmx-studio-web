// The hair's spring settings (gap plan B8, src/core/springs.js): stiffness, gravity and drag, hairstyle-wide, in every
// spring joint of the item; a hairstyle without them written as before.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, parseDocument, serializeDocument, validateDocument } from '../src/core/document.js';
import { springsOf, springValues, SPRING_LIMITS } from '../src/core/springs.js';
import { hairGlb } from '../src/core/export.js';
import { SPRING_DEFAULTS } from '../src/hair-locks/index.js';
import { createEditor } from '../src/editor.js';

const sampleDoc = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
function glbJson(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + dv.getUint32(12, true))));
}
const jointsOf = (bytes) => glbJson(bytes).extensions.VRMC_springBone.springs.flatMap((s) => s.joints);

describe('the hair\'s spring settings', () => {
  it('are what the document sets, kept in range, hair-locks\' defaults for the rest', () => {
    expect(springsOf({})).toEqual({});
    expect(springsOf({ springs: { stiffness: 9, gravityPower: -1, dragForce: '0.5', other: 1 } })).toEqual({ stiffness: 4, gravityPower: 0 });
    expect(springValues({})).toEqual({ stiffness: SPRING_DEFAULTS.stiffness, gravityPower: SPRING_DEFAULTS.gravityPower, dragForce: SPRING_DEFAULTS.dragForce });
    expect(springValues({ springs: { dragForce: 0.7 } })).toEqual({ stiffness: 0.6, gravityPower: 0, dragForce: 0.7 });
    expect(SPRING_LIMITS).toEqual({ stiffness: [0, 4], gravityPower: [0, 2], dragForce: [0, 1] }); // hair-locks' ranges
  });

  it('aren\'t in a new hairstyle, and an item without them is written as before', () => {
    expect('springs' in newDocument()).toBe(false);
    const doc = sampleDoc(), before = hairGlb(doc).glb;
    doc.springs = { ...springValues({}) }; // the defaults written out: the same bytes
    expect(hairGlb(doc).glb).toEqual(before);
    doc.springs = {};
    expect(hairGlb(doc).glb).toEqual(before);
  });

  it('go into every moving joint of the item, each joint\'s hit radius and gravity direction its own', () => {
    const doc = sampleDoc(), plain = jointsOf(hairGlb(doc).glb);
    doc.springs = { stiffness: 1.2, gravityPower: 0.3, dragForce: 0.6 };
    const set = jointsOf(hairGlb(doc).glb);
    expect(set.length).toBe(plain.length);
    const moving = set.filter((j) => 'stiffness' in j);
    expect(moving.length).toBeGreaterThan(20);
    for (const j of moving) expect(j).toMatchObject({ stiffness: 1.2, gravityPower: 0.3, dragForce: 0.6 });
    set.forEach((j, i) => { expect(j.hitRadius).toBe(plain[i].hitRadius); expect(j.gravityDir).toEqual(plain[i].gravityDir); expect(j.node).toBe(plain[i].node); });
    // settings given to the export win over the document's
    expect(jointsOf(hairGlb(doc, { settings: { stiffness: 2 } }).glb).filter((j) => 'stiffness' in j).every((j) => j.stiffness === 2 && j.dragForce === 0.6)).toBe(true);
  });

  it('are checked and saved', () => {
    const doc = newDocument();
    doc.springs = { stiffness: 1.5, gravityPower: 0.2 };
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.springs).toEqual({ stiffness: 1.5, gravityPower: 0.2 });
    doc.springs = { stiffness: 5, dragForce: 1.5, gravityPower: 'x' };
    expect(validateDocument(doc).errors.map((e) => e.path).sort()).toEqual(['springs.dragForce', 'springs.gravityPower', 'springs.stiffness']);
    doc.springs = [1];
    expect(validateDocument(doc).errors.map((e) => e.path)).toEqual(['springs']);
  });

  it('are set as undo steps, and taken out back to the defaults', () => {
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(newDocument()));
    ed.setSprings({ stiffness: 0.9 });
    ed.setSprings({ stiffness: 1.1 });
    ed.commitProps('Spring stiffness');
    expect(springValues(ed.document).stiffness).toBe(1.1);
    ed.setSprings({ gravityPower: 0.25 }, 'Spring gravity');
    ed.setSprings(false, 'Default springs');
    expect('springs' in ed.document).toBe(false);
    ed.undo();
    expect(ed.document.springs).toEqual({ stiffness: 1.1, gravityPower: 0.25 });
    ed.undo(); ed.undo();
    expect('springs' in ed.document).toBe(false);
  });
});
