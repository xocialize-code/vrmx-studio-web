// Curves along a profile lock (gap plan B10, src/core/along.js): width, depth and twist as graphs root to tip, from
// named shapes, on one lock or several, kept through saving and mirroring; a lock without them builds as before.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, addCurve, addTube, bakeMirror, validateDocument, parseDocument, serializeDocument } from '../src/core/document.js';
import { ALONG_SHAPES, ALONG_CHANNELS, graphAt, graphProblem, setAlong, tidy, alongAt } from '../src/core/along.js';
import { tubeRings, tubeRadius } from '../src/core/tube.js';
import { sampleCurves } from '../src/core/wall.js';
import { sub, dot, normalize } from '../src/core/vec.js';
import { createEditor } from '../src/editor.js';
import { convertDocument } from '../src/core/convert.js';
import { rigDocument } from '../src/core/rig.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// a lock hanging straight down behind the head, Quad profile
function oneLock() {
  const doc = newDocument();
  const c = addCurve(doc, Array.from({ length: 8 }, (_, i) => [0, 0.2 - i * 0.03, -0.12]));
  const u = addTube(doc, c.id, { samples: sampleCurves(doc) });
  u.r = [0.01, 0.01, 0.01];
  u.collapse = false;
  return { doc, u, c, line: () => sampleCurves(doc).get(c.id) };
}
// a ring's width across (point 0 → 1 of a Quad) and depth (point 1 → 2)
const across = (ring) => dist(ring[0], ring[1]);
const deep = (ring) => dist(ring[1], ring[2]);
const ringAt = (R, t) => R.rings[Math.round(t * (R.rings.length - 1))];

describe('curves along the lock', () => {
  it('follows its points without overshooting them, held flat past the ends', () => {
    const g = [[0, 0.35], [0.12, 1], [1, 1]];
    expect(graphAt(g, 0)).toBe(0.35);
    expect(graphAt(g, 0.12)).toBe(1);
    expect(graphAt(g, 0.5)).toBeCloseTo(1, 12); // flat after: no bump over 1
    for (let t = 0; t <= 1; t += 0.01) { const v = graphAt(g, t); expect(v).toBeGreaterThanOrEqual(0.35 - 1e-12); expect(v).toBeLessThanOrEqual(1 + 1e-12); }
    expect(graphAt([[0, 0], [1, 180]], 0.5)).toBe(90);
    expect(graphAt(g, -1)).toBe(0.35);
  });

  it('narrows the root quickly where three values could only ease it over half the lock', () => {
    const v1 = { r: [0.4, 1, 1], collapse: false };
    expect(tubeRadius(v1, 0.2)).toBeLessThan(0.65); // three values: at 20 % it is still 61 % wide
    expect(graphAt(ALONG_SHAPES.width['Thin root'], 0.2)).toBe(1); // the shape: full width by 12 %
  });

  it('checks its graphs and makes a drawn one valid', () => {
    expect(graphProblem('width', [[0, 1], [1, 1]])).toBe('');
    expect(graphProblem('width', [[0, 1]])).toMatch(/points/);
    expect(graphProblem('width', [[0.1, 1], [1, 1]])).toMatch(/root/);
    expect(graphProblem('depth', [[0, 1], [0.6, 1], [0.4, 1], [1, 1]])).toMatch(/order/);
    expect(graphProblem('width', [[0, 3], [1, 1]])).toMatch(/outside/);
    expect(graphProblem('twist', [[0, -700], [1, 700]])).toBe('');
    expect(graphProblem('length', [[0, 1], [1, 1]])).toMatch(/not width/);
    for (const [ch, shapes] of Object.entries(ALONG_SHAPES)) for (const g of Object.values(shapes)) expect(graphProblem(ch, g)).toBe('');
    expect(tidy('width', [[0.5, 5], [0.2, 0.5], [0.9, -1]])).toEqual([[0, 0.5], [0.5, 2], [1, 0.05]]);
    expect(graphProblem('depth', [[0, 1], [0.5, 0], [1, 1]])).toMatch(/outside/); // nothing in the middle: no normal there
  });

  it('builds a lock without them exactly as before, and shapes width, depth and twist when it has them', () => {
    const { u, line } = oneLock();
    const plain = tubeRings(u, line());
    u.along = { width: [[0, 1], [1, 1]], depth: [[0, 1], [1, 1]], twist: [[0, 0], [1, 0]] };
    expect(tubeRings(u, line())).toEqual(plain); // neutral graphs change nothing
    u.along = { width: ALONG_SHAPES.width.Taper.map((p) => p.slice()) };
    const W = tubeRings(u, line());
    expect(across(ringAt(W, 0)) / across(ringAt(plain, 0))).toBeCloseTo(1, 6);
    expect(across(W.rings.at(-1)) / across(plain.rings.at(-1))).toBeCloseTo(0.35, 2);
    expect(deep(W.rings.at(-1)) / deep(plain.rings.at(-1))).toBeCloseTo(1, 6); // depth left
    u.along = { depth: [[0, 0.5], [1, 0.5]] };
    const D = tubeRings(u, line());
    expect(deep(ringAt(D, 0.5)) / deep(ringAt(plain, 0.5))).toBeCloseTo(0.5, 6);
    expect(across(ringAt(D, 0.5)) / across(ringAt(plain, 0.5))).toBeCloseTo(1, 6);
    u.along = { twist: [[0, 0], [1, 90]] };
    const T = tubeRings(u, line());
    const wTip = normalize(sub(T.rings.at(-1)[1], T.rings.at(-1)[0])), pTip = normalize(sub(plain.rings.at(-1)[1], plain.rings.at(-1)[0]));
    expect(Math.abs(dot(wTip, pTip))).toBeLessThan(0.05); // a quarter turn at the tip
    const wRoot = normalize(sub(T.rings[0][1], T.rings[0][0])), pRoot = normalize(sub(plain.rings[0][1], plain.rings[0][0]));
    expect(dot(wRoot, pRoot)).toBeGreaterThan(0.999);
  });

  it('sets a graph on several locks, takes it away when even, and counts the ones that changed', () => {
    const { doc } = oneLock();
    const c2 = addCurve(doc, [[0.02, 0.2, -0.12], [0.02, 0.1, -0.12], [0.02, 0, -0.12]]);
    addTube(doc, c2.id, { samples: sampleCurves(doc) });
    const tubes = doc.tubes;
    expect(setAlong(tubes, 'width', ALONG_SHAPES.width.Swell)).toBe(2);
    expect(setAlong(tubes, 'width', ALONG_SHAPES.width.Swell)).toBe(0);
    expect(tubes[0].along.width).not.toBe(ALONG_SHAPES.width.Swell); // copied, not shared
    expect(Object.isFrozen(tubes[0].along.width)).toBe(false);
    expect(setAlong(tubes, 'twist', ALONG_SHAPES.twist['Half turn'])).toBe(2);
    expect(alongAt(tubes[1], 'twist', 1)).toBe(180);
    expect(setAlong(tubes, 'width', ALONG_SHAPES.width.Even)).toBe(2); // even: taken away
    expect(tubes[0].along).toEqual({ twist: [[0, 0], [1, 180]] });
    setAlong(tubes, 'twist', null);
    expect('along' in tubes[0]).toBe(false);
    expect(alongAt(tubes[0], 'depth', 0.3)).toBe(ALONG_CHANNELS.depth.neutral);
  });

  it('keeps its graphs through saving and mirroring (twist the other way), and refuses a bad one', () => {
    const { doc, u } = oneLock();
    u.along = { width: [[0, 0.5], [0.5, 1.2], [1, 0.8]], twist: [[0, 0], [1, 120]] };
    expect(validateDocument(doc).ok).toBe(true);
    expect(parseDocument(serializeDocument(doc)).document.tubes[0].along).toEqual(u.along);
    const m = bakeMirror(doc, doc.groups[0].id);
    const mu = doc.tubes.find((t) => t.group === m.id);
    expect(mu.along.width).toEqual(u.along.width);
    expect(mu.along.twist.map(([, v]) => v)).toEqual([-0, -120]);
    u.along = { width: [[0, 1], [0.5, 9], [1, 1]] };
    expect(validateDocument(doc).ok).toBe(false);
    u.along = [1, 2];
    expect(validateDocument(doc).ok).toBe(false);
    delete u.along;
    expect(validateDocument(doc).ok).toBe(true);
  });

  it('reflects a live mirrored group to the same mesh as its baked mirror', () => {
    const near = (a, b) => Math.max(...a.map((p) => Math.min(...b.map((q) => dist(p, q)))));
    const doc = newDocument();
    const c = addCurve(doc, Array.from({ length: 4 }, (_, i) => [0.06 + 0.01 * i, 0.16 - 0.05 * i, 0.09 + 0.004 * i]));
    const u = addTube(doc, c.id, { samples: sampleCurves(doc) });
    u.collapse = false; u.rot = [10, 0, 0];
    u.along = { width: ALONG_SHAPES.width.Swell.map((p) => p.slice()), depth: ALONG_SHAPES.depth['Flat end'].map((p) => p.slice()), twist: [[0, 0], [0.5, 90], [1, 30]] };
    doc.groups[0].sym = true;
    const live = convertDocument(doc).flatMap((g) => g.pos);
    const baked = structuredClone(doc);
    bakeMirror(baked, baked.groups[0].id);
    baked.groups[0].sym = false;
    const b = convertDocument(baked).flatMap((g) => g.pos);
    expect(b).toHaveLength(live.length);
    expect(near(live, b)).toBeLessThan(1e-9);
    expect(near(b, live)).toBeLessThan(1e-9);
    // control: the baked twist left the same way round lands elsewhere (about 11 mm off)
    for (const t of baked.tubes.slice(1)) t.along.twist = t.along.twist.map(([s, v]) => [s, -v]);
    expect(near(convertDocument(baked).flatMap((g) => g.pos), live)).toBeGreaterThan(0.005);
  });

  it('builds a mesh with a normal at every vertex at its narrowest', () => {
    const { doc, u } = oneLock();
    u.along = { width: [[0, 1], [0.5, 0.05], [1, 1]], depth: [[0, 1], [0.5, 0.05], [1, 1]] };
    const m = rigDocument(doc).groups[0].mesh;
    expect(m.vertexCount).toBeGreaterThan(0);
    expect([...m.positions, ...m.normals].every(Number.isFinite)).toBe(true);
    for (let i = 0; i < m.vertexCount; i++) expect(Math.hypot(m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2])).toBeCloseTo(1, 5);
  });

  it('has no graphs in the shipped sample (saved before them)', () => {
    const sample = parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
    expect((sample.tubes || []).some((t) => t.along)).toBe(false);
  });

  it('sets a shape live in the editor and as one undo step', () => {
    const { doc, c } = oneLock();
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(doc));
    expect(ed.setLockAlong([c.id], 'width', ALONG_SHAPES.width['Thin root'], 'Width: Thin root')).toBe(1);
    expect(ed.ui.undoName).toBe('Width: Thin root');
    ed.setLockAlong([c.id], 'width', [[0, 0.3], [0.12, 1], [1, 1]]);
    ed.setLockAlong([c.id], 'width', [[0, 0.2], [0.12, 1], [1, 1]]);
    ed.commitProps('Width along the lock');
    expect(ed.document.tubes[0].along.width[0][1]).toBe(0.2);
    ed.undo();
    expect(ed.document.tubes[0].along.width[0][1]).toBe(0.35);
    ed.undo();
    expect(ed.document.tubes[0].along).toBeUndefined();
  });
});
