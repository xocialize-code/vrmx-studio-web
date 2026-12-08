// Export: the outfit's garments as .vrmxw items (vrmx-core outfitItem, each keeping its recipe), each checked with
// vrmx-core checkItem. Each garment is built over the outfit's garments it is worn over (vrmx-core outfit/layers.js),
// clearing their cloth, as on the stage, and keeps their recipes so it builds again the same.
//
//   exportItems(spec, garments, { meta, body, ids }) → [{ id, name, fileName, bytes, item, findings }]
//   spec: Spec's bytes or parsed { json, bin };  garments: [{ id, recipe }];  ids: only these (all when left out)
//   meta: { authors: [names], licenseUrl } (VRMX-W §11 asks for both)
import { outfitItem, outfitBody, underOf, wornOver, buildOutfit, PRESETS, FAMILIES } from '@vrmxa-core/outfit/index.js';
import { checkItem } from '@vrmxa-core/checker.js';

/** A file name from a garment's name: lower case, words joined by hyphens. */
export function itemFileName(name) {
  const s = String(name || 'item').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${s || 'item'}.vrmxw`;
}

/**
 * @param {Uint8Array | { json: any, bin: Uint8Array }} spec
 * @param {{ id: string, recipe: any }[]} garments
 * @param {{ meta?: { authors: string[], licenseUrl: string }, body?: any, ids?: string[] | null }} [o]
 * @returns {Promise<{ id: string, name: string, fileName: string, bytes: Uint8Array, item: any, findings: any[] }[]>}
 */
export async function exportItems(spec, garments, { meta, body, ids = null } = {}) {
  if (!meta?.authors?.length || !meta.authors.every((a) => String(a).trim()) || !meta.licenseUrl) throw new Error('an item names its authors and a licence');
  body = body || outfitBody(spec);
  const recipes = garments.map((g) => g.recipe);
  const unders = underOf(recipes), over = wornOver(recipes);
  // the whole outfit built once, in layer order, when any garment is worn over another
  const built = over.some((o) => o.length) ? buildOutfit(body, recipes) : null;
  const out = [];
  const used = new Set();
  for (let i = 0; i < garments.length; i++) {
    const g = garments[i];
    if (ids && !ids.includes(g.id)) continue;
    const name = g.recipe.name || PRESETS[g.recipe.preset]?.label || FAMILIES[g.recipe.family].label;
    const { bytes, item } = await outfitItem(spec, g.recipe, { meta, body, name, under: unders[i], over: over[i].map((j) => recipes[j]), built: built?.[i] });
    let fileName = itemFileName(name);
    for (let n = 2; used.has(fileName); n++) fileName = itemFileName(`${name} ${n}`);
    used.add(fileName);
    out.push({ id: g.id, name, fileName, bytes, item, findings: await checkItem(bytes) });
  }
  return out;
}
