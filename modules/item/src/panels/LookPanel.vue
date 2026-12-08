<!-- The Look panel: the selected garment's colour and shading. Only the base colour is drawn for now, on the stage and
     in the item (one flat MToon colour, vrmx-core lookColours); trim, pattern, print and lining stay in the recipe and
     wait for the texture bake (vrmx-studio Docs/plans/OUTFIT-PLAN.md, step 3 slice 3). -->
<script setup lang="ts">
import { computed } from 'vue';
import ColourRow from '@/components/ColourRow.vue';
import Segmented from '@/components/Segmented.vue';
import { PRESETS } from '@vrmxa-core/outfit/index.js';

const props = defineProps<{ garment: any; disabled?: boolean; act: Record<string, any> }>();
const colors = computed(() => props.garment?.recipe.look?.colors || {});
const presetBase = computed(() => (PRESETS as any)[props.garment?.recipe.preset]?.look?.colors?.base || '#808080');
const shading = computed({ get: () => props.garment?.recipe.look?.shading || 'toon', set: (v: string) => props.act.setShading(props.garment.id, v) });
</script>

<template>
  <section v-if="garment" class="hs-section it-look av-look">
    <h3>Colour</h3>
    <ColourRow id="it-colour-base" name="Base" :value="colors.base || '#808080'" :changed="(colors.base || '#808080') !== presetBase" caption="The cloth's colour, on the stage and in the item"
      @update:value="(v: string) => act.setColour(garment.id, 'base', v)" @reset="act.setColour(garment.id, 'base', presetBase, { coalesce: false })" />
    <h3>Shading</h3>
    <Segmented id="it-shading" v-model="shading" label="Shading" :options="[{ value: 'toon', label: 'Toon' }, { value: 'soft', label: 'Soft' }]" block />
    <p class="caption it-later">Trim, pattern, print and lining are kept in the recipe but not drawn yet: they need the texture bake, a later step. Until then each garment is one flat colour.</p>
  </section>
  <section v-else class="hs-section"><p class="caption">Select a garment in the Outfit panel to colour it.</p></section>
</template>
