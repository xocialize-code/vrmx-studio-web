<!-- The Look panel's part for what is worked on the cloth by hand: its stitches, the pictures put on it and what is painted
     on its sheet (vrmx-core outfit/stitch.js and placed.js; src/outfit/work.js). All of it is painted into the garment's
     texture: none of it changes how the garment is cut. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import ColourRow from '@/components/ColourRow.vue';
import Slider from '@/components/Slider.vue';
import Icon from '@/components/Icon.vue';
import { PLACED_MAX, PLACED_WIDTH, STITCHES, STITCH_LENGTH } from '@vrmxa-core/outfit/index.js';
import { seamsFor, stitchEdgesFor, threadFor } from '../outfit/doc.js';
import { sideOf } from '../outfit/work.js';

const props = defineProps<{
  garment: any; disabled?: boolean; act: Record<string, any>; held?: Record<string, unknown>;
  url: (id: string) => string | null;
  // the picture that is chosen, what went wrong or was done last, and what the buttons do (App.vue)
  work: {
    state: { picked: number; where: string; error: string; note: string; busy: boolean };
    pick: (i: number) => void; add: (f: Blob) => any; change: (i: number, o: Record<string, any>, p?: object) => any;
    saveSheet: () => any; openSheet: (f: Blob) => any; paint: null | (() => any);
  };
}>();
const look = computed(() => props.garment.recipe.look || {});

const STITCH_NAMES: Record<string, string> = { none: 'None', single: 'Single row', double: 'Double row', zigzag: 'Zigzag' };
const stitch = computed(() => look.value.stitch || null);
const rows = computed(() => [
  ...(stitchEdgesFor(props.garment.recipe).length ? [{ key: 'edges', name: 'Hems and edges' }] : []),
  ...(seamsFor(props.garment.recipe) ? [{ key: 'seams', name: 'Seams' }] : []),
]);
const sewn = computed(() => rows.value.some((r) => (stitch.value?.[r.key] ?? 'none') !== 'none'));
const length = computed(() => stitch.value?.length ?? STITCH_LENGTH.default);

const SIDE_CHOICES = [['front', 'Front'], ['back', 'Back'], ['left', 'Left'], ['right', 'Right']];
const TYPES = 'image/png,image/jpeg,image/webp,image/gif';
const placed = computed(() => (look.value.placed || []).map((p: any, i: number) => ({ ...p, i, on: sideOf(p), src: props.held?.[p.image] ? props.url(p.image) : null })));
const one = computed(() => placed.value[props.work.state.picked] || null);
const cm = (m: number) => `${(m * 100).toFixed(1)} cm`;
const STEP = 0.005;
const ARROWS = [
  { id: 'left', name: 'Left', icon: 'chevron-left', by: { across: -STEP } }, { id: 'right', name: 'Right', icon: 'chevron-right', by: { across: STEP } },
  { id: 'up', name: 'Up', icon: 'chevron-down', by: { up: STEP } }, { id: 'down', name: 'Down', icon: 'chevron-down', by: { up: -STEP } },
];
const painted = computed(() => !!look.value.paint);
const addInput = ref<HTMLInputElement | null>(null), swapInput = ref<HTMLInputElement | null>(null), sheetInput = ref<HTMLInputElement | null>(null);
const over = ref(false);
function taken(e: Event, fn: (f: Blob) => any) {
  const el = e.target as HTMLInputElement, f = el.files?.[0];
  el.value = '';
  if (f) fn(f);
}
</script>

<template>
  <template v-if="rows.length">
    <h3>Stitching</h3>
    <div v-for="r in rows" :key="r.key" class="it-enum">
      <label class="small" :for="`it-stitch-${r.key}`">{{ r.name }}</label>
      <span class="hs-select"><select :id="`it-stitch-${r.key}`" :value="stitch?.[r.key] ?? 'none'" :disabled="disabled" @change="act.setStitch(garment.id, { [r.key]: ($event.target as HTMLSelectElement).value })">
        <option v-for="s in STITCHES" :key="s" :value="s">{{ STITCH_NAMES[s] || s }}</option>
      </select><Icon name="chevron-down" class="chev" /></span>
    </div>
    <template v-if="sewn">
      <Slider id="it-stitch-length" name="Stitch length" :value="length * 1000" :min="STITCH_LENGTH.min * 1000" :max="STITCH_LENGTH.max * 1000" :step="0.5" :reset-to="STITCH_LENGTH.default * 1000" :changed="length !== STITCH_LENGTH.default"
        :display="`${(length * 1000).toFixed(1)} mm`" title="How long one stitch is"
        @update:value="(v: number) => act.setStitch(garment.id, { length: v / 1000 })" />
      <ColourRow id="it-colour-stitch" name="Thread" :value="stitch.color || threadFor(garment.recipe)" :changed="!!stitch.color" caption="Reset goes back to the one that suits the cloth"
        @update:value="(v: string) => act.setStitch(garment.id, { colour: v })" @reset="act.setStitch(garment.id, { colour: null }, { coalesce: false })" />
    </template>
  </template>

  <h3>Pictures</h3>
  <div :class="['it-placed', { over }]" data-drop="placed" @dragover="over = true" @dragleave="over = false" @drop="over = false">
    <p v-if="!placed.length" class="caption">Put a logo, a print or a badge on the cloth, then drag it where it belongs, on the garment.</p>
    <ul v-else id="it-placed" class="it-garments" aria-label="Pictures on the garment">
      <li v-for="p in placed" :key="p.i" :class="{ on: p.i === work.state.picked }">
        <button type="button" class="it-garment" :aria-pressed="p.i === work.state.picked" @click="work.pick(p.i)">
          <img v-if="p.src" class="it-thumb" :src="p.src" alt="" /><span v-else class="it-thumb none"><Icon name="triangle-alert" /></span>
          <span class="grow"><span class="name">{{ p.on.name }}</span><span class="sub">{{ p.src ? `${cm(p.width)} wide` : 'Its picture is missing: choose it again' }}</span></span>
        </button>
        <span class="it-garment-tools"><button type="button" :aria-label="`Remove the picture on: ${p.on.name}`" title="Remove" @click="act.removePlaced(garment.id, p.i)"><Icon name="trash-2" /></button></span>
      </li>
    </ul>
    <input ref="addInput" type="file" aria-label="Put a picture on" :accept="TYPES" hidden @change="taken($event, work.add)" />
    <input ref="swapInput" type="file" aria-label="Another picture" :accept="TYPES" hidden @change="taken($event, (f) => one && work.change(one.i, { source: f }))" />
    <div class="it-acts"><button id="it-placed-add" type="button" class="hs-btn" :disabled="disabled || work.state.busy || placed.length >= PLACED_MAX" :title="placed.length >= PLACED_MAX ? `A garment has ${PLACED_MAX} pictures at most` : 'A PNG, JPEG or WebP, or drop one here. Clear parts of a PNG stay clear.'" @click="addInput?.click()"><Icon name="image" />Put a Picture On…</button></div>
  </div>
  <p v-if="work.state.error && work.state.where === 'placed'" id="it-placed-error" class="caption it-picture-error" role="alert">{{ work.state.error }}</p>
  <template v-if="one">
    <Slider id="it-placed-width" :key="`${one.i} width`" name="Width" :value="one.width * 100" :min="PLACED_WIDTH.min * 100" :max="PLACED_WIDTH.max * 100" :step="0.5" :display="cm(one.width)" title="How wide the picture is on the cloth"
      @update:value="(v: number) => work.change(one.i, { width: v / 100 })" />
    <Slider id="it-placed-turn" :key="`${one.i} turn`" name="Turn" :value="one.turn || 0" :min="-180" :max="180" :step="1" centred :origin="0" :reset-to="0" :changed="!!one.turn" :display="`${Math.round(one.turn || 0)}°`" title="How far the picture is turned"
      @update:value="(v: number) => work.change(one.i, { turn: v })" />
    <div class="it-enum">
      <label class="small" for="it-placed-side">On</label>
      <span class="hs-select"><select id="it-placed-side" :value="one.on.side" :disabled="disabled" title="To the middle of that side. Left and right are the wearer’s." @change="work.change(one.i, { side: ($event.target as HTMLSelectElement).value }, { coalesce: false })">
        <option v-for="[s, name] in SIDE_CHOICES" :key="s" :value="s">{{ name }}</option>
      </select><Icon name="chevron-down" class="chev" /></span>
    </div>
    <div class="it-acts">
      <span class="it-arrows" role="group" aria-label="Move the picture 5 mm"><button v-for="a in ARROWS" :id="`it-placed-${a.id}`" :key="a.id" type="button" class="hs-btn" :aria-label="a.name" :title="`${a.name} 5 mm`" @click="work.change(one.i, a.by)"><Icon :name="a.icon" :class="a.id" /></button></span>
      <button id="it-placed-swap" type="button" class="hs-btn" :disabled="disabled || work.state.busy" @click="swapInput?.click()">Another Picture…</button>
    </div>
  </template>

  <h3>Paint</h3>
  <template v-if="work.paint">
    <p class="caption">Every part lies flat on one sheet in the Pixel Editor, and the character wears what you paint as you paint it.</p>
    <div class="it-acts"><button id="it-paint" type="button" class="hs-btn primary" :disabled="disabled || work.state.busy" @click="work.paint()"><Icon name="paintbrush" />Paint Details</button></div>
    <p class="caption">Or paint it somewhere else: save the sheet, and open it here again.</p>
  </template>
  <p v-else class="caption">{{ painted ? 'This garment is painted. Save its sheet to go on painting.' : 'Every part lies flat on one sheet. Save it, paint on it in any picture editor that keeps a PNG clear, and open it here again.' }}</p>
  <input ref="sheetInput" type="file" aria-label="Open a painted sheet" accept="image/png,image/webp" hidden @change="taken($event, work.openSheet)" />
  <div class="it-acts">
    <button id="it-sheet-save" type="button" class="hs-btn" :disabled="disabled || work.state.busy" @click="work.saveSheet()"><Icon name="download" />Save the Sheet…</button>
    <button id="it-sheet-open" type="button" class="hs-btn" :disabled="disabled || work.state.busy" @click="sheetInput?.click()"><Icon name="paintbrush" />Open a Painted Sheet…</button>
    <button v-if="painted" id="it-sheet-off" type="button" class="hs-btn" @click="act.setPaint(garment.id, null)">Take the Paint Off</button>
  </div>
  <p v-if="work.state.error && work.state.where === 'paint'" id="it-paint-error" class="caption it-picture-error" role="alert">{{ work.state.error }}</p>
  <p v-else-if="work.state.note" id="it-paint-note" class="caption">{{ work.state.note }}</p>
  <p class="caption">The lines and names round the parts only help while you paint: they never show on the cloth.</p>
</template>
