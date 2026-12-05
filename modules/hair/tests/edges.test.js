// Edge lines (gap plan B24, src/core/hem.js): a hem along the free edges of open sheets, so the outline lines them too;
// only when the look asks for it, with the outline on, the item otherwise as before.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, parseDocument, serializeDocument, validateDocument, addGroup, addCurve, addRibbon, addTube } from '../src/core/document.js';
import { sampleCurves } from '../src/core/wall.js';
import { lookOf } from '../src/core/look.js';
import { rigDocument } from '../src/core/rig.js';
import { convertDocument } from '../src/core/convert.js';
import { hairGlb } from '../src/core/export.js';
import { openEdges, freeEdges, hemRings, HEM_RADIUS } from '../src/core/hem.js';
import { createEditor } from '../src/editor.js';

const sampleDoc = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// a flat sheet in the x–y plane facing +z, `cols` × `rows` quads 10 mm square, texture v 0 at its top row (the root)
function sheet(cols = 3, rows = 4, x0 = 0) {
  const pos = [], v = [], faces = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { pos.push([x0 + c * 0.01, -r * 0.01, 0]); v.push(r / rows); }
  const at = (r, c) => r * (cols + 1) + c;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) faces.push([at(r, c), at(r + 1, c), at(r + 1, c + 1), at(r, c + 1)]);
  return { pos, v, faces, normals: pos.map(() => [0, 0, 1]) };
}

describe('edge lines', () => {
  it('finds a sheet\'s open edges, and leaves out its root', () => {
    const s = sheet();
    expect(openEdges(s.faces).length).toBe(2 * 3 + 2 * 4);
    const { edges, left } = freeEdges(s.pos, s.faces, (i) => s.v[i]);
    expect(left).toEqual({ root: 3, seam: 0, slit: 0 });
    expect(edges.length).toBe(3 + 2 * 4); // the tip and both sides
  });

  it('leaves out a seam, where two sheets meet unwelded', () => {
    // two sheets side by side, the second's left edge 0.2 mm from the first's right edge
    const a = sheet(2, 4), b = sheet(2, 4, 0.0202);
    const n = a.pos.length;
    const pos = [...a.pos, ...b.pos], v = [...a.v, ...b.v], faces = [...a.faces, ...b.faces.map((f) => f.map((i) => i + n))];
    const { edges, left } = freeEdges(pos, faces, (i) => v[i]);
    expect(left.seam).toBe(8); // four edges down each side of the seam
    expect(edges.length).toBe(2 * (2 + 4)); // each sheet's tip and outer side
  });

  it('leaves out a small hole, and the slit in the sample\'s back where two walls part for 20 mm and meet again', () => {
    // a 3 × 3 sheet of 5 mm quads without its middle one: a hole 20 mm round
    const s = sheet(3, 3), half = s.pos.map((p) => p.map((v) => v / 2));
    const faces = s.faces.filter((_, i) => i !== 4);
    const { edges, left } = freeEdges(half, faces, (i) => s.v[i]);
    expect(left).toEqual({ root: 3, seam: 0, slit: 4 });
    expect(edges.length).toBe(3 + 2 * 3);
    // the sample's back: two edges, 19.9 mm in all, whose ends are 0.4 mm apart (a line there showed as a stray tick)
    const doc = sampleDoc(), r = rigDocument(doc), g = convertDocument(doc)[0], uvs = r.groups[0].mesh.uvs;
    const back = freeEdges(g.pos, g.faces, (i) => uvs[i * 2 + 1]);
    expect(back.left.slit).toBeGreaterThanOrEqual(2);
    expect(back.edges.some(([a, b]) => a === 119 || b === 119)).toBe(false);
  });

  it('makes a closed bead round each edge, its sides facing out, as thin as HEM_RADIUS', () => {
    const s = sheet(1, 2);
    const { edges } = freeEdges(s.pos, s.faces, (i) => s.v[i]);
    const { rings, tris } = hemRings(s.pos, s.normals, edges);
    expect(rings.length).toBe(new Set(edges.flat()).size);
    expect(tris.length).toBe(edges.length * 18);
    const ringOf = new Map(rings);
    for (const [v, ring] of rings) for (const [p, n] of ring) {
      expect(Math.hypot(...sub(p, s.pos[v]))).toBeCloseTo(HEM_RADIUS, 12);
      expect(Math.hypot(...n)).toBeCloseTo(1, 9);
    }
    // every triangle faces away from the edge it hems (wound outwards, so the outline draws round it)
    for (let t = 0; t < tris.length; t += 3) {
      const [p0, p1, p2] = tris.slice(t, t + 3).map(([v, k]) => ringOf.get(v)[k][0]);
      const [va, vb] = [...new Set(tris.slice(t, t + 3).map(([v]) => v))];
      const mid = [0, 1, 2].map((q) => (s.pos[va][q] + s.pos[vb][q]) / 2), c = [0, 1, 2].map((q) => (p0[q] + p1[q] + p2[q]) / 3);
      expect(dot(cross(sub(p1, p0), sub(p2, p0)), sub(c, mid))).toBeGreaterThan(0);
    }
  });

  it('adds the hem after the item\'s own mesh, which stays as it was, the hem on its edges\' skin and texture', () => {
    const doc = sampleDoc();
    const plain = rigDocument(doc), hemmed = rigDocument(doc, { hem: true });
    expect('hem' in plain.stats).toBe(false);
    expect(hemmed.stats.hem.edges).toBeGreaterThan(200);
    expect(hemmed.stats.hem.triangles).toBe(hemmed.stats.hem.edges * 6);
    expect(hemmed.stats.vertices).toBe(plain.stats.vertices); // the counts are the hair's own
    hemmed.groups.forEach((g, gi) => {
      const p = plain.groups[gi].mesh, m = g.mesh, V = p.vertexCount;
      for (const k of ['positions', 'normals', 'uvs', 'skinIndex', 'skinWeight', 'indices']) expect(Array.from(m[k].subarray(0, p[k].length))).toEqual(Array.from(p[k]));
      for (let i = V; i < m.vertexCount; i++) {
        // the ring vertex's edge vertex: the one HEM_RADIUS away with the same texture coordinates and skin
        const near = [];
        for (let j = 0; j < V; j++) if (Math.hypot(m.positions[i * 3] - p.positions[j * 3], m.positions[i * 3 + 1] - p.positions[j * 3 + 1], m.positions[i * 3 + 2] - p.positions[j * 3 + 2]) < HEM_RADIUS * 1.01) near.push(j);
        expect(near.some((j) => m.uvs[i * 2] === p.uvs[j * 2] && m.uvs[i * 2 + 1] === p.uvs[j * 2 + 1]
          && [0, 1, 2, 3].every((q) => m.skinIndex[i * 4 + q] === p.skinIndex[j * 4 + q] && m.skinWeight[i * 4 + q] === p.skinWeight[j * 4 + q]))).toBe(true);
      }
    });
    expect(hemmed.groups.find((g) => /crown/i.test(g.name)).mesh.vertexCount).toBe(plain.groups.find((g) => /crown/i.test(g.name)).mesh.vertexCount); // the crown's rim is all root
  });

  it('lines a flat lock\'s sides and tip, not its root; profile locks, closed but for their roots, have nothing to hem', () => {
    const doc = sampleDoc();
    const g = addGroup(doc, { name: 'Flat' });
    const c = addCurve(doc, [[0.05, 0.175, 0.085], [0.052, 0.15, 0.1], [0.05, 0.125, 0.108], [0.047, 0.1, 0.112], [0.043, 0.075, 0.113]], { group: g.id });
    addRibbon(doc, c.id, { w: 0.008, view: [0, 0, 1] });
    const r = rigDocument(doc), gi = r.groups.findIndex((x) => x.id === g.id), m = convertDocument(doc)[gi], uvs = r.groups[gi].mesh.uvs;
    const { edges, left } = freeEdges(m.pos, m.faces, (i) => uvs[i * 2 + 1]);
    expect(left.root).toBeGreaterThan(0);
    expect(edges.length).toBe(openEdges(m.faces).length - left.root);
    expect(edges.some(([a, b]) => uvs[a * 2 + 1] === 1 || uvs[b * 2 + 1] === 1)).toBe(true); // the tip
    expect(edges.every(([a, b]) => uvs[a * 2 + 1] > 0 || uvs[b * 2 + 1] > 0)).toBe(true); // no root edge
    // two profile locks: the item with edge lines is the item without, byte for byte
    const tubes = newDocument();
    for (const x of [-0.03, 0.03]) { const t = addCurve(tubes, [[x, 0.15, -0.1], [x, 0.1, -0.12], [x, 0.05, -0.12]]); addTube(tubes, t.id, { samples: sampleCurves(tubes) }); }
    const off = hairGlb(tubes).glb;
    tubes.look.edgeLines = true;
    const on = hairGlb(tubes);
    expect(on.hair.stats.hem).toEqual({ edges: 0, vertices: 0, triangles: 0 });
    expect(on.glb).toEqual(off);
  });

  it('is in the item only when the look asks for it with the outline on; the item otherwise byte for byte as before', () => {
    const doc = sampleDoc();
    doc.look = { ...newDocument().look };
    const before = hairGlb(doc).glb;
    expect(lookOf(doc).edgeLines).toBeUndefined();
    doc.look.edgeLines = false;
    expect(hairGlb(doc).glb).toEqual(before);
    doc.look.edgeLines = true;
    const withIt = hairGlb(doc);
    expect(withIt.glb.length).toBeGreaterThan(before.length);
    expect(withIt.hair.stats.hem.edges).toBeGreaterThan(200);
    doc.look.outline = 0; // no outline: nothing to draw round the hem, so no hem
    expect(lookOf(doc).edgeLines).toBeUndefined();
    expect(hairGlb(doc).hair.stats.hem).toBeUndefined();
  });

  it('is checked and saved, and set and cleared as undo steps', () => {
    const doc = newDocument();
    doc.look.edgeLines = true;
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.look.edgeLines).toBe(true);
    doc.look.edgeLines = 1;
    expect(validateDocument(doc).errors.map((e) => e.path)).toEqual(['look.edgeLines']);
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(newDocument()));
    ed.setLook({ shine: 0.6 }, 'Highlight');
    expect('edgeLines' in ed.document.look).toBe(false);
    ed.setLook({ edgeLines: true }, 'Edge lines');
    expect(lookOf(ed.document).edgeLines).toBe(true);
    ed.setLook({ edgeLines: false }, 'No edge lines');
    expect(lookOf(ed.document).edgeLines).toBeUndefined();
    ed.undo();
    expect(ed.document.look.edgeLines).toBe(true);
    ed.undo();
    expect('edgeLines' in ed.document.look).toBe(false);
  });
});
