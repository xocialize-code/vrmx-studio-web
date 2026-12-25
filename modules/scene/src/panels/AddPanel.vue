<script setup lang="ts">
// What can be put into the scene: the host's models by what they are for, a light, and any file of the person's.
import { computed, ref } from 'vue';
import Icon from '@/components/Icon.vue';
import type { ModelCard } from '../useFurnish';

const props = defineProps<{ models: ModelCard[]; making: string }>();
const emit = defineEmits<{ add: [id: string]; light: []; file: [] }>();
const find = ref('');
const groups = computed(() => {
  const q = find.value.trim().toLowerCase(), by = new Map<string, ModelCard[]>();
  for (const m of props.models) { if (q && !`${m.name} ${m.about ?? ''} ${m.group}`.toLowerCase().includes(q)) continue; const g = m.kind === 'yours' ? 'Yours' : m.kind === 'agent' ? 'From Your Agent' : m.group; by.set(g, [...(by.get(g) ?? []), m]); }
  const first = ['Yours', 'From Your Agent'].flatMap((g) => { const all = by.get(g); by.delete(g); return all ? [[g, all] as const] : []; });
  return [...first, ...by];
});
const drag = (e: DragEvent, m: ModelCard) => { e.dataTransfer?.setData('application/x-vrmx-model', m.id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'; };
</script>

<template>
  <div class="hs-section sc-add">
    <input v-if="models.length > 8" id="sc-add-find" v-model="find" type="search" class="hs-field" placeholder="Find" aria-label="Find something to add" />
    <p v-if="making" id="sc-making" class="sc-text" role="status">Making “{{ making }}”…</p>
    <section v-for="[name, list] in groups" :key="name" class="sc-cards" :aria-label="name">
      <h3>{{ name }}</h3>
      <div class="sc-grid sc-models">
        <button v-for="m in list" :key="m.id" type="button" class="sc-card" :data-model="m.id" :disabled="!!making" draggable="true" :title="m.about ? `${m.name}: ${m.about}` : m.name" @dragstart="drag($event, m)" @click="emit('add', m.id)">
          <img v-if="m.picture" :src="m.picture" alt="" draggable="false" />
          <span v-else class="sc-blank"><Icon name="box" size="lg" /></span>
          <span class="name">{{ m.name }}</span>
        </button>
      </div>
    </section>
    <p v-if="models.length && !groups.length" class="sc-text">Nothing here is called that.</p>
    <p v-if="!models.length" class="sc-text">Add your own items: a .vrmxi, a .vrmxw or a .glb file. Drop it where it should stand, or choose it here.</p>
    <div class="sc-buttons">
      <button id="sc-add-file" type="button" class="hs-btn" @click="emit('file')"><Icon name="folder-open" /><span>From a File…</span></button>
      <button id="sc-add-light" type="button" class="hs-btn" @click="emit('light')"><Icon name="sun" /><span>A Light</span></button>
    </div>
    <p v-if="models.length" class="sc-text">Click one, or drag it to where it should stand.</p>
  </div>
</template>
