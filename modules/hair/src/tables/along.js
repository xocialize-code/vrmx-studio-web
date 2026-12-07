// Curves along the lock (gap plan B10, core/along.js) as rows of the Main table: width, depth and twist as graphs from
// root (left) to tip (right), for one profile lock or several selected together. Pick a named shape to start from, then
// drag its points (Shift snaps), click the line to add one, double-click a point to take it away. A drag is live, its
// release one undo step. A flat lock (`flat`) has width and twist only: a flat strip has no depth.
// Your own shapes (H2-17): Save Shape keeps the graph shown under a name, in this browser, listed under the built-in
// shapes of its channel in every panel; Delete takes the one shown away.
// (Was components/AlongPanel.vue. The channel shown and the name being typed are kept here, not in a component, so the
// page and a host drawing the same table agree; a drag's own copy of the points stays with whoever draws the graph.)
import { reactive } from 'vue';
import { ALONG_CHANNELS, ALONG_SHAPES, graphAt, alongOf, tidy, withOwnShape, withoutOwnShape, ownNameProblem } from '../core/along.js';
import { ownShapes, saveOwnShapes } from '../ownShapes.js';

export const alongUi = reactive({ channel: 'width', saveName: '' });
const names = { width: 'Width along the lock', depth: 'Depth along the lock', twist: 'Twist along the lock' };
/** A graph's most points (the page's limit before the table). */
export const ALONG_MAX_POINTS = 16;

/**
 * @param {any} editor
 * @param {string[]} ids the curves set together
 * @param {any} tube the lock whose graph is shown (the first)
 * @param {{ count?: number, flat?: boolean }} [o]
 */
export function alongRows(editor, ids, tube, { count = 1, flat = false } = {}) {
  void editor.ui.revision;
  const channels = flat ? ['width', 'twist'] : ['width', 'depth', 'twist'];
  if (!channels.includes(alongUi.channel)) alongUi.channel = 'width';
  const channel = alongUi.channel, ch = ALONG_CHANNELS[channel];
  // the view's value range: the channel's, but twist shown ±360° (its shapes stay inside; ±720° is allowed in the data)
  const lo = channel === 'twist' ? -360 : ch.min, hi = channel === 'twist' ? 360 : ch.max;
  const shapes = ALONG_SHAPES[channel], mine = ownShapes.value[channel] || {};
  const points = alongOf(tube, channel) || [[0, ch.neutral], [1, ch.neutral]];
  const same = (g) => JSON.stringify(g) === JSON.stringify(points);
  const shapeName = Object.entries(shapes).find(([, g]) => same(g))?.[0] || Object.entries(mine).find(([, g]) => same(g))?.[0] || '';
  const isMine = !!shapeName && Object.hasOwn(mine, shapeName) && !Object.hasOwn(shapes, shapeName);
  const saveWhy = ownNameProblem(channel, alongUi.saveName.trim());
  const set = (g, name = null) => editor.setLockAlong(ids, channel, g, name);
  const lower = ch.label.toLowerCase();
  function saveShape() {
    const name = alongUi.saveName.trim(), r = withOwnShape(ownShapes.value, channel, name, points);
    if (r.error) { editor.ui.message = `Can't save the shape: ${r.error}`; return; }
    const kept = saveOwnShapes(r.own);
    editor.ui.message = kept ? `${r.replaced ? 'Replaced' : 'Saved'} your ${lower} shape “${name}”, in this browser` : `Saved “${name}” for this visit: the browser wouldn't keep it`;
    alongUi.saveName = '';
  }
  function deleteShape() {
    if (!isMine || !window.confirm(`Delete your ${lower} shape “${shapeName}” from this browser? Locks that use it keep their graph.`)) return;
    saveOwnShapes(withoutOwnShape(ownShapes.value, channel, shapeName));
    editor.ui.message = `Deleted your ${lower} shape “${shapeName}”`;
  }
  const n = count || 1;
  return [{ kind: 'fold', key: 'along', title: 'Along the lock', rows: [
    { kind: 'buttons', gap: 0, items: channels.map((k) => ({ id: `along-${k}`, label: `${ALONG_CHANNELS[k].label}${alongOf(tube, k) ? ' •' : ''}`, on: channel === k, press: () => { alongUi.channel = k; } })) },
    { kind: 'select', id: 'along-shape', gap: 6, aria: `${ch.label} shape`, value: shapeName, placeholder: shapeName ? '' : 'Your own shape',
      options: [...Object.keys(shapes).map((k) => ({ value: k, label: k, group: 'Built in' })), ...Object.keys(mine).map((k) => ({ value: k, label: k, group: 'Your own' }))],
      set: (k) => { const g = shapes[k] || mine[k]; if (g) set(g.map((p) => p.slice()), `${ch.label}: ${k}`); } },
    // the graph: `set({ op: 'move', points })` while a point is dragged and `release()` when let go (one undo step);
    // `set({ op: 'insert', t })` and `set({ op: 'remove', j })` are a step each
    { kind: 'graph', id: 'along-graph', aria: `${ch.label} from root to tip`, points, lo, hi, neutral: ch.neutral, unit: channel === 'twist' ? 'deg' : 'pct', snap: [0.05, channel === 'twist' ? 15 : 0.05], max: ALONG_MAX_POINTS,
      set: (v) => {
        if (v?.op === 'move' && Array.isArray(v.points)) set(v.points.map((p) => [Math.min(1, Math.max(0, +p[0])), Math.min(hi, Math.max(lo, +p[1]))]));
        else if (v?.op === 'insert') { const t = +v.t; if (t > 0.01 && t < 0.99 && points.length < ALONG_MAX_POINTS) set(tidy(channel, [...points.map((p) => p.slice()), [t, graphAt(points, t)]]), `${names[channel]}: add a point`); }
        else if (v?.op === 'remove') { const j = +v.j; if (j > 0 && j < points.length - 1) set(points.filter((_, i) => i !== j), `${names[channel]}: take a point away`); }
      },
      release: () => editor.commitProps(names[channel]) },
    { kind: 'caption', gap: 4, text: `${channel === 'twist' ? "Degrees turned on top of the lock's rotation" : `A share of the lock's own ${channel === 'width' ? 'width' : 'depth (its outward side)'}`}, root to tip${n > 1 ? `, set on all ${n} locks (shown: the first)` : ''}. Drag a point, click the line to add one, double-click one to take it away.` },
    { kind: 'buttons', items: [
      { id: 'along-reset', label: 'Even', disabled: !alongOf(tube, channel), press: () => set(null, `${ch.label} along the lock: even`) },
      { id: 'along-delete', label: 'Delete Shape', disabled: !isMine, help: isMine ? `Delete your shape “${shapeName}” from this browser` : 'Pick one of your own shapes to delete it', press: deleteShape },
    ] },
    { kind: 'field', id: 'along-save-name', value: alongUi.saveName, live: true, maxlength: 40, placeholder: `Name this ${lower} shape`, aria: `A name for this ${lower} shape`,
      set: (v) => { alongUi.saveName = String(v ?? ''); }, enter: () => { if (!saveWhy) saveShape(); },
      items: [{ id: 'along-save', label: 'Save Shape', disabled: !!saveWhy, help: saveWhy || `Keep this graph as “${alongUi.saveName.trim()}”, in this browser, for any lock`, press: saveShape }] },
  ] }];
}
