// Length on many locks at once (src/core/length.js): each selected lock longer or shorter by the same amount in one step,
// its root and the part near it kept, the rest stretched along its own line. Challenge run 3 lengthened its strands by
// dragging every tip anchor (gap 3).
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addTube, addRibbon, serializeDocument } from '../src/core/document.js';
import { sampleCurves } from '../src/core/wall.js';
import { lengthPlan, lengthenMoves, lockLengths, lengthsOf, LENGTH_LIMITS } from '../src/core/length.js';
import { convertDocument } from '../src/core/convert.js';
import { createEditor } from '../src/editor.js';

const straight = (x, n = 5, len = 0.3) => Array.from({ length: n }, (_, i) => [x, 0.16 - (len * i) / (n - 1), 0.09]);
const bent = (x) => [[x, 0.16, 0.09], [x, 0.08, 0.11], [x + 0.02, 0.0, 0.12], [x + 0.06, -0.06, 0.12], [x + 0.11, -0.1, 0.11]];
const apply = (doc, moves) => { for (const [id, p] of moves) doc.anchors[id] = p; };
const near = (a, b, tol = 1e-9) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol;
// how far a point is from a polyline
function off(P, p) {
  let best = Infinity;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], ab = [0, 1, 2].map((k) => b[k] - a[k]), l2 = ab.reduce((s, v) => s + v * v, 0);
    const t = l2 ? Math.min(1, Math.max(0, [0, 1, 2].reduce((s, k) => s + (p[k] - a[k]) * ab[k], 0) / l2)) : 0;
    best = Math.min(best, Math.hypot(...[0, 1, 2].map((k) => a[k] + ab[k] * t - p[k])));
  }
  return best;
}

describe('length on many locks', () => {
  it('makes straight locks longer and shorter by the amount asked, the root and the part before From kept', () => {
    const doc = newDocument(), a = addCurve(doc, straight(0)), b = addCurve(doc, straight(0.03, 4, 0.2));
    const ids = [a.id, b.id], was = lockLengths(doc, ids), at0 = a.anchors.map((x) => doc.anchors[x].slice());
    const plan = lengthPlan(doc, ids, { from: 0.5 });
    apply(doc, lengthenMoves(plan, 0.1));
    const now = lockLengths(doc, ids);
    for (const id of ids) expect(now.get(id) - was.get(id)).toBeCloseTo(0.1, 6);
    expect(near(doc.anchors[a.anchors[0]], at0[0])).toBe(true); // the root
    expect(near(doc.anchors[a.anchors[1]], at0[1])).toBe(true); // a quarter down: before From
    expect(near(doc.anchors[a.anchors[2]], at0[2])).toBe(true); // on From itself
    expect(doc.anchors[a.anchors[4]][1]).toBeCloseTo(0.16 - 0.4, 9); // the tip carried on straight down
    // from the same plan, so this is 5 cm shorter than at first, not than a moment ago
    apply(doc, lengthenMoves(plan, -0.05));
    for (const [id, L] of lockLengths(doc, ids)) expect(L - was.get(id)).toBeCloseTo(-0.05, 6);
    apply(doc, lengthenMoves(plan, 0));
    a.anchors.forEach((x, i) => expect(doc.anchors[x]).toEqual(at0[i]));
  });

  it('keeps a bent lock on its own path, and carries the tip on along its own direction', () => {
    const doc = newDocument(), c = addCurve(doc, bent(0));
    const before = sampleCurves(doc).get(c.id), L0 = lockLengths(doc, [c.id]).get(c.id);
    const tipDir = (() => { const P = before, t = P.at(-1), q = P.at(-3), d = Math.hypot(...t.map((v, k) => v - q[k])); return t.map((v, k) => (v - q[k]) / d); })();
    const plan = lengthPlan(doc, [c.id]);
    // shorter: every anchor that moved lies on the old line
    apply(doc, lengthenMoves(plan, -0.08));
    for (const a of c.anchors) expect(off(before, doc.anchors[a])).toBeLessThan(1e-6);
    // longer: the tip is past the old one, along the old tip's direction
    apply(doc, lengthenMoves(plan, 0.1));
    const oldTip = before.at(-1), tip = doc.anchors[c.anchors.at(-1)], go = tip.map((v, k) => v - oldTip[k]);
    const along = go.reduce((s, v, k) => s + v * tipDir[k], 0);
    expect(along).toBeGreaterThan(0.09);
    expect(Math.hypot(...go.map((v, k) => v - along * tipDir[k]))).toBeLessThan(0.005);
    expect(lockLengths(doc, [c.id]).get(c.id) - L0).toBeCloseTo(0.1, 2); // the spline through the slid anchors: within a centimetre
  });

  it('stops shortening at the share kept, and leaves closed curves, roots and shared anchors alone', () => {
    const doc = newDocument(), c = addCurve(doc, straight(0)), host = addCurve(doc, straight(0.05));
    const closed = addCurve(doc, [[0.1, 0.1, 0.1], [0.12, 0.1, 0.1], [0.12, 0.08, 0.1], [0.1, 0.08, 0.1]]);
    closed.closed = true;
    // a branch starting on the host's third anchor: that anchor is shared, so lengthening the host leaves it
    const branch = addCurve(doc, [[0, 0, 0], [0.08, -0.1, 0.1]]);
    branch.anchors[0] = host.anchors[2];
    const shared = doc.anchors[host.anchors[2]].slice();
    const plan = lengthPlan(doc, [c.id, host.id, closed.id], { from: 0 });
    expect(plan.map((e) => e.id)).toEqual([c.id, host.id]);
    expect(plan[1].anchors.map((a) => a.id)).not.toContain(host.anchors[2]);
    apply(doc, lengthenMoves(plan, -5));
    expect(lockLengths(doc, [c.id]).get(c.id)).toBeCloseTo(0.3 * LENGTH_LIMITS.keep, 6);
    expect(doc.anchors[host.anchors[2]]).toEqual(shared);
    expect(lengthsOf(doc, [c.id, host.id])).toMatchObject({ count: 2 });
    expect(lengthsOf(doc, [])).toBe(null);
  });

  it('lengthens profile locks and flat locks alike, and the converted hair follows', () => {
    const doc = newDocument(), t = addCurve(doc, straight(0)), r = addCurve(doc, straight(0.04));
    addTube(doc, t.id, { samples: sampleCurves(doc) });
    addRibbon(doc, r.id);
    const low = (out) => Math.min(...out.flatMap((g) => g.pos.map((p) => p[1])));
    const before = convertDocument(doc);
    apply(doc, lengthenMoves(lengthPlan(doc, [t.id, r.id]), 0.1));
    expect(low(convertDocument(doc))).toBeLessThan(low(before) - 0.09);
  });
});

describe('the editor', () => {
  it('lengthens the selected locks live without adding up, as one undo step, and undo puts the text back', () => {
    const doc = newDocument(), cs = [0, 0.02, 0.04].map((x) => addCurve(doc, straight(x)));
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const ids = ed.document.curves.map((c) => c.id), t0 = ed.saveText();
    const L = () => [...lockLengths(ed.document, ids).values()];
    for (const by of [0.02, 0.05, 0.08]) ed.lengthenLocks(ids, by); // a slider's drag
    for (const v of L()) expect(v).toBeCloseTo(0.38, 6);
    expect(ed.lengthenLocks(ids, 0.08, {}, true)).toBe(3);
    expect(ed.ui.undoName).toBe('Lengthen 3 locks');
    for (const v of L()) expect(v).toBeCloseTo(0.38, 6);
    const t1 = ed.saveText();
    // the next change starts from there
    ed.lengthenLocks(ids, -0.1, {}, true);
    expect(ed.ui.undoName).toBe('Shorten 3 locks');
    for (const v of L()) expect(v).toBeCloseTo(0.28, 6);
    ed.undo();
    expect(ed.saveText()).toBe(t1);
    ed.undo();
    expect(ed.saveText()).toBe(t0);
    // a drag back to nothing leaves no step; a move made by other means between calls starts a new change
    ed.lengthenLocks(ids, 0.05);
    ed.lengthenLocks(ids, 0, {}, true);
    expect(ed.saveText()).toBe(t0);
    ed.lengthenLocks([ids[0]], 0.05);
    const tip = ed.document.curves[0].anchors.at(-1);
    ed.setAnchors([[tip, [0, -0.5, 0.09]]]);
    ed.lengthenLocks([ids[0]], 0.1, {}, 'Longer');
    expect(ed.ui.undoName).toBe('Longer');
    expect(L()[0]).toBeCloseTo(0.66 + 0.1, 2);
    expect(cs.length).toBe(3);
  });
});
