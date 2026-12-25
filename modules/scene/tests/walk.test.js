// Somebody walks through a scene, with the engine's own physics and no picture: the specification's sample room, and the
// engine's free motions. The body is any VRM (Spec); she is made in modules/scene/scripts/walker.mjs with her clothes.
import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// @ts-ignore: a plain JavaScript build script
import { enginePath } from '../../hair/scripts/engine.mjs';
import { openWorld } from '../src/scene/world.js';
import { startWalk, WALK_KEYS } from '../src/scene/walk.js';

const at = (p) => fileURLToPath(new URL(p, import.meta.url)), bytes = (p) => new Uint8Array(readFileSync(p));
const SPEC = [process.env.VRMXA_SPEC_VRM, at('../../../../vrmx-specification/assets/spec/spec.vrm'), at('../../hair/public/models/spec.vrm')].find((p) => p && existsSync(p));
const starter = `${enginePath()}/content/starter/`;
/** @type {any} */ let kit;
beforeAll(() => {
  if (!SPEC) return;
  const doc = JSON.parse(readFileSync(`${starter}animations.json`, 'utf8'));
  kit = { body: bytes(SPEC), motions: { doc, clips: new Map(doc.clips.map((c) => [c.sha256, bytes(`${starter}${c.file ?? c.path}`)])) }, stubTextures: true };
});
const room = (name = 'scenes/small-room.vrmxs') => openWorld(bytes(at(`../../../../vrmx-specification/fixtures-vrmxs/${name}`)), { stubTextures: true });
/** Time goes on, as the page has it go on. */
const run = (w, seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) { w.tree.step(); w.stepped(); w.present(); } };
const hold = (w, code, seconds) => { w.key(code, true); run(w, seconds); w.key(code, false); run(w, 0.1); };
const tap = (w, code, after = 1.5) => { w.key(code, true); w.key(code, false); run(w, after); };
/** Put her somewhere, looking at a place. */
const stand = (w, [x, z], [tx, tz]) => { const yaw = Math.atan2(tx - x, tz - z); w.she.placeAt(x, w.she.object3d.position.y, z, yaw); w.camera.rig.yaw = yaw; run(w, 0.3); };
const states = (world) => JSON.stringify(world.things.map((n) => [n.id, n.current, n.object3d.matrixWorld.elements]));

describe.skipIf(!SPEC)('walking through a scene', () => {
  it('begins at the entrance, looking in', async () => {
    const w = await startWalk(await room(), kit), { at: [x, y, z], yaw } = w.where();
    for (const [v, to] of [[x, 0], [y, 0], [z, 3]]) expect(v).toBeCloseTo(to, 1);
    expect(Math.abs(yaw)).toBeCloseTo(Math.PI, 2);
    expect(w.camera.object3d.position.z).toBeGreaterThan(4.5); // behind her
    expect(w.describe()).toMatchObject({ seated: null, eyes: false, has: [] });
    w.dispose();
  });
  it('goes ahead with W, turns with the view, and stops where the key is let go', async () => {
    const w = await startWalk(await room(), kit);
    hold(w, 'KeyW', 0.6);
    const a = w.where().at; expect(a[2]).toBeLessThan(2.6); expect(Math.abs(a[0])).toBeLessThan(0.05);
    run(w, 1); const b = w.where().at; expect(Math.abs(b[2] - a[2])).toBeLessThan(0.15);
    w.look(Math.PI / 2, 0); run(w, 0.1); hold(w, 'KeyW', 0.5);
    expect(w.where().at[0]).toBeGreaterThan(b[0] + 0.3); // a turn to the right, coming in along -Z, is +X
    w.dispose();
  });
  it('takes no other key', () => { expect([...WALK_KEYS].sort()).toEqual(['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyA', 'KeyD', 'KeyE', 'KeyQ', 'KeyS', 'KeyW', 'ShiftLeft', 'ShiftRight', 'Space']); });
  it('sits down on a stool and gets up again', async () => {
    const w = await startWalk(await room(), kit);
    stand(w, [1, -0.75], [1, 0]);
    expect(w.describe().offer).toMatchObject({ of: 'Stool 1' });
    tap(w, 'KeyE', 3);
    expect(w.describe()).toMatchObject({ seated: 'Stool 1', offer: { label: 'Stand up' } });
    tap(w, 'KeyE', 3);
    expect(w.describe().seated).toBe(null);
    expect(w.where().at[1]).toBeLessThan(0.05); // on the floor, not on the stool
    w.dispose();
  });
  it('uses a switch, and the door it is connected to opens', async () => {
    const world = await room(), w = await startWalk(world, kit), before = states(world);
    stand(w, [-1, -2.2], [-1, -3]);
    expect(w.describe().offer?.of).toBe('Switch');
    expect(w.tree.find('door').current).toBe('locked');
    tap(w, 'KeyE');
    expect(w.tree.find('door').current).toBe('open');
    expect(states(world)).toBe(before); // the scene somebody opened knows nothing of it
    w.dispose();
    expect(world.use('switch')).toBe(true); // and still works
  });
  it('finds the scene as it stands, not as its file has it', async () => {
    const world = await room(); world.use('switch'); for (let t = 0; t < 3; t += 1 / 60) world.step(1 / 60 + 1e-9);
    const w = await startWalk(world, kit); expect(w.tree.find('door').current).toBe('open'); w.dispose();
  });
  it('takes a thing, says that she has it, and puts it down before her', async () => {
    const w = await startWalk(await room(), kit), was = w.tree.find('sword').object3d.position.clone();
    stand(w, [was.x, was.z + 0.6], [was.x, was.z]);
    expect(w.describe().offer).toMatchObject({ label: expect.stringMatching(/^Take/), of: 'Sword' });
    tap(w, 'KeyE');
    expect(w.tree.find('sword')).toBeFalsy();
    expect(w.describe().has).toEqual([{ id: 'sword', name: 'Sword' }]);
    stand(w, [1.5, 2.5], [1.5, 3.5]);
    expect(w.putDown('sword')).toBe(true); run(w, 1);
    const p = w.tree.find('sword').object3d.position;
    expect(w.describe().has).toEqual([]);
    expect(p.x).toBeCloseTo(1.5, 1); expect(p.z).toBeGreaterThan(2.9); expect(p.y).toBeLessThan(0.1);
    expect(w.describe().offer?.of).toBe('Sword'); // and can be taken again
    expect(w.putDown('sword')).toBe(false);
    w.dispose();
  });
  it('looks through her eyes and back, and zooms between the two', async () => {
    const w = await startWalk(await room(), kit);
    w.zoom(-0.3); run(w, 0.1); expect(w.eyes).toBe(false);
    for (let i = 0; i < 6; i++) w.zoom(-0.3); run(w, 0.1);
    expect(w.eyes).toBe(true); expect(w.she.vrm.scene.visible).toBe(false);
    w.zoom(0.2); run(w, 0.5); expect(w.eyes).toBe(false); expect(w.she.vrm.scene.visible).toBe(true);
    w.setEyes(true); run(w, 0.1); const eye = w.camera.object3d.position; expect(eye.y).toBeGreaterThan(1.2); expect(eye.y).toBeLessThan(1.7);
    w.dispose();
  });
  it('stands before a scene that has no entrance, on the ground', async () => {
    const world = await room('scenes/two-pairs.vrmxs'), w = await startWalk(world, kit); run(w, 1);
    const [x, y, z] = w.where().at;
    expect(z).toBeGreaterThan(world.box.max.z + 1); expect(x).toBeCloseTo((world.box.min.x + world.box.max.x) / 2, 1); expect(Math.abs(y)).toBeLessThan(0.05);
    hold(w, 'KeyS', 2); expect(w.where().at[1]).toBeGreaterThan(-0.05); // and there is ground beyond it
    w.dispose();
  });
  it('meets a model that says nothing of what it stops by its own surface, as large as the scene has it', async () => {
    const world = await room(), box = world.boxOf(world.thing('walls')), w = await startWalk(world, kit); // a low plinth, stretched to four times its width
    expect(w.tree.find('walls').assetBody).toBe(undefined);
    expect(w.physics.raycast([0, 0.1, 3], [0, 0, -1], 5, { excludeBody: w.she.body })).toMatchObject({ node: 'walls', distance: expect.closeTo(3 - box.max.z, 3) });
    hold(w, 'KeyW', 2.1); expect(w.where().at[1]).toBeGreaterThan(0.2); // she steps up onto it
    w.dispose();
  });
  it('carries on when a connection of the scene is wrong', async () => {
    const world = await room(); world.doc.connections[0].call = 'sing';
    const w = await startWalk(world, kit); stand(w, [-1, -2.2], [-1, -3]);
    tap(w, 'KeyE', 0.2);
    hold(w, 'KeyS', 0.5); expect(w.where().at[2]).toBeGreaterThan(-2); // and at once: her arm is still at the switch
    w.dispose();
  });
  it('comes back to the entrance, also from a seat', async () => {
    const w = await startWalk(await room(), kit);
    stand(w, [1, -0.75], [1, 0]); tap(w, 'KeyE', 3); expect(w.describe().seated).toBe('Stool 1');
    w.toEntrance(); run(w, 1);
    expect(w.describe().seated).toBe(null); expect(w.where().at[2]).toBeCloseTo(3, 1);
    w.dispose();
  });
});
