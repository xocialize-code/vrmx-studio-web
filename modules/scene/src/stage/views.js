// Where the camera stands for each view of a scene, with no renderer, so it can be tested.
//   outside, above   the whole scene in the frame, turned round its middle
//   entrance         where somebody comes in, at eye height; without one, in the middle of the floor
//   camera:<id>      a view the scene brings (its Camera nodes), with that camera's own lens
import { Euler, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { verticalFov } from '@vrmxg/camera';

/** How high somebody's eyes are, metres. */
export const EYES = 1.6;
/** Degrees up and down: seen from outside, and by somebody who stands in the room. */
export const FOV = { outside: 32, inside: 62 };
export const DIRECTIONS = { outside: [0.62, 0.78, 1], above: [0, 1, 0.0001] };

/** The scene's views as a list for the page. @param {{ id: string, name: string }[]} cameras @param {boolean} [entrance] whether it says where one comes in */
export const viewList = (cameras, entrance = true) => [{ id: 'outside', name: 'Outside' }, { id: 'above', name: 'Above' }, { id: 'entrance', name: entrance ? 'Entrance' : 'Inside' }, ...cameras.map((c) => ({ id: `camera:${c.id}`, name: c.name }))];

/** How far the camera stands off for a box to be just in the frame, looking along -direction at its middle. @param {import('three').Box3} box */
export function standOff(box, direction, fov, aspect, margin = 1.04) {
  const d = new Vector3(...direction).normalize(), middle = box.getCenter(new Vector3()), look = new Matrix4().lookAt(d, new Vector3(), Math.abs(d.y) > 0.999 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0));
  const right = new Vector3().setFromMatrixColumn(look, 0), up = new Vector3().setFromMatrixColumn(look, 1), tall = Math.tan((fov * Math.PI) / 360), wide = tall * aspect, p = new Vector3();
  let far = 0;
  for (let i = 0; i < 8; i++) {
    p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(middle);
    far = Math.max(far, p.dot(d) + (Math.max(Math.abs(p.dot(right)) / wide, Math.abs(p.dot(up)) / tall)) * margin);
  }
  return far;
}

/**
 * A view of a scene: { position, quaternion, fov, target } — `target` is what the camera turns round, or null where it looks round from where it stands.
 * @param {any} world the scene (scene/world.js) @param {string} id @param {number} aspect
 */
export function poseOf(world, id, aspect) {
  if (DIRECTIONS[id]) {
    const target = world.box.getCenter(new Vector3()), d = new Vector3(...DIRECTIONS[id]).normalize(), far = standOff(world.box, DIRECTIONS[id], FOV.outside, aspect);
    const position = target.clone().addScaledVector(d, far);
    return { position, quaternion: facing(position, target), fov: FOV.outside, target };
  }
  if (id === 'entrance') {
    const at = world.entrance(), position = at ? at.at.clone() : new Vector3(world.box.min.x + world.box.max.x, 0, world.box.min.z + world.box.max.z).multiplyScalar(0.5);
    const way = at ? at.facing.clone().setY(0) : new Vector3(0, 0, -1);
    if (way.lengthSq() < 1e-6) way.set(0, 0, -1);
    position.y += EYES;
    return { position, quaternion: facing(position, position.clone().add(way)), fov: FOV.inside, target: null };
  }
  const node = id.startsWith('camera:') ? world.tree.find(id.slice(7)) : null;
  if (!node || node.type !== 'Camera') return null;
  node.object3d.updateWorldMatrix(true, false);
  const position = new Vector3(), quaternion = new Quaternion(); node.object3d.matrixWorld.decompose(position, quaternion, new Vector3());
  return { position, quaternion, fov: lensOf(node.props, aspect), target: null };
}
/** A Camera node's angle up and down in a frame of this shape. */
export const lensOf = (props, aspect) => Math.min(100, verticalFov(props.focalLength ?? 35, props.sensor ?? 'super35', aspect, props.gateFit ?? 'fill'));

/** Close to one thing: from the side the camera is on now, a little from above, with room round it. */
export function poseOfThing(box, from, fov, aspect) {
  const target = box.getCenter(new Vector3()), way = from.clone().sub(target).setY(0);
  if (way.lengthSq() < 1e-6) way.set(0.4, 0, 1);
  way.normalize().setY(0.45);
  const far = Math.max(0.35, standOff(box, way.toArray(), fov, aspect, 1.5)), position = target.clone().addScaledVector(way.normalize(), far);
  return { position, quaternion: facing(position, target), fov, target };
}

const probe = new PerspectiveCamera();
function facing(position, target) { probe.position.copy(position); probe.up.set(0, 1, 0); if (Math.hypot(position.x - target.x, position.z - target.z) < 1e-3 * Math.abs(position.y - target.y)) probe.up.set(0, 0, -1); probe.lookAt(target); return probe.quaternion.clone(); }

/** Which way a camera looks, as turns to the side and up. @returns {{ yaw: number, pitch: number }} */
export function turnsOf(quaternion) { const e = new Euler().setFromQuaternion(quaternion, 'YXZ'); return { yaw: e.y, pitch: e.x }; }
