<!-- The Tailor panel: the selected garment's values as sliders, from one table (../outfit/tailor.js: the rows its style
     uses, in groups), its style and its name. A slider redraws the garment as it moves; a drag is one undo step. Changed
     and Reset are against the garment's preset (or the field's default for a garment from a family). -->
<script setup lang="ts">
import { computed } from 'vue';
import Slider from '@/components/Slider.vue';
import Icon from '@/components/Icon.vue';
import Group from '@avatar/panels/Group.vue';
import { FIELDS, PRESETS } from '@vrmxa-core/outfit/index.js';
import { groupsFor, stylesOf } from '../outfit/tailor.js';

// lies: how a top lies in its outfit (the document's liesOf), for the Worn row
const props = defineProps<{ garment: any; label: string; findings: any[]; lies?: any; disabled?: boolean; act: Record<string, any> }>();
const recipe = computed(() => props.garment?.recipe);
const groups = computed(() => (recipe.value ? groupsFor(recipe.value, props.lies || null) : []));
const styles = computed(() => (recipe.value ? stylesOf(recipe.value.family) : []));
const value = (field: string) => recipe.value.values[field] ?? (FIELDS as any)[field].default;
// where a value starts, and what Reset goes back to: the garment's preset's value, else the field's default
const start = (field: string) => (PRESETS as any)[recipe.value.preset]?.values?.[field] ?? (FIELDS as any)[field].default;
const changed = (field: string) => value(field) !== start(field);
const changedIn = (g: any) => g.rows.filter((r: any) => changed(r.field)).length;
</script>

<template>
  <section v-if="garment" class="hs-section it-tailor av-look">
    <label class="it-label" for="it-garment-name">Name</label>
    <input id="it-garment-name" class="hs-field" :value="label" :disabled="disabled" @change="act.rename(garment.id, ($event.target as HTMLInputElement).value)" />
    <template v-if="styles.length > 1">
      <label class="it-label" for="it-style">Style</label>
      <span class="hs-select"><select id="it-style" :value="recipe.style" :disabled="disabled" @change="act.setStyle(garment.id, ($event.target as HTMLSelectElement).value)"><option v-for="s in styles" :key="s.id" :value="s.id">{{ s.name }}</option></select><Icon name="chevron-down" class="chev" /></span>
    </template>
    <Group v-for="g in groups" :key="g.id" :k="`item-${g.id}`" :title="g.name" :open="g.open" :count="g.rows.length" :changed="changedIn(g)">
      <template v-for="r in g.rows" :key="r.field">
        <p v-if="r.note" :id="`it-${r.field}-note`" class="caption it-note">{{ r.note }}</p>
        <div v-if="r.def.type === 'enum'" class="it-enum">
          <label class="small" :for="`it-${r.field}`">{{ r.name }}</label>
          <span class="hs-select"><select :id="`it-${r.field}`" :value="r.shown ?? value(r.field)" :title="r.means" :disabled="disabled" @change="act.setValue(garment.id, r.field, ($event.target as HTMLSelectElement).value)"><option v-for="v in (r.values || r.def.values)" :key="v" :value="v" :disabled="!!r.off?.[v]">{{ r.names?.[v] || v }}</option></select><Icon name="chevron-down" class="chev" /></span>
        </div>
        <Slider v-else :id="`it-${r.field}`" :name="r.name" :value="value(r.field)" :min="r.def.min" :max="r.def.max" :step="r.def.type === 'integer' ? (r.def.step || 1) : 0.01"
          :reset-to="start(r.field)" :changed="changed(r.field)" :display="r.show(value(r.field))" :percent="r.percent" :title="r.means"
          @update:value="(v: number) => act.setValue(garment.id, r.field, v)" />
      </template>
    </Group>
    <p v-if="recipe.place?.length" id="it-placed" class="caption it-note">Placed in the Avatar Editor: {{ recipe.place.length }} {{ recipe.place.length === 1 ? 'change' : 'changes' }}, kept with the garment and made again with it on every body.
      <button id="it-placed-clear" type="button" class="hs-btn xs" :disabled="disabled" title="Build it as its values build it (one undo step)" @click="act.clearPlace(garment.id)">Clear</button></p>
    <ul v-if="findings.length" class="av-findings it-findings">
      <li v-for="(f, i) in findings" :key="i" :class="f.severity"><b>{{ f.severity }}</b> {{ f.message }}</li>
    </ul>
  </section>
  <section v-else class="hs-section"><p class="caption">Select a garment in the Outfit panel to tailor it.</p></section>
</template>
