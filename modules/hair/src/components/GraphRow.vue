<!-- A graph row of an Attributes table (Along the lock, tables/along.js): a value from root (left) to tip (right). Drag a
     point (Shift snaps), click the line to add one, double-click a point to take it away. While a point is dragged this
     keeps its own copy of the points, so a point dragged to the neutral value (where the document drops the graph) stays
     under the pointer; the row's `set({ op: 'move', points })` runs as it moves and `release()` when it is let go.
     (The drawing was AlongPanel.vue's.) -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { graphAt } from '../core/along.js';

const props = defineProps<{ row: any }>();
const lo = computed(() => props.row.lo), hi = computed(() => props.row.hi);
const work = ref<number[][] | null>(null);
const points = computed<number[][]>(() => work.value || props.row.points);
const label = (v: number) => (props.row.unit === 'deg' ? `${Math.round(v)}°` : `${Math.round(v * 100)} %`);

const W = 240, H = 110, PAD = 8;
const X = (t: number) => PAD + t * (W - 2 * PAD);
const Y = (v: number) => PAD + (1 - (v - lo.value) / (hi.value - lo.value)) * (H - 2 * PAD);
const line = computed(() => Array.from({ length: 65 }, (_, i) => { const t = i / 64; return `${i ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(graphAt(points.value, t)).toFixed(1)}`; }).join(' '));
const svg = ref<SVGSVGElement | null>(null);
let drag: number | null = null;

function toTV(e: PointerEvent | MouseEvent): [number, number] {
  const r = svg.value!.getBoundingClientRect(), [st, sv] = props.row.snap || [0.05, 0.05];
  let t = ((e.clientX - r.left) / r.width * W - PAD) / (W - 2 * PAD);
  let v = lo.value + (1 - ((e.clientY - r.top) / r.height * H - PAD) / (H - 2 * PAD)) * (hi.value - lo.value);
  if (e.shiftKey) { t = Math.round(t / st) * st; v = Math.round(v / sv) * sv; }
  return [Math.min(1, Math.max(0, t)), Math.min(hi.value, Math.max(lo.value, v))];
}
function down(e: PointerEvent, j: number) { e.preventDefault(); e.stopPropagation(); drag = j; work.value = points.value.map((p) => p.slice()); svg.value?.setPointerCapture?.(e.pointerId); }
function move(e: PointerEvent) {
  if (drag === null) return;
  const g = work.value!.map((p) => p.slice());
  const [t, v] = toTV(e), last = g.length - 1;
  // the ends stay at the root and the tip; a point in between stays between its neighbours
  g[drag] = [drag === 0 ? 0 : drag === last ? 1 : Math.min(g[drag + 1][0] - 0.01, Math.max(g[drag - 1][0] + 0.01, t)), v];
  work.value = g;
  props.row.set({ op: 'move', points: g.map((p) => p.slice()) });
}
function up() { if (drag !== null) { drag = null; work.value = null; props.row.release?.(); } }
function insert(e: MouseEvent) { if (drag === null) props.row.set({ op: 'insert', t: toTV(e)[0] }); }
</script>

<template>
  <svg :id="row.id" ref="svg" class="along-graph" :viewBox="`0 0 ${W} ${H}`" :aria-label="row.aria" @pointermove="move" @pointerup="up" @pointercancel="up">
    <line :x1="X(0)" :y1="Y(row.neutral)" :x2="X(1)" :y2="Y(row.neutral)" class="neutral" />
    <text :x="X(0)" :y="H - 1" class="label">root</text>
    <text :x="X(1)" :y="H - 1" class="label" text-anchor="end">tip</text>
    <text :x="X(0) + 2" :y="PAD + 7" class="label">{{ label(hi) }}</text>
    <path :d="line" class="curve" />
    <path :d="line" class="hit" @click="insert" />
    <circle v-for="(p, j) in points" :key="j" :cx="X(p[0])" :cy="Y(p[1])" r="4.5" :class="['pt', { end: j === 0 || j === points.length - 1 }]" @pointerdown="down($event, j)" @dblclick.stop="row.set({ op: 'remove', j })"><title>{{ Math.round(p[0] * 100) }} % along: {{ label(p[1]) }}</title></circle>
  </svg>
</template>

<style scoped>
.along-graph { width: 100%; display: block; margin-top: 6px; background: var(--c-surface-2, rgba(127, 127, 127, 0.08)); border-radius: 6px; touch-action: none; }
.neutral { stroke: currentColor; opacity: 0.2; stroke-width: 1; stroke-dasharray: 3 3; }
.label { font-size: 7px; fill: currentColor; opacity: 0.45; }
.curve { fill: none; stroke: var(--c-accent, #2f6fed); stroke-width: 1.6; }
.hit { fill: none; stroke: transparent; stroke-width: 9; cursor: copy; }
.pt { fill: var(--c-surface, #fff); stroke: var(--c-accent, #2f6fed); stroke-width: 1.4; cursor: grab; }
.pt.end { fill: var(--c-accent, #2f6fed); }
</style>
