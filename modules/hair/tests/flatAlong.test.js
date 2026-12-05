// Graphs along a flat lock (PRD H2-17, src/core/ribbon.js ribFrame and core/along.js): width and twist from root to tip
// on top of the anchors' own widths and rotations, as profile locks have had since B10; a flat strip has no depth.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addRibbon, addTube, convertRibbon, bakeMirror, validateDocument, parseDocument, serializeDocument } from '../src/core/document.js';
import { ribFrame, ribbonMesh, ribAnchorVals, anchorSamples } from '../src/core/ribbon.js';
import { ALONG_SHAPES } from '../src/core/along.js';
import { sampleCurves, SAMPLES_PER_SPAN } from '../src/core/wall.js';
import { dist, dot } from '../src/core/vec.js';
import { createEditor } from '../src/editor.js';

const strand = (x = 0.06, z = 0.09) => Array.from({ length: 4 }, (_, i) => [x + 0.01 * i, 0.16 - 0.05 * i, z + 0.004 * i]);
function flat() {
  const doc = newDocument();
  const c = addCurve(doc, strand());
  const r = addRibbon(doc, c.id, { w: 0.006, view: [0, 0, 1] });
  r.tip = 0; // no narrowing tip, so the graph alone shapes the end
  return { doc, c, r };
}
const frame = (doc, c, r) => ribFrame(r, sampleCurves(doc).get(c.id), ribAnchorVals(r, c.anchors), anchorSamples(c.anchors.length, SAMPLES_PER_SPAN));
const mesh = (doc, c, r) => ribbonMesh(r, sampleCurves(doc).get(c.id), c.anchors, { per: SAMPLES_PER_SPAN });
const shape = (ch, name) => ALONG_SHAPES[ch][name].map((p) => p.slice());

describe('graphs along a flat lock', () => {
  it('meshes as before without one', () => {
    const { doc, c, r } = flat();
    const before = mesh(doc, c, r);
    r.along = undefined;
    expect(mesh(doc, c, r)).toEqual(before);
  });

  it('narrows it by a width graph, root to tip', () => {
    const { doc, c, r } = flat();
    const even = frame(doc, c, r);
    r.along = { width: shape('width', 'Taper') }; // 100 % at the root to 35 % at the tip
    const tapered = frame(doc, c, r);
    expect(tapered[0].w).toBeCloseTo(even[0].w, 9);
    expect(tapered.at(-1).w / even.at(-1).w).toBeCloseTo(0.35, 6);
    const m = mesh(doc, c, r), half = (k) => dist(m.pos[2 * k], m.pos[2 * k + 1]) / 2;
    expect(half(m.rows - 1)).toBeLessThan(half(0) * 0.4);
  });

  it('turns it by a twist graph, on top of its anchors\' rotations', () => {
    const { doc, c, r } = flat();
    const even = frame(doc, c, r);
    r.along = { twist: shape('twist', 'Half turn') };
    const turned = frame(doc, c, r);
    expect(dot(turned[0].A, even[0].A)).toBeCloseTo(1, 6); // the root as it was
    expect(dot(turned.at(-1).A, even.at(-1).A)).toBeCloseTo(-1, 3); // half a turn at the tip
    const mid = Math.floor(turned.length / 2);
    expect(Math.abs(dot(turned[mid].A, even[mid].A))).toBeLessThan(0.35); // about a quarter turn halfway
  });

  it('shapes split tips the same way', () => {
    const { doc, c, r } = flat();
    r.split = { n: 3, len: 0.2, spread: 0 };
    const even = mesh(doc, c, r);
    r.along = { width: shape('width', 'Taper') };
    const m = mesh(doc, c, r);
    expect(m.cols).toBe(even.cols);
    const span = (M) => { const k = M.rows - 2, row = M.pos.filter((_, v) => M.vrow[v] === k); return Math.max(...row.map((p) => dist(p, row[0]))); };
    expect(span(m)).toBeLessThan(span(even) * 0.6);
  });

  it('keeps the taper when made into curves and a wall', () => {
    const { doc, c, r } = flat();
    r.along = { width: shape('width', 'Taper') };
    const samples = sampleCurves(doc);
    const res = convertRibbon(doc, r.id, samples);
    expect(res).toBeTruthy();
    const [a, b] = doc.curves.slice(-2), A = a.anchors.map((id) => doc.anchors[id]), B = b.anchors.map((id) => doc.anchors[id]);
    expect(dist(A.at(-1), B.at(-1))).toBeLessThan(dist(A[0], B[0]) * 0.45);
  });

  it('twists a mirrored lock the other way round', () => {
    const { doc, r } = flat();
    r.along = { width: shape('width', 'Swell'), twist: shape('twist', 'Turn at the tip') };
    bakeMirror(doc, doc.groups[0].id);
    const m = doc.ribbons[1];
    expect(m.along.width).toEqual(r.along.width);
    expect(m.along.twist.map((p) => p[1])).toEqual(r.along.twist.map((p) => -p[1]));
  });

  it('is saved and checked: width and twist, never depth', () => {
    const { doc, r } = flat();
    r.along = { width: shape('width', 'Pinch'), twist: shape('twist', 'S turn') };
    const back = parseDocument(serializeDocument(doc));
    expect(back.ok).toBe(true);
    expect(back.document.ribbons[0].along).toEqual(r.along);
    r.along = { depth: shape('depth', 'Thin') };
    expect(validateDocument(doc).errors.map((e) => `${e.path} ${e.message}`).join()).toMatch(/along\.depth a flat lock has no depth/);
    r.along = { width: [[0, 1]] };
    expect(validateDocument(doc).ok).toBe(false);
  });

  it('is set with profile locks in one undo step; depth reaches the profile locks only', () => {
    const doc = newDocument();
    const c1 = addCurve(doc, strand(0.04)), c2 = addCurve(doc, strand(0.08));
    addRibbon(doc, c1.id, { w: 0.006, view: [0, 0, 1] });
    addTube(doc, c2.id, { samples: sampleCurves(doc) });
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    expect(ed.setLockAlong([c1.id, c2.id], 'width', shape('width', 'Taper'), 'Width: Taper')).toBe(2);
    expect(ed.document.ribbons[0].along.width).toEqual(shape('width', 'Taper'));
    expect(ed.document.tubes[0].along.width).toEqual(shape('width', 'Taper'));
    expect(ed.setLockAlong([c1.id, c2.id], 'depth', shape('depth', 'Thin'), 'Depth: Thin')).toBe(1);
    expect(ed.document.ribbons[0].along.depth).toBeUndefined();
    ed.undo();
    expect(ed.document.tubes[0].along.depth).toBeUndefined();
    ed.undo();
    expect(ed.document.ribbons[0].along).toBeUndefined();
  });
});
