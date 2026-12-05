// Brushes on the locks (gap plan B5, src/core/sculpt.js): move, smooth and inflate over the anchors of several locks at
// once, each stroke one undo step, the roots held, kept off the head.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, serializeDocument } from '../src/core/document.js';
import { brushable, brushCentre, brushWeights, moveDab, neighbours, smoothDab, inflateDab, keepOff } from '../src/core/sculpt.js';
import { createEditor } from '../src/editor.js';

const C = [0, 0.093, 0.002], R = 0.1;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// four locks hanging behind the head, side by side: from the crown down to below the head
function bob() {
  const doc = newDocument();
  const curves = [-0.03, -0.01, 0.01, 0.03].map((x) => addCurve(doc, Array.from({ length: 6 }, (_, i) => [x, C[1] + R + 0.01 - i * 0.04, C[2] - 0.11])));
  return { doc, curves };
}
const tipOf = (doc, c) => doc.anchors[c.anchors[c.anchors.length - 1]];
const sphere = { centre: C, radius: () => R };

describe('brushes on the locks', () => {
  it('may touch every anchor but the roots, or only the selected locks\' anchors', () => {
    const { doc, curves } = bob();
    const all = brushable(doc);
    expect(all.size).toBe(4 * 5);
    for (const c of curves) expect(all.has(c.anchors[0])).toBe(false);
    expect(brushable(doc, { holdRoots: false }).size).toBe(24);
    const one = brushable(doc, { curveIds: [curves[1].id] });
    expect([...one].sort()).toEqual(curves[1].anchors.slice(1).sort());
  });

  it('finds the brush on the pointer\'s ray at the depth of the anchor nearest it, and weighs anchors by distance', () => {
    const { doc, curves } = bob();
    const tip = tipOf(doc, curves[1]);
    const origin = [tip[0] + 0.004, tip[1], tip[2] - 1]; // from behind, 4 mm to one side of a tip
    const c = brushCentre(doc, origin, [0, 0, 1], 0.02, brushable(doc));
    expect(dist(c, [origin[0], tip[1], tip[2]])).toBeLessThan(1e-9);
    expect(brushCentre(doc, origin, [0, 0, -1], 0.02, brushable(doc))).toBeNull(); // looking away
    // from behind, a front anchor right on the ray and a back one 3 mm off it: the brush lands on the back one
    const front = addCurve(doc, [[0.2, 0.05, 0.1], [0.2, 0.04, 0.1], [0.2, 0.03, 0.1]]), backC = addCurve(doc, [[0.2, 0.06, -0.1], [0.203, 0.04, -0.1], [0.2, 0.02, -0.1]]);
    const at = brushCentre(doc, [0.2, 0.04, -1], [0, 0, 1], 0.01, brushable(doc));
    expect(at[2]).toBeCloseTo(-0.1, 9);
    expect(front.anchors.length + backC.anchors.length).toBe(6);
    const w = new Map(brushWeights(doc, tip, 0.025, brushable(doc)));
    expect(w.get(curves[1].anchors[5])).toBe(1);
    expect(w.get(curves[0].anchors[5])).toBeGreaterThan(0); // 20 mm away: inside the brush, weaker
    expect(w.get(curves[0].anchors[5])).toBeLessThan(1);
    expect(w.has(curves[3].anchors[5])).toBe(false); // 40 mm away
  });

  it('moves what was under the brush with the pointer, each anchor as far as its weight', () => {
    const { doc, curves } = bob();
    const tip = tipOf(doc, curves[1]);
    const w = brushWeights(doc, tip, 0.05, brushable(doc));
    const start = new Map(w.map(([id]) => [id, doc.anchors[id].slice()]));
    const out = new Map(moveDab(start, w, [0, 0, 0.02]));
    expect(out.get(curves[1].anchors[5])[2]).toBeCloseTo(tip[2] + 0.02, 9);
    const far = out.get(curves[3].anchors[5]);
    expect(far[2] - tip[2]).toBeGreaterThan(0);
    expect(far[2] - tip[2]).toBeLessThan(0.02);
  });

  it('smooths a kink out of a lock and leaves its ends', () => {
    const { doc, curves } = bob();
    const c = curves[0], kink = c.anchors[2];
    doc.anchors[kink] = [doc.anchors[kink][0] + 0.02, doc.anchors[kink][1], doc.anchors[kink][2]];
    const nb = neighbours(doc);
    expect(nb.has(c.anchors[0])).toBe(false);
    expect(nb.has(c.anchors[5])).toBe(false);
    const w = c.anchors.map((id) => [id, 1]);
    const out = new Map(smoothDab(doc, w, 1, nb));
    expect(out.has(c.anchors[5])).toBe(false);
    expect(Math.abs(out.get(kink)[0] - -0.03)).toBeLessThan(0.02 * 0.5); // most of the way back
  });

  it('inflates out from the head\'s centre, Alt in, and keeps anchors off the head', () => {
    const { doc, curves } = bob();
    const id = curves[0].anchors[2], p = doc.anchors[id];
    const out = inflateDab(doc, [[id, 1]], { centre: C, strength: 1, radius: 0.02 })[0][1];
    expect(dist(out, C) - dist(p, C)).toBeCloseTo(0.001, 9);
    const back = inflateDab(doc, [[id, 1]], { centre: C, strength: 1, radius: 0.02, inward: true })[0][1];
    expect(dist(back, C)).toBeLessThan(dist(p, C));
    // a tip below the head's centre goes in level, keeping its height
    const tip = curves[0].anchors[5], q = doc.anchors[tip];
    expect(q[1]).toBeLessThan(C[1]);
    const lev = inflateDab(doc, [[tip, 1]], { centre: C, strength: 1, radius: 0.02, inward: true })[0][1];
    expect(lev[1]).toBe(q[1]);
    expect(Math.hypot(lev[0] - C[0], lev[2] - C[2])).toBeCloseTo(Math.hypot(q[0] - C[0], q[2] - C[2]) - 0.001, 9);
    const inside = [C[0], C[1], C[2] - 0.09];
    const [[, kept]] = keepOff([['x', inside]], sphere, 0.003);
    expect(dist(kept, C)).toBeCloseTo(0.103, 9);
    expect(keepOff([['x', p]], sphere, 0.003)[0][1]).toBe(p); // already outside
    expect(keepOff([['x', inside]], { centre: C, radius: () => null })[0][1]).toBe(inside); // surface unknown there
    // an anchor already lying 2 mm off the head isn't pushed out to 3 mm, only kept from going further in
    const near = [C[0], C[1], C[2] - 0.102], nearer = [C[0], C[1], C[2] - 0.1005];
    expect(dist(keepOff([['x', near]], sphere, 0.003, () => near)[0][1], C)).toBeCloseTo(0.102, 9);
    expect(dist(keepOff([['x', nearer]], sphere, 0.003, () => near)[0][1], C)).toBeCloseTo(0.102, 9);
  });

  it('turns many strand ends in with one stroke, as one undo step named for the brush', () => {
    const { doc, curves } = bob();
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const d = () => ed.document;
    const tips = curves.map((c) => c.anchors[5]);
    const before = tips.map((id) => d().anchors[id].slice());
    // a move stroke from behind over the four tips, towards the head (+z)
    const w = brushWeights(d(), [0, before[0][1], before[0][2]], 0.06, brushable(d()));
    const start = new Map(w.map(([id]) => [id, d().anchors[id].slice()]));
    ed.setAnchors(moveDab(start, w, [0, 0, 0.015]));
    ed.setAnchors(keepOff(moveDab(start, w, [0, 0, 0.03]), sphere));
    ed.commitBrush('move');
    for (let i = 0; i < 4; i++) expect(d().anchors[tips[i]][2]).toBeGreaterThan(before[i][2] + 0.01);
    for (const c of curves) expect(d().anchors[c.anchors[0]]).toEqual(doc.anchors[c.anchors[0]]); // roots held
    expect(ed.ui.undoName).toBe('Move Brush');
    ed.undo();
    for (let i = 0; i < 4; i++) expect(d().anchors[tips[i]]).toEqual(before[i]);
  });
});
