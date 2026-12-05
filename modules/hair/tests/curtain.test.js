// The curtain (gap plan B3, src/core/curtain.js) on a head whose answer is known: a sphere of 10 cm about [0, 0.09, 0].
// Its roots and their order, the hanging curves, the hem, the walls in a chain, a curtain on a crown's connector, the
// conversion (the hem kept, faces out), and the editor (one undo step).
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addCrown, validateDocument, getGroup } from '../src/core/document.js';
import { makeCurtain, planCurtain, curtainRun, curtainLengths, drape, CURTAIN_DEFAULTS } from '../src/core/curtain.js';
import { scalpField, headSurface } from '../src/core/scalp.js';
import { placeCrown, crownMesh } from '../src/core/crown.js';
import { sampleCurves } from '../src/core/wall.js';
import { convertDocument, lockTables } from '../src/core/convert.js';
import { createEditor } from '../src/editor.js';

const R = 0.1, C = [0, 0.09, 0];
const stageField = { rows: 36, cols: 72, r: new Float32Array(36 * 72).fill(R) };
const field = () => scalpField(stageField, C);
const surface = () => headSurface(field());
const rOf = (p) => Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2]);
// a point on the sphere: `polar` degrees down from the top, `az` degrees round from straight ahead (+x to the left)
const on = (polar, az) => { const t = (polar * Math.PI) / 180, a = (az * Math.PI) / 180; return [C[0] + R * Math.sin(t) * Math.sin(a), C[1] + R * Math.cos(t), C[2] + R * Math.sin(t) * Math.cos(a)]; };
// a hairline across the forehead: five anchors from the left temple to the right
function fringeDoc() {
  const doc = newDocument();
  const line = addCurve(doc, [-50, -25, 0, 25, 50].map((az) => on(40, az)));
  return { doc, line };
}

describe('the curtain', () => {
  it('hangs each curve off the head, the gap above it, for its length, then falls straight', () => {
    const s = surface(), gap = CURTAIN_DEFAULTS.gap;
    const line = drape(on(40, 0), 0.12, s, { gap });
    let L = 0;
    for (let i = 1; i < line.length; i++) L += Math.hypot(...line[i].map((v, k) => v - line[i - 1][k]));
    expect(L).toBeCloseTo(0.12, 4);
    for (const p of line.slice(1)) expect(rOf(p)).toBeGreaterThan(R + gap - 1e-6); // never inside
    expect(line.at(-1)[1]).toBeLessThan(line[0][1] - 0.05); // it went down
    // from the side of the head, below its widest point: straight down, no drift
    const side = drape(on(100, 90), 0.1, s, { gap });
    const tail = side.slice(-10);
    for (const p of tail) { expect(p[0]).toBeCloseTo(tail[0][0], 6); expect(p[2]).toBeCloseTo(tail[0][2], 6); }
  });

  it('shapes the hem: straight, pointed, round, alternate', () => {
    expect(curtainLengths(5, { length: 0.1, hem: 0 })).toEqual([0.1, 0.1, 0.1, 0.1, 0.1]);
    const p = curtainLengths(5, { length: 0.1, hem: 0.04, shape: 'point' });
    expect(p[2]).toBeCloseTo(0.14, 9); expect(p[0]).toBeCloseTo(0.1, 9); expect(p[1]).toBeCloseTo(0.12, 9);
    const r = curtainLengths(5, { length: 0.1, hem: 0.04, shape: 'round' });
    expect(r[1]).toBeCloseTo(0.1 + 0.04 * Math.SQRT1_2, 9);
    expect(curtainLengths(4, { length: 0.1, hem: 0.03, shape: 'alternate' }).map((v) => +v.toFixed(3))).toEqual([0.1, 0.07, 0.1, 0.07]);
    expect(Math.min(...curtainLengths(3, { length: 0.02, hem: -0.15 }))).toBeGreaterThanOrEqual(0.01);
  });

  it('takes the run in order: along its curve, or round the head (a back curtain wraps past straight behind)', () => {
    const { doc, line } = fringeDoc();
    const ids = line.anchors;
    const along = curtainRun(doc, { anchors: [ids[3], ids[1], ids[2]] });
    expect(along).toEqual({ ids: [ids[1], ids[2], ids[3]], host: line.id });
    expect(curtainRun(doc, { anchors: [ids[4], ids[0], ids[2]] }).host).toBeNull(); // not next to each other there
    const back = newDocument();
    const loose = [150, -150, 170, -170, 180].map((az) => addCurve(back, [on(60, az), on(70, az)]).anchors[0]);
    const order = curtainRun(back, { anchors: loose }, C).ids.map((id) => Math.round((Math.atan2(back.anchors[id][0], back.anchors[id][2]) * 180) / Math.PI));
    expect(order).toEqual([150, 170, 180, -170, -150]);
  });

  it('puts the roots between onto the hairline itself, which hardly moves', () => {
    const { doc, line } = fringeDoc();
    const before = sampleCurves(doc).get(line.id);
    const r = makeCurtain(doc, { curve: line.id }, { between: 1 }, surface());
    expect(r.curves).toHaveLength(9);
    expect(line.anchors).toEqual(r.roots); // in order along it
    const after = sampleCurves(doc).get(line.id);
    const off = after.map((p) => Math.min(...before.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))));
    expect(Math.max(...off)).toBeLessThan(0.0015); // 0.9 mm: the curve is smoothed through its anchors
    // a chain of walls, its own group with open tips, coloured as the hair
    expect(r.walls.map((w) => [w.a, w.b])).toEqual(r.curves.slice(0, -1).map((c, i) => [c.id, r.curves[i + 1].id]));
    expect(r.walls.every((w) => w.segs === 2 && w.bulge === 0.12)).toBe(true);
    expect(r.group.name).toBe('Curtain 1');
    expect(r.group.conv.tip).toBe('open');
    expect(r.group.color).toBe(doc.groups[0].color);
    expect(validateDocument(doc).ok).toBe(true);
  });

  it('keeps each curve to its own length and its own root: a pointed hem isn\'t pulled along the hairline', () => {
    const { doc, line } = fringeDoc();
    const r = makeCurtain(doc, { curve: line.id }, { between: 0, length: 0.06, hem: 0.05, shape: 'point' }, surface());
    const [lock] = lockTables(doc).filter((l) => l.group === r.group.id);
    expect(lock.curves.length).toBe(5);
    const S = sampleCurves(doc);
    for (const id of lock.curves) {
      const rows = lock.table.rows.get(id), P = S.get(id);
      const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      expect(d(rows[0], P[0])).toBeLessThan(1e-4); // starts at its root
      expect(d(rows.at(-1), P.at(-1))).toBeLessThan(1e-4); // ends at its own tip
    }
    const g = convertDocument(doc).find((x) => x.group === r.group.id);
    const area = (f) => { const [a, b, c] = f.map((i) => g.pos[i]); const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]); };
    expect(Math.min(...g.faces.map(area))).toBeGreaterThan(1e-9);
  });

  it('faces away from the head, on a shallow fringe and on a back that wraps round', () => {
    for (const azs of [[-20, -10, 0, 10, 20], [100, 140, 180, 220, 260]]) {
      const doc = newDocument();
      const line = addCurve(doc, azs.map((az) => on(azs[0] === -20 ? 40 : 70, az)));
      const r = makeCurtain(doc, { curve: line.id }, { length: 0.1 }, surface());
      const g = convertDocument(doc).find((x) => x.group === r.group.id);
      let out = 0;
      for (const f of g.faces) {
        const [a, b, c] = f.map((i) => g.pos[i]);
        const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
        const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const m = f.reduce((s, i) => s.map((v, k) => v + g.pos[i][k] / f.length), [0, 0, 0]);
        if (n[0] * (m[0] - C[0]) + n[1] * (m[1] - C[1]) + n[2] * (m[2] - C[2]) > 0) out++;
      }
      expect(out / g.faces.length).toBeGreaterThan(0.95);
    }
  });

  it('starts on the crown when hung from its lower connector, and the crown meets it', () => {
    const doc = newDocument();
    const { crown } = addCrown(doc, placeCrown({ scale: 0.0125, back: [0, 0.17, -0.1] }), { step: 0.0094 });
    const low = doc.curves.find((c) => c.id === crown.low);
    const before = crownMesh(doc, crown, sampleCurves(doc), { step: 0.0094 }).info.loops;
    const r = makeCurtain(doc, { anchors: low.anchors.slice(2, 7) }, { between: 1, length: 0.2 }, surface());
    expect(r.curves).toHaveLength(9);
    for (const c of r.curves) expect(low.anchors).toContain(c.anchors[0]);
    const m = crownMesh(doc, crown, sampleCurves(doc), { step: 0.0094 });
    expect(m).not.toBeNull();
    expect(m.info.loops).not.toBe(before);
    expect(validateDocument(doc).ok).toBe(true);
  });

  it('refuses too few roots, and plans without changing the document', () => {
    const { doc, line } = fringeDoc();
    expect(makeCurtain(doc, { anchors: [line.anchors[0]] }, {}, surface())).toBeNull();
    const before = JSON.stringify(doc);
    expect(planCurtain(doc, { curve: line.id }, {}, surface()).lines).toHaveLength(9);
    expect(JSON.stringify(doc)).toBe(before);
  });

  it('is one undo step in the editor', () => {
    const m = new Map(), storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    const ed = createEditor({ storage, key: 'curtain-test' });
    const line = ed.addStroke([-50, -25, 0, 25, 50].map((az) => on(40, az)));
    const id = (line && line.id) || ed.document.curves[0].id;
    const before = JSON.stringify(ed.document);
    ed.select('curve', id);
    const r = ed.makeCurtain(field());
    expect(r.curves).toHaveLength(9);
    expect(getGroup(ed.document, r.group.id).sel).toBeUndefined();
    ed.undo();
    expect(JSON.stringify(ed.document)).toBe(before);
  });
});
