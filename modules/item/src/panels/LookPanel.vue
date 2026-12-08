<!-- The Look panel: the selected garment's colours, trim, pattern, lining and shading. A pattern, or trim of another
     colour than the cloth, is baked into a texture per part (vrmx-core outfit/bake.js): the stage draws the same pixels
     the item gets. Print and an image pattern wait for pictures, so they are not offered. -->
<script setup lang="ts">
import { computed } from 'vue';
import ColourRow from '@/components/ColourRow.vue';
import Segmented from '@/components/Segmented.vue';
import Slider from '@/components/Slider.vue';
import Toggle from '@/components/Toggle.vue';
import Icon from '@/components/Icon.vue';
import { PRESETS } from '@vrmxa-core/outfit/index.js';
import { PATTERNS, PATTERN_SCALE, TRIM_MAX } from '../outfit/doc.js';

const props = defineProps<{ garment: any; disabled?: boolean; act: Record<string, any> }>();
const look = computed(() => props.garment?.recipe.look || {});
const colors = computed(() => look.value.colors || {});
const preset = computed(() => (PRESETS as any)[props.garment?.recipe.preset]?.look || null);
const startColour = (key: string) => preset.value?.colors?.[key] || (key === 'lining' ? colors.value.trim : '#808080');
const pattern = computed(() => look.value.pattern || { type: 'none', scale: 1 });
const PATTERN_NAMES: Record<string, string> = { none: 'None', stripes: 'Stripes', plaid: 'Plaid', dots: 'Dots', knit: 'Knit', denim: 'Denim', camo: 'Camo' };
const shading = computed({ get: () => look.value.shading || 'toon', set: (v: string) => props.act.setShading(props.garment.id, v) });
const lining = computed({ get: () => !!colors.value.lining, set: (v: boolean) => props.act.setLining(props.garment.id, v) });
const startTrim = computed(() => preset.value?.trimWidth ?? 0.012);
</script>

<template>
  <section v-if="garment" class="hs-section it-look av-look">
    <h3>Colour</h3>
    <ColourRow id="it-colour-base" name="Base" :value="colors.base || '#808080'" :changed="(colors.base || '#808080') !== startColour('base')" caption="The cloth's colour"
      @update:value="(v: string) => act.setColour(garment.id, 'base', v)" @reset="act.setColour(garment.id, 'base', startColour('base'), { coalesce: false })" />

    <h3>Trim</h3>
    <ColourRow id="it-colour-trim" name="Trim" :value="colors.trim || '#808080'" :changed="(colors.trim || '#808080') !== startColour('trim')" caption="The band along the hems, cuffs and openings"
      @update:value="(v: string) => act.setColour(garment.id, 'trim', v)" @reset="act.setColour(garment.id, 'trim', startColour('trim'), { coalesce: false })" />
    <Slider id="it-trim-width" name="Trim width" :value="look.trimWidth ?? 0" :min="0" :max="TRIM_MAX" :step="0.001" :reset-to="startTrim" :changed="(look.trimWidth ?? 0) !== startTrim"
      :display="`${Math.round((look.trimWidth ?? 0) * 1000)} mm`" title="How far the trim reaches in from each hem; 0 for none"
      @update:value="(v: number) => act.setTrimWidth(garment.id, v)" />

    <h3>Pattern</h3>
    <div class="it-enum">
      <label class="small" for="it-pattern">Pattern</label>
      <span class="hs-select"><select id="it-pattern" :value="pattern.type" :disabled="disabled" @change="act.setPattern(garment.id, { type: ($event.target as HTMLSelectElement).value })">
        <option v-for="p in PATTERNS" :key="p" :value="p">{{ PATTERN_NAMES[p] || p }}</option>
      </select><Icon name="chevron-down" class="chev" /></span>
    </div>
    <template v-if="pattern.type !== 'none'">
      <ColourRow id="it-colour-pattern" name="Pattern colour" :value="colors.pattern || '#ffffff'" :changed="(colors.pattern || '#ffffff') !== startColour('pattern')" caption="The pattern's second colour, over the base"
        @update:value="(v: string) => act.setColour(garment.id, 'pattern', v)" @reset="act.setColour(garment.id, 'pattern', startColour('pattern'), { coalesce: false })" />
      <Slider id="it-pattern-scale" name="Scale" :value="pattern.scale ?? 1" :min="PATTERN_SCALE.min" :max="PATTERN_SCALE.max" :step="0.05" :reset-to="1" :changed="(pattern.scale ?? 1) !== 1"
        :display="`${(pattern.scale ?? 1).toFixed(2)}×`" title="How large the pattern repeats; 1 is its usual size on cloth"
        @update:value="(v: number) => act.setPattern(garment.id, { scale: v })" />
    </template>

    <h3>Lining</h3>
    <div class="it-toggle-row"><span class="small">Lining</span><Toggle id="it-lining" v-model="lining" label="Lining" /></div>
    <ColourRow v-if="lining" id="it-colour-lining" name="Lining colour" :value="colors.lining" :changed="colors.lining !== startColour('lining')" caption="The inside of the cloth"
      @update:value="(v: string) => act.setColour(garment.id, 'lining', v)" @reset="act.setColour(garment.id, 'lining', startColour('lining'), { coalesce: false })" />

    <h3>Shading</h3>
    <Segmented id="it-shading" v-model="shading" label="Shading" :options="[{ value: 'toon', label: 'Toon' }, { value: 'soft', label: 'Soft' }]" block />
  </section>
  <section v-else class="hs-section"><p class="caption">Select a garment in the Outfit panel to colour it.</p></section>
</template>
