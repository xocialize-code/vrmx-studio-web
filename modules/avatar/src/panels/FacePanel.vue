<!-- The Face panel (docs/avatar/DESIGN.md §4): head shape tiles, the face's shapes in four groups, then the resting face
     (the face shapes Spec offers that no expression drives). Every change goes through the module's commands. -->
<script setup lang="ts">
import { computed } from 'vue';
import Slider from '@/components/Slider.vue';
import Group from './Group.vue';
import { FACE_GROUPS, HEAD_PICKS, morphGroups, valueOf, isChanged, sliderValue } from '../character/look.js';

const props = defineProps<{ edits: any; morphs: { key: string; group: string; label: string }[]; disabled?: boolean; act: { edit: (path: string, value: any) => void; editMany: (changes: [string, any][], label: string) => void } }>();
const headShape = computed(() => props.edits?.face?.headShape ?? 'spec');
const resting = computed(() => morphGroups(props.morphs));
const changedIn = (g: { sliders: any[] }) => g.sliders.filter((s) => isChanged(props.edits, s)).length;
const restingChanged = computed(() => resting.value.reduce((n, g) => n + changedIn(g), 0));
const restingCount = computed(() => props.morphs.length);
const id = (path: string) => `av-${path.replace(/\./g, '-')}`;
</script>

<template>
  <section class="hs-section av-look">
    <h3>Head shape</h3>
    <div class="av-tiles" role="group" aria-label="Head shape">
      <button v-for="h in HEAD_PICKS" :id="`av-head-${h.id}`" :key="h.id" type="button" :class="['av-tile', { on: headShape === h.id }]" :aria-pressed="headShape === h.id" :disabled="disabled"
        :title="h.id === 'spec' ? 'Spec\'s own head' : `${h.name} head`" @click="act.edit('face.headShape', h.id === 'spec' ? null : h.id)">
        <svg viewBox="0 0 100 100" aria-hidden="true"><path :d="h.d" /></svg>
        <span>{{ h.name }}</span>
      </button>
    </div>
    <Group v-for="g in FACE_GROUPS" :key="g.id" :k="`face-${g.id}`" :title="g.name" :open="g.open" :count="g.sliders.length" :changed="changedIn(g)">
      <Slider v-for="s in g.sliders" :id="id(s.path)" :key="s.key" :name="s.label" :value="valueOf(edits, s.path, s.def)" :min="s.min" :max="s.max" :centred="s.centred" :reset-to="s.def"
        :changed="isChanged(edits, s)" :display="valueOf(edits, s.path, s.def).toFixed(2)" @update:value="(v: number) => act.edit(s.path, sliderValue(s, v))" />
    </Group>
    <Group k="face-resting" title="Resting face" :count="restingCount" :changed="restingChanged">
      <p class="caption">The face shapes no expression moves, held as the character's resting face.</p>
      <p v-if="!morphs.length" class="caption">Spec's face shapes appear here once it has loaded.</p>
      <template v-for="g in resting" :key="g.id">
        <h4 class="av-subhead">{{ g.name }}</h4>
        <Slider v-for="s in g.sliders" :id="id(s.path)" :key="s.key" :name="s.label" :value="valueOf(edits, s.path, s.def)" :min="0" :max="1" :reset-to="0"
          :changed="isChanged(edits, s)" :display="valueOf(edits, s.path, s.def).toFixed(2)" @update:value="(v: number) => act.edit(s.path, sliderValue(s, v))" />
      </template>
    </Group>
  </section>
</template>
