// Locks from a generated hair's chains as strands (gap plan B17, src/core/fromGenerated.js): each chain's cards put
// together where they lie near one another all along, a lock per strand as wide as its own cards, each with its own
// spring chain; the cap widened to keep the joints in budget; one lock per chain still there; deleted cards left out.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chainsFromGlb, strandsFromGlb, groupCards, jointsOf, addChainsToDocument, STRAND_DEFAULTS } from '../src/core/fromGenerated.js';
import * as D from '../src/core/document.js';
import { rigDocument } from '../src/core/rig.js';
import { cardTable, withoutCards } from '../src/core/cards.js';
import { patchGlb } from '../src/viewport/generated.js';
import { parseGlb, readAccessor, buildGlb } from '../src/vendor/vrmxa-core/glb.js';

const sample = () => new Uint8Array(readFileSync(path.resolve(__dirname, '../public/samples/hair-mesh.glb')));
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('locks from a generated hair as strands', () => {
  it('keeps one lock per chain unless strands are asked for', () => {
    const { chains } = chainsFromGlb(sample());
    expect(chains).toHaveLength(30);
    expect(chains.every((c) => c.cards === 0 && c.from === c.name)).toBe(true);
  });

  it('makes a lock per strand of nearby cards: narrower, every card used once, each from one chain', () => {
    const bytes = sample();
    const one = chainsFromGlb(bytes).chains, st = chainsFromGlb(bytes, { strand: 0.015 }).chains;
    expect(st.length).toBeGreaterThan(one.length * 2); // 94 against 30
    expect(st.reduce((t, c) => t + c.cards, 0)).toBe(132); // every card of the sample, once
    expect(new Set(st.map((c) => c.from))).toEqual(new Set(one.map((c) => c.name)));
    // narrower: the median half-width at the root from 18.8 mm to under 8, the widest no wider than before
    expect(median(st.map((c) => c.radii[0]))).toBeLessThan(0.008);
    expect(median(one.map((c) => c.radii[0]))).toBeGreaterThan(0.015);
    expect(Math.max(...st.map((c) => c.radii[0]))).toBeLessThanOrEqual(Math.max(...one.map((c) => c.radii[0])));
    // in the chain's group, root first: above the tip, and in head-bone space (not the file's world, 1.37 m up)
    const by = new Map(one.map((c) => [c.name, c]));
    for (const s of st) {
      expect(s.place).toBe(by.get(s.from).place);
      expect(s.points[0][1]).toBeGreaterThan(s.points.at(-1)[1]);
      expect(d(s.points[0], [0, 0.09, 0])).toBeLessThan(0.2);
      expect(s.points.length).toBeGreaterThanOrEqual(3);
      expect(s.points.length).toBeLessThanOrEqual(10);
    }
    // a chain's strands are named after it: HairGen chain 0, HairGen chain 0.b …
    const zero = st.filter((c) => c.from === 'HairGen chain 0').map((c) => c.name);
    expect(zero[0]).toBe('HairGen chain 0');
    expect(zero[1]).toBe('HairGen chain 0.b');
  });

  it('puts cards together only where every one is within the cap of every other', () => {
    // three parallel lines 10 mm apart: at 15 mm the first two go together, the third (20 mm from the first) doesn't
    const line = (x) => ({ line: Array.from({ length: 16 }, (_, i) => [x, 0.2 - i * 0.01, 0]) });
    const g = groupCards([line(0), line(0.01), line(0.02)], 0.015);
    expect(g.map((x) => x.length).sort()).toEqual([1, 2]);
    expect(groupCards([line(0), line(0.01), line(0.02)], 0.025)).toHaveLength(1);
    expect(groupCards([line(0), line(0.01), line(0.02)], 0.005)).toHaveLength(3);
  });

  it('rigs each strand on its own chain, within the budget the estimate says', () => {
    const r = strandsFromGlb(sample());
    expect(r.strand).toBe(STRAND_DEFAULTS.cap);
    const doc = D.newDocument();
    const n = addChainsToDocument(doc, r.chains, D);
    expect(n.locks).toBe(r.chains.length);
    expect(D.validateDocument(doc).ok).toBe(true);
    const hair = rigDocument(doc);
    expect(hair.rig.springs).toHaveLength(r.chains.length);
    expect(hair.rig.joints.length).toBe(r.joints + 1); // and the head
    expect(hair.stats.fixedForBudget).toBe(0);
    expect(r.joints).toBeLessThanOrEqual(STRAND_DEFAULTS.budget);
  });

  it('widens the cap to keep within the budget, and falls back to one lock per chain', () => {
    const bytes = sample();
    const tight = strandsFromGlb(bytes, { budget: 300 });
    expect(tight.strand).toBeGreaterThan(STRAND_DEFAULTS.cap);
    expect(tight.joints).toBeLessThanOrEqual(300);
    expect(tight.chains.length).toBeLessThan(strandsFromGlb(bytes).chains.length);
    const none = strandsFromGlb(bytes, { budget: 10 });
    expect(none.strand).toBe(0);
    expect(none.chains).toHaveLength(30);
    expect(none.joints).toBe(jointsOf(chainsFromGlb(bytes).chains));
  });

  it('gives a chain whose cards can\'t be read (no texture rows) one lock along its joints, as before', () => {
    const { json, bin } = parseGlb(sample());
    delete json.meshes[0].primitives[0].attributes.TEXCOORD_0;
    const st = chainsFromGlb(buildGlb(json, bin), { strand: 0.015 }).chains;
    expect(st).toHaveLength(30);
    expect(st.every((c) => c.cards === 0)).toBe(true);
  });

  it('leaves deleted cards out of the strands, and a chain whose cards are all deleted', () => {
    const bytes = sample();
    const { json, bin } = parseGlb(bytes);
    const prim = json.meshes[0].primitives[0];
    const P = readAccessor(json, bin, prim.attributes.POSITION), I = readAccessor(json, bin, prim.indices);
    const t = cardTable(P, I);
    const before = chainsFromGlb(bytes, { strand: 0.015 }).chains;
    // the cards of HairGen chain 0, found as the strands' cards are: by the joint moving each vertex most
    const J = readAccessor(json, bin, prim.attributes.JOINTS_0), W = readAccessor(json, bin, prim.attributes.WEIGHTS_0);
    const skin = json.skins[0], spring = json.extensions.VRMC_springBone.springs.find((s) => s.name === 'HairGen chain 0');
    const nodes = new Set(spring.joints.map((j) => j.node)), mine = new Set();
    for (let v = 0; v < P.length / 3; v++) { let b = 0; for (let q = 1; q < 4; q++) if (W[v * 4 + q] > W[v * 4 + b]) b = q; if (nodes.has(skin.joints[J[v * 4 + b]])) mine.add(t.card[v]); }
    const of = (cs) => cs.filter((c) => c.from === 'HairGen chain 0');
    const one = chainsFromGlb(patchGlb(bytes, [{ mesh: 0, primitive: 0, index: withoutCards(I, t, new Set([[...mine][0]])) }]), { strand: 0.015 }).chains;
    expect(one.reduce((s, c) => s + c.cards, 0)).toBe(131);
    expect(of(one).reduce((s, c) => s + c.cards, 0)).toBe(of(before).reduce((s, c) => s + c.cards, 0) - 1);
    const all = chainsFromGlb(patchGlb(bytes, [{ mesh: 0, primitive: 0, index: withoutCards(I, t, mine) }]), { strand: 0.015 }).chains;
    expect(of(all)).toHaveLength(0);
    expect(all.reduce((s, c) => s + c.cards, 0)).toBe(132 - mine.size);
  });
});
