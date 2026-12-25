<script setup lang="ts">
// The scene that is open: what it is, what is chosen in it, and everything that stands in it.
import { computed, ref } from 'vue';
import Icon from '@/components/Icon.vue';
import { licenceName, listed, readable, spokenSize } from '../scene/words.js';

const props = defineProps<{ scene: any; chosen: any | null; canKeep: boolean; kept: string }>();
const emit = defineEmits<{ choose: [id: string | null]; go: [id: string]; use: [id: string, verb: string]; state: [id: string, state: string]; keep: [] }>();
const find = ref('');
const things = computed(() => { const q = find.value.trim().toLowerCase(); return q ? props.scene.things.filter((t: any) => `${t.name} ${t.of}`.toLowerCase().includes(q)) : props.scene.things; });
const by = (authors: string[]) => authors.join(', ');
</script>

<template>
  <div class="hs-section sc-about">
    <h2>{{ scene.name }}</h2>
    <p v-if="scene.about" class="sc-text">{{ scene.about }}</p>
    <dl class="hs-kv">
      <template v-if="scene.authors.length"><dt>By</dt><dd>{{ by(scene.authors) }}</dd></template>
      <template v-if="scene.licenseUrl"><dt>License</dt><dd><a :href="scene.licenseUrl" target="_blank" rel="noopener">{{ licenceName(scene.licenseUrl) }}</a></dd></template>
      <dt>Size</dt><dd>{{ spokenSize(scene.size) }}</dd>
      <dt>Objects</dt><dd>{{ scene.things.length }}</dd>
      <dt>Triangles</dt><dd>{{ scene.triangles.toLocaleString() }}</dd>
    </dl>
    <p v-if="scene.notShown.length" id="sc-not-shown" class="sc-text">Not shown here: {{ listed(scene.notShown) }}. They stay in the file.</p>
    <button v-if="canKeep" id="sc-keep-btn" type="button" class="hs-btn" title="Copy this scene into your Library, so that it is listed under Yours" @click="emit('keep')"><Icon name="library" /><span>Keep in Library</span></button>
    <p v-if="kept" class="sc-text">{{ kept }}</p>
  </div>

  <div v-if="chosen" id="sc-chosen" class="hs-section sc-chosen">
    <h2>{{ chosen.name }}</h2>
    <dl class="hs-kv">
      <template v-if="chosen.of && chosen.of !== chosen.name"><dt>What</dt><dd>{{ chosen.of }}</dd></template>
      <dt>Size</dt><dd>{{ spokenSize(chosen.size) }}</dd>
      <template v-if="chosen.authors.length && by(chosen.authors) !== by(scene.authors)"><dt>By</dt><dd>{{ by(chosen.authors) }}</dd></template>
      <template v-if="chosen.licenseUrl && chosen.licenseUrl !== scene.licenseUrl"><dt>License</dt><dd><a :href="chosen.licenseUrl" target="_blank" rel="noopener">{{ licenceName(chosen.licenseUrl) }}</a></dd></template>
    </dl>
    <div v-if="chosen.states.length > 1" class="sc-row">
      <label for="sc-state">State</label>
      <span class="hs-select"><select id="sc-state" :value="chosen.state" @change="emit('state', chosen.id, ($event.target as HTMLSelectElement).value)"><option v-for="s in chosen.states" :key="s" :value="s">{{ readable(s) }}</option></select></span>
    </div>
    <div class="sc-buttons">
      <button v-for="u in chosen.uses" :key="u.verb" type="button" class="hs-btn primary" :data-verb="u.verb" @click="emit('use', chosen.id, u.verb)">{{ u.label }}</button>
      <button id="sc-go-btn" type="button" class="hs-btn" title="Come close to it (F)" @click="emit('go', chosen.id)"><Icon name="focus" /><span>Go There</span></button>
    </div>
  </div>

  <div class="hs-section sc-things">
    <h2>In This Scene</h2>
    <input v-if="scene.things.length > 12" id="sc-find" v-model="find" type="search" class="hs-field" placeholder="Find" aria-label="Find an object by its name" />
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
