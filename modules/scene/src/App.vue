<script setup lang="ts">
// Scenes: a room, a street, a place with everything in it, opened from one file (VRMX-S), looked at and walked through with
// the VRMX Engine, and furnished by hand (useFurnish.ts). vrmx-studio's plan for scenes, steps 2 to 4. The frame is the hair designer's regions at its sizes, as the
// other modules'. A host lends it the scenes it has (docs/scene/HOST.md); on the web a file is opened or dropped in.
import { computed, inject, markRaw, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch, type Component } from 'vue';
import MenuBar from '@hair/components/MenuBar.vue';
import Icon from '@/components/Icon.vue';
import { BESIDE, createAgent } from './agent/agent.js';
import { openWorld, worldOf } from './scene/world.js';
import { problemOf, readable } from './scene/words.js';
import { createSceneStage } from './stage/stage.js';
import { LOOKS, LOOK_NAMES } from './stage/looks.js';
import { viewList } from './stage/views.js';
import { base64, useFurnish, type FurnishHost } from './useFurnish';
import { useWho } from './useWho';
import WhoMenu from '@/components/WhoMenu.vue';
import AddPanel from './panels/AddPanel.vue';
import LightPanel from './panels/LightPanel.vue';
import { installHandle } from './handle.js';
import SceneCards, { type SceneCard } from './panels/SceneCards.vue';
import ScenePanel from './panels/ScenePanel.vue';
import WalkPanel from './panels/WalkPanel.vue';

const MODULE_ID = 'scene';
const shell = inject<{ switcher: Component; active?: { value: string }; hosted?: { value: string[] }; provide?: (id: string, h: object) => () => void } | null>('vrmx-studio-shell', null);
const inFront = () => !shell?.active || shell.active.value === MODULE_ID;

// ---- the host ------------------------------------------------------------------------------------------------------
/** open: the scene's file, as an address this page may read; keep: the open file goes into the host's Library (picture: what is seen now, a PNG; base64: the file, when the page was given it and not the host). */
interface Host extends FurnishHost { pictures?: 'half' | 'full'; scenes?: () => Promise<SceneCard[]>; open?: (id: string) => Promise<{ url?: string; name?: string; failed?: string }>; keep?: (o: { name: string; id: string; authors: string[]; picture: string | null; base64: string | null }) => Promise<{ kept?: string; id?: string; failed?: string; cancelled?: boolean }> }
const host = reactive<Host>({}) as Host;
/** Where memory is short, a scene's pictures are shown half as wide; its files keep them as they are (stage/pictures.js). */
const smaller = () => ({ half: host.pictures === 'half' });
let isHosted = () => {}; const hosted = new Promise<void>((f) => { isHosted = f; });
function setHost(parts: Host) {
  isHosted();
  const was: any = {};
  for (const [k, v] of Object.entries(parts)) { was[k] = (host as any)[k]; (host as any)[k] = v; }
  const again = () => { void refresh(); void furnish.refreshModels(); }; again();
  return () => { Object.assign(host, was); again(); };
}
const cards = shallowRef<SceneCard[]>([]);
async function refresh() {
  try { cards.value = (await host.scenes?.()) ?? []; } catch (e: any) { console.info('[scene] the host’s scenes:', e?.message ?? e); cards.value = []; }
  return cards.value.length;
}

// ---- what is open ----------------------------------------------------------------------------------------------------
const stageHost = ref<HTMLElement | null>(null);
const stage = shallowRef<any>(null);
const scene = shallowRef<any>(null);   // what the scene says of itself (world.describe)
const chosen = shallowRef<any>(null);  // one thing in it (world.about)
type Panel = 'scenes' | 'scene' | 'add' | 'light';
/** Where it is from. id: the host's; own: a file of the person's that isn't in the host's Library; fresh: it was begun here. */
const from = reactive({ id: null as string | null, own: false, fresh: false, name: '' });
let given: File | null = null; // the file somebody chose or dropped here, for `keep`
let address: string | null = null; // or where the file was read from
const ui = reactive({ panel: 'scenes' as Panel, held: '' as string, view: null as string | null, look: 'finished', loading: '', failed: '', notice: '', kept: '', over: false });
let world: any = null, turn = 0;
let markReady: () => void = () => {};
const ready = new Promise<void>((done) => { markReady = done; });
const views = computed(() => (scene.value ? viewList(scene.value.views, scene.value.entrance) : []));

/** Open a scene's bytes. id: what the host calls it; own: a file of the person's that isn't in the host's Library. */
async function openBytes(bytes: Uint8Array, o: { name?: string; id?: string | null; own?: boolean; file?: File; url?: string } = {}) {
  const mine = ++turn;
  await ready;
  if (!stage.value) return { failed: ui.failed };
  await stopWalking();
  ui.failed = ''; ui.notice = ''; ui.kept = '';
  try {
    const next = await openWorld(bytes, { ...smaller(), onStep: (what) => { if (mine === turn) ui.loading = what; } });
    if (mine !== turn) { next.dispose(); return { failed: 'another scene was opened meanwhile' }; }
    given = o.file ?? null; address = o.url ?? null;
    return await showWorld(next, { id: o.id ?? null, own: !!o.own, fresh: false, name: o.name ?? next.doc.name });
  } catch (e: any) {
    if (mine !== turn) return { failed: 'another scene was opened meanwhile' };
    console.warn('[scene]', e);
    ui.failed = problemOf(e);
    return { failed: ui.failed };
  } finally { if (mine === turn) ui.loading = ''; }
}
/** A scene that is ready goes onto the stage, in place of the one that was there. */
async function showWorld(next: any, whence: { id: string | null; own: boolean; fresh: boolean; name: string }, panel: Panel = 'scene') {
  const old = world;
  choose(null); furnish.close(); world = markRaw(next); scene.value = world.describe();
  Object.assign(from, whence); ui.panel = panel; furnish.open(world);
  ui.loading = 'Drawing it…';
  await stage.value.show(world);
  old?.dispose();
  return { ok: true, name: scene.value.name };
}
/** A place that isn't there yet: a bare floor in daylight, or one of the host's rooms. */
async function newScene(place: string | null = null, settings: Record<string, string> = {}, name = 'My Scene') {
  if (!(await mayLeave())) return { cancelled: true };
  const mine = ++turn; await ready; if (!stage.value) return { failed: ui.failed };
  await stopWalking(); ui.failed = ''; ui.notice = ''; ui.kept = ''; ui.loading = 'Setting it up…';
  try {
    const next = await worldOf({ doc: furnish.fresh(name), files: new Map() }, smaller()); if (mine !== turn) { next.dispose(); return { failed: 'another scene was opened meanwhile' }; }
    given = null; address = null;
    await showWorld(next, { id: null, own: false, fresh: true, name }, 'add');
    if (place) { ui.loading = 'Building it…'; const id = await furnish.addModel(place, null, settings); if (typeof id !== 'string') return id ?? { failed: ui.notice }; choose(null); furnish.begun(); ui.panel = 'add'; stage.value.setView('outside', { atOnce: true }); }
    return { ok: true, name: scene.value?.name };
  } catch (e: any) { if (mine === turn) ui.failed = problemOf(e); return { failed: problemOf(e) }; } finally { if (mine === turn) ui.loading = ''; }
}

// ---- before something is lost ------------------------------------------------------------------------------------------
const question = shallowRef<{ title: string; text: string; yes: string; no: string | null; done: (a: 'yes' | 'no' | 'cancel') => void } | null>(null);
/** Ask on the page. → what was chosen */
function ask(o: { title: string; text: string; yes: string; no: string | null }): Promise<'yes' | 'no' | 'cancel'> { question.value?.done('cancel'); return new Promise((done) => { question.value = { ...o, done: (a) => { question.value = null; done(a); } }; }); }
/** What isn't saved yet: save it, let it go, or stay. */
async function mayLeave() {
  if (!scene.value || !furnish.unsaved.value) return true;
  const a = await ask({ title: `Save “${scene.value.name}”?`, text: 'Its changes aren’t in your Library yet. If you don’t save them, they are lost.', yes: 'Save', no: 'Don’t Save' });
  if (a !== 'yes') return a === 'no';
  return !!(await furnish.save())?.saved;
}
async function openUrl({ url, name, id = null, own = false }: { url: string; name?: string; id?: string | null; own?: boolean }) {
  if (!(await mayLeave())) return { cancelled: true };
  const mine = ++turn;
  ui.loading = 'Opening…';
  let bytes: Uint8Array;
  try { const res = await fetch(url); if (!res.ok) throw new Error(`the file can’t be read (${res.status})`); bytes = new Uint8Array(await res.arrayBuffer()); } catch (e: any) {
    if (mine === turn) { ui.loading = ''; ui.failed = problemOf(e); }
    return { failed: problemOf(e) };
  }
  return mine === turn ? openBytes(bytes, { name, id, own, url }) : { failed: 'another scene was opened meanwhile' };
}
async function openFile(file: File) { if (!(await mayLeave())) return { cancelled: true }; ui.loading = 'Opening…'; return openBytes(new Uint8Array(await file.arrayBuffer()), { name: file.name.replace(/\.vrmxs$/i, ''), own: true, file }); }
/** The graphics card was lost and with it the scene's pictures: make it anew from what it is now, with every step to undo. */
async function again() {
  const f = furnish.furnishing, old = world, view = ui.view, mine = turn; if (!f || !old) return;
  ui.loading = 'Drawing it again…';
  try {
    const next = await worldOf({ doc: structuredClone(f.doc), files: old.files, prefabs: old.prefabs }, smaller()); if (mine !== turn) { next.dispose(); return; }
    world = markRaw(next); f.adopt(world); await stage.value?.show(world); old.dispose(); ui.failed = '';
    if (view) stage.value?.setView(view, { atOnce: true });
    told(); if (chosen.value) stage.value?.select(chosen.value.id);
  } catch (e: any) { ui.failed = problemOf(e); } finally { if (mine === turn) ui.loading = ''; }
}
/** One of the host's. */
async function openScene(id: string) {
  ui.loading = 'Opening…';
  let there: any; try { there = await host.open?.(id); } catch (e: any) { there = { failed: e?.message ?? String(e) }; }
  if (!there?.url) { ui.loading = ''; ui.failed = there?.failed ? `This scene can’t be opened: ${there.failed}` : 'This scene isn’t there any more.'; void refresh(); return { failed: ui.failed }; }
  return openUrl({ url: there.url, name: there.name, id });
}
async function closeScene() {
  if (!(await mayLeave())) return { cancelled: true };
  turn++; ui.loading = ''; ui.failed = ''; ui.notice = ''; ui.kept = '';
  await stopWalking(); choose(null); furnish.close(); await stage.value?.show(null); world?.dispose(); world = null; scene.value = null; ui.panel = 'scenes'; ui.view = null;
  Object.assign(from, { id: null, own: false, fresh: false, name: '' }); given = null; address = null;
  void refresh();
}

// ---- walking through it ----------------------------------------------------------------------------------------------
const walking = shallowRef<any>(null); // what she could do now, what she has (scene/walk.js describe), or null when nobody walks
let walk: any = null, entering: Promise<any> | null = null;
/** Where the scene's sounds are heard while somebody walks: made the first time a scene has one. It is still while nobody walks, or while another module is in front. */
let output: any = null;
async function heard() {
  if (!output && scene.value && world.doc.nodes.some((n: any) => String(n.type).startsWith('AudioPlayer'))) { try { const { AudioOutput } = await import('@vrmxg/audio' as any); output = new AudioOutput(); output.unlockOn(window); } catch (e: any) { console.info('[scene] no sound here:', e?.message ?? e); } }
  return output;
}
function hush() { void (walk && inFront() ? output?.ctx.resume?.() : output?.ctx.suspend?.()); }
/** Whoever is chosen (useWho.ts), as somebody who walks in the open scene. after: who walks there now, and whose place she takes */
async function enter(after: any = null) {
  const [{ startWalk }, motions, { bytes, suit }] = await Promise.all([import('./scene/walk.js'), import('./stage/walkKit.js').then((k) => k.motions()), people.person()]);
  return startWalk(world, { body: bytes, suit, motions, after, mtoonMaterial: stage.value.host.mtoonMaterial, output: await heard() });
}
/** She comes in at the scene's entrance. The code for it, and she herself, are read the first time. */
async function startWalking() {
  if (walk || entering || !world || !stage.value) return !!walk;
  const mine = turn;
  ui.failed = ''; ui.notice = ''; ui.loading = `${people.who.value.name} is on the way…`;
  (document.activeElement as HTMLElement | null)?.blur?.(); // the space bar is hers, not the button's
  entering = (async () => {
    let next: any = null;
    try {
      next = await enter();
      if (mine !== turn) { next.dispose(); return false; }
      choose(null); await stage.value.walk(next);
      if (mine !== turn || stage.value.walking !== next) { await stage.value.walk(null); next.dispose(); return false; }
      walk = markRaw(next); walked(false); hush();
      return true;
    } catch (e: any) { console.warn('[scene]', e); if (mine === turn) { await stage.value?.walk(null); ui.notice = `Nobody can walk here: ${e?.message ?? e}`; } next?.dispose(); return false; } finally { if (mine === turn) ui.loading = ''; entering = null; }
  })();
  return entering;
}
/** Somebody else was chosen: she goes on from where the one before her stands. */
async function changeWalker() {
  await entering; if (!walk) return; const was = walk, mine = turn; let next: any = null;
  try { next = await enter(was); if (mine !== turn || walk !== was) { next.dispose(); return; } await stage.value.walk(next); walk = markRaw(next); said = ''; walked(false); was.dispose(); } catch (e: any) { next?.dispose(); throw e; }
}
const people = useWho({ changed: changeWalker, avatar: () => (shell as any)?.offered?.('avatar') });
const trouble = (e: any) => { ui.notice = e?.message ?? String(e); console.info('[scene] who walks:', e); };
/** From the menu of who walks, or a file of the person's. */
const pickWho = (id: string) => people.pick(id).catch((e) => { trouble(e); return null; });
const forgetWho = (id: string) => people.forget(id).catch(trouble);
async function openPerson(f: File) { try { const r = await people.bring(new Uint8Array(await f.arrayBuffer()), f.name); ui.notice = r.note || `${r.name} walks through the scenes now.`; return r; } catch (e: any) { trouble(e); return { failed: ui.notice }; } }
const upToDate = () => people.upToDate().catch((e: any) => { ui.notice = `${people.who.value.name} was changed in the Avatar Editor, and couldn’t be brought up to date: ${e?.message || e}`; });
/** She goes, and the scene is as it was before she came. */
async function stopWalking() {
  await entering;
  if (!walk) return false;
  const was = walk; walk = null; walking.value = null; said = '';
  if (stage.value?.walking === was) await stage.value.walk(null);
  was.dispose(); hush();
  return true;
}
let said = '';
/** After each picture: what the page says about her, when it is something else than before. over: the card was lost. */
function walked(over: boolean) {
  if (!walk) return;
  if (over) { const was = walk; walk = null; walking.value = null; said = ''; was.dispose(); return; }
  const now = walk.describe(), text = JSON.stringify(now); if (text !== said) { said = text; walking.value = now; }
}
/** Press one of her keys, or hold it for some seconds: for the prompt's buttons and for a host. → what she could do afterwards, and where she is */
async function press(code: string, seconds = 0) {
  if (!walk) return null;
  stage.value.key(code, true); if (seconds > 0) await new Promise((done) => setTimeout(done, seconds * 1000)); stage.value?.key(code, false);
  await new Promise((done) => setTimeout(done, 120));
  return walk ? plain({ ...walk.describe(), ...walk.where() }) : null;
}
const putDown = (id?: string) => { const done = !!walk?.putDown(id); if (done) walked(false); return done; };
const setEyes = (on: boolean) => { walk?.setEyes(on); walked(false); return !!walk; };
const toEntrance = () => { walk?.toEntrance(); return !!walk; };

// ---- its things ------------------------------------------------------------------------------------------------------
function choose(id: string | null) {
  chosen.value = id && world ? world.about(id) : null; stage.value?.select(chosen.value?.id ?? null);
  if (chosen.value) { if (ui.panel === 'scenes' || (ui.panel === 'add' && !furnish.making.value)) ui.panel = 'scene'; else if (ui.panel === 'light' && !['light', 'entrance'].includes(chosen.value.kind)) ui.panel = 'scene'; }
  void furnish.readSettings(chosen.value?.id ?? null);
  return chosen.value;
}
/** Something was done to a thing: the lists say so, and the view is drawn anew. */
function told() { if (!world) return; const d = world.describe(); scene.value = d; if (chosen.value) chosen.value = world.about(chosen.value.id); stage.value?.changed(); }
/** What somebody opens or lights stays so in the scene: it is a step like any other. */
function use(id: string, verb?: string) {
  const a = world?.about(id), offer = a?.uses.find((u: any) => !verb || u.verb === verb), done = !!world?.use(id, verb);
  if (done) { told(); furnish.statesChanged(`${offer.label}: ${a.name}`); } return done;
}
function setState(id: string, state: string) { const name = world?.about(id)?.name, done = !!world?.setState(id, state); told(); if (done) furnish.statesChanged(`${readable(state)}: ${name}`); return done; }
/** Every door and lamp as it was when the scene was opened or saved. */
function putBack() { const f = furnish.furnishing; if (!f || walk) return; const was = new Map(JSON.parse(f.saved).nodes.map((n: any) => [n.id, n.props?.state])); for (const t of world.things) if (t.states?.length && was.has(t.id)) world.setState(t.id, was.get(t.id) ?? t.states[0].name); told(); furnish.statesChanged('Put Everything Back'); }
function useOnStage(id: string) { choose(id); use(id); }

const furnish = useFurnish({
  stage: () => stage.value, world: () => world, host, ui, from, chosen: () => chosen.value, choose, told, walking: () => !!walk || !!entering, picture: (o) => picture(o), ask,
});
/** What belongs to its place, as a room and its doors do: it is moved with numbers, never by a stray pull. */
const boundTo = (id: string) => { const m = furnish.made(id); return !!(m?.piece || m?.pieces); };
const editable = computed(() => !!scene.value && !walking.value);
/** What is held now, for the line at the foot of the page. */
function onHold(h: any) { ui.held = !h ? '' : h.what === 'turn' ? `Turned by ${Math.round(h.turn)}°. Hold Option for any angle.` : `${h.at[0].toFixed(2)} m to the side, ${h.at[2].toFixed(2)} m to the front. Hold Option to place it freely.`; }
const put = (place: any) => { if (!chosen.value || !furnish.can(chosen.value.id)) return false; return !!stage.value?.hands.put(place); };
/** The lights and the way in show where they are while one is busy with them. */
watch(() => ui.panel, (p) => stage.value?.setMarks(p === 'light'));

// ---- how it is looked at ---------------------------------------------------------------------------------------------
/** A view of the scene is one without her. */
const setView = (id: string) => { if (walk) { void stopWalking().then(() => stage.value?.setView(id)); return views.value.some((v) => v.id === id); } return !!stage.value?.setView(id); };
const goTo = (id: string) => { if (walk) return false; if (chosen.value?.id !== id) choose(id); return !!stage.value?.goTo(id); };
function setLook(look: string) { if (!(LOOKS as string[]).includes(look)) return false; ui.look = look; stage.value?.setLook(look); if (chosen.value) stage.value?.select(chosen.value.id); return true; }

async function picture(o: { width?: number; height?: number } = {}) { if (!stage.value) throw new Error('No scene is open.'); return stage.value.picture(o) as Promise<Blob>; }
async function savePicture() {
  if (!scene.value) return;
  try {
    const blob = await picture({ width: Math.min(3840, Math.max(1920, Math.round((stageHost.value?.clientWidth ?? 960) * 2))) }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${(scene.value.name || 'Scene').replace(/[/\\:*?"<>|]+/g, ' ').trim()}.png`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch (e: any) { ui.notice = `The picture couldn’t be saved: ${e?.message ?? e}`; }
}
/** A file somebody opened goes into the Library as it is; one that was changed is saved. */
async function keep() {
  if (!host.keep || !from.own) return;
  if (furnish.unsaved.value) return furnish.save();
  let a: any; try { a = await host.keep({ name: scene.value.name || from.name, id: scene.value.id, authors: scene.value.authors, picture: await base64(await picture({ width: 640, height: 400 })), base64: given ? await base64(given) : null }); } catch (e: any) { a = { failed: e?.message ?? String(e) }; }
  if (a?.kept) { from.own = false; from.id = a.id ?? null; furnish.say(); ui.kept = `Kept in your Library as “${a.kept}”.`; await refresh(); } else if (!a?.cancelled) ui.kept = `It wasn’t kept: ${a?.failed ?? 'no answer'}.`;
  return a;
}

// ---- files -----------------------------------------------------------------------------------------------------------
const fileInput = ref<HTMLInputElement | null>(null);
const addInput = ref<HTMLInputElement | null>(null), whoInput = ref<HTMLInputElement | null>(null), soundInput = ref<HTMLInputElement | null>(null);
/** A file: a scene is opened, anything else goes into the scene that is open, or into a new one. */
async function takeFile(f: File, at: { x: number; y: number } | null = null) {
  if (/\.vrmxs$/i.test(f.name)) return openFile(f);
  if (/\.vrmxa$/i.test(f.name)) return openPerson(f);
  if (!scene.value) { const a: any = await newScene(); if (!a?.ok) return a; }
  return furnish.addFile(f, at);
}
function picked(e: Event, what: (f: File) => any) { const el = e.target as HTMLInputElement, f = el.files?.[0]; el.value = ''; if (f) void what(f); }
function onDrop(e: DragEvent) {
  ui.over = false; const at = { x: e.clientX, y: e.clientY }, box = stageHost.value?.getBoundingClientRect(), there = box && at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom ? at : null;
  const model = e.dataTransfer?.getData('application/x-vrmx-model'); if (model) { if (there) void furnish.addModel(model, there); return; }
  const f = e.dataTransfer?.files?.[0]; if (f) void takeFile(f, there);
}

// ---- menus and keys --------------------------------------------------------------------------------------------------
const menus = computed(() => [
  { id: 'file', label: 'File', items: [
    { id: 'sc-new', label: 'New Scene', key: '⌘N', action: () => void newScene(places.value[0]?.id ?? null) },
    ...(places.value.length ? [{ id: 'sc-new-empty', label: 'New Empty Scene', action: () => void newScene() }] : []),
    { id: 'sc-open', label: 'Open Scene File…', key: '⌘O', action: () => fileInput.value?.click() },
    { id: 'sc-close', label: 'Close Scene', disabled: !scene.value, action: () => void closeScene() }, { sep: true },
    { id: 'sc-save', label: saves.value, key: '⌘S', disabled: !editable.value, action: () => void saveIt() },
    { id: 'sc-save-as', label: 'Save as a New Scene', key: '⇧⌘S', disabled: !editable.value, action: () => void furnish.save({ asNew: true }) },
    { id: 'sc-export', label: 'Export…', key: '⇧⌘E', disabled: !editable.value, action: () => void furnish.exportFile() }, { sep: true },
    { id: 'sc-picture', label: 'Save Picture…', disabled: !scene.value, action: () => void savePicture() },
  ] },
  { id: 'edit', label: 'Edit', items: [
    { id: 'undo-menu', label: furnish.past.value.undo ? `Undo ${furnish.past.value.undo}` : 'Undo', key: '⌘Z', disabled: !editable.value || !furnish.past.value.undo, action: () => { furnish.undo(); } },
    { id: 'redo-menu', label: furnish.past.value.redo ? `Redo ${furnish.past.value.redo}` : 'Redo', key: '⇧⌘Z', disabled: !editable.value || !furnish.past.value.redo, action: () => { furnish.redo(); } }, { sep: true },
    { id: 'sc-cut', label: 'Cut', key: '⌘X', disabled: !own.value, action: () => { if (furnish.copy()) furnish.remove(); } },
    { id: 'sc-copy', label: 'Copy', key: '⌘C', disabled: !own.value, action: () => { furnish.copy(); } },
    { id: 'sc-paste', label: 'Paste', key: '⌘V', disabled: !editable.value || !furnish.hasClip.value, action: () => void furnish.paste() },
    { id: 'sc-duplicate', label: own.value ? `Duplicate ${chosen.value!.name}` : 'Duplicate', key: '⌘D', disabled: !own.value, action: () => { furnish.duplicate(); } },
    { id: 'sc-delete', label: own.value ? `Delete ${chosen.value!.name}` : 'Delete', key: '⌫', disabled: !own.value, action: () => { furnish.remove(); } },
  ] },
  { id: 'view', label: 'View', items: [
    { id: 'sc-walk', label: walking.value ? 'Stop Walking' : 'Walk Through', key: walking.value ? 'Esc' : '↩', disabled: !scene.value, action: () => void (walking.value ? stopWalking() : startWalking()) }, { sep: true },
    ...views.value.map((v, i) => ({ id: `sc-view-${v.id}`, label: v.name, key: i < 9 ? String(i + 1) : undefined, checked: ui.view === v.id && !walking.value, action: () => { setView(v.id); } })),
    ...(views.value.length ? [{ sep: true }] : []),
    ...(LOOKS as string[]).map((l) => ({ id: `sc-look-${l}`, label: (LOOK_NAMES as any)[l], checked: ui.look === l, action: () => { setLook(l); } })),
  ] },
  { id: 'object', label: 'Object', items: [
    ...(chosen.value?.uses ?? []).map((u: any) => ({ id: `sc-use-${u.verb}`, label: u.label, action: () => { use(chosen.value.id, u.verb); } })),
    { id: 'sc-go', label: 'Go There', key: 'F', disabled: !chosen.value, action: () => { goTo(chosen.value.id); } }, { sep: true },
    { id: 'sc-turn', label: 'Turn Left', key: 'R', disabled: !own.value, action: () => { stage.value?.hands.turnBy(45); } },
    { id: 'sc-turn-back', label: 'Turn Right', key: '⇧R', disabled: !own.value, action: () => { stage.value?.hands.turnBy(-45); } },
    { id: 'sc-snap', label: 'Place in Steps', checked: furnish.snap.value, action: () => setSnap(!furnish.snap.value) }, { sep: true },
    { id: 'sc-back', label: 'Put Everything Back', disabled: !scene.value || !!walking.value, action: () => putBack() },
  ] },
] as any[]);
const places = computed(() => furnish.models.value.filter((m) => m.place));
const own = computed(() => editable.value && furnish.can(chosen.value?.id));
const inLibrary = computed(() => String(from.id ?? '').startsWith('yours:')), saves = computed(() => (!host.save ? 'Save…' : inLibrary.value ? 'Save' : 'Save to Library'));
const saveIt = () => (from.own && host.keep && !furnish.unsaved.value ? keep() : furnish.save());
function setSnap(on: boolean) { furnish.snap.value = on; if (stage.value) stage.value.hands.snap = on; }
const menuData = computed(() => menus.value.map((m) => ({ id: m.id, label: m.label, items: m.items.map((it: any) => (it.sep ? { sep: true } : { id: it.id, label: it.label, key: it.key ?? null, disabled: !!it.disabled, checked: it.checked ?? null })) })));
function runMenu(id: string) { for (const m of menus.value) for (const it of m.items) if (it.id === id) { if (!it.disabled) it.action(); return !it.disabled; } return false; }

const typing = (e: Event) => { const t = e.target as HTMLElement; return t?.matches?.('input, select, textarea, [contenteditable]'); };
function onKey(e: KeyboardEvent) {
  if (!inFront() || typing(e) || e.defaultPrevented) return;
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'o' && !topHosted.value) { e.preventDefault(); fileInput.value?.click(); return; }
  if (question.value) { if (e.key === 'Escape') { question.value.done('cancel'); e.preventDefault(); } return; }
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !walk) {
    const k = e.key.toLowerCase(), id = ({ z: e.shiftKey ? 'redo-menu' : 'undo-menu', d: 'sc-duplicate', s: e.shiftKey ? 'sc-save-as' : 'sc-save', e: e.shiftKey ? 'sc-export' : '', n: 'sc-new' } as Record<string, string>)[k];
    if (id && !e.repeat && !(k === 'n' && topHosted.value)) { e.preventDefault(); runMenu(id); } return;
  }
  if (e.altKey && own.value && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { stage.value?.hands.raise(e.key === 'ArrowUp' ? 0.05 : -0.05); e.preventDefault(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || !scene.value) return;
  if (stage.value?.key(e.code, true)) { e.preventDefault(); return; }
  if (walk) {
    if (e.repeat) return;
    if (e.key === 'Escape') void stopWalking(); else if (e.code === 'KeyC') setEyes(!walk.eyes); else if (e.code === 'KeyG') putDown(); else return;
    e.preventDefault(); return;
  }
  const n = /^Digit([1-9])$/.exec(e.code);
  if (n && views.value[Number(n[1]) - 1]) setView(views.value[Number(n[1]) - 1].id);
  else if (e.key === 'Escape') { if (!stage.value?.hands.drop()) choose(null); }
  else if (own.value && (e.key === 'Backspace' || e.key === 'Delete')) furnish.remove();
  else if (own.value && e.code === 'KeyR') stage.value?.hands.turnBy(e.shiftKey ? -45 : 45);
  else if (own.value && /^Arrow/.test(e.key)) stage.value?.hands.nudge(e.key === 'ArrowRight' ? 0.05 : e.key === 'ArrowLeft' ? -0.05 : 0, e.key === 'ArrowDown' ? 0.05 : e.key === 'ArrowUp' ? -0.05 : 0);
  else if (e.key === 'Enter' && !(e.target as HTMLElement)?.closest?.('button, a, summary')) void startWalking();   // on a button it is the button's
  else if (e.key.toLowerCase() === 'f' && chosen.value) goTo(chosen.value.id);
  else return;
  e.preventDefault();
}
/** The system's own Copy and Paste, which a menu bar outside the page sends too. */
const onCopy = (e: ClipboardEvent) => { if (!inFront() || typing(e as any) || !own.value || String(getSelection() ?? '')) return; if (furnish.copy()) e.preventDefault(); };
const onCut = (e: ClipboardEvent) => { if (!inFront() || typing(e as any) || !own.value) return; if (furnish.copy()) { furnish.remove(); e.preventDefault(); } };
const onPaste = (e: ClipboardEvent) => { if (!inFront() || typing(e as any) || !editable.value || !furnish.hasClip.value) return; void furnish.paste(); e.preventDefault(); };
const onKeyUp = (e: KeyboardEvent) => stage.value?.key(e.code, false), onBlur = () => stage.value?.release();

// ---- the frame -------------------------------------------------------------------------------------------------------
const PANELS = [{ id: 'scenes', name: 'Scenes', title: 'The scenes there are', icon: 'layout-grid' }, { id: 'scene', name: 'This Scene', title: 'What is open, and what stands in it', icon: 'list' }, { id: 'add', name: 'Add', title: 'Put something into the scene', icon: 'plus' }, { id: 'light', name: 'Light and Sound', title: 'The time of day, lights, sound, the entrance and views', icon: 'sun' }] as const;
const DOCK_KEY = 'vrmx-scenes:dock';
const dock = ref(Math.min(480, Math.max(240, Number(localStorage.getItem(DOCK_KEY)) || 300)));
function dragEdge(e: PointerEvent) {
  const x0 = e.clientX, w0 = dock.value, el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  const move = (m: PointerEvent) => { dock.value = Math.min(480, Math.max(240, w0 - (m.clientX - x0))); };
  const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); localStorage.setItem(DOCK_KEY, String(dock.value)); };
  el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
}
const topHosted = computed(() => (shell?.hosted?.value ?? []).includes('scene-top'));
const hint = computed(() => (!scene.value ? '' : walking.value ? 'W A S D to walk, drag to look around, E to use what she stands before. Esc to stop.' : ui.view === 'outside' || ui.view === 'above' || (ui.view === null && !inside.value) ? own.value && !boundTo(chosen.value.id) && !stage.value?.fixed(chosen.value.id) ? 'Drag it to move it, turn it by its ring. R turns it, ⌫ deletes it, ⌘Z takes a step back.' : 'Drag to turn the view, scroll to come closer. Click an object to choose it, double-click to use it.' : 'Drag to look around, scroll or W A S D to move. Click an object to choose it, double-click to use it.'));
const inside = ref(false);
const panelName = computed(() => walking.value && ui.panel !== 'scenes' ? 'Walking' : PANELS.find((p) => p.id === ui.panel)!.name), authorHere = ref(furnish.authorHere0());
function setAuthor(v: string) { furnish.setAuthorHere(v); authorHere.value = v; }

// ---- what a host reads -----------------------------------------------------------------------------------------------
const state = computed(() => ({
  module: MODULE_ID, ready: !!stage.value, busy: ui.loading || null, error: ui.failed || null,
  open: scene.value ? { name: scene.value.name, id: scene.value.id, card: from.id, own: from.own, authors: scene.value.authors, size: scene.value.size, triangles: scene.value.triangles, things: scene.value.things.length, notShown: scene.value.notShown } : null,
  chosen: chosen.value ? { id: chosen.value.id, name: chosen.value.name, kind: chosen.value.kind, state: chosen.value.state, states: chosen.value.states, uses: chosen.value.uses, at: chosen.value.at, turn: chosen.value.turn, own: own.value } : null,
  furnish: furnish.state.value, notice: ui.notice || null, asks: question.value?.title ?? null,
  walking: walking.value, who: { ...people.who.value, coming: people.coming.value || null, kept: people.people.value.map((p) => ({ id: p.id, name: p.name })) }, views: views.value, view: walking.value ? null : ui.view, look: ui.look, panel: ui.panel, scenes: cards.value.length, hosted: [...(shell?.hosted?.value ?? [])],
}));
function listen(get: () => any, fn: (v: any) => void) {
  let queued = false, last = '';
  return watch(get, () => { if (queued) return; queued = true; setTimeout(() => { queued = false; const v = JSON.parse(JSON.stringify(get())), text = JSON.stringify(v); if (text !== last) { last = text; fn(v); } }, 16); }, { deep: true });
}
const plain = (v: any) => JSON.parse(JSON.stringify(v));
const actions: Record<string, (...a: any[]) => any> = {
  document: () => plain(furnish.furnishing?.doc ?? null), openUrl, openScene, openFile, close: closeScene, choose: (id: string | null) => plain(choose(id)), use, setState, goTo, putBack, setView, setLook,
  walk: startWalking, stopWalking, pickWho, forgetWho, openPerson, press, putDown, setEyes, toEntrance,
  newScene, addModel: (id: string, at?: any, settings?: any) => furnish.addModel(id, at ?? null, settings ?? {}), addFile: (f: File, at?: any) => furnish.addFile(f, at ?? null), addLight: () => furnish.addLight(), giveLight: (id: string) => furnish.giveLight(id), put: (id: string, place: any) => { choose(id); return put(place); },
  remove: (id?: string) => furnish.remove(id), duplicate: (id?: string) => furnish.duplicate(id), copy: (id?: string) => furnish.copy(id), paste: () => furnish.paste(), rename: furnish.rename, setSetting: furnish.setSetting, setName: furnish.setName, setHour: furnish.hour,
  setSound: furnish.setSound, addView: furnish.addView, addEntrance: furnish.addEntrance, undo: furnish.undo, redo: furnish.redo, save: (o?: any) => furnish.save(o), exportFile: () => furnish.exportFile(), setSnap, setPanel: (p: Panel) => { ui.panel = p; return p; }, answer: (a: any) => { question.value?.done(a); return true; },
  picture: async (o: any) => base64(await picture(o)), savePicture, keep, runMenu, refresh,
};

// ---- for an AI agent (agent/agent.js), through a host ------------------------------------------------------------------
const agent = createAgent({ kit: furnish.kit, page: {
  scenes: () => cards.value, state: () => ({ busy: ui.loading, asks: question.value?.title ?? null, walking: !!walk || !!entering, held: !!ui.held || !!furnish.furnishing?.session.gesturing, unsaved: furnish.unsaved.value, mine: furnish.state.value.mine, card: from.id }),
  seen: () => stage.value?.pose() ?? null,
  who: () => ({ ...people.who.value, names: people.names(), byName: people.byName }), bring: people.bring,
  somebody: async (id: string, o: any) => { const [{ somebody }, motions, p] = await Promise.all([import('./scene/somebody.js'), import('./stage/walkKit.js').then((k) => k.motions()), people.person(id)]); return { name: p.name, ...await somebody(world, { ...o, body: p.bytes, suit: p.suit, motions, mtoonMaterial: stage.value.host.mtoonMaterial }) }; },
  begin: newScene, open: async (id: string) => { await refresh(); return openScene(id); }, stage: () => stage.value, save: ({ over, by, agent }: { over: boolean; by: string; agent?: string }) => furnish.save({ asNew: !over, by, agent }), base64: (bytes: Uint8Array) => base64(bytes), picture: async () => new Uint8Array(await (await picture({ width: 640, height: 400 })).arrayBuffer()),
} });
/** One call after the other, the next when the one before it is done; but what only reads waits for none. docs/AGENTS.md says what a host gives and gets. */
let line: Promise<any> = Promise.resolve();
actions.agent = (tool: string, given: any, who: string, app?: any, tell?: (done: number, of: number | null, words: string) => void) => {
  // a host that hands something on for an agent says as well what there is, a moment after the page is up
  const run = async () => { await ready; if (app) await hosted; await refresh(); return agent(tool, given, who, app, tell); }; if (BESIDE.includes(tool)) return run();
  const next = line.then(run); line = next.catch(() => {}); return next;
};

/** Something finished from another place of the app (docs/AGENTS.md, "What others hand to it"). One of the host's models comes with its id, and its settings can go on being changed here. With no scene open, one begins for it. */
async function take({ kind, name, url, model, settings, bytes, mark, picture }: { kind: string; name: string; url?: string; model?: string; settings?: Record<string, string>; bytes?: Uint8Array; mark?: string; picture?: Blob | null }) {
  if (kind === 'character') {   // she walks from now on, at once when a scene is open
    await ready; const open = !!scene.value;
    try { const r = await people.bring(bytes ?? new Uint8Array(await (await fetch(url!)).arrayBuffer()), name, { mark, picture }); if (open && !walk) void startWalking(); ui.notice = r.note || (open ? '' : `${r.name} walks through the scenes now. Open one, and press Walk Through.`); return { ok: true, name: r.name }; } catch (e: any) { return { ok: false, message: e?.message ?? String(e) }; }
  }
  await ready; if (model) await hosted; await stopWalking();
  if (!scene.value) { const a: any = await newScene(); if (!a?.ok) return { ok: false, message: a?.failed ?? 'No scene could be begun.' }; }
  if (model) await furnish.refreshModels();
  const id = model ? await furnish.addModel(model, null, settings ?? {}) : url ? await furnish.addFile(new File([await (await fetch(url)).blob()], name)) : null;
  return typeof id === 'string' ? { ok: true, name: world?.about(id)?.name ?? name } : { ok: false, message: ui.notice || 'Something else is being done in Scenes just now. Try it again in a moment.' };
}
// ---- at rest (docs/MORE-MODULES.md) --------------------------------------------------------------------------------------
/** What is open here that somebody could miss; the shell decides by it whether Scenes may rest. */
const mind = () => ({ unsaved: !!scene.value && furnish.unsaved.value, steps: !!furnish.past.value.undo || !!furnish.past.value.redo, busy: !!ui.loading || !!question.value || !!walk || !!entering || !!furnish.making.value });
const resting = {
  mind, get on() { return !!stage.value?.nap.on; }, wake: async () => { await stage.value?.nap.wake(); },
  /** The graphics go, and the scene with its pictures. Its document, the steps to undo and what is chosen stay, and it is read again from them. */
  now() { if (!stage.value) return 'it is not there yet'; const why = stage.value.nap.now(); if (!why) world?.dispose(); return why; },
};
/** Everything that is done here from outside finds the scene there. */
const awake = <T extends (...a: any[]) => any>(fn: T) => (...a: any[]) => (resting.on ? resting.wake().then(() => fn(...a)) : fn(...a));

let takeBack: (() => void) | null = null;
onMounted(async () => {
  installHandle({ ready, state: () => plain(state.value), menus: () => plain(menuData.value), listen: (get, fn) => listen(get, fn), actions: Object.fromEntries(Object.entries(actions).map(([k, fn]) => [k, awake(fn)])), setHost, host: () => ({ parts: Object.keys(host).filter((k) => (host as any)[k]) }), about: (id) => plain(world?.about(id) ?? null), stage: () => stage.value });
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur); document.addEventListener('copy', onCopy); document.addEventListener('cut', onCut); document.addEventListener('paste', onPaste);
  takeBack = shell?.provide?.(MODULE_ID, { openUrl: awake(openUrl), take: awake(take), agent: awake(actions.agent), nap: resting }) ?? null;
  try {
    const s = await createSceneStage(stageHost.value as HTMLElement, { onPick: choose, onUse: useOnStage, onMoved: (list: any, what: string) => furnish.moved(list, what), onHold, bound: boundTo, onView: (v: string | null) => { ui.view = v; inside.value = !!stage.value?.inside; }, onLost: (m: string) => (ui.failed = m), onWalk: walked, onAgain: () => again() });
    stage.value = markRaw(s); s.setActive(inFront());
  } catch (e: any) { console.error('[scene]', e); ui.failed = `This browser can’t draw scenes: ${e?.message ?? e}`; }
  markReady();
  void refresh(); void furnish.refreshModels();
  await people.start(); void upToDate();
});
if (shell?.active) watch(shell.active as any, () => { stage.value?.setActive(inFront()); hush(); if (inFront()) { void refresh(); void furnish.refreshModels(); void upToDate(); } });
onBeforeUnmount(() => {
  takeBack?.(); people.stop();
  window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); document.removeEventListener('copy', onCopy); document.removeEventListener('cut', onCut); document.removeEventListener('paste', onPaste);
  turn++; stage.value?.dispose(); walk?.dispose(); world?.dispose();
});
</script>

<template>
  <div class="app hs sc" :style="{ '--dock': `${dock}px` }" @dragover.prevent="ui.over = true" @dragleave.self="ui.over = false" @drop.prevent="onDrop">
    <main :class="['hs-main', { 'left-out-top': topHosted, 'left-out-dock': !scene }]">
      <header v-if="!topHosted" class="hs-top">
        <MenuBar :menus="menus" />
        <div v-if="shell" class="hs-modules"><component :is="shell.switcher" /></div>
        <div v-else class="hs-title"><span>Scenes</span></div>
      </header>
      <input ref="fileInput" type="file" aria-label="Open a scene" accept=".vrmxs" hidden @change="picked($event, openFile)" />
      <input ref="addInput" type="file" aria-label="Add a file to the scene" accept=".vrmxi,.vrmxw,.glb,.wav,.mp3,.m4a" hidden @change="picked($event, takeFile)" />
      <input ref="whoInput" type="file" aria-label="Open a character’s file" accept=".vrmxa" hidden @change="picked($event, openPerson)" />
      <input ref="soundInput" type="file" aria-label="Choose a sound" accept=".wav,.mp3,.m4a,audio/*" hidden @change="picked($event, furnish.setSound)" />

      <div class="hs-options" role="toolbar" aria-label="How the scene is looked at">
        <span class="hs-opt-title"><Icon name="house" />Scene</span>
        <div v-if="views.length" id="sc-views" class="hs-seg2" role="group" aria-label="View">
          <button v-for="(v, i) in views" :key="v.id" type="button" :data-view="v.id" :class="{ on: ui.view === v.id && !walking }" :aria-pressed="ui.view === v.id && !walking" :title="i < 9 ? `${v.name} (${i + 1})` : v.name" @click="setView(v.id)">{{ v.name }}</button>
        </div>
        <div v-if="scene" id="sc-looks" class="hs-seg2" role="group" aria-label="Look">
          <button v-for="l in LOOKS" :key="l" type="button" :data-look="l" :class="{ on: ui.look === l }" :aria-pressed="ui.look === l" @click="setLook(l)">{{ (LOOK_NAMES as any)[l] }}</button>
        </div>
        <button v-if="scene" id="sc-walk-btn" type="button" :class="['hs-btn', { primary: !walking }]" :disabled="!!ui.loading" :title="walking ? 'Back to looking at the scene (Esc)' : `Walk through the scene as ${people.who.value.name} (Return)`" @click="walking ? stopWalking() : startWalking()"><Icon name="footprints" /><span>{{ walking ? 'Stop Walking' : 'Walk Through' }}</span></button>
        <WhoMenu id="sc-who" :who="people.who.value" :people="people.people.value" :coming="people.coming.value" :ready="!!stage && !ui.loading" label="Who walks through the scene" title="Who walks through the scene. Nothing of it is saved into the scene" use="Use in Scenes" @pick="pickWho" @forget="forgetWho" @open="whoInput?.click()" />
        <span class="grow"></span>
        <button v-if="scene" id="sc-picture-btn" type="button" class="hs-btn" aria-label="Save Picture" title="Save what you see as a picture" @click="savePicture"><Icon name="image" /><span>Save Picture</span></button>
      </div>

      <nav class="hs-rail" aria-label="Panels">
        <button v-for="p in PANELS" :id="`sc-panel-${p.id}`" :key="p.id" type="button" :class="['hs-slot', { on: ui.panel === p.id }]" :disabled="p.id !== 'scenes' && !scene" :title="p.title" :aria-label="p.name" :aria-pressed="ui.panel === p.id" @click="ui.panel = p.id"><Icon :name="p.icon" /></button>
      </nav>

      <section :class="['hs-stage', 'sc-stage', { over: ui.over }]" aria-label="The scene">
        <div ref="stageHost" class="stage-canvas"></div>
        <div v-if="ui.loading" class="stage-message" role="status">{{ ui.loading }}</div>
        <div v-else-if="ui.failed" id="sc-problem" class="sc-problem" role="alert"><p>{{ ui.failed }}</p><button type="button" class="hs-btn" @click="ui.failed = ''">OK</button></div>
        <div v-else-if="!scene" class="sc-start">
          <h1>Scenes</h1>
          <p>A scene is a whole place in one file (.vrmxs). Look around in it, step inside, open its doors, light its lamps and furnish it. Drop a file here, choose one, or begin your own.</p>
          <div class="sc-new">
            <button v-for="p in places" :key="p.id" type="button" class="hs-btn primary" :data-new="p.id" :title="p.about" @click="newScene(p.id)"><Icon name="house" /><span>New {{ p.name }}</span></button>
            <button id="sc-new-btn" type="button" :class="['hs-btn', { primary: !places.length }]" @click="newScene()"><Icon name="plus" /><span>New Empty Scene</span></button>
            <button id="sc-open-btn" type="button" class="hs-btn" @click="fileInput?.click()"><Icon name="folder-open" /><span>Open Scene File…</span></button>
          </div>
          <SceneCards :scenes="cards" :open="from.id" :busy="!!ui.loading" large @open="openScene" />
        </div>
        <div v-if="walking && !ui.loading && !ui.failed && (walking.offer || walking.has.length)" id="sc-offer" class="sc-bar sc-offer" role="status">
          <template v-if="walking.offer">
            <button id="sc-offer-do" type="button" class="hs-btn primary" @click="press('KeyE')"><kbd>E</kbd><span>{{ walking.offer.label }}</span></button>
            <button v-if="walking.offer.more.length" type="button" class="hs-btn" @click="press('KeyQ')"><kbd>Q</kbd><span>{{ walking.offer.more[0] }}</span></button>
            <span class="name">{{ walking.offer.of }}</span>
          </template>
          <button v-if="walking.has.length" id="sc-offer-down" type="button" class="hs-btn" @click="putDown()"><kbd>G</kbd><span>Put Down {{ walking.has[0].name }}</span></button>
        </div>
        <div v-else-if="chosen && !ui.loading && !ui.failed" id="sc-bar" class="sc-bar" role="group" :aria-label="chosen.name">
          <span class="name">{{ chosen.name }}</span>
          <button v-for="u in chosen.uses" :key="u.verb" type="button" class="hs-btn primary" @click="use(chosen.id, u.verb)">{{ u.label }}</button>
          <button type="button" class="hs-btn" title="Come close to it (F)" @click="goTo(chosen.id)">Go There</button>
          <template v-if="own"><button v-if="chosen.kind !== 'light'" id="sc-bar-turn" type="button" class="hs-btn" title="Turn it (R)" aria-label="Turn it" @click="stage?.hands.turnBy(45)"><Icon name="rotate-cw" /></button><button id="sc-bar-delete" type="button" class="hs-btn" title="Take it out of the scene (⌫)" aria-label="Delete" @click="furnish.remove()"><Icon name="trash-2" /></button></template>
        </div>
        <div v-if="question" id="sc-ask" class="sc-ask" role="dialog" aria-modal="true" :aria-label="question.title"><div>
          <h3>{{ question.title }}</h3><p>{{ question.text }}</p>
          <div class="sc-buttons">
            <button type="button" class="hs-btn" data-answer="cancel" @click="question.done('cancel')">Cancel</button>
            <button v-if="question.no" type="button" class="hs-btn" data-answer="no" @click="question.done('no')">{{ question.no }}</button>
            <button type="button" class="hs-btn primary" data-answer="yes" @click="question.done('yes')">{{ question.yes }}</button>
          </div>
        </div></div>
      </section>

      <!-- with nothing open the stage lists the scenes itself -->
      <div v-if="scene" class="hs-edge" role="separator" aria-orientation="vertical" aria-label="Dock width" @pointerdown="dragEdge"></div>

      <aside v-if="scene" class="hs-dock sc-dock" :aria-label="panelName">
        <div class="hs-panel hs-right">
          <div class="hs-tabs"><button type="button" class="on">{{ panelName }}</button></div>
          <div class="hs-panel-body">
            <WalkPanel v-if="walking && ui.panel !== 'scenes'" :walk="walking" :name="people.who.value.name" @stop="stopWalking" @back="toEntrance" @eyes="setEyes" @down="putDown" />
            <ScenePanel v-else-if="ui.panel === 'scene' && scene" :scene="scene" :chosen="chosen" :can-keep="!!host.keep && from.own && !furnish.unsaved.value" :can-save="editable" :saves="saves" :unsaved="furnish.unsaved.value" :kept="ui.kept" :editable="editable" :author="host.author ? null : authorHere"
              :settings="furnish.settings.value?.of === chosen?.id ? furnish.settings.value?.list ?? null : null" :gone="furnish.settings.value?.of === chosen?.id && !!furnish.settings.value?.gone" :making="!!furnish.making.value" @choose="choose" @go="goTo" @use="use" @state="setState" @keep="keep" @save="saveIt" @name="furnish.setName" @author="setAuthor"
              @rename="furnish.rename" @put="put" @copy="furnish.duplicate()" @remove="furnish.remove()" @set="(n, v) => chosen && furnish.setSetting(chosen.id, n, v)" @light="(p) => chosen && furnish.setLight(chosen.id, p)" @begin="furnish.begin" @end="furnish.end" />
            <AddPanel v-else-if="ui.panel === 'add' && scene" :models="furnish.models.value" :making="furnish.making.value" @add="(id) => furnish.addModel(id)" @light="furnish.addLight()" @file="addInput?.click()" />
            <LightPanel v-else-if="ui.panel === 'light' && scene" :light="furnish.light.value" :points="scene.points" :chosen="chosen?.id ?? null" @begin="furnish.begin" @end="furnish.end" @hour="furnish.hour" @choose="choose" @add-light="furnish.addLight()" @sound="soundInput?.click()"
              @no-sound="furnish.setSound(null)" @volume="furnish.setVolume" @add-view="furnish.addView()" @view="(id) => setView(`camera:${id}`)" @remove-view="furnish.remove" @entrance="furnish.addEntrance()" />
            <div v-else class="hs-section">
              <SceneCards :scenes="cards" :open="from.id" :busy="!!ui.loading" @open="openScene" />
              <p v-if="!cards.length" class="sc-text">No scenes are listed here. Open a scene file (.vrmxs), or drop one on the stage.</p>
              <div class="sc-buttons"><button type="button" class="hs-btn" @click="fileInput?.click()"><Icon name="folder-open" /><span>Open Scene File…</span></button></div>
            </div>
          </div>
        </div>
      </aside>

      <footer class="hs-status">
        <span v-if="scene" id="sc-name">{{ scene.name }}</span>
        <span v-if="scene">{{ scene.things.length }} objects</span>
        <span class="msg">{{ ui.held || ui.notice || (furnish.making.value ? `Making “${furnish.making.value}”…` : hint) }}</span>
      </footer>
    </main>
  </div>
</template>
