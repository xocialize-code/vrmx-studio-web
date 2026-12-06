<!-- The Help tab (PRD H2-30): the guide's topics, searched as you type; a topic opens to its text, with "Show me" to
     point at its control and "Use" to take up its tool. The walkthrough starts from here too. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import Icon from '../studio/components/Icon.vue';
import { HELP_TOPICS } from '../help/topics.js';
import { searchTopics } from '../help/search.js';

const props = defineProps<{ tools: { value: string; key: string; name: string }[] }>();
const emit = defineEmits<{ show: [id: string, title: string, tab?: string]; use: [tool: string]; walkthrough: [] }>();
const query = ref('');
const open = ref<string | null>(null);
const found = computed(() => searchTopics(HELP_TOPICS, query.value).map((x: any) => x.topic));
const keyOf = (t: string) => props.tools.find((x) => x.value === t)?.key;
const nameOf = (t: string) => props.tools.find((x) => x.value === t)?.name;
// with one topic found, it opens by itself
const shownOpen = (id: string) => open.value === id || (found.value.length === 1 && query.value.trim() !== '');
</script>
<template>
  <section class="hs-section hs-help">
    <h2>Help</h2>
    <input id="help-search" v-model="query" class="hs-field" type="search" placeholder="Search the guide" aria-label="Search the guide" @keydown.esc.stop="query = ''" />
    <p v-if="!found.length" id="help-none" class="hs-help-none">Nothing about “{{ query.trim() }}”. Try another word, or Help › Keyboard Shortcuts.</p>
    <ul id="help-topics" class="hs-help-list">
      <li v-for="t in found" :key="t.id" :class="{ open: shownOpen(t.id) }">
        <button :id="`help-${t.id}`" type="button" class="hs-help-h" :aria-expanded="shownOpen(t.id)" @click="open = open === t.id ? null : t.id">
          <Icon name="chevron-right" /><span>{{ t.title }}</span><kbd v-if="t.tool && keyOf(t.tool)">{{ keyOf(t.tool) }}</kbd>
        </button>
        <div v-if="shownOpen(t.id)" class="hs-help-body">
          <p v-for="(p, i) in t.body" :key="i">{{ p }}</p>
          <div class="hs-help-acts">
            <button v-if="t.show" :id="`help-show-${t.id}`" type="button" class="hs-btn" @click="emit('show', t.show, t.title, t.tab)"><Icon name="focus" />Show me</button>
            <button v-if="t.tool" :id="`help-use-${t.id}`" type="button" class="hs-btn" @click="emit('use', t.tool)"><Icon name="mouse-pointer-2" />Use {{ nameOf(t.tool) }}</button>
          </div>
        </div>
      </li>
    </ul>
    <button id="help-walkthrough" type="button" class="hs-btn" style="width: 100%; margin-top: 12px" @click="emit('walkthrough')"><Icon name="play" />The walkthrough</button>
  </section>
</template>
