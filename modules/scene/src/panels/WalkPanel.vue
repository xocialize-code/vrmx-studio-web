<script setup lang="ts">
// While somebody walks: which keys do what, what she has, and the ways back.
import Icon from '@/components/Icon.vue';

defineProps<{ name: string; walk: { offer: any | null; seated: string | null; driving: boolean; eyes: boolean; has: { id: string; name: string }[] } }>();
const emit = defineEmits<{ stop: []; back: []; eyes: [on: boolean]; down: [id: string] }>();
</script>

<template>
  <div class="hs-section sc-walk">
    <h2>Walking Through as {{ name }}</h2>
    <dl class="hs-kv sc-keys">
      <template v-if="walk.driving"><dt>Drive</dt><dd><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></dd><dt>Brake</dt><dd><kbd>Space</kbd></dd><dt>Get out</dt><dd><kbd>E</kbd></dd></template>
      <template v-else>
        <dt>Walk</dt><dd><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></dd>
        <dt>Run</dt><dd><kbd>Shift</kbd></dd>
        <dt>Jump</dt><dd><kbd>Space</kbd></dd>
        <dt>Use, sit, take</dt><dd><kbd>E</kbd></dd>
        <dt>Something else there</dt><dd><kbd>Q</kbd></dd>
      </template>
      <dt>Look around</dt><dd>Drag, <kbd>←</kbd> <kbd>→</kbd></dd>
      <dt>Closer, farther</dt><dd>Scroll</dd>
      <dt>First person</dt><dd><kbd>C</kbd></dd>
      <dt>Put down</dt><dd><kbd>G</kbd></dd>
      <dt>Stop</dt><dd><kbd>Esc</kbd></dd>
    </dl>
    <div class="sc-buttons">
      <button id="sc-walk-stop" type="button" class="hs-btn primary" @click="emit('stop')">Stop Walking</button>
      <button id="sc-walk-eyes" type="button" class="hs-btn" :aria-pressed="walk.eyes" @click="emit('eyes', !walk.eyes)"><Icon name="eye" /><span>{{ walk.eyes ? 'From Behind' : 'First Person' }}</span></button>
      <button id="sc-walk-back" type="button" class="hs-btn" @click="emit('back')">Back to the Entrance</button>
    </div>
    <p class="sc-text">Nothing you do here changes the scene. When you stop, everything is as it was.</p>
  </div>
  <div id="sc-walk-has" class="hs-section">
    <h2>Taken Along</h2>
    <p v-if="!walk.has.length" class="sc-text">Nothing. What can be taken says so when {{ name }} stands before it.</p>
    <ul v-else class="sc-has">
      <li v-for="h in walk.has" :key="h.id"><span class="name">{{ h.name }}</span><button type="button" class="hs-btn" :data-down="h.id" @click="emit('down', h.id)">Put Down</button></li>
    </ul>
  </div>
</template>
