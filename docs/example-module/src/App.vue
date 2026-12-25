<script setup>
// The example's page: the lines, a field for one more, and Undo. What it offers the others is `agent` (docs/AGENTS.md).
import { inject, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { createAgent, createNotes } from '@notes/notes.js';

const shell = inject('vrmx-studio-shell', null), sheet = shallowRef(null), text = ref('');
const show = () => { sheet.value = { name: notes.name, lines: notes.lines, undoes: notes.undoes, unsaved: notes.unsaved }; };
const notes = createNotes(show); show();
const agent = createAgent({ notes, keep: async (name, lines) => { localStorage.setItem(`notes:${name}`, lines); return null; } });
const write = () => { const line = text.value.trim(); if (line) notes.change('Write', (lines) => lines.push(line)); text.value = ''; };

let takeBack = null;
onMounted(() => { takeBack = shell?.provide?.('notes', { agent }) ?? null; });
onBeforeUnmount(() => takeBack?.());
</script>

<template>
  <main class="notes">
    <component :is="shell.switcher" v-if="shell && !shell.hosted?.value.includes('switcher')" />
    <h1>{{ sheet.name }}<small v-if="sheet.unsaved"> – not saved</small></h1>
    <ol><li v-for="(line, i) in sheet.lines" :key="i">{{ line }}</li></ol>
    <form @submit.prevent="write"><input v-model="text" aria-label="A new line"> <button>Write</button> <button type="button" :disabled="!sheet.undoes" @click="notes.undo()">Undo {{ sheet.undoes }}</button></form>
  </main>
</template>

<style scoped>
.notes { padding: 24px; font: 15px/1.6 system-ui; color: #d9dce2; }
</style>
