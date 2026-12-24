// The outfits somebody saved, for the Clothes panel: what a project holds, and its garments made as new items. The
// project itself is only read. In Node for the tests.
import { FAMILIES, PRESETS, buildValues, itemTypeOf, outfitBody, recipeOfItem } from '@vrmxa-core/outfit/index.js';
import { drawItem } from '@vrmxa-core/character/thumbnail.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { viewOf } from '@avatar/wardrobe/views.js';
import { createOutfit } from '../outfit/doc.js';
import { exportItems } from '../outfit/export.js';
import { readProjectFiles } from '../outfit/project.js';
import { madeFrom } from '../outfit/visit.js';

export const LICENCE = 'https://vrm.dev/licenses/1.0/';
const nameOf = (r) => r.name || PRESETS[r.preset]?.label || FAMILIES[r.family]?.label || r.family;
/** A garment by itself, whatever it is worn over: that is worked out anew on whoever wears it. */
const printOf = (r) => madeFrom([{ ...r, name: nameOf(r) }])[0];
function opened(files) {
  const { record, file } = readProjectFiles(files), outfit = createOutfit();
  outfit.commands.open(file);
  return { record, outfit };
}

/** files: a project's, { path: base64 }. → { name, garments: [{ id: its place, name, type, sub: null, item: the id it was last worn as, or null, made: a print of what it is }] } */
export function read(files) {
  const { record, outfit } = opened(files), s = outfit.state;
  return {
    name: record.name || s.name,
    garments: s.garments.map(({ id, recipe }, i) => ({
      id: i, name: nameOf(recipe), type: itemTypeOf(recipe.family, recipe.style, buildValues(recipe)).type || null, sub: null, item: s.items[id]?.id ?? null, made: printOf(recipe),
    })).filter((g) => g.type),
  };
}

/** The same print of an item made here; null for one without a recipe. */
export async function madeOf(bytes) {
  try {
    const item = await readItem(bytes), recipe = (await recipeOfItem(item))?.recipe;
    return recipe ? printOf({ ...recipe, name: item.manifest.name }) : null;
  } catch { return null; }
}

let ready = null; // Spec read once
/**
 * Its garments as items of their own. only: the places wanted, else all; author: who made them; spec: gives Spec's model.
 * They are built on Spec and keep their recipes, so each is built again for the figure and over whatever it is worn over.
 * @param {Record<string, string>} files
 * @param {{ only?: number[] | null, author?: string | null, spec: () => Promise<Uint8Array> }} o
 */
export async function make(files, { only = null, author = null, spec }) {
  const bytes = await spec();
  if (ready?.bytes !== bytes) { const model = parseGlb(bytes); ready = { bytes, model, body: outfitBody(model) }; }
  const { outfit } = opened(files), garments = outfit.state.garments.map(({ id, recipe }) => ({ id, recipe: JSON.parse(JSON.stringify(recipe)) }));
  const ids = garments.filter((g, i) => (!only || only.includes(i)) && itemTypeOf(g.recipe.family, g.recipe.style, buildValues(g.recipe)).type).map((g) => g.id);
  if (!ids.length) throw new Error('This outfit has no garment that could be worn.');
  const out = await exportItems(ready.model, garments, { meta: { authors: [author || 'Unnamed'], licenseUrl: LICENCE }, body: ready.body, ids, pictures: outfit.pictures() });
  const items = [];
  for (const { item } of out) { item.entries.set('thumbnail.png', drawItem(item.entries.get('model.glb'), viewOf(item.manifest))); item.manifest.thumbnail = 'thumbnail.png'; items.push(await writeItem(item)); }
  return { items };
}
