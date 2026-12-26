<script setup lang="ts">
// The shell: one module in front, the others kept as they were (mounted once, then only hidden). Each module draws the
// whole window, its own menus and tools included, and shows the shell's selector in its top row (docs/avatar/DESIGN.md §2).
import { computed, defineAsyncComponent, markRaw, onBeforeUnmount, onMounted, provide, ref, shallowReactive, watch } from 'vue';
import { MODULES } from './modules';
import { SHELL_KEY, type StudioShell } from './shell';
import { placeAt, placesOf } from './places.js';
import ModuleSwitch from './ModuleSwitch.vue';
import VisitBar from './VisitBar.vue';
import { createNaps } from './naps.js';

const asked = new URLSearchParams(location.search).get('module');
const places = placesOf(MODULES);
const active = ref(MODULES.find((m) => m.id === asked)?.id ?? places.find((p) => p.id === asked)?.module ?? MODULES[0].id);
const opened = ref(new Set([active.value]));
// A module starts once the page has drawn its first frame, its own dark. On a very first start, asking for the graphics
// card holds the page for about 2 seconds, and until something is drawn the window stays white. The timer is for a page
// nobody sees, which draws no frames.
const drawn = new Promise<void>((done) => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 250); });
const views = Object.fromEntries(MODULES.map((m) => [m.id, markRaw(defineAsyncComponent(() => drawn.then(m.load)))]));
// a host's own controls in place of parts of the page (?hosted=switcher,top,…): the shell keeps the list, the modules read it
const listOf = (v: unknown) => (Array.isArray(v) ? v : String(v ?? '').split(',')).map((x) => String(x).trim()).filter(Boolean);
const hosted = ref<string[]>(listOf(new URLSearchParams(location.search).get('hosted')));

function setTitle() {
  const m = MODULES.find((x) => x.id === active.value);
  document.title = m ? `${m.title} · VRMX Studio` : 'VRMX Studio';
}
// where one is, in the address, so that a reload comes back to it: the module, or the entry when that says more
function setAddress() {
  const url = new URL(location.href), at = places.find((p) => p.id === place.value);
  url.searchParams.set('module', at && at.module === active.value ? at.id : active.value);
  history.replaceState(history.state, '', url);
}

function open(id: string) {
  if (!MODULES.some((m) => m.id === id) || id === active.value) return;
  naps.came(id, active.value);
  active.value = id;
  opened.value = new Set([...opened.value, id]);
  setTitle();
}
/** To one of the selector's entries: its module in front, showing what the entry is for. */
async function go(id: string) {
  const p = places.find((x) => x.id === id);
  if (!p) return;
  open(p.module);
  (await handle(p.module))?.showPlace?.(id);
}

// the modules' handles (shell.ts): offered once a module is mounted; asking mounts it hidden and waits for its offer
const handles = shallowReactive(new Map<string, any>());
const waiting = new Map<string, ((h: object | null) => void)[]>();
function offer(id: string, handle: object) {
  handles.set(id, handle);
  for (const done of waiting.get(id) || []) done(handle);
  waiting.delete(id);
  return () => { if (handles.get(id) === handle) handles.delete(id); };
}
/** Awake: whoever asks a place for something finds its graphics there (naps.js). */
async function handle<T = any>(id: string): Promise<T | null> {
  if (id !== active.value || document.hidden) naps.asked(id);
  const h = await there<any>(id);
  try { await h?.nap?.wake(); } catch (e) { console.error(`[shell] ${id}:`, e); }
  return h;
}
function there<T = any>(id: string): Promise<T | null> {
  if (handles.has(id)) return Promise.resolve(handles.get(id) as T);
  if (!MODULES.some((m) => m.id === id)) return Promise.resolve(null);
  opened.value = new Set([...opened.value, id]); // mounted, still hidden
  return new Promise((resolve) => {
    const done = (h: object | null) => { clearTimeout(timer); resolve(h as T | null); };
    const timer = setTimeout(() => { waiting.set(id, (waiting.get(id) || []).filter((d) => d !== done)); resolve(null); }, 30000);
    waiting.set(id, [...(waiting.get(id) || []), done]);
  });
}

// places nobody has looked at for a while let go of their graphics, and make them anew when they are needed again
const naps = createNaps({ handle: (id) => handles.get(id) ?? null, opened: () => [...opened.value], front: () => active.value });
const napTimer = setInterval(() => naps.check(), 30_000);
const onSight = () => naps.away(document.hidden);
document.addEventListener('visibilitychange', onSight); onSight();
onBeforeUnmount(() => { clearInterval(napTimer); document.removeEventListener('visibilitychange', onSight); });

/** The handle of a module that is there already. */
const offered = <T = any>(id: string): T | null => handles.get(id) ?? null;

// the entry that is lit; a module behind two of them says which (its handle's place())
const place = computed(() => placeAt(places, active.value, handles.get(active.value)?.place?.() ?? null));
watch([active, place], setAddress);

provide<StudioShell>(SHELL_KEY, { modules: MODULES, active, open, places, place, go, switcher: markRaw(ModuleSwitch), visitBar: markRaw(VisitBar), provide: offer, handle, offered, hosted });

// window.__studio: the shell's handle for a host (VRMX Studio on the Mac shows its own module selector) and sessions.
// onModule(fn) hears fn(id) whenever another module comes to the front; never reload the page to switch.
// places, place, go(id) and onPlace(fn) are the same for the selector's entries, which is what a host's own selector shows.
const moduleListeners = new Set<(id: string) => void>(), placeListeners = new Set<(id: string | null) => void>();
const tell = <T,>(to: Set<(v: T) => void>, v: T) => { for (const fn of [...to]) { try { fn(v); } catch (e) { console.error(e); } } };
watch(active, (id) => tell(moduleListeners, id));
watch(place, (id) => tell(placeListeners, id));
(window as any).__studio = {
  modules: MODULES.map(({ id, name, title, icon }) => ({ id, name, title, icon })),
  get active() { return active.value; },
  open,
  onModule(fn: (id: string) => void) { moduleListeners.add(fn); return () => moduleListeners.delete(fn); },
  places: places.map(({ id, name, title, icon, module }) => ({ id, name, title, icon, module })),
  get place() { return place.value; },
  go,
  onPlace(fn: (id: string | null) => void) { placeListeners.add(fn); return () => placeListeners.delete(fn); },
  // places at rest (naps.js): naps.check({ short: true }) when the computer runs short of memory → [{ id, rests, why }]
  naps,
  get hosted() { return [...hosted.value]; },
  setHosted(parts: string[]) { hosted.value = listOf(parts); },
  // what a module offers the others (shell.ts handle): for a host, which reaches a module that is not in front
  // (it is mounted hidden first if it has not been opened); null for a module that offers nothing
  handle,
};

// ⌥1, ⌥2 … go to the selector's entries, in its order (e.code: ⌥ changes e.key on a Mac)
function onKey(e: KeyboardEvent) {
  if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.repeat) return;
  const n = /^Digit([1-9])$/.exec(e.code);
  if (!n || !places[Number(n[1]) - 1]) return;
  e.preventDefault();
  go(places[Number(n[1]) - 1].id);
}
onMounted(() => { setTitle(); window.addEventListener('keydown', onKey, true); if (asked && asked !== active.value && places.some((p) => p.id === asked)) go(asked); });
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true));
</script>

<template>
  <template v-for="m in MODULES" :key="m.id">
    <div v-if="opened.has(m.id)" v-show="m.id === active" class="shell-module" :data-module="m.id">
      <component :is="views[m.id]" />
    </div>
  </template>
</template>

<style>
html, body, #app { height: 100%; margin: 0; }
.shell-module { height: 100%; }
</style>
