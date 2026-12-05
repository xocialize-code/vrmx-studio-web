// Split tips (gap plan B9, src/core/ribbon.js): a flat lock that divides into 2–6 points near its tip, each narrowing to
// its own point, with how far up they start and how far they fan out as settings; the lock otherwise as before.
import { describe, it, expect } from 'vitest';
import { newDocument, addGroup, addCurve, addRibbon, validateDocument, parseDocument, serializeDocument, bakeMirror, convertRibbon } from '../src/core/document.js';
import { splitOf, splitAcross, ribbonMesh, SPLIT_DEFAULTS } from '../src/core/ribbon.js';
import { convertDocument } from '../src/core/convert.js';
import { rigDocument } from '../src/core/rig.js';
import { hairGlb } from '../src/core/export.js';
import { freeEdges } from '../src/core/hem.js';
import { sampleCurves, SAMPLES_PER_SPAN } from '../src/core/wall.js';
import { createEditor } from '../src/editor.js';

// a flat lock 100 mm long (L = 1) hanging down the side of the head, 8 mm across unless told
const line = (x, L = 1) => [[x, 0.175, 0.085], [x + 0.002, 0.175 - 0.025 * L, 0.1], [x, 0.175 - 0.05 * L, 0.108], [x - 0.003, 0.175 - 0.075 * L, 0.112], [x - 0.007, 0.175 - 0.1 * L, 0.113]];
function flat({ w = 0.008, split, L = 1, sym = false, volume = 0 } = {}) {
  const doc = newDocument();
  const g = doc.groups[0] || addGroup(doc, { name: 'G' });
  if (sym) g.sym = true;
  if (volume) g.conv = { ...(g.conv || {}), volume };
  const c = addCurve(doc, line(0.05, L), { group: g.id });
  const r = addRibbon(doc, c.id, { w, view: [0, 0, 1] });
  if (split) r.split = split;
  return { doc, c, r };
}
// every edge in at most two faces, no face with a repeated vertex
function sound(g) {
  const count = new Map();
  let degenerate = 0;
  for (const f of g.faces) {
    if (new Set(f).size < f.length) degenerate++;
    for (let k = 0; k < f.length; k++) { const a = f[k], b = f[(k + 1) % f.length], key = a < b ? `${a},${b}` : `${b},${a}`; count.set(key, (count.get(key) || 0) + 1); }
  }
  return { over: [...count.values()].filter((n) => n > 2).length, degenerate };
}
const tris = (g) => g.faces.reduce((s, f) => s + f.length - 2, 0);
const meshOf = ({ doc, c, r }) => ribbonMesh(r, sampleCurves(doc).get(c.id), c.anchors, { conv: { step: 0.0094 }, per: SAMPLES_PER_SPAN, center: doc.head?.center || [0, 0.09, 0] });

describe('split tips', () => {
  it('are there with two points or more, kept in range', () => {
    expect(splitOf({})).toBeNull();
    expect(splitOf({ split: { n: 1 } })).toBeNull();
    expect(splitOf({ split: { n: 3 } })).toEqual({ ...SPLIT_DEFAULTS, n: 3 });
    expect(splitOf({ split: { n: 9, len: 2, spread: -1 } })).toEqual({ n: 6, len: 0.6, spread: 0 });
  });

  it('tile the lock\'s width above the split and narrow each point to its own tip, fanned out by the spread', () => {
    const s = { n: 3, len: 0.2, spread: 0.5 };
    for (const t of [0, 0.5, 0.8]) expect(splitAcross(s, t).map((p) => p.map((x) => +x.toFixed(9)))).toEqual([[-1, -1 / 3], [-1 / 3, 1 / 3], [1 / 3, 1]].map((p) => p.map((x) => +x.toFixed(9))));
    const tip = splitAcross(s, 1);
    tip.forEach(([a, b]) => expect(b - a).toBe(0)); // a point
    expect(tip.map(([a]) => a)).toEqual([-1, 0, 1]); // the outer ones at 1.5 × their place, spread 0.5
    const halfway = splitAcross(s, 0.9); // halfway down the points: each half as wide, notches between
    expect(halfway[0][1]).toBeLessThan(halfway[1][0]);
    expect(halfway[1][1] - halfway[1][0]).toBeCloseTo(1 / 3, 9);
  });

  it('mesh one strip down to the split, then a pair of edges per point, the points meeting the strip in a fan', () => {
    const f = flat({ split: { n: 3, len: 0.2, spread: 0.2 } }), m = meshOf(f);
    expect(m.cols).toBe(6);
    expect(m.splitFrom).toBeGreaterThan(1);
    expect(m.along[m.splitFrom] / m.along.at(-1)).toBeGreaterThanOrEqual(0.8 - 1e-9);
    // above the split, two vertices a loop; from it, six
    const per = (k) => m.vrow.filter((r) => r === k).length;
    expect(per(0)).toBe(2);
    expect(per(m.splitFrom - 1)).toBe(2);
    expect(per(m.splitFrom)).toBe(6);
    expect(per(m.rows - 1)).toBe(6);
    // texture u runs 0…1 across
    expect(Math.min(...m.vu)).toBe(0);
    expect(Math.max(...m.vu)).toBe(1);
  });

  it('convert sound: no edge in three faces, no degenerate face, the points welded into three tips', () => {
    for (const split of [{ n: 2, len: 0.3, spread: 0 }, { n: 3, len: 0.2, spread: 0.2 }, { n: 6, len: 0.6, spread: 1 }, { n: 6, len: 0.05, spread: 0 }]) {
      const f = flat({ split }), [g] = convertDocument(f.doc);
      expect(sound(g)).toEqual({ over: 0, degenerate: 0 });
      // the tips: the lowest vertices, as many as the points (each point's two edges welded at its tip)
      const m = meshOf(f), tips = m.pos.filter((_, v) => m.vrow[v] === m.rows - 1).map((p) => p.map((x) => x.toFixed(6)).join());
      expect(new Set(tips).size).toBe(split.n);
    }
    // a short lock (30 mm) with a short split (1.5 mm, under the loop spacing): still sound, still as many points, every
    // vertex in a face
    for (const n of [2, 3]) {
      const short = flat({ L: 0.3, split: { n, len: 0.05, spread: 0.2 } }), [g] = convertDocument(short.doc);
      expect(sound(g)).toEqual({ over: 0, degenerate: 0 });
      const used = new Set(g.faces.flat());
      expect(used.size).toBe(g.pos.length);
      const m = meshOf(short), tips = m.pos.filter((_, v) => m.vrow[v] === m.rows - 1).map((p) => p.map((x) => x.toFixed(6)).join());
      expect(new Set(tips).size).toBe(n);
      expect(m.splitFrom).toBeLessThan(m.rows - 1); // the split loop kept, above the tips
    }
  });

  it('fan straight to the tips when the split is too short for a loop of its own', () => {
    for (const n of [2, 3, 4]) {
      const f = flat({ L: 0.3, split: { n, len: 0.05, spread: 0.2 } });
      const m = ribbonMesh(f.r, sampleCurves(f.doc).get(f.c.id), f.c.anchors, { conv: { step: 0.5 }, per: SAMPLES_PER_SPAN }); // 1.5 mm split, under 2 % of the step
      expect(m.splitFrom).toBe(m.rows - 1);
      const key = (v) => m.pos[v].map((x) => x.toFixed(7)).join();
      // after welding by position: no face with a repeated point, and the faces reach every tip
      for (const fc of m.faces) expect(new Set(fc.map(key)).size).toBe(fc.length);
      const tips = new Set(m.pos.map((_, v) => v).filter((v) => m.vrow[v] === m.rows - 1).map(key));
      expect(tips.size).toBe(n);
      expect(new Set(m.faces.flat().map(key).filter((k) => tips.has(k))).size).toBe(n);
    }
  });

  it('cost the triangles of the points only: about twice an unsplit lock\'s for three points on a 100 mm lock', () => {
    const plain = tris(convertDocument(flat().doc)[0]);
    const three = tris(convertDocument(flat({ split: { n: 3, len: 0.2, spread: 0.2 } }).doc)[0]);
    expect(plain).toBe(23);
    expect(three).toBeLessThanOrEqual(2.2 * plain);
  });

  it('leave a flat lock without them byte for byte as before; with them, the item is rigged and checked', () => {
    const before = hairGlb(flat().doc).glb;
    const off = flat(); off.r.split = { n: 1 };
    expect(hairGlb(off.doc).glb).toEqual(before); // fewer than two points: no split
    const f = flat({ split: { n: 4, len: 0.25, spread: 0.3 } });
    const r = rigDocument(f.doc), m = r.groups[0].mesh;
    for (let i = 0; i < m.vertexCount; i++) {
      const w = m.skinWeight.subarray(i * 4, i * 4 + 4).reduce((s, x) => s + x, 0);
      expect(w).toBeCloseTo(1, 5);
      expect(m.uvs[i * 2]).toBeGreaterThanOrEqual(0);
      expect(m.uvs[i * 2]).toBeLessThanOrEqual(1);
    }
    expect(r.stats.chains).toBe(1);
    expect(hairGlb(f.doc).glb.length).toBeGreaterThan(before.length);
  });

  it('keep every edge of the points in Edge lines, narrow and many points included; only the root is left out', () => {
    for (const [w, split] of [[0.008, { n: 3, len: 0.2, spread: 0.2 }], [0.008, { n: 6, len: 0.6, spread: 1 }], [0.002, { n: 6, len: 0.3, spread: 0 }]]) {
      const f = flat({ w, split });
      f.doc.look.edgeLines = true;
      const [g] = convertDocument(f.doc), r = rigDocument(f.doc, { hem: true }), uvs = r.groups[0].mesh.uvs;
      const plainRules = freeEdges(g.pos, g.faces, (i) => uvs[i * 2 + 1]); // B24's rules alone would drop some notch edges
      expect(r.stats.hem.edges).toBe(plainRules.edges.length + plainRules.left.seam + plainRules.left.slit);
    }
  });

  it('go with a mirrored group, a baked mirror and volume; Curves and a wall gives one pointed tip', () => {
    const sym = flat({ sym: true, split: { n: 3, len: 0.2, spread: 0.2 } });
    const [g] = convertDocument(sym.doc);
    expect(g.mirrored).toBe(true);
    expect(sound(g)).toEqual({ over: 0, degenerate: 0 });
    bakeMirror(sym.doc, sym.doc.groups[0].id);
    expect(sym.doc.ribbons.filter((r) => r.split?.n === 3).length).toBe(2);
    const vol = flat({ volume: 0.003, split: { n: 3, len: 0.2, spread: 0.2 } });
    expect(sound(convertDocument(vol.doc)[0])).toEqual({ over: 0, degenerate: 0 });
    const conv = flat({ split: { n: 3, len: 0.2, spread: 0.2 } });
    const res = convertRibbon(conv.doc, conv.r.id, sampleCurves(conv.doc));
    expect(res).toBeTruthy();
    expect(conv.doc.ribbons.length).toBe(0);
    expect(validateDocument(conv.doc).ok).toBe(true);
  });

  it('are checked and saved', () => {
    const { doc, r } = flat({ split: { n: 3, len: 0.2, spread: 0.2 } });
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.ribbons[0].split).toEqual(r.split);
    r.split = { n: 2.5, len: 0.9, spread: 2 };
    expect(validateDocument(doc).errors.map((e) => e.path).sort()).toEqual(['ribbons[0].split.len', 'ribbons[0].split.n', 'ribbons[0].split.spread']);
    r.split = 3;
    expect(validateDocument(doc).errors.map((e) => e.path)).toEqual(['ribbons[0].split']);
  });

  it('are set, changed and taken away as undo steps; taken away, the document saves as before', () => {
    const { doc, r } = flat();
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const before = serializeDocument(ed.document);
    ed.setSplit(r.id, { n: 3 }, 'Split tip: 3 points');
    expect(ed.document.ribbons[0].split).toEqual({ ...SPLIT_DEFAULTS, n: 3 });
    ed.setSplit(r.id, { len: 0.3 });
    ed.commitProps('Split depth');
    expect(ed.document.ribbons[0].split.len).toBe(0.3);
    ed.setSplit(r.id, false, 'No split tip');
    expect('split' in ed.document.ribbons[0]).toBe(false);
    expect(serializeDocument(ed.document)).toBe(before);
    ed.undo();
    expect(ed.document.ribbons[0].split).toEqual({ ...SPLIT_DEFAULTS, n: 3, len: 0.3 });
    ed.undo();
    ed.undo();
    expect('split' in ed.document.ribbons[0]).toBe(false);
  });
});
