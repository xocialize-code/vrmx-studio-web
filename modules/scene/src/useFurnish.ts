// Furnishing on the page: what the panels, the menus and the hands on the stage do to the open scene, and saving it.
// The scene's document and its undo are in edit/furnish.js, where a thing may stand in edit/placing.js.
import { computed, reactive, ref, shallowReactive, shallowRef } from 'vue';
// @ts-ignore: three has no types here, and the engine is plain JavaScript
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
// @ts-ignore
import { focalForFov } from '@vrmxg/camera';
import { emptyScene, Furnishing, MADE } from './edit/furnish.js';
import { clock, daylight, hourOf, setHour } from './edit/daylight.js';
import { letDown, loadOf, Placing, placementOf } from './edit/placing.js';
import { glowOf, isLamp } from './edit/glow.js';
import { asWav } from './edit/sound.js';
import { problemOf, readable } from './scene/words.js';
import { turnOf } from './scene/world.js';

/** A model that can be added. place: it is a place itself, such as a room, and the scene begins with it. */
export interface ModelCard { id: string; name: string; about?: string; group: string; picture?: string | null; kind: 'ready' | 'yours' | 'agent' | 'file'; place?: boolean }
/** What the host makes of one: its files, the first the thing itself, and what can be set about it. */
export interface Made { name?: string; pieces?: { url: string; ext: string; key?: string; name?: string; overhead?: boolean }[]; settings?: any[]; sliders?: Record<string, string>; failed?: string }
export interface FurnishHost {
  models?: () => Promise<ModelCard[]>;
  model?: (o: { id: string; settings: Record<string, string>; sliders?: Record<string, string> }) => Promise<Made>;
  author?: () => Promise<string | null>;
  /** by: the agent that saves it, when it isn't the person. agent: whose scene it is from now on, when nobody but that agent has worked on it */
  save?: (o: { name: string; over: string | null; authors: string[]; picture: string | null; base64: string; by?: string; agent?: string }) => Promise<any>;
  export?: (o: { name: string; base64: string }) => Promise<any>;
}

const UP = new Vector3(0, 1, 0);
const plain = (v: any) => JSON.parse(JSON.stringify(v));
/** What a host takes bytes as. The browser's own way takes next to no time, where there is one. */
export const base64 = async (data: Blob | Uint8Array) => { const b = data instanceof Uint8Array ? data : new Uint8Array(await data.arrayBuffer()); if ('toBase64' in b) return (b as any).toBase64() as string; let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };

export function useFurnish(ctx: { stage: () => any; world: () => any; host: FurnishHost; ui: any; from: any; chosen: () => any; choose: (id: string | null) => any; told: () => void; walking: () => boolean; picture: (o: any) => Promise<Blob>; ask: (o: { title: string; text: string; yes: string; no: string | null }) => Promise<'yes' | 'no' | 'cancel'> }) {
  const { host, ui, from } = ctx;
  let f: Furnishing | null = null;
  const past = shallowRef<{ undo: string | null; redo: string | null }>({ undo: null, redo: null }), unsaved = ref(false), models = shallowRef<ModelCard[]>([]), light = shallowRef<any>(null), making = ref(''), snap = ref(true);
  const kept = shallowReactive({ clip: null as any, files: null as Map<string, Uint8Array> | null });
  const fails = (what: string, e: any) => { console.info('[scene]', e); ui.notice = `${what}: ${e?.name === 'SceneFileError' ? problemOf(e) : e?.message ?? e}`; return { failed: ui.notice }; };
  const mine = () => !!from.fresh || String(from.id ?? '').startsWith('yours:');

  // ---- the open scene --------------------------------------------------------------------------------------------------
  /** A scene was opened: from now on it can be furnished. */
  function open(world: any) { f = new Furnishing(world, { onChange: (c: any) => { ctx.stage()?.edited(c); ctx.told(); say(); } }); say(); void refreshModels(); }
  /** A new scene has its room: from here on there is something to undo and to save. */
  function begun() { if (!f) return; const w = ctx.world(); w.doc = f.doc; open(w); }
  function close() { f = null; say(); }
  /** What the panels say about it. */
  function say() {
    past.value = f ? f.history : { undo: null, redo: null }; unsaved.value = !!f && f.unsaved(mine());
    if (!f) { light.value = null; return; }
    const sun = f.first('DirectionalLight'), sky = f.first('Environment'), sound = f.first('AudioPlayer'), hour = hourOf(sun, sky);
    light.value = {
      hour, clock: hour === null ? null : clock(hour), views: f.doc.nodes.filter((n: any) => n.type === 'Camera').map((n: any) => ({ id: n.id, name: n.name ?? readable(n.id) })),
      sound: sound ? { id: sound.id, name: sound.name ?? readable(sound.id), volume: sound.props?.volume ?? 1 } : null, entrance: !!f.first('Marker', (n: any) => n.props?.purpose === 'spawn'),
    };
  }
  const may = () => !!f && !ctx.walking();
  async function refreshModels() { try { models.value = (await host.models?.()) ?? []; } catch (e: any) { console.info('[scene] the host’s models:', e?.message ?? e); models.value = []; } return models.value.length; }
  const live = (id: string) => ctx.world()?.tree.find(id) ?? null;
  const called = (id: string) => ctx.world()?.names.get(live(id)) ?? readable(f!.node(id)?.name ?? id);

  // ---- adding ------------------------------------------------------------------------------------------------------------
  const read = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(`the file can’t be read (${r.status})`); return new Uint8Array(await r.arrayBuffer()); };
  /** The nearest quarter turn that shows its front to whoever looks. */
  function toViewer(at: Vector3) { const p = ctx.stage().pose().position, a = Math.atan2(p.x - at.x, p.z - at.z); return new Quaternion().setFromAxisAngle(UP, (Math.round(a / (Math.PI / 2)) * Math.PI) / 2); }
  /** A ray to the floor two metres before whoever looks, when what they point at is no place for it. */
  function before() { const way = ctx.stage().pose(), v = new Vector3(0, 0, -1).applyQuaternion(way.quaternion).setY(0); if (v.lengthSq() < 1e-6) v.set(0, 0, -1); return { origin: way.position.clone().addScaledVector(v.normalize(), 2), direction: new Vector3(0, -1, 0) }; }
  /** Stand it under a ray, its front to whoever looks, and beside what stands there already. */
  function settle(id: string, ray: any) {
    const world = ctx.world(), node = live(id), p = new Placing(world, node, { snap: snap.value }), first = p.at(ray) ?? p.at(before()); if (!first) return;
    const at = new Vector3().setFromMatrixPosition(first.matrix), turn = p.belongs === 'floor' && node.model ? toViewer(at) : undefined;
    let m = (turn ? p.at(ray, { turn }) : first)!.matrix.clone();
    if (p.belongs === 'floor' && node.model) {
      // a place where nothing of its size stands: round the first one, step by step
      const taken = world.things.filter((n: any) => n !== node && n.model && !p.load.some((l: any) => l.node === n)).map((n: any) => world.boxOf(n)).filter((b: any) => b.max.x - b.min.x < 3 || b.max.z - b.min.z < 3);
      const half = Math.max(p.half.x, p.half.z), wide = half * 2 + 0.05, low = m.elements[13] + p.low, free = (x: number, z: number) => !taken.some((b: any) => b.max.y > low + 0.03 && b.min.y < low + p.half.y * 2 && x + p.half.x > b.min.x + 0.01 && x - p.half.x < b.max.x - 0.01 && z + p.half.z > b.min.z + 0.01 && z - p.half.z < b.max.z - 0.01);
      const x0 = m.elements[12], z0 = m.elements[14];
      search: for (let r = 0; r < 7; r++) for (let k = 0; k < Math.max(1, r * 8); k++) {
        const a = (k / Math.max(1, r * 8)) * Math.PI * 2, x = x0 + Math.round(Math.cos(a) * r) * wide, z = z0 + Math.round(Math.sin(a) * r) * wide;
        if (free(x, z)) { m.elements[12] = Math.round(x * 100) / 100; m.elements[14] = Math.round(z * 100) / 100; break search; }
      }
    }
    f!.move([{ id, matrix: m }], 'Move');
  }
  const rayFor = (at?: { x: number; y: number } | null) => (at ? ctx.stage().rayAt(at.x, at.y) : ctx.stage().rayAhead());
  /** Files that were read already go in: a thing, with what belongs to it. → its id */
  type Ref = { ref: string; key: string; name?: string; overhead?: boolean };
  /** What belongs to a thing: the ceiling and the doors of a room, each a thing of its own at the room's place. */
  const piece = (on: string, r: Ref, model: string, name: string) => f!.place(r.ref, { name: r.name ?? name, on, tags: r.overhead ? ['overhead'] : [], made: { model, piece: r.key } });
  function put(refs: Ref[], name: string, made: any, at: any, place: boolean) {
    const ray = place ? null : rayFor(at);
    const id = f!.session.compose(`Add ${name}`, () => {
      const first = f!.place(refs[0].ref, { name, made: made && refs.length > 1 ? { ...made, pieces: refs.slice(1).map((r) => r.key) } : made });
      for (const r of refs.slice(1)) piece(first, r, made?.model, name);
      if (place) entrance(first); else settle(first, ray);
      if (isLamp(live(first))) giveLight(first);
      return first;
    });
    ctx.choose(id); return id;
  }
  /** A room was put in: one comes in at its front, inside, unless somebody has said where. */
  function entrance(id: string) {
    const world = ctx.world(), b = world.boxOf(live(id)), way = f!.first('Marker', (n: any) => n.props?.purpose === 'spawn'), deep = b.max.z - b.min.z;
    if (way && f!.history.undo?.startsWith('Entrance')) return;
    const m = new Matrix4().makeRotationY(Math.PI).setPosition((b.min.x + b.max.x) / 2, 0, b.max.z - Math.min(1.1, deep * 0.3));
    if (way) f!.move([{ id: way.id, matrix: m }], 'Entrance'); else f!.add('Marker', { name: 'Entrance', matrix: m, props: { purpose: 'spawn' } });
  }
  /** sliders: where those of a draft stood when the thing was made. Without them they are as they stand in the 3D Builder now, and the answer says how. */
  async function make(id: string, settings: Record<string, string>, sliders?: Record<string, string>) {
    const own = brought.find((b) => b.card.id === id); if (own) return { made: { name: own.card.name, settings: [] } as Made, refs: [{ ref: await f!.take(own), key: '0' }] as Ref[] };
    const made = await host.model?.({ id, settings, ...(sliders && { sliders }) }); if (!made || made.failed || !made.pieces?.length) throw new Error(made?.failed ?? 'it can’t be made here');
    const refs: Ref[] = []; for (const [i, p] of made.pieces.entries()) refs.push({ ref: await f!.take({ bytes: await read(p.url), ext: p.ext }), key: p.key ?? String(i), name: p.name, overhead: p.overhead });
    return { made, refs };
  }
  /** What a thing keeps of how it was made (`MADE`): with these it is made the same again, whatever happens to the sliders of its draft. */
  const madeWith = (model: string, settings: Record<string, string>, made: Made) => ({ model, settings, ...(Object.keys(made.sliders ?? {}).length ? { sliders: made.sliders } : {}) });
  /** One of the host's models. at: where it was let go, in the page's pixels */
  async function addModel(id: string, at: { x: number; y: number } | null = null, settings: Record<string, string> = {}) {
    if (!may()) return null;
    const card = models.value.find((m) => m.id === id), was = f, name = card?.name ?? 'Object';
    making.value = name; ui.notice = '';
    try {
      const { made, refs } = await make(id, settings); if (was !== f || !may()) return null;
      const own = madeWith(id, settings, made); if (made.settings) known.set(keyOf(own), made.settings);
      return put(refs, made.name ?? name, card?.kind === 'yours' && !made.settings?.length ? undefined : own, at, !!card?.place);
    } catch (e: any) { return was === f ? fails(`“${name}” couldn’t be added`, e) : null; } finally { making.value = ''; }
  }
  /** A file of the person's: an item, clothes that lie about, a model, or a sound for the background. */
  async function addFile(file: File, at: { x: number; y: number } | null = null) {
    if (!may()) return null;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '', name = file.name.replace(/\.[^.]+$/, ''), was = f;
    if (['wav', 'mp3', 'm4a', 'ogg', 'aac'].includes(ext)) return setSound(file);
    making.value = name; ui.notice = '';
    try {
      const ref = await f!.take({ bytes: new Uint8Array(await file.arrayBuffer()), ext }); if (was !== f || !may()) return null;
      return put([{ ref, key: '0' }], ctx.world().items.files.get(ref)?.manifest.name ?? name, undefined, at, false);
    } catch (e: any) { return fails(`“${file.name}” couldn’t be added`, e); } finally { making.value = ''; }
  }

  // ---- the settings of a thing that VRMX Studio made ----------------------------------------------------------------------
  const known = new Map<string, any[]>(), keyOf = (m: any) => `${m.model} ${JSON.stringify([m.settings ?? {}, m.sliders ?? {}])}`, settings = shallowRef<{ of: string; list: any[]; gone?: boolean } | null>(null);
  let asked = 0;
  async function readSettings(id: string | null) {
    const mineAsk = ++asked, made = id && f ? f.madeFrom(id) : null;
    if (!made || made.piece || !models.value.length) { settings.value = null; return; }
    if (!models.value.some((m) => m.id === made.model)) { settings.value = { of: id!, list: [], gone: true }; return; }
    const key = keyOf(made); if (settings.value?.of !== id) settings.value = known.has(key) ? { of: id!, list: known.get(key)! } : null;
    if (!known.has(key)) { try { const m = await host.model?.({ id: made.model, settings: made.settings ?? {}, sliders: made.sliders ?? {} }); if (m?.settings) known.set(key, m.settings); } catch { /* it has none here */ } }
    if (mineAsk === asked) settings.value = known.has(key) ? { of: id!, list: known.get(key)! } : null;
  }
  /** A thing's files made anew take the place of the old ones. Each piece is found by its name: one that is new is added, one that is gone goes, and one that somebody deleted stays away. */
  function remake(id: string, refs: Ref[], made: { model: string; settings: Record<string, string>; sliders?: Record<string, string> }) {
    const g = f!, here = new Map<string, string>(g.doc.nodes.filter((n: any) => n.parent === id && n.extensions?.[MADE]?.piece).map((n: any) => [n.extensions[MADE].piece, n.id])), had: string[] = g.madeFrom(id)?.pieces ?? [], rest = refs.slice(1), keys = rest.map((r) => r.key);
    g.session.compose(`Change ${called(id)}`, () => {
      g.swap([{ id, ref: refs[0].ref, made: { ...made, ...(keys.length ? { pieces: keys } : {}) } }, ...rest.flatMap((r) => (here.has(r.key) ? [{ id: here.get(r.key)!, ref: r.ref }] : []))], '');
      const gone = [...here].filter(([k]) => !keys.includes(k)).map(([, other]) => other); if (gone.length) g.remove(gone);
      for (const r of rest) if (!here.has(r.key) && !had.includes(r.key)) piece(id, r, made.model, called(id));
    });
    if (keys.length && ['outside', 'above'].includes(ui.view)) ctx.stage().setView(ui.view, { atOnce: true });   // a larger room, seen whole as before
  }
  let changing: Promise<any> | null = null, next: any = null;
  /** Make it anew with another setting. While one is under way only the last wish counts. */
  async function setSetting(id: string, name: string, value: string) {
    const made = f?.madeFrom(id); if (!made || !may()) return false;
    const base = next?.id === id ? next.settings : made.settings ?? {};
    next = { id, name, settings: { ...base, [name]: value } };
    changing ??= (async () => {
      while (next) {
        const now = next, was = f; next = null; making.value = called(now.id);
        try {
          const { made: m, refs } = await make(made.model, now.settings, made.sliders ?? {}); if (was !== f || !f?.node(now.id) || !may()) break;
          const own = madeWith(made.model, now.settings, m); if (m.settings) known.set(keyOf(own), m.settings);
          remake(now.id, refs, own);
          ui.notice = '';
          await readSettings(now.id);
        } catch (e: any) { fails(`${called(now.id)} stays as it was`, e); await readSettings(now.id); }
      }
    })().finally(() => { changing = null; making.value = ''; });
    await changing; return true;
  }

  // ---- what is chosen ------------------------------------------------------------------------------------------------------
  const can = (id: string | null | undefined) => !!id && may() && f!.owns(id);
  /** From the hands: everything that was held to where it is. */
  function moved(list: { id: string; matrix: Matrix4 }[], what: string) { if (f && list.length) f.move(list, `${what} ${called(list[0].id)}`); }
  function remove(id = ctx.chosen()?.id) {
    if (!can(id)) return false;
    const world = ctx.world(), node = live(id), name = called(id), on = node.model ? loadOf(world, node).map((l: any) => l.node.id) : [];
    f!.session.compose(`Delete ${name}`, () => {
      f!.remove([id]);
      for (const other of on) { const n = live(other); if (n) f!.move([{ id: other, matrix: letDown(world, n) }], 'Move'); }   // what stood on it comes down
    });
    ctx.choose(null); return true;
  }
  /** Another one beside it, a little to the right as one looks at it. */
  function duplicate(id = ctx.chosen()?.id) {
    if (!can(id)) return null;
    const world = ctx.world(), node = live(id), b = world.boxOf(node), way = ctx.stage().pose(), side = new Vector3(1, 0, 0).applyQuaternion(way.quaternion).setY(0).normalize();
    const along = Math.abs(side.x) > Math.abs(side.z) ? new Vector3(Math.sign(side.x) * (b.max.x - b.min.x + 0.05), 0, 0) : new Vector3(0, 0, Math.sign(side.z) * (b.max.z - b.min.z + 0.05));
    const [copy] = f!.session.compose(`Duplicate ${called(id)}`, () => { const made = f!.duplicate([id]), m = node.object3d.matrixWorld.clone(); m.elements[12] += along.x; m.elements[14] += along.z; f!.move([{ id: made[0], matrix: m }], 'Move'); return made; });
    ctx.choose(copy); return copy;
  }
  function copy(id = ctx.chosen()?.id) { if (!can(id)) return false; kept.clip = f!.copy([id!]); kept.files = f!.filesOf(kept.clip); ui.notice = `${called(id!)} is copied. It can be pasted here or into another scene.`; return true; }
  async function paste(at: { x: number; y: number } | null = null) {
    if (!may() || !kept.clip) return null;
    const ray = rayFor(at), was = f;
    try {
      for (const [ref, bytes] of kept.files!) if (!ctx.world().files.has(ref)) await f!.take({ bytes, ext: ref.split('.').pop()! });
      if (was !== f || !may()) return null;
      const name = kept.clip.nodes[0].name ?? readable(kept.clip.nodes[0].id);
      const ids = f!.session.compose(`Paste ${name}`, () => { const got = f!.session.paste(kept.clip, { parent: f!.session.defaultParent() ?? null }); if (live(got[0])?.model) settle(got[0], ray); return got; });
      ctx.choose(ids[0]); return ids[0];
    } catch (e: any) { return fails('It couldn’t be pasted', e); }
  }
  function rename(id: string, name: string) { if (!can(id) || (f!.node(id).name ?? '') === name.trim()) return false; f!.rename(id, name.trim()); return true; }
  /** Something was used or set to another state: that is part of the scene. */
  function statesChanged(label: string) { return f ? f.keepStates(label) : false; }
  const undo = () => (may() ? f!.undo() : false), redo = () => (may() ? f!.redo() : false);

  // ---- light, sound, ways in, views ------------------------------------------------------------------------------------------
  const begin = () => { if (may()) f!.begin(); }, end = () => { f?.end(); };
  function hour(h: number) { if (may()) setHour(f!, h); }
  /** A lamp's own light, where it glows, on when it does. */
  function giveLight(id: string) {
    const node = live(id), glow = node?.model ? glowOf(node) : null; if (!glow) return null;
    const small = ctx.world().ownBox(node).getSize(new Vector3()).length() < 0.6;   // a candle, or a lamp for a room
    const m = node.object3d.matrixWorld.clone().multiply(new Matrix4().makeTranslation(glow.at.x, glow.at.y, glow.at.z));
    return f!.add('PointLight', { name: `Light of ${called(id)}`, on: id, matrix: m, props: { color: glow.color, ...(small ? { intensity: 2, range: 5 } : { intensity: 9, range: 8 }) }, ...(glow.states ? { behaviours: [{ use: 'switchedBy', item: id, state: glow.states[0] }] } : {}) });
  }
  function addLight(at: { x: number; y: number } | null = null) {
    if (!may()) return null;
    const world = ctx.world(), ray = rayFor(at), high = world.box.isEmpty() ? 2.2 : Math.max(1.4, Math.min(2.2, world.box.max.y - 0.4));
    const id = f!.session.compose('Add Light', () => {
      const made = f!.add('PointLight', { name: 'Light', matrix: new Matrix4().makeTranslation(0, high, 0), props: { color: '#ffd9a8', intensity: 9, range: 8 } });
      const p = new Placing(world, live(made)); p.belongs = 'floor';   // over the place where a thing would stand, so never behind a wall
      const r = p.at(ray) ?? p.at(before()); if (r) f!.move([{ id: made, matrix: r.matrix.clone().setPosition(r.matrix.elements[12], high, r.matrix.elements[14]) }], 'Move');
      return made;
    });
    ctx.choose(id); return id;
  }
  function setLight(id: string, props: any) { if (can(id)) f!.set(id, props, `Change ${called(id)}`); }
  async function setSound(file: File | null) {
    if (!may()) return null;
    const was = f, old = f!.first('AudioPlayer');
    if (!file) { if (old) f!.remove([old.id], 'Remove Sound'); return true; }
    making.value = file.name;
    try {
      const { bytes } = await asWav(new Uint8Array(await file.arrayBuffer())), ref = await was!.take({ bytes, ext: 'wav' }); if (was !== f) return null;
      const name = file.name.replace(/\.[^.]+$/, '');
      f!.session.compose(`Add ${name}`, () => { if (old) f!.remove([old.id]); const id = f!.session.addFromAsset(ref, { name }); f!.session.run('', [f!.with(id, { autoplay: true, loop: true, bus: 'ambience', volume: 0.6 })]); });
      return true;
    } catch (e: any) { return fails(`“${file.name}” couldn’t be used`, e); } finally { making.value = ''; }
  }
  const setVolume = (v: number) => { const s = f?.first('AudioPlayer'); if (s && may()) f!.set(s.id, { volume: v }, 'Volume'); };
  /** What one sees now as a view of the scene. */
  function addView() {
    if (!may()) return null;
    const p = ctx.stage().pose(), many = f!.doc.nodes.filter((n: any) => n.type === 'Camera').length;
    return f!.add('Camera', { name: `View ${many + 1}`, matrix: new Matrix4().compose(p.position, p.quaternion, new Vector3(1, 1, 1)), props: { focalLength: Math.round(focalForFov(p.fov, 'super35', p.aspect) * 10) / 10 } });
  }
  function addEntrance() {
    if (!may()) return null;
    const there = f!.first('Marker', (n: any) => n.props?.purpose === 'spawn'), id = there?.id ?? f!.add('Marker', { name: 'Entrance', matrix: new Matrix4(), props: { purpose: 'spawn' } });
    if (!there) settle(id, rayFor()); ctx.choose(id); return id;
  }

  // ---- a new one, and saving --------------------------------------------------------------------------------------------------
  /** A new scene's document: daylight at noon, an entrance, and ground that is solid, so that nobody falls who goes out of the door of it in a game. */
  function fresh(name: string) {
    const d = emptyScene(name), day = daylight(11);
    d.nodes.splice(1, 0, { id: 'sky', type: 'Environment', parent: 'root', name: 'Sky', props: { ...day.sky, ground: true, groundColor: '#b9afa1', groundSize: 40 } } as any,
      { id: 'ground', type: 'Collider', parent: 'root', name: 'Ground', transform: { p: [0, -0.5, 0] }, props: { shape: 'box', size: [40, 1, 40] } } as any,
      { id: 'sun', type: 'DirectionalLight', parent: 'root', name: 'Sun', transform: { q: day.sun.q }, props: { shadowPreset: 'high', shadowExtent: 9, ...day.sun.props } } as any);
    return d;
  }
  const setName = (name: string) => { if (!f || !name.trim() || f.doc.name === name.trim()) return; f.doc.name = name.trim(); ctx.told(); say(); };
  /** Everyone whose work it is: whoever made it first, and whoever saves it now. */
  const authorsWith = (who: string) => { const was: string[] = from.fresh ? [] : f!.doc.meta?.authors ?? []; return was.some((a) => a.trim().toLowerCase() === who.trim().toLowerCase()) ? was : [...was, who]; };
  async function packed(asNew: boolean) {
    let who: string | null | undefined; try { who = host.author ? await host.author() : authorHere(); } catch { who = null; }
    if (!who) return null;
    const picture = await ctx.picture({ width: 640, height: 400 }), thumbnail = new Uint8Array(await picture.arrayBuffer()), name = f!.doc.name || from.name || 'My Scene', authors = authorsWith(who);
    const own = !asNew && (mine() || from.own), { bytes, keys } = await f!.pack({ name, authors, thumbnail, ...(own ? {} : { id: crypto.randomUUID() }) });
    return { bytes, keys, name, authors, who, thumbnail };
  }
  const authorHere = () => localStorage.getItem('vrmx-scenes:author') || f!.doc.meta?.authors?.[0] || 'Unknown';
  let saving: Promise<any> | null = null;
  function save(o: { asNew?: boolean; by?: string; agent?: string } = {}) { saving ??= saveOnce(o).finally(() => { saving = null; }); return saving; }
  async function saveOnce({ asNew = false, by, agent }: { asNew?: boolean; by?: string; agent?: string } = {}) {
    if (!may()) return { failed: 'Nothing is open.' };
    const was = f; ui.notice = ''; ui.kept = '';
    try {
      const p = await packed(asNew); if (!p || was !== f) return { cancelled: true };
      if (!host.save) { download(p.bytes, p.name); f!.keep(p.keys); from.fresh = true; ctx.told(); say(); return { saved: p.name }; }
      const a = await host.save({ name: p.name, over: !asNew && String(from.id ?? '').startsWith('yours:') ? from.id : null, authors: p.authors, picture: await base64(p.thumbnail), base64: await base64(p.bytes), ...(by ? { by } : {}), ...(agent ? { agent } : {}) });
      if (!a?.saved) { if (!a?.cancelled) ui.notice = `It wasn’t saved: ${a?.failed ?? 'no answer'}.`; return a ?? { failed: 'no answer' }; }
      if (was !== f) return a;
      f!.keep({ ...p.keys, name: a.saved }); Object.assign(from, { id: a.id, own: false, fresh: false, name: a.saved }); ui.kept = `Saved in your Library as “${a.saved}”.`; ctx.told(); say();
      return a;
    } catch (e: any) { return fails('It wasn’t saved', e); }
  }
  /** The scene as one file for elsewhere. Whose things may not be passed on is said first. */
  async function exportFile() {
    if (!may()) return { failed: 'Nothing is open.' };
    try {
      const p = await packed(false); if (!p) return { cancelled: true };
      const held = f!.held(p.authors); if (held.length) { const go = await ctx.ask({ title: 'Pass this scene on?', text: `It holds things of other people who haven’t said that they may be passed on: ${held.slice(0, 6).map((h) => `${h.name} (${h.by})`).join(', ')}${held.length > 6 ? ` and ${held.length - 6} more` : ''}. Keep the file for yourself, or ask them.`, yes: 'Export', no: null }); if (go !== 'yes') return { cancelled: true }; }
      if (!host.export) { download(p.bytes, p.name); return { exported: p.name }; }
      const a = await host.export({ name: p.name, base64: await base64(p.bytes) }); if (a?.failed) ui.notice = `It wasn’t exported: ${a.failed}.`; else if (a?.exported) ui.notice = `Exported as “${a.exported}”.`;
      return a;
    } catch (e: any) { return fails('It wasn’t exported', e); }
  }
  function download(bytes: Uint8Array, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes as any])); a.download = `${name.replace(/[/\\:*?"<>|]+/g, ' ').trim() || 'Scene'}.vrmxs`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

  // ---- for an agent (agent/agent.js) -------------------------------------------------------------------------------------------
  /** Files somebody opened for it, the newest first: models it can put in by name, for as long as the page is there. */
  const brought: { card: ModelCard; bytes: Uint8Array; ext: string }[] = [];
  /** Take one in. A file that can't be read is found out now, and not when it is put somewhere. → its card, and what its maker says of it */
  async function bring(file: string, bytes: Uint8Array) {
    const ext = file.split('.').pop()?.toLowerCase() ?? '', ref = await f!.take({ bytes, ext }), held = ctx.world().items.files.get(ref) ?? ctx.world().models.files.get(ref), manifest = held?.manifest ?? null;
    // a file without collision shapes: one walks through it in a game
    const box = new Box3().setFromObject(held.scene), size = box.isEmpty() ? null : box.getSize(new Vector3()).toArray(), plain = !manifest && !held.json?.extensions?.KHR_implicit_shapes;
    const card: ModelCard = { id: `file:${ref}`, name: manifest?.name ?? file.replace(/\.[^.]+$/, ''), group: 'Files the person opened for you', kind: 'file', ...(size && { size }) }, was = brought.findIndex((b) => b.card.id === card.id);
    if (was >= 0) brought.splice(was, 1); brought.unshift({ card, bytes, ext }); return { card, manifest, plain };
  }
  /** What its steps are made of: the same as what the panels do, without the choosing. */
  const kit = {
    get f() { return f; }, get world() { return ctx.world(); }, get may() { return may(); }, models: () => [...brought.map((b) => b.card), ...models.value], refreshModels, bring: async (file: string, url: string) => bring(file, await read(url)),
    make: async (id: string, s: Record<string, string>, sliders?: Record<string, string>) => { const m = await make(id, s, sliders); if (m.made.settings) known.set(keyOf(madeWith(id, s, m.made)), m.made.settings); return m; }, madeWith,
    remake: (id: string, m: { refs: Ref[] }, made: { model: string; settings: Record<string, string>; sliders?: Record<string, string> }) => remake(id, m.refs, made), piece, entrance, light: giveLight, rename: (name: string) => setName(name), authorsWith: (who: string) => authorsWith(who),
    /** What can be set about a model, without putting it anywhere; with `sliders`, about a thing that stands here. */
    settingsFor: async (id: string, s: Record<string, string> = {}, sliders?: Record<string, string>) => { if (id.startsWith('file:')) return []; const key = keyOf({ model: id, settings: s, sliders }); if (!known.has(key) || id.startsWith('agent:')) { const m = await host.model?.({ id, settings: s, ...(sliders && { sliders }) }); if (m?.failed) throw new Error(m.failed); known.set(key, m?.settings ?? []); } return known.get(key)!; },
  };

  const state = computed(() => ({ unsaved: unsaved.value, mine: mine(), undo: past.value.undo, redo: past.value.redo, making: making.value || null, models: models.value.length, light: light.value, settings: settings.value ? settings.value.list.map((s: any) => [s.name, s.value]) : null, snap: snap.value, clipboard: !!kept.clip }));
  return {
    open, begun, close, say, state, past, unsaved, models, refreshModels, light, making, snap, settings, readSettings, setSetting, addModel, addFile, moved, remove, duplicate, copy, paste, rename, statesChanged, undo, redo, can, made: (id: string) => f?.madeFrom(id) ?? null,
    begin, end, hour, giveLight: (id: string) => (can(id) ? giveLight(id) : null), addLight, setLight, setSound, setVolume, addView, addEntrance, fresh, setName, save, exportFile, hasClip: computed(() => !!kept.clip), authorHere, authorHere0: () => localStorage.getItem('vrmx-scenes:author') ?? '',
    setAuthorHere: (v: string) => localStorage.setItem('vrmx-scenes:author', v.trim()), placement: (id: string) => (live(id)?.model ? placementOf(ctx.world(), live(id)) : null), node: (id: string) => (f?.node(id) ? plain(f.node(id)) : null), get furnishing() { return f; }, turnOf, kit,
  };
}
