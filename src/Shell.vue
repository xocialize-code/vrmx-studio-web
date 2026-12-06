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

provide<StudioShell>(SHELL_KEY, { modules: MODULES, active, open, switcher: markRaw(ModuleSwitch) });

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
