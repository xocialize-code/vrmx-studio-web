// The scalp cover (gap plan B4, src/core/scalp.js) on a head whose answer is known: a sphere of 10 cm about
// [0, 0.09, 0]. Its mesh, the hairline, the faces facing out, the document, the conversion and the rig.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addScalp, removeItems, validateDocument, parseDocument, serializeDocument, getGroup } from '../src/core/document.js';
import { scalpField, scalpMesh, hairlineAt, SCALP_DEFAULTS } from '../src/core/scalp.js';
import { convertDocument } from '../src/core/convert.js';
import { rigDocument } from '../src/core/rig.js';
import { createEditor } from '../src/editor.js';

const R = 0.1, C = [0, 0.09, 0];
// a stage-style head field of the sphere (rows × cols directions, r in metres)
const stageField = { rows: 36, cols: 72, r: new Float32Array(36 * 72).fill(R) };
const field = () => scalpField(stageField, C);
const polarOf = (p) => Math.acos((p[1] - C[1]) / Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2])) * (180 / Math.PI);
const azOf = (p) => Math.atan2(p[0] - C[0], p[2] - C[2]);
function hairDoc() {
  const doc = newDocument();
  addCurve(doc, [[0, 0.17, 0.08], [0, 0.12, 0.11], [0, 0.07, 0.12]]); // one curve, so the first group has hair
  return doc;
}
function windingBad(g) {
  const seen = new Map();
  for (const f of g.faces) f.forEach((a, k) => { const key = `${a}_${f[(k + 1) % f.length]}`; seen.set(key, (seen.get(key) || 0) + 1); });
  return [...seen.values()].filter((n) => n > 1).length;
}

describe('the scalp cover', () => {
  it('resamples the stage field small, in millimetres', () => {
    const f = field();
    expect(f.rows * f.cols).toBe(18 * 36);
    expect(f.r.every((v) => v === 100)).toBe(true);
    expect(f.centre).toEqual(C);
  });

  it('sits the gap above the head, from the top down to the hairline, and nowhere below it', () => {
    const s = { ...SCALP_DEFAULTS, field: field() };
    const m = scalpMesh(s);
    const off = m.pos.map((p) => Math.abs(Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2]) - (R + s.gap)));
    expect(Math.max(...off)).toBeLessThan(1e-9);
    expect(m.pos[0][1]).toBeCloseTo(C[1] + R + s.gap, 9); // the pole, at the top
    for (const p of m.pos.slice(1)) expect(polarOf(p)).toBeLessThanOrEqual(hairlineAt(s, azOf(p)) + 1e-6);
    // the hairline itself: front, side and back as set
    expect(hairlineAt(s, 0)).toBeCloseTo(s.front, 9);
    expect(hairlineAt(s, Math.PI / 2)).toBeCloseTo(s.side, 9);
    expect(hairlineAt(s, Math.PI)).toBeCloseTo(s.back, 9);
  });

  it('faces out, with every edge used once each way', () => {
    const m = scalpMesh({ ...SCALP_DEFAULTS, field: field() });
    for (const f of m.faces) {
      const [a, b, c] = f.map((i) => m.pos[i]);
      const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
      const mid = f.reduce((s, i) => s.map((v, k) => v + m.pos[i][k] / f.length), [0, 0, 0]);
      expect(n[0] * (mid[0] - C[0]) + n[1] * (mid[1] - C[1]) + n[2] * (mid[2] - C[2])).toBeGreaterThan(0);
    }
    expect(windingBad(m)).toBe(0);
  });

  it('fills a direction the field missed from its ring, rather than pulling in', () => {
    const f = field();
    f.r[5 * f.cols + 3] = -1;
    const m = scalpMesh({ ...SCALP_DEFAULTS, field: f });
    const off = m.pos.map((p) => Math.abs(Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2]) - (R + SCALP_DEFAULTS.gap)));
    expect(Math.max(...off)).toBeLessThan(1e-9);
  });

  it('reads a ray that passed the head and hit the body as a miss, so the cover doesn\'t reach for the shoulders', () => {
    const f = field();
    for (let i = 10; i < 18; i++) f.r[i * f.cols + 9] = 400; // below the left ear, at the side: the shoulder
    const s = { ...SCALP_DEFAULTS, side: 120, back: 140, field: f };
    const m = scalpMesh(s);
    const far = Math.max(...m.pos.map((p) => Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2])));
    expect(far).toBeCloseTo(R + s.gap, 9);
  });

  it('is kept in the document, coloured as the hair, and checked', () => {
    const doc = hairDoc();
    const { scalp, group } = addScalp(doc, field());
    expect(group.name).toBe('Scalp 1');
    expect(group.color).toBe(doc.groups[0].color);
    expect(validateDocument(doc).ok).toBe(true);
    const again = parseDocument(serializeDocument(doc));
    expect(again.ok).toBe(true);
    expect(again.document.scalps[0]).toEqual(scalp);
    // refused: a gap of 5 cm, a field of the wrong size
    expect(validateDocument({ ...doc, scalps: [{ ...scalp, gap: 0.05 }] }).ok).toBe(false);
    expect(validateDocument({ ...doc, scalps: [{ ...scalp, field: { ...scalp.field, r: [1, 2, 3] } }] }).ok).toBe(false);
    removeItems(doc, [scalp.id]);
    expect(doc.scalps).toHaveLength(0);
  });

  it('leaves a document without one as it was', () => {
    const doc = hairDoc();
    expect(serializeDocument(doc)).not.toContain('scalps');
  });

  it('converts and rigs on the head alone: no joints or springs added', () => {
    const doc = hairDoc();
    const before = rigDocument(doc);
    const { group } = addScalp(doc, field());
    const conv = convertDocument(doc).find((g) => g.group === group.id);
    expect(conv.scalps).toBe(1);
    const m = scalpMesh(doc.scalps[0]);
    expect(conv.pos.length).toBe(m.pos.length);
    const hair = rigDocument(doc);
    expect(hair.rig.joints.length).toBe(before.rig.joints.length);
    expect(hair.rig.springs.length).toBe(before.rig.springs.length);
    const g = hair.groups.find((x) => x.id === group.id);
    for (let i = 0; i < g.mesh.vertexCount; i++) { expect(g.mesh.skinIndex[i * 4]).toBe(0); expect(g.mesh.skinWeight[i * 4]).toBeCloseTo(1, 6); }
    expect(JSON.stringify(rigDocument(doc).groups.map((x) => [...x.mesh.positions]))).toBe(JSON.stringify(hair.groups.map((x) => [...x.mesh.positions])));
  });

  it('is added, taken away and brought back with undo in the editor, and the document stays valid', () => {
    const m = new Map(), storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    const ed = createEditor({ storage, key: 'scalp-test' });
    ed.addStroke([[0.06, 0.16, 0.09], [0.07, 0.11, 0.1], [0.08, 0.05, 0.1]]);
    const { scalp } = ed.addScalp(field());
    expect(ed.document.scalps).toHaveLength(1);
    expect(ed.removeScalp(scalp.id)).toBe(true);
    expect(ed.document.scalps).toHaveLength(0);
    expect(validateDocument(ed.document).ok).toBe(true);
    ed.undo();
    expect(ed.document.scalps[0]).toEqual(scalp);
    expect(validateDocument(ed.document).ok).toBe(true);
    // a stored project opens with its cover as it was
    expect(createEditor({ storage, key: 'scalp-test' }).document.scalps[0]).toEqual(scalp);
  });

  it('comes out once in a mirrored group', () => {
    const doc = hairDoc();
    const { group } = addScalp(doc, field());
    const plain = convertDocument(doc).find((g) => g.group === group.id);
    getGroup(doc, group.id).sym = true;
    const mirrored = convertDocument(doc).find((g) => g.group === group.id);
    expect(mirrored.pos.length).toBe(plain.pos.length);
    expect(mirrored.faces.length).toBe(plain.faces.length);
    expect(windingBad(mirrored)).toBe(0);
  });
});
