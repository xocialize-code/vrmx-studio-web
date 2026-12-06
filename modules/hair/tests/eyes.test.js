// The eye check (src/core/eyes.js) on a made-up face: a skin plane with two eye openings, the eye whites 5 mm behind
// it. Hair 3 mm in front of an eye is inside the socket; a fringe 15 mm in front, or a lock on the temple beside the
// eye's corner, is not. Move clear moves a lock's anchors at eye height and leaves its root.
import { describe, it, expect } from 'vitest';
import { eyeCheck, clearEyes } from '../src/core/eyes.js';
import { convertDocument } from '../src/core/convert.js';
import * as D from '../src/core/document.js';

const SKIN_Z = 0.075, EYE_Z = 0.07, CELL = 0.0025;
const OPEN = [[0.02, 0.06, 0.045, 0.075], [-0.045, 0.06, -0.02, 0.075]]; // x0, y0, x1, y1
const quad = (out, a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);

function face() {
  const skin = [], white = [];
  for (let x = -0.08; x < 0.08 - 1e-9; x += CELL) {
    for (let y = 0.02; y < 0.12 - 1e-9; y += CELL) {
      const cx = x + CELL / 2, cy = y + CELL / 2;
      if (OPEN.some(([x0, y0, x1, y1]) => cx > x0 && cx < x1 && cy > y0 && cy < y1)) continue;
      quad(skin, [x, y, SKIN_Z], [x + CELL, y, SKIN_Z], [x + CELL, y + CELL, SKIN_Z], [x, y + CELL, SKIN_Z]);
    }
  }
  for (const [x0, y0, x1, y1] of OPEN) quad(white, [x0 - 0.001, y0 - 0.001, EYE_Z], [x1 + 0.001, y0 - 0.001, EYE_Z], [x1 + 0.001, y1 + 0.001, EYE_Z], [x0 - 0.001, y1 + 0.001, EYE_Z]);
  return { white: Float32Array.from(white), iris: new Float32Array(0), skin: Float32Array.from(skin) };
}

/** A stand-in for convertDocument: each curve a flat strip 6 mm wide facing the viewer, its faces made by the curve. */
const strips = (doc) => doc.curves.map((c) => {
  const pts = c.anchors.map((a) => doc.anchors[a]);
  return { group: c.group, pos: pts.flatMap((p) => [[p[0] - 0.003, p[1], p[2]], [p[0] + 0.003, p[1], p[2]]]), faces: pts.slice(1).map((_, i) => [2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2]), src: pts.slice(1).map(() => ({ curve: c.id })) };
});
const getCurveAnchors = (doc, id) => D.getCurve(doc, id).anchors.map((x) => doc.anchors[x]);
const line = (x, z, ys = [0.11, 0.09, 0.0675, 0.05, 0.03]) => ys.map((y) => [x, y, z]);
/** Outside the head, as the page's head field keeps moved anchors: 2 mm off the skin, or off the eye white in an opening. */
const keepOut = (p) => {
  const open = OPEN.some(([x0, y0, x1, y1]) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1), z = (open ? EYE_Z : SKIN_Z) + 0.002;
  return p[2] < z ? [p[0], p[1], z] : p;
};

describe('the eye check', () => {
  it('names a lock inside the socket, 3 mm in front of the eye', () => {
    const doc = D.newDocument();
    const c = D.addCurve(doc, line(0.031, EYE_Z + 0.003));
    const r = eyeCheck(doc, strips(doc), face());
    expect(r.clear).toBe(false);
    expect(r.locks).toHaveLength(1);
    expect(r.locks[0]).toMatchObject({ kind: 'curve', id: c.id, curves: [c.id], movable: true, eyes: ['left'] });
    expect(r.locks[0].angles).toContain(0);
    expect(r.locks[0].gap).toBeCloseTo(0.003, 4);
    expect(r.views.find((v) => v.angle === 0).left).toBeGreaterThan(50);
    expect(r.views.find((v) => v.angle === 0).right).toBe(0);
  });

  it('names hair just behind the eye white too (inside the eyeball), so sinking a lock into it doesn\'t read as clear', () => {
    const doc = D.newDocument();
    D.addCurve(doc, line(0.031, EYE_Z - 0.002));
    expect(eyeCheck(doc, strips(doc), face()).locks).toHaveLength(1);
  });

  it('reads clear for a fringe 15 mm in front, and for a lock on the temple beside the eye, from every angle', () => {
    const doc = D.newDocument();
    D.addCurve(doc, line(0.031, EYE_Z + 0.015));
    D.addCurve(doc, line(0.05, SKIN_Z + 0.002));
    D.addCurve(doc, line(-0.05, SKIN_Z + 0.002));
    const r = eyeCheck(doc, strips(doc), face());
    expect(r.clear).toBe(true);
    expect(r.views.every((v) => v.left === 0 && v.right === 0)).toBe(true);
    expect(r.rays).toBeGreaterThan(1000);
  });

  it('names a mirrored lock\'s own curve for both eyes (convertDocument\'s faces)', () => {
    const doc = D.newDocument();
    doc.groups[0].sym = true;
    const c = D.addCurve(doc, line(0.031, EYE_Z + 0.0035));
    D.addTube(doc, c.id, { radius: 0.0015 });
    const r = eyeCheck(doc, convertDocument(doc), face());
    expect(r.locks.map((l) => l.id)).toEqual([c.id]);
    expect(r.locks[0].eyes).toEqual(['left', 'right']);
  });

  it('names a wall lock by both its curves, and moves both', () => {
    const doc = D.newDocument();
    const a = D.addCurve(doc, line(0.029, EYE_Z + 0.003)), b = D.addCurve(doc, line(0.035, EYE_Z + 0.003));
    const w = D.addWall(doc, a.id, b.id);
    // a stand-in wall: the strip between the two curves, its faces made by the wall
    const wall = (d) => { const p = (c) => getCurveAnchors(d, c); const A = p(a.id), B = p(b.id); return [{ group: a.group, pos: [...A, ...B], faces: A.slice(1).map((_, i) => [i, i + 1, A.length + i + 1, A.length + i]), src: A.slice(1).map(() => ({ wall: w.id })) }]; };
    const r = eyeCheck(doc, wall(doc), face());
    expect(r.locks).toHaveLength(1);
    expect(r.locks[0]).toMatchObject({ kind: 'wall', id: w.id, curves: [a.id, b.id], name: `${a.name} + ${b.name}`, movable: true });
    const cl = clearEyes(doc, { eyes: face(), convert: wall, keepOut });
    expect(cl.cleared).toBe(true);
    const moved = new Set(cl.moves.map(([id]) => id));
    expect(moved.has(a.anchors[2]) && moved.has(b.anchors[2])).toBe(true);
  });

  it('says a crown or scalp cover in the socket can\'t be moved', () => {
    const doc = D.newDocument();
    const m = strips({ curves: [{ id: 'x', group: doc.groups[0].id, anchors: ['a', 'b'] }], anchors: { a: [0.031, 0.08, EYE_Z + 0.002], b: [0.031, 0.055, EYE_Z + 0.002] } });
    m[0].src = m[0].src.map(() => ({ scalp: 's1' }));
    const r = eyeCheck(doc, m, face());
    expect(r.locks[0]).toMatchObject({ kind: 'scalp', movable: false });
    const cl = clearEyes(doc, { eyes: face(), convert: () => m });
    expect(cl.cleared).toBe(false);
    expect(cl.moves).toEqual([]);
    expect(cl.unmovable).toHaveLength(1);
  });
});

describe('moving hair clear of the eyes', () => {
  it('moves the lock\'s anchors at eye height out and away until the check reads clear, and leaves its root', () => {
    const doc = D.newDocument();
    const c = D.addCurve(doc, line(0.031, EYE_Z + 0.003));
    D.addCurve(doc, line(0.031, EYE_Z + 0.015)); // a fringe in front: stays
    const was = structuredClone(doc.anchors);
    const r = clearEyes(doc, { eyes: face(), convert: strips, keepOut });
    expect(r.before.locks.map((l) => l.id)).toEqual([c.id]);
    expect(r.cleared).toBe(true);
    expect(r.after.clear).toBe(true);
    expect(doc.anchors).toEqual(was); // the document isn't changed
    const moved = new Map(r.moves);
    expect(moved.has(c.anchors[0])).toBe(false); // the root
    const mid = moved.get(c.anchors[2]); // at eye height
    expect(mid[0]).toBeGreaterThan(was[c.anchors[2]][0]);
    expect(mid[2]).not.toBeCloseTo(was[c.anchors[2]][2], 4);
    expect(mid[1]).toBe(was[c.anchors[2]][1]);
    for (const p of moved.values()) expect(keepOut(p)).toEqual(p); // kept out of the head
    // the move tapers: the anchor 20 mm above the eye moves less than the one at its height
    expect(Math.abs((moved.get(c.anchors[1])?.[0] ?? was[c.anchors[1]][0]) - was[c.anchors[1]][0])).toBeLessThan(mid[0] - was[c.anchors[2]][0]);
    expect(r.locks.map((l) => l.key)).toEqual([`curve:${c.id}`]);
    // applied, the check agrees
    const after = structuredClone(doc);
    for (const [a, p] of r.moves) after.anchors[a] = p;
    expect(eyeCheck(after, strips(after), face()).clear).toBe(true);
  });

  it('says so when it can\'t clear within its reach', () => {
    const doc = D.newDocument();
    D.addCurve(doc, line(0.031, EYE_Z + 0.003));
    const r = clearEyes(doc, { eyes: face(), convert: strips, step: 0.0005, most: 0.0005 });
    expect(r.cleared).toBe(false);
    expect(r.after.locks).toHaveLength(1);
  });
});
