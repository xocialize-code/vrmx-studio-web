<script setup lang="ts">
// Scenes: a room, a street, a place with everything in it, opened from one file (VRMX-S) and looked at with the VRMX
// Engine. vrmx-studio's plan for scenes, step 2: looking. The frame is the hair designer's regions at its sizes, as the
// other modules'. A host lends it the scenes it has (docs/scene/HOST.md); on the web a file is opened or dropped in.
import { computed, inject, markRaw, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch, type Component } from 'vue';
import MenuBar from '@hair/components/MenuBar.vue';
import Icon from '@/components/Icon.vue';
import { openWorld } from './scene/world.js';
import { problemOf } from './scene/words.js';
import { createSceneStage } from './stage/stage.js';
import { LOOKS, LOOK_NAMES } from './stage/looks.js';
import { viewList } from './stage/views.js';
import { installHandle } from './handle.js';
import SceneCards, { type SceneCard } from './panels/SceneCards.vue';
import ScenePanel from './panels/ScenePanel.vue';

const MODULE_ID = 'scene';
const shell = inject<{ switcher: Component; active?: { value: string }; hosted?: { value: string[] }; provide?: (id: string, h: object) => () => void } | null>('vrmx-studio-shell', null);
const inFront = () => !shell?.active || shell.active.value === MODULE_ID;

// ---- the host ------------------------------------------------------------------------------------------------------
/** open: the scene's file, as an address this page may read; keep: the open file goes into the host's Library (picture: what is seen now, a PNG; base64: the file, when the page was given it and not the host). */
interface Host { scenes?: () => Promise<SceneCard[]>; open?: (id: string) => Promise<{ url?: string; name?: string; failed?: string }>; keep?: (o: { name: string; id: string; authors: string[]; picture: string | null; base64: string | null }) => Promise<{ kept?: string; id?: string; failed?: string; cancelled?: boolean }> }
const host = reactive<Host>({}) as Host;
function setHost(parts: Host) {
  const was: any = {};
  for (const [k, v] of Object.entries(parts)) { was[k] = (host as any)[k]; (host as any)[k] = v; }
  void refresh();
  return () => { Object.assign(host, was); void refresh(); };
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
const from = reactive({ id: null as string | null, own: false, name: '' });
let given: File | null = null; // the file somebody chose or dropped here, for `keep`
let address: string | null = null; // or where the file was read from
const ui = reactive({ panel: 'scenes' as 'scenes' | 'scene', view: null as string | null, look: 'finished', loading: '', failed: '', notice: '', kept: '', over: false });
let world: any = null, turn = 0;
let markReady: () => void = () => {};
const ready = new Promise<void>((done) => { markReady = done; });
const views = computed(() => (scene.value ? viewList(scene.value.views, scene.value.entrance) : []));

/** Open a scene's bytes. id: what the host calls it; own: a file of the person's that isn't in the host's Library. */
async function openBytes(bytes: Uint8Array, o: { name?: string; id?: string | null; own?: boolean; file?: File; url?: string } = {}) {
  const mine = ++turn;
  await ready;
  if (!stage.value) return { failed: ui.failed };
  ui.failed = ''; ui.notice = ''; ui.kept = '';
  try {
    const next = await openWorld(bytes, { onStep: (what) => { if (mine === turn) ui.loading = what; } });
    if (mine !== turn) { next.dispose(); return { failed: 'another scene was opened meanwhile' }; }
    const old = world;
    choose(null); world = markRaw(next); scene.value = world.describe();
    Object.assign(from, { id: o.id ?? null, own: !!o.own, name: o.name ?? scene.value.name }); given = o.file ?? null; address = o.url ?? null;
    ui.panel = 'scene';
    ui.loading = 'Drawing it…';
    await stage.value.show(world);
    old?.dispose();
    return { ok: true, name: scene.value.name };
  } catch (e: any) {
    if (mine !== turn) return { failed: 'another scene was opened meanwhile' };
    console.warn('[scene]', e);
    ui.failed = problemOf(e);
    return { failed: ui.failed };
  } finally { if (mine === turn) ui.loading = ''; }
}
async function openUrl({ url, name, id = null, own = false }: { url: string; name?: string; id?: string | null; own?: boolean }) {
  const mine = ++turn;
  ui.loading = 'Opening…';
  let bytes: Uint8Array;
  try { const res = await fetch(url); if (!res.ok) throw new Error(`the file can’t be read (${res.status})`); bytes = new Uint8Array(await res.arrayBuffer()); } catch (e: any) {
    if (mine === turn) { ui.loading = ''; ui.failed = problemOf(e); }
    return { failed: problemOf(e) };
  }
  return mine === turn ? openBytes(bytes, { name, id, own, url }) : { failed: 'another scene was opened meanwhile' };
}
async function openFile(file: File) { ui.loading = 'Opening…'; return openBytes(new Uint8Array(await file.arrayBuffer()), { name: file.name.replace(/\.vrmxs$/i, ''), own: true, file }); }
/** The graphics card was lost and with it the scene's pictures: read the file again, and put things and the view as they were. */
async function again() {
  const { id, own, name } = from, was = scene.value?.things.map((t: any) => [t.id, t.state]) ?? [], view = ui.view, a: any = given ? await openFile(given) : address ? await openUrl({ url: address, name, id, own }) : null;
  if (!a?.ok) return;
  for (const [thing, state] of was) if (state && world.about(thing)?.state !== state) world.setState(thing, state);
  if (view) stage.value?.setView(view, { atOnce: true });
  told();
}
/** One of the host's. */
async function openScene(id: string) {
  ui.loading = 'Opening…';
  let there: any; try { there = await host.open?.(id); } catch (e: any) { there = { failed: e?.message ?? String(e) }; }
  if (!there?.url) { ui.loading = ''; ui.failed = there?.failed ? `This scene can’t be opened: ${there.failed}` : 'This scene isn’t there any more.'; void refresh(); return { failed: ui.failed }; }
  return openUrl({ url: there.url, name: there.name, id });
}
async function closeScene() {
  turn++; ui.loading = ''; ui.failed = ''; ui.notice = ''; ui.kept = '';
  choose(null); await stage.value?.show(null); world?.dispose(); world = null; scene.value = null; ui.panel = 'scenes'; ui.view = null;
  Object.assign(from, { id: null, own: false, name: '' }); given = null; address = null;
  void refresh();
}

// ---- its things ------------------------------------------------------------------------------------------------------
function choose(id: string | null) { chosen.value = id && world ? world.about(id) : null; stage.value?.select(chosen.value?.id ?? null); if (chosen.value) ui.panel = 'scene'; return chosen.value; }
/** Something was done to a thing: the lists say so, and the view is drawn anew. */
function told() { if (!world) return; const d = world.describe(); scene.value = d; if (chosen.value) chosen.value = world.about(chosen.value.id); stage.value?.changed(); }
function use(id: string, verb?: string) { const done = !!world?.use(id, verb); if (done) told(); return done; }
function setState(id: string, state: string) { const done = !!world?.setState(id, state); told(); return done; }
function putBack() { if (!world) return; world.reset(); told(); }
function useOnStage(id: string) { choose(id); use(id); }

// ---- how it is looked at ---------------------------------------------------------------------------------------------
const setView = (id: string) => !!stage.value?.setView(id);
const goTo = (id: string) => { if (chosen.value?.id !== id) choose(id); return !!stage.value?.goTo(id); };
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
async function keep() {
  if (!host.keep || !from.own) return;
  let a: any; try { a = await host.keep({ name: scene.value.name || from.name, id: scene.value.id, authors: scene.value.authors, picture: await base64(await picture({ width: 640, height: 400 })), base64: given ? await base64(given) : null }); } catch (e: any) { a = { failed: e?.message ?? String(e) }; }
  if (a?.kept) { from.own = false; from.id = a.id ?? null; ui.kept = `Kept in your Library as “${a.kept}”.`; await refresh(); } else if (!a?.cancelled) ui.kept = `It wasn’t kept: ${a?.failed ?? 'no answer'}.`;
  return a;
}

// ---- files -----------------------------------------------------------------------------------------------------------
const fileInput = ref<HTMLInputElement | null>(null);
function onFile(e: Event) { const el = e.target as HTMLInputElement, f = el.files?.[0]; el.value = ''; if (f) void openFile(f); }
function onDrop(e: DragEvent) { ui.over = false; const f = e.dataTransfer?.files?.[0]; if (f) void openFile(f); }

// ---- menus and keys --------------------------------------------------------------------------------------------------
const menus = computed(() => [
  { id: 'file', label: 'File', items: [
    { id: 'sc-open', label: 'Open Scene File…', key: '⌘O', action: () => fileInput.value?.click() },
    { id: 'sc-close', label: 'Close Scene', disabled: !scene.value, action: () => void closeScene() }, { sep: true },
    { id: 'sc-picture', label: 'Save Picture…', disabled: !scene.value, action: () => void savePicture() },
    ...(host.keep ? [{ id: 'sc-keep', label: 'Keep in Library', disabled: !scene.value || !from.own, action: () => void keep() }] : []),
  ] },
  { id: 'view', label: 'View', items: [
    ...views.value.map((v, i) => ({ id: `sc-view-${v.id}`, label: v.name, key: i < 9 ? String(i + 1) : undefined, checked: ui.view === v.id, action: () => { setView(v.id); } })),
    ...(views.value.length ? [{ sep: true }] : []),
    ...(LOOKS as string[]).map((l) => ({ id: `sc-look-${l}`, label: (LOOK_NAMES as any)[l], checked: ui.look === l, action: () => { setLook(l); } })),
  ] },
  { id: 'object', label: 'Object', items: [
    ...(chosen.value?.uses ?? []).map((u: any) => ({ id: `sc-use-${u.verb}`, label: u.label, action: () => { use(chosen.value.id, u.verb); } })),
    { id: 'sc-go', label: 'Go There', key: 'F', disabled: !chosen.value, action: () => { goTo(chosen.value.id); } }, { sep: true },
    { id: 'sc-back', label: 'Put Everything Back', disabled: !scene.value, action: () => putBack() },
  ] },
] as any[]);
const menuData = computed(() => menus.value.map((m) => ({ id: m.id, label: m.label, items: m.items.map((it: any) => (it.sep ? { sep: true } : { id: it.id, label: it.label, key: it.key ?? null, disabled: !!it.disabled, checked: it.checked ?? null })) })));
function runMenu(id: string) { for (const m of menus.value) for (const it of m.items) if (it.id === id) { if (!it.disabled) it.action(); return !it.disabled; } return false; }

const typing = (e: KeyboardEvent) => { const t = e.target as HTMLElement; return t?.matches?.('input, select, textarea, [contenteditable]'); };
function onKey(e: KeyboardEvent) {
  if (!inFront() || typing(e) || e.defaultPrevented) return;
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'o' && !topHosted.value) { e.preventDefault(); fileInput.value?.click(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || !scene.value) return;
  if (stage.value?.key(e.code, true)) { e.preventDefault(); return; }
  const n = /^Digit([1-9])$/.exec(e.code);
  if (n && views.value[Number(n[1]) - 1]) setView(views.value[Number(n[1]) - 1].id);
  else if (e.key === 'Escape') choose(null);
  else if (e.key.toLowerCase() === 'f' && chosen.value) goTo(chosen.value.id);
  else return;
  e.preventDefault();
}
const onKeyUp = (e: KeyboardEvent) => stage.value?.key(e.code, false), onBlur = () => stage.value?.release();

// ---- the frame -------------------------------------------------------------------------------------------------------
const PANELS = [{ id: 'scenes', name: 'Scenes', title: 'The scenes there are', icon: 'layout-grid' }, { id: 'scene', name: 'This Scene', title: 'What is open, and what stands in it', icon: 'list' }] as const;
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
const hint = computed(() => (!scene.value ? '' : ui.view === 'outside' || ui.view === 'above' || (ui.view === null && !inside.value) ? 'Drag to turn it, scroll to come closer. Click an object to choose it, double-click to use it.' : 'Drag to look around, scroll or W A S D to move. Click an object to choose it, double-click to use it.'));
const inside = ref(false);

// ---- what a host reads -----------------------------------------------------------------------------------------------
const state = computed(() => ({
  module: MODULE_ID, ready: !!stage.value, busy: ui.loading || null, error: ui.failed || null,
  open: scene.value ? { name: scene.value.name, id: scene.value.id, card: from.id, own: from.own, authors: scene.value.authors, size: scene.value.size, triangles: scene.value.triangles, things: scene.value.things.length, notShown: scene.value.notShown } : null,
  chosen: chosen.value ? { id: chosen.value.id, name: chosen.value.name, state: chosen.value.state, states: chosen.value.states, uses: chosen.value.uses } : null,
  views: views.value, view: ui.view, look: ui.look, panel: ui.panel, scenes: cards.value.length, hosted: [...(shell?.hosted?.value ?? [])],
}));
function listen(get: () => any, fn: (v: any) => void) {
  let queued = false, last = '';
  return watch(get, () => { if (queued) return; queued = true; setTimeout(() => { queued = false; const v = JSON.parse(JSON.stringify(get())), text = JSON.stringify(v); if (text !== last) { last = text; fn(v); } }, 16); }, { deep: true });
}
const plain = (v: any) => JSON.parse(JSON.stringify(v));
const base64 = async (blob: Blob) => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const actions: Record<string, (...a: any[]) => any> = {
  openUrl, openScene, openFile, close: closeScene, choose: (id: string | null) => plain(choose(id)), use, setState, goTo, putBack, setView, setLook,
  picture: async (o: any) => base64(await picture(o)), savePicture, keep, runMenu, refresh,
};

let takeBack: (() => void) | null = null;
onMounted(async () => {
  installHandle({ ready, state: () => plain(state.value), menus: () => plain(menuData.value), listen: (get, fn) => listen(get, fn), actions, setHost, host: () => ({ parts: Object.keys(host).filter((k) => (host as any)[k]) }), about: (id) => plain(world?.about(id) ?? null), stage: () => stage.value });
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur);
  takeBack = shell?.provide?.(MODULE_ID, { openUrl }) ?? null;
  try {
    const s = await createSceneStage(stageHost.value as HTMLElement, { onPick: choose, onUse: useOnStage, onView: (v: string | null) => { ui.view = v; inside.value = !!stage.value?.inside; }, onLost: (m: string) => (ui.failed = m), onAgain: () => void again() });
    stage.value = markRaw(s); s.setActive(inFront());
  } catch (e: any) { console.error('[scene]', e); ui.failed = `This browser can’t draw scenes: ${e?.message ?? e}`; }
  markReady();
  void refresh();
});
if (shell?.active) watch(shell.active as any, () => { stage.value?.setActive(inFront()); if (inFront()) void refresh(); });
onBeforeUnmount(() => {
  takeBack?.();
  window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur);
  turn++; stage.value?.dispose(); world?.dispose();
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
      <input ref="fileInput" type="file" aria-label="Open a scene" accept=".vrmxs" hidden @change="onFile" />

      <div class="hs-options" role="toolbar" aria-label="How the scene is looked at">
        <span class="hs-opt-title"><Icon name="house" />Scene</span>
        <div v-if="views.length" id="sc-views" class="hs-seg2" role="group" aria-label="View">
          <button v-for="(v, i) in views" :key="v.id" type="button" :data-view="v.id" :class="{ on: ui.view === v.id }" :aria-pressed="ui.view === v.id" :title="i < 9 ? `${v.name} (${i + 1})` : v.name" @click="setView(v.id)">{{ v.name }}</button>
        </div>
        <div v-if="scene" id="sc-looks" class="hs-seg2" role="group" aria-label="Look">
          <button v-for="l in LOOKS" :key="l" type="button" :data-look="l" :class="{ on: ui.look === l }" :aria-pressed="ui.look === l" @click="setLook(l)">{{ (LOOK_NAMES as any)[l] }}</button>
        </div>
        <span class="grow"></span>
        <button v-if="scene" id="sc-picture-btn" type="button" class="hs-btn" title="Save what you see as a picture" @click="savePicture"><Icon name="image" /><span>Save Picture</span></button>
      </div>

      <nav class="hs-rail" aria-label="Panels">
        <button v-for="p in PANELS" :id="`sc-panel-${p.id}`" :key="p.id" type="button" :class="['hs-slot', { on: ui.panel === p.id }]" :disabled="p.id === 'scene' && !scene" :title="p.title" :aria-label="p.name" :aria-pressed="ui.panel === p.id" @click="ui.panel = p.id"><Icon :name="p.icon" /></button>
      </nav>

      <section :class="['hs-stage', 'sc-stage', { over: ui.over }]" aria-label="The scene">
        <div ref="stageHost" class="stage-canvas"></div>
        <div v-if="ui.loading" class="stage-message" role="status">{{ ui.loading }}</div>
        <div v-else-if="ui.failed" id="sc-problem" class="sc-problem" role="alert"><p>{{ ui.failed }}</p><button type="button" class="hs-btn" @click="ui.failed = ''">OK</button></div>
        <div v-else-if="!scene" class="sc-start">
          <h1>Open a Scene</h1>
          <SceneCards :scenes="cards" :open="from.id" :busy="!!ui.loading" large @open="openScene" />
          <p>A scene is a whole place in one file (.vrmxs). Look around in it, step inside, open its doors and light its lamps. Drop a file here, or choose one.</p>
          <button id="sc-open-btn" type="button" class="hs-btn primary" @click="fileInput?.click()"><Icon name="folder-open" /><span>Open Scene File…</span></button>
        </div>
        <div v-if="chosen && !ui.loading && !ui.failed" id="sc-bar" class="sc-bar" role="group" :aria-label="chosen.name">
          <span class="name">{{ chosen.name }}</span>
          <button v-for="u in chosen.uses" :key="u.verb" type="button" class="hs-btn primary" @click="use(chosen.id, u.verb)">{{ u.label }}</button>
          <button type="button" class="hs-btn" title="Come close to it (F)" @click="goTo(chosen.id)">Go There</button>
        </div>
      </section>

      <!-- with nothing open the stage lists the scenes itself -->
      <div v-if="scene" class="hs-edge" role="separator" aria-orientation="vertical" aria-label="Dock width" @pointerdown="dragEdge"></div>

      <aside v-if="scene" class="hs-dock sc-dock" :aria-label="ui.panel === 'scene' ? 'This Scene' : 'Scenes'">
        <div class="hs-panel hs-right">
          <div class="hs-tabs"><button type="button" class="on">{{ ui.panel === 'scene' ? 'This Scene' : 'Scenes' }}</button></div>
          <div class="hs-panel-body">
            <ScenePanel v-if="ui.panel === 'scene' && scene" :scene="scene" :chosen="chosen" :can-keep="!!host.keep && from.own" :kept="ui.kept" @choose="choose" @go="goTo" @use="use" @state="setState" @keep="keep" />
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
        <span class="msg">{{ ui.notice || hint }}</span>
      </footer>
    </main>
  </div>
</template>
