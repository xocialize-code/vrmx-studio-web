<script setup lang="ts">
// The scenes there are, as cards: the ready-made ones of the app that shows this page, and the person's own.
import { computed } from 'vue';
import Icon from '@/components/Icon.vue';

/** about: what it is, in a few words. agent: whose it is, when an agent made it and nobody else has worked on it or saved it since. */
export interface SceneCard { id: string; name: string; author?: string; about?: string; picture?: string | null; kind: 'ready' | 'yours'; agent?: string }
const props = defineProps<{ scenes: SceneCard[]; open: string | null; busy: boolean; large?: boolean }>();
const emit = defineEmits<{ open: [id: string] }>();
const groups = computed(() => [{ kind: 'ready', title: 'Ready-Made' }, { kind: 'yours', title: 'Yours' }].map((g) => ({ ...g, list: props.scenes.filter((s) => s.kind === g.kind) })).filter((g) => g.list.length));
</script>

<template>
  <section v-for="g in groups" :key="g.kind" class="sc-cards" :aria-label="g.title">
    <h3 v-if="groups.length > 1 || !large">{{ g.title }}</h3>
    <div :class="['sc-grid', { large }]">
      <button v-for="s in g.list" :key="s.id" type="button" :class="['sc-card', { on: s.id === open }]" :data-scene="s.id" :disabled="busy" :aria-current="s.id === open || undefined" :title="s.about ? s.about[0].toUpperCase() + s.about.slice(1) : undefined" @click="emit('open', s.id)">
        <img v-if="s.picture" :src="s.picture" alt="" />
        <span v-else class="sc-blank"><Icon name="house" size="lg" /></span>
        <span class="name">{{ s.name }}</span>
        <span v-if="s.author" class="sub">{{ s.author }}</span>
      </button>
    </div>
  </section>
</template>
