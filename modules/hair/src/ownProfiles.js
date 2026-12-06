// Your own profiles (H2-18, core/profiles.js), kept in this browser's local storage and shared by every Profile panel.
// Blocked or full storage fails quietly: the profiles stay for the visit, and save() says it didn't keep them.
import { ref } from 'vue';
import { cleanOwnProfiles } from './core/profiles.js';

const KEY = 'vrmxa-hair-editor:profiles';
function read() {
  try { return cleanOwnProfiles(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return {}; }
}
/** { name: [[x, y], …] } */
export const ownProfiles = ref(read());
/** Keep `own` (already cleaned) and show it in every panel. → whether the browser kept it */
export function saveOwnProfiles(own) {
  ownProfiles.value = own;
  try { localStorage.setItem(KEY, JSON.stringify(own)); return true; } catch { return false; }
}
