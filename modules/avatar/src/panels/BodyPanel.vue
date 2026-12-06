<!-- The Body panel (docs/avatar/DESIGN.md §4): the starting figures, then the 17 body sliders in five groups. Every
     change goes through the module's commands (the handle's), shown on the stage at once and put on the undo list. -->
<script setup lang="ts">
import { computed } from 'vue';
import Slider from '@/components/Slider.vue';
import Group from './Group.vue';
import { BODY_GROUPS, BODY_PRESETS, presetChanges, presetOf, valueOf, isChanged, sliderValue } from '../character/look.js';

const props = defineProps<{ edits: any; disabled?: boolean; act: { edit: (path: string, value: any) => void; editMany: (changes: [string, any][], label: string) => void } }>();
const preset = computed(() => presetOf(props.edits?.body));
const changedIn = (g: { sliders: any[] }) => g.sliders.filter((s) => isChanged(props.edits, s)).length;
</script>

<template>
  <section class="hs-section av-look">
    <h3>Starting figure</h3>
    <div class="av-tiles" role="group" aria-label="Starting figure">
      <button v-for="p in BODY_PRESETS" :id="`av-preset-${p.id}`" :key="p.id" type="button" :class="['av-tile', { on: preset === p.id }]" :aria-pressed="preset === p.id" :disabled="disabled"
        :title="p.id === 'neutral' ? 'Spec\'s own body' : `Start from a ${p.name.toLowerCase()} figure (the other body sliders go back to Spec's)`" @click="act.editMany(presetChanges(p) as [string, any][], `Body: ${p.name}`)">
        <svg viewBox="0 0 40 64" aria-hidden="true"><g :transform="`translate(20 62) scale(${p.scale[0]} ${p.scale[1]}) translate(-20 -62)`"><circle cx="20" cy="9" r="6" /><path d="M12 19h16l2 22h-4l-1 21h-4l-1-15-1 15h-4l-1-21h-4z" /></g></svg>
        <span>{{ p.name }}</span>
      </button>
    </div>
    <Group v-for="g in BODY_GROUPS" :key="g.id" :k="`body-${g.id}`" :title="g.name" :open="g.open" :count="g.sliders.length" :changed="changedIn(g)">
      <Slider v-for="s in g.sliders" :id="`av-${s.path.replace(/\./g, '-')}`" :key="s.key" :name="s.label" :value="valueOf(edits, s.path, s.def)" :min="s.min" :max="s.max" :centred="s.centred" :reset-to="s.def"
        :changed="isChanged(edits, s)" :display="valueOf(edits, s.path, s.def).toFixed(2)" @update:value="(v: number) => act.edit(s.path, sliderValue(s, v))" />
    </Group>
    <p class="caption av-later">Measurements come with Save (phase 1 step 7).</p>
  </section>
</template>
