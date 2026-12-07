<script setup lang="ts">
// The module selector: one icon per module; the one in front also shows its name (docs/avatar/DESIGN.md §2).
import { inject } from 'vue';
import Icon from '@/components/Icon.vue';
import { SHELL_KEY, type StudioShell } from './shell';

const shell = inject<StudioShell>(SHELL_KEY)!;
</script>

<template>
  <div v-if="!shell.hosted?.value.includes('switcher')" class="vs-switch">
    <span class="vs-brand"><img src="/favicon.svg" alt="" width="18" height="18" />VRMX Studio</span>
    <div class="vs-modules" role="tablist" aria-label="Modules">
      <button
        v-for="(m, i) in shell.modules"
        :id="`module-${m.id}`"
        :key="m.id"
        type="button"
        role="tab"
        :class="['vs-mod', { on: m.id === shell.active.value }]"
        :aria-selected="m.id === shell.active.value"
        :aria-label="m.title"
        :title="`${m.title} (⌥${i + 1})`"
        @click="shell.open(m.id)"
      >
        <Icon :name="m.icon" /><span v-if="m.id === shell.active.value">{{ m.name }}</span>
      </button>
    </div>
  </div>
</template>

<style>
.vs-switch { display: flex; align-items: center; gap: 10px; height: 36px; white-space: nowrap; }
.vs-brand { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: var(--c-text-2); }
.vs-brand img { width: 18px; height: 18px; border-radius: 4px; }
.vs-modules { display: flex; align-items: center; gap: 2px; padding: 2px; border-radius: var(--r-control); background: var(--c-bg); border: 1px solid var(--c-border); }
.vs-mod { display: flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px; border: 0; border-radius: 5px; background: none; color: var(--c-muted); font: inherit; cursor: pointer; }
.vs-mod svg { width: 16px; height: 16px; }
.vs-mod:hover { color: var(--c-text); background: var(--c-hover); }
.vs-mod.on { background: var(--c-surface); color: var(--c-accent); box-shadow: 0 1px 2px #0000003d; }
.vs-mod.on span { color: var(--c-text); font-size: 12px; font-weight: 600; }
.vs-mod:focus-visible { outline: 2px solid var(--c-focus); outline-offset: 1px; }
</style>
