// Braids (PRD H2-20, src/core/braid.js): a three-strand plait along one curve, each strand passing over, then under, the
// strand it crosses; as wide as its radius says, a stitch half as long as it is wide at tightness 1; a tuft after the tie;
// mirrored as a mirror image; carried through conversion, the rig and the export.
import { describe, it, expect } from 'vitest';
import { newDocument, parseDocument, serializeDocument, validateDocument, addCurve, addTube, bakeMirror, getGroup } from '../src/core/document.js';
import { tubeMesh, makeDrill, TUBE_DEFAULTS } from '../src/core/tube.js';
import { braidRings, braidMesh, makeBraid, setBraid, strandRadius, braidRadius, STRAND_PROFILE, BRAID_DEFAULTS, BRAID_LIMITS, SWING, MAX_STITCHES } from '../src/core/braid.js';
import { CONV_DEFAULTS } from '../src/core/rows.js';
import { sampleCurves } from '../src/core/wall.js';
import { convertDocument } from '../src/core/convert.js';
import { rigDocument } from '../src/core/rig.js';
import { createEditor } from '../src/editor.js';

// a plait hanging straight down in front of the head's axis: its frames put the strands' sideways swing along x and
// their in-and-out along z (away from the axis)
const straight = (L) => [...Array(11).keys()].map((k) => [0, 0.15 - (k * L) / 10, 0.1]);
const conv = { ...CONV_DEFAULTS };
const plait = (L = 0.5, props = {}) => makeBraid({ ...TUBE_DEFAULTS, profs: [], r: [0, 0, 0] }, L, props);

/** Where two strands cross (their sideways places pass), between `from` and `to` shares: → [{ t, a, b, over }] */
function crossings(R, L, from, to) {
  const out = [], n = R.scent.length;
  for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) for (let k = 1; k < n; k++) {
    const t = R.along[k] / L;
    if (t < from || t > to) continue;
    const d0 = R.scent[k - 1][a][0] - R.scent[k - 1][b][0], d1 = R.scent[k][a][0] - R.scent[k][b][0];
    if (Math.abs(d0) < 1e-12 || Math.abs(d1) < 1e-12 || Math.sign(d0) === Math.sign(d1)) continue; // a tuft's points meet: not a crossing
    const s = d0 / (d0 - d1), z = (q) => R.scent[k - 1][q][2] + (R.scent[k][q][2] - R.scent[k - 1][q][2]) * s;
    out.push({ t, k, a, b, gap: Math.abs(z(a) - z(b)), over: z(a) > z(b) ? a : b });
  }
  return out.sort((p, q) => p.t - q.t);
}

describe('the braid', () => {
  it('is a plait of three strands, each pressed flat, its width from the lock\'s length, the tip left to the tuft', () => {
    const t = plait(0.5);
    expect(t.braid).toEqual(BRAID_DEFAULTS);
    expect(t.profs).toEqual([0, 1, 2].map(() => STRAND_PROFILE));
    expect(t.r[0]).toBeCloseTo(braidRadius(0.5), 9); // 3 cm across on a 50 cm plait
    expect(t.collapse).toBe(false);
    expect([t.twist, t.curl, t.wave]).toEqual([null, null, null]);
    const m = tubeMesh(t, straight(0.5), { conv });
    expect(m.strand).toBe(8);
    expect(m.cols).toBe(24);
    expect(m.pos.length).toBe(m.rows * 24);
    expect(m.vrow.length).toBe(m.pos.length);
    expect(Math.max(...m.vu)).toBeLessThan(1);
  });

  it('crosses over, then under: at every crossing the strands clear each other, and each strand alternates', () => {
    for (const props of [{}, { tight: 2.5 }, { tight: 0.5, depth: 0.7 }]) {
      const L = 0.5, t = plait(L, { ...props, tail: 0 }), R = braidRings(t, straight(L), { conv });
      const X = crossings(R, L, 0.04, 0.97);
      expect(X.length, JSON.stringify(props)).toBeGreaterThan(6);
      for (const x of X) {
        const rs = strandRadius(t.r[0] + (t.r[2] - t.r[0]) * x.t); // the plait narrows; the profile is 0.43 deep
        expect(x.gap, `${JSON.stringify(props)} at ${x.t.toFixed(2)}`).toBeGreaterThan(2 * 0.43 * rs * 0.98);
        expect(rs).toBeGreaterThan(0);
      }
      for (const s of [0, 1, 2]) {
        const mine = X.filter((x) => x.a === s || x.b === s).map((x) => x.over === s);
        for (let i = 1; i < mine.length; i++) expect(mine[i], `strand ${s} crossing ${i}`).not.toBe(mine[i - 1]);
      }
    }
  });

  it('is as wide as its radius, lies flatter than it is wide, and stitches half as long as it is wide at tightness 1', () => {
    const L = 0.5, t = plait(L, { tail: 0 }), m = tubeMesh(t, straight(L), { conv }), R = braidRings(t, straight(L), { conv });
    const near = m.pos.filter((_, v) => { const a = m.along[m.vrow[v]] / L; return a > 0.1 && a < 0.2; });
    const wide = Math.max(...near.map((p) => p[0])) - Math.min(...near.map((p) => p[0]));
    const deep = Math.max(...near.map((p) => p[2])) - Math.min(...near.map((p) => p[2]));
    const R1 = t.r[0] + (t.r[1] - t.r[0]) * 0.3; // about the half width there
    expect(wide / (2 * R1)).toBeGreaterThan(0.9);
    expect(wide / (2 * R1)).toBeLessThan(1.1);
    expect(deep / wide).toBeLessThan(0.75); // not a crest: run 3's drill stood up
    // crossings of the middle by strand 0: one a stitch
    const X = crossings(R, L, 0, 1).filter((x) => x.a === 0 || x.b === 0).length;
    let est = 0; for (let k = 1; k < R.along.length; k++) est += (R.along[k] - R.along[k - 1]) / (t.r[0] + (t.r[2] - t.r[0]) * (R.along[k] / L));
    expect(X / (est * (2 / 3))).toBeGreaterThan(0.85); // a strand takes two of every three crossings
    expect(X / (est * (2 / 3))).toBeLessThan(1.15);
    // tighter, more stitches
    const tight = crossings(braidRings(plait(L, { tight: 2, tail: 0 }), straight(L), { conv }), L, 0, 1).length;
    expect(tight / crossings(R, L, 0, 1).length).toBeCloseTo(2, 0);
  });

  it('has at least four loops a stitch, whatever the group\'s loop step', () => {
    for (const step of [0.003, CONV_DEFAULTS.step, 0.08]) {
      const L = 0.5, t = plait(L, { tight: 3, tail: 0 }), R = braidRings(t, straight(L), { conv: { ...conv, step } });
      const X = crossings(R, L, 0, 1).length;
      expect(R.rings.length / X, `step ${step}`).toBeGreaterThanOrEqual(4 * 0.9);
    }
  });

  it('gathers at the tie and ends in a tuft that no longer crosses and narrows to points; no tail plaits to the end', () => {
    const L = 0.5, t = plait(L, { tail: 0.15 }), R = braidRings(t, straight(L), { conv });
    expect(crossings(R, L, 0.86, 1).length).toBe(0);
    expect(crossings(R, L, 0.05, 0.8).length).toBeGreaterThan(10);
    const last = R.rings.at(-1), pc = R.strand;
    for (let s = 0; s < 3; s++) expect(Math.max(...last.slice(s * pc, s * pc + pc).map((p) => Math.hypot(...p.map((v, q) => v - R.scent.at(-1)[s][q]))))).toBeLessThan(1e-9);
    const none = braidRings(plait(L, { tail: 0 }), straight(L), { conv });
    expect(crossings(none, L, 0.9, 1).length).toBeGreaterThan(0);
    // an open tip without a tuft is closed per strand; the plait isn't one lock's sweep
    const m = braidMesh(plait(L, { tail: 0 }), straight(L), { conv });
    expect(m.faces.filter((f) => f.length === 3).length).toBe(3 * (8 - 2));
  });

  it('keeps its settings within the limits, and only the braid changes the lock: the rest mesh as before', () => {
    const b = { ...BRAID_DEFAULTS };
    expect(setBraid(b, { tight: 9, depth: 0, tail: 1 })).toBe(true);
    expect(b).toMatchObject({ tight: BRAID_LIMITS.tight[1], depth: BRAID_LIMITS.depth[0], tail: BRAID_LIMITS.tail[1] });
    expect(setBraid(b, { tight: 9 })).toBe(false);
    const t = plait(0.5), plain = { ...t, braid: undefined };
    delete plain.braid;
    expect(tubeMesh(plain, straight(0.5), { conv }).cols).toBe(8); // one sweep
    expect(makeDrill({ ...t }, 0.5).braid).toBe(undefined);
    expect(SWING).toBeLessThan(1); // the strands overlap their neighbours: a plait, not three ropes
  });
});

describe('the braid with the rest of a lock\'s settings', () => {
  const L = 0.5, line = straight(L);
  const extent = (m, q, from = 0.1, to = 0.3) => { const P = m.pos.filter((_, v) => { const a = m.along[m.vrow[v]] / L; return a > from && a < to; }); return Math.max(...P.map((p) => p[q])) - Math.min(...P.map((p) => p[q])); };
  const finite = (m) => m.pos.every((p) => p.every(Number.isFinite));

  it('stays within its loop budget at the sliders\' extremes: a 1 m plait 4 mm wide at tightness 4', () => {
    const t = plait(1, { tight: 4, tail: 0 });
    t.r = [0.002, 0.002, 0.002];
    const m = braidMesh(t, straight(1), { conv });
    expect(finite(m)).toBe(true);
    expect(m.pos.length).toBeLessThanOrEqual(MAX_STITCHES * 4 * 1.1 * 24 + 48);
    const X = crossings(braidRings(t, straight(1), { conv }), 1, 0.05, 0.95);
    for (const s of [0, 1, 2]) { // still a plait: each strand alternates
      const mine = X.filter((x) => x.a === s || x.b === s).map((x) => x.over === s);
      let alt = 0; for (let i = 1; i < mine.length; i++) if (mine[i] !== mine[i - 1]) alt++;
      expect(alt / (mine.length - 1)).toBeGreaterThan(0.95);
    }
  });

  it('turns, narrows and flattens as a whole: rotation, the width and depth graphs', () => {
    const t = plait(L, { tail: 0 }), m0 = braidMesh(t, line, { conv });
    const turned = braidMesh({ ...t, rot: [90, 90, 90] }, line, { conv });
    expect(extent(turned, 2) / extent(turned, 0)).toBeGreaterThan(1.3); // its width now lies in and out
    expect(extent(m0, 0) / extent(m0, 2)).toBeGreaterThan(1.3);
    const narrow = braidMesh({ ...t, along: { width: [[0, 0.5], [1, 0.5]] } }, line, { conv });
    expect(extent(narrow, 0) / extent(m0, 0)).toBeCloseTo(0.5, 1);
    const flat = braidMesh({ ...t, along: { depth: [[0, 0.5], [1, 0.5]] } }, line, { conv });
    expect(extent(flat, 2)).toBeLessThan(extent(m0, 2));
    // depth against width: a plait lies flat, about two thirds as deep as it is wide
    expect(extent(m0, 2) / extent(m0, 0)).toBeGreaterThan(0.5);
    expect(extent(m0, 2) / extent(m0, 0)).toBeLessThan(0.75);
  });

  it('waves, curls and twists as a whole, with every point a number', () => {
    const t = plait(L), m0 = braidMesh(t, line, { conv });
    for (const extra of [{ wave: { amp: 0.01, freq: 2, rot: 0, pure: 1, seed: 1 } }, { curl: { r: [0.01, 0.01, 0.01, 0.01], d: [0.5, 0.5, 0.5, 0.5], phase: 0, follow: false } }, { twist: { deg: 180, mask: new Array(96).fill(1) } }]) {
      const m = braidMesh({ ...t, ...extra }, line, { conv });
      expect(finite(m), Object.keys(extra)[0]).toBe(true);
      expect(JSON.stringify(m.pos)).not.toBe(JSON.stringify(m0.pos));
    }
  });

  it('narrows to points with the tip narrowed and no tuft, and closes each strand\'s root when it lies flat on the head', () => {
    const pointed = braidMesh({ ...plait(L, { tail: 0 }), collapse: true }, line, { conv });
    expect(pointed.faces.filter((f) => f.length === 3).length).toBe(0); // no tip caps: three points
    const flat = braidMesh({ ...plait(L), face: 'head' }, line, { conv });
    expect(flat.faces.filter((f) => f.length === 3).length).toBe(3 * (8 - 2)); // the tuft ends in points; three root caps
  });
});

describe('in a hairstyle', () => {
  function doc1(L = 0.45) {
    const doc = newDocument(), c = addCurve(doc, straight(L));
    const t = addTube(doc, c.id, { samples: sampleCurves(doc) });
    makeBraid(t, L);
    return { doc, c, t };
  }

  it('is kept by saving and opening, checked, and wrong settings are named', () => {
    const { doc } = doc1();
    const back = parseDocument(serializeDocument(doc)).document;
    expect(back.tubes[0].braid).toEqual(BRAID_DEFAULTS);
    expect(validateDocument(doc).ok).toBe(true);
    doc.tubes[0].braid = { tight: 9, depth: 0.8, tail: 0.1, hand: 2 };
    const why = validateDocument(doc).errors.map((e) => e.path).join(' ');
    expect(why).toMatch(/braid\.tight/);
    expect(why).toMatch(/braid\.hand/);
  });

  it('mirrors as a mirror image: the baked mirror plaits the other way round', () => {
    // off the middle, turned, as twin plaits are
    const doc = newDocument(), c = addCurve(doc, straight(0.45).map(([x, y, z], k) => [0.08 + 0.004 * k, y, z - 0.01 * k]));
    const t = addTube(doc, c.id, { samples: sampleCurves(doc) });
    makeBraid(t, 0.45);
    t.rot = [25, 10, -15];
    const g = getGroup(doc, t.group);
    bakeMirror(doc, g.id);
    const twin = doc.tubes.find((u) => u !== t);
    expect(twin.braid.hand).toBe(-1);
    const s = sampleCurves(doc), a = tubeMesh(t, s.get(t.curve), { conv }), b = tubeMesh(twin, s.get(twin.curve), { conv });
    expect(b.pos.length).toBe(a.pos.length);
    // every point of the mirror is the reflection (x → −x) of one of the original's
    const mirrored = a.pos.map(([x, y, z]) => [-x, y, z]);
    let worst = 0;
    for (const p of b.pos) worst = Math.max(worst, Math.min(...mirrored.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))));
    expect(worst).toBeLessThan(1e-6);
  });

  it('converts and rigs: one mesh of three strands on one spring chain along the plait', () => {
    const { doc } = doc1();
    const conv1 = convertDocument(doc);
    const g = conv1.find((x) => x.tubes);
    expect(g.tubes).toBe(1);
    expect(g.tris + g.quads * 2).toBeGreaterThan(1000);
    const { rig } = rigDocument(doc);
    expect(rig.springs.length).toBe(1);
    expect(rig.springs[0].joints.length).toBeGreaterThan(3);
  });
});

describe('the editor', () => {
  it('makes a braid of the selected curve, sets it, takes it off, one undo step each', () => {
    const doc = newDocument(), c = addCurve(doc, straight(0.4));
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const t0 = ed.saveText();
    expect(ed.makeBraid()).toBe(null);
    expect(ed.ui.message).toMatch(/Select one curve/);
    ed.select('curve', c.id);
    const t = ed.makeBraid({ tight: 1.5 });
    expect(t.braid.tight).toBe(1.5);
    expect(ed.ui.undoName).toBe('Make braid');
    ed.setBraid(t.id, { tight: 2 });
    ed.setBraid(t.id, { tight: 2.2 }, 'Braid tightness');
    expect(ed.ui.undoName).toBe('Braid tightness');
    expect(ed.document.tubes[0].braid.tight).toBe(2.2);
    expect(ed.removeBraid(t.id)).toBe(true);
    expect(ed.document.tubes[0].braid).toBe(undefined);
    ed.undo(); ed.undo();
    expect(ed.document.tubes[0].braid.tight).toBe(1.5);
    ed.undo();
    expect(ed.saveText()).toBe(t0);
  });
});
