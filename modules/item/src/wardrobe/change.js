// A garment changed while the character wears it, from the Clothes panel and without opening the designer: its pattern and
// colours, its length and its fit. It is the same garment afterwards, at its next revision, and what is worn over it is
// made again to clear it, as after a visit (../outfit/visit.js). In Node for the tests.
import { FIELDS, PRESETS, outfitBody, recipeOfItem } from '@vrmxa-core/outfit/index.js';
import { drawItem } from '@vrmxa-core/character/thumbnail.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { viewOf } from '@avatar/wardrobe/views.js';
import { BANDS, PATTERNS, bandsOn, createOutfit } from '../outfit/doc.js';
import { exportItems } from '../outfit/export.js';
import { rowsFor } from '../outfit/tailor.js';
import { changesOf, openVisit } from '../outfit/visit.js';

const PATTERN_NAMES = { none: 'Plain', stripes: 'Stripes', plaid: 'Plaid', dots: 'Dots', knit: 'Knit', denim: 'Denim', camo: 'Camo', image: 'Picture' };
const BAND_WORDS = { collar: 'Collar', cuff: 'Cuffs', hood: 'Hood', frill: 'Frill', petticoat: 'Petticoat' };
const ONE = 'cloth'; // a garment made with sliders is all of one cloth

/** One of its values as a slider beside her, by the name the Tailor panel has for it; null where its style has none. */
function slider(recipe, field) {
  const row = rowsFor(recipe).find((r) => r.field === field);
  if (!row) return null;
  const { min, max } = FIELDS[field], start = PRESETS[recipe.preset]?.values?.[field] ?? FIELDS[field].default;
  return { name: row.name, min, max, step: 0.01, value: recipe.values[field] ?? FIELDS[field].default, start, unit: '%' };
}

/** What can be changed about a recipe's garment (docs/MORE-MODULES.md `change`). */
export function choicesOf(recipe) {
  const look = recipe.look || {}, colors = look.colors || {}, print = look.pattern?.type || 'none';
  const of = (id, name) => ({ id, name, hex: colors[id] || colors.base || '#808080' });
  return {
    parts: [{
      id: ONE, name: 'Cloth', cloth: null, print,
      colors: [
        of('base', 'Cloth'), ...(print !== 'none' && print !== 'image' ? [of('pattern', 'Print')] : []), ...(look.trimWidth > 0 ? [of('trim', 'Trim')] : []),
        ...bandsOn(recipe).map((b) => of(b, BAND_WORDS[b])),
      ],
    }],
    cloths: [],
    // (a picture is chosen in the designer; one that is there can be put back)
    prints: PATTERNS.filter((p) => p !== 'image' || look.pattern?.image).map((id) => ({ id, name: PATTERN_NAMES[id] })),
    length: slider(recipe, 'length'), size: slider(recipe, 'fit'),
  };
}

/** @param {Uint8Array} bytes */
export async function choices(bytes) {
  const recipe = (await recipeOfItem(bytes))?.recipe;
  if (!recipe) throw new Error('This item doesn’t hold what it was made from.');
  return choicesOf(recipe);
}

let ready = null; // Spec read once
/**
 * set: { print, color: { id, hex }, length, size }, what is changed only; worn: the garments of this making she wears, the changed one among them.
 * → { items: [its next revision, then that of each one worn over it that has to clear it anew] }, none when nothing is different
 * @param {string} id
 * @param {{ print?: string, color?: { id: string, hex: string }, length?: number, size?: number }} set
 * @param {{ worn: { id: string, bytes: Uint8Array }[], spec: () => Promise<Uint8Array> }} o
 */
export async function change(id, set, { worn, spec }) {
  const v = await openVisit(worn, id), outfit = createOutfit(), ids = outfit.commands.open(v.file), g = ids[v.at], c = outfit.commands;
  if (set.print != null) c.setPattern(g, { type: set.print });
  if (set.color) { if (BANDS.includes(set.color.id)) c.setBandColour(g, set.color.id, set.color.hex); else c.setColour(g, set.color.id, set.color.hex); }
  if (set.length != null) c.setValue(g, 'length', set.length);
  if (set.size != null) c.setValue(g, 'fit', set.size);
  const of = Object.fromEntries(ids.map((x, i) => [x, v.kept[i]])), garments = outfit.state.garments.map((x) => ({ id: x.id, recipe: JSON.parse(JSON.stringify(x.recipe)) }));
  const changed = changesOf({ of }, garments).ids;
  if (!changed.length) return { items: [] };
  const bytes = await spec();
  if (ready?.bytes !== bytes) { const model = parseGlb(bytes); ready = { bytes, model, body: outfitBody(model) }; }
  const out = await exportItems(ready.model, garments, {
    body: ready.body, ids: changed, pictures: outfit.pictures(),
    refs: Object.fromEntries(changed.map((x) => [x, { id: of[x].id, created: of[x].created, revision: of[x].revision + 1 }])),
    keep: Object.fromEntries(changed.map((x) => { const { meta, type, slot } = of[x]; return [x, { meta, ...(type ? { type } : {}), ...(slot ? { slot } : {}) }]; })),
  });
  const items = [];
  for (const { id: x, item } of [...out].sort((a, b) => Number(b.id === g) - Number(a.id === g))) {
    // where it came from stays said: which of the ready-made ones it began as, or whose project
    item.manifest.origin = { ...(await readItem(worn[ids.indexOf(x)].bytes)).manifest.origin, ...item.manifest.origin };
    item.entries.set('thumbnail.png', drawItem(item.entries.get('model.glb'), viewOf(item.manifest))); item.manifest.thumbnail = 'thumbnail.png';
    items.push(await writeItem(item));
  }
  return { items };
}
