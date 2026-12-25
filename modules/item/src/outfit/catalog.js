// The Item Designer's controls as commands, for an agent (vrmx-studio Docs/plans/OUTFIT-PLAN.md §3.5, the Mac app's
// item.commands / item.execute): the rows in the pixel engine's command shape, as the hair designer's catalog lists
// its own (vrmx-studio App/VRMXStudio/Stage/HairCatalog.swift: id, label, menu, kind, params, schema, enabled,
// available, value, display, step, disabledReason), built here because the page knows the fields, their ranges and
// their names. Running one goes through the outfit's commands, which the panels run too.
//
// Params are always an object of named fields: a setting takes { value }, an action { }. The garment rows are those
// of the selected garment: select first (garment.select), then list again. Values are the recipe's: lengths, fits and
// the rest from 0 to 1, as the Tailor panel's sliders keep them; `display` is the panel's reading of it.
//
//   catalogRows(ctx) → [row]
//   runCatalog(id, params, ctx) → { ran: true, value? } or { ran: false, why } (a promise of it where a picture is
//                                  decoded first: garment.picture, addPicture, changePicture, paint)
//   ctx: { outfit (createOutfit's), menus (the menu bar as data), view, views, viewNames, motion, motions, motionNames,
//          motionHelp (the stage's motions, src/outfit/motion.js), panel, panels,
//          exportForm ({ author, licence }, the Export panel's), licences (their URLs),
//          act: { setView(v), setMotion(name), showPanel(id), runMenu(id), newOutfit({ name, presets }),
//                 setPicture(garmentId, base64) → a promise of the picture's id, addPicture, changePicture, openSheet
//                 (./work.js, with base64), saveSheet() (the selected garment's, as the panel's button) } }
import { FAMILIES, FIELDS, PRESETS, PRESET_IDS, BELT_WIDTH, LACE_WIDTH, STRIPES_MAX, CUFF_BUTTONS_MAX, BORDERS, BORDER_WIDTH, PICTURE_REPEAT, closureOf, STITCHES, STITCH_LENGTH, PLACED_MAX, PLACED_WIDTH, PAINT_MAX } from '@vrmxa-core/outfit/index.js';
import { rowsFor, stylesOf, STYLE_NAMES, TAILOR_GROUPS } from './tailor.js';
import { PATTERNS, PATTERN_SCALE, TRIM_MAX, BANDS, edgesFor, laceEdgesFor, borderEdgesFor, closuresFor, takes, bandsOn, stitchEdgesFor, seamsFor, threadFor } from './doc.js';
import { SIDES } from './spots.js';
import { sideOf } from './work.js';

const COLOURS = ['base', 'pattern', 'trim', 'lining'];
const SHADINGS = ['toon', 'soft'];
const BAND_ROWS = {
  collar: { own: 'Collar in its own colour', colour: 'Collar colour', off: 'the collar is in the cloth\'s colour', help: 'off, the collar is the garment\'s cloth, pattern and all' },
  cuff: { own: 'Cuffs in their own colour', colour: 'Cuff colour', off: 'the cuffs are in the cloth\'s colour', help: 'off, the cuffs are the garment\'s cloth, pattern and all' },
  hood: { own: 'Hood in its own colour', colour: 'Hood colour', off: 'the hood is in the cloth\'s colour', help: 'off, the hood is the garment\'s cloth, pattern and all' },
  frill: { own: 'Frill in its own colour', colour: 'Frill colour', off: 'the frill is in the cloth\'s colour', help: 'off, the frill is the garment\'s cloth, pattern and all' },
  petticoat: { own: 'Petticoat in its own colour', colour: 'Petticoat colour', off: 'the petticoat is in the cloth\'s colour', help: 'off, the petticoat is the garment\'s cloth, pattern and all' },
};
// 'garment.collarOwn' → ['collar', 'Own']
const bandRow = (id) => { const m = /^garment\.([a-z]+)(Own|Colour)$/.exec(id); return m && BANDS.includes(m[1]) ? m : null; };
/**
 * Families this designer makes no new ones of: glasses are the one hard thing among the clothes, and VRMX Studio's 3D Builder
 * makes them. Those there are open, change and export as before, and the wardrobe still puts its own on.
 */
export const NOT_OFFERED = new Set(['eyewear']);
const ADDABLE = [...PRESET_IDS.filter((p) => !NOT_OFFERED.has(PRESETS[p].family)), ...Object.keys(FAMILIES).filter((f) => !NOT_OFFERED.has(f))];
/** A picture given to garment.picture: base64 of a picture file, of this many characters at most (about 6 MB). */
export const PICTURE_BASE64_MAX = 8_000_000;

const object = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false });
const valued = (s) => object({ value: s }, ['value']);
const n = (d) => String(d);
const TYPE = {
  none: () => ({ params: '{}', schema: object({}, []) }),
  number: (lo, hi) => ({ params: `{"value":${n(lo)}..${n(hi)}}`, schema: valued({ type: 'number', minimum: lo, maximum: hi }) }),
  integer: (lo, hi) => ({ params: `{"value":${n(lo)}..${n(hi)}}`, schema: valued({ type: 'integer', minimum: lo, maximum: hi }) }),
  choice: (list) => ({ params: `{"value":${list.map((v) => JSON.stringify(v)).join('|')}}`, schema: valued({ type: 'string', enum: list }) }),
  colour: () => ({ params: '{"value":"#rrggbb"}', schema: valued({ type: 'string', pattern: '^#[0-9a-fA-F]{6}$' }) }),
  text: (max) => ({ params: '{"value":string}', schema: valued({ type: 'string', maxLength: max }) }),
  bool: () => ({ params: '{"value":true|false}', schema: valued({ type: 'boolean' }) }),
  list: (of) => ({ params: `{"value":[${of.map((v) => JSON.stringify(v)).join('|')},…]}`, schema: valued({ type: 'array', items: { type: 'string', enum: of } }) }),
};

/** Every command an agent can run now, with its value. */
export function catalogRows(ctx) {
  const { outfit } = ctx;
  const s = outfit.state;
  const rows = [];
  const add = (r) => {
    const row = { menu: [], kind: 'setting', available: true, ...r, enabled: !r.disabledReason };
    if (row.disabledReason == null) delete row.disabledReason;
    if (row.value === undefined) delete row.value;
    rows.push(row);
  };
  const busy = ctx.busy ? `the designer is busy: ${ctx.busy}` : null;

  // the outfit
  add({ id: 'outfit.name', label: 'Outfit name', menu: ['Outfit'], ...TYPE.text(80), value: s.name });
  add({ id: 'outfit.add', label: 'Add a garment', menu: ['Outfit'], kind: 'instant', ...TYPE.choice(ADDABLE),
    help: 'a preset (tshirt, robe …) or a family (top, dress …); the new garment is selected' });
  add({ id: 'outfit.new', label: 'New outfit', menu: ['File'], kind: 'instant',
    params: '{"presets":[preset|family,…]?,"name":string?,"discard":bool?}',
    schema: object({ presets: { type: 'array', items: { type: 'string', enum: ADDABLE } }, name: { type: 'string', maxLength: 80 }, discard: { type: 'boolean' } }, []),
    help: 'replaces the outfit; refused while it has unsaved changes, unless discard is true' });
  const ids = s.garments.map((g) => g.id);
  add({ id: 'garment.select', label: 'Select a garment', menu: ['Outfit'], ...TYPE.choice(ids), value: s.selected ?? undefined,
    display: s.garments.map((g) => `${g.id}: ${outfit.labelOf(g)}`).join(', ') || 'none',
    disabledReason: ids.length ? null : 'the outfit has no garments' });

  // the selected garment
  const g = s.garments.find((x) => x.id === s.selected);
  if (g) {
    const r = g.recipe;
    const at = ids.indexOf(g.id);
    const who = outfit.labelOf(g);
    add({ id: 'garment.name', label: `Name (${who})`, menu: ['Outfit'], ...TYPE.text(80), value: r.name || who });
    add({ id: 'garment.moveUp', label: `Move ${who} up`, menu: ['Outfit'], kind: 'instant', ...TYPE.none(), disabledReason: at > 0 ? null : 'it is first' });
    add({ id: 'garment.moveDown', label: `Move ${who} down`, menu: ['Outfit'], kind: 'instant', ...TYPE.none(), disabledReason: at < ids.length - 1 ? null : 'it is last' });
    add({ id: 'garment.remove', label: `Take off ${who}`, menu: ['Outfit'], kind: 'instant', ...TYPE.none() });
    add({ id: 'garment.style', label: 'Style', menu: ['Tailor'], ...TYPE.choice(stylesOf(r.family).map((x) => x.id)), value: r.style, display: STYLE_NAMES[r.style] || r.style });
    for (const row of rowsFor(r, outfit.liesOf(g.id))) {
      const d = row.def;
      // (a top's Worn row shows how it lies, which the outfit's order can decide; a choice that cannot be made here is
      // not among its values, and the help says why)
      const value = row.shown ?? r.values?.[row.field] ?? d.default;
      const type = d.type === 'enum' ? TYPE.choice(d.values.filter((x) => !row.off?.[x])) : d.type === 'integer' ? TYPE.integer(d.min, d.max) : TYPE.number(d.min, d.max);
      const group = TAILOR_GROUPS.find((x) => x.id === row.group)?.name || row.group;
      const entry = { id: `garment.${row.field}`, label: row.name, menu: ['Tailor', group], ...type, value, display: String(row.show(value)), help: row.off ? `${row.means}. ${Object.entries(row.off).map(([k, why]) => `${row.names?.[k] || k} is not offered: ${why}`).join('. ')}` : row.means };
      if (d.step) entry.step = d.step;
      add(entry);
    }
    const look = r.look || {};
    const COLOUR_HELP = {
      base: 'the cloth\'s colour',
      pattern: 'the pattern\'s second colour, over the base (with a pattern)',
      trim: 'the band along the hems, cuffs and openings (with a trim width)',
      lining: 'the inside of the cloth (with the lining on)',
    };
    for (const key of COLOURS) {
      if (key === 'lining' && !look.colors?.lining) continue;
      add({ id: `garment.colour.${key}`, label: `${key[0].toUpperCase()}${key.slice(1)} colour`, menu: ['Look'], ...TYPE.colour(),
        value: look.colors?.[key] ?? undefined, help: COLOUR_HELP[key] });
    }
    // a collar's, the cuffs', a hood's, a frill's and a petticoat's own colour, while the garment has them
    for (const band of bandsOn(r)) {
      const t = BAND_ROWS[band], own = look.colors?.[band] ?? null;
      add({ id: `garment.${band}Own`, label: t.own, menu: ['Look'], ...TYPE.bool(), value: !!own, help: t.help });
      add({ id: `garment.${band}Colour`, label: t.colour, menu: ['Look'], ...TYPE.colour(), value: own ?? undefined, disabledReason: own ? null : t.off });
    }
    add({ id: 'garment.trimWidth', label: 'Trim width', menu: ['Look'], ...TYPE.number(0, TRIM_MAX), step: 0.001, value: look.trimWidth ?? 0,
      display: `${Math.round((look.trimWidth ?? 0) * 1000)} mm`, help: 'metres in from each hem the trim colour reaches; 0 for none' });
    // (a picture pattern, `image`, is chosen by giving its picture: garment.picture; `image` here takes up the one the
    // garment had before)
    const pictured = look.pattern?.type === 'image', scale = look.pattern?.scale ?? 1;
    const hasPicture = !!(look.pattern?.image && s.pictures?.[look.pattern.image]);
    add({ id: 'garment.pattern', label: 'Pattern', menu: ['Look'], ...TYPE.choice(PATTERNS.filter((p) => p !== 'image' || hasPicture)), value: look.pattern?.type || 'none',
      help: 'drawn in the pattern colour over the base, baked into the item\'s texture; image is the garment\'s picture (garment.picture gives one)' });
    add({ id: 'garment.picture', label: 'Pattern picture', menu: ['Look'], params: '{"value":base64 of a PNG or JPEG file}',
      schema: valued({ type: 'string', maxLength: PICTURE_BASE64_MAX }), value: pictured && hasPicture ? look.pattern.image : undefined,
      display: pictured ? (hasPicture ? `picture ${look.pattern.image}` : 'missing: give it again') : 'none',
      help: `a picture repeated across the cloth as its pattern, ${Math.round(PICTURE_REPEAT * 100)} cm across at pattern scale 1; kept at 256 pixels a side at most, and its clear places show the base colour. The value read back is the kept picture's id` });
    add({ id: 'garment.patternScale', label: 'Pattern scale', menu: ['Look'], ...TYPE.number(PATTERN_SCALE.min, PATTERN_SCALE.max), step: 0.05,
      value: scale, display: pictured ? `${Math.round((PICTURE_REPEAT * 1000) / scale)} mm a repeat` : `${scale.toFixed(2)}×`,
      help: 'how often the pattern repeats: 2 is half its usual size on cloth, 0.5 twice',
      disabledReason: (look.pattern?.type || 'none') === 'none' ? 'the garment has no pattern' : null });
    // rows of thread, pictures put on one place of the cloth, and paint
    const stitch = look.stitch || null, sewn = !!stitch && (stitch.edges !== 'none' || stitch.seams !== 'none'), unsewn = sewn ? null : 'the garment has no stitches';
    const sewable = stitchEdgesFor(r).length > 0, seamed = seamsFor(r);
    if (sewable) add({ id: 'garment.stitchEdges', label: 'Stitches: hems and edges', menu: ['Look', 'Stitching'], ...TYPE.choice([...STITCHES]), value: stitch?.edges ?? 'none', help: 'rows of thread, painted along the garment\'s hems and other free edges' });
    if (seamed) add({ id: 'garment.stitchSeams', label: 'Stitches: seams', menu: ['Look', 'Stitching'], ...TYPE.choice([...STITCHES]), value: stitch?.seams ?? 'none', help: 'rows of thread beside its side, shoulder, arm and leg seams' });
    if (sewable || seamed) {
      add({ id: 'garment.stitchLength', label: 'Stitch length', menu: ['Look', 'Stitching'], ...TYPE.number(STITCH_LENGTH.min, STITCH_LENGTH.max), step: 0.0005, value: stitch?.length ?? STITCH_LENGTH.default,
        display: `${((stitch?.length ?? STITCH_LENGTH.default) * 1000).toFixed(1)} mm`, help: 'metres', disabledReason: unsewn });
      add({ id: 'garment.stitchColour', label: 'Thread colour', menu: ['Look', 'Stitching'], ...TYPE.colour(), value: stitch?.color ?? threadFor(r), help: 'until one is chosen it suits the cloth', disabledReason: unsewn });
    }
    const placed = look.placed || [], on = placed.map((p, i) => `${i}: ${sideOf(p).name}, ${Math.round(p.width * 100)} cm wide`).join('; ');
    const SPOT = { side: { type: 'string', enum: [...SIDES] }, width: { type: 'number', minimum: PLACED_WIDTH.min, maximum: PLACED_WIDTH.max }, turn: { type: 'number', minimum: -180, maximum: 180 } };
    const SPOT_PARAMS = `"side":${SIDES.map((v) => `"${v}"`).join('|')}?,"width":${PLACED_WIDTH.min}..${PLACED_WIDTH.max}?,"turn":-180..180?`;
    add({ id: 'garment.addPicture', label: 'Put a picture on', menu: ['Look', 'Pictures'], kind: 'instant', params: `{"value":base64 of a PNG or JPEG file,${SPOT_PARAMS}}`,
      schema: object({ value: { type: 'string', maxLength: PICTURE_BASE64_MAX }, ...SPOT }, ['value']), display: on || 'none',
      help: 'a logo, a print or a badge on one place of the cloth, over what is there; clear parts of a PNG stay clear. side: the middle of the front (as given), the back, or the wearer\'s left or right; width in metres (0.16 as given); turn in degrees. It answers the picture\'s number',
      disabledReason: placed.length < PLACED_MAX ? null : `a garment has ${PLACED_MAX} pictures at most` });
    if (placed.length) {
      const INDEX = { type: 'integer', minimum: 0, maximum: placed.length - 1 };
      add({ id: 'garment.changePicture', label: 'Move or change a picture', menu: ['Look', 'Pictures'], kind: 'instant', params: `{"index":0..${placed.length - 1},${SPOT_PARAMS},"across":metres?,"up":metres?,"value":base64 of another picture?}`,
        schema: object({ index: INDEX, ...SPOT, across: { type: 'number', minimum: -1, maximum: 1 }, up: { type: 'number', minimum: -1, maximum: 1 }, value: { type: 'string', maxLength: PICTURE_BASE64_MAX } }, ['index']), display: on,
        help: 'one of the pictures on the garment, by its number: to another side, a step over the cloth (across: metres to the right as you look at it; up), its width, its turn, or another picture in its place' });
      add({ id: 'garment.removePicture', label: 'Take a picture off', menu: ['Look', 'Pictures'], kind: 'instant', params: `{"index":0..${placed.length - 1}}`, schema: object({ index: INDEX }, ['index']), display: on });
    }
    add({ id: 'garment.saveSheet', label: 'Save the sheet to paint on…', menu: ['Look', 'Paint'], kind: 'dialog', ...TYPE.none(), help: `every part of the garment flat on one clear PNG, ${PAINT_MAX.sheet} pixels a side, with what is painted so far; paint inside the lines and give it back with garment.paint` });
    if (ctx.act?.paintDetails) add({ id: 'garment.paintDetails', label: 'Paint details in the Pixel Editor', menu: ['Look', 'Paint'], kind: 'instant', ...TYPE.none(), help: 'the garment\'s sheet as a picture of its own in the Pixel Editor; the garment wears what is painted there as it is painted' });
    add({ id: 'garment.paint', label: 'Open a painted sheet', menu: ['Look', 'Paint'], kind: 'instant', params: '{"value":base64 of the painted PNG}', schema: valued({ type: 'string', maxLength: PICTURE_BASE64_MAX }),
      display: look.paint ? `painted: ${Object.keys(look.paint).join(', ')}` : 'not painted', help: 'the sheet garment.saveSheet saved, painted, still square and with its clear ground; it takes the place of what was painted' });
    add({ id: 'garment.paintOff', label: 'Take the paint off', menu: ['Look', 'Paint'], kind: 'instant', ...TYPE.none(), disabledReason: look.paint ? null : 'the garment is not painted' });
    // trim on some edges only, stripes along edges, and the painted details the family takes
    const edges = edgesFor(r);
    add({ id: 'garment.trimAt', label: 'Trim edges', menu: ['Look'], ...TYPE.list(edges), value: Array.isArray(look.trimAt) ? edges.filter((e) => look.trimAt.includes(e)) : [...edges],
      help: 'the edges that take the trim band; all of them is the usual' });
    const stripes = look.stripes || null;
    add({ id: 'garment.stripes', label: 'Stripes', menu: ['Look'], ...TYPE.integer(0, STRIPES_MAX), value: stripes?.count ?? 0, help: 'lines along the edges Stripe edges names; 0 for none' });
    add({ id: 'garment.stripesColour', label: 'Stripe colour', menu: ['Look'], ...TYPE.colour(), value: stripes?.color ?? undefined, disabledReason: stripes ? null : 'the garment has no stripes' });
    add({ id: 'garment.stripesAt', label: 'Stripe edges', menu: ['Look'], ...TYPE.list(edges), value: stripes ? [...stripes.at] : undefined, disabledReason: stripes ? null : 'the garment has no stripes' });
    // a lace edge, on the garments with an edge that takes one
    const laceEdges = laceEdgesFor(r);
    if (laceEdges.length) {
      const lace = look.lace || null, off = lace ? null : 'the garment has no lace';
      add({ id: 'garment.lace', label: 'Lace', menu: ['Look'], ...TYPE.bool(), value: !!lace, help: 'a lace edge, painted with its holes cut out, along the edges Lace edges names' });
      add({ id: 'garment.laceColour', label: 'Lace colour', menu: ['Look'], ...TYPE.colour(), value: lace?.color ?? undefined, disabledReason: off });
      add({ id: 'garment.laceWidth', label: 'Lace width', menu: ['Look'], ...TYPE.number(LACE_WIDTH.min, LACE_WIDTH.max), step: 0.001, value: lace?.width ?? undefined,
        display: lace ? `${Math.round(lace.width * 1000)} mm` : undefined, help: 'metres', disabledReason: off });
      add({ id: 'garment.laceAt', label: 'Lace edges', menu: ['Look'], ...TYPE.list(laceEdges), value: lace ? laceEdges.filter((e) => lace.at.includes(e)) : undefined,
        help: 'the edges the lace follows; at a hem with a petticoat it is on the petticoat', disabledReason: off });
    }
    const borderEdges = borderEdgesFor(r);
    if (borderEdges.length) {
      const border = look.border || null, off = border ? null : 'the garment has no border';
      add({ id: 'garment.border', label: 'Border', menu: ['Look'], ...TYPE.bool(), value: !!border, help: 'an ornamental border, painted: a motif repeated along the edges Border edges names, in from any lace, trim and stripes there' });
      add({ id: 'garment.borderMotif', label: 'Border motif', menu: ['Look'], ...TYPE.choice([...BORDERS]), value: border?.motif ?? undefined, disabledReason: off });
      add({ id: 'garment.borderColour', label: 'Border colour', menu: ['Look'], ...TYPE.colour(), value: border?.color ?? undefined, disabledReason: off });
      add({ id: 'garment.borderWidth', label: 'Border width', menu: ['Look'], ...TYPE.number(BORDER_WIDTH.min, BORDER_WIDTH.max), step: 0.001, value: border?.width ?? undefined,
        display: border ? `${Math.round(border.width * 1000)} mm` : undefined, help: 'metres: the motif\'s height. On a cuff, a collar or a frill it is as wide as that part has room for', disabledReason: off });
      add({ id: 'garment.borderAt', label: 'Border edges', menu: ['Look'], ...TYPE.list(borderEdges), value: border ? borderEdges.filter((e) => border.at.includes(e)) : undefined,
        help: 'the edges the border follows; at a hem with a frill it is on the frill', disabledReason: off });
    }
    if (takes(r, 'closure')) {
      // (a boot is offered lacing alone, a front every kind)
      const closure = closureOf(look), kinds = closuresFor(r), boot = r.family === 'footwear';
      add({ id: 'garment.closure', label: boot ? 'Lacing' : 'Closure', menu: ['Look', 'Details'], ...TYPE.choice(['none', ...kinds]), value: closure && kinds.includes(closure.type) ? closure.type : 'none',
        help: boot ? 'lacing painted up the front of each shaft: eyelets and a lace crossing between them'
          : 'how the front closes, painted: a button strip, two rows of buttons, a zip, lacing or braid (bars of cord with a button at each end); along the edge of an open front' });
      add({ id: 'garment.closureColour', label: boot ? 'Lacing colour' : 'Closure colour', menu: ['Look', 'Details'], ...TYPE.colour(), value: closure?.color ?? undefined, disabledReason: closure ? null : 'the garment has no closure' });
    }
    if (takes(r, 'cuffButtons')) {
      const buttons = look.cuffButtons || null;
      add({ id: 'garment.cuffButtons', label: 'Cuff buttons', menu: ['Look', 'Details'], ...TYPE.integer(0, CUFF_BUTTONS_MAX), value: buttons?.count ?? 0,
        help: 'painted buttons at each sleeve\'s end, in a row up the arm; on a cuff, in the middle of it. 0 is none' });
      add({ id: 'garment.cuffButtonsColour', label: 'Cuff button colour', menu: ['Look', 'Details'], ...TYPE.colour(), value: buttons?.color ?? undefined, disabledReason: buttons ? null : 'the garment has no cuff buttons' });
    }
    if (takes(r, 'belt')) {
      const belt = look.belt || null, off = belt ? null : 'the garment has no belt';
      add({ id: 'garment.belt', label: 'Belt', menu: ['Look', 'Details'], ...TYPE.bool(), value: !!belt, help: 'a painted belt at the waist' });
      add({ id: 'garment.beltColour', label: 'Belt colour', menu: ['Look', 'Details'], ...TYPE.colour(), value: belt?.color ?? undefined, disabledReason: off });
      add({ id: 'garment.beltWidth', label: 'Belt width', menu: ['Look', 'Details'], ...TYPE.number(BELT_WIDTH.min, BELT_WIDTH.max), step: 0.001, value: belt?.width ?? undefined,
        display: belt ? `${Math.round(belt.width * 1000)} mm` : undefined, help: 'metres', disabledReason: off });
      add({ id: 'garment.buckle', label: 'Buckle', menu: ['Look', 'Details'], ...TYPE.bool(), value: !!belt?.buckle, help: 'a buckle at a closed front', disabledReason: off });
      add({ id: 'garment.buckleColour', label: 'Buckle colour', menu: ['Look', 'Details'], ...TYPE.colour(), value: belt?.buckle ?? undefined, disabledReason: belt?.buckle ? null : 'the belt has no buckle' });
    }
    if (takes(r, 'bow')) {
      add({ id: 'garment.bow', label: 'Bow', menu: ['Look', 'Details'], ...TYPE.bool(), value: !!look.bow, help: 'a painted ribbon bow at the collar' });
      add({ id: 'garment.bowColour', label: 'Bow colour', menu: ['Look', 'Details'], ...TYPE.colour(), value: look.bow ?? undefined, disabledReason: look.bow ? null : 'the garment has no bow' });
    }
    add({ id: 'garment.lining', label: 'Lining', menu: ['Look'], ...TYPE.bool(), value: !!look.colors?.lining, help: 'a lining inside the cloth, in the lining colour' });
    add({ id: 'garment.shading', label: 'Shading', menu: ['Look'], ...TYPE.choice(SHADINGS), value: look.shading || 'toon' });
  }

  // the view, the panels, undo
  add({ id: 'view', label: 'View', menu: ['View'], ...TYPE.choice(ctx.views), value: ctx.view, display: ctx.viewNames?.[ctx.view] });
  if (ctx.motions) add({ id: 'motion', label: 'Motion', menu: ['View'], ...TYPE.choice(ctx.motions), value: ctx.motion, display: ctx.motionNames?.[ctx.motion],
    help: `what the body on the stage does, to see a garment move: ${ctx.motions.map((m) => `${m} (${ctx.motionHelp?.[m] || m})`).join('; ')}` });
  add({ id: 'panel', label: 'Panel', menu: ['View'], ...TYPE.choice(ctx.panels), value: ctx.panel });
  add({ id: 'edit.undo', label: s.undoLabel ? `Undo ${s.undoLabel}` : 'Undo', menu: ['Edit'], kind: 'instant', ...TYPE.none(), disabledReason: s.undoLabel ? null : 'nothing to undo' });
  add({ id: 'edit.redo', label: s.redoLabel ? `Redo ${s.redoLabel}` : 'Redo', menu: ['Edit'], kind: 'instant', ...TYPE.none(), disabledReason: s.redoLabel ? null : 'nothing to redo' });

  // what an exported item says of itself: who made it, and its licence (the Export panel's form)
  if (ctx.exportForm) {
    add({ id: 'export.author', label: 'Author', menu: ['Export'], ...TYPE.text(80), value: ctx.exportForm.author,
      help: 'written into every item exported; Export needs it' });
    if (ctx.licences?.length) add({ id: 'export.licence', label: 'Licence', menu: ['Export'], ...TYPE.choice(ctx.licences), value: ctx.exportForm.licence });
  }

  // the menus' other items (files, export), as a click on them
  const named = new Set(['it-undo', 'it-redo', 'it-remove']);
  for (const m of ctx.menus || []) {
    for (const it of m.items) {
      if (it.sep || !it.id || named.has(it.id) || it.id.startsWith('it-view-') || it.id.startsWith('it-motion-')) continue;
      add({ id: `menu.${it.id}`, label: it.label, menu: [m.label], kind: /…$/.test(it.label) ? 'dialog' : 'instant', ...TYPE.none(),
        shortcut: it.key || undefined, disabledReason: it.disabled ? (it.why || 'not now') : busy });
    }
  }
  for (const r of rows) if (r.shortcut === undefined) delete r.shortcut;
  return rows;
}

/** Runs one: checks it is there and enabled, then changes the outfit as the panel would. */
export function runCatalog(id, params, ctx) {
  const row = catalogRows(ctx).find((r) => r.id === id);
  if (!row) return { ran: false, why: `no command "${id}" now (garment rows are those of the selected garment)` };
  if (!row.enabled) return { ran: false, why: row.disabledReason };
  const p = params && typeof params === 'object' ? params : {};
  const v = p.value;
  const { outfit, act } = ctx;
  const c = outfit.commands;
  const g = outfit.state.selected;
  try {
    if (id === 'outfit.name') c.setName(String(v));
    else if (id === 'outfit.add') return { ran: true, value: c.add(v) };
    else if (id === 'outfit.new') {
      if (outfit.state.dirty && outfit.state.garments.length && !p.discard) return { ran: false, why: 'the outfit has unsaved changes: save it, or pass discard: true' };
      return { ran: true, value: act.newOutfit({ name: p.name, presets: p.presets }) };
    } else if (id === 'garment.select') c.select(v);
    else if (id === 'garment.name') c.rename(g, String(v));
    else if (id === 'garment.moveUp') c.move(g, -1);
    else if (id === 'garment.moveDown') c.move(g, 1);
    else if (id === 'garment.remove') c.remove(g);
    else if (id === 'garment.style') c.setStyle(g, v);
    else if (id === 'garment.shading') c.setShading(g, v);
    else if (id === 'garment.trimWidth') return { ran: true, value: c.setTrimWidth(g, v, { coalesce: false }) };
    else if (id === 'garment.pattern') c.setPattern(g, { type: v }, { coalesce: false });
    else if (id === 'garment.picture') {
      if (typeof v !== 'string' || !v || v.length > PICTURE_BASE64_MAX) return { ran: false, why: 'a picture is given as base64 of a PNG or JPEG file' };
      if (!act.setPicture) return { ran: false, why: 'pictures are not taken here' };
      // (decoded by the browser first: the answer is a promise)
      return Promise.resolve(act.setPicture(g, v)).then((value) => ({ ran: true, value }), (e) => ({ ran: false, why: e?.message || String(e) }));
    }
    else if (id === 'garment.stitchEdges') c.setStitch(g, { edges: v });
    else if (id === 'garment.stitchSeams') c.setStitch(g, { seams: v });
    else if (id === 'garment.stitchLength') return { ran: true, value: c.setStitch(g, { length: v }, { coalesce: false }).length };
    else if (id === 'garment.stitchColour') c.setStitch(g, { colour: v }, { coalesce: false });
    else if (['garment.addPicture', 'garment.changePicture', 'garment.paint'].includes(id)) {
      const needs = id !== 'garment.changePicture', { value: _, index, ...o } = p;
      if ((needs || v != null) && (typeof v !== 'string' || !v || v.length > PICTURE_BASE64_MAX)) return { ran: false, why: 'a picture is given as base64 of a PNG or JPEG file' };
      if (!act.addPicture) return { ran: false, why: 'pictures are not taken here' };
      const done = id === 'garment.paint' ? act.openSheet(g, v) : id === 'garment.addPicture' ? act.addPicture(g, v, o) : act.changePicture(g, index, { ...o, source: v }, { coalesce: false });
      return Promise.resolve(done).then((value) => ({ ran: true, ...(value === undefined ? {} : { value }) }), (e) => ({ ran: false, why: e?.message || String(e) }));
    }
    else if (id === 'garment.removePicture') c.removePlaced(g, p.index);
    else if (id === 'garment.saveSheet') act.saveSheet?.();
    else if (id === 'garment.paintDetails') return Promise.resolve(act.paintDetails()).then((value) => ({ ran: true, value }), (e) => ({ ran: false, why: e?.message || String(e) }));
    else if (id === 'garment.paintOff') c.setPaint(g, null);
    else if (id === 'garment.patternScale') c.setPattern(g, { scale: v }, { coalesce: false });
    else if (id === 'garment.lining') { if (typeof v !== 'boolean') return { ran: false, why: 'lining is true or false' }; c.setLining(g, v); }
    else if (id === 'garment.trimAt') c.setTrimAt(g, v);
    else if (id === 'garment.stripes') return { ran: true, value: c.setStripes(g, { count: v }, { coalesce: false }) };
    else if (id === 'garment.stripesColour') c.setStripes(g, { colour: v }, { coalesce: false });
    else if (id === 'garment.stripesAt') c.setStripes(g, { at: v });
    else if (id === 'garment.lace') { if (typeof v !== 'boolean') return { ran: false, why: 'lace is true or false' }; c.setLace(g, { on: v }); }
    else if (id === 'garment.laceColour') c.setLace(g, { colour: v }, { coalesce: false });
    else if (id === 'garment.laceWidth') return { ran: true, value: c.setLace(g, { width: v }, { coalesce: false }) };
    else if (id === 'garment.laceAt') c.setLace(g, { at: v });
    else if (id === 'garment.border') { if (typeof v !== 'boolean') return { ran: false, why: 'border is true or false' }; c.setBorder(g, { on: v }); }
    else if (id === 'garment.borderMotif') c.setBorder(g, { motif: v });
    else if (id === 'garment.borderColour') c.setBorder(g, { colour: v }, { coalesce: false });
    else if (id === 'garment.borderWidth') return { ran: true, value: c.setBorder(g, { width: v }, { coalesce: false }) };
    else if (id === 'garment.borderAt') c.setBorder(g, { at: v });
    else if (id === 'garment.cuffButtons') return { ran: true, value: c.setCuffButtons(g, { count: v }, { coalesce: false }) };
    else if (id === 'garment.cuffButtonsColour') c.setCuffButtons(g, { colour: v }, { coalesce: false });
    else if (id === 'garment.closure') c.setClosure(g, { type: v === 'none' ? null : v }, { coalesce: false });
    else if (id === 'garment.closureColour') c.setClosure(g, { colour: v }, { coalesce: false });
    else if (id === 'garment.belt') { if (typeof v !== 'boolean') return { ran: false, why: 'belt is true or false' }; c.setBelt(g, { on: v }); }
    else if (id === 'garment.beltColour') c.setBelt(g, { colour: v }, { coalesce: false });
    else if (id === 'garment.beltWidth') return { ran: true, value: c.setBelt(g, { width: v }, { coalesce: false }) };
    else if (id === 'garment.buckle') { if (typeof v !== 'boolean') return { ran: false, why: 'buckle is true or false' }; c.setBelt(g, { buckle: v }, { coalesce: false }); }
    else if (id === 'garment.buckleColour') c.setBelt(g, { buckle: v }, { coalesce: false });
    else if (id === 'garment.bow') { if (typeof v !== 'boolean') return { ran: false, why: 'bow is true or false' }; c.setBow(g, v ? true : null); }
    else if (id === 'garment.bowColour') c.setBow(g, v, { coalesce: false });
    else if (bandRow(id)?.[2] === 'Own') { if (typeof v !== 'boolean') return { ran: false, why: 'true or false' }; c.setBandColour(g, bandRow(id)[1], v ? true : null); }
    else if (bandRow(id)) c.setBandColour(g, bandRow(id)[1], v, { coalesce: false });
    else if (id.startsWith('garment.colour.')) c.setColour(g, id.slice('garment.colour.'.length), v);
    else if (id.startsWith('garment.') && FIELDS[id.slice('garment.'.length)]) c.setValue(g, id.slice('garment.'.length), v);
    else if (id === 'export.author') ctx.exportForm.author = String(v);
    else if (id === 'export.licence') ctx.exportForm.licence = v;
    else if (id === 'view') act.setView(v);
    else if (id === 'motion') act.setMotion(v);
    else if (id === 'panel') act.showPanel(v);
    else if (id === 'edit.undo') c.undo();
    else if (id === 'edit.redo') c.redo();
    else if (id.startsWith('menu.')) act.runMenu(id.slice('menu.'.length));
    else return { ran: false, why: `"${id}" has no way to run` };
  } catch (e) {
    return { ran: false, why: e?.message || String(e) };
  }
  return { ran: true };
}
