// Carrying a curve on from its tip (gap plan B2): drawing from a curve's last anchor, by clicks or a stroke, adds to that
// curve, one undo step, its guides' crossings, flat lock and profile going on with it; Shift, a root, a shared tip, a
// closed curve or a crown's make a new curve from the anchor (a fork) as before.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { newDocument, serializeDocument, parseDocument, validateDocument, addCurve, addCurveFrom, addGroup, addGuide, addRibbon, addTube, curveEndingAt, getCurve } from '../src/core/document.js';
import { sampleCurves } from '../src/core/wall.js';
import { pointAt, convertDocument } from '../src/core/convert.js';
import { hairGlb } from '../src/core/export.js';
import { MASK_N } from '../src/core/tube.js';
import { ribAnchorVals } from '../src/core/ribbon.js';
import { createEditor } from '../src/editor.js';

// run 2's hairstyle (challenge run 2), kept outside the repository: the test runs where it is
const RUN2 = process.env.VRMXA_RUN2_DOC || path.resolve(__dirname, '../../../work/challenge-2/run2-doc.json');
const sampleText = () => readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8');

// a lock hanging down the back of the head, in head space (m)
const LOCK = [[0, 0.17, -0.1], [0, 0.13, -0.12], [0, 0.09, -0.125]];
const MORE = [[0, 0.05, -0.122], [0, 0.01, -0.115]];
function editorWith(build) {
  const doc = newDocument();
  addGroup(doc, { name: 'Back' });
  build?.(doc);
  const ed = createEditor({ storage: null });
  ed.open(serializeDocument(doc));
  return ed;
}
const tipOf = (ed, i = 0) => { const c = ed.document.curves[i]; return c.anchors[c.anchors.length - 1]; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('carrying a curve on from its tip', () => {
  it('finds the curve a tip belongs to, and none for a root, a shared tip, a closed curve or a crown\'s', () => {
    const doc = newDocument();
    const a = addCurve(doc, LOCK), tip = a.anchors[2];
    expect(curveEndingAt(doc, tip)).toBe(a);
    expect(curveEndingAt(doc, a.anchors[0])).toBe(null); // the root
    expect(curveEndingAt(doc, a.anchors[1])).toBe(null);
    const b = addCurveFrom(doc, tip); // a fork from the tip: still a's tip, b's root
    b.anchors.push(...addCurve(doc, MORE).anchors);
    expect(curveEndingAt(doc, tip)).toBe(a);
    const c = addCurve(doc, [[0.03, 0.15, -0.1], [0.03, 0.1, -0.12]]);
    c.anchors.push(tip); // runs into a's tip: two curves end there
    expect(curveEndingAt(doc, tip)).toBe(null);
    const loop = addCurve(doc, [[0.05, 0.15, 0], [0.06, 0.14, 0], [0.05, 0.13, 0]], { closed: true });
    expect(curveEndingAt(doc, loop.anchors[2])).toBe(null);
    const g = addGroup(doc, { name: 'Crown 1' });
    const part = addCurve(doc, [[0, 0.19, 0.05], [0, 0.2, -0.02]], { group: g.id });
    doc.crowns.push({ id: 'k1', group: g.id, name: 'Crown 1', part: part.id, low: part.id });
    expect(curveEndingAt(doc, part.anchors[1])).toBe(null);
  });

  it('adds clicks to the curve, as one undo step, and adds nothing when none are made', () => {
    const ed = editorWith((d) => addCurve(d, LOCK, { group: d.groups[0].id }));
    const id = ed.document.curves[0].id, tip = tipOf(ed);
    const steps = ed.history.undoName;
    ed.drawPoint(ed.document.anchors[tip], { anchor: tip });
    ed.drawPoint(ed.document.anchors[tip], { anchor: tip }); // the second click of a double click on it: nothing
    expect(ed.finishDrawing()).toBe(null);
    expect(ed.history.undoName).toBe(steps); // no step
    expect(ed.document.curves[0].anchors.length).toBe(3);
    ed.drawPoint(ed.document.anchors[tip], { anchor: tip });
    for (const p of MORE) ed.drawPoint(p);
    ed.finishDrawing();
    expect(ed.document.curves.length).toBe(1);
    const c = getCurve(ed.document, id);
    expect(c.anchors.length).toBe(5);
    expect(c.anchors[2]).toBe(tip);
    expect(ed.ui.undoName).toBe(`Extend ${c.name}`);
    expect(ed.sel.curves).toEqual([id]);
    ed.undo();
    expect(getCurve(ed.document, id).anchors.length).toBe(3);
  });

  it('adds a stroke begun on the tip to the curve', () => {
    const ed = editorWith((d) => addCurve(d, LOCK, { group: d.groups[0].id }));
    const tip = tipOf(ed);
    ed.addStroke([ed.document.anchors[tip], ...MORE], { start: tip });
    expect(ed.document.curves.length).toBe(1);
    expect(ed.document.curves[0].anchors.length).toBe(5);
    expect(ed.ui.undoName).toMatch(/^Extend /);
  });

  it('makes a new curve from the tip with Shift, and from a root as before', () => {
    const ed = editorWith((d) => addCurve(d, LOCK, { group: d.groups[0].id }));
    const tip = tipOf(ed), root = ed.document.curves[0].anchors[0];
    ed.drawPoint(ed.document.anchors[tip], { anchor: tip, fork: true });
    for (const p of MORE) ed.drawPoint(p);
    ed.finishDrawing();
    expect(ed.document.curves.length).toBe(2);
    expect(ed.document.curves[1].anchors[0]).toBe(tip);
    expect(ed.document.curves[0].anchors.length).toBe(3);
    ed.addStroke([ed.document.anchors[root], [0.02, 0.15, -0.11], [0.03, 0.11, -0.12]], { start: root });
    expect(ed.document.curves.length).toBe(3);
    expect(ed.document.curves[2].anchors[0]).toBe(root);
    expect(ed.ui.undoName).toMatch(/^Draw /);
  });

  it('keeps a guide crossing where it did', () => {
    const ed = editorWith((d) => {
      const a = addCurve(d, LOCK, { group: d.groups[0].id }), b = addCurve(d, LOCK.map(([x, y, z]) => [x + 0.02, y, z]), { group: d.groups[0].id });
      addGuide(d, [{ curve: a.id, t: 0.6 }, { curve: b.id, t: 0.6 }]);
    });
    const id = ed.document.curves[0].id, crossed = pointAt(sampleCurves(ed.document).get(id), 0.6);
    const tip = tipOf(ed);
    ed.addStroke([ed.document.anchors[tip], ...MORE], { start: tip });
    const h = ed.document.guides[0].hits.find((x) => x.curve === id);
    expect(h.t).toBeLessThan(0.45); // a share of a longer curve
    expect(dist(pointAt(sampleCurves(ed.document).get(id), h.t), crossed)).toBeLessThan(0.0005);
    expect(ed.document.guides[0].hits.find((x) => x.curve !== id).t).toBe(0.6); // the other curve's untouched
  });

  it('carries a flat lock and a profile lock on with their curves, adding no second one', () => {
    const ed = editorWith((d) => {
      const a = addCurve(d, LOCK, { group: d.groups[0].id }), b = addCurve(d, LOCK.map(([x, y, z]) => [x + 0.04, y, z]), { group: d.groups[0].id });
      addRibbon(d, a.id, { w: 0.006, view: [0, 0, -1] });
      addTube(d, b.id, { samples: sampleCurves(d) }).face = 'head'; // lying on the head, as strands are made since B20
    });
    ed.ui.lock = true; // drawing flat locks: carrying one on still adds no ribbon
    for (const i of [0, 1]) { const tip = tipOf(ed, i); ed.drawPoint(ed.document.anchors[tip], { anchor: tip }); for (const p of MORE) ed.drawPoint(p.map((v, q) => v + (q === 0 ? i * 0.04 : 0))); ed.finishDrawing(); }
    expect(ed.document.curves.map((c) => c.anchors.length)).toEqual([5, 5]);
    expect(ed.document.ribbons.length).toBe(1);
    expect(ed.document.tubes.length).toBe(1);
    expect(validateDocument(ed.document).ok).toBe(true);
    expect(hairGlb(ed.document).glb.length).toBeGreaterThan(0);
    expect(convertDocument(ed.document).every((m) => m.faces.length > 0)).toBe(true);
    // the flat lock's new anchors as wide as its old tip: no pinch where it was carried on (the taper is worked out at the new end)
    const rib = ed.document.ribbons[0], widths = ribAnchorVals(rib, getCurve(ed.document, rib.curve).anchors).map((v) => v.w);
    expect(new Set(widths).size).toBe(1);
  });

  it.skipIf(!existsSync(RUN2))('carries on one of run 2\'s strands (profile locks from a generated hair), which still checks and exports', () => {
    const ed = createEditor({ storage: null });
    ed.open(readFileSync(RUN2, 'utf8'));
    const d = ed.document, t = d.tubes.find((u) => curveEndingAt(d, getCurve(d, u.curve).anchors.at(-1)));
    expect(t).toBeTruthy();
    const c = getCurve(d, t.curve), n = c.anchors.length;
    const tip = d.anchors[c.anchors.at(-1)], prev = d.anchors[c.anchors.at(-2)];
    const p1 = tip.map((v, q) => v + (v - prev[q])), p2 = p1.map((v, q) => v + (v - tip[q]));
    ed.addStroke([tip, p1, p2], { start: c.anchors.at(-1) });
    expect(getCurve(ed.document, c.id).anchors.length).toBe(n + 2);
    expect(validateDocument(ed.document).ok).toBe(true);
    expect(hairGlb(ed.document).glb.length).toBeGreaterThan(0);
  });

  it('roots a new lock on a crown anchor, even one a lock already runs into', () => {
    const doc = newDocument();
    const g = addGroup(doc, { name: 'Crown 1' });
    const part = addCurve(doc, [[0, 0.19, 0.05], [0, 0.2, 0], [0, 0.2, -0.04]], { group: g.id });
    doc.crowns.push({ id: 'k1', group: g.id, name: 'Crown 1', part: part.id, low: part.id });
    const lock = addCurve(doc, [[0.04, 0.12, 0.05], [0.02, 0.17, 0.04]]);
    lock.anchors.push(part.anchors[1]); // drawn up into the parting: its tip is a crown anchor
    expect(curveEndingAt(doc, part.anchors[1])).toBe(null);
  });

  it('carries on a wall\'s curve in the sample, which still checks, converts and exports', () => {
    const ed = createEditor({ storage: null });
    ed.open(sampleText());
    const d = ed.document, walled = new Set(d.walls.flatMap((w) => [w.a, w.b]));
    const c = d.curves.find((x) => walled.has(x.id) && curveEndingAt(d, x.anchors[x.anchors.length - 1]) === x);
    expect(c).toBeTruthy();
    const tip = d.anchors[c.anchors[c.anchors.length - 1]], prev = d.anchors[c.anchors[c.anchors.length - 2]];
    const step = tip.map((v, q) => v + (v - prev[q]) * 0.6);
    const walls = d.walls.length, curves = d.curves.length, n = c.anchors.length, faces = convertDocument(d).reduce((k, m) => k + m.faces.length, 0);
    ed.addStroke([tip, step, step.map((v, q) => v + (step[q] - tip[q]))], { start: c.anchors[c.anchors.length - 1] });
    expect(getCurve(ed.document, c.id).anchors.length).toBe(n + 2);
    expect(ed.document.curves.length).toBe(curves);
    expect(ed.document.walls.length).toBe(walls);
    expect(validateDocument(ed.document).ok).toBe(true);
    expect(convertDocument(ed.document).reduce((n, m) => n + m.faces.length, 0)).toBeGreaterThanOrEqual(faces);
    expect(hairGlb(ed.document).glb.length).toBeGreaterThan(0);
    expect(parseDocument(ed.saveText()).document.curves.length).toBe(ed.document.curves.length);
  });

  it('takes back the last anchor added with Delete, never the lock, and keeps it listed while it grows', () => {
    const ed = editorWith((d) => addCurve(d, LOCK, { group: d.groups[0].id }));
    const id = ed.document.curves[0].id, tip = tipOf(ed), anchors = Object.keys(ed.document.anchors).length;
    ed.drawPoint(ed.document.anchors[tip], { anchor: tip });
    expect(ed.ui.extending).toBe(id);
    for (const p of MORE) ed.drawPoint(p);
    ed.deleteSelected();
    ed.deleteSelected();
    ed.deleteSelected(); // nothing left to take back: the lock stays
    expect(getCurve(ed.document, id).anchors.length).toBe(3);
    expect(Object.keys(ed.document.anchors).length).toBe(anchors);
    ed.drawPoint(MORE[0]);
    ed.finishDrawing();
    expect(ed.ui.extending).toBe(null);
    expect(getCurve(ed.document, id).anchors.length).toBe(4);
  });

  it('keeps a profile lock\'s painted twist where it was painted, the new part unpainted', () => {
    const ed = editorWith((d) => {
      const a = addCurve(d, LOCK, { group: d.groups[0].id });
      const t = addTube(d, a.id, { samples: sampleCurves(d) });
      t.twist = { deg: 90, mask: Array.from({ length: MASK_N }, (_, i) => (i >= 40 && i < 60 ? 1 : 0)) };
    });
    const id = ed.document.curves[0].id, before = sampleCurves(ed.document).get(id);
    const at = pointAt(before, 50 / (MASK_N - 1));
    const tip = tipOf(ed);
    ed.addStroke([ed.document.anchors[tip], ...MORE], { start: tip });
    const after = sampleCurves(ed.document).get(id), mask = ed.document.tubes[0].twist.mask;
    expect(mask.length).toBe(MASK_N);
    const painted = mask.map((v, i) => [v, i]).filter(([v]) => v > 0.5).map(([, i]) => i);
    const mid = painted[Math.floor(painted.length / 2)];
    expect(dist(pointAt(after, mid / (MASK_N - 1)), at)).toBeLessThan(0.004); // still across the same place
    expect(painted.length).toBeLessThan(20); // narrower as a share of the longer lock
    expect(mask.slice(-20).every((v) => v === 0)).toBe(true);
  });
});
