<!-- The Face panel (docs/avatar/DESIGN.md §4): head shape tiles, the face's shapes in four groups, then the resting face
     (the face shapes Spec offers that no expression drives). Every change goes through the module's commands.
     With a state in context (Edit for), it edits that state's face instead (VRMX-A §6.4 `face`): VRM's expressions and
     the face shapes, each at a weight, written into the state's own document; the head shape and proportions stay the
     character's, in every state. -->
<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/components/Icon.vue';
import Slider from '@/components/Slider.vue';
import Group from './Group.vue';
import { FACE_GROUPS, HEAD_PICKS, morphGroups, isMouthShape, valueOf, isChanged, sliderValue } from '../character/look.js';

const props = defineProps<{
  edits: any;
  morphs: { key: string; group: string; label: string }[];
  disabled?: boolean;
  /** a state in context: its name (with the band), whether the face is its own, and the face it shows (own or inherited) */
  context?: { name: string; own: boolean; face: any } | null;
  /** the VRM expressions the model has */
  expressions?: string[];
  act: { edit: (path: string, value: any) => void; editMany: (changes: [string, any][], label: string) => void; stateFace?: (face: any, key: string) => void };
}>();
const headShape = computed(() => props.edits?.face?.headShape ?? 'spec');
// the face's own shapes: the mouth and the teeth are the Mouth panel's
const faceMorphs = computed(() => props.morphs.filter((m) => !isMouthShape(m)));
const resting = computed(() => morphGroups(faceMorphs.value));
const changedIn = (g: { sliders: any[] }) => g.sliders.filter((s) => isChanged(props.edits, s)).length;
const restingChanged = computed(() => resting.value.reduce((n, g) => n + changedIn(g), 0));
const restingCount = computed(() => faceMorphs.value.length);
const id = (path: string) => `av-${path.replace(/\./g, '-')}`;

// ---- a state's face (state context) ----
const PRESETS = ['neutral', 'happy', 'angry', 'sad', 'relaxed', 'surprised'];
const PRESET_NAMES: Record<string, string> = { neutral: 'Neutral', happy: 'Happy', angry: 'Angry', sad: 'Sad', relaxed: 'Relaxed', surprised: 'Surprised' };
const stateFace = computed(() => props.context?.face || {});
// VRM's presets the model has, and any other expression the state's face already names (a custom one from a file)
const faceExpressions = computed(() => [...new Set([...PRESETS.filter((p) => (props.expressions || []).includes(p)), ...Object.keys(stateFace.value.expressions || {})])]);
const weight = (part: 'expressions' | 'morphs', key: string) => Number(stateFace.value[part]?.[key]) || 0;
const setWeight = (part: 'expressions' | 'morphs', key: string, v: number) => {
  const f = JSON.parse(JSON.stringify(stateFace.value));
  f[part] ||= {};
  if (!(v > 0.004)) delete f[part][key]; else f[part][key] = Math.round(Math.min(1, v) * 100) / 100;
  for (const k of ['expressions', 'morphs']) if (f[k] && !Object.keys(f[k]).length) delete f[k];
  // a face with every weight at 0 is still the state's own (no face shapes), not its fallback's
  props.act.stateFace?.(f.expressions || f.morphs ? f : { expressions: { neutral: 0 } }, `${part}.${key}`);
};
const stateChanged = (part: 'expressions' | 'morphs', keys: string[]) => keys.filter((k) => weight(part, k) > 0).length;
const label = (key: string) => PRESET_NAMES[key] || key;
</script>

<template>
  <section v-if="context" class="hs-section av-look">
    <div class="av-eyes-context av-state-context" role="status">
      <p><strong>Editing {{ context.name }}'s face.</strong> {{ context.own ? 'Its own face, saved in its state.json.' : 'It shows its fallback face now: a change here gives it a face of its own.' }} The head shape and proportions are the character's, in every state.</p>
      <button v-if="context.own" id="av-face-context-reset" type="button" class="av-reset" :disabled="disabled" @click="act.stateFace?.(undefined, 'reset')"><Icon name="rotate-ccw" />Back to its fallback</button>
    </div>
    <Group k="state-face-expressions" title="Expressions" :open="true" :count="faceExpressions.length" :changed="stateChanged('expressions', faceExpressions)">
      <p class="caption">VRM's expressions, each at a weight. The stage shows the whole face at the state's intensity.</p>
      <Slider v-for="x in faceExpressions" :id="`av-state-face-${x}`" :key="x" :name="label(x)" :value="weight('expressions', x)" :min="0" :max="1" :reset-to="0"
        :changed="weight('expressions', x) > 0" :display="weight('expressions', x).toFixed(2)" @update:value="(v: number) => setWeight('expressions', x, v)" />
    </Group>
    <p v-if="!morphs.length" class="caption">Spec's face shapes appear here once it has loaded.</p>
    <p v-else class="caption">The mouth is shaped in the Mouth panel: above 0.5, a mouth of the state's own takes it from the face.</p>
    <Group v-for="g in resting" :key="g.id" :k="`state-face-${g.id}`" :title="g.name" :count="g.sliders.length" :changed="stateChanged('morphs', g.sliders.map((s: any) => s.key))">
      <Slider v-for="s in g.sliders" :id="`av-state-face-${s.key}`" :key="s.key" :name="s.label" :value="weight('morphs', s.key)" :min="0" :max="1" :reset-to="0"
        :changed="weight('morphs', s.key) > 0" :display="weight('morphs', s.key).toFixed(2)" @update:value="(v: number) => setWeight('morphs', s.key, v)" />
    </Group>
  </section>
  <section v-else class="hs-section av-look">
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
      <p class="caption">The face shapes no expression moves, held as the character's resting face. The mouth's are in the Mouth panel.</p>
      <p v-if="!morphs.length" class="caption">Spec's face shapes appear here once it has loaded.</p>
      <template v-for="g in resting" :key="g.id">
        <h4 class="av-subhead">{{ g.name }}</h4>
        <Slider v-for="s in g.sliders" :id="id(s.path)" :key="s.key" :name="s.label" :value="valueOf(edits, s.path, s.def)" :min="0" :max="1" :reset-to="0"
          :changed="isChanged(edits, s)" :display="valueOf(edits, s.path, s.def).toFixed(2)" @update:value="(v: number) => act.edit(s.path, sliderValue(s, v))" />
      </template>
    </Group>
  </section>
</template>
