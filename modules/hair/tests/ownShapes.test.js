// Your own graph shapes (PRD H2-17, core/along.js withOwnShape / cleanOwnShapes, src/ownShapes.js): a graph saved under
// a name per channel, beside the built-in shapes; built-in names refused, a name saved again replaces its shape, what
// can't be a graph dropped on reading back, kept in this browser's local storage.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ALONG_SHAPES, OWN_SHAPES, cleanOwnShapes, ownNameProblem, withOwnShape, withoutOwnShape, setAlong, alongOf } from '../src/core/along.js';

const g = [[0, 0.4], [0.3, 1.2], [1, 0.6]];

describe('your own graph shapes', () => {
  it('saves a graph under a name, as setAlong would tidy it, leaving what it was given alone', () => {
    const empty = cleanOwnShapes(null);
    const r = withOwnShape(empty, 'width', ' My clump ', [[0.2, 0.01], [0.5, 3], [0.9, 1]]);
    expect(r.error).toBeUndefined();
    expect(r.replaced).toBe(false);
    expect(r.own.width['My clump']).toEqual([[0, 0.05], [0.5, 2], [1, 1]]); // ends pinned, values kept in range
    expect(empty.width).toEqual({});
    expect(r.own.depth).toEqual({});
  });

  it('replaces a shape saved again under its name, and refuses built-in names, blanks and long names', () => {
    const a = withOwnShape(null, 'twist', 'Corkscrew', [[0, 0], [1, 540]]).own;
    const b = withOwnShape(a, 'twist', 'Corkscrew', [[0, 0], [1, 90]]);
    expect(b.replaced).toBe(true);
    expect(b.own.twist.Corkscrew).toEqual([[0, 0], [1, 90]]);
    expect(Object.keys(b.own.twist)).toHaveLength(1);
    for (const name of Object.keys(ALONG_SHAPES.width)) expect(withOwnShape(null, 'width', name, g).error).toMatch(/built-in/);
    expect(withOwnShape(null, 'width', 'Even', g).error).toMatch(/built-in/);
    expect(withOwnShape(null, 'depth', 'Taper', g).error).toBeUndefined(); // Taper is width's, not depth's
    expect(withOwnShape(null, 'width', '  ', g).error).toMatch(/name/);
    expect(withOwnShape(null, 'width', 'x'.repeat(OWN_SHAPES.name + 1), g).error).toMatch(/letters/);
    expect(withOwnShape(null, 'colour', 'A', g).error).toMatch(/not width/);
    expect(ownNameProblem('width', 'Fine name')).toBe('');
  });

  it('keeps to its number per channel, but still replaces one there', () => {
    let own = null;
    for (let i = 0; i < OWN_SHAPES.perChannel; i++) own = withOwnShape(own, 'width', `S${i}`, g).own;
    expect(withOwnShape(own, 'width', 'One more', g).error).toMatch(/delete one first/);
    expect(withOwnShape(own, 'width', 'S3', [[0, 1], [1, 0.5]]).replaced).toBe(true);
    expect(withOwnShape(own, 'depth', 'One more', g).own.depth['One more']).toBeTruthy();
  });

  it('reads back only what is valid, and deletes by name', () => {
    const raw = {
      width: { Good: g, 'Taper': g, Bad: [[0, 1]], Wild: [[0, 1], [1, 9]], ' Spaced': g },
      depth: 'nonsense',
      twist: { Turn: [[0, 0], [0.5, 90], [1, 0]] },
      colour: { Red: g },
    };
    const own = cleanOwnShapes(raw);
    expect(Object.keys(own.width)).toEqual(['Good']);
    expect(own.depth).toEqual({});
    expect(Object.keys(own.twist)).toEqual(['Turn']);
    expect('colour' in own).toBe(false);
    expect(cleanOwnShapes('x')).toEqual({ width: {}, depth: {}, twist: {} });
    const less = withoutOwnShape(own, 'width', 'Good');
    expect(less.width).toEqual({});
    expect(own.width.Good).toBeTruthy();
  });

  it('a saved shape put on a lock gives the lock that graph, and deleting the shape leaves the lock as it is', () => {
    const own = withOwnShape(null, 'width', 'Mine', g).own;
    const tube = {};
    setAlong([tube], 'width', own.width.Mine);
    expect(alongOf(tube, 'width')).toEqual(g);
    withoutOwnShape(own, 'width', 'Mine');
    expect(alongOf(tube, 'width')).toEqual(g);
  });
});

describe('kept in the browser', () => {
  beforeEach(() => { vi.resetModules(); });
  it('reads them back on the next visit, and fails quietly when the browser won\'t keep them', async () => {
    const box = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)) });
    const a = await import('../src/ownShapes.js');
    expect(a.ownShapes.value).toEqual({ width: {}, depth: {}, twist: {} });
    expect(a.saveOwnShapes(withOwnShape(a.ownShapes.value, 'depth', 'Deep', g).own)).toBe(true);
    vi.resetModules();
    const b = await import('../src/ownShapes.js');
    expect(Object.keys(b.ownShapes.value.depth)).toEqual(['Deep']);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } });
    vi.resetModules();
    const c = await import('../src/ownShapes.js');
    expect(c.ownShapes.value.depth).toEqual({});
    expect(c.saveOwnShapes(withOwnShape(null, 'depth', 'Deep', g).own)).toBe(false);
    expect(Object.keys(c.ownShapes.value.depth)).toEqual(['Deep']); // kept for the visit
    vi.unstubAllGlobals();
  });
});
