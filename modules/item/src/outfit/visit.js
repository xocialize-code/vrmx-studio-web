// Garments a character wears, opened to be changed and put back (the Clothes panel's Edit): every one it wears that was
// made here, so that what lies over a changed garment is seen with it, and made again to clear it. In Node for the tests.
//
//   openVisit([{ id, bytes }], chosen) → { file, at, kept }
//     file: an outfit file (./doc.js open) with their recipes, their pictures and the items they are
//     at: the place of the chosen one in it;  kept: for each, what stays the item's own: { id, revision, created, name,
//     recipe (as the item has it), was (what it was made from, below), meta, type?, slot? }
//   changesOf(visit, garments) → { ids: garments to make again or anew, fresh: those that are new, drop: items whose
//     garment was taken out }: garments, the outfit's now, whose first ones are the file's (visit.of: { garment id: kept })
import { FAMILIES, PRESETS, buildValues, itemTypeOf, picturesOfItem, recipeDocument, recipeOfItem, underOf, wornOver } from '@vrmxa-core/outfit/index.js';
import { readItem } from '@vrmxa-core/vrmxw.js';
import { OUTFIT_FORMAT, OUTFIT_VERSION } from './doc.js';
import { toBase64 } from './project.js';

const labelOf = (r) => r.name || PRESETS[r.preset]?.label || FAMILIES[r.family]?.label || r.family;
/** What each garment is made from: its recipe, and what it is worn over, which it clears. Two that are the same make the same. */
export function madeFrom(recipes) {
  const unders = underOf(recipes), over = wornOver(recipes);
  return recipes.map((r, i) => JSON.stringify(recipeDocument(r, { under: unders[i], over: over[i].map((j) => recipes[j]) })));
}

/**
 * @param {{ id: string, bytes: Uint8Array }[]} items
 * @param {string} chosen
 */
export async function openVisit(items, chosen) {
  /** @type {{ id: string, revision: number, created: string, name: string, recipe: any, was: string, meta: any, type?: string, slot?: string }[]} */
  const kept = [];
  const garments = [], pictures = {};
  for (const { bytes } of items) {
    const item = await readItem(bytes), m = item.manifest, doc = await recipeOfItem(item);
    if (!doc?.recipe) throw new Error(`“${m.name}” has no recipe in it, so its shape can't be edited here`);
    const recipe = labelOf(doc.recipe) === m.name ? doc.recipe : { ...doc.recipe, name: m.name }; // (renamed since: that is its name now)
    const own = itemTypeOf(recipe.family, recipe.style, buildValues(recipe));
    for (const [id, png] of Object.entries(await picturesOfItem(item))) pictures[id] = toBase64(png);
    garments.push(recipe);
    kept.push({ id: m.id, revision: m.revision ?? 1, created: String(m.created || ''), name: m.name, recipe: doc.recipe, was: '', meta: m.meta, ...(m.type !== own.type ? { type: m.type } : {}), ...(m.slot !== own.slot ? { slot: m.slot } : {}) });
  }
  const at = kept.findIndex((k) => k.id === chosen);
  if (at < 0) throw new Error('that garment is not among them');
  madeFrom(garments).forEach((was, i) => { kept[i].was = was; });
  return { at, kept, file: { format: OUTFIT_FORMAT, version: OUTFIT_VERSION, name: 'Clothes on the character', garments, items: kept.map(({ id, revision, created }) => ({ id, revision, created })), worn: kept.map((k) => k.id), pictures } };
}

/**
 * @param {{ of: Record<string, any> }} visit
 * @param {any[]} garments
 * @returns {{ ids: string[], fresh: string[], drop: string[] }}
 */
export function changesOf(visit, garments) {
  const now = madeFrom(garments.map((g) => g.recipe)), here = new Set(garments.map((g) => g.id));
  const fresh = garments.filter((g) => !visit.of[g.id]).map((g) => g.id);
  return {
    ids: garments.filter((g, i) => visit.of[g.id]?.was !== now[i]).map((g) => g.id), fresh,
    drop: Object.entries(visit.of).filter(([gid]) => !here.has(gid)).map(([, k]) => k.id),
  };
}
