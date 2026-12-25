// What an agent is told of a room, and of things that stand in each other.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three';
import { openWorld } from '../src/scene/world.js';
import { Furnishing, matrixAt } from '../src/edit/furnish.js';
import { roomOf } from '../src/edit/room.js';
import { overlaps } from '../src/edit/overlap.js';
import { troubles } from '../src/agent/report.js';

import { CEILING, ROOM, scene } from './boxes.js';

describe('a room in numbers', () => {
  it('is measured from inside, with its doorway and its window', () => {
    const r = roomOf(scene({ room: ROOM, ceiling: CEILING }));
    expect(r.x).toEqual([-2.5, 2.5]); expect(r.z).toEqual([-2, 2]); expect(r.floor).toBe(0); expect(r.ceiling).toBe(2.5); expect(r.beams).toBe(null);
    // a beam over the middle isn't the ceiling
    const b = roomOf(scene({ room: ROOM, ceiling: { ...CEILING, boxes: [...CEILING.boxes, [5.4, 0.16, 0.14, 0, 2.34, 0]] } })); expect(b.ceiling).toBe(2.5); expect(b.beams).toBe(2.34);
    // nor are beams that most of the rays meet, as in a small room with one's place under one of them
    const many = roomOf(scene({ room: ROOM, ceiling: { ...CEILING, boxes: [...CEILING.boxes, ...[-2.15, -1.35, 0].map((x) => [0.5, 0.16, 4.4, x, 2.34, 0])] } })); expect(many.ceiling).toBe(2.5); expect(many.beams).toBe(2.34);
    expect(r.openings.map((o) => [o.wall, o.door])).toEqual([['back', false], ['front', true]]);
    const [window, door] = r.openings;
    expect(window.from).toBeCloseTo(0.5, 0); expect(window.to).toBeCloseTo(1.5, 0); expect(Math.abs(window.low - 1)).toBeLessThan(0.06); expect(Math.abs(window.high - 2)).toBeLessThan(0.06);
    expect(door.from).toBeGreaterThan(-0.56); expect(door.to).toBeLessThan(0.56); expect(door.low).toBe(0); expect(Math.abs(door.high - 2.1)).toBeLessThan(0.06);
  });
  it('is no room when nothing is round it', () => { expect(roomOf(scene({ floor: { boxes: [[6, 0.1, 6, 0, -0.1, 0]] }, box: { boxes: [[1, 1, 1]] } }))).toBe(null); });
});

describe('what stands in what', () => {
  const deep = (parts) => overlaps(scene(parts)).map((o) => [o.a.id, o.b.id, +o.deep.toFixed(3)]);
  it('says how far, and leaves out what only touches', () => {
    const box = [[1, 1, 1]];
    expect(deep({ a: { boxes: box }, b: { at: [0.9, 0, 0], boxes: box } })).toEqual([['a', 'b', 0.1]]);
    expect(deep({ a: { boxes: box }, b: { at: [0.99, 0, 0], boxes: box } })).toEqual([]);
    expect(deep({ a: { boxes: box }, b: { at: [0, 1, 0], boxes: box } })).toEqual([]);
    // turned by 45 degrees its corner reaches 0.707 out
    expect(deep({ a: { boxes: box }, b: { at: [1.15, 0, 0], turn: 45, boxes: box } })).toEqual([['a', 'b', 0.057]]);
    expect(deep({ a: { boxes: box }, b: { at: [1.22, 0, 0], turn: 45, boxes: box } })).toEqual([]);
  });
  it('lets a round one pass a corner', () => {
    expect(deep({ a: { boxes: [[1, 1, 1]] }, b: { at: [0.9, 0, 0.9], round: true, boxes: [[1, 1, 1]] } })).toEqual([]);
    expect(deep({ a: { boxes: [[1, 1, 1]] }, b: { at: [0.8, 0, 0.8], round: true, boxes: [[1, 1, 1]] } })[0][2]).toBeCloseTo(0.076, 2);
  });
  it('finds a stool in another, in the engine’s own shapes', async () => {
    const world = await openWorld(new Uint8Array(readFileSync(fileURLToPath(new URL('../../../../vrmx-specification/fixtures-vrmxs/scenes/small-room.vrmxs', import.meta.url)))), { stubTextures: true }), f = new Furnishing(world), was = overlaps(world).length;
    const at = new Vector3().setFromMatrixPosition(world.thing('stool-1').object3d.matrixWorld);
    f.move([{ id: 'stool-2', matrix: matrixAt([at.x + 0.1, at.y, at.z], 0) }], 'Move');
    const now = overlaps(world, new Set([world.thing('stool-2')])); expect(now.some((o) => [o.a.id, o.b.id].sort().join() === 'stool-1,stool-2' && o.deep > 0.05)).toBe(true); expect(was).toBeLessThan(now.length + 1);
  });
});

describe('what an agent is warned of', () => {
  const SHELF = { boxes: [[1, 1.8, 0.35]] }, said = (parts) => { const w = scene({ room: ROOM, ceiling: CEILING, ...parts }); return troubles(w).join(' '); };
  it('leaves that come through a wall, which no collision shape holds', () => {
    const plant = { boxes: [[0.3, 0.3, 0.3]], drawn: [[1, 0.02, 0.1, 0, 0.8]] }, said = (at, turn = 0) => troubles(scene({ room: ROOM, ceiling: CEILING, plant: { ...plant, at, turn } })).filter((t) => t.includes('through'));
    expect(said([-2.2, 0, 0])).toEqual([expect.stringContaining('plant comes 20 cm through the face of the left wall')]);
    expect(said([-1.9, 0, 0])).toEqual([]); expect(said([-2.2, 0, 0], 90)).toEqual([]);
    // through the open doorway is no fault of its own
    expect(said([0, 0, 1.7], 90)).toEqual([]);
  });
  it('a window that is hidden, a doorway that is blocked, and a thing in the air', () => {
    expect(said({ shelf: { ...SHELF, at: [1, 0, -1.8] } })).toContain('shelf hides most of the window in the back wall'); expect(said({ shelf: { ...SHELF, at: [-1, 0, -1.8] } })).toBe(''); expect(said({ sofa: { boxes: [[1.8, 0.9, 0.8]], at: [1, 0, -1.55] } })).toBe('');
    expect(said({ shelf: { ...SHELF, at: [0.3, 0, 1.5] } })).toContain('in the way of the doorway in the front wall'); expect(said({ shelf: { ...SHELF, at: [-1, 0.2, 0] } })).toContain('shelf hangs in the air, 20 cm above room');
    // the pot of a trailing plant stands on the shelf, and its strands hang over the edge
    const RACK = { boxes: [[1, 0.03, 0.3, 0, 1.2, 0]], at: [-1, 0, 0] }, plant = (y) => ({ boxes: [[0.12, 0.1, 0.12, 0, 0.4, 0]], drawn: [[0.02, 0.5, 0.02, 0, 0, 0.25]], at: [-1, y, 0] });
    expect(said({ rack: { ...RACK, tags: [] }, plant: plant(0.83) })).not.toContain('plant hangs'); expect(said({ rack: RACK, plant: plant(0.95) })).toContain('plant hangs in the air');
    // a wall or the ceiling holds what touches it, also when it doesn’t say that it hangs: a lamp on its cord, a picture
    expect(said({ lamp: { boxes: [[0.4, 0.3, 0.4], [0.01, 0.9, 0.01, 0, 0.3, 0]], at: [-1, 1.3, 0] } })).toBe(''); expect(said({ picture: { boxes: [[0.6, 0.4, 0.03]], at: [-1, 1.3, -1.98] } })).toBe('');
    expect(said({ lamp: { boxes: [[0.4, 0.3, 0.4], [0.01, 0.7, 0.01, 0, 0.3, 0]], at: [-1, 1.3, 0] } })).toContain('lamp hangs in the air');
  });
});
