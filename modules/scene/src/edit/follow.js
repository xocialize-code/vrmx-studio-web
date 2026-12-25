// Brings an open scene in line with its document after an edit or an undo: what came is set up, what went is taken out,
// and what only moved, was renamed or took another state is changed where it stands. The files must be there already
// (furnish.js reads them before it edits), so all of it happens at once.
import { Object3D } from 'three';
import { SURROUNDINGS } from '../scene/world.js';

/** What says that a node is as it was: its own entry, and the file its asset is. */
function entries(doc) {
  const refs = new Map((doc.assets ?? []).map((/** @type {any} */ a) => [a.id, a.ref]));
  return new Map(doc.nodes.map((/** @type {any} */ n) => [n.id, { text: `${JSON.stringify(n)}${n.asset ? refs.get(n.asset) : ''}`, node: structuredClone(n), ref: refs.get(n.asset) }]));
}
/** Its place among those that hang on the same thing, as the document orders them. */
function before(doc, n, tree) {
  let i = 0;
  for (const m of doc.nodes) { if (m === n) break; if (m.parent === n.parent && tree.find(m.id)) i++; }
  return i;
}
/** Those that watch another thing come last, so that it is there. */
const waiting = (/** @type {any[]} */ list) => [...list.filter((n) => !n.behaviours?.length), ...list.filter((n) => n.behaviours?.length)];
const same = (/** @type {any} */ a, /** @type {any} */ b) => JSON.stringify(a) === JSON.stringify(b);
const _o = new Object3D();

export class Follower {
  /** @param {import('../scene/world.js').World} world its document is the one it was made from */
  constructor(world) { this.world = world; this.was = entries(world.doc); this.wires = JSON.stringify(world.doc.connections ?? []); }

  /**
   * @param {any} doc the document as it is now
   * @returns {{ came: any[], gone: string[], moved: string[], lit: string[] }} came: the live nodes that are new or were set up again;
   *   lit: the ids of lights, surroundings and other things without a shape that changed
   */
  follow(doc) {
    const { world } = this, { tree } = world, now = entries(doc), { was } = this, came = /** @type {any[]} */ ([]), gone = [], moved = [], lit = [];
    world.doc = doc; this.was = now;
    tree.doc = { ...tree.doc, assets: structuredClone(doc.assets ?? []) }; // a placed scene looks its file up there
    for (const id of was.keys()) if (!now.has(id) && tree.find(id)) { tree.remove(id); gone.push(id); } // with what hangs on it
    for (const [id, n] of now) {
      const old = was.get(id), live = tree.find(id);
      if (!old || !live || old.text === n.text) continue;
      if (!this.change(live, old, n, { moved, lit })) tree.remove(id); // it comes back below, with what hangs on it
    }
    // a light that watched a lamp watches the one that took its place
    const back = () => new Set(doc.nodes.filter((/** @type {any} */ n) => !tree.find(n.id)).map((/** @type {any} */ n) => n.id));
    for (const n of doc.nodes) if (n.behaviours?.length && tree.find(n.id)) { const b = back(); if (b.size && n.behaviours.some((/** @type {any} */ x) => b.has(x.item))) tree.remove(n.id); }
    const missing = doc.nodes.filter((/** @type {any} */ n) => !tree.find(n.id)), many = missing.length;
    for (let left = waiting(missing); left.length;) {
      const next = left.filter((/** @type {any} */ n) => {
        if (n.parent !== undefined && !tree.find(n.parent)) return true;
        this.file(doc, n); came.push(tree.add(structuredClone(n), before(doc, n, tree))); return false;
      });
      if (next.length === left.length) throw new Error(`“${next[0].id}” hangs on something that isn't there`);
      left = next;
    }
    this.surroundings();
    const wires = JSON.stringify(doc.connections ?? []);
    if (many || gone.length || wires !== this.wires) this.wire(doc);
    this.wires = wires;
    if (many || gone.length) world.refresh(); else if (moved.length) { tree.root.object3d.updateMatrixWorld(true); world.measure(); }
    this.states(doc);
    return { came, gone, moved, lit };
  }

  /** Change a live node where it stands. → false when it has to be set up again */
  change(live, old, now, { moved, lit }) {
    if (old.ref !== now.ref) return false;
    const a = old.node, b = now.node, keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      if (same(a[k], b[k])) continue;
      if (k === 'transform') { this.put(live, b.transform); moved.push(live.id); }
      else if (k === 'name') { live.name = b.name; this.renamed = true; }
      else if (k === 'props') {
        const { state: _a, ...pa } = a.props ?? {}, { state: _b, ...pb } = b.props ?? {};
        if (live.model && !same(pa, pb)) return false;
        live.props = structuredClone(b.props ?? {}); delete live.dayProps;
        if (!live.model) lit.push(live.id);
      } else if (k === 'extensions' || k === 'extras') live.extra[k] = structuredClone(b[k]);
      else return false; // another parent, other tags or behaviours
    }
    if (this.renamed) { this.renamed = false; this.world.refresh(); }
    return true;
  }
  put(live, t = {}) {
    live.object3d.position.fromArray(t.p ?? [0, 0, 0]); live.object3d.quaternion.fromArray(t.q ?? [0, 0, 0, 1]); live.object3d.scale.fromArray(t.s ?? [1, 1, 1]);
    live._transformKeys = new Set(Object.keys(t));
  }

  /** Tell the libraries which file a new node is, and every node inside it when it is a placed scene. */
  file(doc, n, prefix = '', assets = doc.assets) {
    const ref = (assets ?? []).find((/** @type {any} */ a) => a.id === n.asset)?.ref; if (!ref) return;
    const { items, models, prefabs } = this.world;
    if (n.type === 'Item') items.refs.set(prefix + n.id, ref);
    else if (n.type === 'Model') models.refs.set(prefix + n.id, ref);
    else if (n.type === 'Instance' && prefix.split('/').length < 16) for (const m of prefabs.get(ref)?.nodes ?? []) this.file(doc, m, `${prefix}${n.id}/`, prefabs.get(ref).assets);
  }

  /** The live scene has a node for its surroundings even when the document names none. */
  surroundings() {
    const { tree } = this.world, all = tree.all().filter((/** @type {any} */ n) => n.type === 'Environment'), mine = tree.find(SURROUNDINGS);
    if (mine && all.length > 1) tree.remove(SURROUNDINGS); else if (!all.length) tree.add({ id: SURROUNDINGS, type: 'Environment' });
  }

  /** The document's own connections, made anew; those inside a placed scene and the listeners of its things stay. */
  wire(doc) {
    const { tree } = this.world, inner = (/** @type {string} */ id) => id.includes('/');
    for (const [node, signals] of tree.links) for (const [signal, list] of signals) signals.set(signal, list.filter((/** @type {any} */ l) => l.fn || (inner(node.id) && inner(l.to))));
    for (const c of doc.connections ?? []) if (tree.find(c.from) && tree.find(c.to)) tree._link(c);
  }

  /** Every thing in the state the document has: a switch that went back has taken along what it is wired to. */
  states(doc) {
    const { world } = this;
    for (let again = 0; again < 3; again++) {
      let done = true;
      for (const n of doc.nodes) {
        const live = n.type === 'Item' ? world.tree.find(n.id) : null, wanted = live && (n.props?.state ?? live.states[0]?.name ?? null);
        if (!live || wanted === null || live.current === wanted) continue;
        done = false; world.quietly(() => live.enterState({ state: wanted }));
      }
      if (done) return;
    }
  }
}

/** A node's place in the world as numbers for a document: its transform in the frame of what it hangs on. */
export function localOf(live, matrixWorld) {
  const parent = live.object3d.parent; parent?.updateWorldMatrix(true, false);
  _o.matrix.copy(matrixWorld); if (parent) _o.matrix.premultiply(parent.matrixWorld.clone().invert());
  _o.matrix.decompose(_o.position, _o.quaternion, _o.scale); _o.quaternion.normalize();
  const even = Math.abs(_o.scale.x - 1) < 1e-5 && Math.abs(_o.scale.y - 1) < 1e-5 && Math.abs(_o.scale.z - 1) < 1e-5;
  return { p: _o.position.toArray(), q: _o.quaternion.toArray(), ...(even ? {} : { s: live.object3d.scale.toArray() }) };
}
