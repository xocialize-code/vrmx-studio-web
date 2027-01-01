<!-- What can be changed about the chosen garment beside her (wardrobe/clothes.js `choices`): its sleeves, fabric, colours, where
     its hem ends, length and size, each change one undo step. The module that made the garment says which there are; a row it hasn't isn't shown. A
     slider changes the garment when it is let go, for cloth may have to be cut and hung again. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Slider from '@/components/Slider.vue';
import type { GarmentChange, GarmentChoices, GarmentSlider } from '@shell/modules.ts';

const props = defineProps<{ choices: GarmentChoices & { id: string }; name: string; disabled?: boolean; busy?: boolean; act: (set: GarmentChange) => any }>();

const partId = ref<string | null>(null);
const colorId = ref<string | null>(null);
const more = ref(false);
watch(() => props.choices.id, () => { partId.value = null; colorId.value = null; more.value = false; });
const part = computed(() => props.choices.parts.find((p) => p.id === partId.value) || props.choices.parts[0]);
const color = computed(() => part.value.colors.find((c) => c.id === colorId.value) || part.value.colors[0]);
// (asked for and still being made: shown at once)
const asked = ref<GarmentChange>({});
watch(() => props.choices, () => { asked.value = {}; });
const cloth = computed(() => asked.value.cloth ?? part.value.cloth);
const print = computed(() => asked.value.print ?? part.value.print);
const hex = computed(() => (asked.value.color?.id === color.value.id ? asked.value.color.hex : color.value.hex).toLowerCase());

const sleeves = computed(() => asked.value.sleeves ?? props.choices.sleeves?.value);
// the place its hem is kept at, until so many centimeters are asked for
const hem = computed(() => asked.value.hem ?? (asked.value.length == null ? props.choices.length?.hem ?? null : null));

const failures = ref(0);
async function change(set: GarmentChange) {
  const of = part.value.id === props.choices.parts[0].id || set.length != null || set.hem != null || set.size != null || set.sleeves != null ? set : { part: part.value.id, ...set };
  const { length, hem: place, ...others } = asked.value;
  asked.value = { ...others, ...(set.hem == null && length != null ? { length } : {}), ...(set.length == null && place != null ? { hem: place } : {}), ...set };
  const r = await props.act(of);
  // (nothing came of it: the rows go back to how the garment is)
  if (!r?.changed) { asked.value = {}; failures.value++; }
}

// what the row offers before More…: the cloth and the print it has, then the prints most asked for
const QUICK = ['none', 'plaid', 'stripes', 'dots'];
const clothName = computed(() => props.choices.cloths.find((c) => c.id === cloth.value)?.name || null);
const quick = computed(() => {
  const now = props.choices.prints.find((p) => p.id === print.value);
  return [...(now ? [now] : []), ...props.choices.prints.filter((p) => QUICK.includes(p.id) && p.id !== print.value)].slice(0, 3);
});

// a few colours that go with each other, and any other through the system's picker
const SWATCHES = [['#f4f1ea', 'Cream'], ['#1d1d24', 'Black'], ['#8a8d98', 'Gray'], ['#2b3550', 'Navy'], ['#4f7cac', 'Blue'], ['#2f5a4a', 'Green'], ['#a03040', 'Red'], ['#dd9fb0', 'Pink'], ['#c99a3b', 'Ochre'], ['#6b4a36', 'Brown']] as const;
const listed = computed(() => SWATCHES.some(([h]) => h === hex.value));
// the picker says every colour it passes: the garment gets the one it rests on
let resting: ReturnType<typeof setTimeout> | undefined;
function pick(h: string, soon = false) {
  clearTimeout(resting);
  const id = color.value.id, go = () => { if (h.toLowerCase() !== color.value.hex.toLowerCase() || color.value.id !== id) change({ color: { id, hex: h.toLowerCase() } }); };
  if (soon) resting = setTimeout(go, 250); else go();
}

const said = (s: GarmentSlider, v: number) => (s.unit === '%' ? `${Math.round(v * 100)} %` : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} cm`);
const sliders = computed(() => (['length', 'size'] as const).flatMap((id) => { const s = props.choices[id]; return s ? [{ id, s, name: s.name || (id === 'length' ? 'Length' : 'Size'), value: asked.value[id] ?? s.value }] : []; }));
const TITLES = { cm: { length: 'Longer or shorter than it is made for her', size: 'Roomier or closer than it is made for her' }, '%': { length: '', size: '' } };
// (a length that was asked for lets go of the place its hem is kept at, also where it is as long as that)
const release = (id: 'length' | 'size', v: number) => { if (v !== props.choices[id]!.value || (id === 'length' && hem.value)) change({ [id]: v }); };
</script>

<template>
  <div id="av-garment-rows" class="av-rows" :aria-busy="busy">
    <div v-if="choices.sleeves && choices.sleeves.list.length > 1" class="av-cuts" role="group" :aria-label="`${name}: sleeves`">
      <span class="av-cuts-label">Sleeves</span>
      <span class="av-cuts-list"><button v-for="s in choices.sleeves.list" :id="`av-sleeves-${s.id}`" :key="s.id" type="button" :class="['av-cut', { on: s.id === sleeves }]" :aria-pressed="s.id === sleeves" :title="`${s.about ? `${s.about.charAt(0).toUpperCase()}${s.about.slice(1)}` : s.name}${s.id === choices.sleeves.start ? ': the ones it is made with' : ''}`" :disabled="disabled" @click="s.id !== sleeves && change({ sleeves: s.id })">{{ s.name }}</button></span>
    </div>

    <div v-if="choices.parts.length > 1" class="av-cuts" role="group" :aria-label="`${name}: which cloth`">
      <span class="av-cuts-label">Part</span>
      <span class="av-cuts-list"><button v-for="p in choices.parts" :id="`av-part-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`" :key="p.id" type="button" :class="['av-cut', { on: p === part }]" :aria-pressed="p === part" :title="`Fabric and color below are the ${p.name.toLowerCase()}’s`" @click="partId = p.id">{{ p.name }}</button></span>
    </div>

    <div class="av-cuts" role="group" :aria-label="`${name}: fabric`">
      <span class="av-cuts-label">Fabric</span>
      <span class="av-cuts-list">
        <template v-if="!more">
          <button v-if="clothName" id="av-fabric-now" type="button" class="av-cut on" title="The cloth it is made of: More… has the others" @click="more = true">{{ clothName }}</button>
          <button v-for="p in quick" :id="`av-print-${p.id}`" :key="p.id" type="button" :class="['av-cut', { on: p.id === print }]" :aria-pressed="p.id === print" :disabled="disabled" @click="p.id !== print && change({ print: p.id })">{{ p.name }}</button>
        </template>
        <span v-else class="av-fabrics">
          <template v-if="choices.cloths.length">
            <span class="av-fabrics-head">Cloth</span>
            <span class="av-cuts-list"><button v-for="c in choices.cloths" :id="`av-cloth-${c.id}`" :key="c.id" type="button" :class="['av-cut', { on: c.id === cloth }]" :aria-pressed="c.id === cloth" :disabled="disabled" @click="c.id !== cloth && change({ cloth: c.id })">{{ c.name }}</button></span>
            <span class="av-fabrics-head">Pattern</span>
          </template>
          <span class="av-cuts-list"><button v-for="p in choices.prints" :id="`av-print-${p.id}`" :key="p.id" type="button" :class="['av-cut', { on: p.id === print }]" :aria-pressed="p.id === print" :disabled="disabled" @click="p.id !== print && change({ print: p.id })">{{ p.name }}</button></span>
        </span>
        <button id="av-fabric-more" type="button" class="av-cut" :aria-expanded="more" @click="more = !more">{{ more ? 'Less' : 'More…' }}</button>
      </span>
    </div>

    <div class="av-cuts" role="group" :aria-label="`${name}: color`">
      <span class="av-cuts-label">Color</span>
      <span class="av-colors">
        <span v-if="part.colors.length > 1" class="av-cuts-list"><button v-for="c in part.colors" :id="`av-color-of-${c.id}`" :key="c.id" type="button" :class="['av-cut', 'av-color-of', { on: c === color }]" :aria-pressed="c === color" :title="`The colors below are for the ${c.name.toLowerCase()}`" @click="colorId = c.id"><span class="dot" :style="{ background: c.id === color.id ? hex : c.hex }"></span>{{ c.name }}</button></span>
        <span class="av-swatches">
          <button v-for="[h, n] in SWATCHES" :id="`av-color-${n.toLowerCase()}`" :key="h" type="button" :class="['swatch', 'round', { on: h === hex }]" :style="{ background: h }" :aria-label="n" :aria-pressed="h === hex" :title="n" :disabled="disabled" @click="pick(h)"></button>
          <label class="swatch-pick" title="Another color"><span :class="['swatch', 'round', { on: !listed, any: listed }]" :style="listed ? undefined : { background: hex }"></span><input id="av-color-any" type="color" :value="hex" :disabled="disabled" :aria-label="`Another color for the ${color.name.toLowerCase()}`" @input="pick(($event.target as HTMLInputElement).value, true)" @change="pick(($event.target as HTMLInputElement).value)" /></label>
        </span>
      </span>
    </div>

    <div v-if="choices.length?.hems?.length" class="av-cuts" role="group" :aria-label="`${name}: where its hem ends`">
      <span class="av-cuts-label">Hem</span>
      <span class="av-cuts-list"><button v-for="h in choices.length.hems" :id="`av-hem-${h.id}`" :key="h.id" type="button" :class="['av-cut', { on: h.id === hem }]" :aria-pressed="h.id === hem" :title="h.id === hem ? `Its hem is kept at ${h.at ?? h.name.toLowerCase()}. Length lets go of it` : `Its hem ends at ${h.at ?? h.name.toLowerCase()}, and stays there in another fabric or size`" :disabled="disabled" @click="h.id !== hem && change({ hem: h.id })">{{ h.name }}</button></span>
    </div>

    <Slider v-for="{ id, s, name: n, value } in sliders" :id="`av-garment-${id}`" :key="`${choices.id}-${id}-${failures}`" :name="n" :value="value" :min="s.min" :max="s.max" :step="s.step" :centred="s.unit === 'cm'" :origin="s.unit === 'cm' ? 0 : undefined"
      :reset-to="s.start" :changed="Math.abs(value - s.start) > 1e-6 || (id === 'length' && !!hem)" :display="said(s, value)" :title="TITLES[s.unit][id]" :class="{ off: disabled }" :inert="disabled" @release="(v: number) => release(id, v)" />
  </div>
</template>
