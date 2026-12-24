<!-- The Outfit panel: the outfit's name, its garments in order (select one to tailor it; move it; take it off) and Add,
     from our presets by family. Every change goes through the module's commands (the handle's). -->
<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/components/Icon.vue';
import { FAMILIES, FAMILY_NAMES, PRESETS, PRESET_IDS } from '@vrmxa-core/outfit/index.js';
import { NOT_OFFERED } from '../outfit/catalog.js';

const props = defineProps<{ state: any; labelOf: (g: any) => string; findings: (id: string) => any[]; disabled?: boolean;
  /** What is open are clothes the character wears, edited for the Clothes panel: they have no name of their own. */
  wornNow?: boolean; act: Record<string, any>;
  /** What a picture's reading set aside or did not understand, while the outfit is the one it gave. */
  fromPicture?: null | { aside: { name: string; said: string; with: string[] }[]; notes: string[] } }>();
const byFamily = computed(() => FAMILY_NAMES.filter((f: string) => !NOT_OFFERED.has(f)).map((f: string) => ({ family: f, label: (FAMILIES as any)[f].label, presets: PRESET_IDS.filter((p: string) => (PRESETS as any)[p].family === f) })).filter((x: any) => x.presets.length));
const familyOf = (g: any) => (FAMILIES as any)[g.recipe.family]?.label || g.recipe.family;
const swatch = (g: any) => g.recipe.look?.colors?.base || '#808080';
const warnings = (g: any) => props.findings(g.id).length;
function addPicked(e: Event) {
  const sel = e.target as HTMLSelectElement;
  if (sel.value) props.act.add(sel.value);
  sel.value = '';
}
</script>

<template>
  <section class="hs-section it-outfit">
    <label v-if="!wornNow" class="it-label" for="it-outfit-name">Outfit</label>
    <input v-if="!wornNow" id="it-outfit-name" class="hs-field" :value="state.name" :disabled="disabled" @change="act.setName(($event.target as HTMLInputElement).value)" />
    <h3>{{ wornNow ? 'Clothes on the character' : 'Garments' }}</h3>
    <ul id="it-garments" class="it-garments" aria-label="Garments">
      <li v-for="(g, i) in state.garments" :key="g.id" :class="{ on: state.selected === g.id }">
        <button :id="`it-garment-${g.id}`" type="button" class="it-garment" :aria-pressed="state.selected === g.id" :title="`Tailor ${labelOf(g)}`" @click="act.select(g.id)">
          <span class="it-swatch" :style="{ background: swatch(g) }"></span>
          <span class="grow"><span class="name">{{ labelOf(g) }}</span><span class="sub">{{ familyOf(g) }}</span></span>
          <span v-if="warnings(g)" class="it-warn" :title="findings(g.id).map((f: any) => f.message).join('\n')"><Icon name="triangle-alert" /></span>
        </button>
        <span class="it-garment-tools">
          <button type="button" :disabled="disabled || i === 0" :aria-label="`Move ${labelOf(g)} up`" title="Up" @click="act.move(g.id, -1)"><Icon name="chevron-left" class="up" /></button>
          <button type="button" :disabled="disabled || i === state.garments.length - 1" :aria-label="`Move ${labelOf(g)} down`" title="Down" @click="act.move(g.id, 1)"><Icon name="chevron-right" class="down" /></button>
          <button :id="`it-remove-${g.id}`" type="button" :disabled="disabled" :aria-label="`Take off ${labelOf(g)}`" title="Take it off (one undo step)" @click="act.remove(g.id)"><Icon name="trash-2" /></button>
        </span>
      </li>
    </ul>
    <p v-if="!state.garments.length" class="caption">No garments. Add one below.</p>
    <div v-if="fromPicture" id="it-from-picture" class="caption it-from-picture" role="note">
      <p>Read from a picture. Check each garment against it.</p>
      <p v-if="fromPicture.aside.length">Left aside: {{ fromPicture.aside.map((a) => a.name + (a.with.length ? ` (not worn with the ${a.with.join(' or the ')})` : '')).join('; ') }}.</p>
      <ul v-if="fromPicture.notes.length"><li v-for="(n, i) in fromPicture.notes" :key="i">{{ n }}</li></ul>
    </div>
    <span class="hs-select it-add"><select id="it-add" aria-label="Add a garment" :disabled="disabled" @change="addPicked"><option value="">Add a garment…</option><optgroup v-for="f in byFamily" :key="f.family" :label="f.label"><option v-for="p in f.presets" :key="p" :value="p">{{ (PRESETS as any)[p].label }}</option></optgroup></select><Icon name="chevron-down" class="chev" /></span>
    <p class="caption it-later">The garments are our own presets, built on Spec as you change them. Each garment is worn in a layer: socks, legs and tops, then skirts and dresses, then aprons, then coats and robes. A top worn out (Tailor › Worn) goes over a skirt and over trousers. A band round a leg goes over socks and leggings and under a skirt; neckwear and the other bands go over tops and dresses, under an apron or a coat. An outer garment is built to clear what is under it; in one layer, a garment lower in the list is worn over the ones above it. A tail comes out over everything worn on the hips. Shoes, gloves, hats, ears and glasses stand apart.</p>
  </section>
</template>
