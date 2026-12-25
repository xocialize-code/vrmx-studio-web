// Scenes made of plain boxes, so that every place can be worked out by hand.
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { SceneTree } from '@vrmxg/core';
import { m0Registry } from '@vrmxg/registry/m0';
import { World } from '../src/scene/world.js';

const mat = new MeshStandardMaterial(), UP = new Vector3(0, 1, 0);
/** Things of boxes: { id: { at, turn, boxes: [[w, h, d, x, y, z]…], shapes } }; y is a box's underside, and each box is a collision shape as well; `drawn` are boxes that are none. */
export function scene(parts) {
  const tree = new SceneTree({ registry: m0Registry() });
  tree.instantiate({ format: 'vrmxs', version: 1, id: 't', nodes: Object.entries(parts).map(([id, p]) => ({ id, type: 'Node3D', ...(p.tags ? { tags: p.tags } : {}), transform: { p: p.at ?? [0, 0, 0], q: new Quaternion().setFromAxisAngle(UP, ((p.turn ?? 0) * Math.PI) / 180).toArray() } })) });
  for (const [id, p] of Object.entries(parts)) {
    const n = tree.find(id), by = new Map(); n.type = 'Model'; n.model = new Group(); n.manifest = p.manifest; n.object3d.add(n.model); n.part = (name) => by.get(name) ?? null;
    n.file = { plan: { colliders: (p.boxes).map(([w, h, d, x = 0, y = 0, z = 0], i) => { const o = new Object3D(); o.position.set(x, y + h / 2, z); n.object3d.add(o); by.set(`${i}`, o); return { name: `${i}`, sensor: false, shape: p.round ? { shape: 'cylinder', radius: w / 2, height: h } : { shape: 'box', size: [w, h, d] } }; }) } };
    for (const [w, h, d, x = 0, y = 0, z = 0] of [...p.boxes, ...(p.drawn ?? [])]) { const m = new Mesh(new BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); n.model.add(m); }
  }
  return new World({ doc: { nodes: [], assets: [] }, tree, items: null, models: null });
}
/** 5 by 4 metres inside, 2.5 high, with a doorway of 90 cm in the front and a window in the back from x 0.5 to 1.5, 1 to 2 m up. */
export const ROOM = { boxes: [[5.4, 0.1, 4.4, 0, -0.1, 0], [0.2, 2.5, 4, -2.6], [0.2, 2.5, 4, 2.6],
  [3, 2.5, 0.2, -1, 0, -2.1], [1, 1, 0.2, 1, 0, -2.1], [1, 0.5, 0.2, 1, 2, -2.1], [1, 2.5, 0.2, 2, 0, -2.1],
  [2.05, 2.5, 0.2, -1.475, 0, 2.1], [2.05, 2.5, 0.2, 1.475, 0, 2.1], [0.9, 0.4, 0.2, 0, 2.1, 2.1]] };
export const CEILING = { boxes: [[5.4, 0.1, 4.4, 0, 2.5, 0]], tags: ['overhead'] };
