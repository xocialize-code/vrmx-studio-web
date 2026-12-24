<script setup lang="ts">
// The module selector: one word for each entry (src/places.js), the lit one being where one is (docs/avatar/DESIGN.md §2).
// A click on the lit entry goes to its start: from a garment's editor back to Clothes.
import { inject } from 'vue';
import { SHELL_KEY, type StudioShell } from './shell';

const shell = inject<StudioShell>(SHELL_KEY)!;
</script>

<template>
  <div v-if="!shell.hosted?.value.includes('switcher')" class="vs-switch">
    <span class="vs-brand"><img src="/favicon.svg" alt="" width="18" height="18" />VRMX Studio</span>
    <div class="vs-modules" role="tablist" aria-label="Modules">
      <button
        v-for="(p, i) in shell.places"
        :id="`module-${p.id}`"
        :key="p.id"
        type="button"
        role="tab"
        :class="['vs-mod', { on: p.id === shell.place.value }]"
        :aria-selected="p.id === shell.place.value"
        :title="`${p.title} (⌥${i + 1})`"
        @click="shell.go(p.id)"
      >{{ p.name }}</button>
    </div>
  </div>
</template>

<style>
.vs-switch { display: flex; align-items: center; gap: 10px; height: 36px; white-space: nowrap; }
.vs-brand { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: var(--c-text-2); }
.vs-brand img { width: 18px; height: 18px; border-radius: 4px; }
.vs-modules { display: flex; align-items: center; gap: 2px; padding: 2px; border-radius: var(--r-control); background: var(--c-bg); border: 1px solid var(--c-border); }
.vs-mod { display: flex; align-items: center; gap: 6px; height: 24px; padding: 0 10px; border: 0; border-radius: 5px; background: none; color: var(--c-muted); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.vs-mod:hover { color: var(--c-text); background: var(--c-hover); }
.vs-mod.on { background: var(--c-surface); color: var(--c-text); box-shadow: 0 1px 2px #0000003d; }
.vs-mod:focus-visible { outline: 2px solid var(--c-focus); outline-offset: 1px; }
</style>
