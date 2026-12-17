// The Tailor panel's one form table: every value a recipe can hold (vrmx-core FIELDS), in the groups the panel shows,
// with its name in the panel and how its number reads. A garment shows the rows its style uses (FAMILIES … fields), so
// no garment has a panel of its own. Where a value means something else for one family (headwear's length and fit),
// the row says so with `as`. A row with `when` is shown only while it has something to change (a collar's size, once
// the garment has a collar; a collar at all, while it has no hood: a hood has the neckline to itself). What hangs from
// a hem (a frill, a petticoat) reads in centimetres, as vrmx-core builds it. A row's choices can be named for this
// garment (`names`): on a jacket or a robe with an open front a flat collar has lapels and a round one is a shawl
// collar.
import { FIELDS, FAMILIES, opensFront } from '@vrmxa-core/outfit/index.js';

const pct = (v) => `${Math.round(v * 100)} %`;
const cm = (x) => `${x.toFixed(1)} cm`;
// a garment with its hood on builds no collar (vrmx-core makeGarment); `fields`: the values its style takes
const hooded = (v, fields) => fields.includes('hood') && !!v.hood && v.hood !== 'none';

// a skirt takes a slit while nothing else is asked of its hem and its cloth (vrmx-core makeGarment)
const slittable = (v) => !(v.pleats > 0) && !(v.swing > 0) && !(v.frill > 0) && !(v.petticoat > 0);

export const TAILOR_GROUPS = Object.freeze([
  { id: 'shape', name: 'Shape', open: true },
  { id: 'neck', name: 'Neckline', open: true },
  { id: 'cloth', name: 'Cloth', open: true },
  { id: 'hem', name: 'Hem', open: false },
  { id: 'sleeve', name: 'Sleeve', open: false },
]);

// a collar's choices on an open front, where it runs on down the front's edge (vrmx-core lapelsOf)
const LAPEL_NAMES = Object.freeze({ none: 'None', stand: 'Stand', flat: 'Lapels', round: 'Shawl' });

/** field → { group, name, show(value, recipe) → text, when(values, fields) → shown, names(recipe) → a choice's names here, as: { family or family/style: { name, show, group, means } } } */
export const TAILOR_ROWS = Object.freeze({
  length: { group: 'shape', name: 'Length', show: pct, as: {
    'headwear/beanie': { name: 'Depth', show: pct },
    'headwear/witchHat': { name: 'Brim', show: (v) => `${(0.2 + v * 0.2).toFixed(2)} m wide` },
    'headwear/headband': { name: 'Width', show: pct },
    socks: { name: 'Height', show: pct },
    footwear: { name: 'Height', show: pct },
    // a band's length is its width (vrmx-core ringSpan): a choker's 8 to 40 mm, never more than Spec's neck has
    // (35 mm); a belt's 15 to 90 mm; an arm's or a leg's a share of the limb
    'neckwear/choker': { name: 'Width', show: (v) => `${Math.round(Math.min(35, 8 + v * 32))} mm` },
    // a tie's reach from its knot, and a bow's width over all (vrmx-core outfit/neckwear.js)
    'neckwear/tie': { name: 'Length', show: (v) => `${Math.round(12 + v * 32)} cm` },
    'neckwear/bow': { name: 'Size', show: (v) => `${Math.round(7 + v * 13)} cm wide` },
    'wrap/waist': { name: 'Width', show: (v) => `${Math.round(15 + v * 75)} mm` },
    wrap: { name: 'Width', show: pct },
    // ears' height and a tail's length (vrmx-core outfit/pins.js)
    'headwear/catEars': { name: 'Height', show: (v) => `${(5.5 + v * 4.5).toFixed(1)} cm` },
    'headwear/rabbitEars': { name: 'Height', show: (v) => `${Math.round(10 + v * 10)} cm` },
    'tail/cat': { name: 'Length', show: (v) => `${Math.round(30 + v * 40)} cm` },
    'tail/fox': { name: 'Length', show: (v) => `${Math.round(25 + v * 25)} cm` },
    'tail/puff': { name: 'Size', show: pct },
    // a lens's width (vrmx-core outfit/pins.js glassesOf, on Spec)
    eyewear: { name: 'Lens', show: (v) => `${Math.round(48 + v * 17)} mm wide` },
    // underwear's or swimwear's top: its band's lower edge, from under the bust to the waist (vrmx-core levels.js)
    inner: { name: 'Band', show: pct },
  } },
  sleeve: { group: 'shape', name: 'Sleeve', show: (v) => (v <= 0.02 ? 'none' : pct(v)) },
  // how a top is worn with a skirt or trousers (vrmx-core `tuck`): tucked in, with the skirt built over it, or out,
  // built over them. The row shows what is built (rowsFor's `lies`): a top listed after trousers lies over them by
  // the outfit's order, and "Tucked in" is not offered there
  tuck: { group: 'shape', name: 'Worn' },
  // a top made to be worn over another top, a cardigan or a hooded top over a shirt (vrmx-core `overTop`, VRMX-A D49):
  // its item is written in layer 1 and is worn with a top of layer 0, built over it
  overTop: { group: 'shape', name: 'Over a top' },
  // how trousers or leggings are worn with the shoes or boots they come down to (vrmx-core `legTuck`, FITTING.md
  // §5.8 rule 9): by how loose each is, or over them. "Tucked in" is not offered (AB-D-0328): it could only be taken
  // where how loose each is tucks them in already. The row's first choice says which way that came out (rowsFor)
  legTuck: { group: 'shape', name: 'With footwear' },
  rise: { group: 'shape', name: 'Rise', show: pct, as: {
    'neckwear/choker': { name: 'Height', show: pct },
    'wrap/arm': { name: 'Place', show: pct },
    'wrap/leg': { name: 'Place', show: pct },
    tail: { name: 'Lift', show: pct },
    eyewear: { name: 'Sits', show: (v) => (Math.abs(v - 0.5) < 0.005 ? 'at the eyes' : `${Math.round(Math.abs(v - 0.5) * 16)} mm ${v > 0.5 ? 'higher' : 'lower'}`) },
  } },
  side: { group: 'shape', name: 'Side' },
  // underwear and swimwear (vrmx-core family `inner`): how high the cups come, how far down the cloth between them
  // does, and how high a bottom's leg openings reach at the side
  cover: { group: 'shape', name: 'Cover', show: pct },
  gore: { group: 'shape', name: 'Between the cups', show: (v) => (v < 0.02 ? 'one front' : pct(v)) },
  cut: { group: 'shape', name: 'Leg cut', show: pct },
  straps: { group: 'shape', name: 'Straps' },
  strapWidth: { group: 'shape', name: 'Strap width', show: (v) => `${Math.round(10 + v * 30)} mm` },
  flare: { group: 'shape', name: 'Flare', show: pct, as: {
    'headwear/catEars': { name: 'Apart', show: (v) => `${Math.round(22 + v * 20)}°` },
    'headwear/rabbitEars': { name: 'Apart', show: (v) => `${Math.round(8 + v * 16)}°` },
    tail: { name: 'Thickness', show: pct },
    eyewear: { name: 'Height', show: (v) => `${Math.round(60 + v * 40)} % of its width` },
    'neckwear/tie': { name: 'Width', show: (v) => `${Math.round(40 + v * 50)} mm` },
    'neckwear/bow': { name: 'Loops', show: pct },
  } },
  tails: { group: 'shape', name: 'Tails', show: (v) => (v > 0 ? `${Math.round(3 + v * 11)} cm` : 'none') },
  lens: { group: 'shape', name: 'Lenses' },
  sway: { group: 'shape', name: 'Sway', show: (v) => (Math.abs(v) < 0.005 ? 'none' : `${Math.round(Math.abs(v) * 100)} % ${v > 0 ? 'left' : 'right'}`) },
  pleats: { group: 'shape', name: 'Pleats', show: (v) => (v ? String(v) : 'none') },
  // knife pleats stand out across each pleat and fold back at a crease; soft is what a skirt made before has
  pleatShape: { group: 'shape', name: 'Pleat shape' },
  // a band round a skirt's top, 2 to 5 cm tall (vrmx-core sweepSkirt)
  waistband: { group: 'shape', name: 'Waistband', show: (v) => (v > 0 ? cm(2 + v * 3) : 'none') },
  // (a cardigan at 2 % or less is buttoned up: vrmx-core opensFront)
  open: { group: 'shape', name: 'Opening', show: pct, as: { 'top/cardigan': { name: 'Opening', show: (v) => (v <= 0.02 ? 'shut' : pct(v)), means: 'how wide the front opening is; at 2 % or less the front is shut, buttoned up' } } },
  // where a robe's skirt starts, its front opening widening toward the hem, and its flare going behind (vrmx-core
// robeTopY, sweepSkirt `vee`, `back`)
  drop: { group: 'shape', name: 'Skirt starts', show: (v) => (v <= 0.02 ? 'at the waist' : v >= 0.98 ? 'at the hip' : pct(v)) },
  vee: { group: 'shape', name: 'V opening', show: (v) => (v <= 0.02 ? 'straight' : pct(v)) },
  backFlare: { group: 'shape', name: 'Flare behind', show: (v) => (v <= 0.02 ? 'even' : pct(v)) },
  neckline: { group: 'neck', name: 'Neckline' },
  neckDepth: { group: 'neck', name: 'Depth', show: pct },
  collar: { group: 'neck', name: 'Collar', when: (v, fields) => !hooded(v, fields), names: (recipe) => (opensFront(recipe.family, recipe.values) ? LAPEL_NAMES : null) },
  collarSize: { group: 'neck', name: 'Collar size', show: pct, when: (v, fields) => !hooded(v, fields) && !!v.collar && v.collar !== 'none' },
  hood: { group: 'neck', name: 'Hood' },
  hoodSize: { group: 'neck', name: 'Hood size', show: pct, when: hooded },
  fit: { group: 'cloth', name: 'Fit', show: pct, as: {
    'headwear/witchHat': { name: 'Crown', show: (v) => `${(0.3 + v * 0.16).toFixed(2)} m tall` },
    // how far glasses stand off the face they are made on (vrmx-core outfit/pins.js glassesOf)
    eyewear: { name: 'Off the face', group: 'shape', show: (v) => `${Math.round(3 + v * 12)} mm` },
  } },
  thickness: { group: 'cloth', name: 'Thickness', show: pct, as: {
    // (a pinned piece is not cloth: its rows are all its shape)
    'headwear/catEars': { name: 'Depth', group: 'shape', show: pct },
    'headwear/rabbitEars': { name: 'Depth', group: 'shape', show: pct },
    eyewear: { name: 'Rim', group: 'shape', show: (v) => `${(2 + v * 2.8).toFixed(1)} mm` },
  } },
  ruffle: { group: 'cloth', name: 'Ruffle', show: pct },
  // (any value above none gives the item bones of its own; the number is how soft their springs are. A tail is not
  // cloth: its Swing is with its other rows)
  swing: { group: 'cloth', name: 'Swing', show: (v) => (v > 0 ? pct(v) : 'none'), as: {
    tail: { group: 'shape', means: 'how freely the tail swings. Above none it bends along one chain of its own bones, rooted on the hips, and is exported as a worn accessory instead of a piece pinned to the hips; the number is how soft its springs are. None is the rigid tail' },
  } },
  frill: { group: 'hem', name: 'Frill', show: (v) => (v > 0 ? cm(2 + v * 6) : 'none') },
  petticoat: { group: 'hem', name: 'Petticoat', show: (v) => (v > 0 ? cm(1.5 + v * 4.5) : 'none') },
  // a skirt's slit (vrmx-core sweepSkirt). The builder cuts none in a skirt with pleats, with cloth that swings, or
  // with a frill or a petticoat, so the row is shown only while a slit would be built; its height, once it has one
  slit: { group: 'hem', name: 'Slit', when: slittable },
  slitSize: { group: 'hem', name: 'Slit height', show: pct, when: (v) => slittable(v) && !!v.slit && v.slit !== 'none' },
  puff: { group: 'sleeve', name: 'Puff', show: pct },
  bell: { group: 'sleeve', name: 'Bell', show: pct },
  cuff: { group: 'sleeve', name: 'Cuffs' },
  cuffSize: { group: 'sleeve', name: 'Cuff size', show: pct, when: (v) => !!v.cuff && v.cuff !== 'none' },
});

export const NECKLINE_NAMES = Object.freeze({ crew: 'Crew', v: 'V', scoop: 'Scoop', boat: 'Boat', turtle: 'Turtle' });
/** A choice's name in the panel, by field: a neckline, a collar, a hood, cuffs. */
export const CHOICE_NAMES = Object.freeze({
  neckline: NECKLINE_NAMES,
  collar: Object.freeze({ none: 'None', stand: 'Stand', flat: 'Flat', round: 'Round' }),
  hood: Object.freeze({ none: 'None', down: 'Down' }),
  cuff: Object.freeze({ none: 'None', band: 'Band', turned: 'Turned back' }),
  side: Object.freeze({ both: 'Both', left: 'Left', right: 'Right' }),
  pleatShape: Object.freeze({ soft: 'Soft', knife: 'Knife' }),
  lens: Object.freeze({ none: 'None', solid: 'Solid' }),
  slit: Object.freeze({ none: 'None', back: 'Back', left: 'Left side', right: 'Right side', sides: 'Both sides' }),
  tuck: Object.freeze({ in: 'Tucked in', out: 'Worn out' }),
  overTop: Object.freeze({ no: 'No', yes: 'Yes, over the other top' }),
  legTuck: Object.freeze({ auto: 'By how loose each is', out: 'Over them' }),
  straps: Object.freeze({ over: 'Over the shoulders', halter: 'Halter, round the neck' }),
});

/** Why a top that lies over trousers by the outfit's order cannot be tucked in where it is (`name`: what it lies over). */
export const tuckedReason = (name) => `it lies over the ${name} by the outfit's order: move it above them in the Outfit panel to tuck it in`;

/** The rows a recipe shows, in the table's order, each with its field, its FIELDS entry, its name for this garment and
 * whether a number typed into it is a percentage. `lies`: how a top lies in its outfit (the document's liesOf: vrmx-core
 * tuckOf with the name of what it lies over); its Worn row then shows that (`shown`), and where the order alone puts
 * it over trousers, which choice cannot be made and why (`off`: { value: reason }). */
export function rowsFor(recipe, lies = null) {
  const fields = FAMILIES[recipe.family]?.styles[recipe.style]?.fields || [];
  const values = recipe.values || {};
  return Object.keys(TAILOR_ROWS).filter((f) => fields.includes(f) && (!TAILOR_ROWS[f].when || TAILOR_ROWS[f].when(values, fields))).map((field) => {
    const row = TAILOR_ROWS[field];
    const as = row.as?.[`${recipe.family}/${recipe.style}`] || row.as?.[recipe.family] || null;
    const names = row.names?.(recipe) || CHOICE_NAMES[field];
    const def = FIELDS[field], show = as?.show || row.show || (names ? (v) => names[v] || String(v) : String);
    // (a row of 0…1 that shows its top as a percentage is typed as one, also where it shows a word: "none" at 0)
    const percent = def.type === 'number' && def.max <= 1 && /%\s*$/.test(String(show(def.max)));
    const out = { field, def, group: as?.group || row.group, name: as?.name || row.name, show, percent, means: as?.means || def.means, names: names || null };
    if (field === 'legTuck') {
      // two choices: as loose as each is (the recipe with no word, or 'in' from an earlier version, drawn the same) or
      // over the footwear; the first is named by what it builds where footwear is worn
      out.values = ['auto', 'out'];
      out.shown = values.legTuck === 'out' ? 'out' : 'auto';
      if (lies?.legs && out.shown === 'auto') out.names = { ...out.names, auto: `${lies.lies === 'in' ? 'Tucked into' : 'Over'} the ${lies.name}, by how loose each is` };
      if (values.legTuck === 'in') out.note = 'Set to tucked in by an earlier version: worn by how loose each is.';
    }
    if (field === 'tuck' && lies && !lies.legs) {
      out.shown = lies.lies;
      if (lies.by === 'order') { out.off = { in: tuckedReason(lies.name) }; out.note = `It lies over the ${lies.name} by the outfit's order. Move it above them in the Outfit panel to tuck it in.`; }
    }
    return out;
  });
}

/** The groups a recipe shows, each with its rows; groups with none are left out. */
export function groupsFor(recipe, lies = null) {
  const rows = rowsFor(recipe, lies);
  return TAILOR_GROUPS.map((g) => ({ ...g, rows: rows.filter((r) => r.group === g.id) })).filter((g) => g.rows.length);
}

export const STYLE_NAMES = Object.freeze({
  regular: 'Regular', straps: 'Straps', loose: 'Loose', cardigan: 'Cardigan', jacket: 'Jacket', robe: 'Robe', basic: 'Basic', trousers: 'Trousers',
  leggings: 'Leggings', shoe: 'Shoe', boot: 'Boot', beanie: 'Beanie', witchHat: 'Witch hat', headband: 'Headband',
  catEars: 'Cat ears', rabbitEars: 'Rabbit ears', cat: 'Cat', fox: 'Fox', puff: 'Puff', round: 'Round', square: 'Square',
  choker: 'Choker', tie: 'Tie', bow: 'Bow', arm: 'Arm', leg: 'Leg', waist: 'Waist',
  top: 'Top', bandeau: 'Bandeau', brief: 'Bottom', suit: 'One piece',
});

/** A family's styles as the Style choice shows them. */
export function stylesOf(family) {
  return Object.keys(FAMILIES[family]?.styles || {}).map((id) => ({ id, name: STYLE_NAMES[id] || id }));
}
