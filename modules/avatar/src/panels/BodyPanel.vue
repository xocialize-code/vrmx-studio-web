<!-- The Body panel (docs/avatar/DESIGN.md §4): the starting figures, then the 20 body sliders in five groups. Every
     change goes through the module's commands (the handle's), shown on the stage at once and put on the undo list. -->
<script setup lang="ts">
import { computed } from 'vue';
import Slider from '@/components/Slider.vue';
import Group from './Group.vue';
import { BODY_GROUPS, offeredPresets, presetChanges, presetOf, valueOf, isChanged, sliderValue } from '../character/look.js';

const props = defineProps<{ edits: any; disabled?: boolean; measurements?: any; specMeasurements?: any; measuring?: boolean; canMeasure?: boolean; act: { edit: (path: string, value: any) => void; editMany: (changes: [string, any][], label: string) => void } }>();
const preset = computed(() => presetOf(props.edits?.body));
const figures = computed(() => offeredPresets(preset.value));
// the figures the old studio showed (VRMX-A §6), lengths and girths in cm beside Spec's
const ROWS = [['stature', 'Stature'], ['bust', 'Bust'], ['underbust', 'Underbust'], ['waist', 'Waist'], ['hip', 'Hip'], ['shoulderBreadth', 'Shoulder breadth'], ['crotchHeight', 'Crotch height']];
const figure = (m: any, id: string): number | null => m?.lengths?.[id] ?? m?.stations?.find((s: any) => s.id === id)?.girth ?? null;
const cm = (v: number | null) => (v == null ? '—' : (v * 100).toFixed(1));
const rows = computed(() => ROWS.map(([id, name]) => {
  const a = figure(props.measurements, id), b = figure(props.specMeasurements, id);
  return { id, name, value: cm(a), spec: cm(b), changed: a != null && b != null && Math.abs(a - b) >= 0.0005 };
}));
const changedIn = (g: { sliders: any[] }) => g.sliders.filter((s) => isChanged(props.edits, s)).length;
</script>

<template>
  <section class="hs-section av-look">
    <h3>Starting figure</h3>
    <div class="av-tiles" role="group" aria-label="Starting figure">
      <button v-for="p in figures" :id="`av-preset-${p.id}`" :key="p.id" type="button" :class="['av-tile', { on: preset === p.id }]" :aria-pressed="preset === p.id" :disabled="disabled"
        :title="`${p.about}${p.id === 'neutral' ? '' : ' (the other body sliders go back to Spec\'s)'}`" @click="act.editMany(presetChanges(p) as [string, any][], `Body: ${p.name}`)">
        <svg viewBox="0 0 40 64" aria-hidden="true"><g :transform="`translate(20 62) scale(${p.scale[0]} ${p.scale[1]}) translate(-20 -62)`"><circle cx="20" cy="9" r="6" /><path d="M12 19h16l2 22h-4l-1 21h-4l-1-15-1 15h-4l-1-21h-4z" /></g></svg>
        <span>{{ p.name }}</span>
      </button>
    </div>
    <Group v-for="g in BODY_GROUPS" :key="g.id" :k="`body-${g.id}`" :title="g.name" :open="g.open" :count="g.sliders.length" :changed="changedIn(g)">
      <Slider v-for="s in g.sliders" :id="`av-${s.path.replace(/\./g, '-')}`" :key="s.key" :name="s.label" :value="valueOf(edits, s.path, s.def)" :min="s.min" :max="s.max" :centred="s.centred" :origin="s.origin" :reset-to="s.def"
        :changed="isChanged(edits, s)" :display="valueOf(edits, s.path, s.def).toFixed(2)" @update:value="(v: number) => act.edit(s.path, sliderValue(s, v))" />
    </Group>
    <h3>Measurements</h3>
    <table id="av-measurements" class="av-measures" :aria-busy="measuring">
      <thead><tr><th scope="col">cm</th><th scope="col">Character</th><th scope="col">Spec</th></tr></thead>
      <tbody>
        <tr v-for="r in rows" :key="r.id" :data-id="r.id" :class="{ changed: r.changed }"><th scope="row">{{ r.name }}</th><td>{{ measurements ? r.value : canMeasure === false ? '—' : '…' }}</td><td>{{ specMeasurements ? r.spec : '…' }}</td></tr>
      </tbody>
    </table>
    <p class="caption av-later">{{ canMeasure === false ? 'Not measured: this character is made on another base, or its edits are newer than this editor reads. Its file keeps the measurements it has.' : measuring ? 'Measuring…' : 'Taken of Spec with these body edits, a moment after the body changes. Saved with the character, and taken again when the body changes.' }}</p>
  </section>
</template>
