<!-- A group of a look panel that folds away under its heading (docs/avatar/DESIGN.md §4: the two most used open, the
     rest closed rows that open on a click, each with how many controls it holds and how many are changed). Each fold is
     remembered on this computer by its key. Folded, its controls stay in the page (v-show), so their ids still answer. -->
<script setup lang="ts">
import { computed, reactive } from 'vue';
import Icon from '@/components/Icon.vue';
const props = defineProps<{ k: string; title: string; count?: number; changed?: number; open?: boolean }>();

const k = props.k;
const shown = computed(() => (k in remembered ? remembered[k] : !!props.open));
function toggle() { remembered[k] = !shown.value; save(); }
</script>

<script lang="ts">
const KEY = 'vrmx-avatar-folds';
function load(): Record<string, boolean> {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}
const remembered = reactive<Record<string, boolean>>(typeof localStorage === 'undefined' ? {} : load());
function save() { try { localStorage.setItem(KEY, JSON.stringify(remembered)); } catch { /* private mode: not kept */ } }
</script>

<template>
  <div :class="['hs-fold-block', 'av-group', { folded: !shown }]">
    <button :id="`av-group-${k}`" type="button" class="hs-fold-h" :aria-expanded="shown" :title="shown ? `Fold ${title} away` : `Show ${title}`" @click="toggle">
      <Icon name="chevron-right" /><span class="grow">{{ title }}</span>
      <span v-if="count !== undefined" class="av-group-count">{{ changed ? `${changed} of ${count} changed` : count }}</span>
    </button>
    <div v-show="shown" class="hs-fold-body"><slot /></div>
  </div>
</template>
