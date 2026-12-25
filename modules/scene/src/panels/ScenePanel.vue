<script setup lang="ts">
// The scene that is open: what it is, what is chosen in it and what can be set about that, and everything that stands in it.
import { computed, ref } from 'vue';
import Icon from '@/components/Icon.vue';
import Slider from '@/components/Slider.vue';
import SettingRows from './SettingRows.vue';
import { licenceName, listed, readable, spokenSize } from '../scene/words.js';

const props = defineProps<{ scene: any; chosen: any | null; canKeep: boolean; canSave: boolean; saves: string; unsaved: boolean; kept: string; editable: boolean; settings: any[] | null; gone?: boolean; making: boolean; author: string | null }>();
const emit = defineEmits<{
  choose: [id: string | null]; go: [id: string]; use: [id: string, verb: string]; state: [id: string, state: string]; keep: []; save: []; name: [name: string]; author: [name: string];
  rename: [id: string, name: string]; put: [place: { x?: number; y?: number; z?: number; turn?: number }]; copy: []; remove: []; set: [name: string, value: string]; light: [props: any]; begin: []; end: [];
}>();
const find = ref('');
const all = computed(() => [...props.scene.things, ...props.scene.points]);
const things = computed(() => { const q = find.value.trim().toLowerCase(); return q ? all.value.filter((t: any) => `${t.name} ${t.of}`.toLowerCase().includes(q)) : all.value; });
const by = (authors: string[]) => authors.join(', ');
const text = (e: Event) => (e.target as HTMLInputElement).value;
/** What somebody typed as a number: a place in metres, a turn in degrees. What is no number is put back. */
function typed(e: Event, key: 'x' | 'y' | 'z' | 'turn', was: number) { const el = e.target as HTMLInputElement, v = parseFloat(el.value.replace(',', '.')); if (Number.isFinite(v) && Math.abs(v) < 1000) emit('put', { [key]: v }); else el.value = String(was); }
const places = computed(() => (props.chosen ? ([['x', 'Side', props.chosen.at[0]], ['y', 'Height', props.chosen.at[1]], ['z', 'Front', props.chosen.at[2]]] as const) : []));
</script>

<template>
  <div class="hs-section sc-about">
    <input v-if="editable" id="sc-scene-name" class="hs-field sc-name" type="text" :value="scene.name" aria-label="The scene’s name" @change="emit('name', text($event))" />
    <h2 v-else>{{ scene.name }}</h2>
    <p v-if="scene.about" class="sc-text">{{ scene.about }}</p>
    <dl class="hs-kv">
      <template v-if="scene.authors.length"><dt>By</dt><dd>{{ by(scene.authors) }}</dd></template>
      <template v-if="scene.licenseUrl"><dt>License</dt><dd><a :href="scene.licenseUrl" target="_blank" rel="noopener">{{ licenceName(scene.licenseUrl) }}</a></dd></template>
      <dt>Size</dt><dd>{{ spokenSize(scene.size) }}</dd>
      <dt>Objects</dt><dd>{{ scene.things.length }}</dd>
      <dt>Triangles</dt><dd>{{ scene.triangles.toLocaleString() }}</dd>
    </dl>
    <p v-if="scene.notShown.length" id="sc-not-shown" class="sc-text">Not shown here: {{ listed(scene.notShown) }}. They stay in the file.</p>
    <button v-if="canKeep" id="sc-keep-btn" type="button" class="hs-btn" title="Copy this scene into your Library, so that it is listed under Yours" @click="emit('keep')"><Icon name="library" /><span>Save to Library</span></button>
    <button v-else-if="canSave" id="sc-save-btn" type="button" :class="['hs-btn', { primary: unsaved }]" :disabled="!unsaved && !!kept" @click="emit('save')"><Icon name="save" /><span>{{ saves }}</span></button>
    <div v-if="author !== null" class="sc-row sc-words"><label for="sc-author">By</label><input id="sc-author" class="hs-field" type="text" :value="author" placeholder="Your name" @change="emit('author', text($event))" /></div>
    <p v-if="kept && !unsaved" id="sc-kept" class="sc-text">{{ kept }}</p>
  </div>

  <div v-if="chosen" id="sc-chosen" class="hs-section sc-chosen">
    <input v-if="editable && !chosen.inner" id="sc-thing-name" class="hs-field sc-name" type="text" :value="chosen.name" :aria-label="`Name of ${chosen.name}`" @change="emit('rename', chosen.id, text($event))" />
    <h2 v-else>{{ chosen.name }}</h2>
    <dl v-if="chosen.size" class="hs-kv">
      <template v-if="chosen.of && chosen.of !== chosen.name"><dt>What</dt><dd>{{ chosen.of }}</dd></template>
      <dt>Size</dt><dd>{{ spokenSize(chosen.size) }}</dd>
      <template v-if="chosen.authors.length && by(chosen.authors) !== by(scene.authors)"><dt>By</dt><dd>{{ by(chosen.authors) }}</dd></template>
      <template v-if="chosen.licenseUrl && chosen.licenseUrl !== scene.licenseUrl"><dt>License</dt><dd><a :href="chosen.licenseUrl" target="_blank" rel="noopener">{{ licenceName(chosen.licenseUrl) }}</a></dd></template>
    </dl>
    <div v-if="chosen.states.length > 1" class="sc-row">
      <label for="sc-state">State</label>
      <span class="hs-select"><select id="sc-state" :value="chosen.state" @change="emit('state', chosen.id, ($event.target as HTMLSelectElement).value)"><option v-for="s in chosen.states" :key="s" :value="s">{{ readable(s) }}</option></select></span>
    </div>
    <div v-if="editable && !chosen.inner" class="sc-place" role="group" aria-label="Where it is">
      <label v-for="[k, name, v] in places" :key="k"><span>{{ name }}</span><input :id="`sc-at-${k}`" class="hs-field" type="text" inputmode="decimal" :value="v" @change="typed($event, k, v)" /><i>m</i></label>
      <label v-if="chosen.kind !== 'light'"><span>Turn</span><input id="sc-at-turn" class="hs-field" type="text" inputmode="decimal" :value="chosen.turn" @change="typed($event, 'turn', chosen.turn)" /><i>°</i></label>
    </div>
    <template v-if="chosen.kind === 'light' && editable">
      <Slider id="sc-bright" name="Brightness" :value="chosen.props.intensity ?? 1" :min="0" :max="60" :step="0.5" :display="String(chosen.props.intensity ?? 1)" @pointerdown="emit('begin')" @update:value="(v: number) => emit('light', { intensity: v })" @release="emit('end')" />
      <Slider id="sc-reach" name="Reach" :value="chosen.props.range ?? 10" :min="1" :max="20" :step="0.5" :display="`${chosen.props.range ?? 10} m`" @pointerdown="emit('begin')" @update:value="(v: number) => emit('light', { range: v })" @release="emit('end')" />
      <div class="sc-row"><label for="sc-light-colour">Color</label><input id="sc-light-colour" class="sc-colour" type="color" :value="chosen.props.color ?? '#ffffff'" @change="emit('light', { color: text($event) })" /></div>
      <div class="sc-row"><label for="sc-light-shadow">Casts shadows</label><input id="sc-light-shadow" type="checkbox" :checked="!!chosen.props.castShadow" @change="emit('light', { castShadow: ($event.target as HTMLInputElement).checked || undefined })" /></div>
    </template>
    <SettingRows v-if="settings?.length && editable" :list="settings" :busy="making" @set="(n, v) => emit('set', n, v)" />
    <p v-else-if="gone && editable" class="sc-gone">The model it was made from is no longer there, so its settings can’t be changed. It stays as it is.</p>
    <div class="sc-buttons">
      <button v-for="u in chosen.uses" :key="u.verb" type="button" class="hs-btn primary" :data-verb="u.verb" @click="emit('use', chosen.id, u.verb)">{{ u.label }}</button>
      <button id="sc-go-btn" type="button" class="hs-btn" title="Come close to it (F)" @click="emit('go', chosen.id)"><Icon name="focus" /><span>Go There</span></button>
      <template v-if="editable && !chosen.inner">
        <button id="sc-copy-btn" type="button" class="hs-btn" title="Another one beside it (⌘D)" @click="emit('copy')"><Icon name="copy" /><span>Duplicate</span></button>
        <button id="sc-delete-btn" type="button" class="hs-btn" title="Take it out of the scene (⌫)" @click="emit('remove')"><Icon name="trash-2" /><span>Delete</span></button>
      </template>
    </div>
  </div>

  <div class="hs-section sc-things">
    <h2>In This Scene</h2>
    <input v-if="all.length > 12" id="sc-find" v-model="find" type="search" class="hs-field" placeholder="Find" aria-label="Find an object by its name" />
    <ul>
      <li v-for="t in things" :key="t.id">
        <button type="button" :class="{ on: chosen?.id === t.id }" :data-thing="t.id" :aria-pressed="chosen?.id === t.id" @click="emit('choose', t.id)" @dblclick="emit('go', t.id)">
          <span class="name">{{ t.name }}</span><span v-if="t.states.length > 1" class="sub">{{ readable(t.state) }}</span>
        </button>
      </li>
    </ul>
    <p v-if="!things.length" class="sc-text">Nothing here is called that.</p>
  </div>
</template>
