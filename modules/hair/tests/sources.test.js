// What made each converted face (gap plan B16, src/core/sources.js): one tag per face through the welds, the stitching
// and the mirror, for every kind of lock; what a click on a face selects; what a hovered row lights.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseDocument, addCurve, addTube, addRibbon, addScalp, getGroup, getWall } from '../src/core/document.js';
import { convertDocument } from '../src/core/convert.js';
import { makeCurtain } from '../src/core/curtain.js';
import { scalpField, headSurface } from '../src/core/scalp.js';
import { selectionOfSource, sourceMatches, selectionTargets, litEdges, triangleFaces } from '../src/core/sources.js';
import { createEditor } from '../src/editor.js';

const sample = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
const field = scalpField({ rows: 36, cols: 72, r: new Float32Array(36 * 72).fill(0.1) }, [0, 0.09, 0]);
// the sample, plus a profile lock, a flat lock, a scalp cover, a curtain, gradual tips and a mirrored group
function everything() {
  const doc = sample();
  const g0 = doc.groups[0];
  const t = addCurve(doc, [[0.05, 0.15, 0.06], [0.08, 0.1, 0.07], [0.1, 0.04, 0.06]], { group: g0.id });
  addTube(doc, t.id);
  const r = addCurve(doc, [[-0.05, 0.15, 0.06], [-0.08, 0.1, 0.07], [-0.1, 0.04, 0.06]], { group: g0.id });
  addRibbon(doc, r.id);
  addScalp(doc, field);
  const line = addCurve(doc, [-50, -25, 0, 25, 50].map((az) => { const a = (az * Math.PI) / 180; return [0.1 * Math.sin(0.7) * Math.sin(a), 0.09 + 0.1 * Math.cos(0.7), 0.1 * Math.sin(0.7) * Math.cos(a)]; }));
  makeCurtain(doc, { curve: line.id }, {}, headSurface(field));
  g0.conv.tip = 'gradual';
  doc.groups[1].sym = true;
  return doc;
}
// does a tag name an item of that group?
function ownedBy(doc, groupId, s) {
  if (s.wall) return getWall(doc, s.wall)?.group === groupId;
  if (s.curve) return doc.curves.find((c) => c.id === s.curve)?.group === groupId;
  if (s.crown) return doc.crowns.find((k) => k.id === s.crown)?.group === groupId;
  if (s.scalp) return doc.scalps.find((k) => k.id === s.scalp)?.group === groupId;
  return false;
}

describe('what made each face', () => {
  it('tags every face once, with an item of its own group, for every kind of lock', () => {
    for (const doc of [sample(), everything()]) {
      const out = convertDocument(doc);
      expect(out.length).toBeGreaterThan(2);
      for (const g of out) {
        expect(g.src.length).toBe(g.faces.length);
        for (const s of g.src) expect(ownedBy(doc, g.group, s)).toBe(true);
      }
    }
    const kinds = new Set(convertDocument(everything()).flatMap((g) => g.src.map((s) => Object.keys(s)[0])));
    expect([...kinds].sort()).toEqual(['crown', 'curve', 'scalp', 'wall']);
  });

  it('names the original from a mirrored face', () => {
    const doc = everything();
    const g = convertDocument(doc).find((x) => x.group === doc.groups[1].id);
    expect(g.mirrored).toBe(true);
    const left = g.faces.map((f, i) => [f.reduce((s, v) => s + g.pos[v][0], 0) / f.length, g.src[i]]);
    const walls = (side) => new Set(left.filter(([x]) => side * x > 0.001).map(([, s]) => s.wall || s.curve));
    expect([...walls(-1)].every((id) => walls(1).has(id))).toBe(true);
  });

  it('selects the wall, the curve, or the group for a crown or a scalp cover', () => {
    expect(selectionOfSource('g1', { wall: 'w3' })).toEqual({ kind: 'wall', id: 'w3' });
    expect(selectionOfSource('g1', { curve: 'c3' })).toEqual({ kind: 'curve', id: 'c3' });
    expect(selectionOfSource('g1', { crown: 'k1' })).toEqual({ kind: 'group', id: 'g1' });
    expect(selectionOfSource('g2', { scalp: 's1' })).toEqual({ kind: 'group', id: 'g2' });
  });

  it('lights a curve\'s walls, a wall alone, or a whole group; the most specific selection', () => {
    const doc = everything();
    const w = doc.walls[0];
    expect(sourceMatches(doc, w.group, { wall: w.id }, { kind: 'curve', id: w.a })).toBe(true);
    expect(sourceMatches(doc, w.group, { wall: w.id }, { kind: 'wall', id: w.id })).toBe(true);
    expect(sourceMatches(doc, w.group, { wall: w.id }, { kind: 'wall', id: 'nope' })).toBe(false);
    expect(sourceMatches(doc, w.group, { wall: w.id }, { kind: 'group', id: w.group })).toBe(true);
    expect(selectionTargets({ curves: ['c1'], walls: [], group: 'g1' })).toEqual([{ kind: 'curve', id: 'c1' }]);
    expect(selectionTargets({ curves: [], walls: [], group: 'g1' })).toEqual([{ kind: 'group', id: 'g1' }]);
    const meshes = convertDocument(doc);
    const one = litEdges(meshes, doc, [{ kind: 'wall', id: w.id }]).length, all = litEdges(meshes, doc, [{ kind: 'group', id: w.group }]).length;
    expect(one).toBeGreaterThan(0);
    expect(all).toBeGreaterThan(one);
    expect(litEdges(meshes, doc, [])).toEqual([]);
  });

  it('maps the overlay\'s triangles back to faces', () => {
    expect([...triangleFaces([[0, 1, 2, 3], [4, 5, 6], [7, 8, 9, 10]])]).toEqual([0, 0, 1, 2, 2]);
  });

  it('replaces a selected group with a new pick', () => {
    const m = new Map(), storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    const ed = createEditor({ storage, key: 'sources-test' });
    ed.addStroke([[0.06, 0.16, 0.09], [0.07, 0.11, 0.1], [0.08, 0.05, 0.1]]);
    ed.addStroke([[0.03, 0.16, 0.1], [0.04, 0.11, 0.11], [0.05, 0.05, 0.11]]);
    const [a, b] = ed.document.curves;
    ed.select('curve', a.id); ed.select('curve', b.id, { add: true }); ed.wallSelected();
    const wall = ed.document.walls[0];
    ed.selectGroup(ed.document.groups[0].id);
    ed.select('wall', wall.id);
    expect(ed.sel.group).toBeNull();
    expect(ed.sel.walls).toEqual([wall.id]);
    expect(getGroup(ed.document, wall.group)).toBeTruthy();
  });
});
