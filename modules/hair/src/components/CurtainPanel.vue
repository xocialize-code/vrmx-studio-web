<script setup lang="ts">
// The curtain's settings and its button (gap plan B3), shown with two or more anchors selected, or one plain curve.
import Slider from '@/components/Slider.vue';
import Segmented from '@/components/Segmented.vue';
import Icon from '@/components/Icon.vue';

const props = defineProps<{ settings: any; roots: number }>();
const emit = defineEmits<{ (e: 'make'): void }>();
const mm = (v: number) => `${Math.round(v * 1000)} mm`;
const shapes = [
  { value: 'point', label: 'Point', title: 'The hem comes to a point in the middle (or rises there, with a negative hem)' },
  { value: 'round', label: 'Round', title: 'The hem curves through the middle' },
  { value: 'alternate', label: 'Alternate', title: 'Every other curve shorter by the hem, so the hem breaks into points' },
];
const set = (k: string, v: any) => { props.settings[k] = v; };
</script>

<template>
  <h3>Curtain</h3>
  <p class="caption">One wide lock from these {{ roots }} anchors: a curve hangs from each and from points between them, walled in a chain. Its own group, tips open. With Keep curves outside the body on, long curves go over the shoulders, behind them for a curtain facing back.</p>
  <Slider id="curtain-length" class="mt-2" name="Length" :value="settings.length" :min="0.02" :max="0.6" :step="0.005" :reset-to="0.08" :display="mm(settings.length)" @update:value="(v: number) => set('length', v)" />
  <Slider id="curtain-hem" name="Hem" :value="settings.hem" :min="-0.15" :max="0.3" :step="0.005" centred :reset-to="0" :display="mm(settings.hem)" @update:value="(v: number) => set('hem', v)" />
  <Segmented id="curtain-shape" :model-value="settings.shape" :options="shapes" block label="Hem shape" @update:model-value="(v?: string) => set('shape', v || 'point')" />
  <Slider id="curtain-between" name="Curves between each pair" :value="settings.between" :min="0" :max="3" :step="1" :reset-to="1" :display="String(settings.between)" @update:value="(v: number) => set('between', Math.round(v))" />
  <div class="hs-row">
    <button id="make-curtain" type="button" class="hs-btn grow primary" title="Hang a curtain from the selected anchors" @click="emit('make')"><Icon name="layers" />Make curtain</button>
  </div>
</template>
