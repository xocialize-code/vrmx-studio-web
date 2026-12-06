// Head and scalp (PRD H2-28): a scalp cover's hairline shaped as an outline of points (src/core/scalp.js), and the root
// area, painted where hair may root (src/core/roots.js), on a head whose answer is known: a sphere of 10 cm about
// [0, 0.09, 0].
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addScalp, addCrown, validateDocument, parseDocument, serializeDocument } from '../src/core/document.js';
import { scalpField, scalpMesh, hairlineAt, outlineOf, outlinePoints, outlineCurve, outlineAngle, lineAzimuth, mirrorPoint, scalpProblem, SCALP_DEFAULTS, LINE_POINTS } from '../src/core/scalp.js';
import { ROOT_AREA, newRootArea, cellsOf, withCells, areaSize, cellAt, cellDir, paintArea, areaFromHairline, mirroredArea, rootsHere, rootsOutside, areaPoints, rootAreaProblem } from '../src/core/roots.js';
import { convertDocument } from '../src/core/convert.js';
import { createEditor } from '../src/editor.js';

const R = 0.1, C = [0, 0.09, 0], DEG = Math.PI / 180;
const field = () => scalpField({ rows: 36, cols: 72, r: new Float32Array(36 * 72).fill(R) }, C);
const polarOf = (p) => Math.acos((p[1] - C[1]) / Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2])) / DEG;
/** The point on the sphere (lifted `up`) at a top-of-head angle and an azimuth, in degrees. */
const onHead = (polar, az, up = 0) => [C[0] + (R + up) * Math.sin(polar * DEG) * Math.sin(az * DEG), C[1] + (R + up) * Math.cos(polar * DEG), C[2] + (R + up) * Math.sin(polar * DEG) * Math.cos(az * DEG)];
const editorOn = (doc) => { const ed = createEditor({ storage: null }); ed.open(serializeDocument(doc)); return ed; };
function hairDoc() {
  const doc = newDocument();
  addCurve(doc, [[0, 0.17, 0.08], [0, 0.12, 0.11], [0, 0.07, 0.12]]);
  return doc;
}

describe('the scalp outline', () => {
  it('starts from the three-number hairline, and passes through each of its points', () => {
    const s = { ...SCALP_DEFAULTS, front: 45, side: 90, back: 110 };
    const line = outlineOf(s);
    expect(line).toHaveLength(LINE_POINTS);
    expect(line[0]).toBe(45);
    expect(line[3]).toBe(90);
    expect(line[6]).toBe(110);
    const shaped = { ...s, line: line.map((v, k) => (k === 1 ? 30 : v)) }; // a peak at 30° to the left of ahead
    for (let k = 0; k < LINE_POINTS; k++) expect(hairlineAt(shaped, lineAzimuth(k))).toBeCloseTo(shaped.line[k], 9);
    // between points: smooth, and the azimuth wraps round
    expect(hairlineAt(shaped, 15 * DEG)).toBeLessThan(45);
    expect(hairlineAt(shaped, 15 * DEG)).toBeGreaterThan(30);
    expect(hairlineAt(shaped, -30 * DEG)).toBeCloseTo(hairlineAt(shaped, 330 * DEG), 9);
    expect(mirrorPoint(1)).toBe(11);
    expect(mirrorPoint(0)).toBe(0);
    expect(mirrorPoint(6)).toBe(6);
  });

  it('shapes the cover: its edge follows the outline, the handles sit on it', () => {
    const plain = { ...SCALP_DEFAULTS, field: field() };
    const line = outlineOf(plain);
    line[0] = 20; // a hairline drawn back in front
    const shaped = { ...plain, line };
    const edge = (m) => m.pos.slice(1 + 13 * 48, 1 + 14 * 48); // the last ring
    expect(polarOf(edge(scalpMesh(shaped))[0])).toBeCloseTo(20, 4);
    expect(polarOf(edge(scalpMesh(plain))[0])).toBeCloseTo(SCALP_DEFAULTS.front, 4);
    const h = outlinePoints(shaped);
    expect(h).toHaveLength(LINE_POINTS);
    h.forEach((p, k) => expect(polarOf(p)).toBeCloseTo(line[k], 4));
    expect(Math.hypot(h[0][0] - C[0], h[0][1] - C[1], h[0][2] - C[2])).toBeCloseTo(R + SCALP_DEFAULTS.gap, 6);
    // the line drawn through them is the cover's own hairline, closed: every eighth of 96 points is a handle
    const curve = outlineCurve(shaped);
    expect(curve).toHaveLength(97);
    curve[0].forEach((v, i) => expect(v).toBeCloseTo(curve[96][i], 9));
    for (let k = 0; k < LINE_POINTS; k++) h[k].forEach((v, i) => expect(curve[k * 8][i]).toBeCloseTo(v, 9));
    expect(outlineCurve({ ...SCALP_DEFAULTS })).toBe(null);
    // a point dragged to 70° down the head reads 70°, kept within 10–150°
    expect(outlineAngle(shaped, onHead(70, 40))).toBeCloseTo(70, 1);
    expect(outlineAngle(shaped, onHead(2, 40))).toBe(10);
    expect(outlineAngle(shaped, [0, -1, 0])).toBe(150);
  });

  it('is checked: twelve angles in range, or none', () => {
    const s = { ...SCALP_DEFAULTS, field: field() };
    expect(scalpProblem({ ...s, line: outlineOf(s) })).toBe(null);
    expect(scalpProblem({ ...s, line: [50, 60] })).toMatch(/line/);
    expect(scalpProblem({ ...s, line: outlineOf(s).map((v, k) => (k ? v : 200)) })).toMatch(/line/);
  });

  it('is shaped in the editor point by point, a mirrored group\'s mirror moving with it, and back to the sliders', () => {
    const doc = hairDoc();
    const { scalp } = addScalp(doc, field());
    const ed = editorOn(doc);
    const start = ed.saveText();
    ed.shapeScalpOutline(scalp.id);
    const k = () => ed.document.scalps[0];
    expect(k().line).toEqual(outlineOf(scalp));
    expect(ed.ui.undoName).toBe(`Shape ${scalp.name}'s outline`);
    ed.setScalpOutlinePoint(scalp.id, 2, 40, true);
    ed.commitProps('Move a hairline point');
    expect(k().line[2]).toBe(40);
    expect(k().line[10]).toBe(40); // its mirror
    ed.setScalpOutlinePoint(scalp.id, 4, 100);
    ed.commitProps('Move a hairline point');
    expect(k().line[8]).not.toBe(100);
    // kept and read back; the cover made from it
    const back = parseDocument(ed.saveText());
    expect(back.ok).toBe(true);
    expect(back.document.scalps[0].line[2]).toBe(40);
    expect(convertDocument(back.document).length).toBeGreaterThan(0);
    ed.plainScalpOutline(scalp.id);
    expect('line' in k()).toBe(false);
    ed.undo(); ed.undo(); ed.undo(); ed.undo();
    expect(ed.saveText()).toBe(start);
  });
});

describe('the root area', () => {
  it('keeps its cells as hex, four to a digit, and reads them back', () => {
    const a = newRootArea(C);
    expect(a.on).toHaveLength((ROOT_AREA.rows * ROOT_AREA.cols) / 4);
    expect(areaSize(a)).toBe(0);
    const cells = cellsOf(a);
    cells[0] = 1; cells[5] = 1; cells[cells.length - 1] = 1;
    const b = withCells(a, cells);
    expect(b.on.slice(0, 2)).toBe('84');
    expect(cellsOf(b)).toEqual(cells);
    expect(areaSize(b)).toBe(3);
    expect(rootAreaProblem(b)).toBe(null);
    expect(rootAreaProblem({ ...b, on: b.on.slice(1) })).toMatch(/cells/);
    expect(rootAreaProblem({ ...b, on: b.on.replace('8', 'g') })).toMatch(/cells/);
    expect(rootAreaProblem({ ...b, centre: [0, 0] })).toMatch(/centre/);
  });

  it('finds the cell a point lies in, the cell\'s direction lying in it', () => {
    const a = newRootArea(C);
    for (const i of [0, 71, 72, 500, 1296, 2591]) expect(cellAt(a, cellDir(a, i).map((v, k) => C[k] + v * R))).toBe(i);
    expect(cellAt(a, onHead(1, 0))).toBe(0); // the top row, straight ahead
    expect(cellAt(a, C)).toBe(-1);
  });

  it('is painted within the brush\'s reach on the head, and rubbed out', () => {
    let a = newRootArea(C);
    const p = onHead(60, 30), r1 = paintArea(a, p, 0.015);
    a = r1.area;
    expect(r1.changed).toBeGreaterThan(3);
    const cells = cellsOf(a);
    for (let i = 0; i < cells.length; i++) {
      const d = cellDir(a, i), q = d.map((v, k) => C[k] + v * R), dist = Math.acos(Math.min(1, ((q[0] - C[0]) * (p[0] - C[0]) + (q[1] - C[1]) * (p[1] - C[1]) + (q[2] - C[2]) * (p[2] - C[2])) / (R * R))) * R;
      if (dist < 0.012) expect(cells[i]).toBe(1);
      if (dist > 0.016) expect(cells[i]).toBe(0);
    }
    expect(rootsHere(a, p)).toBe(true);
    expect(rootsHere(a, onHead(60, -30))).toBe(false);
    expect(paintArea(a, p, 0.015).changed).toBe(0); // again: nothing new
    const r2 = paintArea(a, p, 0.03, false);
    expect(areaSize(r2.area)).toBe(0);
    // a brush smaller than a cell still paints the cell under it
    expect(areaSize(paintArea(newRootArea(C), p, 0.001).area)).toBe(1);
  });

  it('is taken from a hairline, and mirrored across the head\'s middle', () => {
    const a = areaFromHairline(newRootArea(C), { front: 40, side: 80, back: 100 });
    expect(rootsHere(a, onHead(30, 0))).toBe(true);
    expect(rootsHere(a, onHead(50, 0))).toBe(false); // the forehead, below 40° in front
    expect(rootsHere(a, onHead(75, 90))).toBe(true);
    expect(rootsHere(a, onHead(95, 180))).toBe(true);
    expect(rootsHere(a, onHead(105, 180))).toBe(false);
    const one = paintArea(newRootArea(C), onHead(70, 60), 0.01).area, both = mirroredArea(one);
    expect(rootsHere(both, onHead(70, -60))).toBe(true);
    expect(areaSize(both)).toBe(2 * areaSize(one));
    expect(rootsHere(null, onHead(170, 0))).toBe(true); // nothing painted: everywhere may root
  });

  it('names the locks rooted outside it, leaving out a crown\'s curves; none when nothing is painted', () => {
    const doc = newDocument();
    const inside = addCurve(doc, [onHead(30, 0, 0.002), onHead(60, 0, 0.01), onHead(90, 0, 0.02)]);
    const outside = addCurve(doc, [onHead(100, 0, 0.002), onHead(120, 0, 0.01)]);
    expect(rootsOutside(doc)).toEqual([]);
    doc.rootArea = areaFromHairline(newRootArea(C), { front: 50, side: 85, back: 105 });
    expect(rootsOutside(doc)).toEqual([outside.id]);
    // a crown low on the back of the head: its parting line, lower connector and curves are a surface, not locks
    addCrown(doc, { part: [onHead(100, 160), onHead(100, 200)], rad: [[onHead(115, 165), onHead(100, 165)], [onHead(115, 195), onHead(100, 195)]] });
    expect(doc.crowns).toHaveLength(1);
    expect(rootsOutside(doc)).toEqual([outside.id]);
    expect(validateDocument(doc).ok).toBe(true);
    expect(inside.id).not.toBe(outside.id);
    // shown as dots on the head, one a painted cell
    const pts = areaPoints(doc.rootArea, () => R, 0.001);
    expect(pts).toHaveLength(areaSize(doc.rootArea));
    expect(Math.hypot(pts[0][0] - C[0], pts[0][1] - C[1], pts[0][2] - C[2])).toBeCloseTo(R + 0.001, 9);
  });

  it('is painted in the editor one step a stroke, both sides at once, kept with the hairstyle, and undone', () => {
    const doc = hairDoc();
    const ed = editorOn(doc);
    const start = ed.saveText();
    expect(ed.paintRoots(onHead(40, 30), 0.012, { centre: C, mirror: true })).toBeGreaterThan(0);
    ed.paintRoots(onHead(45, 35), 0.012, { centre: C, mirror: true });
    ed.commitRoots();
    expect(ed.ui.undoName).toBe('Paint Roots');
    const a = ed.document.rootArea;
    expect(rootsHere(a, onHead(40, -30))).toBe(true); // the mirror
    const back = parseDocument(ed.saveText());
    expect(back.ok).toBe(true);
    expect(back.document.rootArea).toEqual(a);
    ed.paintRoots(onHead(40, 30), 0.005, { on: false, centre: C });
    ed.commitRoots(false);
    expect(ed.ui.undoName).toBe('Rub Out Roots');
    expect(rootsHere(ed.document.rootArea, onHead(40, 30))).toBe(false);
    ed.undo(); ed.undo();
    expect(ed.saveText()).toBe(start);
    // from the hairline (no cover: the usual one), then cleared
    ed.rootsFromHairline(C);
    expect(ed.ui.undoName).toBe('Root Area from the Hairline');
    expect(rootsHere(ed.document.rootArea, onHead(30, 0))).toBe(true);
    ed.clearRoots();
    expect(ed.document.rootArea).toBeUndefined();
    // a broken area is refused when read
    expect(validateDocument({ ...ed.document, rootArea: { centre: C, rows: 36, cols: 72, on: 'zz' } }).ok).toBe(false);
  });

  it('selects the locks rooted outside, and says so when a lock is drawn off it', () => {
    const doc = newDocument();
    const off = addCurve(doc, [onHead(110, 0, 0.002), onHead(130, 0, 0.01)]);
    addCurve(doc, [onHead(30, 0, 0.002), onHead(70, 0, 0.01)]);
    const ed = editorOn(doc);
    expect(ed.selectRootsOutside()).toEqual([]);
    expect(ed.ui.message).toMatch(/No root area/);
    ed.rootsFromHairline(C);
    expect(ed.selectRootsOutside()).toEqual([off.id]);
    expect(ed.sel.curves).toEqual([off.id]);
    const drawn = ed.addStroke([onHead(120, 90, 0.002), onHead(140, 90, 0.01)]);
    expect(ed.ui.message).toBe(`${drawn.name} roots outside the root area (Paint Roots shows it); Curves › Select Locks Rooted Outside finds such locks`);
    ed.addStroke([onHead(30, 90, 0.002), onHead(60, 90, 0.01)]);
    expect(ed.ui.message).toBe('');
  });

  it('changes nothing the locks make', () => {
    const doc = hairDoc();
    const before = JSON.stringify(convertDocument(doc));
    doc.rootArea = areaFromHairline(newRootArea(C));
    expect(JSON.stringify(convertDocument(doc))).toBe(before);
  });
});
