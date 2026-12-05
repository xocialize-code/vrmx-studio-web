// Waves on many profile locks at once (src/core/waves.js): given in one step, each with a seed of its own, set and taken
// off together, as one undo step each. Challenge run 3 waved 58 strands one Add Waves at a time.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addGroup, addTube, addWave, serializeDocument } from '../src/core/document.js';
import { tubesOn } from '../src/core/tips.js';
import { wavesOf, addWaves, setWaves, removeWaves, WAVE_LIMITS } from '../src/core/waves.js';
import { WAVE_DEFAULTS } from '../src/core/tube.js';
import { convertDocument } from '../src/core/convert.js';
import { sampleCurves } from '../src/core/wall.js';
import { createEditor } from '../src/editor.js';

const strand = (x) => Array.from({ length: 5 }, (_, i) => [x, 0.16 - 0.06 * i, 0.09 + 0.004 * i]);
function strands(n = 4) {
  const doc = newDocument(), g = doc.groups[0], other = addGroup(doc, { name: 'Other' });
  const curves = Array.from({ length: n }, (_, i) => addCurve(doc, strand(0.03 + 0.015 * i), { group: g.id }));
  const plain = addCurve(doc, strand(-0.08), { group: other.id }); // a curve with no lock
  const samples = sampleCurves(doc);
  for (const c of curves) addTube(doc, c.id, { samples });
  return { doc, curves, plain };
}
const ids = (cs) => cs.map((c) => c.id);

describe('waves on many locks', () => {
  it('gives waves to the locks without, each Add Waves\' own with a seed of its own, and leaves the waving ones be', () => {
    const { doc, curves } = strands(4);
    const tubes = tubesOn(doc, ids(curves));
    addWave(doc, tubes[1].id);
    tubes[1].wave.seed = 5; tubes[1].wave.amp = 0.02;
    const kept = JSON.stringify(tubes[1].wave);
    expect(wavesOf(tubes)).toMatchObject({ count: 4, waved: 1 });
    expect(addWaves(tubes)).toBe(3);
    expect(JSON.stringify(tubes[1].wave)).toBe(kept);
    for (const u of [tubes[0], tubes[2], tubes[3]]) expect(u.wave).toMatchObject({ amp: u.r[0], freq: WAVE_DEFAULTS.freq, rot: 0, pure: 1 });
    expect(tubes.map((u) => u.wave.seed)).toEqual([6, 5, 7, 8]); // out of step: no two alike
    expect(addWaves(tubes)).toBe(0);
  });

  it('gives locks waved in another step seeds of their own too, past every seed in the hairstyle', () => {
    const { doc, curves } = strands(4);
    const all = tubesOn(doc, ids(curves));
    addWaves(all.slice(0, 2), {}, doc.tubes);
    addWaves(all.slice(2), {}, doc.tubes);
    expect(all.map((u) => u.wave.seed)).toEqual([1, 2, 3, 4]);
  });

  it('takes settings for the new waves, sets the waving locks together within the limits, and takes them off', () => {
    const { doc, curves } = strands(3);
    const tubes = tubesOn(doc, ids(curves));
    addWaves(tubes.slice(0, 2), { amp: 0.01, rot: 90 });
    expect(tubes[0].wave).toMatchObject({ amp: 0.01, rot: 90 });
    expect(setWaves(tubes, { freq: 2.5, pure: 0.6 })).toBe(2);
    expect(tubes[2].wave ?? null).toBe(null); // no waves given by setting them
    expect(wavesOf(tubes)).toMatchObject({ waved: 2, freq: { min: 2.5, max: 2.5 }, pure: { mean: 0.6 } });
    // the rest given waves to match the first waving lock's, not a mean of mixed settings
    tubes[1].wave.rot = 0;
    expect(wavesOf(tubes).first).toEqual({ amp: 0.01, freq: 2.5, rot: 90, pure: 0.6 });
    addWaves(tubes, wavesOf(tubes).first);
    expect(tubes[2].wave).toMatchObject({ amp: 0.01, freq: 2.5, rot: 90, pure: 0.6 });
    removeWaves([tubes[2]]);
    setWaves(tubes, { amp: 1, freq: 0, rot: 400 });
    expect(tubes[0].wave).toMatchObject({ amp: WAVE_LIMITS.amp[1], freq: WAVE_LIMITS.freq[0], rot: 180 });
    expect(setWaves(tubes, { rot: 180 })).toBe(0); // nothing changed
    expect(removeWaves(tubes)).toBe(2);
    expect(wavesOf(tubes)).toMatchObject({ waved: 0, amp: null });
  });

  it('changes the converted hair, and taking the waves off gives back exactly what was there', () => {
    const { doc, curves } = strands(3);
    const before = convertDocument(doc);
    addWaves(tubesOn(doc, [curves[0].id]), { amp: 0.01 });
    const after = convertDocument(doc);
    expect(JSON.stringify(after)).not.toBe(JSON.stringify(before));
    removeWaves(doc.tubes);
    expect(JSON.stringify(convertDocument(doc))).toBe(JSON.stringify(before));
  });
});

describe('the editor', () => {
  it('adds, sets and removes waves on the selected locks, one undo step each, and undo puts the text back', () => {
    const { doc, curves, plain } = strands(4);
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const sel = [...ids(curves), plain.id];
    const t0 = ed.saveText();
    expect(ed.addLockWaves(sel.slice(0, 2))).toBe(2);
    expect(ed.addLockWaves(sel)).toBe(2);
    expect(new Set(ed.document.tubes.map((u) => u.wave.seed)).size).toBe(4); // two steps, no seed twice
    expect(ed.ui.undoName).toBe('Add waves to 2 locks');
    ed.undo(); ed.undo();
    expect(ed.saveText()).toBe(t0);
    expect(ed.addLockWaves(sel)).toBe(4);
    expect(ed.ui.undoName).toBe('Add waves to 4 locks');
    const t1 = ed.saveText();
    ed.setLockWaves(sel, { amp: 0.012 });
    ed.setLockWaves(sel, { amp: 0.015 }, 'Wave depth');
    expect(ed.ui.undoName).toBe('Wave depth');
    expect(ed.document.tubes.every((u) => u.wave.amp === 0.015)).toBe(true);
    expect(ed.addLockWaves(sel)).toBe(0);
    expect(ed.ui.message).toMatch(/already wave/);
    expect(ed.removeLockWaves(sel)).toBe(4);
    expect(ed.ui.undoName).toBe('Remove waves from 4 locks');
    ed.undo(); ed.undo();
    expect(ed.saveText()).toBe(t1);
    ed.undo();
    expect(ed.saveText()).toBe(t0);
  });
});
