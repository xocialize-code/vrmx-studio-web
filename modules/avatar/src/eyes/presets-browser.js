// The eye presets in the browser: the build's URLs for every file under src/assets/library/eyes, fetched when a preset
// is first chosen, and each preset's pick picture.
import list from '@shell/assets/library/eyes/index.json';
import { createPresetLibrary } from './presets.js';

const urls = /** @type {Record<string, string>} */ (import.meta.glob('@shell/assets/library/eyes/*/*.{json,png}', { query: '?url', import: 'default', eager: true }));
const urlOf = (id, file) => Object.entries(urls).find(([k]) => k.endsWith(`/eyes/${id}/${file}`))?.[1];

/** The pick picture of a preset, by id. */
export const thumbOf = (id) => urlOf(id, 'thumb.png') || '';

export function browserPresets() {
  return createPresetLibrary({
    list,
    async read(id, file) {
      const url = urlOf(id, file);
      if (!url) throw new Error(`eye preset ${id} has no ${file} in this build`);
      const res = await fetch(url);
      if (!res.ok) throw new Error(`eye preset ${id}: ${file} (${res.status})`);
      return new Uint8Array(await res.arrayBuffer());
    },
  });
}
