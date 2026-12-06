<!-- A radial menu (PRD H2-30): items in a ring round where it opened, the one pointed at lit; App picks it when the key is
     let go, or when an item is clicked. -->
<script setup lang="ts">
import Icon from '../studio/components/Icon.vue';
import { slotAt, radiusFor, RADIAL } from '../help/radial.js';

defineProps<{ id: string; label: string; x: number; y: number; hot: number; items: { value: string; name: string; icon: string; key?: string; on?: boolean }[] }>();
const emit = defineEmits<{ pick: [i: number] }>();
</script>
<template>
  <div :id="id" class="hs-radial" role="menu" :aria-label="label" :style="{ left: `${x}px`, top: `${y}px` }">
    <div class="hs-radial-hub" :style="{ width: `${RADIAL.dead * 2}px`, height: `${RADIAL.dead * 2}px` }"><span>{{ hot >= 0 ? items[hot]?.name : label }}</span></div>
    <button v-for="(it, i) in items" :id="`${id}-${it.value}`" :key="it.value" type="button" role="menuitem" :aria-label="it.name"
      :class="['hs-radial-item', { hot: hot === i, on: it.on }]" :style="{ transform: `translate(calc(${slotAt(i, items.length, radiusFor(items.length))[0]}px - 50%), calc(${slotAt(i, items.length, radiusFor(items.length))[1]}px - 50%))` }"
      @pointerdown.prevent.stop="emit('pick', i)"><Icon :name="it.icon" /><span>{{ it.name }}</span><kbd v-if="it.key">{{ it.key }}</kbd></button>
  </div>
</template>
