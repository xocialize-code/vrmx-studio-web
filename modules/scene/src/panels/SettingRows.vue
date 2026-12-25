<script setup lang="ts">
// The settings of a thing that VRMX Studio made, as its 3D Builder shows them: a slider for a size, a list for a choice.
// Values are written as the model's script writes them ("45cm", "oak", "true"); a change is made when the slider is let go.
import Slider from '@/components/Slider.vue';
import { spoken } from '../scene/words.js';

defineProps<{ list: any[]; busy: boolean }>();
const emit = defineEmits<{ set: [name: string, value: string] }>();
const words = (s: any) => s.label ?? `${s.name[0].toUpperCase()}${s.name.slice(1).replace(/_+/g, ' ').trim()}`;
const share = (s: any) => s.kind === 'number' && s.least === 0 && (s.most ?? 2) <= 1;
const shown = (s: any) => (s.kind === 'length' ? spoken(s.number) : share(s) ? `${Math.round(s.number * 100)} %` : String(+Number(s.number).toFixed(2)));
const written = (s: any, v: number) => (s.kind === 'length' ? `${+(v * 100).toFixed(2)}cm` : s.kind === 'whole' ? String(Math.round(v)) : String(+v.toFixed(3)));
const title = (c: string) => c[0].toUpperCase() + c.slice(1);
</script>

<template>
  <div class="sc-settings" :aria-busy="busy">
    <template v-for="s in list" :key="s.name">
      <Slider v-if="['length', 'number', 'whole'].includes(s.kind)" :id="`sc-set-${s.name}`" :name="words(s)" :value="s.number ?? 0" :min="s.least ?? 0" :max="s.most ?? 1" :step="s.step ?? 0.01" :display="shown(s)" @release="(v: number) => v !== s.number && emit('set', s.name, written(s, v))" />
      <div v-else-if="s.kind === 'choice'" class="sc-row"><label :for="`sc-set-${s.name}`">{{ words(s) }}</label><span class="hs-select"><select :id="`sc-set-${s.name}`" :value="s.value" @change="emit('set', s.name, ($event.target as HTMLSelectElement).value)"><option v-for="c in s.choices" :key="c" :value="c">{{ title(c) }}</option></select></span></div>
      <div v-else-if="s.kind === 'yes'" class="sc-row"><label :for="`sc-set-${s.name}`">{{ words(s) }}</label><input :id="`sc-set-${s.name}`" type="checkbox" :checked="s.value === 'true'" @change="emit('set', s.name, ($event.target as HTMLInputElement).checked ? 'true' : 'false')" /></div>
      <div v-else-if="s.kind === 'color'" class="sc-row"><label :for="`sc-set-${s.name}`">{{ words(s) }}</label><input :id="`sc-set-${s.name}`" class="sc-colour" type="color" :value="s.value" @change="emit('set', s.name, ($event.target as HTMLInputElement).value)" /></div>
      <div v-else class="sc-row sc-words"><label :for="`sc-set-${s.name}`">{{ words(s) }}</label><input :id="`sc-set-${s.name}`" class="hs-field" type="text" :value="s.value" @change="emit('set', s.name, ($event.target as HTMLInputElement).value)" /></div>
    </template>
  </div>
</template>
