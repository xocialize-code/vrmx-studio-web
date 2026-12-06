// Locks turned into editable meshes (PRD H2-29; src/core/meshItem.js, convert.js, rig.js): the exported item unchanged
// by turning; back to the lock as it was; a brush stroke on the mesh reaching the item, mirrored too; refusals; the
// fields checked; a baked mirror; bone controls on a mesh.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addCurveFrom, appendAnchor, addCrown, addWall, addTube, addRibbon, addGuide, serializeDocument, parseDocument, validateDocument, bakeMirror, removeItems } from '../src/core/document.js';
import { rigDocument } from '../src/core/rig.js';
import { placeCrown } from '../src/core/crown.js';
import { convertDocument } from '../src/core/convert.js';
import { makeMesh, backToLock, meshWhy, lockWhy, brushDoc, meshBrushable, meshNeighbours, setMeshVertices, vertexKey, getMesh, meshSpine } from '../src/core/meshItem.js';
import { brushWeights, moveDab, smoothDab, neighbours } from '../src/core/sculpt.js';
import { setBones } from '../src/core/bones.js';
import { hairItem, documentFromItem } from '../src/core/export.js';
import { checkItem } from '@vrmxa-core/checker.js';
import { extractElement, insertElement } from '../src/core/element.js';

const META = { authors: ['Hair Editor tests'], licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };
const col = (x, n, len, z = 0.08) => Array.from({ length: n }, (_, i) => [x + 0.002 * i, 0.18 - (len * i) / (n - 1), z]);

function doc3() {
  const doc = newDocument();
  const a1 = addCurve(doc, col(0.03, 4, 0.2)), a2 = addCurve(doc, col(0.05, 4, 0.2));
  addWall(doc, a1.id, a2.id, { segs: 2 });
  const t = addCurve(doc, col(0.08, 5, 0.22, 0.02));
  addTube(doc, t.id);
  const r = addCurve(doc, col(-0.08, 5, 0.22, 0.02));
  addRibbon(doc, r.id);
  return { doc, walled: a1.id, t: t.id, r: r.id };
}
// the item's geometry as a multiset of vertices with their skin's place: each vertex and where its weighted joints sit
function shape(doc) {
  const out = rigDocument(doc);
  const at = out.rig.joints.map(() => null);
  const world = (j) => { if (at[j]) return at[j]; const J = out.rig.joints[j]; const p = J.parent < 0 ? [0, 0, 0] : world(J.parent); return (at[j] = J.parent < 0 ? J.position : J.position); };
  const rows = [];
  for (const g of out.groups) {
    const m = g.mesh;
    for (let i = 0; i < m.vertexCount; i++) {
      const p = [0, 1, 2].map((q) => m.positions[i * 3 + q].toFixed(5));
      const skin = [];
      for (let q = 0; q < 4; q++) if (m.skinWeight[i * 4 + q] > 0.0005) skin.push(`${world(m.skinIndex[i * 4 + q]).map((v) => v.toFixed(5))}@${m.skinWeight[i * 4 + q].toFixed(3)}`);
      rows.push(`${p}|${skin.sort().join(';')}`);
    }
  }
  return { rows: rows.sort(), joints: out.rig.joints.length, springs: out.rig.springs.length, tris: out.groups.reduce((s, g) => s + g.mesh.indices.length, 0), stiff: out.rig.springs.map((s) => s.joints[0].stiffness).sort() };
}

describe('a lock turned into a mesh', () => {
  it('leaves the exported item as it was: the same vertices, skins, joints and triangles; the lock kept inside it', () => {
    for (const which of ['t', 'r']) {
      const { doc, ...ids } = doc3();
      const before = shape(doc);
      const k = makeMesh(doc, ids[which]);
      expect(k.error).toBeUndefined();
      expect(k.from).toBe(which === 't' ? 'tube' : 'ribbon');
      expect(doc.curves.some((c) => c.id === ids[which])).toBe(false);
      expect(k.lock.curves[0].id).toBe(ids[which]);
      const after = shape(doc);
      expect(after.joints).toBe(before.joints);
      expect(after.springs).toBe(before.springs);
      expect(after.tris).toBe(before.tris);
      expect(after.rows).toEqual(before.rows);
      expect(validateDocument(doc).errors).toEqual([]);
      // its faces say what made them: the mesh
      expect(convertDocument(doc).some((g) => g.src.some((s) => s.mesh === k.id))).toBe(true);
    }
  });

  it('goes back to its lock: the same geometry as before it was turned, in the mesh\'s group, with fresh ids', () => {
    const { doc, t } = doc3();
    const before = shape(doc);
    const k = makeMesh(doc, t);
    const g2 = doc.groups[0].id;
    const res = backToLock(doc, k.id);
    expect(res.error).toBeUndefined();
    expect(res.curve).not.toBe(t);
    expect(doc.meshes).toBeUndefined();
    expect(doc.tubes.some((u) => u.curve === res.curve && u.group === g2)).toBe(true);
    expect(shape(doc).rows).toEqual(before.rows);
    expect(validateDocument(doc).errors).toEqual([]);
    // a flat lock too, its per-anchor settings keyed by the new anchors
    const { doc: d2, r } = doc3();
    const b2 = shape(d2);
    const k2 = makeMesh(d2, r);
    const back = backToLock(d2, k2.id);
    const rib = d2.ribbons.find((x) => x.curve === back.curve);
    expect(Object.keys(rib.k).every((a) => d2.anchors[a])).toBe(true);
    expect(shape(d2).rows).toEqual(b2.rows);
  });

  it('takes the brushes: a move reaches the item, its chain following the moved rows; the root row held; one stroke smooths', () => {
    const { doc, t } = doc3();
    const k = makeMesh(doc, t);
    const bd = brushDoc(doc);
    const allowed = meshBrushable(doc, { meshIds: [k.id] });
    expect([...allowed].some((key) => getMesh(doc, k.id).vrow[+key.split(':')[2]] === 0)).toBe(false); // roots held
    const tip = k.pos[k.pos.length - 1];
    const w = brushWeights(bd, tip, 0.05, allowed);
    expect(w.length).toBeGreaterThan(3);
    const start = new Map(w.map(([id]) => [id, bd.anchors[id].slice()]));
    const before = rigDocument(doc);
    const moved = moveDab(start, w, [-0.03, 0, 0]);
    expect(setMeshVertices(doc, moved)).toEqual([]); // all went to the mesh
    const after = rigDocument(doc);
    // the item's mesh has the moved tip
    const q = getMesh(doc, k.id).pos[k.pos.length - 1];
    expect(q[0]).toBeCloseTo(tip[0] - 0.03, 5);
    const has = (o, p) => o.groups.some((g) => { const m = g.mesh; for (let i = 0; i < m.vertexCount; i++) if (Math.abs(m.positions[i * 3] - p[0]) < 1e-5 && Math.abs(m.positions[i * 3 + 1] - p[1]) < 1e-5 && Math.abs(m.positions[i * 3 + 2] - p[2]) < 1e-5) return true; return false; });
    expect(has(after, q)).toBe(true);
    expect(has(before, q)).toBe(false);
    // its chain's last joints moved with the rows
    const chain = (o) => o.chains.find((c) => c.key.startsWith('m'));
    expect(chain(after).joints.at(-1).position[0]).toBeLessThan(chain(before).joints.at(-1).position[0] - 0.005);
    expect(meshSpine(getMesh(doc, k.id)).cent).not.toBe(getMesh(doc, k.id).cent);
    // smoothing: the mesh's neighbours along its faces; anchors still have theirs
    const nb = meshNeighbours(doc, neighbours(doc));
    expect(nb.get(vertexKey(k.id, k.pos.length - 2))?.size).toBeGreaterThan(1);
    const sm = smoothDab(bd, w, 0.5, nb);
    expect(sm.length).toBeGreaterThan(0);
    // documents keep it through text
    const back = parseDocument(serializeDocument(doc));
    expect(back.ok).toBe(true);
    expect(back.document.meshes[0].pos.length).toBe(k.pos.length);
  });

  it('in a mirrored group: the brushed mesh mirrored in the item; a baked mirror copies it reflected, without a lock', async () => {
    const { doc, t } = doc3();
    doc.groups[0].sym = true;
    const k = makeMesh(doc, t);
    const tip = k.pos.length - 1, p = k.pos[tip].slice();
    setMeshVertices(doc, [[vertexKey(k.id, tip), [p[0] + 0.02, p[1], p[2]]]]);
    const out = rigDocument(doc);
    const has = (x, y, z) => out.groups.some((g) => { const m = g.mesh; for (let i = 0; i < m.vertexCount; i++) if (Math.abs(m.positions[i * 3] - x) < 1e-5 && Math.abs(m.positions[i * 3 + 1] - y) < 1e-5 && Math.abs(m.positions[i * 3 + 2] - z) < 1e-5) return true; return false; });
    expect(has(p[0] + 0.02, p[1], p[2])).toBe(true);
    expect(has(-(p[0] + 0.02), p[1], p[2])).toBe(true);
    expect(out.chains.filter((c) => c.key.startsWith('m')).length).toBe(2); // and its chain mirrored
    // the item checks clean and gives the mesh back
    const { bytes } = await hairItem(doc, { name: 'Mesh', meta: META });
    expect(await checkItem(bytes)).toEqual([]);
    const opened = await documentFromItem(bytes);
    expect(opened.ok).toBe(true);
    expect(opened.document.meshes[0].pos[tip][0]).toBeCloseTo(p[0] + 0.02, 6);
    // baked: a reflected copy in the new group, which can't go back
    const m = bakeMirror(doc, doc.groups[0].id);
    const copy = doc.meshes.find((x) => x.group === m.id);
    expect(copy.pos[tip][0]).toBeCloseTo(-(p[0] + 0.02), 6);
    expect(lockWhy(doc, copy.id)).toMatch(/no lock/);
    expect(validateDocument(doc).errors).toEqual([]);
  });

  it('refuses what it couldn\'t put back: walled locks, bare curves, loops, braids, shared anchors, guides; deletes with the selection', () => {
    const { doc, walled, t, r } = doc3();
    expect(meshWhy(doc, walled)).toMatch(/Walled/);
    const bare = addCurve(doc, col(0, 3, 0.05));
    expect(meshWhy(doc, bare.id)).toMatch(/Not a lock/);
    // a fork from the profile lock's anchor
    const fork = addCurveFrom(doc, doc.curves.find((c) => c.id === t).anchors[2]);
    fork.anchors.push(...addCurve(doc, [[0.1, 0, 0.05], [0.11, -0.02, 0.05]]).anchors);
    expect(meshWhy(doc, t)).toMatch(/shares anchors/);
    expect(makeMesh(doc, t).error).toMatch(/shares anchors/);
    const g = addGuide(doc, [{ curve: r, t: 0.5 }, { curve: walled, t: 0.5 }]);
    if (g) expect(meshWhy(doc, r)).toMatch(/guide/);
    // a mesh goes with removeItems, and the list goes when empty
    const { doc: d2, r: r2 } = doc3();
    const k = makeMesh(d2, r2);
    removeItems(d2, [k.id]);
    expect(d2.meshes).toBeUndefined();
  });

  it('takes a lock rooted on the crown: the root stays the crown\'s, the item unchanged, and going back roots on it again', () => {
    const doc = newDocument();
    const { crown } = addCrown(doc, placeCrown({ scale: 0.0125, back: [0, 0.17, -0.1] }), { step: 0.0094 });
    const low = doc.curves.find((c) => c.id === crown.low);
    const root = low.anchors[2], p = doc.anchors[root];
    const c = addCurveFrom(doc, root);
    appendAnchor(doc, c.id, [p[0] * 1.15, p[1] - 0.06, p[2] * 1.1]);
    appendAnchor(doc, c.id, [p[0] * 1.25, p[1] - 0.14, p[2] * 1.15]);
    addTube(doc, c.id);
    const before = shape(doc);
    expect(meshWhy(doc, c.id)).toBe('');
    const k = makeMesh(doc, c.id);
    expect(doc.anchors[root]).toBeTruthy(); // the crown keeps its anchor
    expect(k.lock.shared).toEqual([root]);
    expect(shape(doc).rows).toEqual(before.rows);
    expect(validateDocument(doc).errors).toEqual([]);
    const back = backToLock(doc, k.id);
    expect(doc.curves.find((x) => x.id === back.curve).anchors[0]).toBe(root);
    expect(shape(doc).rows).toEqual(before.rows);
  });

  it('is checked when read: indices in range, a row and column for each vertex, finite points', () => {
    const { doc, t } = doc3();
    makeMesh(doc, t);
    const bad = structuredClone(doc);
    bad.meshes[0].faces[0][0] = 99999;
    bad.meshes[0].vrow = bad.meshes[0].vrow.slice(1);
    const errs = JSON.stringify(validateDocument(bad).errors);
    expect(errs).toMatch(/faces/);
    expect(errs).toMatch(/vrow/);
    const bad1 = structuredClone(doc);
    bad1.meshes[0].pos[0][1] = null;
    expect(JSON.stringify(validateDocument(bad1).errors)).toMatch(/pos/);
    const far = structuredClone(doc);
    far.meshes[0].pos[0][0] = 3; // past the coordinate limit, as an anchor would be
    expect(JSON.stringify(validateDocument(far).errors)).toMatch(/pos/);
    const bad2 = structuredClone(doc);
    bad2.meshes[0].lock.curves = [];
    bad2.meshes[0].group = 'nope';
    const e2 = JSON.stringify(validateDocument(bad2).errors);
    expect(e2).toMatch(/lock/);
    expect(e2).toMatch(/group/);
  });

  it('carries its lock\'s bone controls, and takes them like a lock', () => {
    const { doc, t } = doc3();
    setBones(doc, [t], { swing: 'stiff', hold: 0.4 });
    const k = makeMesh(doc, t);
    expect(k.swing).toBe('stiff');
    expect(k.hold).toBe(0.4);
    expect(shape(doc).stiff.filter((v) => v === 2).length).toBe(1);
    setBones(doc, [k.id], { swing: 'fixed' });
    expect(rigDocument(doc).chains.some((c) => c.key.startsWith('m'))).toBe(false);
    const back = backToLock(doc, k.id);
    expect(doc.curves.find((c) => c.id === back.curve).swing).toBe('fixed');
  });
  it('refuses a lock another flat lock starts between, which would lose its end anchors', () => {
    const { doc, t } = doc3();
    const c = doc.curves.find((x) => x.id === t);
    const b = addCurve(doc, col(0.1, 4, 0.12, 0.03));
    addRibbon(doc, b.id, { ends: [c.anchors[1], c.anchors[2]] });
    expect(meshWhy(doc, t)).toMatch(/Another flat lock/);
  });

  it('makes an item on its own, with no lock left but meshes', async () => {
    const doc = newDocument();
    const t = addCurve(doc, col(0.08, 5, 0.22, 0.02));
    addTube(doc, t.id);
    makeMesh(doc, t.id);
    expect(doc.curves.length).toBe(0);
    const { bytes } = await hairItem(doc, { name: 'Mesh only', meta: META });
    expect(await checkItem(bytes)).toEqual([]);
  });

  it('goes into an element with its group, and goes back to its lock there; a shared root comes along only with its curve', () => {
    const doc = newDocument();
    const c1 = addCurve(doc, col(0.04, 4, 0.2, 0.05));
    const root = c1.anchors[0], p = doc.anchors[root];
    const c2 = addCurveFrom(doc, root);
    appendAnchor(doc, c2.id, [p[0] + 0.02, p[1] - 0.08, p[2] + 0.01]);
    appendAnchor(doc, c2.id, [p[0] + 0.03, p[1] - 0.16, p[2] + 0.02]);
    addTube(doc, c1.id); addTube(doc, c2.id);
    const k = makeMesh(doc, c2.id);
    expect(k.lock.shared).toEqual([root]);
    const g = k.group;
    // with the curve that shares its root: the lock roots on that curve's copied anchor
    const both = extractElement(doc, { groups: [g], curves: [c1.id, k.id] }).element;
    expect(validateDocument(both).errors).toEqual([]);
    const into = newDocument();
    const got = insertElement(into, both);
    expect(got.meshes.length).toBe(1);
    expect(validateDocument(into).errors).toEqual([]);
    const copied = into.curves.find((c) => got.curves.includes(c.id));
    const back = backToLock(into, got.meshes[0]);
    expect(into.curves.find((c) => c.id === back.curve).anchors[0]).toBe(copied.anchors[0]);
    expect(validateDocument(into).errors).toEqual([]);
    // the mesh alone: its lock comes back with a root of its own, where it was
    const alone = extractElement(doc, { groups: [g], curves: [k.id] }).element;
    expect(alone.curves.length).toBe(0);
    expect(alone.meshes[0].lock.shared).toBeUndefined();
    const into2 = newDocument();
    const got2 = insertElement(into2, alone);
    expect(got2.error).toBeUndefined();
    const back2 = backToLock(into2, got2.meshes[0]);
    const r2 = into2.curves.find((c) => c.id === back2.curve).anchors[0];
    expect(into2.anchors[r2]).toEqual(p);
    expect(validateDocument(into2).errors).toEqual([]);
  });
});
