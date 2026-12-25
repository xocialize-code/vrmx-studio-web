<script setup lang="ts">
// The light of the place, what one hears there, where one comes in, and the views worth having.
import { computed } from 'vue';
import Icon from '@/components/Icon.vue';
import Slider from '@/components/Slider.vue';
import { clock, STEP, TIMES } from '../edit/daylight.js';

const props = defineProps<{ light: any; points: any[]; chosen: string | null }>();
const emit = defineEmits<{ begin: []; end: []; hour: [h: number]; choose: [id: string]; addLight: []; sound: []; noSound: []; volume: [v: number]; addView: []; view: [id: string]; removeView: [id: string]; entrance: [] }>();
const lights = computed(() => props.points.filter((p) => p.kind === 'light')), way = computed(() => props.points.find((p) => p.kind === 'entrance'));
const step = (h: number) => Math.round(h / STEP) * STEP;
</script>

<template>
  <div class="hs-section sc-day">
    <h2>Time of Day</h2>
    <div class="hs-seg2 sc-times" role="group" aria-label="Time of day">
      <button v-for="t in TIMES" :key="t.id" type="button" :data-time="t.id" :class="{ on: light?.hour === t.hour }" :aria-pressed="light?.hour === t.hour" @click="emit('hour', t.hour)">{{ t.name }}</button>
    </div>
    <Slider id="sc-hour" name="Hour" :value="light?.hour ?? 12" :min="0" :max="24" :step="STEP" :display="light?.hour == null ? '—' : clock(light.hour)" no-fill @pointerdown="emit('begin')" @update:value="(v: number) => emit('hour', step(v))" @release="emit('end')" />
    <p v-if="light && light.hour == null" class="sc-text">This scene has a light of its own. Choose a time to change it.</p>
  </div>
  <div class="hs-section sc-things">
    <h2>Lights</h2>
    <ul v-if="lights.length"><li v-for="l in lights" :key="l.id"><button type="button" :class="{ on: chosen === l.id }" :data-thing="l.id" :aria-pressed="chosen === l.id" @click="emit('choose', l.id)"><span class="name">{{ l.name }}</span></button></li></ul>
    <p v-else class="sc-text">Only the daylight so far.</p>
    <div class="sc-buttons"><button id="sc-light-add" type="button" class="hs-btn" @click="emit('addLight')"><Icon name="plus" /><span>Add a Light</span></button></div>
  </div>
  <div class="hs-section">
    <h2>Sound in the Background</h2>
    <template v-if="light?.sound">
      <p id="sc-sound" class="sc-text">{{ light.sound.name }}. It is heard while somebody walks here.</p>
      <Slider id="sc-volume" name="Volume" :value="light.sound.volume" :min="0" :max="1" :step="0.05" :display="`${Math.round(light.sound.volume * 100)} %`" @pointerdown="emit('begin')" @update:value="(v: number) => emit('volume', v)" @release="emit('end')" />
    </template>
    <p v-else class="sc-text">None. A street, rain or a fire: one sound that goes round.</p>
    <div class="sc-buttons">
      <button id="sc-sound-add" type="button" class="hs-btn" @click="emit('sound')"><Icon name="volume-2" /><span>{{ light?.sound ? 'Another Sound…' : 'Choose a Sound…' }}</span></button>
      <button v-if="light?.sound" id="sc-sound-remove" type="button" class="hs-btn" @click="emit('noSound')">Remove</button>
    </div>
  </div>
  <div class="hs-section">
    <h2>Entrance</h2>
    <p class="sc-text">{{ way ? 'The arrow on the floor is where one comes in, and the way one looks. Drag it, or turn it by its ring.' : 'One comes in before the scene.' }}</p>
    <div class="sc-buttons"><button id="sc-entrance" type="button" class="hs-btn" @click="emit('entrance')"><Icon name="footprints" /><span>{{ way ? 'Choose It' : 'Set an Entrance' }}</span></button></div>
  </div>
  <div class="hs-section sc-has-list">
    <h2>Views</h2>
    <ul v-if="light?.views.length" class="sc-has"><li v-for="v in light.views" :key="v.id"><button type="button" class="sc-link name" @click="emit('view', v.id)">{{ v.name }}</button><button type="button" class="hs-btn" :aria-label="`Remove ${v.name}`" @click="emit('removeView', v.id)">Remove</button></li></ul>
    <p class="sc-text">A view is a button at the top that shows the scene from there.</p>
    <div class="sc-buttons"><button id="sc-view-add" type="button" class="hs-btn" @click="emit('addView')"><Icon name="plus" /><span>Keep What I See</span></button></div>
  </div>
</template>
