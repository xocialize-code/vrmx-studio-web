<script setup lang="ts">
// The menu bar: one trigger per menu; a click opens it, moving over another trigger while one is open switches to it,
// a click outside or Esc closes it. Items: { label, key?, action?, disabled?, checked?, sep? }.
import { ref, onMounted, onBeforeUnmount } from 'vue';

export interface MenuItem { label?: string; key?: string; action?: () => void; disabled?: boolean; checked?: boolean; sep?: boolean; id?: string }
export interface Menu { id: string; label: string; items: MenuItem[] }

defineProps<{ menus: Menu[] }>();
const open = ref<string | null>(null);
const left = ref(0);
const bar = ref<HTMLElement | null>(null);

function place(e: Event) {
  const t = e.currentTarget as HTMLElement;
  const r = t.getBoundingClientRect();
  const host = bar.value?.closest('.hs-top')?.getBoundingClientRect();
  left.value = r.left - (host?.left || 0);
}
function toggle(id: string, e: Event) {
  if (open.value === id) { open.value = null; return; }
  place(e);
  open.value = id;
}
function hover(id: string, e: Event) {
  if (!open.value || open.value === id) return;
  place(e);
  open.value = id;
}
function run(item: MenuItem) {
  if (item.disabled || !item.action) return;
  open.value = null;
  item.action();
}
function outside(e: Event) {
  if (!open.value) return;
  const t = e.target as HTMLElement;
  if (t.closest('.hs-dropdown') || t.closest('.hs-menu-trigger')) return;
  open.value = null;
}
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') open.value = null; }
onMounted(() => { window.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', onKey); });
onBeforeUnmount(() => { window.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', onKey); });
defineExpose({ close: () => (open.value = null) });
</script>

<template>
  <nav ref="bar" class="hs-menubar" aria-label="Menus">
    <button v-for="m in menus" :id="`${m.id}MenuToggle`" :key="m.id" type="button" :class="['hs-menu-trigger', { open: open === m.id }]"
      :aria-expanded="open === m.id" aria-haspopup="menu" @click="toggle(m.id, $event)" @pointerenter="hover(m.id, $event)">{{ m.label }}</button>
  </nav>
  <template v-for="m in menus" :key="`dd-${m.id}`">
    <div v-if="open === m.id" class="hs-dropdown" role="menu" :aria-label="m.label" :style="{ left: `${left}px` }">
      <template v-for="(it, i) in m.items" :key="i">
        <div v-if="it.sep" class="sep" role="separator"></div>
        <button v-else :id="it.id" type="button" role="menuitem" :disabled="it.disabled" @click="run(it)">
          <span v-if="it.checked !== undefined" class="tick">{{ it.checked ? '✓' : '' }}</span>
          <span>{{ it.label }}</span>
          <span v-if="it.key" class="key">{{ it.key }}</span>
        </button>
      </template>
    </div>
  </template>
</template>
