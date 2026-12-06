// A hair sheet (PRD H2-21's blank cage; src/core/sheet.js, lattice.js) on a head whose answer is known: a sphere of 10 cm
// about [0, 0.09, 0], as the curtain's tests use. The cage in a sheet's frame, one point deep; the roots on the side
// looked at; the sheet walled into one lock, off the head, checked; the editor: one undo step, the cage on the sheet, a
// drag carrying the sheet with it, the cage kept in its frame when made again.
import { describe, it, expect } from 'vitest';
import { newDocument, validateDocument, getGroup, getCurve } from '../src/core/document.js';
import { fitLattice, restPoints, latticeCoords, latticePoint, cageIndex } from '../src/core/lattice.js';
import { sheetRoots, sheetFrame, makeSheet, SHEET } from '../src/core/sheet.js';
import { scalpField, headSurface } from '../src/core/scalp.js';
import { createEditor } from '../src/editor.js';

const R = 0.1, C = [0, 0.09, 0];
const stageField = { rows: 36, cols: 72, r: new Float32Array(36 * 72).fill(R) };
const field = () => scalpField(stageField, C);
const surface = () => headSurface(field());
const rOf = (p) => Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

describe('a lattice in a sheet\'s frame', () => {
  const s2 = Math.SQRT1_2, axes = [[s2, 0, -s2], [0, -1, 0], [s2, 0, s2]]; // turned 45° about the vertical
  const pts = [];
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 8; j++) pts.push([0.1 + s2 * 0.02 * i + s2 * 0.003 * (i % 2), 0.2 - 0.02 * j, 0.05 - s2 * 0.02 * i + s2 * 0.003 * (i % 2)]);
  it('is one point deep along its axes, and gives every point back at rest', () => {
    const lat = fitLattice(pts, [4, 3, 5], axes);
    expect(lat.counts).toEqual([4, 3, 1]);
    const ctrl = restPoints(lat);
    expect(ctrl).toHaveLength(12);
    // its rest points lie on the sheet's middle plane, along the axes
    const mid = dot(ctrl[0], axes[2]);
    for (const q of ctrl) expect(dot(q, axes[2])).toBeCloseTo(mid, 12);
    expect(dot(ctrl[1], axes[0]) - dot(ctrl[0], axes[0])).toBeGreaterThan(0);
    // at rest each point's place moves only along out of the sheet (to the cage's plane), never across or down
    for (const p of pts) {
      const q = latticePoint(lat, ctrl, latticeCoords(lat, p));
      expect(dot(q, axes[0])).toBeCloseTo(dot(p, axes[0]), 12);
      expect(dot(q, axes[1])).toBeCloseTo(dot(p, axes[1]), 12);
    }
  });
  it('carries the sheet at a dragged point all the way, being one point deep', () => {
    const lat = fitLattice(pts, [3, 3, 2], axes), ctrl = restPoints(lat), moved = ctrl.map((p) => p.slice());
    const i = cageIndex(lat, 1, 1, 0);
    moved[i][2] += 0.02;
    const at = latticePoint(lat, moved, [0.5, 0.5, 0.3]), rest = latticePoint(lat, ctrl, [0.5, 0.5, 0.3]);
    expect(at[2] - rest[2]).toBeCloseTo(0.02, 12);
  });
});

describe('a hair sheet', () => {
  it('roots on the side looked at, the gap off the head, spread its width', () => {
    for (const [view, sign] of [[[0, 0, 1], 1], [[0, 0, -1], -1], [[0.3, 0.9, 0], 0]]) {
      const roots = sheetRoots(surface(), view);
      expect(roots).toHaveLength(SHEET.strands);
      for (const p of roots) expect(rOf(p)).toBeCloseTo(R + SHEET.gap, 3);
      if (sign) for (const p of roots) expect(Math.sign(p[2] - C[2])).toBe(sign);
      else for (const p of roots) expect(p[0]).toBeGreaterThan(0); // from above, leaning right: that side
      const arc = roots.slice(1).reduce((s, p, k) => s + Math.hypot(p[0] - roots[k][0], p[1] - roots[k][1], p[2] - roots[k][2]), 0);
      expect(arc).toBeGreaterThan(SHEET.width * 0.95);
      expect(arc).toBeLessThan(SHEET.width * 1.1);
    }
  });

  it('is one lock of walled curves in a group of its own, off the head, checked, with a square frame', () => {
    const doc = newDocument();
    const r = makeSheet(doc, surface(), [0, 0, 1]);
    expect(getGroup(doc, r.group.id).name).toBe('Sheet 1');
    expect(r.curves).toHaveLength(SHEET.strands);
    expect(r.walls).toHaveLength(SHEET.strands - 1);
    expect(validateDocument(doc).errors).toEqual([]);
    for (const id of r.anchors) expect(rOf(doc.anchors[id])).toBeGreaterThan(R);
    // more anchors down each curve than the cage has points: the cage is apart from the mesh's density
    for (const id of r.curves) expect(getCurve(doc, id).anchors.length).toBeGreaterThan(SHEET.down);
    const [a, d, o] = r.axes;
    expect(Math.abs(dot(a, d)) + Math.abs(dot(a, o)) + Math.abs(dot(d, o))).toBeLessThan(1e-12);
    expect(Math.abs(a[0])).toBeGreaterThan(0.9); // seen from the front, across runs along x
    expect(d[1]).toBeLessThan(-0.9); // and down, down
    expect(sheetFrame(doc, r.curves)).toEqual(r.axes);
  });

  it('in the editor: one undo step, the cage on it, a drag of its bottom points carrying the tips, the frame kept', () => {
    const ed = createEditor({ storage: memory(), key: 'sheet-test' });
    const before = JSON.stringify(ed.document);
    expect(ed.newSheet(null)).toBeNull();
    const r = ed.newSheet(field());
    expect(ed.ui.undoName).toBe('New Sheet 1');
    expect(ed.ui.lattice.sheet).toBe(true);
    expect(ed.ui.lattice.counts).toEqual([SHEET.across, SHEET.down, 1]);
    expect(ed.ui.lattice.anchors).toBe(r.anchors.length);
    const tips = r.curves.map((id) => getCurve(ed.document, id).anchors.at(-1)), roots = r.curves.map((id) => getCurve(ed.document, id).anchors[0]);
    const t0 = tips.map((id) => ed.document.anchors[id].slice()), r0 = roots.map((id) => ed.document.anchors[id].slice());
    const [nx, ny] = ed.ui.lattice.counts, ctrl = ed.ui.lattice.ctrl.map((p) => p.slice());
    for (let i = 0; i < nx; i++) ctrl[(ny - 1) * nx + i][2] += 0.03; // the bottom row (down is its second axis) out by 3 cm
    ed.setLattice(ctrl);
    ed.commitLattice(nx);
    // the cage's bottom edge is the lowest tip's: that one goes the whole way, the rest (a little higher) nearly
    const moved = tips.map((id, k) => ed.document.anchors[id][2] - t0[k][2]);
    expect(Math.max(...moved)).toBeCloseTo(0.03, 6);
    for (const m of moved) expect(m).toBeGreaterThan(0.027);
    roots.forEach((id, k) => expect(ed.document.anchors[id]).toEqual(r0[k])); // roots held
    expect(validateDocument(ed.document).errors).toEqual([]);
    // made again (new counts): still in the sheet's frame, one deep
    ed.setLatticeOptions({ counts: [3, 5, 4] });
    expect(ed.ui.lattice.counts).toEqual([3, 5, 1]);
    expect(ed.ui.lattice.sheet).toBe(true);
    ed.undo(); ed.undo();
    expect(JSON.stringify(ed.document)).toBe(before);
    expect(ed.ui.lattice).toBeNull(); // the sheet gone, its cage with it
  });
});
