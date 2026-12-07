<!-- The Hair panel (docs/avatar/DESIGN.md §4, §6; phase 1 plan §5): the hair the character wears, the bundled presets,
     the hair designer's hair (and the worn hair edited there), the closet's other hair pieces, and a hair item opened
     from a file, each worn through vrmx-core's closet as one undo step, with the head accessories made with it. The
     hair follows the head's size and shape by itself (vrmx-core's head fit). Its colour: one for the whole hair, shown
     on the stage while it is picked and then made into a new item (App.vue, hair/recolour.js). -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import Btn from '@/components/Btn.vue';
import ListRow from '@/components/ListRow.vue';
import ColourRow from '@/components/ColourRow.vue';
import Slider from '@/components/Slider.vue';
import Group from './Group.vue';
import { FIT_CONTROLS } from '@vrmxa-core/closet/fit.js';
import { HAIR_PRESETS, hairThumbOf } from '../hair/presets-browser.js';

type Hair = { id: string; model?: string; name: string; thumbnail: string | null; designer: boolean; source: string | null; adjust: any; accessories?: string[]; recolourOf?: string | null };
const props = defineProps<{
  hair: Hair | null;
  hairs: { id: string; name: string; worn: boolean }[];
  lock: string | null;
  picture: (path: string | null) => Uint8Array | null;
  busy?: string;
  disabled?: boolean;
  /** inside the studio's shell, beside the hair designer */
  designer?: boolean;
  /** the hair designer's working project: its icon (an object URL), name and lock count, or null when it has none */
  designerIcon?: { url: string; name: string; locks: number } | null;
  /** the worn hair's colour (#rrggbb), or the one being picked */
  colour?: string | null;
  /** a recolour is being made: picks go on (the last one is made next) */
  recolouring?: boolean;
  /** the fit gizmo's mode on the stage ('translate', 'scale', 'rotate'), or null when no fit is open */
  fitMode?: string | null;
  /** the clearance check: how much of the hair is inside the head (null: not measured) */
  clearance?: { inside: number; deepest: number } | null;
  /** its points are marked on the stage */
  showingWhere?: boolean;
  act: {
    pushOut: () => void;
    showWhere: () => void;
    fit: (mode: string | null) => void;
    fitPreview: (key: string, value: number) => void;
    fitCommit: (key: string, value: number, label: string) => void;
    fitReset: () => void;
    colour: (hex: string) => void;
    resetColour: () => void;
    preset: (id: string) => void;
    fromDesigner: () => void;
    editInDesigner: () => void;
    wearFile: (bytes: Uint8Array, name: string) => void;
    wearCloset: (id: string) => void;
    takeOff: () => void;
  };
}>();

// the worn hair's thumbnail, as a URL made from the closet's picture
const thumb = ref('');
// (by its model too: a newer revision keeps the same picture's path)
watch(() => [props.hair?.thumbnail, props.hair?.model], () => {
  if (thumb.value) URL.revokeObjectURL(thumb.value);
  const bytes = props.picture(props.hair?.thumbnail || null);
  thumb.value = bytes ? URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' })) : '';
}, { immediate: true });
onBeforeUnmount(() => { if (thumb.value) URL.revokeObjectURL(thumb.value); });

const off = computed(() => props.disabled || !!props.lock);
const colourOff = computed(() => !!props.lock || (!!props.disabled && !props.recolouring));
// (not the hair the worn one was recoloured from: its colour's Reset wears it again)
const spares = computed(() => props.hairs.filter((h) => !h.worn && h.id !== props.hair?.recolourOf && !HAIR_PRESETS.some((p) => p.item === h.id)));
// the fit: the gizmo's three modes, and a slider for each of vrmx-core's controls (VRMX-A §7.5)
const FIT_MODES = [
  { mode: 'translate', label: 'Move', icon: 'move', title: 'Move the hair on the head: drag the arrows on the stage' },
  { mode: 'scale', label: 'Size', icon: 'maximize-2', title: 'Size the hair: drag a handle on the stage' },
  { mode: 'rotate', label: 'Turn', icon: 'rotate-cw', title: 'Turn the hair on the head: drag a ring on the stage' },
];
const fitControls = FIT_CONTROLS;
const fitValue = (key: string, def: number) => (props.hair?.adjust?.[key] ?? def);
const fitShown = (c: any, v: number) => (c.unit === 'mm' ? `${(v * 1000).toFixed(1)} mm` : c.unit === '°' ? `${v.toFixed(1)}°` : `${v.toFixed(3)}×`);
const fitChanged = computed(() => Object.keys(props.hair?.adjust || {}).length);
const recoloured = computed(() => !!props.hair?.recolourOf && props.hairs.some((h) => h.id === props.hair?.recolourOf));
const presets = HAIR_PRESETS;
const input = ref<HTMLInputElement | null>(null);
async function onFile(e: Event) {
  const el = e.target as HTMLInputElement;
  const f = el.files?.[0];
  el.value = '';
  if (f) props.act.wearFile(new Uint8Array(await f.arrayBuffer()), f.name);
}
</script>

<template>
  <section class="hs-section av-look av-hair">
    <p v-if="lock" class="hs-note" role="alert">{{ lock }}</p>
    <h3>Worn</h3>
    <ListRow v-if="hair" id="av-hair-worn" class="av-hair-worn" :thumb="thumb || undefined" :icon="thumb ? undefined : 'waves'" :name="hair.name"
      :sub="`${hair.designer ? 'Made in the hair designer' : 'A hair item'}${hair.source ? ` · from ${hair.source}` : ''}`">
      <template #end><Btn id="av-hair-off" size="xs" :disabled="off" title="Take the hair off, with its accessories (one undo step)" @click="act.takeOff()">Take off</Btn></template>
    </ListRow>
    <p v-else class="caption">No hair. Choose a hair below.</p>
    <p v-if="hair?.accessories?.length" id="av-hair-accessories" class="caption">Worn with it: {{ hair.accessories.join(', ') }}</p>
    <Btn v-if="hair && designer && hair.designer" id="av-hair-edit" icon="spline" block :disabled="off" title="Open this hair in the hair designer; Use on Avatar there brings it back" @click="act.editInDesigner()">Edit in Hair Designer</Btn>
    <template v-if="hair && colour">
      <ColourRow id="av-hair-colour" :class="{ disabled: colourOff }" name="Hair colour" caption="One colour for the whole hair, its light and shade kept" :value="colour" :changed="recoloured" @update:value="!colourOff && act.colour($event)" @reset="!off && act.resetColour()" />
    </template>
    <p v-if="hair" class="caption">The hair follows the head's size and shape by itself.</p>
    <template v-if="hair">
      <h3>Fit</h3>
      <div class="av-fit-modes" role="group" aria-label="Fit the hair on the stage">
        <Btn v-for="m in FIT_MODES" :id="`av-hair-fit-mode-${m.label.toLowerCase()}`" :key="m.mode" size="xs" :icon="m.icon" :class="{ on: fitMode === m.mode }" :aria-pressed="fitMode === m.mode" :disabled="off" :title="m.title" @click="act.fit(fitMode === m.mode ? null : m.mode)">{{ m.label }}</Btn>
        <Btn v-if="fitMode" id="av-hair-fit-done" size="xs" title="End the fit (Esc)" @click="act.fit(null)">Done</Btn>
      </div>
      <p class="caption">{{ fitMode ? 'Drag the handles on the stage; each drag is one undo step. Esc ends the fit.' : 'Move, size or turn the hair on this character, with its head accessories.' }}</p>
      <div v-if="clearance?.inside" id="av-hair-clearance" class="av-clearance" role="status">
        <p class="caption">Some of the hair is inside the head: {{ clearance.inside }} {{ clearance.inside === 1 ? 'point' : 'points' }}, up to {{ (clearance.deepest * 1000).toFixed(1) }} mm.</p>
        <div class="av-fit-modes">
          <Btn id="av-hair-push-out" size="xs" :disabled="off" title="The least change to the fit that brings the hair 1 mm out of the head (one undo step)" @click="act.pushOut()">Push It Out</Btn>
          <Btn id="av-hair-show-where" size="xs" :class="{ on: showingWhere }" :aria-pressed="!!showingWhere" title="Mark the points inside the head on the stage" @click="act.showWhere()">Show Where</Btn>
        </div>
      </div>
      <Group k="hair-fit" title="Fit, exactly" :open="false" :count="fitControls.length" :changed="fitChanged">
        <Slider v-for="c in fitControls" :id="`av-hair-fit-${c.key}`" :key="c.key" :name="c.label" :value="fitValue(c.key, c.def)" :min="c.min" :max="c.max" :step="c.step" :centred="c.def === 0 || c.key === 'size'" :reset-to="c.def"
          :changed="hair.adjust?.[c.key] !== undefined" :display="fitShown(c, fitValue(c.key, c.def))" @update:value="(v: number) => !off && act.fitPreview(c.key, v)" @release="(v: number) => !off && act.fitCommit(c.key, v, c.label)" />
        <Btn id="av-hair-fit-reset" size="xs" :disabled="off || !fitChanged" title="The hair back where the automatic fit puts it (one undo step)" @click="act.fitReset()">Reset the Fit</Btn>
      </Group>
    </template>

    <template v-if="presets.length">
      <h3>Presets</h3>
      <div class="av-tiles av-hair-tiles" role="group" aria-label="Hair presets">
        <button v-for="p in presets" :id="`av-hair-preset-${p.id}`" :key="p.id" type="button" :class="['av-tile', { on: hair?.id === p.item }]" :aria-pressed="hair?.id === p.item" :disabled="off" :title="`Wear ${p.name}`" @click="act.preset(p.id)">
          <img v-if="hairThumbOf(p.id)" :src="hairThumbOf(p.id)" alt="" /><span v-else class="av-hair-swatch" :style="{ background: p.colour || '#6b4a3a' }" aria-hidden="true"></span><span>{{ p.name }}</span>
        </button>
      </div>
    </template>

    <template v-if="designer">
      <h3>From the hair designer</h3>
      <div v-if="designerIcon" class="av-tiles av-hair-tiles" role="group" aria-label="The hair designer's project">
        <button id="av-hair-designer-project" type="button" class="av-tile" :disabled="off" :title="`Wear ${designerIcon.name}, the hairstyle open in the hair designer`" @click="act.fromDesigner()">
          <img :src="designerIcon.url" alt="" /><span>{{ designerIcon.name }}</span><span class="caption">{{ designerIcon.locks }} lock{{ designerIcon.locks === 1 ? '' : 's' }}</span>
        </button>
      </div>
      <Btn id="av-hair-designer" icon="spline" block :disabled="off" title="Wear the hairstyle open in the hair designer, with its head accessories" @click="act.fromDesigner()">Wear the Hair Designer's Hair</Btn>
      <p class="caption">The hairstyle open in the hair designer, made into a hair item as Export would. Its accessories come with it.</p>
    </template>

    <template v-if="spares.length">
      <h3>In this character's closet</h3>
      <div class="av-hair-list" role="group" aria-label="The closet's other hair pieces">
        <ListRow v-for="h in spares" :id="`av-hair-closet-${h.id}`" :key="h.id" as="button" icon="waves" :name="h.name" :class="{ disabled: off }" :title="`Wear ${h.name}`" @click="!off && act.wearCloset(h.id)" />
      </div>
    </template>

    <h3>From a file</h3>
    <Btn id="av-hair-file" icon="folder-open" block :disabled="off" @click="input?.click()">Open a Hair Item…</Btn>
    <input ref="input" type="file" accept=".vrmxw" hidden @change="onFile" />
    <p class="caption">A hair item (.vrmxw), such as one exported from the hair designer.</p>
    <p v-if="busy" class="caption">{{ busy }}</p>
  </section>
</template>
