// Export: the outfit's garments as .vrmxw items (vrmx-core outfitItem, each keeping its recipe), each checked with
// vrmx-core checkItem. Each garment is built over the outfit's garments it is worn over (vrmx-core outfit/layers.js),
// clearing their cloth, as on the stage, and keeps their recipes so it builds again the same.
//
//   exportItems(spec, garments, { meta, body, ids }) → [{ id, name, fileName, bytes, item, findings }]
//   spec: Spec's bytes or parsed { json, bin };  garments: [{ id, recipe }];  ids: only these (all when left out)
//   meta: { authors: [names], licenseUrl } (VRMX-W §11 asks for both)
//   thumbnails: { garmentId: PNG bytes }: each item's picture for closet lists (VRMX-W §8), the stage's (App.vue)
//   refs: { garmentId: { id, revision, created } }: the identity to give each garment's item (a newer revision of the
//         item it was made into before); others get a new one
//   keep: { garmentId: { meta, type?, slot? } }: what stays as it is on the item a garment came from: who made it and its
//         licence, and a type of its own if it has one (./visit.js)
//   pictures: { id: PNG bytes }: the pictures the garments' looks name as their pattern (the outfit's pictures()); each
//         item keeps its own beside its recipe
import { outfitItem, outfitBody, underOf, wornOver, buildOutfit, pictureOf, itemTypeOf, PRESETS, FAMILIES } from '@vrmxa-core/outfit/index.js';
import { checkItem } from '@vrmxa-core/checker.js';

/** A file name from a garment's name: lower case, words joined by hyphens. */
export function itemFileName(name) {
  const s = String(name || 'item').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${s || 'item'}.vrmxw`;
}

/**
 * @param {Uint8Array | { json: any, bin: Uint8Array }} spec
 * @param {{ id: string, recipe: any }[]} garments
 * @param {{ meta?: { authors: string[], licenseUrl: string }, body?: any, ids?: string[] | null, refs?: Record<string, any>, keep?: Record<string, { meta: any, type?: string, slot?: string }>, thumbnails?: Record<string, Uint8Array>, pictures?: Record<string, Uint8Array> }} [o]
 * @returns {Promise<{ id: string, name: string, fileName: string, bytes: Uint8Array, item: any, findings: any[] }[]>}
 */
export async function exportItems(spec, garments, { meta, body, ids = null, refs = {}, keep = {}, thumbnails = {}, pictures = {} } = {}) {
  const named = (m) => m?.authors?.length && m.authors.every((a) => String(a).trim()) && m.licenseUrl;
  if (garments.some((g) => (!ids || ids.includes(g.id)) && !named(keep[g.id]?.meta ?? meta))) throw new Error('an item names its authors and a licence');
  body = body || outfitBody(spec);
  const recipes = garments.map((g) => g.recipe);
  // a picture pattern without its picture stops the export before anything is built, naming the garment
  for (const g of garments) {
    const pic = (!ids || ids.includes(g.id)) && pictureOf(g.recipe);
    if (pic && !(pictures[pic] instanceof Uint8Array)) throw new Error(`${g.recipe.name || PRESETS[g.recipe.preset]?.label || FAMILIES[g.recipe.family].label} names a picture this outfit doesn't hold: choose it again (Look, Pattern)`);
  }
  // a garment VRMX-W has no item type for (vrmx-core ITEM_TYPE_OF `open` with no type; none today) stops the export
  // before anything is built, naming it, so the others can be exported on their own (Export Selected)
  for (const g of garments) {
    const map = (!ids || ids.includes(g.id)) && itemTypeOf(g.recipe.family, g.recipe.style, g.recipe.values);
    if (map && !map.type) throw new Error(`${g.recipe.name || PRESETS[g.recipe.preset]?.label || FAMILIES[g.recipe.family].label} can't be made an item yet: ${map.open}`);
  }
  const unders = underOf(recipes), over = wornOver(recipes);
  // the whole outfit built once, in layer order, when any garment is worn over another
  const built = over.some((o) => o.length) ? buildOutfit(body, recipes) : null;
  const out = [];
  const used = new Set();
  for (let i = 0; i < garments.length; i++) {
    const g = garments[i];
    if (ids && !ids.includes(g.id)) continue;
    const name = g.recipe.name || PRESETS[g.recipe.preset]?.label || FAMILIES[g.recipe.family].label;
    const ref = refs[g.id] || null;
    const { bytes, item } = await outfitItem(spec, g.recipe, { meta, ...keep[g.id], body, name, under: unders[i], over: over[i].map((j) => recipes[j]), built: built?.[i], pictures, ...(thumbnails[g.id] ? { thumbnail: thumbnails[g.id] } : {}), ...(ref ? { id: ref.id, revision: ref.revision, created: ref.created } : {}) });
    let fileName = itemFileName(name);
    for (let n = 2; used.has(fileName); n++) fileName = itemFileName(`${name} ${n}`);
    used.add(fileName);
    out.push({ id: g.id, name, fileName, bytes, item, findings: await checkItem(bytes) });
  }
  return out;
}
