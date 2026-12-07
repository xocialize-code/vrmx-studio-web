<!-- An Attributes tab drawn from its table (App.vue, "the Attributes panel as data"): the page draws these rows, and a host
     that shows the tab with its own controls draws the same table (docs/hair/HOST.md). Each row carries what it shows
     and, for the controls, `set(value)` or a button's `press()`; a host reaches them by id through setField and
     pressField. Kinds: heading, toggle, segmented, slider (with `release()` when its drag ends, if it has one), buttons,
     colour (a hex colour, `set` and `reset()`), label, kv, caption, subhead, note. -->
<script setup lang="ts">
import Slider from '@/components/Slider.vue';
import Segmented from '@/components/Segmented.vue';
import Toggle from '@/components/Toggle.vue';
import Icon from '@/components/Icon.vue';
import ColourRow from '@/components/ColourRow.vue';
defineProps<{ rows: any[] }>();
const gap = (r: any) => (r.gap ? { marginTop: `${r.gap}px` } : undefined);
</script>
<template>
  <template v-for="(r, i) in rows" :key="r.id || `${r.kind}-${i}`">
    <h2 v-if="r.kind === 'heading' && r.level === 2" :style="gap(r)">{{ r.text }}</h2>
    <h3 v-else-if="r.kind === 'heading'" :style="gap(r)">{{ r.text }}</h3>
    <div v-else-if="r.kind === 'toggle'" class="hs-setting" :style="gap(r)" :title="r.help"><span>{{ r.label }}</span><Toggle :id="r.id" :model-value="r.value" :label="r.aria || r.label" @update:model-value="r.set" /></div>
    <Segmented v-else-if="r.kind === 'segmented'" :id="r.id" :class="{ 'mt-2': r.mt }" :model-value="r.value" :options="r.options" block :label="r.label" @update:model-value="r.set" />
    <Slider v-else-if="r.kind === 'slider'" :id="r.id" :class="{ 'mt-2': r.mt }" :name="r.label" :value="r.value" :min="r.min" :max="r.max" :step="r.step" :centred="!!r.centred" :reset-to="r.reset ?? undefined" :display="r.display" :title="r.help" @update:value="r.set" @release="r.release?.()" />
    <ColourRow v-else-if="r.kind === 'colour'" :id="r.id" :class="{ 'hs-colour-sub': r.indent }" :name="r.label" :value="r.value" :changed="!!r.changed" :caption="r.caption" @update:value="r.set" @reset="r.reset" />
    <div v-else-if="r.kind === 'label'" class="hs-setting" :style="gap(r)" :title="r.help"><span>{{ r.text }}</span></div>
    <div v-else-if="r.kind === 'buttons'" class="hs-row" :style="gap(r)">
      <button v-for="b in r.items" :id="b.id" :key="b.id" type="button" :class="['hs-btn', 'grow', { primary: b.primary, on: b.on }]" :disabled="b.disabled" :title="b.help" @click="b.press"><Icon v-if="b.icon" :name="b.icon" />{{ b.label }}</button>
    </div>
    <dl v-else-if="r.kind === 'kv'" class="hs-kv"><template v-for="kv in r.items" :key="kv.k"><dt>{{ kv.k }}</dt><dd>{{ kv.v }}</dd></template></dl>
    <p v-else-if="r.kind === 'caption'" class="caption" :style="gap(r)">{{ r.text }}</p>
    <div v-else-if="r.kind === 'subhead'" class="caption" style="margin-top: 10px; text-transform: capitalize; color: #d8d8de; font-weight: 700">{{ r.text }} · <span style="font-weight: 400; color: #a5a0ad">{{ r.detail }}</span></div>
    <div v-else-if="r.kind === 'note'" :class="['hs-note', r.tone || 'info']" style="margin-top: 10px">{{ r.text }}</div>
  </template>
</template>
