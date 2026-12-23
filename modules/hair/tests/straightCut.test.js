// A group's locks cut along one straight line (src/core/straightCut.js): the edge on the line, closed locks closed
// again, weights and texture places kept, what falls gone, mirrored groups, bones that end with the hair, and nothing
// changed in a group without a cut.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, addCurve, addTube, addRibbon, addWall, addGroup, parseDocument, serializeDocument, validateDocument, bakeMirror } from '../src/core/document.js';
import { convertDocument } from '../src/core/convert.js';
import { rigDocument } from '../src/core/rig.js';
import { sampleCurves } from '../src/core/wall.js';
import { openEdges } from '../src/core/hem.js';
import { cutMesh, cutLine, cutReach, cutGrid, suggestCut, cutProblems, fillLoop, loopsOf } from '../src/core/straightCut.js';
import { createEditor } from '../src/editor.js';

const cutTo = (y, more = {}) => ({ y, back: 0, side: 0, ...more });
const lows = (pos) => Math.min(...pos.map((p) => p[1]));
// six times a closed mesh's volume over six, by its faces' fans
function volumeOf({ pos, faces }) {
  let v = 0;
  for (const f of faces) for (let k = 1; k + 1 < f.length; k++) {
    const [a, b, c] = [f[0], f[k], f[k + 1]].map((i) => pos[i]);
    v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return v / 6;
}
// a prism standing on y = −1 with its top at y = 1, its section a list of [x, z], faces facing out
function prism(section) {
  const n = section.length, pos = [...section.map(([x, z]) => [x, -1, z]), ...section.map(([x, z]) => [x, 1, z])], faces = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([j, i, n + i, n + j]); } // (both sections run the same way round)
  return { pos, faces: [...faces, ...fillLoop([...Array(n).keys()], pos), ...fillLoop([...Array(n).keys()].map((i) => n + i), pos).map((f) => f.slice().reverse())], src: Array(n + 2 * (n - 2)).fill({ curve: 'c1' }) };
}
const square = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const ell = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]]; // area 3, hollow at a corner

const strand = (x = 0.06, low = -0.09) => Array.from({ length: 5 }, (_, i) => [x + 0.004 * i, 0.16 + ((low - 0.16) * i) / 4, 0.09 + 0.004 * i]);
// a document with one group of `ends.length` profile locks, each ending at its own height
function strands(ends, set = {}) {
  const doc = newDocument(), g = doc.groups[0];
  const curves = ends.map((low, i) => addCurve(doc, strand(0.02 + 0.02 * i, low), { group: g.id }));
  const samples = sampleCurves(doc);
  for (const c of curves) Object.assign(addTube(doc, c.id, { samples }), set);
  return { doc, g, curves };
}
const only = (doc, g, opts) => convertDocument(doc, opts).find((m) => m.group === g.id);

describe('a mesh cut along a line', () => {
  it('cuts solids to the volume worked out by hand, closed, whatever their section', () => {
    for (const [section, area] of [[square, 4], [ell, 3]]) {
      const m = prism(section);
      expect(openEdges(m.faces)).toHaveLength(0);
      expect(volumeOf(m)).toBeCloseTo(area * 2, 9);
      const r = cutMesh(m, cutTo(0.25), { roots: (i) => m.pos[i][1] > 0 });
      expect(openEdges(r.faces)).toHaveLength(0);
      expect(volumeOf(r)).toBeCloseTo(area * 0.75, 9);
      expect(lows(r.pos)).toBeCloseTo(0.25, 12);
      expect(r.cut).toMatchObject({ caps: 1, fell: 0 });
      expect(r.src).toHaveLength(r.faces.length);
      for (const f of r.faces) expect(f.length).toBeLessThanOrEqual(4);
    }
  });

  it('slopes: back is higher behind, side higher at +x, and in a mirrored group higher towards both sides', () => {
    const m = prism(square), roots = (i) => m.pos[i][1] > 0;
    const at = (cut, sym) => { const r = cutMesh(m, cut, { sym, roots }); return { r, y: (x, z) => Math.min(...r.pos.filter((p) => p[0] === x && p[2] === z).map((p) => p[1])) }; };
    const b = at(cutTo(0, { back: 45 / 2 }));
    expect(b.y(1, -1)).toBeCloseTo(Math.tan(Math.PI / 8), 9); // −z is the back
    expect(b.y(1, 1)).toBeCloseTo(-Math.tan(Math.PI / 8), 9);
    expect(volumeOf(b.r)).toBeCloseTo(4, 9); // through the middle: half the solid, whatever the slope
    const s = at(cutTo(0, { side: 20 }));
    expect(s.y(1, 1)).toBeCloseTo(Math.tan(Math.PI / 9), 9);
    expect(s.y(-1, 1)).toBeCloseTo(-Math.tan(Math.PI / 9), 9);
    const both = at(cutTo(0, { side: 20 }), true);
    expect(both.y(1, 1)).toBeCloseTo(both.y(-1, 1), 12);
    expect(both.y(1, 1)).toBeCloseTo(Math.tan(Math.PI / 9), 9);
    expect(cutLine(cutTo(0, { side: 20 }), true)(0, 0)).toBe(0);
  });

  it('crosses an edge over the middle of a mirrored group where its bent line does', () => {
    // a sheet from x = −1 to 1 whose edge runs across the middle, from above the line to below it
    const m = { pos: [[-1, 1, 0], [1, 1, 0], [1, 0.1, 0], [-1, 0.9, 0]], faces: [[0, 1, 2, 3]], src: [{ wall: 'w' }] };
    const cut = cutTo(0.3, { side: 10 }), r = cutMesh(m, cut, { sym: true }), line = cutLine(cut, true);
    const made = r.pos.filter((p) => !m.pos.some((q) => q.every((v, k) => v === p[k])));
    expect(made).toHaveLength(2);
    for (const p of made) expect(p[1]).toBeCloseTo(line(p[0], p[2]), 9);
  });

  it('leaves an open sheet open along the cut, and a mesh the line misses as it was', () => {
    const sheet = { pos: [[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]], faces: [[0, 1, 2, 3]], src: [{ wall: 'w' }] };
    const r = cutMesh(sheet, cutTo(0.5), { roots: (i) => i < 2 });
    expect(r.cut).toMatchObject({ faces: 1, caps: 0, fell: 0 });
    expect(r.faces).toHaveLength(1);
    expect(r.pos.map((p) => p[1]).sort()).toEqual([0.5, 0.5, 1, 1]);
    const same = cutMesh(sheet, cutTo(-0.5), { roots: (i) => i < 2 });
    expect(same.pos).toEqual(sheet.pos); expect(same.faces).toEqual(sheet.faces);
    expect(cutMesh(sheet, cutTo(0), { roots: (i) => i < 2 }).faces).toEqual(sheet.faces); // its own edge on the line
  });

  it('drops what no longer hangs from a root, and only that', () => {
    // a strip down, under the line and up again: its end above the line has nothing to hang from
    const pos = [], faces = [];
    [[0, 1], [0.2, 0], [0.5, -0.5], [0.8, 0], [1, 1]].forEach(([x, y]) => pos.push([x, y, 0], [x, y, 0.1]));
    for (let k = 0; k < 4; k++) faces.push([2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2]);
    const m = { pos, faces, src: faces.map(() => ({ curve: 'c' })) };
    const r = cutMesh(m, cutTo(-0.25), { roots: (i) => i < 2 });
    expect(r.cut.fell).toBe(1);
    expect(Math.max(...r.pos.map((p) => p[0]))).toBeLessThan(0.5);
    // a piece the line never touches stays, root or not
    const apart = { pos: [...pos, [5, 1, 0], [6, 1, 0], [5, 2, 0]], faces: [...faces, [10, 11, 12]], src: [...m.src, { curve: 'd' }] };
    expect(cutMesh(apart, cutTo(-0.25), { roots: (i) => i < 2 }).src.some((s) => s.curve === 'd')).toBe(true);
  });

  it('finds each closed loop on its own, and no loop in loose ends', () => {
    const s = {};
    expect(loopsOf([[0, 1, s], [1, 2, s], [2, 3, s]])).toEqual([]);
    expect(loopsOf([[0, 1, s], [2, 1, s], [2, 0, s], [2, 9, s]]).map((l) => l.loop.length)).toEqual([3]); // with a tail
    const eight = loopsOf([[0, 1, s], [1, 2, s], [2, 0, s], [2, 3, s], [3, 4, s], [4, 2, s]]); // touching in a vertex
    expect(eight.map((l) => l.loop.length)).toEqual([3, 3]);
  });
});

describe('a group cut straight', () => {
  it('ends ragged locks on one line, each closed, with the hair above as it was', () => {
    const { doc, g } = strands([-0.05, -0.09, -0.07, -0.12]);
    const before = only(doc, g);
    g.cut = cutTo(-0.03);
    const after = only(doc, g);
    expect(lows(after.pos)).toBeCloseTo(-0.03, 9);
    expect(after.cut).toMatchObject({ caps: 4, fell: 0 });
    expect(openEdges(after.faces).length).toBe(openEdges(before.faces).length); // the open roots, nothing new
    const kept = before.pos.filter((p) => p[1] > -0.03);
    const seen = new Set(after.pos.map((p) => p.join()));
    for (const p of kept) expect(seen.has(p.join())).toBe(true);
    expect(after.quads + after.tris).toBe(after.faces.length);
    expect(after.src).toHaveLength(after.faces.length);
    // ends that face down, all in the line
    const ends = after.faces.filter((f) => f.every((i) => Math.abs(after.pos[i][1] + 0.03) < 1e-9));
    expect(ends.length).toBeGreaterThan(4);
    for (const [a, b, c] of ends.map((f) => f.map((i) => after.pos[i]))) expect((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])).toBeLessThan(0);
  });

  it('changes nothing in a group without one, nor in the groups beside it', () => {
    const { doc, g } = strands([-0.05, -0.09]);
    const other = addGroup(doc, { name: 'Other' });
    addTube(doc, addCurve(doc, strand(-0.08), { group: other.id }).id, { samples: sampleCurves(doc) });
    const plain = convertDocument(doc);
    expect(plain.every((m) => !('cut' in m) && !('roots' in m))).toBe(true);
    g.cut = cutTo(-0.03);
    expect(only(doc, other)).toEqual(plain.find((m) => m.group === other.id));
    delete g.cut;
    expect(convertDocument(doc)).toEqual(plain);
  });

  it('cuts walls, flat locks and split ends as sheets, a mirrored group the same on both sides', () => {
    const doc = newDocument(), g = doc.groups[0];
    g.sym = true;
    const [a, b, c] = [0.03, 0.05, 0.08].map((x) => addCurve(doc, strand(x), { group: g.id }));
    addWall(doc, a.id, b.id);
    addRibbon(doc, c.id, { samples: sampleCurves(doc) });
    g.cut = cutTo(-0.02, { side: 25 });
    const m = only(doc, g), line = cutLine(g.cut, true);
    for (const p of m.pos) expect(p[1]).toBeGreaterThan(line(p[0], p[2]) - 1e-9);
    const at = new Set(m.pos.map((p) => p.map((v) => Math.round(v * 1e7) + 0).join()));
    for (const p of m.pos) expect(at.has([-p[0], p[1], p[2]].map((v) => Math.round(v * 1e7) + 0).join())).toBe(true);
    expect(m.cut.faces).toBeGreaterThan(2);
  });

  it('takes the line across with the hair\'s own weights and texture, and ends its bones there', () => {
    const { doc, g } = strands([-0.25, -0.25]);
    const whole = rigDocument(doc);
    g.cut = cutTo(-0.1);
    const cut = rigDocument(doc);
    const mesh = cut.groups.find((x) => x.id === g.id).mesh;
    for (let i = 0; i < mesh.vertexCount; i++) {
      const w = mesh.skinWeight.subarray(i * 4, i * 4 + 4);
      expect(w[0] + w[1] + w[2] + w[3]).toBeCloseTo(1, 5);
      expect(mesh.uvs[i * 2 + 1]).toBeLessThan(0.7); // the cut is 0.26 of 0.41 m down: v goes no farther
      expect(Math.hypot(...mesh.normals.subarray(i * 3, i * 3 + 3))).toBeCloseTo(1, 4);
      for (const j of mesh.skinIndex.subarray(i * 4, i * 4 + 4)) expect(j).toBeLessThan(cut.rig.joints.length);
    }
    expect(cut.rig.springs).toHaveLength(whole.rig.springs.length);
    expect(cut.rig.joints.length).toBeLessThan(whole.rig.joints.length);
    // each chain: its joints as they were, its last one the only one its hair doesn't use
    const used = new Set();
    mesh.skinWeight.forEach((w, q) => { if (w > 0) used.add(mesh.skinIndex[q]); });
    for (const s of cut.rig.springs) {
      const idle = s.joints.filter((j) => !used.has(j.joint));
      expect(idle.length).toBeLessThanOrEqual(1);
      expect(s.joints.length).toBeGreaterThanOrEqual(2);
      expect(cut.rig.joints[s.joints.at(-1).joint].name).toMatch(/_end$/);
    }
    // cut within the part held to the head, the hair has nothing left to swing; under the line, a lock goes whole
    g.cut = cutTo(0.08);
    const held = rigDocument(doc);
    expect(held.rig.springs).toHaveLength(0);
    expect(held.stats.triangles).toBeGreaterThan(0);
    g.cut = cutTo(0.5);
    const none = rigDocument(doc);
    expect(none.rig.springs).toHaveLength(0);
    expect(none.rig.joints).toHaveLength(1);
    expect(none.stats.triangles).toBe(0);
  });
});

describe('the setting', () => {
  it('is kept in the document, checked, and mirrored when a mirror is made real', () => {
    const { doc, g } = strands([-0.05, -0.09]);
    expect(serializeDocument(doc)).not.toContain('"cut"');
    g.cut = { y: -0.03 };
    const back = parseDocument(serializeDocument(doc));
    expect(back.ok).toBe(true);
    expect(back.document.groups[0].cut).toEqual({ y: -0.03, back: 0, side: 0 });
    for (const [bad, path] of [[{ y: 'low' }, '.y'], [{ y: 9 }, '.y'], [{ y: 0, back: 80 }, '.back'], [{ y: 0, side: NaN }, '.side'], [3, '']]) {
      expect(cutProblems(bad).map((p) => p[0])).toEqual([path]);
      g.cut = bad;
      expect(validateDocument(doc).errors.map((e) => e.path)).toContain(`groups[0].cut${path}`);
    }
    g.sym = true; g.cut = cutTo(-0.03, { side: 20 });
    const both = only(doc, g), m = bakeMirror(doc, g.id); // these locks are at +x
    expect(g.cut.side).toBe(20); expect(m.cut.side).toBe(-20);
    const halves = [only(doc, g), only(doc, m)];
    expect(halves[0].faces.length + halves[1].faces.length).toBe(both.faces.length);
    expect(Math.min(...halves.map((h) => lows(h.pos)))).toBeCloseTo(lows(both.pos), 9);
  });

  it('starts where the long locks end, and says how many it reaches', () => {
    const ends = (list) => { const x = strands(list); return suggestCut(x.doc, x.g.id, sampleCurves(x.doc)).y; };
    expect(ends([0.04, 0.05, -0.1, -0.11, -0.09])).toBeCloseTo(-0.09, 6); // not pulled up by the short ones
    expect(ends([-0.2, -0.1, -0.11, -0.09, -0.1, -0.11, -0.1])).toBeCloseTo(-0.09, 6); // nor down by a stray one
    const { doc, g } = strands([-0.05, -0.09, -0.11]);
    const samples = sampleCurves(doc);
    const cut = suggestCut(doc, g.id, samples);
    expect(cut).toEqual({ y: -0.09, back: 0, side: 0 });
    expect(cutReach(doc, g, samples)).toMatchObject({ count: 3, reached: 0 });
    g.cut = { ...cut, y: -0.08 };
    const r = cutReach(doc, g, samples);
    expect(r).toMatchObject({ count: 3, reached: 2, gone: 0 });
    expect(r.low).toBeCloseTo(-0.11, 6);
    g.cut = cutTo(0.3); // over every root: nothing is left
    expect(cutReach(doc, g, samples)).toMatchObject({ count: 3, reached: 0, gone: 3 });
    expect(suggestCut(doc, addGroup(doc).id, samples)).toBeNull();
  });

  it('is drawn on the line, bent in the middle of a mirrored group', () => {
    const cut = cutTo(-0.1, { back: 10, side: 20 }), box = [0.02, 0.09, -0.05, 0.1];
    for (const sym of [false, true]) {
      const line = cutLine(cut, sym), points = cutGrid(cut, sym, box).flat();
      for (const [x, y, z] of points) expect(y).toBeCloseTo(line(x, z), 12);
      expect(Math.min(...points.map((p) => p[0]))).toBeCloseTo(sym ? -0.105 : 0.005, 9);
      if (sym) expect(points.some((p) => Math.abs(p[0]) < 1e-12)).toBe(true);
    }
  });

  it('is set, moved and taken away in the editor, an undo step each', () => {
    const { doc, g } = strands([-0.05, -0.09, -0.11]);
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    expect(ed.setCut(g.id, {}, 'Straight hem')).toEqual({ y: -0.09, back: 0, side: 0 });
    expect(ed.ui.undoName).toBe('Straight hem');
    ed.setCut(g.id, { y: -0.04 }); ed.setCut(g.id, { y: -0.03 }); ed.commitProps('Hem height');
    ed.setCut(g.id, { back: 12 }, 'Hem slope');
    expect(ed.document.groups[0].cut).toEqual({ y: -0.03, back: 12, side: 0 });
    ed.undo(); ed.undo();
    expect(ed.document.groups[0].cut).toEqual({ y: -0.09, back: 0, side: 0 });
    expect(ed.setCut(g.id, false, 'Remove straight hem')).toBeNull();
    expect(ed.document.groups[0]).not.toHaveProperty('cut');
    expect(ed.setCut('nope', {})).toBeNull();
  });
});

it('the sample hairstyle, every group cut: closed ends, nothing under the line', () => {
  const doc = parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
  const samples = sampleCurves(doc), before = convertDocument(doc);
  for (const g of doc.groups) { const c = suggestCut(doc, g.id, samples); if (c) g.cut = { ...c, y: c.y + 0.02 }; }
  const after = convertDocument(doc);
  for (const m of after) {
    const g = doc.groups.find((x) => x.id === m.group), line = cutLine(g.cut, !!g.sym);
    for (const p of m.pos) expect(p[1]).toBeGreaterThan(line(p[0], p[2]) - 1e-9);
    expect(m.cut.fell).toBe(0);
  }
  expect(after.some((m) => m.cut.faces > 0)).toBe(true);
  expect(before.every((m) => !m.cut)).toBe(true);
});
