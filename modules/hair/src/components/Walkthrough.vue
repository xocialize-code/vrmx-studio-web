<!-- The walkthrough (PRD H2-30): a card beside one control at a time, with a ring round the control. It only points: it
     changes nothing in the hairstyle and blocks nothing (no scrim; the page stays usable under it). A control that is
     missing or hidden leaves the card in the viewport's corner, without the ring. Also used for one step on its own
     ("Show me" in the Help tab). -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

type Step = { title: string; text: string; show?: string };
const props = defineProps<{ steps: Step[]; at: number }>();
const emit = defineEmits<{ go: [at: number]; close: [done: boolean] }>();
const rect = ref<{ x: number; y: number; w: number; h: number } | null>(null);
const card = ref<HTMLElement | null>(null);
const size = ref({ w: 300, h: 140 });
const step = computed(() => props.steps[props.at]);
const last = computed(() => props.at >= props.steps.length - 1);

function measure() {
  const id = step.value?.show, el = id ? document.getElementById(id) : null;
  const r = el?.getBoundingClientRect();
  rect.value = r && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
  if (card.value) size.value = { w: card.value.offsetWidth, h: card.value.offsetHeight };
}
// the card below the control, or above it, or beside it, kept inside the window
const place = computed(() => {
  const W = window.innerWidth, H = window.innerHeight, { w, h } = size.value, gap = 12, r = rect.value;
  if (!r) return { left: `${W / 2 - w / 2}px`, top: `${Math.max(60, H * 0.18)}px` };
  let x = r.x + r.w / 2 - w / 2, y = r.y + r.h + gap;
  if (y + h > H - 8) y = r.y - h - gap;
  if (y < 8) { y = Math.min(H - h - 8, Math.max(8, r.y)); x = r.x + r.w + gap > W - w - 8 ? r.x - w - gap : r.x + r.w + gap; }
  return { left: `${Math.min(W - w - 8, Math.max(8, x))}px`, top: `${Math.min(H - h - 8, Math.max(8, y))}px` };
});
let timer = 0;
onMounted(() => { measure(); timer = window.setInterval(measure, 250); window.addEventListener('resize', measure); });
onBeforeUnmount(() => { clearInterval(timer); window.removeEventListener('resize', measure); });
watch(() => props.at, () => requestAnimationFrame(measure));
</script>
<template>
  <div class="hs-walk" aria-live="polite">
    <div v-if="rect" class="hs-walk-ring" :style="{ left: `${rect.x - 4}px`, top: `${rect.y - 4}px`, width: `${rect.w + 8}px`, height: `${rect.h + 8}px` }"></div>
    <div id="walkthrough" ref="card" class="hs-walk-card" role="dialog" :aria-label="step?.title" :style="place">
      <div class="hs-walk-h"><strong>{{ step?.title }}</strong><span v-if="steps.length > 1" class="n">{{ at + 1 }} / {{ steps.length }}</span></div>
      <p v-if="step?.show && !rect" id="walk-missing">That control isn't on screen just now{{ steps.length > 1 ? '; Next goes on.' : '.' }}</p>
      <p v-else>{{ step?.text }}</p>
      <div class="hs-walk-acts">
        <button v-if="steps.length > 1 && at > 0" id="walk-back" type="button" class="hs-btn" @click="emit('go', at - 1)">Back</button>
        <span class="grow"></span>
        <button v-if="steps.length > 1 && !last" id="walk-skip" type="button" class="hs-btn" @click="emit('close', false)">End</button>
        <button v-if="!last" id="walk-next" type="button" class="hs-btn primary" @click="emit('go', at + 1)">Next</button>
        <button v-else id="walk-done" type="button" class="hs-btn primary" @click="emit('close', true)">{{ steps.length > 1 ? 'Done' : 'Got it' }}</button>
      </div>
    </div>
  </div>
</template>
