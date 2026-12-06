<script setup lang="ts">
// The shell: one module in front, the others kept as they were (mounted once, then only hidden). Each module draws the
// whole window, its own menus and tools included, and shows the shell's selector in its top row (docs/avatar/DESIGN.md §2).
import { defineAsyncComponent, markRaw, onBeforeUnmount, onMounted, provide, ref } from 'vue';
import { MODULES } from './modules';
import { SHELL_KEY, type StudioShell } from './shell';
import ModuleSwitch from './ModuleSwitch.vue';

const asked = new URLSearchParams(location.search).get('module');
const active = ref(MODULES.find((m) => m.id === asked)?.id ?? MODULES[0].id);
const opened = ref(new Set([active.value]));
const views = Object.fromEntries(MODULES.map((m) => [m.id, markRaw(defineAsyncComponent(m.load))]));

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

provide<StudioShell>(SHELL_KEY, { modules: MODULES, active, open, switcher: markRaw(ModuleSwitch), provide: offer, handle });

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
