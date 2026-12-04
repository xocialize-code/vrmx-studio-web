<script setup lang="ts">
// A small cube that turns with the camera; clicking a face looks at the head from that side.
import { computed } from 'vue';

const props = defineProps<{ yaw: number; pitch: number; active: string }>();
const emit = defineEmits<{ (e: 'view', side: string): void }>();
const faces = [
  { side: 'front', label: 'FRONT', t: 'translateZ(23px)' },
  { side: 'back', label: 'BACK', t: 'rotateY(180deg) translateZ(23px)' },
  { side: 'left', label: 'LEFT', t: 'rotateY(90deg) translateZ(23px)' },
  { side: 'right', label: 'RIGHT', t: 'rotateY(-90deg) translateZ(23px)' },
  { side: 'top', label: 'TOP', t: 'rotateX(90deg) translateZ(23px)' },
  { side: 'bottom', label: 'BOTTOM', t: 'rotateX(-90deg) translateZ(23px)' },
];
// camera to the right of the head (yaw > 0) shows the left face; camera above (pitch > 0) tips the top face forward
const turn = computed(() => `rotateX(${-props.pitch}rad) rotateY(${-props.yaw}rad)`);
</script>

<template>
  <div id="cameraViewCube" class="hs-cube" role="group" aria-label="View from">
    <div class="hs-cube-inner" :style="{ transform: turn }">
      <button v-for="f in faces" :key="f.side" type="button" :class="['hs-cube-face', { on: active === f.side }]" :style="{ transform: f.t }" :title="`Look from the ${f.side}`" @click="emit('view', f.side)">{{ f.label }}</button>
    </div>
  </div>
</template>
