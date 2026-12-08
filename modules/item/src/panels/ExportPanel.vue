<!-- The Export panel: who made the items and their licence (VRMX-W §11), Export the selected garment or every one as
     .vrmxw items (each keeps its recipe), vrmx-core's findings for each; and the outfit file, Save and Open. -->
<script setup lang="ts">
import Icon from '@/components/Icon.vue';

defineProps<{ form: { author: string; licence: string }; licences: { name: string; url: string }[]; results: any[]; busy?: string; error?: string; hasSelected: boolean; hasAny: boolean; act: Record<string, any> }>();
const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;
</script>

<template>
  <section class="hs-section it-export">
    <h3>Items</h3>
    <label class="it-label" for="it-author">Author</label>
    <input id="it-author" v-model="form.author" class="hs-field" placeholder="Your name" autocomplete="name" />
    <label class="it-label" for="it-licence">Licence</label>
    <span class="hs-select"><select id="it-licence" v-model="form.licence"><option v-for="l in licences" :key="l.url" :value="l.url">{{ l.name }}</option></select><Icon name="chevron-down" class="chev" /></span>
    <div class="hs-row it-row">
      <button id="it-export-selected" type="button" class="hs-btn grow" :disabled="!!busy || !hasSelected || !form.author.trim()" @click="act.exportSelected()"><Icon name="download" />Export Selected</button>
      <button id="it-export-all" type="button" class="hs-btn grow primary" :disabled="!!busy || !hasAny || !form.author.trim()" @click="act.exportAll()"><Icon name="download" />Export All</button>
    </div>
    <p v-if="!form.author.trim()" class="caption">An item names who made it: add your name to export.</p>
    <p v-if="busy" class="caption">{{ busy }}</p>
    <p v-if="error" class="hs-note" role="alert">{{ error }}</p>
    <ul v-if="results.length" id="it-results" class="it-results">
      <li v-for="r in results" :key="r.fileName">
        <span class="name">{{ r.fileName }}</span><span class="caption">{{ kb(r.bytes.length) }}</span>
        <span :class="['it-check', { clean: !r.findings.length }]">{{ r.findings.length ? `${r.findings.length} finding${r.findings.length === 1 ? '' : 's'}` : 'no findings' }}</span>
        <ul v-if="r.findings.length" class="av-findings"><li v-for="(f, i) in r.findings" :key="i" :class="f.severity"><b>{{ f.severity }}</b> {{ f.message }}</li></ul>
      </li>
    </ul>
    <h3>Outfit file</h3>
    <div class="hs-row it-row">
      <button id="it-open-btn" type="button" class="hs-btn grow" :disabled="!!busy" @click="act.chooseFile()"><Icon name="folder-open" />Open…</button>
      <button id="it-save-btn" type="button" class="hs-btn grow" :disabled="!!busy" @click="act.saveFile()"><Icon name="save" />Save</button>
    </div>
    <p class="caption it-later">The outfit file keeps every garment's recipe, to open here again. The items are what a character wears.</p>
  </section>
</template>
