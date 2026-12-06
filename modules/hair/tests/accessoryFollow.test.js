// Accessories that follow a lock (PRD H2-14; src/core/accessoryFollow.js): put on the hair they keep to the lock under
// them while it is edited, survive its deletion and its trip to a mesh and back, and go into the hair item skinned to
// its chain (a fixed lock: the head; a paired copy in a mirrored group: the mirrored chain).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createEditor } from '../src/editor.js';
import { getCurve } from '../src/core/document.js';
import { sampleCurves } from '../src/core/wall.js';
import { placeOf, lockFrame, lineFrame, nearestOn } from '../src/core/accessoryFollow.js';
import { qrot } from '../src/core/accessory.js';
import { hairGlb } from '../src/core/export.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const sampleText = () => readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8');
const near = (a, b, tol = 1e-6) => a.forEach((v, k) => expect(Math.abs(v - b[k])).toBeLessThan(tol));
// in the sample: c232 a profile lock in Sides (mirrored), c241 a profile lock in Fringe (not)
function setup(ref, share = 0.7) {
  const ed = createEditor({ storage: memory(), key: `follow-${ref}` });
  ed.open(sampleText());
  const d = ed.document, pts = sampleCurves(d).get(ref);
  const f = lineFrame(pts, share);
  const a = ed.addAccessory('ball-small', f.p, qrot(f.q, [0, 0, 1]), true);
  return { ed, a: () => ed.document.accessories.find((x) => x.id === a.id) };
}

describe('accessories that follow a lock', () => {
  it('puts one on the lock it is put on, how far along it', () => {
    for (const ref of ['c232', 'c241']) {
      const { a } = setup(ref, 0.7);
      expect(a().on.ref).toBe(ref);
      expect(a().on.at).toBeCloseTo(0.7, 2);
    }
    // put on the head (not the hair): no lock
    const ed = createEditor({ storage: memory(), key: 'follow-head' });
    ed.open(sampleText());
    expect(ed.addAccessory('ball-small', [0, 0.2, 0.1], [0, 1, 0], false).on).toBeUndefined();
  });

  it('moves with its lock while the lock is edited, and is settled there at the step', () => {
    const { ed, a } = setup('c241', 0.8);
    const before = placeOf(ed.document, a(), sampleCurves(ed.document)).pos.slice();
    const c = getCurve(ed.document, 'c241'), shift = [0.02, -0.01, 0.005];
    const moves = new Map(c.anchors.map((id) => [id, ed.document.anchors[id].map((v, k) => v + shift[k])]));
    ed.setAnchors(moves);
    const live = placeOf(ed.document, a(), sampleCurves(ed.document)).pos;
    near(live, before.map((v, k) => v + shift[k]), 1e-6); // the whole lock moved: the accessory with it
    ed.commitMove(c.anchors.length);
    near(a().pos, live, 1e-9); // settled: stored where it is now
    near(a().on.p, lockFrame(ed.document, a(), sampleCurves(ed.document)).p, 1e-9);
    // a bend: only the tip half moves, the accessory 80 % down goes with it, one 20 % down stays
    const tipIds = c.anchors.slice(Math.ceil(c.anchors.length / 2));
    const low = setup('c241', 0.15), lowBefore = placeOf(low.ed.document, low.a(), sampleCurves(low.ed.document)).pos.slice();
    low.ed.setAnchors(new Map(tipIds.map((id) => [id, low.ed.document.anchors[id].map((v, k) => v + (k === 2 ? 0.03 : 0))])));
    const lowNow = placeOf(low.ed.document, low.a(), sampleCurves(low.ed.document)).pos;
    expect(Math.hypot(...lowNow.map((v, k) => v - lowBefore[k]))).toBeLessThan(0.005);
  });

  it('stays where it was last seen when its lock is deleted, and Undo puts it back on the lock', () => {
    const { ed, a } = setup('c241', 0.7);
    const seen = a().pos.slice(), on = structuredClone(a().on);
    ed.clearSelection();
    ed.select('curve', 'c241');
    ed.deleteSelected();
    expect(getCurve(ed.document, 'c241')).toBeNull();
    expect(a().on).toBeUndefined();
    near(a().pos, seen, 1e-9);
    ed.undo();
    expect(a().on).toEqual(on);
  });

  it('goes with its lock to an editable mesh and back, where it was', () => {
    const { ed, a } = setup('c241', 0.6);
    const at = () => placeOf(ed.document, a(), sampleCurves(ed.document)).pos;
    const p0 = at().slice();
    const { made } = ed.makeMeshes(['c241']);
    expect(made.length).toBe(1);
    expect(a().on.ref).toBe(made[0]);
    near(at(), p0, 1e-9);
    const curves = ed.backToLocks(made);
    expect(a().on.ref).toBe(curves[0]);
    near(at(), p0, 1e-9);
  });

  it('can leave the lock for the head where it is, and come back to it', () => {
    const { ed, a } = setup('c241', 0.6);
    const p0 = a().pos.slice();
    ed.setAccessory(a().id, { follow: false }, 'Follow the head');
    expect(a().on).toBeUndefined();
    near(a().pos, p0, 1e-9);
    ed.setAccessory(a().id, { follow: true }, 'Follow the lock');
    expect(a().on.ref).toBe('c241');
  });

  it('is skinned to its lock\'s chain in the hair item: the head for a fixed lock, the mirrored chain for a paired copy', () => {
    const swing = setup('c241', 0.9);
    let hair = hairGlb(swing.ed.document, {}).hair;
    const names = (x) => x.joints.map((j) => hair.rig.joints[j].name || 'head');
    expect(names(hair.accessories[0]).some((n) => /^HairProfile_/.test(n))).toBe(true);
    swing.ed.setLockBones(['c241'], { swing: 'fixed' }, 'Fixed');
    hair = hairGlb(swing.ed.document, {}).hair;
    expect(hair.accessories[0].joints).toEqual([0]);
    // a pair on a lock of the mirrored Sides: the copy on the mirrored chain
    const pair = setup('c232', 0.9);
    pair.ed.setAccessory(pair.a().id, { mirror: true }, 'Pair accessory');
    hair = hairGlb(pair.ed.document, {}).hair;
    expect(hair.accessories.length).toBe(2);
    const [one, copy] = hair.accessories.map(names);
    expect(one.some((n) => /^HairProfile_\d+_/.test(n))).toBe(true);
    expect(copy.some((n) => /^HairProfile_\d+m_/.test(n))).toBe(true);
    // the copy sits on the mirrored lock: its middle reflected
    const c0 = hair.accessories[0].mesh.positions, c1 = hair.accessories[1].mesh.positions;
    expect(c1[0]).toBeCloseTo(-c0[0], 6);
    expect(nearestOn(sampleCurves(pair.ed.document).get('c232'), placeOf(pair.ed.document, pair.a(), sampleCurves(pair.ed.document)).pos).d).toBeLessThan(0.002);
  });

  it('follows the mirror image of a lock in a mirrored group, the half the document has no curves of', () => {
    const ed = createEditor({ storage: memory(), key: 'follow-flip' });
    ed.open(sampleText());
    const pts = sampleCurves(ed.document).get('c232').map((p) => [-p[0], p[1], p[2]]); // Sides' other half
    const f = lineFrame(pts, 0.85);
    const a = ed.addAccessory('ball-small', f.p, qrot(f.q, [0, 0, 1]), true);
    expect(a.on).toMatchObject({ ref: 'c232', flip: true });
    expect(a.on.at).toBeCloseTo(0.85, 2);
    // it moves with the lock's mirror image: the lock shifted +x, it shifts −x
    const c = getCurve(ed.document, 'c232'), before = placeOf(ed.document, a, sampleCurves(ed.document)).pos.slice();
    ed.setAnchors(new Map(c.anchors.map((id) => [id, ed.document.anchors[id].map((v, k) => v + (k === 0 ? 0.01 : 0))])));
    const now = placeOf(ed.document, a, sampleCurves(ed.document)).pos;
    near(now, [before[0] - 0.01, before[1], before[2]], 1e-6);
    // in the item: the mirrored chain
    const hair = hairGlb(ed.document, {}).hair;
    const names = hair.accessories[0].joints.map((j) => hair.rig.joints[j].name || 'head');
    expect(names.some((n) => /^HairProfile_\d+m_/.test(n))).toBe(true);
  });
});
