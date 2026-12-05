<!-- A part of the properties panel that folds away under its heading (the design pass, 2026-12-05): a long lock panel
     (profile, mesh, braid, curls, waves, twist, along the lock) is one scroll, and the part wanted was often below it.
     Each fold is remembered on this computer by its key, so a part folded away stays folded on every lock. Folded, its
     controls stay in the page (v-show), so their ids still answer. -->
<script setup lang="ts">
import { computed } from 'vue';
import Icon from '../studio/components/Icon.vue';
import { folds, setFold } from '../folds.js';
const props = defineProps<{ k: string; title: string }>();
const open = computed(() => folds[props.k] !== false);
</script>
<template>
  <div :class="['hs-fold-block', { folded: !open }]">
    <button :id="`fold-${k}`" type="button" class="hs-fold-h" :aria-expanded="open" :title="open ? `Fold ${title} away` : `Show ${title}`" @click="setFold(k, !open)">
      <Icon name="chevron-right" /><span>{{ title }}</span>
    </button>
    <div v-show="open" class="hs-fold-body"><slot /></div>
  </div>
</template>
