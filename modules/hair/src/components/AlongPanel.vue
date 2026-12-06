<script setup lang="ts">
// Curves along the lock (gap plan B10, core/along.js): width, depth and twist as graphs from root (left) to tip (right),
// for one profile lock or several selected together. Pick a named shape to start from, then drag its points (Shift
// snaps), click the line to add one, double-click a point to take it away. A drag is live, its release one undo step.
// A flat lock (`flat`) has width and twist only: a flat strip has no depth.
// Your own shapes (H2-17): Save Shape keeps the graph shown under a name, in this browser, listed under the built-in
// shapes of its channel in every panel; Delete takes the one shown away.
import { computed, ref } from 'vue';
import Fold from './Fold.vue';
import { ALONG_CHANNELS, ALONG_SHAPES, graphAt, alongOf, tidy, withOwnShape, withoutOwnShape, ownNameProblem } from '../core/along.js';
import { ownShapes, saveOwnShapes } from '../ownShapes.js';

const props = defineProps<{ editor: any; ids: string[]; tube: any; count?: number; flat?: boolean }>();
const channels = computed(() => (props.flat ? (['width', 'twist'] as const) : (['width', 'depth', 'twist'] as const)));
const channel = ref<'width' | 'depth' | 'twist'>('width');
const ch = computed(() => (ALONG_CHANNELS as any)[channel.value]);
// the view's value range: the channel's, but twist shown ±360° (its shapes stay inside; ±720° is allowed in the data)
const lo = computed(() => (channel.value === 'twist' ? -360 : ch.value.min));
const hi = computed(() => (channel.value === 'twist' ? 360 : ch.value.max));
const shapes = computed(() => (ALONG_SHAPES as any)[channel.value] as Record<string, number[][]>);
const neutralGraph = computed(() => [[0, ch.value.neutral], [1, ch.value.neutral]]);
// the document changes in place: read its revision so the graph follows every change (an undo too)
// (while a point is dragged, the graph being dragged: dragged to the neutral value the document takes the channel
// away, and its points can't be read back from there)
const work = ref<number[][] | null>(null);
const points = computed<number[][]>(() => { void props.editor.ui.revision; return work.value || alongOf(props.tube, channel.value) || neutralGraph.value; });
const setOn = (k: string) => { void props.editor.ui.revision; return !!alongOf(props.tube, k); };
const mine = computed(() => (ownShapes.value as any)[channel.value] as Record<string, number[][]>);
const same = (g: number[][]) => JSON.stringify(g) === JSON.stringify(points.value);
const shapeName = computed(() => Object.entries(shapes.value).find(([, g]) => same(g))?.[0] || Object.entries(mine.value).find(([, g]) => same(g))?.[0] || '');
const isMine = computed(() => !!shapeName.value && Object.hasOwn(mine.value, shapeName.value) && !Object.hasOwn(shapes.value, shapeName.value));
const saveName = ref('');
const saveWhy = computed(() => ownNameProblem(channel.value, saveName.value.trim()));
function saveShape() {
  const name = saveName.value.trim(), r = withOwnShape(ownShapes.value, channel.value, name, points.value);
  if (r.error) { props.editor.ui.message = `Can't save the shape: ${r.error}`; return; }
  const kept = saveOwnShapes(r.own);
  props.editor.ui.message = kept ? `${r.replaced ? 'Replaced' : 'Saved'} your ${ch.value.label.toLowerCase()} shape “${name}”, in this browser` : `Saved “${name}” for this visit: the browser wouldn't keep it`;
  saveName.value = '';
}
function deleteShape() {
  const name = shapeName.value;
  if (!isMine.value || !window.confirm(`Delete your ${ch.value.label.toLowerCase()} shape “${name}” from this browser? Locks that use it keep their graph.`)) return;
  saveOwnShapes(withoutOwnShape(ownShapes.value, channel.value, name));
  props.editor.ui.message = `Deleted your ${ch.value.label.toLowerCase()} shape “${name}”`;
}
const label = (v: number) => (channel.value === 'twist' ? `${Math.round(v)}°` : `${Math.round(v * 100)} %`);

const W = 240, H = 110, PAD = 8;
const X = (t: number) => PAD + t * (W - 2 * PAD);
const Y = (v: number) => PAD + (1 - (v - lo.value) / (hi.value - lo.value)) * (H - 2 * PAD);
const line = computed(() => Array.from({ length: 65 }, (_, i) => { const t = i / 64; return `${i ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(graphAt(points.value, t)).toFixed(1)}`; }).join(' '));
const svg = ref<SVGSVGElement | null>(null);
let drag: number | null = null; // the point being dragged

function toTV(e: PointerEvent | MouseEvent): [number, number] {
  const r = svg.value!.getBoundingClientRect();
  let t = ((e.clientX - r.left) / r.width * W - PAD) / (W - 2 * PAD);
  let v = lo.value + (1 - ((e.clientY - r.top) / r.height * H - PAD) / (H - 2 * PAD)) * (hi.value - lo.value);
  if (e.shiftKey) { t = Math.round(t / 0.05) * 0.05; v = channel.value === 'twist' ? Math.round(v / 15) * 15 : Math.round(v / 0.05) * 0.05; }
  return [Math.min(1, Math.max(0, t)), Math.min(hi.value, Math.max(lo.value, v))];
}
const names = { width: 'Width along the lock', depth: 'Depth along the lock', twist: 'Twist along the lock' };
function set(g: number[][] | null, name: string | null = null) { props.editor.setLockAlong(props.ids, channel.value, g, name); }
function down(e: PointerEvent, j: number) { e.preventDefault(); e.stopPropagation(); drag = j; work.value = points.value.map((p) => p.slice()); svg.value?.setPointerCapture?.(e.pointerId); }
function move(e: PointerEvent) {
  if (drag === null) return;
  const g = work.value!.map((p) => p.slice());
  const [t, v] = toTV(e), last = g.length - 1;
  // the ends stay at the root and the tip; a point in between stays between its neighbours
  g[drag] = [drag === 0 ? 0 : drag === last ? 1 : Math.min(g[drag + 1][0] - 0.01, Math.max(g[drag - 1][0] + 0.01, t)), v];
  work.value = g;
  set(g.map((p) => p.slice()));
}
function up() { if (drag !== null) { drag = null; work.value = null; props.editor.commitProps(names[channel.value]); } }
function insert(e: MouseEvent) {
  if (drag !== null) return;
  const [t] = toTV(e);
  if (t <= 0.01 || t >= 0.99 || points.value.length >= 16) return;
  set(tidy(channel.value, [...points.value.map((p) => p.slice()), [t, graphAt(points.value, t)]]), `${names[channel.value]}: add a point`);
}
function remove(j: number) {
  if (j === 0 || j === points.value.length - 1) return;
  set(points.value.filter((_, i) => i !== j), `${names[channel.value]}: take a point away`);
}
function pickShape(e: Event) {
  const n = (e.target as HTMLSelectElement).value;
  const g = shapes.value[n] || mine.value[n];
  if (g) set(g.map((p) => p.slice()), `${ch.value.label}: ${n}`);
}
</script>

<template>
  <Fold k="along" title="Along the lock">
  <div class="hs-row" role="tablist" style="margin-top: 0">
    <button v-for="k in channels" :id="`along-${k}`" :key="k" type="button" role="tab" :aria-selected="channel === k" :class="['hs-btn', 'grow', { on: channel === k }]" @click="channel = k">{{ (ALONG_CHANNELS as any)[k].label }}{{ setOn(k) ? ' •' : '' }}</button>
  </div>
  <select id="along-shape" class="hs-field" style="margin-top: 6px" :value="shapeName" :aria-label="`${ch.label} shape`" @change="pickShape">
    <option value="" disabled>{{ shapeName ? '' : 'Your own shape' }}</option>
    <optgroup label="Built in">
      <option v-for="(_, n) in shapes" :key="n" :value="n">{{ n }}</option>
    </optgroup>
    <optgroup v-if="Object.keys(mine).length" label="Your own">
      <option v-for="(_, n) in mine" :key="`own-${n}`" :value="n">{{ n }}</option>
    </optgroup>
  </select>
  <svg ref="svg" class="along-graph" :viewBox="`0 0 ${W} ${H}`" :aria-label="`${ch.label} from root to tip`" @pointermove="move" @pointerup="up" @pointercancel="up">
    <line :x1="X(0)" :y1="Y(ch.neutral)" :x2="X(1)" :y2="Y(ch.neutral)" class="neutral" />
    <text :x="X(0)" :y="H - 1" class="label">root</text>
    <text :x="X(1)" :y="H - 1" class="label" text-anchor="end">tip</text>
    <text :x="X(0) + 2" :y="PAD + 7" class="label">{{ label(hi) }}</text>
    <path :d="line" class="curve" />
    <path :d="line" class="hit" @click="insert" />
    <circle v-for="(p, j) in points" :key="j" :cx="X(p[0])" :cy="Y(p[1])" r="4.5" :class="['pt', { end: j === 0 || j === points.length - 1 }]" @pointerdown="down($event, j)" @dblclick.stop="remove(j)"><title>{{ Math.round(p[0] * 100) }} % along: {{ label(p[1]) }}</title></circle>
  </svg>
  <p class="caption" style="margin-top: 4px">{{ channel === 'twist' ? 'Degrees turned on top of the lock\'s rotation' : `A share of the lock's own ${channel === 'width' ? 'width' : 'depth (its outward side)'}` }}, root to tip{{ (count || 1) > 1 ? `, set on all ${count} locks (shown: the first)` : '' }}. Drag a point, click the line to add one, double-click one to take it away.</p>
  <div class="hs-row">
    <button id="along-reset" type="button" class="hs-btn grow" :disabled="!setOn(channel)" @click="set(null, `${ch.label} along the lock: even`)">Even</button>
    <button id="along-delete" type="button" class="hs-btn grow" :disabled="!isMine" :title="isMine ? `Delete your shape “${shapeName}” from this browser` : 'Pick one of your own shapes to delete it'" @click="deleteShape">Delete Shape</button>
  </div>
  <div class="hs-row">
    <input id="along-save-name" v-model="saveName" class="hs-field grow" type="text" :maxlength="40" :placeholder="`Name this ${ch.label.toLowerCase()} shape`" :aria-label="`A name for this ${ch.label.toLowerCase()} shape`" @keydown.enter="!saveWhy && saveShape()" />
    <button id="along-save" type="button" class="hs-btn" :disabled="!!saveWhy" :title="saveWhy || `Keep this graph as “${saveName.trim()}”, in this browser, for any lock`" @click="saveShape">Save Shape</button>
  </div>
  </Fold>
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
