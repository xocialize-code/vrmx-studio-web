<script setup lang="ts">
// The shell: one module in front, the others kept as they were (mounted once, then only hidden). Each module draws the
// whole window, its own menus and tools included, and shows the shell's selector in its top row (docs/avatar/DESIGN.md §2).
import { defineAsyncComponent, markRaw, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue';
import { MODULES } from './modules';
import { SHELL_KEY, type StudioShell } from './shell';
import ModuleSwitch from './ModuleSwitch.vue';

const asked = new URLSearchParams(location.search).get('module');
const active = ref(MODULES.find((m) => m.id === asked)?.id ?? MODULES[0].id);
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

function open(id: string) {
  if (!MODULES.some((m) => m.id === id) || id === active.value) return;
  active.value = id;
  opened.value = new Set([...opened.value, id]);
  const url = new URL(location.href);
  url.searchParams.set('module', id);
  history.replaceState(history.state, '', url);
  setTitle();
}

// the modules' handles (shell.ts): offered once a module is mounted; asking mounts it hidden and waits for its offer
const handles = new Map<string, object>();
const waiting = new Map<string, ((h: object | null) => void)[]>();
function offer(id: string, handle: object) {
  handles.set(id, handle);
  for (const done of waiting.get(id) || []) done(handle);
  waiting.delete(id);
  return () => { if (handles.get(id) === handle) handles.delete(id); };
}
function handle<T = any>(id: string): Promise<T | null> {
  if (handles.has(id)) return Promise.resolve(handles.get(id) as T);
  if (!MODULES.some((m) => m.id === id)) return Promise.resolve(null);
  opened.value = new Set([...opened.value, id]); // mounted, still hidden
  return new Promise((resolve) => {
    const done = (h: object | null) => { clearTimeout(timer); resolve(h as T | null); };
    const timer = setTimeout(() => { waiting.set(id, (waiting.get(id) || []).filter((d) => d !== done)); resolve(null); }, 30000);
    waiting.set(id, [...(waiting.get(id) || []), done]);
  });
}

provide<StudioShell>(SHELL_KEY, { modules: MODULES, active, open, switcher: markRaw(ModuleSwitch), provide: offer, handle, hosted });

// window.__studio: the shell's handle for a host (VRMX Studio on the Mac shows its own module selector) and sessions.
// onModule(fn) hears fn(id) whenever another module comes to the front; never reload the page to switch.
const moduleListeners = new Set<(id: string) => void>();
watch(active, (id) => { for (const fn of [...moduleListeners]) { try { fn(id); } catch (e) { console.error(e); } } });
(window as any).__studio = {
  modules: MODULES.map(({ id, name, title, icon }) => ({ id, name, title, icon })),
  get active() { return active.value; },
  open,
  onModule(fn: (id: string) => void) { moduleListeners.add(fn); return () => moduleListeners.delete(fn); },
  get hosted() { return [...hosted.value]; },
  setHosted(parts: string[]) { hosted.value = listOf(parts); },
  // what a module offers the others (shell.ts handle): for a host, which reaches a module that is not in front
  // (it is mounted hidden first if it has not been opened); null for a module that offers nothing
  handle,
};

// ⌥1, ⌥2 … bring the modules to the front, in the selector's order (e.code: ⌥ changes e.key on a Mac)
function onKey(e: KeyboardEvent) {
  if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.repeat) return;
  const n = /^Digit([1-9])$/.exec(e.code);
  if (!n || !MODULES[Number(n[1]) - 1]) return;
  e.preventDefault();
  open(MODULES[Number(n[1]) - 1].id);
}
onMounted(() => { setTitle(); window.addEventListener('keydown', onKey, true); });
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
