// The profile library's rest (PRD H2-18): a profile moved off its curve (tube.lift), a lock built as a hair card
// (tube.card: one flat strip, two vertices a row, no ends), and profiles of your own (core/profiles.js, kept in the
// browser by src/ownProfiles.js).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as D from '../src/core/document.js';
import { tubeRings, tubeMesh, PROFILES, LIFT_LIMITS } from '../src/core/tube.js';
import { rigDocument } from '../src/core/rig.js';
import { hairItem } from '../src/core/export.js';
import { checkItem } from '@vrmxa-core/checker.js';
import { OWN_PROFILES, profileProblem, ownProfileNameProblem, cleanOwnProfiles, withOwnProfile, withoutOwnProfile } from '../src/core/profiles.js';

const HEAD = [0, 0.09, 0];
const line = (n = 12) => Array.from({ length: n }, (_, i) => [0.06 + 0.002 * i, 0.16 - 0.012 * i, 0.03]);
const tubeOf = (more = {}) => {
  const doc = D.newDocument(), c = D.addCurve(doc, line(6)), u = D.addTube(doc, c.id, { radius: 0.004 });
  Object.assign(u, more);
  return { doc, u, c };
};
const sub = (a, b) => a.map((v, k) => v - b[k]), len = (v) => Math.hypot(...v), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

describe('a profile moved off its curve', () => {
  it('moves every point of a ring the same way, out from the head, by the share of the lock\'s depth', () => {
    const { u } = tubeOf();
    const at = (lift) => tubeRings({ ...u, lift }, line(), { center: HEAD });
    const a = at(undefined), b = at(0.5), c = at(-0.5);
    expect(b.rings.length).toBe(a.rings.length);
    for (let k = 0; k < a.rings.length - 3; k += 7) { // not the tip, narrowed to a point
      const moves = a.rings[k].map((p, j) => sub(b.rings[k][j], p));
      const m0 = len(moves[0]);
      expect(m0).toBeGreaterThan(0);
      for (const m of moves) { expect(len(sub(m, moves[0]))).toBeLessThan(1e-9); }
      expect(dot(moves[0], sub(a.cent[k], HEAD))).toBeGreaterThan(0); // out from the head
      const back = a.rings[k].map((p, j) => sub(c.rings[k][j], p));
      expect(len(sub(back[0], moves[0].map((v) => -v)))).toBeLessThan(1e-9); // in by as much
    }
    // the profile's own height is ±0.35 of the depth: half the depth is more than its whole thickness off the line
    // the Quad profile is 0.7 of the depth thick (y ±0.35): half the depth off is 0.5 / 0.7 of its thickness
    const k = 3, mv = sub(b.rings[k][0], a.rings[k][0]), dir = mv.map((v) => v / len(mv));
    const ys = a.rings[k].map((p) => dot(sub(p, a.cent[k]), dir)), thick = Math.max(...ys) - Math.min(...ys);
    expect(len(mv) / thick).toBeCloseTo(0.5 / 0.7, 2);
    expect(at(5).rings[3][0]).toEqual(at(LIFT_LIMITS[1]).rings[3][0]); // kept in range
  });
});

describe('a hair card', () => {
  it('is one open strip: two vertices a row, a quad between rows, facing away from the head, no ends', () => {
    for (const more of [{}, { collapse: false }, { face: 'head' }]) {
      const { u } = tubeOf({ card: true, ...more });
      const m = tubeMesh(u, line(), { center: HEAD });
      expect(m.cols).toBe(2);
      expect(m.faces).toHaveLength(m.rows - 1);
      expect(m.faces.every((f) => f.length === 4)).toBe(true);
      for (const f of m.faces) {
        const [a, b, c, d] = f.map((i) => m.pos[i]);
        const n = cross(sub(c, a), sub(d, b)), mid = [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4);
        expect(dot(n, sub(mid, HEAD))).toBeGreaterThan(0);
      }
    }
  });

  it('is as wide as the profile at the root, and costs a fraction of the profile lock', () => {
    const { u } = tubeOf();
    const prof = tubeMesh(u, line(), { center: HEAD }), card = tubeMesh({ ...u, card: true }, line(), { center: HEAD });
    const w = len(sub(card.pos[1], card.pos[0]));
    const xs = PROFILES.Quad.map(([x]) => x), span = Math.max(...xs) - Math.min(...xs);
    const pw = Math.max(...prof.pos.slice(0, prof.cols).map((p) => len(sub(p, prof.pos[0]))));
    expect(w).toBeGreaterThan(pw * 0.9 * (2 / span)); // the card spans the profile's ±1 across
    expect(card.pos.length).toBeLessThan(prof.pos.length / 1.9);
    expect(card.faces.length).toBeLessThan(prof.faces.length / 3);
  });

  it('keeps its profiles, so turning it off gives the lock back', () => {
    const { u } = tubeOf();
    const before = tubeMesh(u, line(), { center: HEAD });
    const was = structuredClone(u.profs);
    tubeMesh({ ...u, card: true }, line(), { center: HEAD });
    expect(u.profs).toEqual(was);
    expect(tubeMesh({ ...u, card: undefined }, line(), { center: HEAD }).pos).toEqual(before.pos);
  });

  it('checks the values, keeps them in a baked mirror, and makes an item the checker passes', async () => {
    const bad = tubeOf({ lift: 2 }).doc;
    expect(D.validateDocument(bad).errors.map((e) => e.path)).toEqual(['tubes[0].lift']);
    const bad2 = tubeOf({ card: 'yes' }).doc;
    expect(D.validateDocument(bad2).errors.map((e) => e.path)).toEqual(['tubes[0].card']);
    const { doc, u } = tubeOf({ card: true, lift: 0.3 });
    expect(D.validateDocument(doc).ok).toBe(true);
    D.bakeMirror(doc, u.group);
    expect(doc.tubes).toHaveLength(2);
    expect(doc.tubes[1]).toMatchObject({ card: true, lift: 0.3 });
    const hair = rigDocument(doc);
    expect(hair.groups.some((g) => g.mesh.vertexCount > 0)).toBe(true);
    const { bytes } = await hairItem(doc, { name: 'Cards', meta: { authors: ['test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' } });
    expect((await checkItem(bytes)).filter((p) => p.severity === 'error')).toEqual([]);
  });
});

describe('profiles of your own', () => {
  const P = [[-1, -0.2], [1, -0.2], [0.6, 0.4], [0, 0.6], [-0.6, 0.4]];
  it('saves a profile under a name, rounded, and refuses built-in names, blanks, long names and bad profiles', () => {
    const r = withOwnProfile(null, ' Crease ', P.map(([x, y]) => [x + 0.00012, y]));
    expect(r.error).toBeUndefined();
    expect(r.own.Crease[0]).toEqual([-1, -0.2]);
    for (const name of Object.keys(PROFILES)) expect(withOwnProfile(null, name, P).error).toMatch(/built-in/);
    expect(withOwnProfile(null, ' ', P).error).toMatch(/name/);
    expect(withOwnProfile(null, 'x'.repeat(OWN_PROFILES.name + 1), P).error).toMatch(/letters/);
    expect(withOwnProfile(null, 'Two', [[0, 0], [1, 0]]).error).toMatch(/3–32 points/);
    expect(withOwnProfile(null, 'Far', [[0, 0], [1, 0], [0, 3]]).error).toMatch(/±2/);
    expect(ownProfileNameProblem('Crease')).toBe('');
    expect(profileProblem(PROFILES.Circle)).toBe('');
  });

  it('replaces under the same name, keeps to its number, reads back only what is valid, deletes by name', () => {
    const a = withOwnProfile(null, 'Crease', P).own;
    const b = withOwnProfile(a, 'Crease', PROFILES.Triangle);
    expect(b.replaced).toBe(true);
    expect(b.own.Crease).toHaveLength(3);
    let own = null;
    for (let i = 0; i < OWN_PROFILES.count; i++) own = withOwnProfile(own, `P${i}`, P).own;
    expect(withOwnProfile(own, 'More', P).error).toMatch(/delete one first/);
    expect(cleanOwnProfiles({ Good: P, Quad: P, Bad: [[0, 0]], ' Sp': P })).toEqual({ Good: P });
    expect(cleanOwnProfiles([P])).toEqual({});
    expect(withoutOwnProfile(a, 'Crease')).toEqual({});
    expect(a.Crease).toBeTruthy();
  });
});

describe('kept in the browser', () => {
  beforeEach(() => { vi.resetModules(); });
  it('reads them back on the next visit, and keeps them for the visit when storage is blocked', async () => {
    const box = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)) });
    const a = await import('../src/ownProfiles.js');
    expect(a.saveOwnProfiles(withOwnProfile(a.ownProfiles.value, 'Crease', [[-1, 0], [1, 0], [0, 0.5]]).own)).toBe(true);
    vi.resetModules();
    expect(Object.keys((await import('../src/ownProfiles.js')).ownProfiles.value)).toEqual(['Crease']);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } });
    vi.resetModules();
    const c = await import('../src/ownProfiles.js');
    expect(c.ownProfiles.value).toEqual({});
    expect(c.saveOwnProfiles({ Crease: [[-1, 0], [1, 0], [0, 0.5]] })).toBe(false);
    expect(Object.keys(c.ownProfiles.value)).toEqual(['Crease']);
    vi.unstubAllGlobals();
  });
});
