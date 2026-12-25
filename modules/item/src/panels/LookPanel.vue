<!-- The Look panel: the selected garment's colours (the cloth's, and a collar's, the cuffs', a hood's, a frill's and a petticoat's own while it has them),
     trim, stripes, a lace edge, an ornamental border, pattern, painted details, lining and shading. A
     pattern, trim of another colour than the cloth, stripes, a border and details (a closure, a belt, a bow, buttons
     at the sleeves' ends) are baked into a
     texture per part (vrmx-core outfit/bake.js): the stage draws the same pixels the item gets. A garment is offered
     only the details it takes (a boot lacing alone) and the edges it has. A pattern may be a picture a person
     chooses or drops here: the outfit keeps it (src/outfit/pictures.js) and the bake repeats it across the cloth.
     Its stitches, the pictures put on one place of it and its paint are ./WorkSections.vue's. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ColourRow from '@/components/ColourRow.vue';
import Segmented from '@/components/Segmented.vue';
import Slider from '@/components/Slider.vue';
import Toggle from '@/components/Toggle.vue';
import Icon from '@/components/Icon.vue';
import WorkSections from './WorkSections.vue';
import { PRESETS, BELT_WIDTH, LACE_WIDTH, BORDERS, BORDER_WIDTH, PICTURE_REPEAT, closureOf } from '@vrmxa-core/outfit/index.js';
import { PATTERNS, PATTERN_SCALE, TRIM_MAX, DETAIL_COLOURS, detailColour, bandColour, bandsOn, edgesFor, laceEdgesFor, borderEdgesFor, closuresFor, takes } from '../outfit/doc.js';

const props = defineProps<{
  garment: any; disabled?: boolean; act: Record<string, any>;
  // a picture as the pattern: url(id) → what to show for a kept picture, choose(garmentId, file) takes one in
  // (→ whether it was taken; why it wasn't comes back as pictureError)
  picture?: { url: (id: string) => string | null; choose: (id: string, file: Blob) => Promise<boolean> };
  pictureError?: string;
  // the pictures the outfit holds ({ id: … }), so the panel follows one taken or lost
  held?: Record<string, unknown>;
  // stitches, pictures put on and paint (./WorkSections.vue)
  work?: any;
}>();
const look = computed(() => props.garment?.recipe.look || {});
const colors = computed(() => look.value.colors || {});
const preset = computed(() => (PRESETS as any)[props.garment?.recipe.preset]?.look || null);
const startColour = (key: string) => preset.value?.colors?.[key] || (key === 'lining' ? colors.value.trim : '#808080');
const pattern = computed(() => look.value.pattern || { type: 'none', scale: 1 });
const PATTERN_NAMES: Record<string, string> = { none: 'None', stripes: 'Stripes', plaid: 'Plaid', dots: 'Dots', knit: 'Knit', denim: 'Denim', camo: 'Camo', image: 'Picture…' };
// a picture as the pattern: the one the look names, if the outfit holds it
const isPicture = computed(() => pattern.value.type === 'image');
const heldPicture = computed(() => (pattern.value.image && props.held?.[pattern.value.image] ? pattern.value.image : null));
const pictureSrc = computed(() => (heldPicture.value ? props.picture?.url(heldPicture.value) ?? null : null));
const pictureInput = ref<HTMLInputElement | null>(null);
const pictureBusy = ref(false);
const pictureOver = ref(false);
// Picture… was picked for a garment that has no picture yet: the row is shown, empty, to choose one or drop one on
// (the chooser is asked for at once too, where a menu's choice may open one)
const asking = ref(false);
const showPicture = computed(() => isPicture.value || asking.value);
const PICTURE_TYPES = 'image/png,image/jpeg,image/webp,image/gif';
async function takePicture(file: Blob | null | undefined) {
  if (!file || !props.picture || pictureBusy.value) return;
  pictureBusy.value = true;
  try { if (await props.picture.choose(props.garment.id, file)) asking.value = false; } finally { pictureBusy.value = false; }
}
function onPattern(e: Event) {
  const el = e.target as HTMLSelectElement, type = el.value;
  // a picture pattern starts with its picture: the one the garment had, or one chosen now
  if (type === 'image' && !heldPicture.value) { asking.value = true; pictureInput.value?.click(); return; }
  asking.value = false;
  props.act.setPattern(props.garment.id, { type });
}
function onPictureFile(e: Event) {
  const el = e.target as HTMLInputElement, f = el.files?.[0];
  el.value = '';
  takePicture(f);
}
// (a drop on the row is taken by the designer, as a drop anywhere on it is: App.vue onDropAnywhere)
watch(() => props.garment?.id, () => { asking.value = false; });
// how wide one repeat is on the cloth, in the words the slider shows
const repeatMm = computed(() => Math.round((PICTURE_REPEAT * 1000) / (pattern.value.scale || 1)));
const shading = computed({ get: () => look.value.shading || 'toon', set: (v: string) => props.act.setShading(props.garment.id, v) });
const lining = computed({ get: () => !!colors.value.lining, set: (v: boolean) => props.act.setLining(props.garment.id, v) });
const startTrim = computed(() => preset.value?.trimWidth ?? 0.012);
// what the trim colour paints: a pinned piece has one place for it and no hems
const trimCaption = computed(() => {
  const { family, style } = props.garment?.recipe || ({} as any);
  if (family === 'eyewear') return 'The lenses, when Tailor’s Lenses is Solid';
  if (family === 'tail') return style === 'fox' ? 'The tip, when the trim has a width' : 'The band along the hems, cuffs and openings';
  if (family === 'headwear' && (style === 'catEars' || style === 'rabbitEars')) return 'The ears’ insides, when the trim has a width';
  return 'The band along the hems, cuffs and openings';
});

// a collar, cuffs, a hood, a frill and a petticoat, while the garment has them: each in the cloth's colour or one of its own
const BAND_NAMES: Record<string, { name: string; toggle: string; caption: string }> = {
  collar: { name: 'Collar', toggle: 'Collar colour', caption: 'The collar, apart from the cloth' },
  cuff: { name: 'Cuffs', toggle: 'Cuff colour', caption: 'The cuffs, apart from the cloth' },
  hood: { name: 'Hood', toggle: 'Hood colour', caption: 'The hood, apart from the cloth' },
  frill: { name: 'Frill', toggle: 'Frill colour', caption: 'The frill along the hem, apart from the cloth' },
  petticoat: { name: 'Petticoat', toggle: 'Petticoat colour', caption: 'The petticoat under the hem, apart from the cloth' },
};
const bands = computed(() => (props.garment ? bandsOn(props.garment.recipe) : []));
const startBand = (b: string) => bandColour(props.garment.recipe, b) || DETAIL_COLOURS.light;

// the edges the garment has, for its trim and its stripes
const EDGE_NAMES: Record<string, string> = { neck: 'Neck', cuff: 'Cuffs', front: 'Front', waist: 'Waist', side: 'Sides', hem: 'Hem', sole: 'Sole', upper: 'Upper edge', lower: 'Lower edge' };
const edges = computed(() => (props.garment ? edgesFor(props.garment.recipe) : []));
const trimAt = computed(() => (Array.isArray(look.value.trimAt) ? edges.value.filter((e: string) => look.value.trimAt.includes(e)) : edges.value));
const toggled = (list: string[], e: string) => (list.includes(e) ? list.filter((x) => x !== e) : [...list, e]);
const stripes = computed(() => look.value.stripes || null);
const stripeCount = computed({ get: () => String(stripes.value?.count ?? 0), set: (v: string) => props.act.setStripes(props.garment.id, { count: Number(v) }, { coalesce: false }) });
// a lace edge, on the edges that take one (a hat has none)
const laceEdges = computed(() => (props.garment ? laceEdgesFor(props.garment.recipe) : []));
const lace = computed(() => look.value.lace || null);
// (of the edges it names, those the garment still has for lace: an edge named before a front was opened or a hood put
// on is kept in the recipe and not painted)
const laceAt = computed(() => (lace.value ? laceEdges.value.filter((e) => lace.value.at.includes(e)) : []));
const laceOn = computed({ get: () => !!lace.value, set: (v: boolean) => props.act.setLace(props.garment.id, { on: v }) });
// an ornamental border, on the edges that take one (as lace's: of the edges it names, those the garment still has)
const borderEdges = computed(() => (props.garment ? borderEdgesFor(props.garment.recipe) : []));
const border = computed(() => look.value.border || null);
const borderAt = computed(() => (border.value ? borderEdges.value.filter((e) => border.value.at.includes(e)) : []));
const borderOn = computed({ get: () => !!border.value, set: (v: boolean) => props.act.setBorder(props.garment.id, { on: v }) });
const BORDER_NAMES: Record<string, string> = { diamonds: 'Diamonds', zigzag: 'Zigzag', waves: 'Waves', key: 'Key' };

// the painted details the garment's family takes
const can = (detail: string) => !!props.garment && takes(props.garment.recipe, detail);
// the colour a detail starts in on this garment: what Reset goes back to
const startDetail = (detail: string) => detailColour(props.garment.recipe, detail);
// (a front is offered every closure, a boot lacing alone; a closure the garment does not take shows as none)
const closureKinds = computed(() => (props.garment ? closuresFor(props.garment.recipe) : []));
const closure = computed(() => { const c = closureOf(look.value); return c && closureKinds.value.includes(c.type) ? c : null; });
const boot = computed(() => props.garment?.recipe.family === 'footwear');
const CLOSURE_NAMES: Record<string, string> = { none: 'None', buttons: 'Buttons', double: 'Two rows', zip: 'Zip', lacing: 'Lacing', braid: 'Braid' };
const CLOSURE_COLOUR: Record<string, string> = { zip: 'Zip colour', lacing: 'Lace colour', braid: 'Braid colour' };
const cuffButtons = computed(() => look.value.cuffButtons || null);
const cuffButtonCount = computed({ get: () => String(cuffButtons.value?.count ?? 0), set: (v: string) => props.act.setCuffButtons(props.garment.id, { count: Number(v) }, { coalesce: false }) });
// (in the closure's colour where the garment has one, so the buttons match)
const startCuffButtons = () => closure.value?.color || startDetail('cuffButtons');
const belt = computed(() => look.value.belt || null);
const beltOn = computed({ get: () => !!belt.value, set: (v: boolean) => props.act.setBelt(props.garment.id, { on: v }) });
const buckleOn = computed({ get: () => !!belt.value?.buckle, set: (v: boolean) => props.act.setBelt(props.garment.id, { buckle: v }, { coalesce: false }) });
const bowOn = computed({ get: () => !!look.value.bow, set: (v: boolean) => props.act.setBow(props.garment.id, v ? true : null) });
</script>

<template>
  <section v-if="garment" class="hs-section it-look av-look">
    <h3>Colour</h3>
    <ColourRow id="it-colour-base" name="Base" :value="colors.base || '#808080'" :changed="(colors.base || '#808080') !== startColour('base')" caption="The cloth's colour"
      @update:value="(v: string) => act.setColour(garment.id, 'base', v)" @reset="act.setColour(garment.id, 'base', startColour('base'), { coalesce: false })" />

    <template v-for="b in bands" :key="b">
      <div class="it-toggle-row"><span class="small">{{ BAND_NAMES[b].toggle }}</span><Toggle :id="`it-${b}-own`" :model-value="!!colors[b]" :label="BAND_NAMES[b].toggle" @update:model-value="(v: boolean) => act.setBandColour(garment.id, b, v ? true : null)" /></div>
      <ColourRow v-if="colors[b]" :id="`it-colour-${b}`" :name="BAND_NAMES[b].name" :value="colors[b]" :changed="colors[b] !== startBand(b)" :caption="BAND_NAMES[b].caption"
        @update:value="(v: string) => act.setBandColour(garment.id, b, v)" @reset="act.setBandColour(garment.id, b, startBand(b), { coalesce: false })" />
    </template>

    <h3>Trim</h3>
    <ColourRow id="it-colour-trim" name="Trim" :value="colors.trim || '#808080'" :changed="(colors.trim || '#808080') !== startColour('trim')" :caption="trimCaption"
      @update:value="(v: string) => act.setColour(garment.id, 'trim', v)" @reset="act.setColour(garment.id, 'trim', startColour('trim'), { coalesce: false })" />
    <Slider id="it-trim-width" name="Trim width" :value="look.trimWidth ?? 0" :min="0" :max="TRIM_MAX" :step="0.001" :reset-to="startTrim" :changed="(look.trimWidth ?? 0) !== startTrim"
      :display="`${Math.round((look.trimWidth ?? 0) * 1000)} mm`" title="How far the trim reaches in from each hem; 0 for none"
      @update:value="(v: number) => act.setTrimWidth(garment.id, v)" />
    <template v-if="edges.length > 1 && (look.trimWidth ?? 0) > 0">
      <label class="small it-sub">Trim on</label>
      <div id="it-trim-at" class="seg block it-edges" role="group" aria-label="The edges that take the trim">
        <button v-for="e in edges" :id="`it-trim-at-${e}`" :key="e" type="button" role="checkbox" :aria-checked="trimAt.includes(e)" :class="{ on: trimAt.includes(e) }" @click="act.setTrimAt(garment.id, toggled(trimAt, e))">{{ EDGE_NAMES[e] || e }}</button>
      </div>
    </template>

    <h3>Stripes</h3>
    <Segmented id="it-stripes" v-model="stripeCount" label="Stripes" :options="[{ value: '0', label: 'None' }, { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]" block />
    <template v-if="stripes">
      <ColourRow id="it-colour-stripes" name="Stripe colour" :value="stripes.color" :changed="stripes.color !== (colors.pattern || '').toLowerCase()" caption="Lines along the edges below"
        @update:value="(v: string) => act.setStripes(garment.id, { colour: v })" @reset="act.setStripes(garment.id, { colour: colors.pattern }, { coalesce: false })" />
      <div id="it-stripes-at" class="seg block it-edges" role="group" aria-label="The edges the stripes follow">
        <button v-for="e in edges" :id="`it-stripes-at-${e}`" :key="e" type="button" role="checkbox" :aria-checked="stripes.at.includes(e)" :class="{ on: stripes.at.includes(e) }" @click="act.setStripes(garment.id, { at: toggled(stripes.at, e) })">{{ EDGE_NAMES[e] || e }}</button>
      </div>
    </template>

    <template v-if="laceEdges.length">
      <h3>Lace</h3>
      <div class="it-toggle-row"><span class="small">Lace edge</span><Toggle id="it-lace" v-model="laceOn" label="Lace edge" /></div>
      <template v-if="lace">
        <ColourRow id="it-colour-lace" name="Lace colour" :value="lace.color" :changed="lace.color !== DETAIL_COLOURS.light" caption="Its holes are cut out, along the edges below"
          @update:value="(v: string) => act.setLace(garment.id, { colour: v })" @reset="act.setLace(garment.id, { colour: DETAIL_COLOURS.light }, { coalesce: false })" />
        <Slider id="it-lace-width" name="Lace width" :value="lace.width" :min="LACE_WIDTH.min" :max="LACE_WIDTH.max" :step="0.001" :reset-to="LACE_WIDTH.default" :changed="lace.width !== LACE_WIDTH.default"
          :display="`${Math.round(lace.width * 1000)} mm`" title="How wide the lace is"
          @update:value="(v: number) => act.setLace(garment.id, { width: v })" />
        <div id="it-lace-at" class="seg block it-edges" role="group" aria-label="The edges the lace follows">
          <button v-for="e in laceEdges" :id="`it-lace-at-${e}`" :key="e" type="button" role="checkbox" :aria-checked="laceAt.includes(e)" :class="{ on: laceAt.includes(e) }" @click="act.setLace(garment.id, { at: toggled(laceAt, e) })">{{ EDGE_NAMES[e] || e }}</button>
        </div>
      </template>
    </template>

    <template v-if="borderEdges.length">
      <h3>Border</h3>
      <div class="it-toggle-row"><span class="small">Ornamental border</span><Toggle id="it-border" v-model="borderOn" label="Ornamental border" /></div>
      <template v-if="border">
        <div class="it-enum">
          <label class="small" for="it-border-motif">Motif</label>
          <span class="hs-select"><select id="it-border-motif" :value="border.motif" :disabled="disabled" @change="act.setBorder(garment.id, { motif: ($event.target as HTMLSelectElement).value })">
            <option v-for="m in BORDERS" :key="m" :value="m">{{ BORDER_NAMES[m] || m }}</option>
          </select><Icon name="chevron-down" class="chev" /></span>
        </div>
        <ColourRow id="it-colour-border" name="Border colour" :value="border.color" :changed="border.color !== startDetail('border')" caption="A motif repeated along the edges below"
          @update:value="(v: string) => act.setBorder(garment.id, { colour: v })" @reset="act.setBorder(garment.id, { colour: startDetail('border') }, { coalesce: false })" />
        <Slider id="it-border-width" name="Border width" :value="border.width" :min="BORDER_WIDTH.min" :max="BORDER_WIDTH.max" :step="0.001" :reset-to="BORDER_WIDTH.default" :changed="border.width !== BORDER_WIDTH.default"
          :display="`${Math.round(border.width * 1000)} mm`" title="How tall the motif is; on a cuff, a collar or a frill, as tall as that part has room for"
          @update:value="(v: number) => act.setBorder(garment.id, { width: v })" />
        <div id="it-border-at" class="seg block it-edges" role="group" aria-label="The edges the border follows">
          <button v-for="e in borderEdges" :id="`it-border-at-${e}`" :key="e" type="button" role="checkbox" :aria-checked="borderAt.includes(e)" :class="{ on: borderAt.includes(e) }" @click="act.setBorder(garment.id, { at: toggled(borderAt, e) })">{{ EDGE_NAMES[e] || e }}</button>
        </div>
      </template>
    </template>

    <h3>Pattern</h3>
    <div class="it-enum">
      <label class="small" for="it-pattern">Pattern</label>
      <span class="hs-select"><select id="it-pattern" :value="asking ? 'image' : pattern.type" :disabled="disabled" @change="onPattern">
        <option v-for="p in PATTERNS" :key="p" :value="p">{{ PATTERN_NAMES[p] || p }}</option>
      </select><Icon name="chevron-down" class="chev" /></span>
    </div>
    <input ref="pictureInput" type="file" aria-label="Choose a picture for the pattern" :accept="PICTURE_TYPES" hidden @change="onPictureFile" />
    <p v-if="pictureError" id="it-picture-error" class="caption it-picture-error" role="alert">{{ pictureError }}</p>
    <template v-if="showPicture">
      <div id="it-picture" :class="['it-picture', { over: pictureOver, missing: isPicture && !pictureSrc, empty: !isPicture }]" @dragover="pictureOver = true" @dragleave="pictureOver = false" @drop="pictureOver = false">
        <img v-if="pictureSrc" id="it-picture-shown" :src="pictureSrc" alt="The pattern's picture" />
        <span v-else class="it-picture-none"><Icon :name="isPicture ? 'triangle-alert' : 'image'" /></span>
        <span class="it-picture-text">
          <span class="small">{{ pictureSrc ? 'Picture' : isPicture ? 'Picture missing' : 'No picture yet' }}</span>
          <span class="it-picture-note">{{ pictureSrc ? 'Repeats across the cloth. Its clear places show the base colour.' : isPicture ? 'This outfit doesn’t hold the picture: choose it again.' : 'Choose a picture file, or drop one here.' }}</span>
        </span>
        <button id="it-picture-choose" type="button" class="hs-btn" :disabled="disabled || pictureBusy" title="Choose a picture, or drop one here" @click="pictureInput?.click()">Choose…</button>
      </div>
    </template>
    <template v-if="isPicture">
      <Slider id="it-pattern-scale" name="Repeat every" :value="pattern.scale ?? 1" :min="PATTERN_SCALE.min" :max="PATTERN_SCALE.max" :step="0.05" :reset-to="1" :changed="(pattern.scale ?? 1) !== 1"
        :display="`${repeatMm} mm`" title="How wide one repeat of the picture is on the cloth; higher is smaller and more often"
        @update:value="(v: number) => act.setPattern(garment.id, { scale: v })" />
    </template>
    <template v-else-if="pattern.type !== 'none'">
      <ColourRow id="it-colour-pattern" name="Pattern colour" :value="colors.pattern || '#ffffff'" :changed="(colors.pattern || '#ffffff') !== startColour('pattern')" caption="The pattern's second colour, over the base"
        @update:value="(v: string) => act.setColour(garment.id, 'pattern', v)" @reset="act.setColour(garment.id, 'pattern', startColour('pattern'), { coalesce: false })" />
      <Slider id="it-pattern-scale" name="Scale" :value="pattern.scale ?? 1" :min="PATTERN_SCALE.min" :max="PATTERN_SCALE.max" :step="0.05" :reset-to="1" :changed="(pattern.scale ?? 1) !== 1"
        :display="`${(pattern.scale ?? 1).toFixed(2)}×`" title="How often the pattern repeats: 2 is half its usual size on cloth, 0.5 twice"
        @update:value="(v: number) => act.setPattern(garment.id, { scale: v })" />
    </template>

    <template v-if="can('closure') || can('belt') || can('bow') || can('cuffButtons')">
      <h3>Details</h3>
      <template v-if="can('closure')">
        <div class="it-enum">
          <label class="small" for="it-closure">{{ boot ? 'Lacing' : 'Closure' }}</label>
          <span class="hs-select"><select id="it-closure" :value="closure?.type || 'none'" :disabled="disabled" @change="act.setClosure(garment.id, { type: ($event.target as HTMLSelectElement).value === 'none' ? null : ($event.target as HTMLSelectElement).value }, { coalesce: false })">
            <option v-for="c in ['none', ...closureKinds]" :key="c" :value="c">{{ CLOSURE_NAMES[c] || c }}</option>
          </select><Icon name="chevron-down" class="chev" /></span>
        </div>
        <ColourRow v-if="closure" id="it-colour-closure" :name="CLOSURE_COLOUR[closure.type] || 'Button colour'" :value="closure.color || startDetail('closure')" :changed="!!closure.color && closure.color !== startDetail('closure')" :caption="boot ? 'Up the front of each shaft' : 'Down the front, or along an open front\'s edge'"
          @update:value="(v: string) => act.setClosure(garment.id, { colour: v })" @reset="act.setClosure(garment.id, { colour: startDetail('closure') }, { coalesce: false })" />
      </template>
      <template v-if="can('cuffButtons')">
        <label class="small it-sub">Cuff buttons</label>
        <Segmented id="it-cuff-buttons" v-model="cuffButtonCount" label="Cuff buttons" :options="[{ value: '0', label: 'None' }, { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]" block />
        <ColourRow v-if="cuffButtons" id="it-colour-cuff-buttons" name="Cuff button colour" :value="cuffButtons.color" :changed="cuffButtons.color !== startCuffButtons()" caption="At each sleeve's end, in a row up the arm; on a cuff, in the middle of it"
          @update:value="(v: string) => act.setCuffButtons(garment.id, { colour: v })" @reset="act.setCuffButtons(garment.id, { colour: startCuffButtons() }, { coalesce: false })" />
      </template>
      <template v-if="can('belt')">
        <div class="it-toggle-row"><span class="small">Belt</span><Toggle id="it-belt" v-model="beltOn" label="Belt" /></div>
        <template v-if="belt">
          <ColourRow id="it-colour-belt" name="Belt colour" :value="belt.color" :changed="belt.color !== startDetail('belt')" caption="A band at the waist"
            @update:value="(v: string) => act.setBelt(garment.id, { colour: v })" @reset="act.setBelt(garment.id, { colour: startDetail('belt') }, { coalesce: false })" />
          <Slider id="it-belt-width" name="Belt width" :value="belt.width" :min="BELT_WIDTH.min" :max="BELT_WIDTH.max" :step="0.001" :reset-to="BELT_WIDTH.default" :changed="belt.width !== BELT_WIDTH.default"
            :display="`${Math.round(belt.width * 1000)} mm`" title="How wide the belt is"
            @update:value="(v: number) => act.setBelt(garment.id, { width: v })" />
          <div class="it-toggle-row"><span class="small">Buckle</span><Toggle id="it-buckle" v-model="buckleOn" label="Buckle" /></div>
          <ColourRow v-if="belt.buckle" id="it-colour-buckle" name="Buckle colour" :value="belt.buckle" :changed="belt.buckle !== startDetail('buckle')" caption="At a closed front"
            @update:value="(v: string) => act.setBelt(garment.id, { buckle: v })" @reset="act.setBelt(garment.id, { buckle: startDetail('buckle') }, { coalesce: false })" />
        </template>
      </template>
      <template v-if="can('bow')">
        <div class="it-toggle-row"><span class="small">Bow</span><Toggle id="it-bow" v-model="bowOn" label="Bow" /></div>
        <ColourRow v-if="look.bow" id="it-colour-bow" name="Bow colour" :value="look.bow" :changed="look.bow !== startDetail('bow')" caption="A ribbon at the collar"
          @update:value="(v: string) => act.setBow(garment.id, v)" @reset="act.setBow(garment.id, startDetail('bow'), { coalesce: false })" />
      </template>
    </template>

    <WorkSections v-if="work" :garment="garment" :disabled="disabled" :act="act" :held="held" :url="(id: string) => picture?.url(id) ?? null" :work="work" />

    <h3>Lining</h3>
    <div class="it-toggle-row"><span class="small">Lining</span><Toggle id="it-lining" v-model="lining" label="Lining" /></div>
    <ColourRow v-if="lining" id="it-colour-lining" name="Lining colour" :value="colors.lining" :changed="colors.lining !== startColour('lining')" caption="The inside of the cloth"
      @update:value="(v: string) => act.setColour(garment.id, 'lining', v)" @reset="act.setColour(garment.id, 'lining', startColour('lining'), { coalesce: false })" />

    <h3>Shading</h3>
    <Segmented id="it-shading" v-model="shading" label="Shading" :options="[{ value: 'toon', label: 'Toon' }, { value: 'soft', label: 'Soft' }]" block />
  </section>
  <section v-else class="hs-section"><p class="caption">Select a garment in the Outfit panel to colour it.</p></section>
</template>
