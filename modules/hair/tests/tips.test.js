// The tips of many profile locks at once (gap plan B19, src/core/tips.js): an open tip closed with a cap, a group's Tips
// written through to its profile locks, several locks set together as one undo step, and a document saved before
// keeping its shape.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addGroup, addTube, parseDocument, serializeDocument } from '../src/core/document.js';
import { tubeMesh } from '../src/core/tube.js';
import { tubesOn, tubesOfGroup, tipsOf, setTips, setGroupTips, tipWidthOf } from '../src/core/tips.js';
import { convertDocument } from '../src/core/convert.js';
import { sampleCurves } from '../src/core/wall.js';
import { rigDocument } from '../src/core/rig.js';
import { sub, dot, cross } from '../src/core/vec.js';
import { createEditor } from '../src/editor.js';

const strand = (x = 0.06) => Array.from({ length: 4 }, (_, i) => [x + 0.01 * i, 0.16 - 0.05 * i, 0.09 + 0.004 * i]);
// a document of `n` strands in one group (and one in a second group), each a profile lock
function strands(n = 5, { tip } = {}) {
  const doc = newDocument();
  const g = doc.groups[0];
  if (tip) g.conv.tip = tip;
  const other = addGroup(doc, { name: 'Other' });
  const curves = Array.from({ length: n }, (_, i) => addCurve(doc, strand(0.03 + 0.012 * i), { group: g.id }));
  const odd = addCurve(doc, strand(-0.08), { group: other.id });
  const samples = sampleCurves(doc);
  for (const c of [...curves, odd]) addTube(doc, c.id, { samples });
  return { doc, g, other, curves, odd };
}
const lineOf = (doc, c) => sampleCurves(doc).get(c.id);

describe('the tips of many profile locks', () => {
  it('closes an open tip with a cap facing on along the line, so the end is solid', () => {
    const { doc, curves } = strands(1);
    const [u] = doc.tubes;
    const line = lineOf(doc, curves[0]);
    const pointed = tubeMesh(u, line);
    u.collapse = false;
    const open = tubeMesh(u, line);
    const n = open.cols;
    expect(open.faces.length).toBe(pointed.faces.length + (n - 2)); // a fan over the last ring, no new vertices
    expect(open.pos.length).toBe(pointed.pos.length);
    const cap = open.faces.slice(-(n - 2));
    const o = (open.rows - 1) * n;
    for (const t of cap) { expect(t).toHaveLength(3); for (const i of t) expect(i).toBeGreaterThanOrEqual(o); }
    const on = sub(open.cent.at(-1), open.cent.at(-2));
    for (const [a, b, c] of cap) expect(dot(cross(sub(open.pos[b], open.pos[a]), sub(open.pos[c], open.pos[a])), on)).toBeGreaterThan(0);
    // every edge of the last ring is now used twice: by the side and by the cap
    const uses = new Map();
    for (const f of open.faces) for (let k = 0; k < f.length; k++) {
      const a = f[k], b = f[(k + 1) % f.length];
      if (a >= o && b >= o && (Math.abs(a - b) === 1 || Math.abs(a - b) === n - 1)) { const key = [a, b].sort().join(); uses.set(key, (uses.get(key) || 0) + 1); }
    }
    expect([...uses.values()].filter((x) => x === 2)).toHaveLength(n);
  });

  it('reads what a set of locks\' tips are, and sets them together', () => {
    const { doc, curves } = strands(4);
    const tubes = tubesOn(doc, curves.map((c) => c.id));
    expect(tubes).toHaveLength(4);
    expect(tipsOf(tubes)).toMatchObject({ count: 4, pointed: 4, tipLen: { min: 0.25, max: 0.25 } });
    expect(setTips(tubes.slice(0, 2), { collapse: false })).toBe(2);
    expect(tipsOf(tubes).pointed).toBe(2);
    expect(setTips(tubes.slice(0, 2), { collapse: false })).toBe(0); // nothing to change
    setTips(tubes, { tipLen: 0.5, tipWidth: 1 });
    for (const u of tubes) { expect(u.tipLen).toBe(0.5); expect(u.r[2]).toBeCloseTo(u.r[1], 9); expect(tipWidthOf(u)).toBeCloseTo(1, 9); }
    expect(tipsOf(tubes).tipWidth.mean).toBeCloseTo(1, 9);
    setTips(tubes, { tipLen: 5, tipWidth: 9 }); // kept in range
    expect(tubes[0].tipLen).toBe(1);
    expect(tipWidthOf(tubes[0])).toBeCloseTo(1.5, 9);
    expect(tipsOf([])).toMatchObject({ count: 0, pointed: 0, tipLen: null, tipWidth: null });
  });

  it('writes a group\'s Tips through to its own profile locks, each keeping its tip length', () => {
    const { doc, g, other } = strands(3);
    doc.tubes[1].tipLen = 0.4;
    expect(setGroupTips(doc, g.id, 'open')).toEqual({ tubes: 3 });
    expect(g.conv.tip).toBe('open');
    expect(tubesOfGroup(doc, g.id).every((u) => !u.collapse)).toBe(true);
    expect(tubesOfGroup(doc, other.id).every((u) => u.collapse)).toBe(true); // another group's untouched
    expect(doc.tubes[1].tipLen).toBe(0.4);
    expect(setGroupTips(doc, g.id, 'gradual')).toEqual({ tubes: 3 }); // no gradual of their own: narrowed, as Point
    expect(tubesOfGroup(doc, g.id).every((u) => u.collapse)).toBe(true);
    expect(setGroupTips(doc, g.id, 'point')).toEqual({ tubes: 0 });
    expect(setGroupTips(doc, 'nope', 'open')).toBeNull();
  });

  it('gives a new profile lock in an Open group an open tip, and one elsewhere a point', () => {
    const { doc } = strands(1, { tip: 'open' });
    expect(doc.tubes[0].collapse).toBe(false); // the first group's Tips are Open
    expect(doc.tubes[1].collapse).toBe(true); // the second group's are Point
  });

  it('leaves a document saved before as it was: the group\'s Tips are not worked out when converting', () => {
    // pointed locks in a group whose Tips say Open (a document made before B19, or set by hand afterwards)
    const { doc, g } = strands(3);
    g.conv.tip = 'open';
    const back = parseDocument(serializeDocument(doc)).document;
    expect(back.tubes.every((u) => u.collapse)).toBe(true);
    const point = structuredClone(back);
    point.groups[0].conv.tip = 'point';
    const count = (d) => convertDocument(d).reduce((s, x) => s + x.faces.length, 0);
    expect(count(back)).toBe(count(point));
    expect(rigDocument(back).rig.joints.length).toBe(rigDocument(point).rig.joints.length);
  });

  it('sets the selected locks\' tips live in the editor and records them as one undo step', () => {
    const ed = createEditor({ storage: null });
    const { doc, g, curves } = strands(5);
    ed.open(serializeDocument(doc));
    expect(ed.selectGroupLocks(g.id)).toBe(5);
    expect(ed.sel.curves).toEqual(curves.map((c) => c.id));
    const before = ed.ui.undoName;
    ed.setLockTips(ed.sel.curves, { collapse: false }, 'Open tips');
    expect(ed.ui.undoName).toBe('Open tips');
    ed.setLockTips(ed.sel.curves, { tipWidth: 0.8 });
    ed.setLockTips(ed.sel.curves, { tipWidth: 1 });
    expect(ed.ui.undoName).toBe('Open tips'); // live: not a step yet
    ed.commitProps('Tip width');
    const tubes = () => tubesOn(ed.document, curves.map((c) => c.id));
    expect(tubes().every((u) => !u.collapse && Math.abs(tipWidthOf(u) - 1) < 1e-9)).toBe(true);
    ed.undo(); // the width, for all five
    expect(tubes().every((u) => !u.collapse && tipWidthOf(u) < 0.9)).toBe(true);
    ed.undo(); // the open tips, for all five
    expect(tubes().every((u) => u.collapse)).toBe(true);
    expect(ed.ui.undoName).toBe(before);
    // the group's Tips, one step for the group and its locks
    ed.setGroupTips(g.id, 'open');
    expect(ed.ui.undoName).toBe('Tips');
    expect(tubes().every((u) => !u.collapse)).toBe(true);
    ed.undo();
    expect(tubes().every((u) => u.collapse)).toBe(true);
    expect(ed.document.groups[0].conv.tip).toBe('point');
  });
});

