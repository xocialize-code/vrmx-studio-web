// Proportional editing (gap plan B13, src/core/proportional.js): a move drags the anchors near it with a falloff,
// measured along the locks or straight, roots held, a mirrored group's seam kept shut.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, addCurve, addCurveFrom, appendAnchor, serializeDocument, parseDocument } from '../src/core/document.js';
import { FALLOFFS, distancesFrom, proportionalWeights, proportionalMove, onMirrorPlane, rootsOf, crownAnchors } from '../src/core/proportional.js';
import { keepOff } from '../src/core/sculpt.js';
import { createEditor } from '../src/editor.js';

// two locks hanging side by side 5 mm apart, eight anchors 10 mm apart each, behind the head
function twoLocks() {
  const doc = newDocument();
  const a = addCurve(doc, Array.from({ length: 8 }, (_, i) => [0, 0.1 - i * 0.01, -0.1]));
  const b = addCurve(doc, Array.from({ length: 8 }, (_, i) => [0.005, 0.1 - i * 0.01, -0.1]));
  return { doc, a, b };
}
const W = (list) => new Map(list);

describe('proportional editing', () => {
  it('has falloffs from 1 at the moving anchors to 0 at the reach', () => {
    for (const f of Object.values(FALLOFFS)) { expect(f(0)).toBeCloseTo(1, 12); expect(f(1)).toBeCloseTo(0, 12); }
    expect(FALLOFFS.smooth(0.5)).toBeCloseTo(0.5, 12);
    expect(FALLOFFS.sharp(0.5)).toBeLessThan(FALLOFFS.linear(0.5));
    expect(FALLOFFS.round(0.5)).toBeGreaterThan(FALLOFFS.linear(0.5));
  });

  it('measures along the lock, so the lock beside it stays; straight through space, it follows', () => {
    const { doc, a, b } = twoLocks();
    const tip = a.anchors[7];
    const along = distancesFrom(doc, [tip], 0.035);
    expect([...along.keys()].sort()).toEqual([a.anchors[4], a.anchors[5], a.anchors[6]].sort());
    expect(along.get(a.anchors[5])).toBeCloseTo(0.02, 9);
    expect(b.anchors.some((id) => along.has(id))).toBe(false);
    const straight = distancesFrom(doc, [tip], 0.035, { along: false });
    expect(straight.get(b.anchors[7])).toBeCloseTo(0.005, 9);
    expect(straight.has(b.anchors[4])).toBe(true);
  });

  it('turns a lock\'s end in smoothly, from nothing at the held root to all of it at the tip', () => {
    const { doc, a } = twoLocks();
    const tip = a.anchors[7], reach = 0.08; // reaches the root (70 mm along), which is held
    const w = proportionalWeights(doc, [tip], { radius: reach });
    expect(w.some(([id]) => id === a.anchors[0])).toBe(false);
    const start = new Map(a.anchors.map((id) => [id, doc.anchors[id].slice()]));
    const delta = [0, 0, 0.02];
    const moved = W(proportionalMove(start, w, delta));
    const along = a.anchors.map((id) => (id === tip ? 0.02 : moved.has(id) ? moved.get(id)[2] - start.get(id)[2] : 0));
    expect(along[0]).toBe(0);
    for (let i = 1; i < 8; i++) expect(along[i]).toBeGreaterThan(along[i - 1]); // rising all the way, no kink
    expect(along[6]).toBeLessThan(0.02);
  });

  it('doesn\'t pass through a held root to a lock rooted on the same anchor, unless the roots are free', () => {
    const doc = newDocument();
    const host = addCurve(doc, [[-0.02, 0.1, -0.1], [0, 0.1, -0.1], [0.02, 0.1, -0.1]]); // a hairline
    const root = host.anchors[1];
    const lock = addCurveFrom(doc, root);
    appendAnchor(doc, lock.id, [0, 0.09, -0.1]);
    appendAnchor(doc, lock.id, [0, 0.08, -0.1]);
    expect(rootsOf(doc).has(root)).toBe(true);
    const tip = lock.anchors.at(-1);
    const held = proportionalWeights(doc, [tip], { radius: 0.05 });
    expect(held.map(([id]) => id)).toEqual([lock.anchors[1]]); // the hairline neither moves nor passes it on
    const free = proportionalWeights(doc, [tip], { radius: 0.05, holdRoots: false });
    expect(free.some(([id]) => id === host.anchors[0])).toBe(true);
  });

  it('goes round a closed curve both ways', () => {
    const doc = newDocument();
    const ring = addCurve(doc, Array.from({ length: 8 }, (_, i) => [0.03 * Math.cos((i * Math.PI) / 4), 0.1, 0.03 * Math.sin((i * Math.PI) / 4)]));
    ring.closed = true;
    const d = distancesFrom(doc, [ring.anchors[1]], 0.03);
    expect(d.has(ring.anchors[0]) && d.has(ring.anchors[2])).toBe(true);
    const fromFirst = distancesFrom(doc, [ring.anchors[0]], 0.03, { blocked: new Set() });
    expect(fromFirst.has(ring.anchors[7])).toBe(true); // across the closing join
  });

  it('keeps a mirrored group\'s middle anchors on the plane, and its moves off the head', () => {
    const doc = newDocument();
    doc.groups[0].sym = true;
    const c = addCurve(doc, [[0, 0.1, -0.1], [0, 0.09, -0.105], [0.01, 0.08, -0.11]]);
    const plane = onMirrorPlane(doc);
    expect(plane.has(c.anchors[0]) && plane.has(c.anchors[1]) && !plane.has(c.anchors[2])).toBe(true);
    const start = new Map(c.anchors.map((id) => [id, doc.anchors[id].slice()]));
    const [[, p]] = proportionalMove(start, [[c.anchors[1], 0.5]], [0.01, 0.002, 0], plane);
    expect(p).toEqual([0, 0.091, -0.105]);
    // kept off a sphere of 0.1 m about the origin: an anchor dragged in stops at the surface (plus the 3 mm gap)
    const head = { centre: [0, 0, 0], radius: () => 0.1 };
    const out = keepOff([[c.anchors[2], [0.01, 0.05, -0.05]]], head, undefined, (id) => start.get(id));
    expect(Math.hypot(...out[0][1])).toBeCloseTo(0.103, 6);
  });

  it('moves a wall lock as one, across its wall, and leaves the crown where it is', () => {
    const doc = parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
    const w = doc.walls[0], a = doc.curves.find((c) => c.id === w.a), b = doc.curves.find((c) => c.id === w.b);
    const ids = proportionalWeights(doc, [a.anchors.at(-1)], {}).map(([id]) => id);
    expect(ids).toContain(b.anchors.at(-1)); // the wall's other curve follows (18.8 mm away)
    expect(ids).toContain(a.anchors.at(-2));
    const crown = crownAnchors(doc);
    expect(crown.size).toBeGreaterThan(20);
    // straight through space from the lock anchor nearest the crown: nothing of the crown moves
    let best = null;
    for (const c of doc.curves) if (!c.anchors.some((id) => crown.has(id))) for (const id of c.anchors.slice(1)) for (const q of crown) {
      const d = Math.hypot(...doc.anchors[id].map((v, i) => v - doc.anchors[q][i]));
      if (!best || d < best.d) best = { id, d };
    }
    const near = proportionalWeights(doc, [best.id], { along: false });
    expect(near.length).toBeGreaterThan(0);
    expect(near.some(([id]) => crown.has(id))).toBe(false);
  });

  it('names its undo step for what moved', () => {
    const { doc, a } = twoLocks();
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const tip = a.anchors[7], w = proportionalWeights(ed.document, [tip], { radius: 0.03 });
    const start = new Map([tip, ...w.map(([id]) => id)].map((id) => [id, ed.document.anchors[id].slice()]));
    ed.setAnchors([[tip, [0, 0.03, -0.08]], ...proportionalMove(start, w, [0, 0, 0.02])]);
    ed.commitMove(1, w.length);
    expect(ed.ui.undoName).toBe(`Move anchor and ${w.length} near it`);
    ed.undo();
    expect(ed.document.anchors[a.anchors[6]]).toEqual(doc.anchors[a.anchors[6]]);
  });
});
