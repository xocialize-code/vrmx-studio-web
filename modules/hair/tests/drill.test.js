// The drill ringlet and curls set per place (gap plan B11, PRD H2-6 and H2-7): a flat ribbon twisted about its line,
// past the old four-turn cap, with smooth wraps; and the four places of a curl set one by one.
import { describe, it, expect } from 'vitest';
import { newDocument, parseDocument, serializeDocument, validateDocument, addCurve, addTube, addCurl, addTwist, addWall, bakeMirror, getTube } from '../src/core/document.js';
import { tubeRings, makeDrill, drillRadius, twistTurns, TWIST_MAX, TUBE_DEFAULTS, MASK_N, PROFILES, maskAt } from '../src/core/tube.js';
import { CONV_DEFAULTS } from '../src/core/rows.js';
import { sampleCurves } from '../src/core/wall.js';
import { hairGlb } from '../src/core/export.js';
import { createEditor } from '../src/editor.js';

const straight = (L, x = 0.08) => [...Array(11).keys()].map((k) => [x, 0.15 - (k * L) / 10, -0.02]);
const conv = { ...CONV_DEFAULTS, step: 0.0094 };
// the profile's turn at each loop: the angle of its first edge about the line (a straight vertical line: in x–z)
const turnsOfRings = (rings) => rings.map((r) => Math.atan2(r[1][2] - r[0][2], r[1][0] - r[0][0]));
function drillDoc(L = 0.3) {
  const doc = newDocument(), c = addCurve(doc, straight(L));
  const t = addTube(doc, c.id, { samples: sampleCurves(doc) });
  makeDrill(t, L);
  return { doc, c, t };
}

describe('the drill ringlet', () => {
  it('is a Quad ribbon narrowing root to tip, twisted evenly to eight turns, sized from the lock\'s length', () => {
    const t = makeDrill({ ...TUBE_DEFAULTS, profs: [], r: [1, 1, 1], curl: { r: [1, 1, 1, 1] }, wave: { amp: 1 }, along: { width: [[0, 1], [1, 1]] } }, 0.5);
    expect(t.profs).toEqual([0, 1, 2].map(() => PROFILES.Quad));
    expect(t.r[0]).toBeCloseTo(0.016, 9); // 3.2 cm across on a 50 cm drill, as the walkthrough's
    expect(t.r[2] / t.r[0]).toBeCloseTo(0.375, 9); // 1.2 cm at the tip
    expect(t.twist.deg).toBe(2880);
    expect(t.twist.mask.length).toBe(MASK_N);
    expect(t.twist.mask[0]).toBe(0);
    expect(t.twist.mask.at(-1)).toBe(1);
    expect(t.twist.smooth).toBe(true);
    expect(twistTurns(t.twist)).toBe(8);
    expect(t.curl).toBe(null);
    expect(t.wave).toBe(null);
    expect('along' in t).toBe(false);
    expect(drillRadius(0.02)).toBe(0.003);
    expect(drillRadius(2)).toBe(0.025);
    expect(makeDrill({ ...TUBE_DEFAULTS }, 0.3, { turns: 40 }).twist.deg).toBe(TWIST_MAX);
  });

  it('wraps smoothly: no loop turns more than 30° from the one before, whatever its length', () => {
    for (const L of [0.1, 0.25, 0.5]) {
      const t = makeDrill({ ...TUBE_DEFAULTS }, L);
      const { rings } = tubeRings(t, straight(L), { conv });
      const a = turnsOfRings(rings), wide = rings.map((r) => Math.hypot(r[1][0] - r[0][0], r[1][2] - r[0][2]) > 1e-7);
      let most = 0;
      for (let i = 1; i < a.length; i++) {
        if (!wide[i] || !wide[i - 1]) continue; // the tip, narrowed to a point, has no direction
        let d = Math.abs(a[i] - a[i - 1]); d = Math.min(d, 2 * Math.PI - d); if (d > Math.PI / 2) d = Math.PI - d; most = Math.max(most, d);
      }
      expect(most * 180 / Math.PI, `${L} m`).toBeLessThanOrEqual(30.5);
      expect(rings.length).toBeGreaterThan(8 * 12);
    }
  });

  it('adds loops only with smooth: a twist without it has the loops of the lock without twist', () => {
    const t = makeDrill({ ...TUBE_DEFAULTS }, 0.3);
    const plain = tubeRings({ ...t, twist: null }, straight(0.3), { conv }).rings.length;
    const rough = tubeRings({ ...t, twist: { ...t.twist, smooth: undefined } }, straight(0.3), { conv }).rings.length;
    const smooth = tubeRings(t, straight(0.3), { conv }).rings.length;
    expect(rough).toBe(plain);
    expect(smooth).toBeGreaterThanOrEqual(Math.ceil(2880 / 30)); // at least a loop every 30° of eight turns
    expect(smooth).toBeGreaterThan(plain * 2.5);
  });

  it('puts the loops where a painted twist turns: a sudden full turn gets its loops there', () => {
    const t = { ...TUBE_DEFAULTS, profs: [0, 1, 2].map(() => PROFILES.Quad), r: [0.005, 0.005, 0.005], collapse: false };
    // no twist to just past the middle, then a full turn within one weight (1/95 of the lock)
    t.twist = { deg: 360, mask: [...Array(MASK_N).keys()].map((i) => (i <= 48 ? 0 : 1)), smooth: true };
    const { rings } = tubeRings(t, straight(0.3), { conv });
    const a = turnsOfRings(rings);
    let most = 0;
    for (let i = 1; i < a.length; i++) { let d = Math.abs(a[i] - a[i - 1]); d = Math.min(d, 2 * Math.PI - d); if (d > Math.PI / 2) d = Math.PI - d; most = Math.max(most, d); }
    expect(most * 180 / Math.PI).toBeLessThanOrEqual(30.5);
    const plain = tubeRings({ ...t, twist: { ...t.twist, smooth: undefined } }, straight(0.3), { conv }).rings.length;
    expect(rings.length - plain).toBeGreaterThanOrEqual(11); // 360° in steps of 30°
  });

  it('turns past four turns at the tip, as painted', () => {
    const t = makeDrill({ ...TUBE_DEFAULTS }, 0.5, { turns: 8 });
    expect(Math.abs(t.twist.deg) * maskAt(t.twist.mask, 1) / 360).toBe(8);
    expect(Math.abs(t.twist.deg) * maskAt(t.twist.mask, 0.5) / 360).toBeCloseTo(4, 6);
  });

  it('is checked and saved: twist to ±12 turns, smooth true or false', () => {
    const { doc, t } = drillDoc();
    expect(validateDocument(doc).ok).toBe(true);
    const back = parseDocument(serializeDocument(doc)).document;
    expect(getTube(back, t.id).twist).toEqual(t.twist);
    t.twist.deg = -TWIST_MAX;
    expect(validateDocument(doc).ok).toBe(true);
    t.twist.deg = TWIST_MAX + 1; t.twist.smooth = 'yes';
    expect(validateDocument(doc).errors.map((e) => e.path).sort()).toEqual([`tubes[0].twist.deg`, `tubes[0].twist.smooth`]);
  });

  it('mirrors: the baked mirror is the drill turned over', () => {
    const { doc, t } = drillDoc(0.3);
    const g = doc.groups[0];
    const m = bakeMirror(doc, g.id);
    const u = doc.tubes.find((x) => x.group === m.id);
    expect(u.twist.deg).toBe(-t.twist.deg);
    expect(u.twist.smooth).toBe(true);
    const s = sampleCurves(doc), A = tubeRings(t, s.get(t.curve), { conv }), B = tubeRings(u, s.get(u.curve), { conv });
    expect(B.rings.length).toBe(A.rings.length);
    // every loop of the mirror is the original's loop with x turned over (as a set of points)
    A.rings.forEach((r, i) => {
      const flipped = r.map(([x, y, z]) => [-x, y, z]);
      for (const p of B.rings[i]) expect(Math.min(...flipped.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])))).toBeLessThan(1e-6);
    });
  });

  it('exports, a 50 cm drill with no warnings', () => {
    const { doc } = drillDoc(0.5);
    const { hair } = hairGlb(doc);
    expect(hair.warnings || []).toEqual([]);
    expect(hair.stats.triangles).toBeGreaterThan(500);
  });
});

describe('the editor', () => {
  it('makes a drill of the selected curve, or of its profile lock, as one undo step', () => {
    const doc = newDocument(), c = addCurve(doc, straight(0.3));
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const before = ed.saveText();
    ed.select('curve', c.id);
    const t = ed.makeDrill();
    expect(ed.ui.undoName).toBe('Make drill ringlet');
    expect(t.twist.deg).toBe(2880);
    ed.undo();
    expect(ed.saveText()).toBe(before);
    ed.redo();
    ed.setTwistTurns(t.id, 5, 'Twist turns');
    expect(getTube(ed.document, t.id).twist.deg).toBe(1800);
    ed.setTwistTurns(t.id, 40);
    expect(getTube(ed.document, t.id).twist.deg).toBe(TWIST_MAX);
    // an existing profile lock becomes one, its curls taken off
    const d2 = newDocument(), c2 = addCurve(d2, straight(0.2)), t2 = addTube(d2, c2.id, { samples: sampleCurves(d2) });
    addCurl(d2, t2.id);
    ed.open(serializeDocument(d2));
    ed.select('curve', c2.id);
    expect(ed.makeDrill({ turns: 6 }).curl).toBe(null);
    expect(getTube(ed.document, t2.id).twist.deg).toBe(2160);
  });

  it('carries a drill\'s twist on at the same turns a metre when the lock is carried on from its tip', () => {
    const doc = newDocument(), c = addCurve(doc, straight(0.2));
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    ed.select('curve', c.id);
    const t = ed.makeDrill();
    const tip = ed.document.anchors[c.anchors.at(-1)];
    const lenBefore = 0.2;
    ed.drawPoint(tip, { anchor: c.anchors.at(-1) });
    ed.drawPoint([tip[0], tip[1] - 0.05, tip[2]]);
    ed.finishDrawing();
    const u = getTube(ed.document, t.id);
    expect(ed.ui.undoName).toMatch(/^Extend/);
    expect(u.twist.mask.at(-1)).toBe(1); // still rising evenly to the new tip
    expect(u.twist.mask[48]).toBeCloseTo(48 / 95, 9);
    expect(u.twist.deg).toBeCloseTo(2880 * (0.25 / lenBefore), 0); // ten turns on 25 cm
  });

  it('won\'t make a drill of a walled curve, and adds no step', () => {
    const doc = newDocument(), a = addCurve(doc, straight(0.2)), b = addCurve(doc, straight(0.2, 0.1));
    addWall(doc, a.id, b.id);
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const before = ed.saveText(), undo = ed.ui.undoName;
    ed.select('curve', a.id);
    expect(ed.makeDrill()).toBe(null);
    expect(ed.ui.message).toMatch(/walls/);
    expect(ed.saveText()).toBe(before);
    expect(ed.ui.undoName).toBe(undo);
  });
});

describe('curls per place', () => {
  const setup = () => {
    const doc = newDocument(), c = addCurve(doc, straight(0.2)), t = addTube(doc, c.id, { profile: 'Circle', samples: sampleCurves(doc) });
    addCurl(doc, t.id);
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    return { ed, id: t.id, curl: () => getTube(ed.document, t.id).curl };
  };

  it('sets each place on its own, wound the lock\'s way, within the sliders\' reach', () => {
    const { ed, id, curl } = setup();
    ed.setCurlAt(id, 0, { radius: 0.02 });
    ed.setCurlAt(id, 3, { radius: 0.004, rate: 2.5 });
    ed.commitProps('Coil radius, tip');
    expect(curl().r).toEqual([0.02, curl().r[1], curl().r[2], 0.004]);
    expect(curl().d[3]).toBe(2.5);
    ed.setCurl(id, { way: -1 });
    expect(curl().d.every((v) => v < 0)).toBe(true);
    ed.setCurlAt(id, 1, { rate: 3 });
    expect(curl().d[1]).toBe(-3); // the lock's way
    ed.setCurlAt(id, 2, { radius: 5, rate: 99 });
    expect(curl().r[2]).toBe(0.06);
    expect(curl().d[2]).toBe(-8);
    ed.setCurlAt(id, 0, { rate: 0 });
    expect(Math.sign(curl().d.find((v) => v !== 0))).toBe(-1); // still wound the other way with a place at 0
    expect(validateDocument(ed.document).ok).toBe(true);
  });

  it('leaves equal places exactly as the whole-lock sliders always set them, and scales set places together', () => {
    const { ed, id, curl } = setup();
    ed.setCurl(id, { radius: 0.008, turns: 6 });
    expect(curl().r).toEqual([0.008, 0.008, 0.008, 0.008]);
    expect(curl().d).toEqual([1.5, 1.5, 1.5, 1.5]);
    ed.setCurlAt(id, 3, { radius: 0.004, rate: 0.5 });
    ed.setCurl(id, { radius: 0.016 }); // the root doubled: every place doubled
    expect(curl().r.map((v) => +v.toFixed(9))).toEqual([0.016, 0.016, 0.016, 0.008]);
    ed.setCurl(id, { turns: 10 }); // 1.5 + 1.5 + 1.5 + 0.5 = 5 → 10
    expect(curl().d.map((v) => +v.toFixed(9))).toEqual([3, 3, 3, 1]);
    ed.setCurlAt(id, 0, { radius: 0 });
    ed.setCurl(id, { radius: 0.01 }); // the root at 0 can't scale the rest: only the root is set
    expect(curl().r.map((v) => +v.toFixed(9))).toEqual([0.01, 0.016, 0.016, 0.008]);
  });

  it('places by undo step, saved and changing the lock\'s coil', () => {
    const { ed, id, curl } = setup();
    const before = ed.saveText();
    ed.setCurlAt(id, 0, { radius: 0.02 });
    ed.commitProps('Coil radius, start');
    expect(ed.ui.undoName).toBe('Coil radius, start');
    const t = getTube(ed.document, id), s = sampleCurves(ed.document).get(t.curve);
    const wide = tubeRings(t, s, { conv }), even = tubeRings({ ...t, curl: { ...t.curl, r: [t.curl.r[1], t.curl.r[1], t.curl.r[1], t.curl.r[3]] } }, s, { conv });
    expect(wide.cent.slice(10, 30)).not.toEqual(even.cent.slice(10, 30));
    expect(parseDocument(ed.saveText()).document.tubes[0].curl).toEqual(curl());
    ed.undo();
    expect(ed.saveText()).toBe(before);
  });
});
