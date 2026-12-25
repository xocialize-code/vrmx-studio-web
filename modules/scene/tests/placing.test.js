// Dragging things about in a room made of plain boxes, so that every place can be worked out by hand.
import { describe, it, expect } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { World } from '../src/scene/world.js';
import { SceneTree } from '@vrmxg/core';
import { m0Registry } from '@vrmxg/registry/m0';
import { letDown, loadOf, Placing, placementOf } from '../src/edit/placing.js';

const mat = new MeshStandardMaterial(), UP = new Vector3(0, 1, 0);
/** A scene of boxes: { id: { at, boxes: [[w, h, d, x, y, z]…], turn, manifest, tags } }; y is a box's underside. */
function scene(parts) {
  const tree = new SceneTree({ registry: m0Registry() });
  tree.instantiate({ format: 'vrmxs', version: 1, id: 't', nodes: Object.entries(parts).map(([id, p]) => ({ id, type: 'Node3D', transform: { p: p.at ?? [0, 0, 0], q: new Quaternion().setFromAxisAngle(UP, ((p.turn ?? 0) * Math.PI) / 180).toArray() }, tags: p.tags ?? [] })) });
  for (const [id, p] of Object.entries(parts)) {
    const n = tree.find(id); n.type = 'Model'; n.model = new Group(); n.manifest = p.manifest; n.object3d.add(n.model);
    for (const [w, h, d, x = 0, y = 0, z = 0] of p.boxes) { const m = new Mesh(new BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); n.model.add(m); }
  }
  return new World({ doc: { nodes: [], assets: [] }, tree, items: null, models: null });
}
const ROOM = { boxes: [[6, 0.2, 4, 0, -0.2, 0], [6, 2.5, 0.2, 0, 0, -2.1], [0.2, 2.5, 4, 3.1, 0, 0]] }; // a floor, the wall at the back, the wall on the right
const CHAIR = { boxes: [[0.4, 0.9, 0.4]] }, MUG = { boxes: [[0.1, 0.1, 0.1]] }, TABLE = { at: [-1, 0, 0], boxes: [[1.2, 0.04, 0.8, 0, 0.7, 0], [0.1, 0.7, 0.1]] };
const PICTURE = { at: [0, 1.5, 1], boxes: [[0.6, 0.4, 0.03, 0, -0.2, 0.015]] };
/** A look from the camera at a place. */
const look = (to, from = [0, 5, 6]) => { const origin = new Vector3(...from); return { origin, direction: new Vector3(...to).sub(origin).normalize() }; };
const where = (r) => new Vector3().setFromMatrixPosition(r.matrix).toArray().map((v) => +v.toFixed(3) + 0);

describe('what stands', () => {
  it('goes where the pointer is, in steps', () => {
    const w = scene({ room: ROOM, chair: CHAIR }), p = new Placing(w, w.thing('chair'));
    expect(where(p.at(look([0.52, 0, 0.61])))).toEqual([0.5, 0, 0.6]);
    expect(where(p.at(look([0.52, 0, 0.61]), { free: true }))).toEqual([0.52, 0, 0.61]);
    expect(p.last.on.id).toBe('room');
  });
  it('goes on a table when it is small, and round it when it is furniture', () => {
    const w = scene({ room: ROOM, table: TABLE, chair: { ...CHAIR, at: [2, 0, 1] }, mug: { ...MUG, at: [2, 0, 0] } });
    const mug = new Placing(w, w.thing('mug')), on = mug.at(look([-1, 0.74, 0.2]));
    expect(where(on)).toEqual([-1, 0.74, 0.2]); expect(on.on.id).toBe('table');
    const chair = new Placing(w, w.thing('chair')), at = where(chair.at(look([-1, 0.74, 0.2])));
    expect(at[1]).toBe(0);
  });
  it('doesn’t balance on an edge', () => {
    const w = scene({ room: ROOM, table: TABLE, mug: { ...MUG, at: [2, 0, 0] } }), at = where(new Placing(w, w.thing('mug')).at(look([-1, 0.74, 0.395])));
    expect(at[1]).toBe(0);
  });
  it('touches the wall it comes near to, and never goes into it', () => {
    const w = scene({ room: ROOM, chair: CHAIR }), p = new Placing(w, w.thing('chair'));
    for (const z of [-1.75, -1.85, -1.95]) { const r = p.at(look([0, 0, z])); expect(where(r)).toEqual([0, 0, -1.8]); expect(r.touches).toBe(true); }
    expect(where(p.at(look([0, 0, -1.6])))).toEqual([0, 0, -1.6]);
    expect(where(p.at(look([2.95, 0, -1.95])))).toEqual([2.8, 0, -1.8]); // into the corner
  });
  it('stands on the level of the floor beside everything', () => {
    const w = scene({ room: ROOM, chair: CHAIR }); expect(where(new Placing(w, w.thing('chair')).at(look([-4, 0, 1])))).toEqual([-4, 0, 1]);
    const empty = scene({ chair: CHAIR }); expect(where(new Placing(empty, empty.thing('chair')).at(look([1, 0, 1])))).toEqual([1, 0, 1]);
  });
  it('takes along what stands on it, also turned', () => {
    const w = scene({ room: ROOM, table: TABLE, mug: { ...MUG, at: [-0.7, 0.74, 0.1] }, tray: { at: [-1.3, 0.74, 0], boxes: [[0.4, 0.02, 0.3]] }, cup: { ...MUG, at: [-1.3, 0.76, 0] }, chair: { ...CHAIR, at: [-1, 0, 0.9] } });
    expect(loadOf(w, w.thing('table')).map((l) => l.node.id).sort()).toEqual(['cup', 'mug', 'tray']);
    expect(loadOf(w, w.thing('room'))).toEqual([]);
    const p = new Placing(w, w.thing('table')), r = p.at(look([1, 0, 1]), { turn: new Quaternion().setFromAxisAngle(UP, Math.PI / 2) });
    expect(where(r)).toEqual([1, 0, 1]);
    const mug = where(p.all().find((x) => x.id === 'mug'));
    expect(mug).toEqual([1.1, 0.74, 0.7]);
  });
  it('comes down when what it stood on is gone', () => {
    const w = scene({ room: ROOM, table: TABLE, mug: { ...MUG, at: [-0.7, 0.74, 0.1] } });
    expect(where({ matrix: letDown(w, w.thing('mug')) })).toEqual([-0.7, 0.74, 0.1]);
    expect(where({ matrix: letDown(w, w.thing('mug'), [w.thing('table')]) })).toEqual([-0.7, 0, 0.1]);
  });
});

describe('what hangs', () => {
  it('is told by its file, else by its shape', () => {
    const w = scene({ room: ROOM, picture: PICTURE, chair: CHAIR, lamp: { boxes: [[0.3, 0.8, 0.3]], manifest: { placement: 'ceiling' } } });
    expect(['picture', 'chair', 'lamp', 'room'].map((id) => placementOf(w, w.thing(id)))).toEqual(['wall', 'floor', 'ceiling', 'floor']);
  });
  it('goes flat onto the wall it is held before', () => {
    const w = scene({ room: ROOM, picture: PICTURE }), p = new Placing(w, w.thing('picture'));
    expect(where(p.at(look([0.52, 1.52, -2], [0, 2, 3])))).toEqual([0.5, 1.5, -1.999]);
    const r = p.at(look([3, 1.2, 0.5], [0, 2, 3])); expect(where(r)).toEqual([2.999, 1.2, 0.5]);
    expect(new Vector3(0, 0, 1).transformDirection(r.matrix).x).toBeCloseTo(-1, 5); // into the room
  });
  it('hangs from the ceiling, which is no obstacle for the pointer', () => {
    const w = scene({ room: ROOM, ceiling: { boxes: [[6, 0.1, 4, 0, 2.5, 0]], tags: ['overhead'] }, lamp: { at: [0, 1.7, 0], boxes: [[0.3, 0.8, 0.3]], manifest: { placement: 'ceiling' } } });
    expect(where(new Placing(w, w.thing('lamp')).at(look([1, 0, 0.5])))).toEqual([1, 1.7, 0.5]);
  });
});
