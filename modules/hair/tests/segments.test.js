// A profile lock's mesh budget (PRD H2-22, src/core/segments.js): the points round it (its curved profile edges split)
// and its loop length, per lock; absent, it meshes as before.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addTube, bakeMirror, serializeDocument, parseDocument, validateDocument } from '../src/core/document.js';
import { tubeMesh, profilesOf } from '../src/core/tube.js';
import { cornersOf, splitProfiles, pointsAround, curvedEdges, setSegments, segmentsOf, stepOf, segProblem, SEG_LIMITS } from '../src/core/segments.js';
import { convertDocument } from '../src/core/convert.js';
import { sampleCurves } from '../src/core/wall.js';
import { createEditor } from '../src/editor.js';
import { hairItem } from '../src/core/export.js';
import { checkItem } from '@vrmxa-core/checker.js';

const strand = (x = 0.06) => Array.from({ length: 4 }, (_, i) => [x + 0.01 * i, 0.16 - 0.05 * i, 0.09 + 0.004 * i]);
function locks(n = 3, profile = 'Circle') {
  const doc = newDocument(), g = doc.groups[0];
  const curves = Array.from({ length: n }, (_, i) => addCurve(doc, strand(0.03 + 0.012 * i), { group: g.id }));
  const samples = sampleCurves(doc);
  for (const c of curves) addTube(doc, c.id, { samples, profile });
  return { doc, g, curves };
}
const lineOf = (doc, u) => sampleCurves(doc).get(u.curve);

describe('splitting a profile\'s curved edges', () => {
  it('knows corners from curves', () => {
    expect(cornersOf(profilesOf('Quad'))).toEqual([true, true, true, true]);
    expect(cornersOf(profilesOf('Circle')).some(Boolean)).toBe(false); // 45° a point
    const half = cornersOf(profilesOf('Half circle'));
    expect(half[0] && half[half.length - 1]).toBe(true); // the flat side's ends
    expect(half.slice(1, -1).some(Boolean)).toBe(false);
  });

  it('cuts each curved edge, keeps the drawn points, and leaves straight ones alone', () => {
    const c = profilesOf('Circle'), s = splitProfiles(c, 3);
    expect(s[0]).toHaveLength(24);
    for (let j = 0; j < 8; j++) expect(s[0][j * 3]).toEqual(c[0][j]);
    // rounder: the new points lie further out than the octagon's edges, near the unit circle
    for (let j = 0; j < 24; j++) if (j % 3) expect(Math.hypot(...s[0][j])).toBeGreaterThan(0.95);
    expect(splitProfiles(profilesOf('Quad'), 4)[0]).toEqual(profilesOf('Quad')[0]);
    const h = splitProfiles(profilesOf('Half circle'), 2)[0];
    expect(h).toHaveLength(6 + 5); // five arc edges split, the flat side not
    expect(splitProfiles(c, 1)).toBe(c);
  });

  it('keeps a mirrored profile the mirror image', () => {
    const P = profilesOf('Half circle').map((Q) => Q.map(([x, y]) => [x * 0.7 + 0.1 * y, y]));
    const M = P.map((Q) => Q.map(([x, y]) => [-x, y]).reverse());
    const a = splitProfiles(P, 3)[1], b = splitProfiles(M, 3)[1];
    const back = b.map(([x, y]) => [-x, y]).reverse();
    // the reversed list starts one point on: line them up on the first drawn point
    const k = back.findIndex((q) => Math.hypot(q[0] - a[0][0], q[1] - a[0][1]) < 1e-12);
    expect(k).toBeGreaterThanOrEqual(0);
    for (let j = 0; j < a.length; j++) { const q = back[(j + k) % back.length]; expect(q[0]).toBeCloseTo(a[j][0], 12); expect(q[1]).toBeCloseTo(a[j][1], 12); }
  });
});

describe('a profile lock\'s mesh budget', () => {
  it('meshes as before without one', () => {
    const { doc } = locks(1);
    const [u] = doc.tubes, before = tubeMesh(u, lineOf(doc, u));
    setSegments(doc, [u], { split: 1, step: null });
    expect(u.seg).toBeUndefined();
    expect(tubeMesh(u, lineOf(doc, u))).toEqual(before);
  });

  it('puts more points round a round lock, and its loops closer with a loop length of its own', () => {
    const { doc } = locks(1);
    const [u] = doc.tubes, line = lineOf(doc, u), plain = tubeMesh(u, line);
    expect(plain.cols).toBe(8);
    setSegments(doc, [u], { split: 4 });
    const round = tubeMesh(u, line);
    expect(round.cols).toBe(32);
    expect(round.rows).toBe(plain.rows);
    expect(pointsAround(u)).toBe(32);
    setSegments(doc, [u], { step: stepOf(doc, { group: u.group }) / 2 });
    const fine = tubeMesh(u, line);
    expect(fine.rows).toBeGreaterThan(plain.rows * 1.6);
    expect(fine.cols).toBe(32);
  });

  it('keeps every point of a thin round lock when converted (the weld takes only a point tip)', () => {
    const { doc } = locks(1);
    const [u] = doc.tubes;
    u.r = [0.001, 0.001, 0.001];
    setSegments(doc, [u], { split: 4 });
    const m = tubeMesh(u, lineOf(doc, u));
    const [out] = convertDocument(doc);
    expect(out.pos.length).toBe((m.rows - 1) * m.cols + 1); // the tip ring welded into one vertex, nothing else
  });

  it('meshes a mirrored lock as the mirror image', () => {
    const { doc, g } = locks(1, 'Half circle');
    const [u] = doc.tubes;
    u.rot = [20, 35, 50];
    setSegments(doc, [u], { split: 3 });
    bakeMirror(doc, g.id);
    const [a, b] = doc.tubes, ma = tubeMesh(a, lineOf(doc, a)), mb = tubeMesh(b, lineOf(doc, b));
    expect(b.seg).toEqual({ split: 3 });
    expect(mb.pos.length).toBe(ma.pos.length);
    const key = (p) => p.map((v) => v.toFixed(5)).join();
    const mirrored = new Set(mb.pos.map(([x, y, z]) => key([-x, y, z])));
    for (const p of ma.pos) expect(mirrored.has(key(p))).toBe(true);
  });

  it('reads and sets many locks\' budgets together; the group\'s loop length goes back to none', () => {
    const { doc, g } = locks(3);
    const step = stepOf(doc, doc.tubes[0]);
    expect(segmentsOf(doc, doc.tubes)).toMatchObject({ count: 3, split: { min: 1, max: 1 }, around: { min: 8, max: 8 }, own: 0, curved: 3 });
    setSegments(doc, doc.tubes.slice(0, 2), { split: 2, step: 0.005 });
    expect(segmentsOf(doc, doc.tubes)).toMatchObject({ split: { min: 1, max: 2 }, around: { min: 8, max: 16 }, own: 2 });
    setSegments(doc, doc.tubes, { step });
    expect(doc.tubes.map((u) => u.seg)).toEqual([{ split: 2 }, { split: 2 }, undefined]);
    setSegments(doc, doc.tubes, { split: 9, step: 1 });
    expect(doc.tubes[0].seg).toEqual({ split: SEG_LIMITS.split[1], step: SEG_LIMITS.step[1] });
    expect(curvedEdges(locks(1, 'Quad').doc.tubes[0])).toBe(0);
    expect(g.conv?.step ?? null).not.toBe(0.04); // the group's own is untouched
  });

  it('is saved and checked with the document', () => {
    const { doc } = locks(1);
    setSegments(doc, doc.tubes, { split: 3, step: 0.006 });
    const back = parseDocument(serializeDocument(doc));
    expect(back.ok).toBe(true);
    expect(back.document.tubes[0].seg).toEqual({ split: 3, step: 0.006 });
    expect(segProblem({ split: 5 })).toMatch(/split/);
    expect(segProblem({ step: 0.5 })).toMatch(/step/);
    expect(segProblem({ radial: 8 })).toMatch(/radial/);
    doc.tubes[0].seg = { split: 2.5 };
    expect(validateDocument(doc).errors.map((e) => e.path).join(' ')).toMatch(/seg/);
  });

  it('exports a mirrored, split lock as an item the reference checker passes', async () => {
    const { doc, g } = locks(2);
    setSegments(doc, doc.tubes, { split: 4, step: 0.005 });
    g.sym = true; // mirrored when converted, so the mirror weld runs too
    const { bytes } = await hairItem(doc, { meta: { authors: ['Hair Editor tests'], licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' }, name: 'Split test' });
    expect((await checkItem(bytes)).filter((p) => p.severity === 'error')).toEqual([]);
    const [out] = convertDocument(doc), m = tubeMesh(doc.tubes[0], lineOf(doc, doc.tubes[0]), { conv: { step: 0.0094 } });
    expect(out.pos.length).toBe(2 * 2 * ((m.rows - 1) * m.cols + 1)); // two locks and their mirrors, only the tips welded
  });

  it('is one undo step in the editor, and leaves a braid alone', () => {
    const ed = createEditor({ storage: null });
    const { doc, curves } = locks(2);
    doc.tubes[1].braid = { tight: 1, depth: 1, tail: 0.1, hand: 1 };
    ed.open(serializeDocument(doc));
    ed.setLockSegments(curves.map((c) => c.id), { split: 3 }, 'Split curved edges');
    expect(ed.document.tubes.map((u) => u.seg)).toEqual([{ split: 3 }, undefined]);
    expect(ed.ui.undoName).toBe('Split curved edges');
    ed.undo();
    expect(ed.document.tubes[0].seg).toBeUndefined();
  });
});
