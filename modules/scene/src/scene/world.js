// A scene as the VRMX Engine has it, without a picture of it: the file read and held to its own list, its things placed,
// their states and connections working. No page and no graphics card, so all of it runs in the tests as it does here.
//
//   openWorld(bytes) → World     what's in it (`describe`), its things (`things`), what each offers now (`uses`), and the
//                                moves of doors and lids (`step`)
//   worldOf({ doc, files, prefabs }) → World     the same for a scene that isn't a file yet
//
// The document it is opened from can be changed (edit/furnish.js); `follow` in follow.js brings what is live in line with it.
//
// There is no physics yet, so nobody walks in it and nothing falls (docs/scene/HOST.md): what a character would do with a
// thing, `use` does, and the scene's connections follow as in a game.
import { Behaviour, SceneTree } from '@vrmxg/core';
import { installItems } from '@vrmxg/item';
import { installModels } from '@vrmxg/model';
import { m0Registry } from '@vrmxg/registry/m0';
import { openScene } from '@vrmxg/scene/container';
import { readZip } from '@vrmxa-core/zip.js';
import { sha256 } from '@vrmxa-core/hash.js';
import { Box3, Matrix4, Vector3 } from 'three';
import { halve, picturesOf } from '../stage/pictures.js';
import { Joints } from './joints.js';
import { notShown, readable } from './words.js';

const STEP = 1 / 60;
/** How the engine draws a scene that names no surroundings; the live tree gets a node for them, so the look can change them. */
export const SURROUNDINGS = 'scene-page:surroundings';

/** `switchedBy` (the engine's own list of behaviours names it): shown while an item is in a state, such as a lamp's light with its switch. */
export class SwitchedBy extends Behaviour {
  ready() {
    const item = /** @type {any} */ (this.node.tree.find(this.params.item)), to = (/** @type {any} */ s) => { this.node.object3d.visible = s === (this.params.state ?? 'on'); };
    if (!item) return;
    to(item.current);
    item.on('stateChanged', (/** @type {any} */ e) => to(e.to));
  }
}

/**
 * Open a scene's file.
 * @param {Uint8Array} bytes
 * @param {{ stubTextures?: boolean, half?: boolean, onStep?: (what: string) => void }} [o] stubTextures: leave the pictures out, for tests; half: show them half as wide, where memory is short (stage/pictures.js)
 */
export async function openWorld(bytes, { stubTextures = false, half = false, onStep = () => {} } = {}) {
  onStep('Checking the file…');
  return worldOf(await openScene(bytes, { readZip, sha256 }), { stubTextures, half, onStep });
}

/**
 * A scene from its parts: its document, the files it uses by the names the document gives them, and the scenes placed in it.
 * @param {{ doc: any, files: Map<string, Uint8Array>, prefabs?: Map<string, any> }} parts
 * @param {{ stubTextures?: boolean, half?: boolean, onStep?: (what: string) => void }} [o]
 */
export async function worldOf({ doc, files, prefabs = new Map() }, { stubTextures = false, half = false, onStep = () => {} } = {}) {
  const core = { readZip, sha256 }, resolve = (/** @type {string} */ ref) => { const data = files.get(ref); if (!data) throw new Error(`${ref} isn't in the scene`); return data; };
  const tree = new SceneTree({ registry: m0Registry(), behaviours: new Map([['switchedBy', SwitchedBy]]), prefabs });
  // whose file it was, when one can't be read: a scene has many
  const named = new Map((doc.assets ?? []).map((/** @type {any} */ a) => [a.ref, doc.nodes.find((/** @type {any} */ n) => n.asset === a.id)]));
  const items = installItems(tree, { resolve, vrmxaCore: core, stubTextures }), models = installModels(tree, { resolve, prefabs, stubTextures });
  const load = items.load.bind(items);
  items.load = async (/** @type {string} */ ref) => { try { return await load(ref); } catch (e) { const n = named.get(ref); if (n) /** @type {any} */ (e).where = n.name ?? readable(n.id); throw e; } };
  // also what is added later comes this way (edit/furnish.js, `take`)
  if (half) for (const lib of /** @type {any[]} */ ([items, models])) { const read = lib.prepareNode.bind(lib); lib.prepareNode = async (/** @type {string} */ id, /** @type {string} */ ref) => { const had = lib.files.has(ref); await read(id, ref); if (!had) await halve(picturesOf([lib.files.get(ref)?.scene])); }; }
  onStep('Reading its models…');
  await Promise.all([items.prepare(doc), models.prepare(doc)]);
  onStep('Setting it up…');
  try { tree.instantiate(doc); if (!tree.all().some((n) => n.type === 'Environment')) tree.add({ id: SURROUNDINGS, type: 'Environment' }); } catch (e) { freeFiles(items, models); throw e; }
  return new World({ doc, tree, items, models, files, prefabs });
}

export class World {
  constructor({ doc, tree, items, models, files = new Map(), prefabs = new Map() }) {
    this.doc = doc; this.tree = tree; this.items = items; this.models = models; this.files = files; this.prefabs = prefabs;
    this.left = 0;
    /** The moving parts of each thing that has some. */ this.joints = new Map();
    this.refresh();
  }

  /** What stands in it, counted and named anew: after something came or went. */
  refresh() {
    const { tree } = this;
    tree.root.object3d.updateMatrixWorld(true);
    /** The things in it, in the scene's order: everything with a shape. */
    this.things = tree.all().filter((/** @type {any} */ n) => (n.type === 'Item' || n.type === 'Model') && n.model);
    const own = (/** @type {any} */ n) => (n.name && n.name !== n.id ? String(n.name) : readable(n.id)), many = new Map(), nth = new Map();
    for (const n of this.things) many.set(own(n), (many.get(own(n)) ?? 0) + 1);
    /** What each is called here: of eight chairs that are all called Chair, the third is Chair 3. */
    this.names = new Map(this.things.map((/** @type {any} */ n) => { const w = own(n); if (many.get(w) === 1) return [n, w]; nth.set(w, (nth.get(w) ?? 0) + 1); return [n, `${w} ${nth.get(w)}`]; }));
    this.byObject = new Map(this.things.map((/** @type {any} */ n) => [n.object3d, n]));
    const joints = new Map();
    for (const n of this.things) if (n.manifest?.joints?.length) joints.set(n, this.joints.get(n) ?? new Joints(n));
    this.joints = joints;
    this.triangles = 0;
    for (const n of this.things) n.model.traverse((/** @type {any} */ o) => { if (o.isMesh && !o.userData.aid) this.triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; });
    this.measure();
  }
  /** The room it takes, in the world. */
  measure() {
    const all = new Box3(); for (const n of this.things) all.union(this.boxOf(n));
    if (all.isEmpty()) all.set(new Vector3(-2, 0, -2), new Vector3(2, 2, 2));
    this.box = all;
  }

  thing(id) { const n = this.tree.find(id); return n && this.byObject.has(n.object3d) ? n : null; }
  /** What has a place in it and no shape: its lamps' light, and the way in. */
  points() { return this.tree.all().filter((/** @type {any} */ n) => !n.inner && (n.type === 'PointLight' || n.type === 'SpotLight' || (n.type === 'Marker' && n.props.purpose === 'spawn'))); }
  point(id) { return this.points().find((/** @type {any} */ n) => n.id === id) ?? null; }
  /** The thing a part of a model belongs to. @param {any} object */
  thingAt(object) { for (let o = object; o; o = o.parent) { const n = this.byObject.get(o); if (n) return n; } return null; }

  /** The room a thing takes in the world, as it is now, without what stands on it as a thing of its own. */
  boxOf(node) { const b = new Box3(); node.object3d.updateWorldMatrix(true, true); if (!node.model) return b.setFromCenterAndSize(new Vector3().setFromMatrixPosition(node.object3d.matrixWorld), new Vector3(...(node.type === 'Marker' ? [0.7, 0.05, 0.9] : [0.2, 0.2, 0.2]))); eachSeen(node.model, (o) => b.expandByObject(o, true)); return b; }
  /** Its own width, height and depth, as it lies in its file: a chair turned by 30 degrees is no wider. @returns {number[]} */
  sizeOf(node) {
    const b = this.ownBox(node);
    if (b.isEmpty()) return [0, 0, 0];
    const s = node.object3d.getWorldScale(new Vector3());
    return b.getSize(new Vector3()).multiply(s).toArray().map((v) => +v.toFixed(4));
  }

  /** The room it takes in its own frame, before the scene scales it. @returns {Box3} */
  ownBox(node) {
    const b = new Box3(), one = new Box3(), m = new Matrix4(); if (!node.model) return b;
    node.object3d.updateWorldMatrix(true, true);
    const inv = new Matrix4().copy(node.object3d.matrixWorld).invert();
    eachSeen(node.model, (o) => { o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); b.union(one.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))); });
    return b;
  }

  /** What the page shows of the scene: plain values only. */
  describe() {
    const { doc } = this, meta = doc.meta ?? {}, all = this.tree.all(), size = this.box.getSize(new Vector3()).toArray().map((v) => +v.toFixed(2));
    return {
      id: doc.id, name: doc.name ?? '', revision: doc.revision ?? 1, authors: [meta.authors ?? []].flat().map(String), licenseUrl: meta.licenseUrl ?? '', about: typeof meta.description === 'string' ? meta.description : '',
      size, triangles: Math.round(this.triangles), things: this.things.map((n) => this.outline(n)), points: this.points().map((n) => this.spot(n)), views: this.views(), entrance: this.entrance() !== null,
      notShown: notShown(all.filter((n) => n.id !== SURROUNDINGS).map((n) => n.type), (t) => !!this.tree.registry.get(t)),
    };
  }
  outline(n) { return { id: n.id, name: this.names.get(n), kind: n.type === 'Item' ? 'item' : 'model', of: String(n.manifest?.name ?? ''), states: (n.states ?? []).map((s) => s.name), state: n.current ?? null }; }

  spot(n) { return { id: n.id, name: n.name && n.name !== n.id ? String(n.name) : readable(n.id), kind: n.type === 'Marker' ? 'entrance' : 'light', of: '', states: [], state: null }; }
  /** Where something is in the world: its place in metres and its turn about the upright in degrees. */
  whereIs(n) { n.object3d.updateWorldMatrix(true, false); const e = n.object3d.matrixWorld.elements; return { at: [e[12], e[13], e[14]].map((v) => +v.toFixed(3) + 0), turn: turnOf(n.object3d.matrixWorld) }; }

  /** One thing, closer: what it is, where, how large, whose, and what one can do with it now. */
  about(id) {
    const n = this.thing(id), p = n ? null : this.point(id); if (p) return { ...this.spot(p), ...this.whereIs(p), size: null, authors: [], licenseUrl: '', uses: [], props: structuredClone(p.dayProps ?? p.props) };
    if (!n) return null;
    const meta = n.manifest?.meta ?? {};
    return { ...this.outline(n), ...this.whereIs(n), inner: !!n.inner, size: this.sizeOf(n), authors: [meta.authors ?? []].flat().map(String), licenseUrl: meta.licenseUrl ?? '', uses: this.uses(n) };
  }
  /** What a character could do with it now and would see happen: "Open", "Light the lamp". */
  uses(n) { return n.type !== 'Item' ? [] : n.offered().filter((/** @type {any} */ v) => v.to && v.to !== n.current).map((/** @type {any} */ v) => ({ verb: v.verb, label: v.prompt ?? readable(v.verb), to: v.to })); }

  /** Do what it offers, as a character would. → whether anything was done */
  use(id, verb) {
    const n = this.thing(id), v = n && this.uses(n).find((u) => !verb || u.verb === verb);
    if (!v) return false;
    this.quietly(() => n.perform({ verb: v.verb }));
    return true;
  }
  setState(id, state) { const n = this.thing(id); if (!n || n.type !== 'Item') return false; this.quietly(() => n.enterState({ state })); return n.current === state; }
  /** Every thing as the scene has it. */
  reset() {
    for (const n of this.things) {
      const first = n.type === 'Item' ? n.props.state ?? n.states[0]?.name ?? null : null;
      if (first === null) continue;
      if (n.current !== first) this.quietly(() => n.enterState({ state: first }));
      n.applyState(first, { instant: true });
    }
    for (const j of this.joints.values()) j.settle();
    this.tree.root.object3d.updateMatrixWorld(true);
  }
  /** A connection that a scene got wrong stops nothing else here. */
  quietly(fn) { try { fn(); } catch (e) { console.info('[scene]', /** @type {any} */ (e)?.message ?? e); } }

  /** Whether something is on its way, or goes round for ever. */
  get moving() {
    for (const n of this.things) { const a = n.anim; if (a && (a.loop || (a.play && a.play.t < n.clips.get(a.play.name).duration))) return true; }
    for (const j of this.joints.values()) if (j.moving) return true;
    return false;
  }
  /** Time goes on by `dt` seconds, in the engine's own steps. → whether anything moved */
  step(dt) {
    if (!this.moving) { this.left = 0; return false; }
    this.left = Math.min(this.left + dt, 0.25);
    let moved = false;
    while (this.left >= STEP) { this.tree.step(); for (const j of this.joints.values()) j.step(STEP); this.left -= STEP; moved = true; }
    return moved;
  }

  /** The views the scene brings: its Camera nodes. */
  views() { return this.tree.all().filter((n) => n.type === 'Camera').map((n) => ({ id: n.id, name: n.name && n.name !== n.id ? String(n.name) : readable(n.id) })); }
  /** Where somebody enters (VRMX-S §6): the place on the floor and the way they face, or null. */
  entrance() {
    const n = this.tree.all().find((x) => x.type === 'Marker' && x.props.purpose === 'spawn'); if (!n) return null;
    n.object3d.updateWorldMatrix(true, false);
    const at = new Vector3().setFromMatrixPosition(n.object3d.matrixWorld), facing = new Vector3(0, 0, 1).transformDirection(n.object3d.matrixWorld);
    return { at, facing };
  }

  dispose() { freeFiles(this.items, this.models); this.byObject.clear(); this.things = []; }
}

/** How far something is turned about the upright, degrees from 0 to 360. */
export function turnOf(/** @type {Matrix4} */ matrix) { const e = matrix.elements, d = (Math.atan2(e[8], e[10]) * 180) / Math.PI; return ((Math.round(d * 100) / 100) % 360 + 360) % 360; }

/** Every mesh of a model that shows in its present state. @param {any} model @param {(mesh: any) => void} fn */
export function eachSeen(model, fn) {
  const walk = (/** @type {any} */ o) => { if (!o.visible || o.userData.aid) return; if (o.isMesh) fn(o); for (const c of o.children) walk(c); };
  walk(model);
}

/** Free what the files hold on the graphics card: every shape, material and picture once. */
function freeFiles(...libraries) {
  const gone = new Set();
  for (const lib of libraries) {
    for (const { scene } of lib.files.values()) scene?.traverse((/** @type {any} */ o) => {
      o.geometry?.dispose();
      for (const m of [o.userData.own ?? o.material].flat()) {
        if (!m || gone.has(m)) continue;
        gone.add(m);
        for (const v of Object.values(m)) if (v?.isTexture && !gone.has(v)) { gone.add(v); v.dispose(); v.image?.close?.(); }
        m.dispose();
      }
    });
    lib.files.clear(); lib.refs.clear();
  }
}
