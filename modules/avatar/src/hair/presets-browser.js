// The hair presets in the browser (phase 1 plan §5): the build's URLs for each preset's item and picture under
// src/assets/library/hair (made by scripts/make-hair-presets.mjs), the item fetched when the preset is first worn.
import list from '@shell/assets/library/hair/index.json';

const urls = /** @type {Record<string, string>} */ (import.meta.glob('@shell/assets/library/hair/*/*.{vrmxw,png}', { query: '?url', import: 'default', eager: true }));
const urlOf = (id, file) => Object.entries(urls).find(([k]) => k.endsWith(`/hair/${id}/${file}`))?.[1];

/** The presets in order: [{ id, item (the hair item's id), name, colour }]. */
export const HAIR_PRESETS = /** @type {{ id: string, item: string, name: string, colour: string | null }[]} */ (list);

/** A preset's picture, by id ('' without one). */
export const hairThumbOf = (id) => urlOf(id, 'thumb.png') || '';

/** A preset's hair item (.vrmxw bytes). */
export async function readHairPreset(id) {
  const url = urlOf(id, 'item.vrmxw');
  if (!url) throw new Error(`hair preset ${id} is not in this build`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`hair preset ${id} (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}
