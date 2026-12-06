// Curls that lie flat (PRD H2-8, curl.flat): a flat profile on a curl lies flat round the coil, its width along the
// coil and its depth out from the coil's axis, as a ribbon wound round a rod, instead of turning every way round the
// coil and standing out like a frill. It eases in as the coil opens, so the profile doesn't spin where the coil's
// radius is 0. New curls lie flat; a curl saved without `flat` keeps its old shape.
import { describe, it, expect } from 'vitest';
import { newDocument, addCurve, addTube, addCurl, bakeMirror, validateDocument, parseDocument, serializeDocument } from '../src/core/document.js';
import { tubeRings, profilesOf, CURL_DEFAULTS } from '../src/core/tube.js';
import { sampleCurves } from '../src/core/wall.js';
import { hairItem } from '../src/core/export.js';
import { createEditor } from '../src/editor.js';
import { checkItem } from '@vrmxa-core/checker.js';

const X = 0.05, Z = 0.02; // the coil's axis: a straight lock hanging down at x 50 mm, z 20 mm
const line = Array.from({ length: 30 }, (_, i) => [X, 0.15 - i * 0.01, Z]);
const lock = (curl, profile = 'Quad') => ({ profs: profilesOf(profile), r: [0.008, 0.008, 0.008], rot: [0, 0, 0], collapse: false, tipLen: 0.25, curl });
const coil = (more = {}) => ({ r: [0.015, 0.015, 0.015, 0.015], d: [1.5, 1.5, 1.5, 1.5], phase: 0, follow: false, ...more });
const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a.reduce((s, v, k) => s + v * b[k], 0), unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const fromAxis = (p) => Math.hypot(p[0] - X, p[2] - Z);
/** On the coiled part (past the root's ramp, before the end), how the profile's width lies: along the coil's radius, along its axis. */
function lie(R) {
  let rad = 0, ax = 0, n = 0;
  R.rings.forEach((ring, k) => {
    if (k < R.rings.length * 0.15 || k > R.rings.length * 0.95) return;
    const w = unit(sub(ring[1], ring[0])), c = R.cent[k]; // the Quad's points 0 → 1 run across its width
    rad += Math.abs(dot(w, unit([c[0] - X, 0, c[2] - Z]))); ax += Math.abs(w[1]); n++;
  });
  return { rad: rad / n, ax: ax / n };
}

describe('curls that lie flat', () => {
  it('lays a flat profile\'s width along the coil, not out from it, where a plain curl stands out like a frill', () => {
    const plain = lie(tubeRings(lock(coil()), line)), follow = lie(tubeRings(lock(coil({ follow: true })), line));
    const flat = lie(tubeRings(lock(coil({ flat: true })), line));
    expect(plain.rad).toBeGreaterThan(0.5); // 0.62: the frill
    expect(follow.rad).toBeGreaterThan(0.5); // turning with the coil doesn't help (0.63)
    expect(flat.rad).toBeLessThan(0.005); // 0.001: exact at the samples, the turn straight between them
    expect(flat.ax).toBeGreaterThan(0.85); // along the coil's axis, tilted only by its pitch (0.89)
  });

  it('turns the profile\'s depth out from the coil\'s axis: its top side outside, its bottom inside', () => {
    const R = tubeRings(lock(coil({ flat: true })), line);
    for (let k = Math.floor(R.rings.length * 0.2); k < R.rings.length * 0.9; k++) {
      const q = R.rings[k]; // Quad: 0, 1 at depth −0.35, 2, 3 at +0.35
      expect(fromAxis(q[2]) + fromAxis(q[3])).toBeGreaterThan(fromAxis(q[0]) + fromAxis(q[1]));
    }
  });

  it('doesn\'t spin the profile where the coil\'s radius is 0, and eases in as it opens', () => {
    // no coil for the first third (radius 0 at Start and a third), then 15 mm
    const shut = { r: [0, 0, 0.015, 0.015] };
    const a = tubeRings(lock(coil(shut)), line), b = tubeRings(lock(coil({ ...shut, flat: true })), line);
    // the rings still on the coil's axis (the coil not yet open) are the plain curl's, unturned
    const still = a.cent.map((c, k) => (fromAxis(c) < 1e-9 ? k : -1)).filter((k) => k >= 0);
    expect(still.length).toBeGreaterThan(5);
    for (const k of still) b.rings[k].forEach((p, j) => p.forEach((v, q) => expect(v).toBeCloseTo(a.rings[k][j][q], 9)));
    // where it has opened out (the last quarter of the lock, by height), it lies flat
    const low = (k) => b.cent[k][1] < 0.15 - 0.29 * 0.75;
    const tail = { rings: b.rings.filter((_, k) => low(k)), cent: b.cent.filter((_, k) => low(k)) };
    expect(lie(tail).rad).toBeLessThan(0.005);
  });

  it('keeps the coil\'s path and the profile\'s size: only the way the profile faces changes', () => {
    const a = tubeRings(lock(coil()), line), b = tubeRings(lock(coil({ flat: true })), line);
    expect(b.cent).toEqual(a.cent);
    const w = (R, k) => Math.hypot(...sub(R.rings[k][1], R.rings[k][0]));
    for (const k of [5, 20, 40]) expect(w(b, k)).toBeCloseTo(w(a, k), 9);
  });

  it('is on for new curls, and a curl saved without it keeps its old shape', () => {
    expect(CURL_DEFAULTS.flat).toBe(true);
    const doc = newDocument(), c = addCurve(doc, line.filter((_, i) => i % 5 === 0));
    const u = addTube(doc, c.id, { radius: 0.008 });
    expect(addCurl(doc, u.id).flat).toBe(true);
    const old = coil(); // as saved before H2-8: no `flat`
    expect(tubeRings(lock(old), line)).toEqual(tubeRings(lock(coil({ flat: false })), line));
  });

  it('is checked, saved and kept in a baked mirror, and makes an item VRMX Core passes', async () => {
    const doc = newDocument(), c = addCurve(doc, line.filter((_, i) => i % 5 === 0));
    const u = addTube(doc, c.id, { radius: 0.006 });
    addCurl(doc, u.id);
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.tubes[0].curl.flat).toBe(true);
    const bad = structuredClone(doc);
    bad.tubes[0].curl.flat = 'yes';
    expect(validateDocument(bad).errors.map((e) => e.path)).toEqual(['tubes[0].curl.flat']);
    doc.groups[0].sym = true;
    const m = bakeMirror(doc, doc.groups[0].id);
    expect(doc.tubes.find((t) => t.group === m.id).curl.flat).toBe(true);
    const { bytes } = await hairItem(doc, { name: 'Flat curl', meta: { authors: ['test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' } });
    expect((await checkItem(bytes)).filter((p) => p.severity === 'error')).toEqual([]);
  });

  it('turns on and off in the editor, one undo step each', () => {
    const doc = newDocument(), c = addCurve(doc, line.filter((_, i) => i % 5 === 0));
    const u = addTube(doc, c.id, { radius: 0.008 });
    addCurl(doc, u.id);
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    const t0 = ed.saveText(), before = tubeRings(ed.document.tubes[0], sampleCurves(ed.document).get(c.id));
    ed.setCurl(u.id, { flat: false });
    ed.commitProps('Curl not flat');
    expect(ed.ui.undoName).toBe('Curl not flat');
    expect(ed.document.tubes[0].curl.flat).toBe(false);
    expect(tubeRings(ed.document.tubes[0], sampleCurves(ed.document).get(c.id)).rings).not.toEqual(before.rings);
    ed.undo();
    expect(ed.saveText()).toBe(t0);
  });
});
