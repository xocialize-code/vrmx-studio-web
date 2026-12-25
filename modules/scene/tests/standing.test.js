// Placing by words, in rooms made of plain boxes.
import { describe, it, expect } from 'vitest';
import { Vector3 } from 'three';
import { turnOf } from '../src/scene/world.js';
import { roomOf } from '../src/edit/room.js';
import { placeOf } from '../src/edit/standing.js';
import { CEILING, ROOM, scene } from './boxes.js';

const CHAIR = { boxes: [[0.4, 0.9, 0.5]] }, TABLE = { boxes: [[1.2, 0.04, 0.8, 0, 0.7, 0], [0.1, 0.7, 0.1]] }, MUG = { boxes: [[0.1, 0.1, 0.1]] }, RUG = { boxes: [[2, 0.01, 1.4]] };
const PICTURE = { boxes: [[0.6, 0.4, 0.03, 0, 0, 0.015]], manifest: { placement: 'wall' } }, LAMP = { boxes: [[0.4, 0.8, 0.4]], manifest: { placement: 'ceiling' } };
/** Where `id` goes: [x, y, z, turn]; y is the height of its own place. `where` names things by their ids. */
function put(parts, id, where, inRoom = true) {
  const w = scene({ ...(inRoom ? { room: ROOM, ceiling: CEILING } : {}), ...parts }), real = Object.fromEntries(Object.entries(where).map(([k, v]) => [k, ['on', 'beside'].includes(k) || (k === 'facing' && typeof v === 'string') ? w.thing(v) : v]));
  const r = placeOf(w, w.thing(id), real, inRoom ? roomOf(w) : null); return [...new Vector3().setFromMatrixPosition(r.matrix).toArray().map((v) => +v.toFixed(3) + 0), turnOf(r.matrix)];
}

describe('a place said in words', () => {
  it('is on the floor, or on what lies there, and never on a table by itself', () => {
    expect(put({ chair: CHAIR }, 'chair', { at: [1, 0.5], turn: 90 })).toEqual([1, 0, 0.5, 90]);
    expect(put({ chair: CHAIR, rug: RUG }, 'chair', { at: [0.9, 0] })).toEqual([0.9, 0.01, 0, 0]);
    expect(put({ mug: MUG, table: TABLE }, 'mug', { at: [0.4, 0] })).toEqual([0.4, 0, 0, 0]);
    expect(put({ mug: MUG }, 'mug', { at: [0.4, 1.2, 0] })).toEqual([0.4, 1.2, 0, 0]);
  });
  it('stands with its feet, not with its outline: a bench round a corner isn’t on the rug that lies in the corner', () => {
    const bench = { boxes: [[1.8, 0.4, 0.5, 0, 0, -0.4], [0.5, 0.4, 0.8, -0.65, 0, 0.25]] }, rug = { boxes: [[1, 0.01, 0.7, 0.35, 0, 0.3]] };
    expect(put({ bench, rug }, 'bench', { at: [0, 0] })).toEqual([0, 0, 0, 0]);
    expect(put({ bench, rug: { ...rug, at: [-0.4, 0, 0] } }, 'bench', { at: [0, 0] })).toEqual([0, 0.01, 0, 0]);
    // a plate has no edge in its middle, and lies on what is there all the same
    expect(put({ plate: { boxes: [[1, 0.1, 1]] }, box: { boxes: [[0.1, 0.05, 0.1]] } }, 'plate', { at: [0, 0] })).toEqual([0, 0.05, 0, 0]);
  });
  it('isn’t on a ledge in something high: another sofa’s frame, the bar between a table’s legs', () => { expect(put({ chair: CHAIR, table: { boxes: [[1.2, 0.04, 0.8, 0, 0.7, 0], [1, 0.04, 0.6, 0, 0.2, 0]] } }, 'chair', { at: [0, 0] })).toEqual([0, 0, 0, 0]); });
  it('a rug goes to the floor, also where a table stands already', () => { expect(put({ rug: RUG, table: TABLE, low: { boxes: [[0.3, 0.2, 0.3, 0.5, 0, 0.3]] } }, 'rug', { at: [0, 0] })).toEqual([0, 0, 0, 0]); });
  it('its own place is what one says, on the floor and on a table, also when it isn’t its middle', () => {
    const pot = { boxes: [[0.1, 0.1, 0.1], [0.06, 0.02, 0.02, 0.08, 0.05]] };
    expect(put({ pot }, 'pot', { at: [1, 0.5], turn: 200 })).toEqual([1, 0, 0.5, 200]); expect(put({ pot, table: TABLE }, 'pot', { on: 'table', at: [0.3, 0.1], turn: 200 })).toEqual([0.3, 0.74, 0.1, 200]);
  });
  it('is on a table, in its middle or beside what is there', () => {
    expect(put({ mug: MUG, table: TABLE }, 'mug', { on: 'table' })).toEqual([0, 0.74, 0, 0]);
    expect(put({ mug: MUG, table: { ...TABLE, at: [1, 0, 0], turn: 90 } }, 'mug', { on: 'table', at: [1.2, 0.3] })).toEqual([1.2, 0.74, 0.3, 0]);
    const [x, y, z] = put({ mug: MUG, other: { ...MUG, at: [0, 0.74, 0] }, table: TABLE }, 'mug', { on: 'table' }); expect(y).toBe(0.74); expect(Math.max(Math.abs(x), Math.abs(z))).toBeCloseTo(0.1, 5);
    expect(() => put({ chair: { boxes: [[2, 0.4, 2]] }, table: TABLE }, 'chair', { on: 'table' })).toThrow('doesn’t fit on Table');
  });
  it('is on a shelf of it when one says how high, and is told where there are some', () => {
    const rack = { boxes: [[1, 0.02, 0.4, 0, 0.2, 0], [1, 0.02, 0.4, 0, 0.6, 0], [1, 0.02, 0.4, 0, 1, 0]] };
    expect(put({ mug: MUG, rack }, 'mug', { on: 'rack', at: [0.3, 0] })).toEqual([0.3, 1.02, 0, 0]);
    expect(put({ mug: MUG, rack }, 'mug', { on: 'rack', at: [0.3, 0.25, 0] })).toEqual([0.3, 0.22, 0, 0]);
    expect(put({ mug: MUG, rack }, 'mug', { on: 'rack', at: [0.3, 0.6, 0] })).toEqual([0.3, 0.62, 0, 0]);
    expect(() => put({ mug: MUG, rack }, 'mug', { on: 'rack', at: [0.3, 0.8, 0] })).toThrow('at the height 0.8 there. It has at 0.22, 0.62, 1.02');
  });
  it('is against a wall, looking into the room', () => {
    expect(put({ chair: CHAIR }, 'chair', { wall: 'back', along: -1 })).toEqual([-1, 0, -1.745, 0]);
    expect(put({ chair: CHAIR }, 'chair', { wall: 'left', along: 0.5 })).toEqual([-2.245, 0, 0.5, 90]);
    expect(put({ chair: CHAIR }, 'chair', { wall: 'right', along: 0 })).toEqual([2.245, 0, 0, 270]);
    expect(put({ chair: CHAIR }, 'chair', { wall: 'back', along: -1, turn: 90 })).toEqual([-1, 0, -1.795, 90]);
    expect(() => put({ chair: CHAIR }, 'chair', { wall: 'back', along: 2.4 })).toThrow('goes past the end of the back wall');
    expect(() => put({ chair: CHAIR }, 'chair', { wall: 'top' })).toThrow('There are: back, front, left, right');
    expect(() => put({ chair: CHAIR }, 'chair', { wall: 'back' }, false)).toThrow('there is no room here');
    // the front wall has its doorway in the middle, so it goes beside it
    const [x] = put({ chair: CHAIR }, 'chair', { wall: 'front' }); expect(Math.abs(x)).toBeGreaterThan(0.64);
  });
  it('is on a wall, as high as people look, and not across a window', () => {
    expect(put({ picture: PICTURE }, 'picture', { wall: 'back', along: -1 })).toEqual([-1, 1.35, -1.999, 0]);
    expect(put({ picture: PICTURE }, 'picture', { wall: 'left', along: 0, up: 1 })).toEqual([-2.499, 1, 0, 90]);
    expect(put({ picture: PICTURE }, 'picture', {})).toEqual([0, 1.35, -1.999, 0]);
    expect(() => put({ picture: PICTURE }, 'picture', { wall: 'back', along: 0.6 })).toThrow(/isn’t flat behind Picture at 0.6: there is a window from 0\.\d+ to 1\.\d+/);
    expect(() => put({ picture: PICTURE }, 'picture', { wall: 'back', along: -1, up: 2.3 })).toThrow('0.4 m high: with `up` 2.3 it doesn’t fit between the floor at 0 and the ceiling at 2.5');
    expect(() => put({ picture: PICTURE }, 'picture', { at: [0, 0] })).toThrow('hangs on a wall');
  });
  it('is under the ceiling', () => { expect(put({ lamp: LAMP }, 'lamp', { at: [1, 0.5] })).toEqual([1, 1.7, 0.5, 0]); expect(put({ lamp: LAMP }, 'lamp', {})).toEqual([0, 1.7, 0, 0]); });
  it('is beside another thing, as one looks at its front', () => {
    expect(put({ chair: CHAIR, table: TABLE }, 'chair', { beside: 'table', side: 'right', gap: 0 })).toEqual([0.8, 0, 0, 0]);
    expect(put({ chair: CHAIR, table: { ...TABLE, turn: 180 } }, 'chair', { beside: 'table', side: 'right', gap: 0 })).toEqual([-0.8, 0, 0, 180]);
    // a chair at each side of a table, looking at it
    expect(put({ chair: CHAIR, table: TABLE }, 'chair', { beside: 'table', side: 'front', gap: 0.1, facing: 'table' })).toEqual([0, 0, 0.75, 180]);
    expect(put({ chair: CHAIR, table: TABLE }, 'chair', { beside: 'table', side: 'left', gap: 0.1, turn: 90 })).toEqual([-0.95, 0, 0, 90]);
    expect(put({ chair: CHAIR, table: TABLE }, 'chair', { beside: 'table', side: 'back', gap: 0.1, shift: 0.3, turn: 0 })).toEqual([0.3, 0, -0.75, 0]);
    expect(put({ mug: MUG, other: { ...MUG, at: [0, 0.74, 0] }, table: TABLE }, 'mug', { beside: 'other', gap: 0.05 })).toEqual([0.15, 0.74, 0, 0]);
  });
  it('is where there is room when nobody says', () => {
    expect(put({ chair: CHAIR }, 'chair', {})).toEqual([0, 0, 0, 0]);
    const [x, , z] = put({ chair: CHAIR, table: TABLE }, 'chair', {}); expect(Math.abs(x) >= 0.85 || Math.abs(z) >= 0.7).toBe(true);
    expect(() => put({ chair: { boxes: [[6, 1, 6]] } }, 'chair', {})).toThrow('no free place on the floor');
  });
  it('takes along what stands on it', () => {
    const w = scene({ room: ROOM, table: TABLE, mug: { ...MUG, at: [0.3, 0.74, 0] } }), r = placeOf(w, w.thing('table'), { at: [1, 0], turn: 90 }, roomOf(w)), m = r.moves.find((k) => k.id === 'mug');
    expect(new Vector3().setFromMatrixPosition(m.matrix).toArray().map((v) => +v.toFixed(3) + 0)).toEqual([1, 0.74, -0.3]);
  });
});
