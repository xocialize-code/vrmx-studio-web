// Whoever walks: any character's file, at her own height, with what she holds; and somebody in the scene for a picture. The bodies are made here from Spec, small and tall.
import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Scene, Vector3 } from 'three';
import { addItem, putOn, redrawAvatar } from '@vrmxa-core/closet/index.js';
import { buildGlb } from '@vrmxa-core/glb.js';
import { autoPlace, makeWearable, wearSpec } from '@vrmxa-core/item/index.js';
import { writeItem } from '@vrmxa-core/vrmxw.js';
import { newEdits } from '@vrmxa-core/edit/index.js';
import { createBundle, readBundle, setDocument, writeBundle } from '@vrmxa-core/vrmxa.js';
// @ts-ignore: a plain JavaScript build script
import { enginePath } from '../../hair/scripts/engine.mjs';
import { somebody } from '../src/scene/somebody.js';
import { startWalk } from '../src/scene/walk.js';
import { character, figure } from '../src/scene/who.js';
import { openWorld } from '../src/scene/world.js';

const at = (p) => fileURLToPath(new URL(p, import.meta.url)), bytes = (p) => new Uint8Array(readFileSync(p));
const SPEC = [process.env.VRMXA_SPEC_VRM, at('../../../../vrmx-specification/assets/spec/spec.vrm'), at('../../hair/public/models/spec.vrm')].find((p) => p && existsSync(p));
const starter = `${enginePath()}/content/starter/`;
/** @type {any} */ let kit, walker;
const spec = async () => bytes(/** @type {string} */ (SPEC)), room = () => openWorld(bytes(at('../../../../vrmx-specification/fixtures-vrmxs/scenes/small-room.vrmxs')), { stubTextures: true });
/** A character's file as the Avatar Editor writes it. */
async function made(body, { held = null, drawn = true, title = 'Isa' } = {}) { const b = createBundle({ avatar: await spec(), title }); setDocument(b, 'edits', { ...newEdits(), body }); if (held) await putOn(b, (await addItem(b, held)).id); if (drawn) await redrawAvatar(b, { spec: await spec() }); return writeBundle(b); }
/** A plain stick for her right hand. */
async function stick() {
  const h = 0.8, r = 0.01, P = Float32Array.from([-r, 0, -r, r, 0, -r, r, 0, r, -r, 0, r, -r, h, -r, r, h, -r, r, h, r, -r, h, r]), I = Uint32Array.from([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0]);
  const bin = new Uint8Array(P.byteLength + I.byteLength); bin.set(new Uint8Array(P.buffer)); bin.set(new Uint8Array(I.buffer), P.byteLength);
  const glb = buildGlb({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: P.byteLength }, { buffer: 0, byteOffset: P.byteLength, byteLength: I.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [-r, 0, -r], max: [r, h, r] }, { bufferView: 1, componentType: 5125, count: I.length, type: 'SCALAR' }] }, bin), hers = wearSpec(await spec());
  return writeItem((await makeWearable(glb, hers, { type: 'handR', name: 'Stick', meta: { authors: ['Test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' }, place: autoPlace(glb, 'handR', hers) })).item);
}
beforeAll(async () => {
  if (!SPEC) return; const doc = JSON.parse(readFileSync(`${starter}animations.json`, 'utf8'));
  kit = { motions: { doc, clips: new Map(doc.clips.map((c) => [c.sha256, bytes(`${starter}${c.file ?? c.path}`)])) }, stubTextures: true }; const b = createBundle({ avatar: await spec(), title: 'Spec' }); await redrawAvatar(b, { spec: await spec() }); walker = await writeBundle(b);
});
const run = (w, seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) { w.tree.step(); w.stepped(); w.present(); } }, tap = (w, code, after = 1) => { w.key(code, true); w.key(code, false); run(w, after); };
const heldSeen = (w) => { const l = []; w.she.vrm.scene.traverse((o) => { if (o.isMesh && w.worn.some((x) => x.id === o.userData?.vrmxaFit?.item)) l.push(o.visible); }); return l; };

describe.skipIf(!SPEC)('who walks', () => {
  it('is any of the figures, and the camera is at her height', async () => {
    const heights = []; for (const id of ['spec', 'spec-m']) { const p = await figure(id, { walker: async () => walker, spec }), w = await startWalk(await room(), { ...kit, body: p.bytes }); expect(p).toMatchObject({ id, kind: 'figure' }); expect(w.camera.props.rig.height).toBeCloseTo(w.head * 0.95, 5); heights.push(w.camera.props.rig.height); w.dispose(); }
    expect(heights[0]).toBeGreaterThan(1.2); expect(heights[1]).toBeGreaterThan(heights[0] + 0.05);
  }, 60000);
  it('is a character’s own file, whose look is drawn when it isn’t yet; and what is no character is told', async () => {
    const p = await character(await made({ height: 0.8 }, { drawn: false }), 'x.vrmxa', { spec }), b = await readBundle(p.bytes); expect(p).toMatchObject({ name: 'Isa', kind: 'own', id: b.manifest.id });
    const w = await startWalk(await room(), { ...kit, body: p.bytes }); run(w, 0.3); tap(w, 'KeyW', 0.1); expect(w.where().at[1]).toBeLessThan(0.05); w.dispose();
    const as = await made({}); expect((await character(as, 'y.vrmxa', { spec: async () => { throw new Error('not needed'); } })).bytes).toBe(as);
    await expect(character(new Uint8Array([1, 2, 3]), 'z.vrmxa', { spec })).rejects.toThrow(/z.vrmxa can’t be read as a character/);
  }, 60000);
  it('walks in the plain grey suit for as long as she has no clothes on', async () => {
    const p = await character(await made({}), 'x.vrmxa', { spec }), w = await startWalk(await room(), { ...kit, body: p.bytes, suit: p.suit }), suits = () => { const l = []; w.she.vrm.scene.traverse((o) => { if (o.name === 'suit') l.push(o); }); return l; };
    expect(p.suit).toBeTruthy(); expect(suits()).toHaveLength(1); expect(suits()[0].geometry.index.count).toBeGreaterThan(3000); w.dispose(); expect(suits()).toHaveLength(0);
  }, 60000);
  it('goes on from where the one before her stands, and finds open what that one opened', async () => {
    const world = await room(), a = await startWalk(world, { ...kit, body: walker }); a.she.placeAt(0.8, 0, 1.2, 0.6); run(a, 0.2); const door = a.tree.find('door'), was = door.current, other = 'open'; expect(was).toBe('locked'); door.enterState({ state: other }); run(a, 0.2);
    const b = await startWalk(world, { ...kit, body: await made({ height: 1 }), after: a }), p = b.where(); a.dispose(); expect(Math.hypot(p.at[0] - 0.8, p.at[2] - 1.2)).toBeLessThan(0.05); expect(p.yaw).toBeCloseTo(0.6, 1); expect(b.tree.find(door.id).current).toBe(other); expect(world.tree.find(door.id).current).toBe(was); b.dispose();
  }, 60000);
  it('holds what she came with, and puts it away while she sits', async () => {
    const w = await startWalk(await room(), { ...kit, body: await made({}, { held: await stick() }) }); expect(heldSeen(w).length).toBeGreaterThan(0); expect(heldSeen(w).every(Boolean)).toBe(true); const grips = w.she.grips.size, tags = [...w.she.equipped];
    w.she.sitOn(w.tree.find('stool-1'), 0); run(w, 1); expect(heldSeen(w).some(Boolean)).toBe(false); expect(w.she.grips.size).toBe(0); expect(w.worn.length).toBeGreaterThan(0); w.she.standUp(); run(w, 0.5); expect(heldSeen(w).every(Boolean)).toBe(true); expect(w.she.grips.size).toBe(grips); expect([...w.she.equipped]).toEqual(tags); w.dispose();
  }, 60000);
});

describe.skipIf(!SPEC)('somebody for a picture', () => {
  it('stands where she is asked to, looks where she is asked to, and is seen from in front', async () => {
    const world = await room(), all = JSON.stringify(world.doc), g = await somebody(world, { ...kit, body: walker, at: [1, 1.5], facing: new Vector3(1, 0, 0) }); expect(g.stands[0]).toBeCloseTo(1, 1); expect(g.stands[2]).toBeCloseTo(1.5, 1); expect(g.stands[1]).toBeLessThan(0.05); expect(g.within).toEqual([]);
    expect(g.look.from.x).toBeGreaterThan(g.look.to.x + 0.5); const scene = new Scene(); scene.add(g.object); g.dispose(); expect(scene.children).toEqual([]); expect(JSON.stringify(world.doc)).toBe(all);
  }, 60000);
  it('sits on a stool, and is told what she stands in', async () => {
    const world = await room(), g = await somebody(world, { ...kit, body: walker, sit: 'stool-1' }), stool = world.boxOf(world.thing('stool-1')), hips = g.object.getObjectByName ? hipsOf(g) : null; expect(hips.y).toBeGreaterThan(stool.max.y); expect(hips.y).toBeLessThan(stool.max.y + 0.2); expect(Math.hypot(hips.x - (stool.min.x + stool.max.x) / 2, hips.z - (stool.min.z + stool.max.z) / 2)).toBeLessThan(0.25); g.dispose();
    const c = stool.getCenter(new Vector3()), h = await somebody(world, { ...kit, body: walker, at: [c.x, c.z] }); expect(h.off).toBe(true); expect(h.stands[1]).toBeGreaterThan(0.4); h.dispose();   // the physics puts her on top of it
    const q = await somebody(world, { ...kit, body: walker, at: [-1, -3] }); expect(q.off).toBe(false); expect(q.within).toEqual(['Switch']); q.dispose();
  }, 60000);
});
const hipsOf = (g) => { let hips = null; g.object.traverse((o) => { if (!hips && /hips/i.test(o.name) && o.isBone) hips = o; }); return hips.getWorldPosition(new Vector3()); };
