// The generated hair's cards (gap plan B15, src/core/cards.js): reading a card's rings and its root, deleting cards from
// the index, shortening them along their own line; the file written with the shorter index, and locks from its chains.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { cardTable, withoutCards, withoutInnerWalls, cardsDrawn, trianglesOf, shortenCards, cardLength } from '../src/core/cards.js';
import { patchGlb } from '../src/viewport/generated.js';
import { chainsFromGlb } from '../src/core/fromGenerated.js';
import { parseGlb, buildGlb, readAccessor } from '@vrmxa-core/glb.js';

// a strand of `n` rings of four vertices, root first, hanging from `root` along a quarter circle of radius R in the
// x–y plane (so it bends), `w` wide at the root narrowing to w/4 at the tip; v from 0.94 at the root to 0.06 at the tip
function strand(root, n = 12, R = 0.2, w = 0.01) {
  const pos = [], uv = [], rank = [];
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1), a = (t * Math.PI) / 2;
    const c = [root[0] + R * Math.sin(a), root[1] - R * (1 - Math.cos(a)) - R * a * 0.5, root[2]];
    const half = (w * (1 - 0.75 * t)) / 2;
    for (const [dz, dy] of [[-half, 0], [0, half], [half, 0], [0, -half]]) { pos.push(c[0], c[1] + dy, c[2] + dz); uv.push(0.1, 0.94 - 0.88 * t); rank.push(k === 0 ? 0 : 1 + t); }
  }
  return { pos, uv, rank, n };
}
function hair(roots, opts) {
  const pos = [], uv = [], rank = [], index = [];
  for (const r of roots) {
    const s = strand(r, opts?.n), base = pos.length / 3;
    for (let k = 0; k + 1 < s.n; k++) for (let q = 0; q < 4; q++) {
      const a = base + k * 4 + q, b = base + k * 4 + ((q + 1) % 4), c = a + 4, d = b + 4;
      index.push(a, b, d, a, d, c);
    }
    pos.push(...s.pos); uv.push(...s.uv); rank.push(...s.rank);
  }
  return { pos: Float32Array.from(pos), uv: Float32Array.from(uv), rank: Float32Array.from(rank), index: Uint16Array.from(index) };
}
const centre = (P, ring) => [0, 1, 2].map((d) => ring.reduce((s, i) => s + P[i * 3 + d], 0) / ring.length);
const spread = (P, ring) => { const c = centre(P, ring); return Math.max(...ring.map((i) => Math.hypot(P[i * 3] - c[0], P[i * 3 + 1] - c[1], P[i * 3 + 2] - c[2]))); };
const sample = () => new Uint8Array(readFileSync(path.resolve(__dirname, '../public/samples/hair-mesh.glb')));
// the same hair as HairDeck builds it: a wall (two triangles) across every ring, the ends' among them
const across = (base, k) => { const a = base + k * 4; return [a, a + 2, a + 1, a, a + 3, a + 2]; };
const walled = (roots, n = 12) => { const h = hair(roots, { n }); return { ...h, index: Uint16Array.from([...h.index, ...roots.flatMap((_, s) => Array.from({ length: n }, (_x, k) => across(s * n * 4, k)).flat())]) }; };
// how many triangles meet at each edge: → the different counts
const facesPerEdge = (I) => { const e = new Map(); for (let t = 0; t < I.length; t += 3) for (let q = 0; q < 3; q++) { const k = [I[t + q], I[t + (q + 1) % 3]].sort((x, y) => x - y).join(); e.set(k, (e.get(k) || 0) + 1); } return [...new Set(e.values())].sort(); };

describe('the cards of a generated hair', () => {
  it('reads each card\'s rings, root first: by the skin, else by the texture rows', () => {
    const h = hair([[0, 1.6, 0], [0.05, 1.6, 0], [0.1, 1.6, 0]]);
    const t = cardTable(h.pos, h.index, h.uv, h.rank);
    expect(t.count).toBe(3);
    for (const rings of t.rings) { expect(rings).toHaveLength(12); expect(rings.every((r) => r.length === 4)).toBe(true); }
    expect(t.rings[1][0]).toEqual([48, 49, 50, 51]); // the second strand's first ring: its root
    // the skin says which end: reversed ranks put the other end first; without a skin, high v is the root
    const flipped = cardTable(h.pos, h.index, h.uv, h.rank.map((r) => 3 - r));
    expect(flipped.rings[1][0]).toEqual([92, 93, 94, 95]);
    expect(cardTable(h.pos, h.index, h.uv, null).rings[1][0]).toEqual([48, 49, 50, 51]);
    expect(cardTable(h.pos, h.index, null, null).rings[0]).toBeNull(); // no texture rows: can be deleted, not shortened
  });

  it('deletes cards from the index, keeping its type and every other triangle; never all of them', () => {
    const h = hair([[0, 1.6, 0], [0.05, 1.6, 0], [0.1, 1.6, 0]]);
    const t = cardTable(h.pos, h.index, h.uv, h.rank);
    const next = withoutCards(h.index, t, new Set([1]));
    expect(next).toBeInstanceOf(Uint16Array);
    expect(next.length).toBe((h.index.length * 2) / 3);
    expect([...cardsDrawn(next, t)].sort()).toEqual([0, 2]);
    // a second delete from the shorter index goes by the same card numbers
    const again = withoutCards(next, t, new Set([2]));
    expect([...cardsDrawn(again, t)]).toEqual([0]);
    expect(trianglesOf(h.index, t, new Set([1])).length).toBe(h.index.length / 3);
    expect(withoutCards(h.index, t, new Set([0, 1, 2]))).toBeNull();
  });

  it('shortens a card along its own line: the root stays, the length is kept to the share, the tip keeps its taper', () => {
    const h = hair([[0, 1.6, 0], [0.05, 1.6, 0]], { n: 24 });
    const t = cardTable(h.pos, h.index, h.uv, h.rank);
    const L = cardLength(h.pos, t, 0);
    const r = shortenCards(h.pos, t, new Set([0]), 0.6);
    expect(r.shortened).toBe(1);
    expect(cardLength(r.points, t, 0)).toBeCloseTo(L * 0.6, 3);
    const rings = t.rings[0];
    for (const i of rings[0]) for (let d = 0; d < 3; d++) expect(r.points[i * 3 + d]).toBe(h.pos[i * 3 + d]);
    expect(spread(r.points, rings.at(-1))).toBeCloseTo(spread(h.pos, rings.at(-1)), 6); // as narrow as it was
    // every ring's centre on the line the card had (the polyline through its old centres)
    const old = rings.map((ring) => centre(h.pos, ring));
    const toLine = (p) => Math.min(...old.slice(1).map((b, k) => { const a = old[k], ab = b.map((v, d) => v - a[d]), ap = p.map((v, d) => v - a[d]); const u = Math.max(0, Math.min(1, ap.reduce((s, v, d) => s + v * ab[d], 0) / ab.reduce((s, v) => s + v * v, 0))); return Math.hypot(...ap.map((v, d) => v - ab[d] * u)); }));
    for (const ring of rings) expect(toLine(centre(r.points, ring))).toBeLessThan(2e-4);
    // the other card is untouched
    for (const i of t.rings[1].flat()) expect(r.points[i * 3 + 1]).toBe(h.pos[i * 3 + 1]);
  });

  it('writes a shorter index into the file, and reads the cards there as the editor did', () => {
    const bytes = sample();
    const { json, bin } = parseGlb(bytes);
    const prim = json.meshes[0].primitives[0];
    const P = readAccessor(json, bin, prim.attributes.POSITION), I = readAccessor(json, bin, prim.indices), UV = readAccessor(json, bin, prim.attributes.TEXCOORD_0);
    const t = cardTable(P, I, UV);
    expect(t.count).toBe(132);
    expect(t.rings.every((r) => r && r.every((x) => x.length === 4))).toBe(true);
    const next = withoutCards(I, t, new Set([0, 5, 9]));
    const out = parseGlb(patchGlb(bytes, [{ mesh: 0, primitive: 0, index: next }]));
    const acc = out.json.accessors[out.json.meshes[0].primitives[0].indices];
    expect(acc.count).toBe(next.length);
    expect([...readAccessor(out.json, out.bin, out.json.meshes[0].primitives[0].indices)]).toEqual([...next]);
    expect([...cardsDrawn(next, t)]).not.toContain(5);
    // an index longer than the file's, or of no triangles, is not written
    expect(parseGlb(patchGlb(bytes, [{ mesh: 0, primitive: 0, index: new Uint32Array(0) }])).json.accessors[prim.indices].count).toBe(I.length);
  });

  it('leaves out of the locks a chain whose cards are all deleted, and keeps one that still has a card', () => {
    const bytes = sample();
    const { json, bin } = parseGlb(bytes);
    const prim = json.meshes[0].primitives[0];
    const P = readAccessor(json, bin, prim.attributes.POSITION), I = readAccessor(json, bin, prim.indices), J = readAccessor(json, bin, prim.attributes.JOINTS_0), W = readAccessor(json, bin, prim.attributes.WEIGHTS_0);
    const t = cardTable(P, I);
    const before = chainsFromGlb(bytes).chains;
    // the cards each chain carries (by the joint that moves each vertex most)
    const skin = json.skins[0], springs = json.extensions.VRMC_springBone.springs;
    const chainOfNode = new Map(springs.flatMap((s, ci) => s.joints.map((j) => [j.node, ci])));
    const cardsOfChain = springs.map(() => new Set());
    for (let v = 0; v < P.length / 3; v++) {
      let b = 0; for (let q = 1; q < 4; q++) if (W[v * 4 + q] > W[v * 4 + b]) b = q;
      const ci = chainOfNode.get(skin.joints[J[v * 4 + b]]);
      if (ci != null) cardsOfChain[ci].add(t.card[v]);
    }
    const shared = cardsOfChain.findIndex((s) => s.size > 1), only = cardsOfChain.findIndex((s) => s.size >= 1);
    // all of one chain's cards gone: one lock fewer
    const gone = parseGlb(patchGlb(bytes, [{ mesh: 0, primitive: 0, index: withoutCards(I, t, cardsOfChain[only]) }]));
    const after = chainsFromGlb(patchGlb(bytes, [{ mesh: 0, primitive: 0, index: withoutCards(I, t, cardsOfChain[only]) }])).chains;
    expect(gone.json.accessors[prim.indices].count).toBeLessThan(I.length);
    expect(after.length).toBe(before.length - 1);
    expect(after.map((c) => c.name)).not.toContain(before[only].name);
    // one card of a chain that has more: the chain stays
    const one = new Set([[...cardsOfChain[shared]][0]]);
    expect(chainsFromGlb(patchGlb(bytes, [{ mesh: 0, primitive: 0, index: withoutCards(I, t, one) }])).chains.length).toBe(before.length);
  });

  it('leaves out the walls inside each card, and keeps its ends: closed, every edge between two triangles', () => {
    const h = walled([[0, 1.6, 0], [0.05, 1.6, 0]]);
    const t = cardTable(h.pos, h.index, h.uv, h.rank);
    expect(facesPerEdge(h.index)).toEqual([2, 3]); // a wall's edge has a side above it and one below
    const next = withoutInnerWalls(h.index, t);
    expect(next).toBeInstanceOf(Uint16Array);
    expect(h.index.length - next.length).toBe(2 * 10 * 2 * 3); // two cards, ten inner rings, two triangles
    expect(facesPerEdge(next)).toEqual([2]);
    expect(new Set(next).size).toBe(h.pos.length / 3); // every vertex still used
    expect(withoutInnerWalls(next, t)).toBe(next); // nothing more to take
    // after a card is deleted, the other's walls still go
    expect(withoutInnerWalls(withoutCards(h.index, t, new Set([0])), t).length).toBe(next.length / 2);
  });

  it('keeps every triangle of a card that is not closed without them, as in a sculpt', () => {
    const h = walled([[0, 1.6, 0], [0.05, 1.6, 0]]);
    const open = Uint16Array.from(h.index.slice(0, -6)); // the second card without its tip: its last wall can be seen
    const t = cardTable(h.pos, open, h.uv, h.rank);
    const next = withoutInnerWalls(open, t);
    expect(open.length - next.length).toBe(10 * 2 * 3); // the first card's only
    expect(trianglesOf(next, t, new Set([1]))).toEqual(trianglesOf(open, t, new Set([1])));
    // a loose flap lying on one ring isn't a wall
    const flap = hair([[0, 1.6, 0]]), i = flap.pos.length / 3;
    const pos = Float32Array.from([...flap.pos, flap.pos[20 * 3] + 0.02, flap.pos[20 * 3 + 1], flap.pos[20 * 3 + 2]]), uv = Float32Array.from([...flap.uv, 0.1, flap.uv[20 * 2 + 1]]);
    const index = Uint16Array.from([...flap.index, ...across(0, 0), ...across(0, 11), 20, 21, i]);
    expect(withoutInnerWalls(index, cardTable(pos, index, uv))).toBe(index);
    // without texture rows there are no rings to go by
    expect(withoutInnerWalls(h.index, cardTable(h.pos, h.index))).toBe(h.index);
  });

  it('takes a fifth off a HairDeck file, and nothing else in it changes', () => {
    const bytes = sample(), was = parseGlb(bytes), prim = was.json.meshes[0].primitives[0];
    const read = (g, k) => readAccessor(g.json, g.bin, k === 'I' ? prim.indices : prim.attributes[k]);
    const I = read(was, 'I'), next = withoutInnerWalls(I, cardTable(read(was, 'POSITION'), I, read(was, 'TEXCOORD_0')));
    expect([I.length / 3, next.length / 3]).toEqual([49744, 40112]);
    expect(facesPerEdge(next)).toEqual([2]);
    const now = parseGlb(patchGlb(bytes, [{ mesh: 0, primitive: 0, index: next }]));
    expect([...read(now, 'I')]).toEqual([...next]);
    for (const k of Object.keys(prim.attributes)) expect(Buffer.from(read(now, k).buffer).equals(Buffer.from(read(was, k).buffer))).toBe(true);
    for (const k of ['nodes', 'skins', 'materials', 'extensions']) expect(now.json[k]).toEqual(was.json[k]);
    expect(now.json.asset.extras).toMatchObject(was.json.asset.extras); // the licence record
  });

  it('writes no empty normals: a deleted card keeps the file\'s own, and the rest are the new ones', () => {
    const bytes = sample(), was = parseGlb(bytes), prim = was.json.meshes[0].primitives[0];
    const read = (g, k) => readAccessor(g.json, g.bin, k === 'I' ? prim.indices : prim.attributes[k]);
    const I = read(was, 'I'), own = read(was, 'NORMAL'), t = cardTable(read(was, 'POSITION'), I, read(was, 'TEXCOORD_0'));
    const index = withoutCards(I, t, new Set([0, 5]));
    // the hair reshaped, and its normals worked out again as the fit and the brushes do
    const position = Float32Array.from(read(was, 'POSITION'), (x, i) => x * [1.1, 0.9, 1][i % 3]);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(position, 3)).setIndex(new THREE.BufferAttribute(index, 1));
    g.computeVertexNormals();
    const normal = g.attributes.normal.array, at = (a, v) => [...a.slice(v * 3, v * 3 + 3)];
    const gone = [...t.card.keys()].filter((v) => t.card[v] === 0 || t.card[v] === 5);
    expect(gone.length).toBeGreaterThan(0);
    expect(gone.every((v) => Math.hypot(...at(normal, v)) === 0)).toBe(true); // three.js leaves them empty
    const first = patchGlb(bytes, [{ mesh: 0, primitive: 0, position, normal, index }]), now = read(parseGlb(first), 'NORMAL');
    const kept = new Set(gone);
    const wrong = [...t.card.keys()].filter((v) => String(at(now, v)) !== String(at(kept.has(v) ? own : normal, v)));
    expect(wrong).toEqual([]);
    // a file that already has empty ones, as an older project's copy may: up, so it is mended when it is written again
    const bad = parseGlb(bytes), acc = bad.json.accessors[prim.attributes.NORMAL], from = (bad.json.bufferViews[acc.bufferView].byteOffset || 0) + (acc.byteOffset || 0);
    const step = bad.json.bufferViews[acc.bufferView].byteStride || 12, bin = new Uint8Array(bad.bin);
    for (const v of gone) bin.fill(0, from + v * step, from + v * step + 12);
    const mended = read(parseGlb(patchGlb(buildGlb(bad.json, bin), [{ mesh: 0, primitive: 0, position, normal, index }])), 'NORMAL');
    expect(gone.every((v) => String(at(mended, v)) === '0,1,0')).toBe(true);
  });
});
