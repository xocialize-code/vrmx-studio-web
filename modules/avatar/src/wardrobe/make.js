// A cut of the wardrobe (./catalog.js) made as an item: vrmx-core's outfit builder, as the Item Designer's export uses it.
// The item keeps its recipe, so it is built again on every body and over whatever it is worn over (FITTING.md §5.8), and
// the Item Designer can change it. It says which cut it is in `origin.wardrobe`.
import { outfitItem, outfitBody, newRecipe } from '@vrmxa-core/outfit/index.js';
import { writeItem } from '@vrmxa-core/vrmxw.js';
import { parseGlb } from '@vrmxa-core/glb.js';

/** What a ready-made item says about its use: anybody may wear it, change it and pass it on. */
export const META = Object.freeze({ authors: ['VRMX Studio'], version: '1.0', licenseUrl: 'https://vrm.dev/licenses/1.0/', commercialUsage: 'corporation', creditNotation: 'unnecessary', allowRedistribution: true, modification: 'allowModificationRedistribution' });

/** What a cut is called when it is worn: "Socks", as its card. */
export const recipeOf = (card, cut) => newRecipe(cut.preset, { name: card.name, ...(cut.values ? { values: cut.values } : {}), ...(cut.look ? { look: cut.look } : {}) });

let ready = null; // Spec read once: { sha of nothing, bytes, spec, body }
function onSpec(bytes) {
  if (ready?.bytes !== bytes) { const spec = parseGlb(bytes); ready = { bytes, spec, body: outfitBody(spec) }; }
  return ready;
}

/** spec: spec.vrm's bytes; thumbnail: its picture's PNG bytes. → the .vrmxw's bytes */
export async function makeCut(card, cut, { spec, thumbnail = null } = {}) {
  const on = onSpec(spec);
  const { item } = await outfitItem(on.spec, recipeOf(card, cut), { meta: META, body: on.body, name: card.name, ...(thumbnail ? { thumbnail } : {}) });
  item.manifest.origin = { ...item.manifest.origin, wardrobe: cut.key };
  return writeItem(item);
}
