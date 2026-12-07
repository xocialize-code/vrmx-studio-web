<!-- An Attributes tab drawn from its table (App.vue, "the Attributes panel as data"): the page draws these rows, and a host
     that shows the tab with its own controls draws the same table (docs/hair/HOST.md). Each row carries what it shows
     and, for the controls, `set(value)` or a button's `press()`; a host reaches them by id through setField and
     pressField. Kinds: heading, para, toggle, segmented, slider (with `release(value)` when its drag ends, if it has one),
     buttons (a button, or `{ text }` for words between them), colour (a hex colour, `set` and `reset()`), label, select,
     field (a text box, with buttons beside it), fold (rows that fold away under a title, remembered on this computer;
     folded, its rows stay in the page so their ids still answer), topic (a Help topic: a title, with a tool's key as
     `hint`, opening to its rows, which only an open topic carries), graph (Along the lock), profile (the profile editor),
     kv, caption, subhead, note, licence. A `search` field is cleared by Escape. -->
<script setup lang="ts">
import Slider from '@/components/Slider.vue';
import Segmented from '@/components/Segmented.vue';
import Toggle from '@/components/Toggle.vue';
import Icon from '@/components/Icon.vue';
import ColourRow from '@/components/ColourRow.vue';
import GraphRow from './GraphRow.vue';
import ProfileEditor from '../ProfileEditor.vue';
import FormRows from './FormRows.vue';
defineProps<{ rows: any[] }>();
const gap = (r: any) => (r.gap ? { marginTop: `${r.gap}px` } : undefined);
// a select's options under their groups, in order (an option without a group stands alone)
function grouped(options: any[]) {
  const out: { group: string; options: any[] }[] = [];
  for (const o of options) {
    const g = o.group || '';
    const last = out[out.length - 1];
    if (last && last.group === g) last.options.push(o);
    else out.push({ group: g, options: [o] });
  }
  return out;
}
// a select that names an action (Move to a group…, a profile from the library) shows its own value again once chosen
function choose(r: any, e: Event) {
  const el = e.target as HTMLSelectElement;
  r.set(el.value);
  el.value = r.value ?? '';
}
const text = (e: Event) => (e.target as HTMLInputElement).value;
// Escape empties a search field (and goes no further, so it doesn't also end a tool or a selection)
function escape(r: any, e: KeyboardEvent) {
  if (!r.search) return;
  e.stopPropagation();
  r.set('');
}
</script>
<template>
  <template v-for="(r, i) in rows" :key="r.id || `${r.kind}-${i}`">
    <h2 v-if="r.kind === 'heading' && r.level === 2" :style="gap(r)">{{ r.text }}</h2>
    <h3 v-else-if="r.kind === 'heading'" :style="gap(r)">{{ r.text }}</h3>
    <p v-else-if="r.kind === 'para'" :id="r.id" :style="gap(r)">{{ r.text }}</p>
    <div v-else-if="r.kind === 'toggle'" class="hs-setting" :style="gap(r)" :title="r.help"><span>{{ r.label }}</span><Toggle :id="r.id" :model-value="r.value" :label="r.aria || r.label" :disabled="!!r.disabled" @update:model-value="r.set" /></div>
    <Segmented v-else-if="r.kind === 'segmented'" :id="r.id" :class="{ 'mt-2': r.mt }" :model-value="r.value" :options="r.options" block :label="r.label" @update:model-value="r.set" />
    <Slider v-else-if="r.kind === 'slider'" :id="r.id" :class="{ 'mt-2': r.mt }" :name="r.label" :value="r.value" :min="r.min" :max="r.max" :step="r.step" :centred="!!r.centred" :reset-to="r.reset ?? undefined" :display="r.display" :title="r.help" @update:value="r.set" @release="(v: number) => r.release?.(v)" />
    <ColourRow v-else-if="r.kind === 'colour'" :id="r.id" :class="{ 'hs-colour-sub': r.indent }" :name="r.label" :value="r.value" :changed="!!r.changed" :caption="r.caption" @update:value="r.set" @reset="r.reset" />
    <div v-else-if="r.kind === 'label'" class="hs-setting" :style="gap(r)" :title="r.help"><span>{{ r.text }}</span></div>
    <div v-else-if="r.kind === 'buttons'" class="hs-row" :style="gap(r)">
      <template v-for="(b, j) in r.items" :key="b.id || `t${j}`">
        <span v-if="!b.id && b.text != null" class="caption grow" style="align-self: center">{{ b.text }}</span>
        <button v-else :id="b.id" type="button" :class="['hs-btn', { grow: !b.fit, primary: b.primary, on: b.on }]" :disabled="b.disabled" :title="b.help" @click="b.press"><Icon v-if="b.icon" :name="b.icon" />{{ b.label }}</button>
      </template>
    </div>
    <template v-else-if="r.kind === 'select'">
      <label v-if="r.label" class="hs-flabel" :for="r.id">{{ r.label }}</label>
      <select :id="r.id" class="hs-field" :style="gap(r)" :value="r.value ?? ''" :aria-label="r.aria" :title="r.help" @change="choose(r, $event)">
        <option v-if="r.placeholder != null" value="" disabled>{{ r.placeholder }}</option>
        <template v-for="(g, j) in grouped(r.options)" :key="`g${j}`">
          <optgroup v-if="g.group" :label="g.group"><option v-for="o in g.options" :key="o.value" :value="o.value">{{ o.label }}</option></optgroup>
          <template v-else><option v-for="o in g.options" :key="o.value" :value="o.value">{{ o.label }}</option></template>
        </template>
      </select>
    </template>
    <template v-else-if="r.kind === 'field'">
      <label v-if="r.label" class="hs-flabel" :for="r.id">{{ r.label }}</label>
      <div v-if="r.items?.length" class="hs-row" :style="gap(r)">
        <input :id="r.id" class="hs-field grow" :type="r.search ? 'search' : 'text'" :value="r.value" :maxlength="r.maxlength" :placeholder="r.placeholder" :aria-label="r.aria" :title="r.help"
          @input="r.live && r.set(text($event))" @change="!r.live && r.set(text($event))" @keydown.enter="r.enter?.()" @keydown.esc="escape(r, $event)" />
        <button v-for="b in r.items" :id="b.id" :key="b.id" type="button" :class="['hs-btn', { primary: b.primary }]" :disabled="b.disabled" :title="b.help" @click="b.press">{{ b.label }}</button>
      </div>
      <input v-else :id="r.id" class="hs-field" :type="r.search ? 'search' : 'text'" :style="gap(r)" :value="r.value" :maxlength="r.maxlength" :placeholder="r.placeholder" :aria-label="r.aria" :title="r.help"
        @input="r.live && r.set(text($event))" @change="!r.live && r.set(text($event))" @keydown.enter="r.enter?.()" @keydown.esc="escape(r, $event)" />
    </template>
    <div v-else-if="r.kind === 'fold'" :class="['hs-fold-block', { folded: !r.open }]">
      <button :id="r.id" type="button" class="hs-fold-h" :aria-expanded="r.open" :title="r.open ? `Fold ${r.title} away` : `Show ${r.title}`" @click="r.set(!r.open)"><Icon name="chevron-right" /><span>{{ r.title }}</span></button>
      <div v-show="r.open" class="hs-fold-body"><FormRows :rows="r.rows" /></div>
    </div>
    <div v-else-if="r.kind === 'topic'" :class="['hs-help-topic', { open: r.open }]" :style="gap(r)">
      <button :id="r.id" type="button" class="hs-help-h" :aria-expanded="r.open" @click="r.set(!r.open)"><Icon name="chevron-right" /><span>{{ r.title }}</span><kbd v-if="r.hint">{{ r.hint }}</kbd></button>
      <div v-if="r.open" class="hs-help-body"><FormRows :rows="r.rows" /></div>
    </div>
    <GraphRow v-else-if="r.kind === 'graph'" :row="r" />
    <ProfileEditor v-else-if="r.kind === 'profile'" :id="r.id" class="mt-2" :points="r.points" :ghost="r.ghost"
      @move="(j: number, xy: any) => r.set({ op: 'move', j, xy })" @release="r.release?.()" @insert="(j: number) => r.set({ op: 'insert', j })" @remove="(j: number) => r.set({ op: 'remove', j })" />
    <dl v-else-if="r.kind === 'kv'" :id="r.id" class="hs-kv"><template v-for="kv in r.items" :key="kv.k"><dt>{{ kv.k }}</dt><dd>{{ kv.v }}</dd></template></dl>
    <p v-else-if="r.kind === 'caption'" :id="r.id" class="caption" :style="gap(r)">{{ r.text }}</p>
    <div v-else-if="r.kind === 'subhead'" class="caption" style="margin-top: 10px; text-transform: capitalize; color: #d8d8de; font-weight: 700">{{ r.text }} · <span style="font-weight: 400; color: #a5a0ad">{{ r.detail }}</span></div>
    <div v-else-if="r.kind === 'note'" :class="['hs-note', r.tone || 'info']" :style="gap(r) || { marginTop: '10px' }">{{ r.text }}</div>
    <div v-else-if="r.kind === 'licence'" class="hs-licence"><b>{{ r.title }}</b> · {{ r.text }}<br />{{ r.detail }}<br /><span style="color: #a7a4ae">{{ r.foot }}</span></div>
  </template>
</template>
