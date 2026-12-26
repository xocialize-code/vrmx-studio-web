// Somebody in the scene for a picture (agent/agent.js): she stands somewhere in it or sits on something, as the VRMX Engine has her do it, and nothing of it stays. She is put there by a walk that nobody sees.
//   somebody(world, { body, suit, motions, at, facing, sit, seat }) → { object, look, stands, off, within, dispose() }
//     at: [x, z] on the floor or [x, y, z]; facing: a direction, a Vector3; sit: the id of what she sits on, seat: which of its seats, from 1. Without at and sit she is at the entrance
//     off: something was in the way, and she isn't where she was asked to be
//     object: she, to be put into whatever is drawn; look: { from, to } from where she is seen well; stands: where she is, [x, y, z]; within: names of what she stands in, for nothing keeps her out of a table that is there already
import { Vector3 } from 'three';
import { roomOf } from '../edit/room.js';
import { startWalk } from './walk.js';

/** Steps, 60 a second: until her hair and her clothes hang still, and at the most until she sits. */
const STILL = 60, SEATED = 300;
/** From which side one looks at her, radians from straight in front, the best first; from how far off at the most, and how near is too near. */
const SIDES = [0.4, -0.4, 0, 0.8, -0.8, 1.3, -1.3], AWAY = 2.7, NEAR = 1.6;

export async function somebody(world, { body, suit = null, motions, at = null, facing = null, sit = null, seat = 1, stubTextures = false, mtoonMaterial = null }) {
  const front = facing ? facing.clone().setY(0) : null, place = at ? { at: new Vector3(at[0], at.length === 3 ? at[1] : roomOf(world)?.floor ?? world.box.min.y, at.at(-1)), facing: front && front.lengthSq() > 1e-6 ? front.normalize() : new Vector3(0, 0, 1) } : null;
  const walk = await startWalk(world, { body, suit, motions, place, stubTextures, mtoonMaterial }), { she, tree, physics } = walk, step = (/** @type {number} */ n) => { for (let i = 0; i < n; i++) tree.step(); };
  try {
    if (sit) { const item = /** @type {any} */ (tree.find(sit)); if (!item?.seatPoints?.()[seat - 1]?.node) throw new Error('nobody can sit there'); she.sitOn(item, seat - 1); walk.tidy(); for (let i = 0; i < SEATED && she.graph.state !== 'sitIdle'; i++) tree.step(); }
    step(STILL); walk.present();
    const p = she.object3d.position, yaw = she.ctrl.yaw, { R, world: all } = physics.world, inside = new Set();
    if (!sit) all.intersectionsWithShape({ x: p.x, y: p.y + walk.head / 2 + 0.1, z: p.z }, { x: 0, y: 0, z: 0, w: 1 }, new R.Capsule(walk.head / 2 - 0.2, 0.14), (/** @type {any} */ c) => { const n = nodeOf(world, physics, c.handle); if (n) inside.add(world.names.get(n)); return true; }, R.QueryFilterFlags.EXCLUDE_SENSORS);
    she.object3d.updateWorldMatrix(true, true); const head = she.vrm.humanoid.getRawBoneNode('head').getWorldPosition(new Vector3());
    return { object: she.object3d, look: seen(walk, head, yaw), stands: p.toArray(), off: !!place && (Math.hypot(p.x - place.at.x, p.z - place.at.z) > 0.15 || Math.abs(p.y - place.at.y) > 0.1), within: [...inside], dispose: () => { she.object3d.removeFromParent(); walk.dispose(); } };
  } catch (e) { walk.dispose(); throw e; }
}

/** Whose collision shape it is, as the scene knows it: a part of a thing is that thing. */
function nodeOf(world, physics, /** @type {number} */ handle) { let n = physics.colliders.get(handle)?.owner; for (; n; n = n.parent) { const t = world.thing(n.id); if (t) return t; } return null; }

/** From in front of her and a little to the side, where nothing stands between. What would be in the way is found by the collision shapes, at her face and at her knees. */
function seen(walk, head, yaw) {
  const { physics, she } = walk, low = she.object3d.position.y, to = new Vector3(head.x, low + (head.y - low) * 0.58, head.z), skip = { excludeBody: she.body };
  const free = (/** @type {number} */ side) => { const way = [Math.sin(yaw + side), 0, Math.cos(yaw + side)]; return Math.min(...[head.y, low + (head.y - low) * 0.4].map((y) => physics.raycast([head.x + way[0] * 0.3, y, head.z + way[2] * 0.3], way, AWAY, skip)?.distance ?? AWAY)) + 0.15; };
  let best = SIDES[0], far = 0; for (const s of SIDES) { const f = Math.min(AWAY, free(s)); if (f > far + 0.05) { best = s; far = f; } if (far >= AWAY) break; }
  far = Math.max(NEAR, far); return { from: new Vector3(head.x + Math.sin(yaw + best) * far, low + (head.y - low) * 0.9, head.z + Math.cos(yaw + best) * far), to };
}
