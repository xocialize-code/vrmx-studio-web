// What the window's layout remembers on this computer (the design pass, 2026-12-05): which parts of the properties
// panel are folded away (a fold row, components/FormRows.vue), the dock's width, the outliner's height and whether it is folded.
import { reactive, watch } from 'vue';

const FOLDS_KEY = 'vrmxa-hair-folds';
const LAYOUT_KEY = 'vrmxa-hair-layout';

const read = (key, fallback) => {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; }
};
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private window */ } };

/** fold key → false when folded away (absent: open) */
export const folds = reactive(read(FOLDS_KEY, {}));
export function setFold(k, open) {
  if (open) delete folds[k]; else folds[k] = false;
  write(FOLDS_KEY, { ...folds });
}

/** The dock (px): from VRMX Studio's Layers dock's narrowest (222), and wider at most than its 352, for the graphs. */
export const DOCK_LIMITS = Object.freeze({ width: [222, 420], outliner: [96, 640] });
export const layout = reactive({ dock: 300, outliner: 240, outlinerFolded: false, ...read(LAYOUT_KEY, {}) });
/** @param {number} v @param {number[]} range [low, high] @param {number} d the value when `v` isn't a number */
const clamp = (v, [lo, hi], d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
layout.dock = clamp(layout.dock, DOCK_LIMITS.width, 300);
layout.outliner = clamp(layout.outliner, DOCK_LIMITS.outliner, 240);
watch(layout, (v) => write(LAYOUT_KEY, { dock: v.dock, outliner: v.outliner, outlinerFolded: !!v.outlinerFolded }), { deep: true });

/** Drag to resize: calls `set(start + moved)` as the pointer moves, along x or y. */
export function dragSize(e, axis, start, set) {
  const from = axis === 'x' ? e.clientX : e.clientY;
  const move = (ev) => set(start + (axis === 'x' ? from - ev.clientX : ev.clientY - from));
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.style.cursor = ''; };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  document.body.style.cursor = axis === 'x' ? 'col-resize' : 'row-resize';
  e.preventDefault();
}
export const clampTo = clamp;
