import { describe, it, expect } from 'vitest';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { EYES, poseOf, poseOfThing, standOff, viewList } from '../src/stage/views.js';

const box = new Box3(new Vector3(-6, 0, -7), new Vector3(6, 3, 9));
const world = (entrance = null, cameras = {}) => ({ box, entrance: () => entrance, tree: { find: (id) => cameras[id] ?? null } });
/** Whether all of a box is in the frame, and how much of the frame it fills. */
function inFrame(pose, aspect, of = box) {
  const c = new PerspectiveCamera(pose.fov, aspect, 0.01, 1000); c.position.copy(pose.position); c.quaternion.copy(pose.quaternion); c.updateMatrixWorld(true);
  let most = 0; for (let i = 0; i < 8; i++) { const p = new Vector3(i & 1 ? of.max.x : of.min.x, i & 2 ? of.max.y : of.min.y, i & 4 ? of.max.z : of.min.z).project(c); most = Math.max(most, Math.abs(p.x), Math.abs(p.y)); if (p.z > 1) most = Infinity; }
  return most;
}

describe('the views of a scene', () => {
  it('have all of it in the frame from outside and from above, whatever the window’s shape', () => {
    for (const aspect of [0.6, 1, 1.8, 2.6]) for (const id of ['outside', 'above']) { const most = inFrame(poseOf(world(), id, aspect), aspect); expect(most).toBeLessThanOrEqual(1); expect(most).toBeGreaterThan(0.9); }
    expect(standOff(box, [0, 0, 1], 40, 1)).toBeGreaterThan(9);
  });
  it('stand at the entrance at eye height and look in', () => {
    const p = poseOf(world({ at: new Vector3(0, 0.2, 8), facing: new Vector3(0, 0, -1) }), 'entrance', 1.6);
    expect(p.position.toArray()).toEqual([0, 0.2 + EYES, 8]);
    expect(new Vector3(0, 0, -1).applyQuaternion(p.quaternion).z).toBeCloseTo(-1);
    expect(p.target).toBe(null);
    expect(poseOf(world(), 'entrance', 1.6).position.toArray()).toEqual([0, EYES, 1]); // no entrance: the middle of the floor
  });
  it('take the lens of a camera of the scene, and know no other', () => {
    const camera = { type: 'Camera', props: { focalLength: 18 }, object3d: new PerspectiveCamera() }; camera.object3d.position.set(1, 2, 3);
    const p = poseOf(world(null, { a: camera }), 'camera:a', 1.6);
    expect(p.position.toArray()).toEqual([1, 2, 3]);
    expect(p.fov).toBeGreaterThan(40); expect(p.fov).toBeLessThan(60);
    expect(poseOf(world(), 'camera:b', 1.6)).toBe(null);
    expect(viewList([{ id: 'a', name: 'The room' }]).map((v) => v.id)).toEqual(['outside', 'above', 'entrance', 'camera:a']);
  });
  it('come close to a thing from the side one is on', () => {
    const chair = new Box3(new Vector3(2, 0, 2), new Vector3(2.5, 0.9, 2.5)), p = poseOfThing(chair, new Vector3(2.2, 1.6, 8), 62, 1.6);
    expect(p.position.z).toBeGreaterThan(2.5); expect(p.position.y).toBeGreaterThan(0.45);
    const most = inFrame(p, 1.6, chair); expect(most).toBeLessThan(0.95); expect(most).toBeGreaterThan(0.4);
  });
});
