<!-- The Skin panel (docs/avatar/DESIGN.md §4): the skin tone, the blush (its colour and strength), and the colours of the
     eyebrows, eyeline and mouth. Each colour tints the part as Spec draws it: white leaves it as it is.
     With a state in context (Edit for), it edits that state's blush strength (VRMX-A §6.4 `blush`), written into the
     state's own document; the colours stay the character's, in every state. -->
<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/components/Icon.vue';
import ColourRow from '@/components/ColourRow.vue';
import Slider from '@/components/Slider.vue';
import { SKIN_COLOURS, BLUSH, FACE_COLOURS, valueOf, isChanged, sliderValue, toHex, fromHex } from '../character/look.js';

const props = defineProps<{
  edits: any;
  disabled?: boolean;
  /** a state in context: its name (with the band), whether the blush is its own, and its strength (null: the character's) */
  context?: { name: string; own: boolean; blush: number | null } | null;
  act: { edit: (path: string, value: any, opts?: any) => void; editMany: (changes: [string, any][], label: string) => void; stateBlush?: (v: number | undefined) => void };
}>();
type Colour = { role: string; path: string; label: string; caption?: string; def: number[] };
const colourOf = (c: Colour) => props.edits?.face?.colors?.[c.role] || c.def;
const colourChanged = (c: Colour) => !!props.edits?.face?.colors?.[c.role];
function setColour(c: Colour, hex: string) {
  const rgb = fromHex(hex);
  if (!rgb) return;
  // white is Spec's own (the tint leaves the part as drawn), so it is stored as no edit
  props.act.edit(c.path, rgb.every((v: number) => v >= 1) ? null : rgb);
}
const s = BLUSH.strength;
const charBlush = computed(() => valueOf(props.edits, s.path, s.def));
const stateBlush = computed(() => (props.context?.blush ?? charBlush.value));
const id = (path: string) => `av-${path.replace(/\./g, '-')}`;
</script>

<template>
  <section v-if="context" class="hs-section av-look">
    <div class="av-eyes-context av-state-context" role="status">
      <p><strong>Editing {{ context.name }}'s blush.</strong> {{ context.own ? 'Its own strength, saved in its state.json.' : 'It shows the character\'s blush strength now: a change gives it a strength of its own.' }} The skin tone and every colour are the character's, in every state.</p>
      <button v-if="context.own" id="av-skin-context-reset" type="button" class="av-reset" :disabled="disabled" @click="act.stateBlush?.(undefined)"><Icon name="rotate-ccw" />As the character</button>
    </div>
    <h3>Blush</h3>
    <Slider id="av-state-blush" :name="`Blush strength in ${context.name}`" :value="stateBlush" :min="0" :max="1" :reset-to="charBlush" :changed="context.own"
      :display="`${Math.round(stateBlush * 100)} %`" @update:value="(v: number) => act.stateBlush?.(Math.round(v * 100) / 100)" />
    <p class="caption">{{ colourChanged(BLUSH.colour) ? 'In the character\'s blush colour.' : 'The character has no blush colour, so the stage shows the state\'s blush in a soft pink.' }} The stage shows it at the state's intensity.</p>
  </section>
  <section v-else class="hs-section av-look">
    <h3>Skin</h3>
    <ColourRow v-for="c in SKIN_COLOURS" :id="id(c.path)" :key="c.role" :name="c.label" :caption="c.caption" :value="toHex(colourOf(c))" :changed="colourChanged(c)" @update:value="setColour(c, $event)" @reset="act.edit(c.path, null)" />
    <h3>Blush</h3>
    <ColourRow :id="id(BLUSH.colour.path)" :name="BLUSH.colour.label" :caption="BLUSH.colour.caption" :value="toHex(colourOf(BLUSH.colour))" :changed="colourChanged(BLUSH.colour)" @update:value="setColour(BLUSH.colour, $event)" @reset="act.edit(BLUSH.colour.path, null)" />
    <Slider :id="id(s.path)" :name="s.label" :value="valueOf(edits, s.path, s.def)" :min="s.min" :max="s.max" :reset-to="s.def" :changed="isChanged(edits, s)"
      :display="`${Math.round(valueOf(edits, s.path, s.def) * 100)} %`" @update:value="(v: number) => act.edit(s.path, sliderValue(s, v))" />
    <p v-if="!colourChanged(BLUSH.colour)" class="caption">The blush shows once it has a colour.</p>
    <h3>Face colours</h3>
    <ColourRow v-for="c in FACE_COLOURS" :id="id(c.path)" :key="c.role" :name="c.label" :value="toHex(colourOf(c))" :changed="colourChanged(c)" @update:value="setColour(c, $event)" @reset="act.edit(c.path, null)" />
    <p class="caption av-later">Each colour tints the part as Spec draws it: white leaves it as it is. The eyes' colours are in the Eyes panel.</p>
  </section>
</template>
