// The Tailor panel's one form table: every value a recipe can hold (vrmx-core FIELDS), in the groups the panel shows,
// with its name in the panel and how its number reads. A garment shows the rows its style uses (FAMILIES … fields), so
// no garment has a panel of its own. Where a value means something else for one family (headwear's length and fit),
// the row says so with `as`.
import { FIELDS, FAMILIES } from '@vrmxa-core/outfit/index.js';

const pct = (v) => `${Math.round(v * 100)} %`;

export const TAILOR_GROUPS = Object.freeze([
  { id: 'shape', name: 'Shape', open: true },
  { id: 'neck', name: 'Neckline', open: true },
  { id: 'cloth', name: 'Cloth', open: true },
  { id: 'sleeve', name: 'Sleeve', open: false },
]);

/** field → { group, name, show(value, recipe) → text, as: { family or family/style: { name, show } } } */
export const TAILOR_ROWS = Object.freeze({
  length: { group: 'shape', name: 'Length', show: pct, as: {
    'headwear/beanie': { name: 'Depth', show: pct },
    'headwear/witchHat': { name: 'Brim', show: (v) => `${(0.2 + v * 0.2).toFixed(2)} m wide` },
    'headwear/headband': { name: 'Width', show: pct },
    socks: { name: 'Height', show: pct },
    footwear: { name: 'Height', show: pct },
  } },
  sleeve: { group: 'shape', name: 'Sleeve', show: (v) => (v <= 0.02 ? 'none' : pct(v)) },
  rise: { group: 'shape', name: 'Rise', show: pct },
  flare: { group: 'shape', name: 'Flare', show: pct },
  pleats: { group: 'shape', name: 'Pleats', show: (v) => (v ? String(v) : 'none') },
  open: { group: 'shape', name: 'Opening', show: pct },
  neckline: { group: 'neck', name: 'Neckline' },
  neckDepth: { group: 'neck', name: 'Depth', show: pct },
  fit: { group: 'cloth', name: 'Fit', show: pct, as: {
    'headwear/witchHat': { name: 'Crown', show: (v) => `${(0.3 + v * 0.16).toFixed(2)} m tall` },
  } },
  thickness: { group: 'cloth', name: 'Thickness', show: pct },
  ruffle: { group: 'cloth', name: 'Ruffle', show: pct },
  puff: { group: 'sleeve', name: 'Puff', show: pct },
  bell: { group: 'sleeve', name: 'Bell', show: pct },
});

export const NECKLINE_NAMES = Object.freeze({ crew: 'Crew', v: 'V', scoop: 'Scoop', boat: 'Boat', turtle: 'Turtle' });

/** The rows a recipe shows, in the table's order, each with its field, its FIELDS entry and its name for this garment. */
export function rowsFor(recipe) {
  const fields = FAMILIES[recipe.family]?.styles[recipe.style]?.fields || [];
  return Object.keys(TAILOR_ROWS).filter((f) => fields.includes(f)).map((field) => {
    const row = TAILOR_ROWS[field];
    const as = row.as?.[`${recipe.family}/${recipe.style}`] || row.as?.[recipe.family] || null;
    return { field, def: FIELDS[field], group: row.group, name: as?.name || row.name, show: as?.show || row.show || String, means: FIELDS[field].means };
  });
}

/** The groups a recipe shows, each with its rows; groups with none are left out. */
export function groupsFor(recipe) {
  const rows = rowsFor(recipe);
  return TAILOR_GROUPS.map((g) => ({ ...g, rows: rows.filter((r) => r.group === g.id) })).filter((g) => g.rows.length);
}

export const STYLE_NAMES = Object.freeze({
  regular: 'Regular', straps: 'Straps', loose: 'Loose', jacket: 'Jacket', robe: 'Robe', basic: 'Basic', trousers: 'Trousers',
  leggings: 'Leggings', shoe: 'Shoe', boot: 'Boot', beanie: 'Beanie', witchHat: 'Witch hat', headband: 'Headband',
});

/** A family's styles as the Style choice shows them. */
export function stylesOf(family) {
  return Object.keys(FAMILIES[family]?.styles || {}).map((id) => ({ id, name: STYLE_NAMES[id] || id }));
}
