// A scene that somebody furnishes: its document with every step to undo, and the live scene that follows it. No page and
// no picture, so the tests furnish as the page does.
//
//   const f = new Furnishing(world, { onChange })
//   const ref = await f.take({ bytes, ext })      a file into the scene; nothing is placed yet
//   f.place(ref, { name, matrix })  → id          it stands there
//   f.move([{ id, matrix }], 'Move Chair')        matrix: where it is in the world
//   f.copy(ids), f.paste(clip), f.duplicate(id), f.remove(ids), f.undo(), f.redo()
//   await f.pack({ name, authors })               the scene as one file
//
// The document and its undo are the VRMX Engine's own (@vrmxg/editor-core), the same its editor works with.
import { EditorSession } from '@vrmxg/editor-core';
import { packScene } from '@vrmxg/scene/container';
import { readZip, writeZip } from '@vrmxa-core/zip.js';
import { sha256 } from '@vrmxa-core/hash.js';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Follower, localOf } from './follow.js';
import { readable } from '../scene/words.js';
export { turnOf } from '../scene/world.js';

/** Which files can stand in a scene, by their ending, and which can be heard in it. */
export const PLACED = ['vrmxi', 'vrmxw', 'glb'], HEARD = ['wav'];
/** What VRMX Studio keeps of a thing it made: from which model, and with which settings (VRMX-S S11). */
export const MADE = 'x-vrmx-studio.model';
const LICENCE = 'https://vrm.dev/licenses/1.0/';
const _p = new Vector3(), _q = new Quaternion(), _s = new Vector3();

/** An empty place: daylight, and somewhere to come in. */
export function emptyScene(name = 'My Scene') {
  return {
    format: 'vrmxs', version: 1, id: crypto.randomUUID(), revision: 0, name, generator: 'VRMX Studio', assets: [], connections: [],
    nodes: [
      { id: 'root', type: 'Node3D', name },
      { id: 'entrance', type: 'Marker', parent: 'root', name: 'Entrance', transform: { p: [0, 0, 1.5], q: [0, 1, 0, 0] }, props: { purpose: 'spawn' } },
    ],
  };
}

export class Furnishing {
  /** @param {import('../scene/world.js').World} world @param {{ onChange?: (what: any) => void }} [o] onChange: after every step, with what follow.js says */
  constructor(world, { onChange = () => {} } = {}) {
    this.world = world; this.follower = new Follower(world); this.onChange = onChange;
    this.session = new EditorSession({ registry: world.tree.registry, doc: structuredClone(world.doc), prefabs: world.prefabs });
    world.doc = this.doc; // one document from here on: a new name shows although nothing else was changed
    this.saved = this.text(); this.plain = this.text(true); this.tried = new WeakSet();
    this.session.on((/** @type {any} */ e) => { if (['edit', 'undo', 'redo'].includes(e.kind)) this.onChange({ ...this.follower.follow(this.doc), label: e.label }); });
  }
  /** The live scene was made anew from the same document: the graphics card was lost. Every step to undo stays. */
  adopt(world) { this.world = world; world.doc = this.doc; this.follower = new Follower(world); }
  get doc() { return this.session.doc; }
  node(id) { return this.session.node(id); }
  /** The document as text, to tell a changed one. plain: without the states of its things */
  text(plain = false) { return JSON.stringify(this.doc, plain ? (k, v) => { if (k !== 'props' || !v || !('state' in v)) return v; const { state: _, ...rest } = v; return Object.keys(rest).length ? rest : undefined; } : undefined); }
  /** Whether something is lost when it is closed: a lamp somebody lit in a scene that isn't theirs is no loss. @param {boolean} own */
  unsaved(own) { return own ? this.text() !== this.saved : this.text(true) !== this.plain; }

  // ---- files ---------------------------------------------------------------------------------------------------------
  /** Read a file and keep it with the scene's own, named by its content as they are. @param {{ bytes: Uint8Array, ext: string }} file @returns {Promise<string>} its name in the scene */
  async take({ bytes, ext }) {
    if (![...PLACED, ...HEARD].includes(ext)) throw new Error(ext === 'vrmxs' ? 'That is a scene of its own. Open it instead.' : `a file that ends in .${ext} can’t stand in a scene`);
    const { files, items, models } = this.world, ref = `assets/${(await sha256(bytes)).slice(0, 12)}.${ext}`, had = files.has(ref);
    if (!had) files.set(ref, bytes);
    if (HEARD.includes(ext)) return ref;
    const lib = ext === 'glb' ? models : items, reading = `reading:${ref}`;
    try { await lib.prepareNode(reading, ref); } catch (e) { if (!had) files.delete(ref); throw e; } finally { lib.refs.delete(reading); }
    return ref;
  }

  // ---- things ---------------------------------------------------------------------------------------------------------
  /**
   * Put a file that was taken in somewhere. → its id
   * @param {string} ref @param {{ name?: string, matrix?: Matrix4, on?: string, tags?: string[], made?: any }} [o] matrix: its place in the world; on: the node it hangs on; made: { model, settings } of VRMX Studio's
   */
  place(ref, { name, matrix, on, tags, made } = {}) {
    return this.session.compose(`Add ${name ?? 'Object'}`, () => {
      const id = this.session.addFromAsset(ref, { ...(name ? { name } : {}), ...(on ? { parent: on } : {}) }), ops = [];
      if (tags?.length) ops.push({ op: 'set', id, path: 'tags', value: tags });
      if (made) ops.push({ op: 'set', id, path: 'extensions', value: { [MADE]: made } });
      if (ops.length) this.session.run('', ops);
      if (matrix) this.session.setTransforms([{ id, t: this.at(id, matrix) }]);
      return id;
    });
  }
  /** Another file in its place: the same chair in another wood. @param {{ id: string, ref: string, made?: any }[]} list */
  swap(list, label) {
    this.session.compose(label, () => {
      for (const { id, ref, made } of list) {
        if (this.doc.assets.find((/** @type {any} */ a) => a.id === this.node(id).asset)?.ref !== ref) {
          const state = this.node(id).props?.state;
          this.session.setNodeAsset(id, ref);
          if (state !== undefined && !this.world.items.files.get(ref)?.manifest.states?.some((/** @type {any} */ s) => s.name === state)) this.session.setProp(id, 'state', undefined);
        }
        if (made) this.session.run('', [{ op: 'set', id, path: 'extensions', value: { ...this.node(id).extensions, [MADE]: made } }]);
      }
    });
  }
  /** From which of VRMX Studio's models a thing was made, and how. */
  madeFrom(id) { return this.node(id)?.extensions?.[MADE] ?? null; }

  /** A place in the world as a node's own numbers, to the millimetre; its height finer, since a loose thing is put down a hair above (`HAIR` in placing.js). */
  at(id, matrix) {
    const t = localOf(this.world.tree.find(id), matrix), to = (/** @type {number} */ v, /** @type {number} */ i) => { const k = i === 1 ? 1e5 : 1e3; return Math.round(v * k) / k + 0; };
    return { ...t, p: t.p.map(to), q: evenTurn(t.q) };
  }
  /** Put things elsewhere, all in one step. @param {{ id: string, matrix: Matrix4 }[]} list @param {string} label */
  move(list, label) {
    const now = list.map(({ id, matrix }) => ({ id, t: this.at(id, matrix) })).filter(({ id, t }) => {
      const was = this.node(id).transform ?? {};
      return JSON.stringify([was.p ?? [0, 0, 0], was.q ?? [0, 0, 0, 1]]) !== JSON.stringify([t.p, t.q]);
    });
    if (now.length) this.session.setTransforms(now, label);
    return now.length > 0;
  }
  rename(id, name) { this.session.run(`Rename ${readable(this.node(id).name ?? id)}`, [{ op: 'set', id, path: 'name', value: name || undefined }]); }

  /** Whether it is one of the scene's own nodes: what stands in a scene that is placed in this one belongs there. */
  owns(id) { return !!this.node(id); }
  copy(ids) { return this.session.copy(ids); }
  /** The files of what was copied, so that it can be pasted into another scene. @returns {Map<string, Uint8Array>} */
  filesOf(clip) { return new Map((clip?.assets ?? []).flatMap((/** @type {any} */ a) => { const data = this.world.files.get(a.ref); return data ? [[a.ref, data]] : []; })); }
  /** What was copied, here or in another scene. `files`: those of the other scene. → the new ids */
  async paste(clip, files, label = 'Paste') {
    for (const [ref, bytes] of files ?? []) {
      const ext = ref.split('.').pop(); if (!this.world.files.has(ref) && [...PLACED, ...HEARD].includes(ext)) await this.take({ bytes, ext });
    }
    for (const a of clip.assets) if (!this.world.files.has(a.ref)) throw new Error('its files are gone: copy it again');
    return this.session.compose(label, () => this.session.paste(clip, { parent: this.session.defaultParent() ?? null }));
  }
  duplicate(ids, label = 'Duplicate') { return this.session.compose(label, () => this.session.duplicate(ids)); }
  remove(ids, label) { return this.session.compose(label ?? 'Delete', () => this.session.remove(ids)); }

  // ---- states ----------------------------------------------------------------------------------------------------------
  /** Something was used, and a wire took other things along: the document takes the states they are in now. → whether any changed */
  keepStates(label) {
    const entries = [];
    for (const n of this.doc.nodes) {
      const live = n.type === 'Item' ? this.world.tree.find(n.id) : null; if (!live?.states?.length) continue;
      const first = live.states[0].name, was = n.props?.state ?? first;
      if (live.current !== was) entries.push({ id: n.id, value: live.current === first ? undefined : live.current });
    }
    if (!entries.length) return false;
    this.session.compose(label, () => this.session.setPropEach('state', entries));
    this.tried.add(this.session.editor.history().at(-1));
    return true;
  }

  // ---- light, sound, the way in, views ----------------------------------------------------------------------------------
  /** The first node of a type. */
  first(type, test = (/** @type {any} */ _n) => true) { return this.doc.nodes.find((/** @type {any} */ n) => n.type === type && test(n)) ?? null; }
  /** A node without a file: a light, a view. @param {string} type @param {{ name: string, matrix?: any, props?: any, on?: string, behaviours?: any[], label?: string }} o @returns {string} its id */
  add(type, { name, matrix, props, on, behaviours, label }) {
    return this.session.compose(label ?? `Add ${name}`, () => {
      const id = this.session.addNode(type, { name, props, ...(on ? { parent: on } : {}) });
      if (behaviours) this.session.run('', [{ op: 'set', id, path: 'behaviours', value: behaviours }]);
      if (matrix) this.session.setTransforms([{ id, t: this.at(id, matrix) }]);
      return id;
    });
  }
  /** Settings of one node, in one step; undefined clears one. While a slider is dragged (`begin` … `end`) all of it is one. */
  set(id, props, label) { this.steps(label, [this.with(id, props)]); }
  /** The step that gives a node these settings beside those it has. */
  with(id, props) {
    const all = Object.fromEntries(Object.entries({ ...this.node(id).props, ...props }).filter(([, v]) => v !== undefined));
    return { op: 'set', id, path: 'props', value: Object.keys(all).length ? all : undefined };
  }
  /** Several of the document's own steps as one. A slider's go through here, since the engine's session folds only such. */
  steps(label, ops) { this.session.withGesture(() => this.session.run(label, ops)); }
  begin() { if (!this.session.gesturing) this.session.beginGesture(); }
  end() { if (this.session.gesturing) { this.session.endGesture(); this.onChange({ ...this.follower.follow(this.doc), label: null }); } }

  // ---- steps -----------------------------------------------------------------------------------------------------------
  undo() { this.end(); return this.session.undo(); }
  redo() { this.end(); return this.session.redo(); }
  get history() { const h = this.session.history(); return { undo: h.undo, redo: h.redo }; }
  /** Whether anybody but this agent has furnished it since it was opened. A lamp somebody lit is no such step. @param {string} who */
  othersThan(who) { return this.session.editor.history().some((/** @type {any} */ op) => !String(op.label ?? '').startsWith(`${who}: `) && !this.tried.has(op)); }

  // ---- saving ----------------------------------------------------------------------------------------------------------
  /**
   * The scene as one file, with everything it uses and nothing it doesn't.
   * @param {{ name: string, authors: string[], id?: string, thumbnail?: Uint8Array | null, packed?: boolean }} o id: another than its own, for a copy;
   *   packed: false leaves the files in it as large as they are, for one that is read again at once: making them smaller takes most of the time
   * @returns {Promise<{ bytes: Uint8Array, keys: any }>} keys: what `keep` takes over once it is saved
   */
  async pack({ name, authors, id, thumbnail = null, packed = true }) {
    this.end();
    const doc = structuredClone(this.doc), root = doc.nodes.find((/** @type {any} */ n) => n.parent === undefined && n.type === 'Node3D');
    if (root) root.name = name;
    const copy = !!id && id !== doc.id;
    const keys = { ...(id ? { id } : {}), name, revision: copy ? 1 : (doc.revision ?? 0) + 1, generator: 'VRMX Studio', meta: { ...doc.meta, authors, licenseUrl: doc.meta?.licenseUrl ?? LICENCE }, ...(doc.created && !copy ? {} : { created: new Date().toISOString().replace(/\.\d+Z$/, 'Z') }) };
    if (copy && doc.meta?.authors?.length && !sameList(doc.meta.authors, authors)) keys.origin = { made: 'authored', source: [doc.name, doc.meta.authors.join(', ')].filter(Boolean).join(', by ') };
    const { bytes } = await packScene(doc, { read: async (/** @type {string} */ ref) => this.world.files.get(ref) ?? null, core: { readZip, writeZip: packed ? writeZip : (/** @type {any[]} */ all) => writeZip(all.map((e) => ({ ...e, store: true }))), sha256 }, keys, thumbnail, newId: () => crypto.randomUUID() });
    return { bytes, keys };
  }
  /** It is saved: what is here now is what the file says. */
  keep(keys) {
    Object.assign(this.doc, keys);
    const root = this.doc.nodes.find((/** @type {any} */ n) => n.parent === undefined && n.type === 'Node3D'); if (root) root.name = keys.name;
    this.follower.follow(this.doc); this.saved = this.text(); this.plain = this.text(true);
  }

  /** Whose things are in it that may not be passed on by somebody else: { name, by }, each once. @param {string[]} authors whose scene it is */
  held(authors) {
    const all = new Map(), mine = new Set(authors.map((a) => a.trim().toLowerCase()));
    for (const n of this.world.things) {
      const meta = n.manifest?.meta; if (!meta || meta.allowRedistribution === true) continue;
      const by = [meta.authors ?? []].flat().map(String); if (!by.length || by.some((a) => mine.has(a.trim().toLowerCase()))) continue;
      all.set(`${n.manifest.name}\n${by.join(', ')}`, { name: String(n.manifest.name), by: by.join(', ') });
    }
    return [...all.values()];
  }
}

const sameList = (/** @type {string[]} */ a, /** @type {string[]} */ b) => a.length === b.length && a.every((x, i) => x === b[i]);
/** A turn as four short numbers whose length is 1 as far as a file can say. */
function evenTurn(q) {
  const s = q[3] < 0 || (q[3] === 0 && q[1] < 0) ? -1 : 1, r = q.map((/** @type {number} */ v) => Math.round(v * s * 1e6) / 1e6 + 0);
  return r;
}

/** Where a thing is in the world: its matrix, from a place, a turn about the upright in degrees, and its scale. */
export function matrixAt(p, degrees = 0, scale = [1, 1, 1]) {
  return new Matrix4().compose(_p.fromArray(p), _q.setFromAxisAngle(_s.set(0, 1, 0), (degrees * Math.PI) / 180), new Vector3(...scale));
}
