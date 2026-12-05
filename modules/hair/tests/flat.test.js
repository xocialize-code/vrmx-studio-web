// Profile locks lying flat on the head (gap plan B20; src/core/tube.js framesAlong's `outward`, a tube's `face`): a lock
// starting at the crown stood its profile up like a fin with V1's frames, all the way down; facing out from the head's
// centre it lies along the head. Locks made from a generated hair lie flat; saved locks keep V1's frames.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, addCurve, addGroup, addTube, bakeMirror, validateDocument, parseDocument, serializeDocument } from '../src/core/document.js';
import { framesAlong, tubeRings, tubeMesh } from '../src/core/tube.js';
import { strandsFromGlb, chainsFromGlb, addChainsToDocument } from '../src/core/fromGenerated.js';
import { setTips, tipsOf, rootWidthOf, tubesOn } from '../src/core/tips.js';
import { sampleCurves } from '../src/core/wall.js';
import { sub, dot, cross, normalize } from '../src/core/vec.js';
import { createEditor } from '../src/editor.js';

const C = [0, 0.093, 0.002], R = 0.1;
// a line over a sphere of radius R round C, 12 mm above it, from `polar0` to `polar1` degrees down from the top, at
// azimuth `az` (0 = in front, 180 = behind), or from azimuth az to az1
function overHead(polar0, polar1, az = 180, az1 = az, n = 12) {
  return Array.from({ length: n }, (_, i) => {
    const f = i / (n - 1), t = ((polar0 + (polar1 - polar0) * f) * Math.PI) / 180, a = ((az + (az1 - az) * f) * Math.PI) / 180, r = R + 0.012;
    return [C[0] + r * Math.sin(t) * Math.sin(a), C[1] + r * Math.cos(t), C[2] + r * Math.sin(t) * Math.cos(a)];
  });
}
// the angle (degrees) between a ring's wide side (Quad: point 0 → point 1) and the way out from the centre
function lie(rings, cent, k) {
  const w = normalize(sub(rings[k][1], rings[k][0])), out = normalize(sub(cent[k], C));
  return (Math.acos(Math.min(1, Math.abs(dot(w, out)))) * 180) / Math.PI;
}
function oneLock(points, face) {
  const doc = newDocument();
  const c = addCurve(doc, points);
  const u = addTube(doc, c.id, { samples: sampleCurves(doc) });
  if (face) u.face = face;
  return { doc, u, line: sampleCurves(doc).get(c.id) };
}
const sample = () => new Uint8Array(readFileSync(path.resolve(__dirname, '../public/samples/hair-mesh.glb')));

describe('profile locks lying flat on the head', () => {
  it('stands a lock from the crown up like a fin with V1\'s frames, and lays it along the head facing out', () => {
    // from 8° below the top, behind on one side, over to the other side and down, as the generated hair's strands
    // start (one straight back along a meridian happens to lie flat with V1's frames too)
    const fin = oneLock(overHead(8, 70, -170, 160));
    const flat = oneLock(overHead(8, 70, -170, 160), 'head');
    const A = tubeRings(fin.u, fin.line, { center: C }), B = tubeRings(flat.u, flat.line, { center: C });
    const at = (X) => [0, 0.25, 0.5, 0.9].map((f) => lie(X.rings, X.cent, Math.floor(f * (X.rings.length - 1))));
    for (const a of at(A)) expect(a).toBeLessThan(20); // on its edge, all the way down
    for (const b of at(B)) expect(b).toBeGreaterThan(80); // flat, all the way down
    // a lock rooted lower on the side lies flat either way: only the start differs
    const side = oneLock(overHead(70, 110, 90));
    const S = tubeRings(side.u, side.line, { center: C });
    expect(lie(S.rings, S.cent, 3)).toBeGreaterThan(80);
  });

  it('starts as V1 does where the lock leaves the head nearly straight out, and leaves V1\'s frames as they were', () => {
    const P = Array.from({ length: 10 }, (_, i) => [0.001, C[1] + R + 0.01 * i, C[2]]); // straight up from the top
    expect(framesAlong(P, C, { outward: true })).toEqual(framesAlong(P, C));
    const Q = overHead(8, 70);
    expect(framesAlong(Q, C, { outward: false })).toEqual(framesAlong(Q, C));
  });

  it('closes the root of a lock lying flat, facing back along it, and leaves V1\'s root open', () => {
    const v1 = oneLock(overHead(8, 70, 160)), flat = oneLock(overHead(8, 70, 160), 'head');
    const A = tubeMesh(v1.u, v1.line), B = tubeMesh(flat.u, flat.line, { center: C });
    const n = B.cols;
    expect(B.faces.length).toBe(A.faces.length + (n - 2)); // a fan over the first ring, no new vertices
    expect(B.pos.length).toBe(A.pos.length);
    const cap = B.faces.filter((f) => f.length === 3 && f.every((i) => i < n));
    expect(cap).toHaveLength(n - 2);
    expect(A.faces.some((f) => f.length === 3 && f.every((i) => i < n))).toBe(false);
    const back = sub(B.cent[0], B.cent[1]);
    for (const [a, b, c] of cap) expect(dot(cross(sub(B.pos[b], B.pos[a]), sub(B.pos[c], B.pos[a])), back)).toBeGreaterThan(0);
  });

  it('keeps the setting through saving and mirroring, and refuses any other value', () => {
    const { doc, u } = oneLock(overHead(8, 70, 150), 'head');
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.tubes[0].face).toBe('head');
    u.face = 'axis';
    expect(validateDocument(doc).ok).toBe(false);
    u.face = null;
    expect(validateDocument(doc).ok).toBe(true);
    delete u.face; // a document from before B20
    expect(parseDocument(serializeDocument(doc)).document.tubes[0].face).toBeUndefined();
    u.face = 'head';
    const m = bakeMirror(doc, doc.groups[0].id);
    expect(doc.tubes.find((t) => t.group === m.id).face).toBe('head');
  });

  it('lays locks made from a generated hair flat: every strand, and one per chain too', () => {
    for (const res of [strandsFromGlb(sample()), chainsFromGlb(sample())]) {
      const doc = newDocument();
      addChainsToDocument(doc, res.chains, { addGroup, addCurve, addTube });
      expect(doc.tubes.length).toBeGreaterThan(0);
      expect(doc.tubes.every((u) => u.face === 'head')).toBe(true);
      const s = sampleCurves(doc);
      const flat = doc.tubes.map((u) => { const X = tubeRings(u, s.get(u.curve), { center: C }); return lie(X.rings, X.cent, Math.floor(X.rings.length / 4)); });
      expect(Math.min(...flat)).toBeGreaterThan(70); // with V1's frames, half the strands lie under 45°
    }
  });

  it('sets several locks flat, and their root width, as one undo step each', () => {
    const doc = newDocument();
    const curves = [150, 165, 180, 195].map((az) => addCurve(doc, overHead(10, 70, az)));
    const s = sampleCurves(doc);
    for (const c of curves) addTube(doc, c.id, { samples: s });
    const tubes = doc.tubes;
    expect(tipsOf(tubes).flat).toBe(0);
    expect(setTips(tubes.slice(0, 2), { flat: true })).toBe(2);
    expect(tipsOf(tubes).flat).toBe(2);
    expect(setTips(tubes, { rootWidth: 0.5 })).toBe(4);
    for (const u of tubes) expect(rootWidthOf(u)).toBeCloseTo(0.5, 9);
    expect(setTips(tubes.slice(0, 1), { flat: false })).toBe(1);
    expect('face' in tubes[0]).toBe(false);

    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const ids = curves.map((c) => c.id);
    ed.setLockTips(ids, { flat: true }, 'Lie flat on the head');
    expect(tubesOn(ed.document, ids).every((u) => u.face === 'head')).toBe(true);
    ed.undo();
    expect(tipsOf(tubesOn(ed.document, ids)).flat).toBe(1);
  });
});
