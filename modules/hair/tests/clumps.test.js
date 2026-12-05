// Several chains across a wide lock (gap plan B7, H2-13; src/core/rig.js clumpsOf): a chain per few curves, each
// vertex weighted by its curve's clump and blended across a wall between clumps; one chain for the default, a ring, a
// branching lock and any lock a fork joins; mirrored clumps; the setting kept and checked; the curtain in clumps.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addCurveFrom, appendAnchor, addWall, serializeDocument, parseDocument, validateDocument } from '../src/core/document.js';
import { lockTables } from '../src/core/convert.js';
import { rigDocument, clumpsOf } from '../src/core/rig.js';
import { makeCurtain } from '../src/core/curtain.js';
import { scalpField, headSurface } from '../src/core/scalp.js';

const col = (x, n, len, z = 0.08) => Array.from({ length: n }, (_, i) => [x + 0.002 * i, 0.18 - (len * i) / (n - 1), z]);
// `n` curves side by side (tips pointed unless said), `gap` apart from x0, walled in a line (or a ring), `len` long
function wide(n, { clump = 0, x0 = 0.03, gap = 0.012, ring = false, sym = false, tip = 'point', len = 0.2 } = {}) {
  const doc = newDocument();
  doc.groups[0].conv.clump = clump;
  doc.groups[0].conv.tip = tip;
  doc.groups[0].sym = sym;
  const cs = Array.from({ length: n }, (_, i) => addCurve(doc, col(x0 + gap * i, 4, len)));
  for (let i = 1; i < n; i++) addWall(doc, cs[i - 1].id, cs[i].id, { segs: 2 });
  if (ring) addWall(doc, cs[n - 1].id, cs[0].id, { segs: 2 });
  return { doc, cs };
}
const skinOf = (m, i) => {
  const s = new Map();
  for (let q = 0; q < 4; q++) if (m.skinWeight[i * 4 + q] > 0) s.set(m.skinIndex[i * 4 + q], +m.skinWeight[i * 4 + q].toFixed(4));
  return [...s.entries()].sort((a, b) => a[0] - b[0]);
};
function cracks(hair) {
  let bad = 0;
  for (const g of hair.groups) {
    const m = g.mesh, at = new Map();
    for (let i = 0; i < m.vertexCount; i++) {
      const key = [0, 1, 2].map((c) => Math.round(m.positions[i * 3 + c] / 2e-5)).join(',');
      const skin = JSON.stringify(skinOf(m, i));
      if (at.has(key)) { if (at.get(key) !== skin) bad++; } else at.set(key, skin);
    }
  }
  return bad;
}
// which spring each joint belongs to
const springOf = (hair) => { const m = new Map(); hair.rig.springs.forEach((s, si) => s.joints.forEach((j) => m.set(j.joint, si))); return m; };
// the vertices of the tip row (lowest y), left to right
function tipRow(g) {
  const m = g.mesh, ys = Array.from({ length: m.vertexCount }, (_, i) => m.positions[i * 3 + 1]);
  const low = Math.min(...ys);
  return ys.map((y, i) => [i, m.positions[i * 3]]).filter(([i]) => ys[i] < low + 1e-4).sort((a, b) => a[1] - b[1]).map(([i]) => i);
}

describe('several chains across a wide lock', () => {
  it('keeps one chain by default', () => {
    const hair = rigDocument(wide(9).doc);
    expect(hair.rig.springs).toHaveLength(1);
    expect(hair.rig.springs[0].name).toBe('HairLock 01');
  });

  it('gives a chain per few curves, in runs side by side, weights summing to one and nothing cracking', () => {
    const { doc, cs } = wide(9, { clump: 3, tip: 'open' }); // open tips, as a curtain's: a pointed tip meets in one vertex
    const [lock] = lockTables(doc);
    const c = clumpsOf(lock, 3);
    expect(c.count).toBe(3);
    expect(cs.map((x) => c.of.get(x.id))).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2]);
    expect(clumpsOf(lock, 2).count).toBe(5); // 9 / 2, rounded
    expect(clumpsOf(lock, 6).count).toBe(2); // 1.5, rounded
    expect(clumpsOf(lock, 10)).toBeNull(); // one chain
    expect(clumpsOf(lock, 0)).toBeNull();
    const hair = rigDocument(doc);
    expect(hair.rig.springs.map((s) => s.name)).toEqual(['HairLock 01a', 'HairLock 01b', 'HairLock 01c']);
    const [g] = hair.groups;
    for (let i = 0; i < g.mesh.vertexCount; i++) expect(g.mesh.skinWeight.slice(i * 4, i * 4 + 4).reduce((s, w) => s + w, 0)).toBeCloseTo(1, 5);
    expect(cracks(hair)).toBe(0);
    // across the tip: the left, middle and right thirds swing on their own chains
    const of = springOf(hair), tip = tipRow(g);
    const main = (i) => { const sk = skinOf(g.mesh, i).sort((a, b) => b[1] - a[1]); return of.get(sk[0][0]); };
    expect(main(tip[0])).toBe(0);
    expect(main(tip[Math.floor(tip.length / 2)])).toBe(1);
    expect(main(tip[tip.length - 1])).toBe(2);
    // the wall between two clumps blends: halfway across it, both chains carry the vertex
    const between = tip.filter((i) => { const ss = new Set(skinOf(g.mesh, i).map(([j]) => of.get(j))); return ss.size === 2; });
    expect(between.length).toBeGreaterThan(0);
    // and blends the right way: left to right along the tip, the first chain's share never rises
    const share = (i, si) => skinOf(g.mesh, i).filter(([j]) => of.get(j) === si).reduce((t, [, w]) => t + w, 0);
    for (let k = 1; k < tip.length; k++) expect(share(tip[k], 0)).toBeLessThanOrEqual(share(tip[k - 1], 0) + 1e-4);
    for (let k = 1; k < tip.length; k++) expect(share(tip[k], 2)).toBeGreaterThanOrEqual(share(tip[k - 1], 2) - 1e-4);
  });

  it('mirrors clumps: each side hangs only on its own side\'s chains', () => {
    const hair = rigDocument(wide(6, { clump: 2, sym: true }).doc);
    expect(hair.rig.springs.map((s) => s.name)).toEqual(['HairLock 01a', 'HairLock 01am', 'HairLock 01b', 'HairLock 01bm', 'HairLock 01c', 'HairLock 01cm']);
    const [g] = hair.groups, m = g.mesh;
    let checked = 0;
    for (let i = 0; i < m.vertexCount; i++) {
      const x = m.positions[i * 3];
      if (Math.abs(x) < 1e-3) continue;
      for (const [j] of skinOf(m, i)) {
        if (j === 0) continue; // the head
        expect(Math.sign(hair.rig.joints[j].position[0])).toBe(Math.sign(x));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(cracks(hair)).toBe(0);
  });

  it('keeps one chain for a ring of walls, too few curves, and both locks of a fork', () => {
    expect(rigDocument(wide(6, { clump: 2, ring: true }).doc).rig.springs).toHaveLength(1);
    expect(rigDocument(wide(3, { clump: 3 }).doc).rig.springs).toHaveLength(1);
    // a wide host of six curves (30 cm, longer than the branch, so it is built first and is the host), a branch welded
    // to its last curve for two spans then parting from it
    const { doc, cs } = wide(6, { clump: 2, len: 0.3 });
    const last = cs[5];
    const b1 = addCurveFrom(doc, last.anchors[0]);
    b1.anchors.push(last.anchors[1], last.anchors[2]);
    appendAnchor(doc, b1.id, [0.16, -0.035, 0.085]);
    const b2 = addCurve(doc, [[0.15, 0.18, 0.08], [0.16, 0.11, 0.082], [0.17, 0.04, 0.085], [0.18, -0.035, 0.088]]);
    addWall(doc, b1.id, b2.id);
    const tables = lockTables(doc);
    expect(tables[0].curves).toHaveLength(6);
    expect(tables[1].table.rowMeta.some((m) => m && m.host === 0)).toBe(true); // the wide lock is the host
    const hair = rigDocument(doc);
    expect(hair.rig.springs).toHaveLength(2); // the host in clumps would make four
    expect(cracks(hair)).toBe(0);
  });

  it('keeps the setting through saving, and refuses one that isn\'t a whole number 0–32', () => {
    const { doc } = wide(4, { clump: 2 });
    expect(parseDocument(serializeDocument(doc)).document.groups[0].conv.clump).toBe(2);
    for (const bad of [2.5, -1, 40, '3']) {
      doc.groups[0].conv.clump = bad;
      expect(validateDocument(doc).ok).toBe(false);
    }
    doc.groups[0].conv.clump = 0;
    expect(validateDocument(doc).ok).toBe(true);
    delete doc.groups[0].conv.clump; // a document from before B7
    expect(parseDocument(serializeDocument(doc)).document.groups[0].conv.clump).toBe(0);
  });

  it('hangs a curtain in clumps of three', () => {
    const R = 0.1, C = [0, 0.09, 0];
    const field = scalpField({ rows: 36, cols: 72, r: new Float32Array(36 * 72).fill(R) }, C);
    const on = (polar, az) => { const t = (polar * Math.PI) / 180, a = (az * Math.PI) / 180; return [C[0] + R * Math.sin(t) * Math.sin(a), C[1] + R * Math.cos(t), C[2] + R * Math.sin(t) * Math.cos(a)]; };
    const doc = newDocument();
    const line = addCurve(doc, [-50, -25, 0, 25, 50].map((az) => on(40, az)));
    const r = makeCurtain(doc, { curve: line.id }, { between: 1, length: 0.15 }, headSurface(field));
    expect(r.group.conv.clump).toBe(3);
    const hair = rigDocument(doc);
    expect(hair.rig.springs.map((s) => s.name)).toEqual(['HairLock 01a', 'HairLock 01b', 'HairLock 01c']);
    expect(cracks(hair)).toBe(0);
    // one chain along the middle of a fringe this wide runs inside the forehead; the clumps' chains stay outside
    const deepest = (h) => Math.min(...h.rig.joints.slice(1).map((j) => Math.hypot(j.position[0] - C[0], j.position[1] - C[1], j.position[2] - C[2]) - R));
    expect(deepest(hair)).toBeGreaterThan(0);
    r.group.conv.clump = 0;
    expect(deepest(rigDocument(doc))).toBeLessThan(-0.005);
  });
});
