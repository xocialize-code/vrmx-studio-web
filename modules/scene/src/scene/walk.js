// Somebody walks through the open scene (who.js says who), with the VRMX Engine's own physics. Walls stop her, doors open, seats can be
// sat on, and what can be taken can be put down again. Nothing here draws, so all of it runs in the tests as it does here.
//
//   startWalk(world, { body, suit, motions, after, place }) → Walk
//     key(code, down), look(x, y), zoom(by), release()     what the person does
//     describe()      what she could do now, whether she sits, and what she has: plain values, for the page
//     setEyes(on)     through her eyes, or from behind her;  putDown(id), toEntrance()
//     tree            the world she walks in, for the render host
//
// She walks in a copy of the scene, made from the file that is open already (its models and pictures are shared, not read
// twice). So the scene itself stays as it was, whatever she does, and is simply shown again when she has gone.
import { installAudio } from '@vrmxg/audio';
import { installCameras } from '@vrmxg/camera';
import { installCharacters } from '@vrmxg/character';
import { SceneTree } from '@vrmxg/core';
import { installInput, VirtualDevice } from '@vrmxg/input';
import { installInteraction } from '@vrmxg/interact';
import { installItems } from '@vrmxg/item';
import { installModels } from '@vrmxg/model';
import { installPhysics, loadRapier } from '@vrmxg/physics';
import { m0Registry } from '@vrmxg/registry/m0';
import { equippedState } from '@vrmxa-core/anim/motion.js';
import { itemTags } from '@vrmxa-core/closet/index.js';
import { resolveSlots } from '@vrmxa-core/anim/sets.js';
import { readBundle } from '@vrmxa-core/vrmxa.js';
import { readZip } from '@vrmxa-core/zip.js';
import { suitOf } from '@/stage/suit.js';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { eachSeen, SwitchedBy } from './world.js';
import { readable } from './words.js';

const WALKER = 'scene-page:walker', CAMERA = 'scene-page:camera', GROUND = 'scene-page:ground', BODY = 'scene-page:body.vrmxa';
/** What the engine reads a whole character with. */
const CORE = { equippedState, readBundle, readZip, resolveSlots };
/** Metres in a second. */
const SPEED = { walk: 1.4, run: 3.6 };
/** The camera behind her, metres: how far off at first, at the nearest and at the farthest. It looks at her a little under the joint of her head, so `height` is a share of how high that is: 1.26 m on Spec. */
const BEHIND = { distance: 3.3, near: 1.2, far: 6, height: 0.95 };
/** Nearer than this she would fill the picture, so she isn't drawn: her back is against a wall. */
const TOO_NEAR = 0.55;
/** How far before her a thing is put down, metres, and from how high the place for it is looked for. */
const REACH = 0.62, FROM = 1.45;

/** The keys, by what they do. The page says them (`WALK_KEYS`), and no other key is taken from it. */
const ACTIONS = {
  move_x: { type: 'axis', bindings: [{ key: 'KeyD', value: 1 }, { key: 'KeyA', value: -1 }] },
  move_y: { type: 'axis', bindings: [{ key: 'KeyW', value: 1 }, { key: 'KeyS', value: -1 }, { key: 'ArrowUp', value: 1 }, { key: 'ArrowDown', value: -1 }] },
  look_x: { type: 'axis', bindings: [{ mouse: 'dx', scale: 1 }, { key: 'ArrowRight', value: 0.03 }, { key: 'ArrowLeft', value: -0.03 }] },   // radians in a step
  look_y: { type: 'axis', bindings: [{ mouse: 'dy', scale: 1 }] },
  run: { type: 'button', bindings: [{ key: 'ShiftLeft' }, { key: 'ShiftRight' }] },
  jump: { type: 'button', bindings: [{ key: 'Space' }] },
  interact: { type: 'button', bindings: [{ key: 'KeyE' }] },
  interact_next: { type: 'button', bindings: [{ key: 'KeyQ' }] },
};
export const WALK_KEYS = new Set(Object.values(ACTIONS).flatMap((a) => a.bindings.map((/** @type {any} */ b) => b.key)).filter(Boolean));

/**
 * Put her into the open scene, at its entrance.
 * @param {import('./world.js').World} world
 * @param {{ body: Uint8Array, suit?: any, motions: { doc: any, clips: Map<string, Uint8Array> }, after?: Walk | null, place?: { at: Vector3, facing: Vector3 } | null, stubTextures?: boolean, mtoonMaterial?: any, output?: any }} o body: her whole file (.vrmxa), or a .vrm; suit: her skeleton, when she is to wear the plain grey suit; output: where the scene's sounds are heard (@vrmxg/audio), or null; motions: an animations document and its clips by their sha256, for whatever she has no clips of her own for;
 *   after: somebody who walks here now and whose place she takes: she stands where that one stands, and what that one opened stays open; place: where she begins instead of the entrance
 */
export async function startWalk(world, { body, suit = null, motions, after = null, place = null, stubTextures = false, mtoonMaterial = null, output = null }) {
  const rapier = await loadRapier(), from = world.tree;
  const tree = new SceneTree({ registry: m0Registry(), behaviours: new Map([['switchedBy', SwitchedBy]]), prefabs: from.prefabs });
  const input = installInput(tree, { actions: ACTIONS }), physics = installPhysics(tree, rapier);
  const resolve = () => { throw new Error('the walk reads no files: they are the open scene’s'); };
  const items = installItems(tree, { resolve, vrmxaCore: null, stubTextures }), models = installModels(tree, { resolve, prefabs: from.prefabs, stubTextures });
  for (const [mine, its] of [[items, world.items], [models, world.models]]) { mine.files = its.files; mine.refs = new Map(its.refs); }
  const characters = installCharacters(tree, { resolve: () => body, vrmxaCore: CORE, projectAnimations: { doc: withFreeFeet(motions.doc), clips: motions.clips }, stubTextures, mtoonMaterial });
  const { interact, inventory } = installInteraction(tree);
  installCameras(tree);
  const audio = installAudio(tree, { resolve: (/** @type {string} */ ref) => { const b = world.files.get(ref); if (!b) throw new Error(`the scene has no ${ref}`); return b; }, output });

  const doc = structuredClone(world.doc), start = placeFor(world), here = place ?? after?.place ?? start, low = world.box.min.y, middle = world.box.getCenter(new Vector3());
  // nobody else is there: a character of the scene's own is a bare place, as it is when one looks at the scene
  doc.nodes = doc.nodes.map((/** @type {any} */ n) => (n.type === 'Character' ? { id: n.id, type: 'Node3D', ...(n.parent === undefined ? {} : { parent: n.parent }), ...(n.transform ? { transform: n.transform } : {}) } : n));
  // everything is as it is now, not as the file has it: a door somebody opened stands open
  for (const n of doc.nodes) { const now = n.type === 'Item' ? (after?.tree.find(n.id) ?? from.find(n.id))?.current : null; if (now) n.props = { ...n.props, state: now }; }
  const yaw = Math.atan2(here.facing.x, here.facing.z), far = Math.max(60, world.box.getSize(new Vector3()).length() * 3);
  doc.assets = [...(doc.assets ?? []), { id: BODY, type: 'vrmxa', ref: BODY }];
  doc.nodes.push(
    { id: GROUND, type: 'Collider', transform: { p: [middle.x, low - 0.5, middle.z] }, props: { shape: 'box', size: [far * 4, 1, far * 4] } },   // under the lowest of it: whoever steps off the edge doesn't fall for ever
    { id: WALKER, type: 'Character', asset: BODY, transform: { p: here.at.toArray(), q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] }, behaviours: [{ use: 'player', walkSpeed: SPEED.walk, runSpeed: SPEED.run }] },
    { id: CAMERA, type: 'Camera', props: { player: 1, preset: 'follow', target: WALKER, focalLength: 18, near: 0.06, far, rig: { distance: BEHIND.distance, height: 1.26, side: 0, yaw: (yaw * 180) / Math.PI, pitch: 9 } } },
  );
  await characters.prepare({ ...doc, nodes: doc.nodes.filter((/** @type {any} */ n) => n.id === WALKER) });
  await audio.prepare(doc).catch((/** @type {any} */ e) => console.info('[scene] a sound:', e?.message ?? e));   // a scene without its sound can still be walked through
  const worn = characters.prepared.get(WALKER)?.worn ?? [];
  tree.instantiate(doc);
  return new Walk({ after, audio, world, tree, input, physics, interact, inventory, items, start, suit, worn });
}

/** Using and taking are done with the arms alone, so that whoever has opened a door can walk on: the whole motion takes 2.5 seconds. */
function withFreeFeet(doc) {
  const out = structuredClone(doc);
  for (const set of out.sets) if (set.default) for (const slot of ['use', 'take', 'equip']) for (const e of set.slots[slot] ?? []) e.mask ??= 'upperBody';
  return out;
}

/** Where she stands first and which way she looks: the scene's entrance, else before it on the near side, on whatever is there. */
function placeFor(world) {
  const at = world.entrance();
  if (at) { const facing = at.facing.clone().setY(0); return { at: at.at.clone(), facing: facing.lengthSq() < 1e-6 ? new Vector3(0, 0, -1) : facing.normalize() }; }
  const { min, max } = world.box;
  return { at: new Vector3((min.x + max.x) / 2, min.y, max.z + 1.2), facing: new Vector3(0, 0, -1) };
}

export class Walk {
  constructor({ after, audio, world, tree, input, physics, interact, inventory, items, start, suit, worn }) {
    this.audio = audio; this.world = world; this.tree = tree; this.input = input; this.physics = physics; this.interact = interact; this.inventory = inventory; this.items = items; this.start = start;
    this.she = tree.find(WALKER); this.camera = tree.find(CAMERA); this.camera.makeCurrent(); this.worn = worn; this.suit = suit ? suitOf(this.she.vrm, suit) : null;
    /** How high the joint of her head is as she stands, metres: the camera goes by it. */ this.head = this.she.capsuleHeight() - 0.15;
    this.camera.props.rig.height = BEHIND.height * this.head;
    this.device = input.addDevice(new VirtualDevice()); this.fresh = new Set(); this.late = new Set(); this.wanted = BEHIND.distance; this.said = new Set(); this.away = false;
    /** The same things as the scene's own, for the looks (stage/looks.js). */
    this.things = tree.all().filter((/** @type {any} */ n) => (n.type === 'Item' || n.type === 'Model') && n.model);
    for (const n of this.things) if (n.type === 'Model' && !n.assetBody) this.surface(n);
    // what stands in a placed scene isn't in the document's own list
    for (const n of this.things) { const now = (after?.tree.find(n.id) ?? world.tree.find(n.id))?.current; if (now && n.current !== now) this.quietly(() => { n.enterState({ state: now }); n.applyState(now, { instant: true }); }); }
    /** What she took, the last one first: { id, name, data (the node, to put it down again), ref, held: its picture in her hands or null }. @type {any[]} */
    this.has = [];
    const run = interact.run.bind(interact);
    interact.run = (/** @type {any} */ actor, /** @type {any} */ item, /** @type {string} */ verb) => {
      const data = { ...item.toData(), props: { ...item.props, ...(item.current ? { state: item.current } : {}) } }, done = run(actor, item, verb);
      if (done?.into === 'inventory') this.keep(item, data);
      return done;
    };
    tree.step();   // from her bind pose into standing, before anybody sees it
  }

  /** A model whose file says nothing of what it stops stops her with its own surface: somebody's room from another program. */
  surface(n) {
    const at = [], index = [], v = new Vector3(), inv = new Matrix4(), place = new Vector3(), turn = new Quaternion();
    n.object3d.updateWorldMatrix(true, true); n.object3d.matrixWorld.decompose(place, turn, v); inv.compose(place, turn, new Vector3(1, 1, 1)).invert();   // a body has a place and a turn, and no scale
    eachSeen(n.model, (/** @type {any} */ o) => {
      const p = o.geometry.attributes.position, i = o.geometry.index, first = at.length / 3, m = new Matrix4().multiplyMatrices(inv, o.matrixWorld);
      for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(m); at.push(v.x, v.y, v.z); }
      for (let k = 0; k < (i?.count ?? p.count); k++) index.push(first + (i ? i.getX(k) : k));
    });
    if (index.length < 3) return;
    const body = this.physics.addBody(n, { type: 'fixed' });
    this.physics.addCollider(n, n, body, { shape: 'trimesh', vertices: new Float32Array(at), indices: new Uint32Array(index) });
  }

  // ---- what the person does --------------------------------------------------------------------------------------------
  /** A key went down or up. A quick tap counts, though it is over before the next step. → whether it is one of hers */
  key(code, down) {
    if (!WALK_KEYS.has(code)) return false;
    if (down) { if (!this.device.keys.has(code)) this.fresh.add(code); this.late.delete(code); this.device.press(code); } else if (this.fresh.has(code)) this.late.add(code); else this.device.release(code);
    return true;
  }
  /** Every key is up: the window went away, or a menu came over it. */
  release() { for (const c of [...this.device.keys]) this.device.release(c); this.fresh.clear(); this.late.clear(); }
  /** Turn the view, radians to the right and down. */
  look(x, y) { this.device.moveMouse(x, y); }
  /** Nearer (below 0) or farther, as a share. Right up to her is through her eyes, and back out again. */
  zoom(by) {
    if (this.eyes) { if (by > 0) { this.setEyes(false); this.wanted = BEHIND.near; } } else if (by < 0 && this.wanted <= BEHIND.near) { this.setEyes(true); return; } else this.wanted = Math.min(BEHIND.far, Math.max(BEHIND.near, this.wanted * (1 + by)));
    this.camera.rig.distance = this.wanted;
  }
  get eyes() { return this.camera.preset === 'firstPerson'; }
  setEyes(on) { if (on === this.eyes) return; this.camera.setPreset({ preset: on ? 'firstPerson' : 'follow' }); this.camera.rig.distance = on ? null : this.wanted; this.camera.rig.pitch = on ? 0 : 0.16; }

  /** A step has read the keys: a tap that was over before it is let go now. */
  stepped() { for (const c of this.late) this.device.release(c); this.fresh.clear(); this.late.clear(); }
  /** What is shown of her, and what she carries where her hands are: for the picture only, after each step. */
  present() {
    const arm = this.camera.rig.arm;
    this.she.vrm.scene.visible = !this.eyes && (arm === null || arm > TOO_NEAR);
    this.tidy(); this.carry();
  }

  // ---- what she can do -------------------------------------------------------------------------------------------------
  /** The seat she is on: { item, vehicle } or null. */
  get seat() { const s = this.she.ctrl.seat, item = s ? this.tree.find(s.item) : null; return item ? { item, vehicle: /** @type {any} */ (item).manifest?.type === 'vehicle' } : null; }
  nameOf(id) { const n = this.world.thing(id); return n ? this.world.names.get(n) : readable(id); }
  describe() {
    const seat = this.seat, f = this.interact.prompts().find((/** @type {any} */ p) => p.actor === WALKER) ?? null, say = (/** @type {any} */ v) => (v.prompt && v.prompt !== v.verb ? v.prompt : readable(v.verb));
    const offer = seat ? { label: seat.vehicle ? 'Get out' : 'Stand up', of: this.nameOf(seat.item.id), more: [] } : f ? { label: say(f), of: this.nameOf(f.item), more: (f.more ?? []).map(say) } : null;
    return { offer, seated: seat ? this.nameOf(seat.item.id) : null, driving: !!seat?.vehicle, eyes: this.eyes, has: this.has.map(({ id, name }) => ({ id, name })) };
  }
  /** Where she is and which way she looks, for whoever asks from outside: the page's handle and the tests. */
  where() { const p = this.she.object3d.position; return { at: p.toArray().map((/** @type {number} */ v) => +v.toFixed(3)), yaw: +this.she.ctrl.yaw.toFixed(3) }; }

  /** The same for somebody who takes her place: on her feet, also when she sits. */
  get place() { if (this.she.ctrl.seat) this.she.standUp(); const yaw = this.she.ctrl.yaw; return { at: this.she.object3d.position.clone(), facing: new Vector3(Math.sin(yaw), 0, Math.cos(yaw)) }; }

  /** Back to where she came in. */
  toEntrance() {
    if (this.she.ctrl.seat) this.she.standUp();
    const { at, facing } = this.start, yaw = Math.atan2(facing.x, facing.z);
    this.she.placeAt(at.x, at.y, at.z, yaw); this.camera.rig.yaw = yaw; this.camera.rig.arm = null;
  }

  // ---- what she takes --------------------------------------------------------------------------------------------------
  keep(item, data) {
    const entry = this.inventory.list(WALKER).at(-1), carried = !!entry?.carry;
    // one pair of hands: what she carried before is still hers, but out of sight
    if (carried) { for (const h of this.has) h.held?.removeFromParent(); }
    let held = null;
    if (carried) {
      held = item.model;
      // a loose thing had moved in its own model; in her hands it is whole again, as in its file
      item.objects.forEach((/** @type {any} */ o, /** @type {number} */ i) => { const was = item.file.nodeObjects[i]; if (o && was) { o.position.copy(was.position); o.quaternion.copy(was.quaternion); } });
      this.she.object3d.add(held);
    }
    this.has.unshift({ id: item.id, name: this.nameOf(item.id), data, ref: item.file.ref, entry: entry?.id, scale: item.object3d.getWorldScale(new Vector3()), held });
    this.things = this.things.filter((n) => n !== item);
  }
  /** What she came with in her hand is put away while she sits or carries something of the scene, and her fingers let go of it: a staff would go through the table. */
  tidy() {
    const on = !!this.she.ctrl.seat || this.has.some((/** @type {any} */ h) => h.held?.parent); if (on === this.away) return; this.away = on;
    const inHand = (/** @type {any} */ w) => /^hand[RL]$/.test(w.manifest?.type), held = this.worn.filter(inHand); if (!held.length) return; const ids = new Set(held.map((/** @type {any} */ w) => w.id)), rest = this.worn.filter((/** @type {any} */ w) => !inHand(w));
    this.she.vrm.scene.traverse((/** @type {any} */ o) => { if (ids.has(o.userData?.vrmxaFit?.item)) o.visible = !on; });
    const tagsOf = (/** @type {any[]} */ l) => l.flatMap((w) => itemTags(w.manifest, w.state)), kept = new Set(tagsOf(rest)), its = tagsOf(held).filter((t) => !kept.has(t)), now = [...this.she.equipped].filter((t) => !its.includes(t));
    this.she.setWornItems(on ? rest : this.worn); this.she.setEquippedTags(on ? now : [...now, ...its]);
  }
  /** What she carries is between her hands, level, the way she faces. */
  carry() {
    const h = this.has.find((x) => x.held?.parent); if (!h) return;
    const bone = (/** @type {string} */ n) => this.she.vrm.humanoid?.getRawBoneNode(n)?.getWorldPosition(new Vector3()), a = bone('leftHand'), b = bone('rightHand'); if (!a || !b) return;
    this.she.object3d.updateWorldMatrix(true, false);
    h.held.position.copy(this.she.object3d.worldToLocal(a.add(b).multiplyScalar(0.5))); h.held.position.z += 0.1; h.held.quaternion.identity(); h.held.scale.copy(h.scale);
    h.held.visible = this.eyes || this.she.vrm.scene.visible;
  }
  /** Put it down before her, on whatever is there: a table, or the floor. → whether it was hers */
  putDown(id = this.has[0]?.id) {
    const i = this.has.findIndex((h) => h.id === id); if (i < 0) return false;
    const [h] = this.has.splice(i, 1), p = this.she.object3d.position, yaw = this.she.ctrl.yaw, way = [Math.sin(yaw), 0, Math.cos(yaw)], skip = { excludeBody: this.she.body };
    this.interact.release(WALKER, h.entry); h.held?.removeFromParent();
    const wall = this.physics.raycast([p.x, p.y + FROM, p.z], way, REACH + 0.15, skip), off = wall ? Math.max(0.1, wall.distance - 0.15) : REACH, x = p.x + way[0] * off, z = p.z + way[2] * off;
    const under = this.physics.raycast([x, p.y + FROM, z], [0, -1, 0], FROM + 2, skip), y = under ? under.point[1] : p.y;
    this.items.refs.set(h.id, h.ref);
    const { parent, ...data } = h.data, back = yaw + Math.PI;
    this.tree.add({ ...data, id: h.id, transform: { p: [x, y + 0.005, z], q: [0, Math.sin(back / 2), 0, Math.cos(back / 2)], s: h.scale.toArray() } });
    this.things.push(this.tree.find(h.id));
    return true;
  }

  /** A connection that a scene got wrong stops nothing else here, and is said once. */
  quietly(fn) { try { fn(); } catch (e) { const m = String(/** @type {any} */ (e)?.message ?? e); if (!this.said.has(m)) { this.said.add(m); console.info('[scene]', m); } } }

  /** She goes, and with her what only she used. The models and pictures of the scene stay: they are the open one's. */
  dispose() {
    this.release(); this.audio.dispose(); this.suit?.dispose();
    const gone = new Set();
    this.she.vrm.scene.traverse((/** @type {any} */ o) => {
      o.geometry?.dispose(); o.skeleton?.dispose?.();
      for (const m of [o.material].flat()) if (m && !gone.has(m)) { gone.add(m); for (const v of [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((/** @type {any} */ u) => u?.value)]) if (v?.isTexture && !gone.has(v)) { gone.add(v); v.dispose(); v.image?.close?.(); } m.dispose(); }
    });
    this.physics.world.free();
    this.has = []; this.things = [];
  }
}
