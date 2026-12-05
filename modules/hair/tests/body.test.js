// Keeping drawn hair outside the body (gap plan B1, src/core/body.js), on a body whose answer is known: a sphere of
// 10 cm, seen from the front. The way between points kept out, the curve the document makes through them too; a line
// that stays outside unchanged; a body that always says "inside" still ends.
import { describe, it, expect } from 'vitest';
import { between, outsidePath, outsideCurve, curveSamples, sphereBody } from '../src/core/body.js';
import { newDocument, addCurve } from '../src/core/document.js';
import { sampleCurves } from '../src/core/wall.js';

const R = 0.1, C = [0, 0, 0], lift = 0.002;
const rOf = (p) => Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2]);
const front = sphereBody(C, R, [0, 0, -1], lift); // the camera in front (+z), looking back
// the least distance from the centre along the straight ways between points
function deepest(points) {
  let m = Infinity;
  for (let i = 1; i < points.length; i++) for (let k = 0; k <= 50; k++) { const t = k / 50; m = Math.min(m, rOf(points[i - 1].map((v, d) => v + (points[i][d] - v) * t))); }
  return m;
}

describe('keeping hair outside the body', () => {
  it('puts points on the surface facing the view where a span goes in, until no span does', () => {
    // over the top of the sphere, from above-behind to below-in-front: the straight way goes through the middle
    const a = [0.02, 0.13, -0.04], b = [0.03, -0.12, 0.05];
    expect(deepest([a, b])).toBeLessThan(R);
    const path = outsidePath([a, b], front);
    expect(path.length).toBeGreaterThan(2);
    expect(path[0]).toBe(a);
    expect(path.at(-1)).toBe(b);
    for (const p of path.slice(1, -1)) { expect(rOf(p)).toBeGreaterThan(R); expect(p[2]).toBeGreaterThan(0); } // the side seen
    expect(deepest(path)).toBeGreaterThan(R - 0.002); // the chords: within 2 mm of the surface at most
    for (let i = 1; i < path.length; i++) expect(front.hits(path[i - 1], path[i]).length).toBe(0);
  });

  it('keeps the curve the document makes through the points outside too, not only the straight ways', () => {
    const a = [0.02, 0.13, -0.04], b = [0.03, -0.12, 0.05], c = [0.03, -0.2, 0.07];
    const path = outsidePath([a, b, c], front);
    const doc = newDocument();
    const curve = addCurve(doc, path);
    const samples = sampleCurves(doc).get(curve.id);
    expect(Math.min(...samples.map(rOf))).toBeGreaterThan(R); // 100.9 mm at the lowest
    const raw = newDocument(), c0 = addCurve(raw, [a, b, c]);
    expect(Math.min(...sampleCurves(raw).get(c0.id).map(rOf))).toBeLessThan(0.03); // without: through the middle
  });

  it('puts a point where the curve swings into the body though no straight way does', () => {
    // a stroke hugging the sphere, stepping in and out (found by search): every straight way outside, the curve not
    const pts = [[0.0884, 0.0581, 0.0137], [0.0441, 0.0884, 0.0297], [0.0647, 0.0816, 0.0547], [0.0516, 0.0751, 0.0761], [0.0186, 0.0915, 0.0552]];
    const low = (p) => Math.min(...curveSamples(p).map((x) => rOf(x.p)));
    expect(outsidePath(pts, front)).toEqual(pts);
    expect(low(pts)).toBeLessThan(R - 0.0015); // 98.1 mm
    const out = outsideCurve(pts, front);
    expect(out.length).toBe(pts.length + 1);
    expect(low(out)).toBeGreaterThan(R); // 100.35 mm
    expect(outsideCurve([[0.12, 0.05, 0], [0.13, -0.05, 0.01], [0.12, -0.15, 0.02]], front)).toHaveLength(3); // nothing to do
  });

  it('leaves a line that stays outside as it was', () => {
    const line = [[0.12, 0.05, 0], [0.13, -0.05, 0.01], [0.12, -0.15, 0.02]];
    const out = outsidePath(line, front);
    expect(out).toEqual(line);
    expect(out).not.toBe(line);
    expect(outsidePath(line, null)).toEqual(line);
    expect(between([0, 0.2, 0], [0, 0.2, 0.001], front)).toEqual([]); // shorter than the floor
  });

  it('ends on a body that always says the way goes in', () => {
    let calls = 0;
    const stubborn = { hits: () => { calls++; return [{ t: 0.4 }, { t: 0.6 }]; }, facing: (p) => [p[0] + 0.01, p[1], p[2]] };
    const out = outsidePath([[0, 0.3, 0], [0, -0.3, 0]], stubborn);
    expect(out.length).toBeLessThan(40);
    expect(calls).toBeLessThan(40);
    // and a span the view can't reach (facing misses) gets nothing put in
    expect(outsidePath([[0, 0.3, 0], [0, -0.3, 0]], { hits: () => [{ t: 0.5 }], facing: () => null })).toHaveLength(2);
  });

  it('moves a point that is inside forward along the view onto the surface, the last one too', () => {
    // seen from the front: the first on the surface (lifted 2 mm), the second straight back from it, inside
    const a = [0.06, 0.06, 0.0549], b = [0.06, 0.06, 0.03], c = [0.08, 0.02, 0.07];
    expect(front.hits(a, b).length).toBe(1);
    const out = outsidePath([a, b, c], front);
    expect(out).not.toContain(b);
    expect(out[0]).toBe(a);
    expect(out.at(-1)).toBe(c);
    for (let k = 1; k < out.length; k++) expect(front.hits(out[k - 1], out[k]).length).toBe(0);
    // a last point inside (drawn on the plane past the body) comes forward to the surface, where it is seen
    const end = [0.06, 0.0, 0.05];
    const kept = outsidePath([c, end], front);
    const last = kept.at(-1);
    expect([last[0], last[1]]).toEqual([end[0], end[1]]); // the same place on screen
    expect(rOf(last)).toBeGreaterThan(R);
    expect(last[2]).toBeGreaterThan(end[2]);
  });

  it('leaves out a point the way to which goes in where nothing can be put between, but never the last', () => {
    // a body that says each way crosses twice and can offer nothing between
    const flat = { hits: () => [{ t: 0.4 }, { t: 0.6 }], facing: () => null };
    const pts = [[0, 0, 0], [0, -0.05, 0], [0, -0.1, 0]];
    expect(outsidePath(pts, flat)).toEqual([pts[0], pts[2]]);
  });
});
