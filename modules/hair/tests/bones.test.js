// Bone controls per lock (PRD H2-26; src/core/bones.js, rig.js): Fixed, Stiff and Free swing, a lock's own hold, on
// walled locks (trunk, clumps, a fork's branch), profile and flat locks; the setter writing the whole lock; the fields
// checked, kept out of documents that don't set them, and through an exported item.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addCurveFrom, appendAnchor, addWall, addTube, addRibbon, serializeDocument, parseDocument, validateDocument, splitWall, bakeMirror, addCrown } from '../src/core/document.js';
import { placeCrown } from '../src/core/crown.js';
import { rigDocument } from '../src/core/rig.js';
import { boneOf, chainSettings, setBones, boneWhy, bonesSummary, stiffOf, lockCurvesOf, STIFF, isRaised, liveStiffness } from '../src/core/bones.js';
import { hairItem, documentFromItem } from '../src/core/export.js';
import { checkItem } from '@vrmxa-core/checker.js';

const META = { authors: ['Hair Editor tests'], licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };
const col = (x, n, len, z = 0.08) => Array.from({ length: n }, (_, i) => [x + 0.002 * i, 0.18 - (len * i) / (n - 1), z]);

// two walled locks side by side, 20 cm each, and a profile lock and a flat lock
function doc4() {
  const doc = newDocument();
  const a1 = addCurve(doc, col(0.03, 4, 0.2)), a2 = addCurve(doc, col(0.05, 4, 0.2));
  addWall(doc, a1.id, a2.id, { segs: 2 });
  const b1 = addCurve(doc, col(-0.05, 4, 0.2)), b2 = addCurve(doc, col(-0.03, 4, 0.2));
  addWall(doc, b1.id, b2.id, { segs: 2 });
  const t = addCurve(doc, col(0.08, 5, 0.22, 0.02));
  const tube = addTube(doc, t.id);
  const r = addCurve(doc, col(-0.08, 5, 0.22, 0.02));
  const ribbon = addRibbon(doc, r.id);
  return { doc, a: [a1.id, a2.id], b: [b1.id, b2.id], t: t.id, r: r.id, tube, ribbon };
}
const chainOf = (out, prefix) => out.chains.filter((c) => c.key.startsWith(prefix) && !c.key.includes('~m'));

describe('bone controls per lock', () => {
  it('leave a document that sets none exactly as it was: the same rig, and no new fields written', () => {
    const { doc } = doc4();
    const before = rigDocument(doc);
    expect(before.chains.length).toBe(4);
    const text = serializeDocument(doc);
    expect(text).not.toMatch(/"swing"|"hold"/);
    expect(rigDocument(parseDocument(text).document).rig).toEqual(before.rig);
  });

  it('Fixed: the lock has no chain and its hair is all on the head; its neighbour still swings; not counted as dropped for the budget', () => {
    const { doc, a, b } = doc4();
    const before = rigDocument(doc);
    setBones(doc, [a[0]], { swing: 'fixed' });
    expect(doc.curves.filter((c) => a.includes(c.id)).every((c) => c.swing === 'fixed')).toBe(true); // the whole lock
    const out = rigDocument(doc);
    expect(out.chains.length).toBe(before.chains.length - 1);
    expect(out.stats.fixedForBudget).toBe(0);
    // every vertex of the first group's mesh on a chain belongs to the other locks; the head (joint 0) carries the fixed one
    const m = out.groups[0].mesh;
    let onHead = 0;
    for (let i = 0; i < m.vertexCount; i++) if (m.skinIndex[i * 4] === 0 && m.skinWeight[i * 4] === 1) onHead++;
    const m0 = before.groups[0].mesh;
    let onHead0 = 0;
    for (let i = 0; i < m0.vertexCount; i++) if (m0.skinIndex[i * 4] === 0 && m0.skinWeight[i * 4] === 1) onHead0++;
    expect(onHead).toBeGreaterThan(onHead0);
    expect(boneOf(doc, b).swing).toBe('free');
  });

  it('Stiff: the chain\'s stiffness three times the hairstyle\'s, at least 2, at most 4; the rest of its springs as they were', () => {
    const { doc, a } = doc4();
    setBones(doc, a, { swing: 'stiff' });
    const out = rigDocument(doc);
    const stiff = out.rig.springs.filter((s) => s.joints[0].stiffness > 1);
    expect(stiff.length).toBe(1);
    expect(stiff[0].joints[0].stiffness).toBe(2); // 0.6 × 3 = 1.8, raised to 2
    expect(stiff[0].joints[0].dragForce).toBe(0.4);
    expect(stiffOf(1)).toBe(3);
    expect(stiffOf(2)).toBe(4);
    expect(STIFF.least).toBe(2);
    doc.springs = { stiffness: 1 };
    expect(rigDocument(doc).rig.springs.map((s) => s.joints[0].stiffness).sort()).toEqual([1, 1, 1, 3]);
  });

  it('keep a Stiff lock raised in Try On as the hairstyle\'s stiffness changes (the item loaded it stiffer than the rest)', () => {
    const { doc, a } = doc4();
    setBones(doc, a, { swing: 'stiff' });
    const loaded = rigDocument(doc).rig.springs.map((s) => s.joints[0].stiffness);
    const raised = loaded.map((v) => isRaised(v, 0.6));
    expect(raised.filter(Boolean).length).toBe(1);
    // the slider moved to 1.2: the stiff chain to 3.6, the rest to 1.2
    expect(loaded.map((v, i) => liveStiffness(raised[i], 1.2))).toEqual(loaded.map((v) => (v > 1 ? stiffOf(1.2) : 1.2)));
    expect(liveStiffness(true, 1.2)).toBeCloseTo(3.6, 9);
    expect(isRaised(0.6, 0.6)).toBe(false);
    expect(isRaised(undefined, 0.6)).toBe(false);
  });

  it('a lock\'s own hold moves its first joint along it; 0 holds nothing; the largest hold among its curves governs', () => {
    const { doc, a } = doc4();
    const first = () => chainOf(rigDocument(doc), 'c').map((c) => c.joints[0].along).sort((x, y) => x - y);
    const auto = first();
    setBones(doc, [a[1]], { hold: 0 });
    const zero = first();
    expect(zero[0]).toBeCloseTo(0, 6);
    setBones(doc, [a[1]], { hold: 0.7 });
    const held = first();
    expect(Math.max(...held)).toBeGreaterThan(Math.max(...auto));
    // a curve with a smaller hold doesn't lower it
    doc.curves.find((c) => c.id === a[0]).hold = 0.1;
    expect(boneOf(doc, a).hold).toBe(0.7);
    setBones(doc, [a[0]], { hold: null });
    expect(doc.curves.filter((c) => a.includes(c.id)).some((c) => 'hold' in c)).toBe(false);
    expect(first()).toEqual(auto);
  });

  it('profile and flat locks read their one curve', () => {
    const { doc, t, r } = doc4();
    setBones(doc, [t], { swing: 'fixed' });
    let out = rigDocument(doc);
    expect(chainOf(out, 't').length).toBe(0);
    expect(chainOf(out, 'r').length).toBe(1);
    setBones(doc, [t], { swing: 'free' });
    setBones(doc, [r], { swing: 'stiff' });
    out = rigDocument(doc);
    expect(chainOf(out, 't').length).toBe(1);
    expect(chainOf(out, 'r')[0].spring.stiffness).toBe(2);
    expect(doc.curves.find((c) => c.id === t).swing).toBeUndefined(); // free takes the field away
  });

  it('a lock in clumps: Fixed takes every clump\'s chain away, Stiff stiffens them all', () => {
    const doc = newDocument();
    doc.groups[0].conv.clump = 2; doc.groups[0].conv.tip = 'open';
    const cs = Array.from({ length: 6 }, (_, i) => addCurve(doc, col(0.03 + 0.012 * i, 4, 0.2)));
    for (let i = 1; i < 6; i++) addWall(doc, cs[i - 1].id, cs[i].id, { segs: 2 });
    expect(rigDocument(doc).chains.length).toBe(3);
    setBones(doc, [cs[2].id], { swing: 'stiff' });
    expect(rigDocument(doc).chains.every((c) => c.spring.stiffness === 2)).toBe(true);
    setBones(doc, [cs[2].id], { swing: 'fixed' });
    const out = rigDocument(doc);
    expect(out.chains.length).toBe(0);
    expect(out.stats.fixedForBudget).toBe(0);
  });

  it('a fork: a fixed branch follows the host\'s joint, a fixed host leaves the branch on the head; a branch\'s own hold is from where it leaves', () => {
    const doc = newDocument();
    const a1 = addCurve(doc, col(0.03, 4, 0.24)), a2 = addCurve(doc, col(0.06, 4, 0.24));
    addWall(doc, a1.id, a2.id);
    const b1 = addCurveFrom(doc, a2.anchors[0]);
    b1.anchors.push(a2.anchors[1], a2.anchors[2]);
    appendAnchor(doc, b1.id, [0.1, -0.035, 0.085]);
    const b2 = addCurve(doc, [[0.09, 0.18, 0.08], [0.1, 0.11, 0.082], [0.11, 0.04, 0.085], [0.12, -0.035, 0.088]]);
    addWall(doc, b1.id, b2.id);
    const base = rigDocument(doc);
    expect(base.chains.length).toBe(2);
    const branchParent = base.chains[1].parent;
    expect(branchParent).not.toBe('head');
    // the branch fixed: only the host's chain
    setBones(doc, [b2.id], { swing: 'fixed' });
    expect(lockCurvesOf(doc, b2.id).sort()).toEqual([b1.id, b2.id].sort());
    let out = rigDocument(doc);
    expect(out.chains.length).toBe(1);
    // the host fixed instead: the branch hangs from the head
    setBones(doc, [b2.id], { swing: 'free' });
    setBones(doc, [a1.id], { swing: 'fixed' });
    out = rigDocument(doc);
    expect(out.chains.length).toBe(1);
    expect(out.chains[0].parent).toBe('head');
    // a branch's own hold: its first joint that share along the branch, not at the fork
    setBones(doc, [a1.id], { swing: 'free' });
    const at0 = rigDocument(doc).chains[1].joints[0].along;
    expect(at0).toBeCloseTo(0, 6);
    setBones(doc, [b2.id], { hold: 0.5 });
    expect(rigDocument(doc).chains[1].joints[0].along).toBeGreaterThan(0.01);
  });

  it('say why a curve takes none: a loop, a bare curve; and sum them up for a panel', () => {
    const { doc, a, b, t } = doc4();
    const bare = addCurve(doc, col(0, 3, 0.05));
    expect(boneWhy(doc, a[0])).toBe('');
    expect(boneWhy(doc, t)).toBe('');
    expect(boneWhy(doc, bare.id)).toMatch(/Not a lock yet/);
    expect(setBones(doc, [bare.id], { swing: 'fixed' })).toEqual([]);
    expect(bare.swing).toBeUndefined();
    const loop = addCurve(doc, [[0.1, 0.1, 0.1], [0.12, 0.08, 0.1], [0.1, 0.06, 0.1], [0.08, 0.08, 0.1]]);
    loop.closed = true; addTube(doc, loop.id);
    expect(boneWhy(doc, loop.id)).toMatch(/loop/);
    const { crown } = addCrown(doc, placeCrown({ scale: 0.0125, back: [0, 0.17, -0.1] }), { step: 0.0094 });
    expect(boneWhy(doc, crown.part)).toMatch(/crown/);
    expect(boneWhy(doc, doc.curves.find((c) => c.group === crown.group && c.id !== crown.part && c.id !== crown.low).id)).toMatch(/crown/);
    // a summary counts locks, not curves
    setBones(doc, [a[0]], { swing: 'stiff', hold: 0.3 });
    let s = bonesSummary(doc, [...a, ...b, bare.id]);
    expect(s.count).toBe(2);
    expect(s.swing).toBe('');
    expect(s.hold).toEqual({ set: 1, min: 0.3, max: 0.3 });
    setBones(doc, [b[0]], { swing: 'stiff' });
    s = bonesSummary(doc, [...a, ...b]);
    expect(s.swing).toBe('stiff');
    expect(chainSettings({ stiffness: 0.6 }, { swing: 'fixed', hold: null })).toBeNull();
  });

  it('are checked when a document is read, and kept by a split wall, a baked mirror and an exported item', async () => {
    const { doc, a } = doc4();
    setBones(doc, a, { swing: 'stiff', hold: 0.25 });
    expect(validateDocument(doc).errors).toEqual([]);
    const bad = structuredClone(doc);
    bad.curves[0].swing = 'loose'; bad.curves[1].hold = 1.5;
    const errs = JSON.stringify(validateDocument(bad).errors);
    expect(errs).toMatch(/swing/);
    expect(errs).toMatch(/hold/);
    // a split wall's middle curve and a baked mirror's curves carry them
    const w = doc.walls.find((x) => a.includes(x.a));
    const pa = doc.anchors[doc.curves.find((c) => c.id === a[0]).anchors[0]];
    const res = splitWall(doc, w.id, col(0.04, 4, 0.2));
    expect(res.curve.swing).toBe('stiff');
    expect(res.curve.hold).toBe(0.25);
    expect(pa).toBeTruthy();
    doc.groups[0].sym = true;
    bakeMirror(doc, doc.groups[0].id);
    expect(doc.curves.filter((c) => c.swing === 'stiff').length).toBe(6);
    // through an exported item, which the checker passes
    const { bytes } = await hairItem(doc, { name: 'Bones', meta: META });
    const back = await documentFromItem(bytes);
    expect(back.ok).toBe(true);
    expect(back.document.curves.filter((c) => c.swing === 'stiff' && c.hold === 0.25).length).toBe(6);
    const findings = await checkItem(bytes);
    expect(findings).toEqual([]);
  });
});
