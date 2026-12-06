// Your own graph shapes (H2-17, core/along.js withOwnShape), kept in this browser's local storage and shared by every
// Along the lock panel open at once. Blocked or full storage fails quietly: the shapes stay for the visit, and save()
// says it didn't keep them.
import { ref } from 'vue';
import { cleanOwnShapes } from './core/along.js';

const KEY = 'vrmxa-hair-editor:along-shapes';
function read() {
  try { return cleanOwnShapes(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return cleanOwnShapes(null); }
}
/** { width, depth, twist }, each { name: graph }. */
export const ownShapes = ref(read());
/** Keep `own` (already cleaned) and show it in every panel. → whether the browser kept it */
export function saveOwnShapes(own) {
  ownShapes.value = own;
  try { localStorage.setItem(KEY, JSON.stringify(own)); return true; } catch { return false; }
}
