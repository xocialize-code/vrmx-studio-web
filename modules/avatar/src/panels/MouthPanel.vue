<!-- The Mouth panel: the character's resting mouth and teeth shapes (the face shapes no expression moves) and the
     mouth's colour. With a state in context (Edit for), it shapes that state's own mouth instead (VRMX-A §6.4, D44):
     the base's mouth and teeth shapes, the speech shapes too, each at a weight, kept as a mouth document in the state's
     folder. It starts from what the state shows of the mouth now, and above 0.5 it takes the mouth from the face. -->
<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/components/Icon.vue';
import Slider from '@/components/Slider.vue';
import ColourRow from '@/components/ColourRow.vue';
import Group from './Group.vue';
import { MORPH_GROUP_NAMES, MOUTH_COLOUR, isMouthShape, valueOf, isChanged, sliderValue, toHex, fromHex } from '../character/look.js';

type Shape = { key: string; group: string; label: string; bound?: boolean };
const props = defineProps<{
  edits: any;
  /** the resting face's shapes (the mouth's are this panel's) */
  morphs: Shape[];
  /** every mouth and teeth shape the base has, the speech shapes too, for a state's mouth */
  mouthShapes: Shape[];
  disabled?: boolean;
  /** a state in context: its name (with the band), its mouth's shapes now, and where they come from */
  context?: { name: string; own: boolean; morphs: Record<string, number>; from: string; fromName?: string; file?: string | null; sculpted?: boolean; painted?: boolean } | null;
  act: { edit: (path: string, value: any) => void; editMany: (changes: [string, any][], label: string) => void; stateMouth?: (morphs: Record<string, number>, key: string) => void; resetMouth?: () => void };
}>();

const GROUPS = ['MTH', 'HA'];
const groupsOf = (list: Shape[]) => GROUPS.map((g) => ({ id: g, name: (MORPH_GROUP_NAMES as Record<string, string>)[g], shapes: list.filter((m) => m.group === g) })).filter((g) => g.shapes.length);
const id = (path: string) => `av-${path.replace(/\./g, '-')}`;

// ---- the character's resting mouth ----
const resting = computed(() => groupsOf(props.morphs.filter(isMouthShape)));
const slider = (m: Shape) => ({ key: m.key, path: `face.morphs.${m.key}`, label: m.label, min: 0, max: 1, def: 0, centred: false });
const restingChanged = (shapes: Shape[]) => shapes.filter((m) => isChanged(props.edits, slider(m))).length;
const colour = computed(() => props.edits?.face?.colors?.[MOUTH_COLOUR.role] || MOUTH_COLOUR.def);
const colourChanged = computed(() => !!props.edits?.face?.colors?.[MOUTH_COLOUR.role]);
function setColour(hex: string) {
  const rgb = fromHex(hex);
  if (rgb) props.act.edit(MOUTH_COLOUR.path, rgb.every((v: number) => v >= 1) ? null : rgb);
}

// ---- a state's own mouth ----
const stateGroups = computed(() => groupsOf(props.mouthShapes));
const weight = (key: string) => Number(props.context?.morphs?.[key]) || 0;
function setWeight(key: string, v: number) {
  const m: Record<string, number> = { ...(props.context?.morphs || {}) };
  if (!(v > 0.004)) delete m[key]; else m[key] = Math.round(Math.min(1, v) * 100) / 100;
  props.act.stateMouth?.(m, key);
}
const stateChanged = (shapes: Shape[]) => shapes.filter((m) => weight(m.key) > 0).length;
const fromText = computed(() => {
  const c = props.context;
  if (!c) return '';
  if (c.own) return `Its own mouth, saved into its folder (${c.file?.split('/').pop() || 'mouth.json'}).`;
  const now = c.from === 'mouth' ? `the ${c.fromName} mouth state` : 'its face\'s mouth';
  return `It shows ${now} now: a change gives it a mouth of its own, saved into its folder.`;
});
</script>

<template>
  <section v-if="context" class="hs-section av-look">
    <div class="av-eyes-context av-state-context" role="status">
      <p><strong>Editing {{ context.name }}'s mouth.</strong> {{ fromText }} Above 0.5 it takes the mouth from the face; the colour is the character's.</p>
      <button v-if="context.own" id="av-mouth-context-reset" type="button" class="av-reset" :disabled="disabled" @click="act.resetMouth?.()"><Icon name="rotate-ccw" />Back to its face's mouth</button>
    </div>
    <p v-if="context.sculpted || context.painted" class="caption">Its {{ context.sculpted && context.painted ? 'sculpted shape and pictures' : context.sculpted ? 'sculpted shape' : 'pictures' }}, made in another app, are kept: these shapes are added to {{ context.sculpted && context.painted ? 'them' : 'it' }}.</p>
    <p v-if="!mouthShapes.length" class="caption">Spec's mouth shapes appear here once it has loaded.</p>
    <Group v-for="g in stateGroups" :key="g.id" :k="`state-mouth-${g.id}`" :title="g.name" :open="g.id === 'MTH'" :count="g.shapes.length" :changed="stateChanged(g.shapes)">
      <p v-if="g.id === 'MTH'" class="caption">The speech shapes (A, I, U, E, O) may be held too: speech still puts the mouth back first.</p>
      <Slider v-for="m in g.shapes" :id="`av-state-mouth-${m.key}`" :key="m.key" :name="m.bound ? `${m.label} (speech)` : m.label" :value="weight(m.key)" :min="0" :max="1" :reset-to="0"
        :changed="weight(m.key) > 0" :display="weight(m.key).toFixed(2)" @update:value="(v: number) => setWeight(m.key, v)" />
    </Group>
  </section>
  <section v-else class="hs-section av-look">
    <p v-if="!morphs.length" class="caption">Spec's mouth shapes appear here once it has loaded.</p>
    <Group v-for="g in resting" :key="g.id" :k="`mouth-${g.id}`" :title="g.name" :open="g.id === 'MTH'" :count="g.shapes.length" :changed="restingChanged(g.shapes)">
      <p v-if="g.id === 'MTH'" class="caption">The resting mouth: shapes held while no expression or speech moves the mouth.</p>
      <Slider v-for="m in g.shapes" :id="id(slider(m).path)" :key="m.key" :name="m.label" :value="valueOf(edits, slider(m).path, 0)" :min="0" :max="1" :reset-to="0"
        :changed="isChanged(edits, slider(m))" :display="valueOf(edits, slider(m).path, 0).toFixed(2)" @update:value="(v: number) => act.edit(slider(m).path, sliderValue(slider(m), v))" />
    </Group>
    <h3>Colour</h3>
    <ColourRow :id="id(MOUTH_COLOUR.path)" :name="MOUTH_COLOUR.label" :value="toHex(colour)" :changed="colourChanged" @update:value="setColour($event)" @reset="act.edit(MOUTH_COLOUR.path, null)" />
    <p class="caption av-later">The colour tints the mouth as Spec draws it: white leaves it as it is. A state's own mouth is shaped here with Edit for.</p>
  </section>
</template>
