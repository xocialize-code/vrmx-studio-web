// The lattice (PRD H2-21, core/lattice.js and the editor's session): a cage round the selected locks' anchors whose
// points bend them together; at rest it changes nothing; each drag of it is one undo step; roots, a crown's curves and
// anchors shared with a lock outside stay; the cage is not saved, and refits itself after Undo or a delete.
import { describe, it, expect } from 'vitest';
import { fitLattice, restPoints, latticeCoords, latticePoint, axisWeights, cageIndex, LATTICE } from '../src/core/lattice.js';
import { newDocument, addCurve, addTube, addWall, addRibbon, serializeDocument, parseDocument } from '../src/core/document.js';
import { createEditor } from '../src/editor.js';

const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Three locks hanging side by side behind the head, four anchors each. */
function curtain() {
  const doc = newDocument();
  const ids = [-0.03, 0, 0.03].map((x) => addCurve(doc, [0.15, 0.1, 0.05, 0].map((y, i) => [x, y, -0.09 - 0.01 * i])).id);
  return { doc, ids };
}
const editorOn = (doc) => { const ed = createEditor({ storage: null }); ed.open(serializeDocument(doc)); return ed; };

describe('the lattice', () => {
  it('weights pass through their points, add to one and give a straight line back, for every count', () => {
    for (let n = 2; n <= 6; n++) {
      for (let q = 0; q < n; q++) expect(axisWeights(n, q / (n - 1)).filter(([, v]) => Math.abs(v) > 1e-12)).toEqual([[q, 1]]);
      for (const s of [0, 0.13, 0.5, 0.77, 1]) {
        const w = axisWeights(n, s);
        expect(w.reduce((t, [, v]) => t + v, 0)).toBeCloseTo(1, 12);
        expect(w.reduce((t, [i, v]) => t + v * (i / (n - 1)), 0)).toBeCloseTo(s, 12);
      }
    }
  });

  it('changes nothing at rest, for every count, a flat row of locks included', () => {
    const flat = [[-0.05, 0.1, -0.09], [0.05, 0.1, -0.09], [0, 0.02, -0.09], [0.02, 0.15, -0.09]]; // no depth at all
    for (const counts of [[2, 2, 2], [3, 3, 3], [3, 5, 2], [6, 6, 6]]) {
      const lat = fitLattice(flat, counts), rest = restPoints(lat);
      expect(rest).toHaveLength(counts[0] * counts[1] * counts[2]);
      expect(lat.size[2]).toBeGreaterThanOrEqual(LATTICE.sizeAtLeast);
      for (const p of flat) latticePoint(lat, rest, latticeCoords(lat, p)).forEach((v, k) => expect(v).toBeCloseTo(p[k], 12));
    }
    expect(fitLattice([], [3, 3, 3])).toBe(null);
    expect(fitLattice(flat, [1, 9, 3.4]).counts).toEqual([2, 6, 3]);
  });

  it('carries the hair at a dragged point all the way, less towards its neighbours, none two points away', () => {
    const pts = [];
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) pts.push([-0.04 + 0.01 * i, 0.02 + 0.016 * j, -0.09]);
    const lat = fitLattice(pts, [5, 5, 2]), rest = restPoints(lat), ctrl = rest.map((p) => p.slice());
    const q = cageIndex(lat, 2, 2, 0), q2 = cageIndex(lat, 2, 2, 1);
    for (const k of [q, q2]) ctrl[k] = [ctrl[k][0] + 0.02, ctrl[k][1], ctrl[k][2]]; // the middle column, front and back, 20 mm to the side
    const at = (p) => latticePoint(lat, ctrl, latticeCoords(lat, p))[0] - p[0];
    expect(at([rest[q][0], rest[q][1], -0.09])).toBeCloseTo(0.02, 9);
    const half = [rest[q][0] + lat.size[0] / 8, rest[q][1], -0.09]; // halfway to the next point
    expect(at(half)).toBeGreaterThan(0.005);
    expect(at(half)).toBeLessThan(0.02);
    const far = [rest[cageIndex(lat, 4, 2, 0)][0], rest[q][1], -0.09]; // two points away
    expect(Math.abs(at(far))).toBeLessThan(1e-12);
  });
});

describe('the editor\'s lattice', () => {
  it('fits round the selected locks, holds their roots, and bends them in one undo step per drag', () => {
    const { doc, ids } = curtain();
    const ed = editorOn(doc), t0 = ed.saveText();
    expect(ed.startLattice()).toBe(false);
    expect(ed.ui.message).toMatch(/Select the locks/);
    ids.forEach((id) => ed.select('curve', id, { add: true }));
    expect(ed.startLattice({ counts: [3, 3, 3] })).toBe(true);
    expect(ed.ui.lattice.anchors).toBe(12);
    expect(ed.ui.lattice.ctrl).toHaveLength(27);
    // drag the lowest middle row 30 mm back
    const ctrl = ed.ui.lattice.ctrl.map((p) => p.slice());
    for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) { const q = (k * 3 + 0) * 3 + i; ctrl[q][2] -= 0.03; }
    ed.setLattice(ctrl);
    ed.commitLattice();
    expect(ed.ui.undoName).toBe('Bend with Lattice');
    const after = parseDocument(ed.saveText()).document, before = parseDocument(t0).document;
    for (const id of ids) {
      const c = after.curves.find((x) => x.id === id), A = c.anchors.map((a) => after.anchors[a]), B = c.anchors.map((a) => before.anchors[a]);
      expect(A[0]).toEqual(B[0]); // the root held
      expect(B[3][2] - A[3][2]).toBeGreaterThan(0.01); // the tip went back
    }
    ed.undo();
    expect(ed.saveText()).toBe(t0);
  });

  it('refits after Undo, so the next drag starts from where the hair is, with no jump', () => {
    const { doc, ids } = curtain();
    const ed = editorOn(doc);
    ids.forEach((id) => ed.select('curve', id, { add: true }));
    ed.startLattice();
    const bend = (dz) => { const c = ed.ui.lattice.ctrl.map((p) => p.slice()); c[0][2] += dz; ed.setLattice(c); ed.commitLattice(); };
    bend(-0.02);
    const once = ed.saveText();
    ed.undo();
    expect(ed.ui.lattice.ctrl).toEqual(restPoints(fitLattice(ed.movingAnchors().map((a) => ed.document.anchors[a]), [3, 3, 3]))); // at rest again
    // the cage at rest moves nothing
    const undone = ed.saveText();
    ed.setLattice(ed.ui.lattice.ctrl.map((p) => p.slice()));
    expect(ed.saveText()).toBe(undone);
    bend(-0.02);
    expect(ed.saveText()).toBe(once);
  });

  it('holds a crown\'s curves and anchors shared with a lock outside; roots move when not held', () => {
    const { doc, ids } = curtain();
    const other = addCurve(doc, [[0.06, 0.15, -0.09], [0.06, 0.1, -0.1]]);
    doc.curves.find((c) => c.id === other.id).anchors[1] = doc.curves.find((c) => c.id === ids[2]).anchors[1]; // shares an anchor
    const ed = editorOn(doc);
    ids.forEach((id) => ed.select('curve', id, { add: true }));
    ed.startLattice({ holdRoots: false });
    const shared = ed.document.curves.find((c) => c.id === ids[2]).anchors[1], root = ed.document.curves.find((c) => c.id === ids[0]).anchors[0];
    const was = { shared: ed.document.anchors[shared].slice(), root: ed.document.anchors[root].slice() };
    ed.setLattice(ed.ui.lattice.ctrl.map((p) => [p[0] + 0.01, p[1], p[2]]));
    expect(ed.document.anchors[shared]).toEqual(was.shared);
    expect(ed.document.anchors[root][0]).toBeCloseTo(was.root[0] + 0.01, 9);
  });

  it('keeps a flat lock\'s root between its ends, drops deleted locks, and ends when nothing is left or a file opens', () => {
    const { doc, ids } = curtain();
    const ed = editorOn(doc);
    ids.forEach((id) => ed.select('curve', id, { add: true }));
    ed.startLattice();
    ed.select('curve', ids[0]);
    ed.deleteSelected();
    expect(ed.ui.lattice.anchors).toBe(8);
    ed.setLattice(ed.ui.lattice.ctrl.map((p) => [p[0], p[1], p[2] - 0.01]));
    ed.commitLattice();
    expect(ed.ui.undoName).toBe('Bend with Lattice');
    ed.open(serializeDocument(newDocument()));
    expect(ed.ui.lattice).toBe(null);
    // a flat lock started between two anchors: its root follows them
    const d2 = newDocument(), a = addCurve(d2, [[-0.01, 0.12, -0.09], [0.01, 0.12, -0.09]]), mid = addCurve(d2, [[0, 0.12, -0.09], [0, 0.06, -0.1], [0, 0.0, -0.11]]);
    addRibbon(d2, mid.id, { ends: a.anchors });
    const e2 = editorOn(d2);
    e2.select('curve', a.id); e2.select('curve', mid.id, { add: true });
    e2.startLattice({ holdRoots: false });
    e2.setLattice(e2.ui.lattice.ctrl.map((p) => [p[0] + 0.01, p[1], p[2]]));
    const D = e2.document, ends = D.ribbons[0].ends.map((x) => D.anchors[x]), root = D.anchors[D.curves.find((c) => c.id === mid.id).anchors[0]];
    root.forEach((v, k) => expect(v).toBeCloseTo((ends[0][k] + ends[1][k]) / 2, 9));
  });

  it('isn\'t saved, takes new counts at rest, and picks points', () => {
    const { doc, ids } = curtain();
    const ed = editorOn(doc), t0 = ed.saveText();
    ids.forEach((id) => ed.select('curve', id, { add: true }));
    ed.startLattice();
    expect(ed.saveText()).toBe(t0);
    ed.setLatticeOptions({ counts: [4, 5, 2] });
    expect(ed.ui.lattice.ctrl).toHaveLength(40);
    ed.pickLattice(3); ed.pickLattice(5, true); ed.pickLattice(3, true);
    expect(ed.ui.lattice.picked).toEqual([5]);
    ed.pickLattice(null);
    expect(ed.ui.lattice.picked).toEqual([]);
    ed.endLattice();
    expect(ed.ui.lattice).toBe(null);
    expect(ed.saveText()).toBe(t0);
  });
});
