// Closed loops (PRD H2-9): a profile lock along a closed curve goes round with no seam and no ends, such as a bun's
// ring. Its frames are carried round and their turn taken back, so the last ring is the first; its shape runs out from
// the join and back; it stays on the head, without a spring chain. A loop takes only a profile lock.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addTube, addWall, addRibbon, splitCurve, validateDocument, serializeDocument, parseDocument, loopProblem, removeItems, weldAnchors } from '../src/core/document.js';
import { framesAlong, tubeMesh, tubeRings, maskPlaces, MASK_N } from '../src/core/tube.js';
import { sampleCurves } from '../src/core/wall.js';
import { convertDocument } from '../src/core/convert.js';
import { rigDocument } from '../src/core/rig.js';
import { hairItem } from '../src/core/export.js';
import { createEditor } from '../src/editor.js';
import { checkItem } from '@vrmxa-core/checker.js';

const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A bun's ring on top of the head: six anchors round a circle 30 mm across, a little uneven in height. */
const ring = (k = 6) => Array.from({ length: k }, (_, i) => { const t = (2 * Math.PI * i) / k; return [0.03 * Math.cos(t), 0.19 + 0.006 * Math.sin(3 * t), -0.03 + 0.03 * Math.sin(t)]; });
function bun({ closed = true } = {}) {
  const doc = newDocument(), c = addCurve(doc, ring());
  c.closed = closed;
  const u = addTube(doc, c.id, { radius: 0.006 });
  return { doc, c, u };
}
const meshOf = (doc, u, closed = true) => tubeMesh(u, sampleCurves(doc).get(u.curve), { center: [0, 0.09, 0], closed });
/** Edges used by only one face. */
const freeEdges = (faces) => {
  const n = new Map();
  for (const f of faces) f.forEach((a, i) => { const b = f[(i + 1) % f.length], k = a < b ? `${a}_${b}` : `${b}_${a}`; n.set(k, (n.get(k) || 0) + 1); });
  return [...n.values()].filter((v) => v === 1).length;
};

describe('closed loops', () => {
  it('carries the frames round a loop and takes the turn back, so the last frame is the first', () => {
    const n = 200, P = Array.from({ length: n }, (_, i) => { const t = (2 * Math.PI * i) / (n - 1); return [0.5 * Math.cos(t), 0.5 * Math.sin(t) + 0.3 * Math.sin(2 * t), 0.87 + 0.2 * Math.cos(3 * t)]; });
    const open = framesAlong(P), shut = framesAlong(P, [0, 0, 0], { closed: true });
    const ang = (F) => (Math.acos(Math.min(1, dot(F[0].N, F[n - 1].N))) * 180) / Math.PI;
    expect(ang(open)).toBeGreaterThan(1); // the holonomy: 3° on this loop
    expect(ang(shut)).toBeLessThan(1e-4);
    expect(dot(shut[0].T, shut[n - 1].T)).toBeCloseTo(1, 9); // the tangent across the join
    for (const f of shut) { expect(Math.abs(dot(f.N, f.T))).toBeLessThan(1e-9); expect(Math.hypot(...f.N)).toBeCloseTo(1, 9); }
  });

  it('makes a ring with no seam and no ends: every edge shared, the join no wider than any other step', () => {
    const { doc, u } = bun();
    u.r = [0.006, 0.006, 0.006];
    const m = meshOf(doc, u);
    expect(m.closed).toBe(true);
    expect(m.faces).toHaveLength(m.rows * m.cols); // no caps, the last row of faces joining the last ring to the first
    expect(freeEdges(m.faces)).toBe(0);
    const step = (k, k1) => d(m.cent[k], m.cent[k1]), steps = m.cent.map((_, k) => step(k, (k + 1) % m.rows));
    expect(steps.at(-1)).toBeLessThan(1.6 * Math.max(...steps.slice(0, -1)));
    expect(steps.at(-1)).toBeGreaterThan(0.4 * Math.min(...steps.slice(0, -1)));
    // the profile doesn't jump at the join: the first and last rings are as alike as two neighbours
    const ringStep = (a, b) => Math.max(...Array.from({ length: m.cols }, (_, j) => d(m.pos[a * m.cols + j], m.pos[b * m.cols + j])));
    const typical = Math.max(...Array.from({ length: m.rows - 1 }, (_, k) => ringStep(k, k + 1)));
    expect(ringStep(m.rows - 1, 0)).toBeLessThan(1.6 * typical);
    // no tip narrowing: the far side as thick as the join
    const thick = (k) => Math.max(...Array.from({ length: m.cols }, (_, j) => d(m.pos[k * m.cols + j], m.cent[k])));
    expect(thick(Math.floor(m.rows / 2))).toBeCloseTo(thick(0), 3);
    // the faces face out of the ring's tube
    let out = 0;
    for (const f of m.faces) { const c = f.map((i) => m.pos[i]); const k = Math.floor(f[0] / m.cols); const mid = c.reduce((s, p) => s.map((v, q) => v + p[q] / 4), [0, 0, 0]); const nrm = (() => { const a = c[2].map((v, q) => v - c[0][q]), b = c[3].map((v, q) => v - c[1][q]); return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; })(); out += Math.sign(dot(nrm, mid.map((v, q) => v - m.cent[k][q]))); }
    expect(out).toBe(m.faces.length);
  });

  it('runs its shape out from the join and back: the radius graph alike on both sides of the far point', () => {
    const { doc, u } = bun();
    u.r = [0.004, 0.006, 0.009]; // the root's radius at the join, the tip's on the far side
    const R = tubeRings(u, sampleCurves(doc).get(u.curve), { center: [0, 0.09, 0], closed: true });
    expect(R.shares[0]).toBe(0);
    expect(Math.max(...R.shares)).toBeGreaterThan(0.95);
    const rad = R.rings.map((r, k) => Math.max(...r.map((p) => d(p, R.cent[k]))));
    const far = R.shares.indexOf(Math.max(...R.shares));
    expect(rad[far]).toBeGreaterThan(1.8 * rad[0]);
    // two rings at the same share on either side are the same size
    const k = Math.floor(far / 2), mate = R.shares.reduce((b, s, i) => (i > far && Math.abs(s - R.shares[k]) < Math.abs(R.shares[b] - R.shares[k]) ? i : b), far + 1);
    expect(rad[mate]).toBeCloseTo(rad[k], 3);
  });

  it('is an open lock again without `closed`, or on a curve that isn\'t closed', () => {
    const shut = bun();
    const asked = meshOf(shut.doc, shut.u, false);
    expect(asked.closed).toBeUndefined();
    expect(freeEdges(asked.faces)).toBeGreaterThan(0);
    const { doc, u } = bun({ closed: false });
    const open = meshOf(doc, u, true); // asked for a loop, but the samples don't come back to the start
    expect(open.closed).toBeUndefined();
    expect(freeEdges(open.faces)).toBeGreaterThan(0); // the open root
  });

  it('stays on the head without a spring chain, its V from 0 at the join to 1 on the far side, and exports clean', async () => {
    const { doc } = bun();
    const other = addCurve(doc, [[0.05, 0.15, 0.05], [0.07, 0.1, 0.06], [0.08, 0.05, 0.06]]);
    addTube(doc, other.id, { radius: 0.005 });
    expect(validateDocument(doc).ok).toBe(true);
    const hair = rigDocument(doc);
    expect(hair.rig.springs).toHaveLength(1); // the open lock's only
    const g = hair.groups.find((x) => x.mesh.vertexCount > 0), uvs = g.mesh.uvs, w = g.mesh.skinWeight, j = g.mesh.skinIndex;
    const loopVerts = convertDocument(doc)[0];
    expect(loopVerts.tubes).toBe(2);
    let onHead = 0, vs = [];
    for (let i = 0; i < g.mesh.vertexCount; i++) if (j[i * 4] === 0 && w[i * 4] === 1) { onHead++; vs.push(uvs[i * 2 + 1]); }
    expect(onHead).toBeGreaterThan(100);
    expect(Math.min(...vs)).toBe(0);
    expect(Math.max(...vs)).toBeGreaterThan(0.95);
    const { bytes } = await hairItem(doc, { name: 'Bun ring', meta: { authors: ['test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' } });
    expect((await checkItem(bytes)).filter((p) => p.severity === 'error')).toEqual([]);
  });

  it('twists by the same share as its shape: the weights out from the join and back, Smooth wraps placing loops by it', () => {
    expect(maskPlaces(0, MASK_N, true)).toEqual([0, 1]);
    expect(maskPlaces(MASK_N - 1, MASK_N, true)).toEqual([0.5, 0.5]);
    expect(maskPlaces(MASK_N - 1, MASK_N)).toEqual([1]);
    const { doc, u } = bun();
    // a twist only on the far side of the ring: its weights near the mask's end
    const mask = Array.from({ length: MASK_N }, (_, i) => (i > 0.8 * (MASK_N - 1) ? 1 : 0));
    u.twist = { deg: 360, mask, smooth: true };
    const line = sampleCurves(doc).get(u.curve), plain = { ...u, twist: undefined };
    const R = tubeRings(u, line, { center: [0, 0.09, 0], closed: true }), P = tubeRings(plain, line, { center: [0, 0.09, 0], closed: true });
    expect(R.rings.length).toBeGreaterThan(P.rings.length); // loops put in where it turns
    // …and only on the far side (shares over 0.75), not by the plain share near the join's other side
    const extra = R.shares.filter((s) => !P.shares.some((q) => Math.abs(q - s) < 1e-9));
    expect(extra.length).toBeGreaterThan(0);
    expect(Math.min(...extra)).toBeGreaterThan(0.75);
  });

  it('opens a loop that loses anchors below three, and drops an anchor welded onto its first', () => {
    const doc = newDocument(), c = addCurve(doc, ring(3));
    c.closed = true;
    addTube(doc, c.id, { radius: 0.006 });
    removeItems(doc, [c.anchors[1]]);
    expect(doc.curves[0].closed).toBe(false);
    expect(validateDocument(doc).ok).toBe(true);
    const d2 = newDocument(), c2 = addCurve(d2, ring(5));
    c2.closed = true;
    weldAnchors(d2, [c2.anchors[0], c2.anchors[4]]);
    expect(d2.curves[0].anchors).toHaveLength(4);
    expect(new Set(d2.curves[0].anchors).size).toBe(4);
    expect(d2.curves[0].closed).toBe(true);
    expect(validateDocument(d2).ok).toBe(true);
  });

  it('lifts a loop fully with the group\'s volume, the join too', () => {
    const { doc, u } = bun();
    const flat = meshOf(doc, u), lifted = tubeMesh(u, sampleCurves(doc).get(u.curve), { center: [0, 0.09, 0], closed: true, conv: { volume: 0.004 } });
    const rise = (v) => d(lifted.pos[v], flat.pos[v]);
    expect(rise(0)).toBeCloseTo(0.004, 6);
    expect(rise(Math.floor(flat.rows / 2) * flat.cols)).toBeCloseTo(0.004, 6);
  });
});

describe('what a loop can carry', () => {
  it('takes only a profile lock: no wall, flat lock, crown or braid, and at least 3 anchors', () => {
    const doc = newDocument();
    const two = addCurve(doc, [[0, 0.2, 0], [0, 0.1, 0.05]]);
    expect(loopProblem(doc, two.id)).toMatch(/3 anchors/);
    const a = addCurve(doc, ring()), b = addCurve(doc, ring().map((p) => [p[0], p[1] - 0.01, p[2]]));
    expect(loopProblem(doc, a.id)).toBe(null);
    addWall(doc, a.id, b.id);
    expect(loopProblem(doc, a.id)).toMatch(/wall/);
    const f = addCurve(doc, ring());
    addRibbon(doc, f.id);
    expect(loopProblem(doc, f.id)).toMatch(/flat lock/);
    // once closed, no wall, flat lock or split takes it
    const c = addCurve(doc, ring()), e = addCurve(doc, ring());
    c.closed = true;
    expect(addWall(doc, c.id, e.id)).toBe(null);
    expect(addRibbon(doc, c.id)).toBe(null);
    expect(splitCurve(doc, c.id, c.anchors[2])).toBe(null);
  });

  it('is checked when the hairstyle is read', () => {
    const { doc, c } = bun();
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.curves[0].closed).toBe(true);
    const short = structuredClone(doc);
    short.curves[0].anchors = short.curves[0].anchors.slice(0, 2);
    expect(validateDocument(short).errors.map((x) => x.path)).toContain('curves[0].closed');
    const braided = structuredClone(doc);
    braided.tubes[0].braid = { hand: 1 };
    expect(validateDocument(braided).errors.map((x) => x.path)).toContain('tubes[0].braid');
    const walled = structuredClone(doc), o = addCurve(walled, ring().map((p) => [p[0], p[1] - 0.01, p[2]]));
    walled.walls.push({ id: 'w9', group: c.group, name: 'Wall 9', a: c.id, b: o.id });
    expect(validateDocument(walled).errors.map((x) => x.message)).toContainEqual(expect.stringMatching(/closed curve/));
  });

  it('closes and opens in the editor, one undo step each, and says why it can\'t', () => {
    const doc = newDocument(), c = addCurve(doc, ring()), two = addCurve(doc, [[0, 0.2, 0], [0, 0.1, 0.05]]);
    addTube(doc, c.id, { radius: 0.006 });
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const t0 = ed.saveText();
    expect(ed.setCurveClosed(c.id, true)).toBe(true);
    expect(ed.ui.undoName).toBe('Close the Loop');
    expect(ed.document.curves[0].closed).toBe(true);
    ed.select('curve', c.id);
    expect(ed.makeBraid()).toBe(null);
    expect(ed.ui.message).toMatch(/braid needs ends/);
    expect(ed.setCurveClosed(c.id, false)).toBe(true);
    expect(ed.ui.undoName).toBe('Open the Loop');
    ed.undo();
    expect(ed.document.curves[0].closed).toBe(true);
    ed.undo();
    expect(ed.saveText()).toBe(t0);
    expect(ed.setCurveClosed(two.id, true)).toBe(false);
    expect(ed.ui.message).toMatch(/3 anchors/);
  });
});
