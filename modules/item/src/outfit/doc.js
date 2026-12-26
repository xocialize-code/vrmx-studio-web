// The Item Designer's outfit: the garments being designed, each one recipe (vrmx-core's outfit recipe, vrmx-studio
// Docs/plans/OUTFIT-PLAN.md §3.2), with undo and redo. Plain JavaScript over a Vue reactive state, so it runs in Node
// for the tests; the stage, the panels and the handle all change it through these commands and nothing else.
//
//   createOutfit({ now }) → {
//     state      { name, garments: [{ id, recipe }], selected, dirty, changes, undoLabel, redoLabel, pictures }
//                (changes counts every change, undo and redo: a save marks the count it saved, markSaved(mark))
//     commands   newOutfit({ name, presets }), add(presetOrFamily) → id, remove(id), select(id), move(id, by),
//                setValue(id, field, value, { coalesce }), setStyle(id, style), setColour(id, key, '#rrggbb', { coalesce }),
//                setShading(id, 'toon' | 'soft'), setTrimWidth(id, metres, { coalesce }),
//                setPattern(id, { type?, scale?, picture? }, { coalesce }) (type 'image' is a picture: `picture` is
//                { id, png } as ./pictures.js keptPicture gives it, or the one the garment had before), setLining(id, on),
//                setClosure(id, { type?, colour? }) (type null for none), setBelt(id, { on?, colour?, width?, buckle? }),
//                setBow(id, '#rrggbb' | null), setStripes(id, { count?, colour?, at? }) (count 0 for none),
//                setLace(id, { on?, colour?, width?, at? }) (a lace edge, its holes cut out),
//                setTrimAt(id, [edges] | null) (null: every edge),
//                setStitch(id, { edges?, seams?, length?, colour? }) (rows of thread: none, single, double or zigzag),
//                addPlaced(id, { picture | image, spot, width?, turn? }) → its number, setPlaced(id, number, { spot?, width?,
//                turn?, picture? }), removePlaced(id, number) (pictures put on one place of the cloth; spot: ./spots.js),
//                setPaint(id, { part: { id, png, rect } } | null, { hold }) (what was painted on the garment's sheet, ./sheet.js),
//                setBandColour(id, 'collar' | 'cuff' | 'hood' | 'frill' | 'petticoat', '#rrggbb' | true | null) (that part's own colour;
//                null for the cloth's), rename(id, name), setName(name),
//                undo(), redo(), setItems(refs, worn) (not an undo step: which items the garments were made into, and
//                which were last worn on the Avatar Editor's character),
//                toFile() → the outfit file's object, open(object | text), markSaved(mark?), kept(), restore(kept),
//                setAside() → { file, name, dirty, back() }: the outfit as it is now, which back() opens again, its undo
//                steps too, in place of what was opened since (./visit.js), and takeOver(changes) for what was changed
//                in the meantime
//     recipes()  the garments' recipes in order;  unders()  how far each one's under-garment flares (vrmx-core underOf)
//     findings(id)  vrmx-core checkRecipe's findings for one garment, and a picture the outfit doesn't hold; and a warning on a
//                   garment a character can't wear with one later in the list (Use on Avatar leaves it off)
//     pictures()  the pictures the garments' looks name, as kept: { id: PNG bytes };  tiles()  the same as the bake's
//                 tiles (vrmx-core readPicture);  pictureUrl(id)  one as a data: URL, for a panel to show
//   }
//
// The outfit file (.vrmxoutfit.json): { format: 'vrmx-outfit', version: 1, name, garments: [recipe …], items?, worn?,
// pictures? }. `pictures` holds the pictures the garments' looks name, as their pattern, put on a place or as paint ({ id: the
// kept PNG as base64 }, ./pictures.js), so the file is whole on another computer.
// `items` (beside garments, one each, or null) names the item each garment was last made into for the Avatar Editor
// ({ id, revision, created }), so wearing again updates the same items; `worn` the ids last worn there, so a garment
// since taken out is taken off. It is the
// designer's own working file; what it makes for people is the .vrmxw items (Export), each keeping its own recipe.
import { reactive } from 'vue';
import { FIELDS, FAMILIES, PRESETS, tuckOf, legsMeet, footwearOverLegs, legTuckTaken, BAKED_PATTERNS, CLOSURES, BELT_WIDTH, LACE_WIDTH, STRIPES_MAX, CUFF_BUTTONS_MAX, BORDERS, BORDER_WIDTH, BAND_NAMES, HANG_NAMES, detailsOf, closuresOf, edgesOf, laceEdgesOf, borderEdgesOf, closureOf, newRecipe, restyle, checkRecipe, underOf, PICTURE_ID, PICTURE_BYTES_MAX, wornInOrder, STITCHES, STITCH_LENGTH, PLACED_MAX, PLACED_WIDTH, PAINT_MAX, stitchEdgesOf, hasSeams, picturesIn, threadOf } from '@vrmxa-core/outfit/index.js';
import { tileOf } from './pictures.js';
import { tuckedReason } from './tailor.js';
import { fromBase64, toBase64 } from '@/base64.js';

export const OUTFIT_FORMAT = 'vrmx-outfit';
export const OUTFIT_VERSION = 1;
export const OUTFIT_FILE_SUFFIX = '.vrmxoutfit.json';
/** The outfit a new designer starts with: one of each layer, so the stage shows what the builders do at once. */
export const STARTING_OUTFIT = Object.freeze(['tshirt', 'skirt', 'socks', 'shoes']);
const COALESCE_MS = 1000;
// whether base64 `b` is a kept picture vrmx-core reads (its tile is kept for the bake)
function readable(b, large) {
  try { tileOf(b, () => fromBase64(b), large); return true; } catch { return false; }
}
const HEX = /^#[0-9a-f]{6}$/i;
const COLOUR_KEYS = ['base', 'pattern', 'trim', 'lining'];
/** The look's ranges as the designer offers them (the recipe allows trim to 0.1 m, scale to 10). */
export const TRIM_MAX = 0.06;
export const PATTERN_SCALE = Object.freeze({ min: 0.25, max: 4 });
/** The patterns the designer offers: those vrmx-core draws itself, and a picture (`image`). Print waits. */
export const PATTERNS = Object.freeze([...BAKED_PATTERNS, 'image']);
/**
 * The colours a detail starts in when nothing nearer suggests one: a pale button (down a front or at a sleeve's
 * end), a brown belt, a brass buckle, a red bow, a brass border.
 */
export const DETAIL_COLOURS = Object.freeze({ closure: '#f4f1ea', belt: '#3b2a20', buckle: '#d9b44a', bow: '#b23a48', cuffButtons: '#f4f1ea', border: '#d9b44a', dark: '#4f4037', light: '#f4f1ea' });
const lightness = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const same = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();
/**
 * The colour a painted detail ('closure', 'belt', 'buckle', 'bow', 'cuffButtons', 'border') starts in on a garment:
 * a closure the preset's; any but a bow the trim's where that differs from the cloth (not a boot's lacing: its
 * trim is its sole's, as dark as the boot); else the detail's usual colour, or, where that is too close to the
 * cloth's lightness to show, a dark or a light one.
 */
export function detailColour(recipe, detail) {
  const look = recipe.look, base = look.colors.base, usual = DETAIL_COLOURS[detail];
  if (detail === 'buckle') return usual;
  if (detail === 'closure' && PRESETS[recipe.preset]?.look?.closure?.color) return PRESETS[recipe.preset].look.closure.color;
  if (detail !== 'bow' && recipe.family !== 'footwear' && look.colors.trim && !same(look.colors.trim, base)) return look.colors.trim.toLowerCase();
  if (Math.abs(lightness(usual) - lightness(base)) >= 0.12) return usual;
  return lightness(base) > 0.5 ? DETAIL_COLOURS.dark : DETAIL_COLOURS.light;
}
/**
 * The parts a garment can have beside its cloth, each a value of the recipe and a colour of the look: the bands on
 * its edges (vrmx-core BAND_NAMES: a collar, cuffs), a hood, and what hangs from its hem (HANG_NAMES: a frill, a
 * petticoat).
 */
export const BANDS = Object.freeze([...BAND_NAMES, 'hood', ...HANG_NAMES]);
// a value that leaves such a part off: no value, 'none', or 0
const isOff = (v) => v == null || v === 'none' || v === 0;
/** Those a garment has now: a collar, cuffs, a hood, a frill, a petticoat. With its hood on it has no collar. */
export function bandsOn(recipe) {
  const fields = FAMILIES[recipe.family]?.styles[recipe.style]?.fields || [];
  const on = BANDS.filter((b) => fields.includes(b) && !isOff(recipe.values?.[b]));
  return on.includes('hood') ? on.filter((b) => b !== 'collar') : on;
}
/**
 * The colour a collar, cuffs or a petticoat start in on a garment: a pale one where it shows on the cloth, else none
 * (the cloth's own colour: a pale shirt's collar is the shirt's). A frill and a hood (`band` 'frill', 'hood') start as
 * the cloth they are sewn to, and so does a jacket's or a robe's collar: its lapels are the coat's own cloth turned
 * back.
 * @param {{ look?: { colors?: Record<string, string> } }} recipe
 * @param {string | null} [band]
 */
export function bandColour(recipe, band = null) {
  if (band === 'frill' || band === 'hood' || (band === 'collar' && recipe.family === 'outer')) return null;
  const base = recipe.look?.colors?.base;
  return base && Math.abs(lightness(DETAIL_COLOURS.light) - lightness(base)) >= 0.12 ? DETAIL_COLOURS.light : null;
}
/** The edges a garment has (vrmx-core edgesOf), for its trim and its stripes. */
export const edgesFor = (recipe) => edgesOf(recipe.family, recipe.style, recipe.values);
/** The edges of a garment a lace edge can follow (vrmx-core laceEdgesOf): none for a hat. */
export const laceEdgesFor = (recipe) => laceEdgesOf(recipe.family, recipe.style, recipe.values);
/** The edges of a garment an ornamental border can follow (vrmx-core borderEdgesOf). */
export const borderEdgesFor = (recipe) => borderEdgesOf(recipe.family, recipe.style, recipe.values);
/**
 * Whether a garment takes a painted detail ('closure', 'belt', 'bow', 'cuffButtons'): by its family, but a boot
 * takes a closure too (its lacing), and buttons at the sleeves' ends need sleeves.
 */
export const takes = (recipe, detail) => detailsOf(recipe.family, recipe.style, recipe.values).includes(detail);
/** The closures a garment can have (vrmx-core closuresOf): every kind down a front, lacing alone up a boot. */
export const closuresFor = (recipe) => closuresOf(recipe.family, recipe.style);
/** The edges of a garment a row of thread can follow (vrmx-core stitchEdgesOf), and whether it has seams for one. */
export const stitchEdgesFor = (recipe) => stitchEdgesOf(recipe.family, recipe.style, recipe.values);
export const seamsFor = (recipe) => hasSeams(recipe.family, recipe.style, recipe.values);
/** The thread's colour on a garment while it has none of its own. */
export const threadFor = (recipe) => threadOf({ ...recipe.look, stitch: null });
const NO_STITCH = Object.freeze({ edges: 'none', seams: 'none' });
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const copy = (x) => JSON.parse(JSON.stringify(x));

/** A value as the field takes it: numbers clamped to the range (integers to their step), enums only from their list. */
export function fieldValue(field, value) {
  const f = FIELDS[field];
  if (!f) throw new Error(`no field "${field}"`);
  if (f.type === 'enum') {
    if (!f.values.includes(value)) throw new Error(`${field} takes ${f.values.join(', ')}`);
    return value;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`${field} takes a number`);
  const v = Math.min(f.max, Math.max(f.min, n));
  if (f.type === 'integer') { const step = f.step ?? 1; return Math.min(f.max, Math.max(f.min, Math.round(v / step) * step)); }
  return Math.round(v * 1e4) / 1e4;
}

export function createOutfit({ now = () => Date.now() } = {}) {
  let serial = 0;
  const nextId = () => `g${++serial}`;
  /** @type {{ name: string, garments: { id: string, recipe: any }[], selected: string | null, dirty: boolean, changes: number, undoLabel: string, redoLabel: string, items: Record<string, { id: string, revision: number, created: string } | null>, worn: string[], pictures: Record<string, string> }} */
  const state = reactive({ name: 'Untitled outfit', garments: [], selected: null, dirty: false, changes: 0, undoLabel: '', redoLabel: '', items: {}, worn: [], pictures: {} });
  const undoList = [];
  const redoList = [];
  let last = null; // { key, at }: a change of the same thing within a second joins the step before

  const snapshot = () => ({ name: state.name, garments: copy(state.garments), selected: state.selected });
  function restore(s) {
    state.name = s.name;
    state.garments = copy(s.garments);
    state.selected = s.garments.some((g) => g.id === s.selected) ? s.selected : s.garments[0]?.id ?? null;
  }
  function labels() {
    state.undoLabel = undoList.at(-1)?.label || '';
    state.redoLabel = redoList.at(-1)?.label || '';
  }
  // every change is one undo step, named; `key` joins quick changes of one thing (a slider's drag) into one
  function change(label, fn, key = null) {
    const t = now();
    // (one step of what is held, such as a picture being dragged, however long it takes: its key begins with 'hold:')
    const joins = key && last && last.key === key && (t - last.at < COALESCE_MS || key.startsWith('hold:')) && undoList.length;
    const before = snapshot();
    const out = fn();
    if (!joins) undoList.push({ label, before });
    redoList.length = 0;
    last = key ? { key, at: t } : null;
    state.dirty = true; state.changes++;
    labels();
    return out;
  }
  const garment = (id) => {
    const g = state.garments.find((x) => x.id === id);
    if (!g) throw new Error(`no garment "${id}" in the outfit`);
    return g;
  };
  // a picture is given as { id, png } (./pictures.js), and is kept whatever undo does next: a step back and forward finds
  // it again. → whether the outfit didn't hold it
  function hold(picture) {
    if (!PICTURE_ID.test(picture?.id) || !(picture.png instanceof Uint8Array)) throw new Error('a picture is given as { id, png } (keptPicture)');
    if (state.pictures[picture.id]) return false;
    state.pictures = { ...state.pictures, [picture.id]: toBase64(picture.png) };
    return true;
  }
  // pictures that nothing names any more, neither a garment nor an undo step, are let go: paint that comes with every stroke
  // would fill the memory
  function letGo(ids) {
    const named = new Set([state.garments, ...[...undoList, ...redoList].map((s) => s.before.garments)].flat().flatMap((g) => [g.recipe.look?.pattern?.image, ...picturesIn(g.recipe.look).map((p) => p.id)]));
    const gone = ids.filter((x) => state.pictures[x] && !named.has(x));
    if (gone.length) state.pictures = Object.fromEntries(Object.entries(state.pictures).filter(([x]) => !gone.includes(x)));
  }
  const vec = (v, what) => { if (!Array.isArray(v) || v.length !== 3 || !v.every((x) => Number.isFinite(x))) throw new Error(`${what} is three numbers`); return [...v]; };
  const spotOf = (s) => ({ at: vec(s?.at, 'a place\'s `at`'), facing: vec(s?.facing, 'a place\'s `facing`'), up: vec(s?.up, 'a place\'s `up`') });
  const widthOf = (w) => Math.round(clamp(Number(w) || PLACED_WIDTH.default, PLACED_WIDTH.min, PLACED_WIDTH.max) * 1000) / 1000;
  const turnOf = (t) => Math.round(clamp(Number(t) || 0, -180, 180) * 10) / 10;
  const placedOf = (g, i) => { const list = g.recipe.look.placed || []; if (!list[i]) throw new Error(`${labelOf(g)} has no picture ${i}`); return list; };
  const labelOf = (g) => g.recipe.name || PRESETS[g.recipe.preset]?.label || FAMILIES[g.recipe.family]?.label || g.recipe.family;
  const nameOf = (field) => field.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);
  // how a top lies in the outfit (vrmx-core tuckOf), with the name of the skirt or trousers it lies over; null for
  // a garment that is not a top
  // ...and how trousers or leggings lie with the footwear they come down to (vrmx-core footwearOverLegs): `legs`, with
  // `lies` in (tucked into it) or out (over it), `by` value (their legTuck) or looseness, `taken` false where they are
  // set to tucked in but too wide for the footwear (vrmx-core legTuckTaken), and the footwear's name
  const liesOf = (id) => {
    const i = state.garments.findIndex((x) => x.id === id);
    const r = i < 0 ? null : state.garments[i].recipe;
    if (r?.family === 'legs') {
      const f = state.garments.find((x) => x.recipe.family === 'footwear' && legsMeet(r, x.recipe));
      return f ? { legs: true, lies: footwearOverLegs(r, f.recipe) ? 'in' : 'out', by: r.values?.legTuck ? 'value' : 'looseness', taken: legTuckTaken(r, f.recipe), name: labelOf(f) } : null;
    }
    const t = i < 0 ? null : tuckOf(state.garments.map((x) => x.recipe), i);
    return t && { ...t, name: t.over !== null ? labelOf(state.garments[t.over]) : null };
  };

  const commands = {
    /** A new outfit (presets: the garments it starts with, by preset or family). Not an undo step: it clears the list. */
    newOutfit({ name = 'Untitled outfit', presets = STARTING_OUTFIT } = {}) {
      state.name = name;
      state.garments = presets.map((p) => ({ id: nextId(), recipe: newRecipe(p) }));
      state.selected = state.garments[0]?.id ?? null;
      state.items = {}; state.worn = []; state.pictures = {};
      undoList.length = 0; redoList.length = 0; last = null;
      state.dirty = false;
      labels();
      return state.garments.map((g) => g.id);
    },
    /** A garment from a preset (tshirt, robe …) or a family (top, dress …), selected. → its id */
    add(presetOrFamily) {
      const recipe = newRecipe(presetOrFamily);
      const id = nextId();
      return change(`Add ${recipe.name || FAMILIES[recipe.family].label}`, () => {
        state.garments.push({ id, recipe });
        state.selected = id;
        return id;
      });
    },
    remove(id) {
      const g = garment(id);
      change(`Remove ${labelOf(g)}`, () => {
        const i = state.garments.indexOf(g);
        state.garments.splice(i, 1);
        if (state.selected === id) state.selected = state.garments[Math.min(i, state.garments.length - 1)]?.id ?? null;
      });
    },
    /** Selecting is not an edit: no undo step, the outfit isn't changed. */
    select(id) {
      if (id !== null) garment(id);
      state.selected = id;
    },
    /** Moves a garment up (-1) or down (+1) the list. */
    move(id, by) {
      const g = garment(id);
      const i = state.garments.indexOf(g), j = Math.min(state.garments.length - 1, Math.max(0, i + by));
      if (i === j) return;
      change(`Move ${labelOf(g)}`, () => { state.garments.splice(i, 1); state.garments.splice(j, 0, g); });
    },
    setValue(id, field, value, { coalesce = true } = {}) {
      const g = garment(id);
      const fields = FAMILIES[g.recipe.family].styles[g.recipe.style].fields;
      if (!fields.includes(field)) throw new Error(`${labelOf(g)} (${g.recipe.style}) has no ${field}`);
      // how trousers or leggings are worn with footwear: in or out; 'auto' (or null) leaves it to how loose each is
      if (field === 'legTuck' && (value === 'auto' || value == null)) {
        if (g.recipe.values.legTuck === undefined) return 'auto';
        change(`${labelOf(g)} with footwear: as loose as each is`, () => { delete g.recipe.values.legTuck; });
        return 'auto';
      }
      // tucked in is not a choice (AB-D-0328): it could only be taken where how loose each is tucks them in already
      if (field === 'legTuck' && value === 'in') throw new Error(`${labelOf(g)}: tucked in is not a choice; 'auto' tucks them in where they fit inside the footwear, 'out' wears them over it`);
      const v = fieldValue(field, value);
      // how a top is worn is kept only while it is worn out: tucked in is the recipe with no word (vrmx-core `tuck`),
      // so a top put back is the top it was. Where the outfit's order alone puts it over trousers it cannot be tucked
      // in from here: the row would go on showing it worn out
      if (field === 'tuck') {
        const at = state.garments.indexOf(g);
        if (v === 'in') {
          const plain = tuckOf(state.garments.map((x) => (x === g ? { ...g.recipe, values: { ...g.recipe.values, tuck: 'in' } } : x.recipe)), at);
          if (plain.by === 'order') throw new Error(tuckedReason(labelOf(state.garments[plain.over])));
        }
        if ((g.recipe.values.tuck === 'out' ? 'out' : 'in') === v) return v;
        change(`${labelOf(g)} ${v === 'out' ? 'worn out' : 'tucked in'}`, () => { if (v === 'out') g.recipe.values.tuck = 'out'; else delete g.recipe.values.tuck; });
        return v;
      }
      // a top over a top (vrmx-core `overTop`, VRMX-A D49) is kept only while it is one: 'no' is the recipe with no word
      if (field === 'overTop') {
        if ((g.recipe.values.overTop === 'yes' ? 'yes' : 'no') === v) return v;
        change(`${labelOf(g)} ${v === 'yes' ? 'over a top' : 'not over a top'}`, () => { if (v === 'yes') g.recipe.values.overTop = 'yes'; else delete g.recipe.values.overTop; });
        return v;
      }
      if (g.recipe.values[field] === v) return v;
      // a collar, cuffs or a petticoat put on take a colour that shows on the cloth, unless they have one already
      const band = BANDS.includes(field) && !isOff(v) && isOff(g.recipe.values[field]) && !g.recipe.look?.colors?.[field] ? bandColour(g.recipe, field) : null;
      change(`${labelOf(g)} ${nameOf(field)}`, () => {
        g.recipe.values[field] = v;
        if (band) g.recipe.look.colors = { ...g.recipe.look.colors, [field]: band };
      }, coalesce ? `${id}:${field}` : null);
      return v;
    },
    /** Take a garment's placement away (VRMX-W W48d): it is built as its values build it. One undo step */
    clearPlace(id) {
      const g = garment(id);
      if (!Array.isArray(g.recipe.place) || !g.recipe.place.length) return;
      change(`${labelOf(g)} placement cleared`, () => { delete g.recipe.place; });
    },
    setStyle(id, style) {
      const g = garment(id);
      if (g.recipe.style === style) return;
      const next = restyle(g.recipe, style); // throws for a style the family hasn't
      change(`${labelOf(g)} style`, () => { g.recipe = next; });
    },
    setColour(id, key, hex, { coalesce = true } = {}) {
      const g = garment(id);
      if (!COLOUR_KEYS.includes(key)) throw new Error(`colours are ${COLOUR_KEYS.join(', ')}`);
      if (!HEX.test(hex)) throw new Error('a colour is #rrggbb');
      const v = hex.toLowerCase();
      if (g.recipe.look?.colors?.[key] === v) return;
      change(`${labelOf(g)} ${key} colour`, () => {
        g.recipe.look = g.recipe.look || {};
        g.recipe.look.colors = { ...(g.recipe.look.colors || {}), [key]: v };
      }, coalesce ? `${id}:colour:${key}` : null);
    },
    setShading(id, shading) {
      const g = garment(id);
      if (shading !== 'toon' && shading !== 'soft') throw new Error('shading is toon or soft');
      if ((g.recipe.look?.shading || 'toon') === shading) return;
      change(`${labelOf(g)} shading`, () => { g.recipe.look = { ...(g.recipe.look || {}), shading }; });
    },
    /** How wide the trim bands at the hems are, in metres (0 for none). → the value kept */
    setTrimWidth(id, metres, { coalesce = true } = {}) {
      const g = garment(id);
      const v = Math.round(clamp(Number(metres) || 0, 0, TRIM_MAX) * 10000) / 10000;
      if (g.recipe.look.trimWidth === v) return v;
      change(`${labelOf(g)} trim width`, () => { g.recipe.look.trimWidth = v; }, coalesce ? `${id}:trimWidth` : null);
      return v;
    },
    /** The cloth's pattern: its type (one the designer draws) and how large it repeats (1 the usual size). */
    /**
     * The cloth's pattern. A picture (`type: 'image'`) comes with `picture` ({ id, png }, ./pictures.js keptPicture):
     * the outfit keeps it, and the look names it. Without one, the picture the garment had before is taken up again
     * (a look keeps its picture's id while another pattern is on), if the outfit still holds it.
     */
    setPattern(id, { type, scale, picture } = {}, { coalesce = true } = {}) {
      const g = garment(id);
      const was = g.recipe.look.pattern || { type: 'none', scale: 1, image: null };
      if (picture && (!PICTURE_ID.test(picture.id) || !(picture.png instanceof Uint8Array))) throw new Error('a picture is given as { id, png } (keptPicture)');
      if (picture) type = 'image';
      if (type != null && !PATTERNS.includes(type)) throw new Error(`patterns are ${PATTERNS.join(', ')}`);
      const next = { ...was, type: type ?? was.type, scale: scale == null ? was.scale ?? 1 : Math.round(clamp(Number(scale) || 1, PATTERN_SCALE.min, PATTERN_SCALE.max) * 100) / 100 };
      if (picture) next.image = picture.id;
      // (a garment whose picture is missing keeps its scale's slider: only turning a pattern into a picture needs one)
      if (next.type === 'image' && was.type !== 'image' && !(next.image && (picture || state.pictures[next.image]))) throw new Error('a picture pattern needs its picture: choose one');
      const taken = !!picture && hold(picture);
      if (next.type === was.type && next.scale === was.scale && next.image === was.image) {
        // the same picture given again where the outfit had lost it: nothing to undo, but it is a change to keep
        if (taken) { state.dirty = true; state.changes++; }
        return;
      }
      const what = next.type !== was.type ? 'pattern' : next.image !== was.image ? 'picture' : 'pattern scale';
      change(`${labelOf(g)} ${what}`, () => { g.recipe.look.pattern = next; }, coalesce && what === 'pattern scale' ? `${id}:patternScale` : null);
    },
    /** A lining inside the cloth, on or off; on, it takes the preset's lining colour, else the trim's. */
    setLining(id, on) {
      const g = garment(id);
      const has = !!g.recipe.look.colors.lining;
      if (has === !!on) return;
      change(`${labelOf(g)} lining ${on ? 'on' : 'off'}`, () => {
        const colors = { ...g.recipe.look.colors };
        if (on) colors.lining = PRESETS[g.recipe.preset]?.look?.colors?.lining || colors.trim;
        else delete colors.lining;
        g.recipe.look.colors = colors;
      });
    },
    /**
     * A collar's, the cuffs', a hood's, a frill's or a petticoat's own colour (`band`: one of BANDS): a colour, true for the one
     * it starts in (a pale one), or null for the cloth's own.
     */
    setBandColour(id, band, colour, { coalesce = true } = {}) {
      const g = garment(id), look = g.recipe.look;
      if (!BANDS.includes(band)) throw new Error(`a band is one of ${BANDS.join(', ')}`);
      if (!bandsOn(g.recipe).includes(band)) throw new Error(`${labelOf(g)} has no ${band === 'cuff' ? 'cuffs' : band}`);
      const was = look.colors?.[band] ?? null;
      if (colour == null || colour === false) {
        if (!was) return;
        change(`${labelOf(g)} ${band} in the cloth's colour`, () => { const colors = { ...look.colors }; delete colors[band]; look.colors = colors; });
        return;
      }
      const v = colour === true ? was || bandColour(g.recipe) || DETAIL_COLOURS.light : colour;
      if (!HEX.test(v)) throw new Error('a colour is #rrggbb');
      if (was === v.toLowerCase()) return;
      change(`${labelOf(g)} ${band} colour`, () => { look.colors = { ...look.colors, [band]: v.toLowerCase() }; }, coalesce && was ? `${id}:colour:${band}` : null);
    },
    /**
     * How the front closes, painted: `type` one of vrmx-core's CLOSURES (buttons, double, zip, lacing, braid) or null
     * for none; `colour` its colour. A boot takes lacing alone, up the front of its shaft. Turned on, it takes the
     * colour detailColour gives.
     */
    setClosure(id, { type, colour } = {}, { coalesce = true } = {}) {
      const g = garment(id), look = g.recipe.look;
      const kinds = closuresFor(g.recipe);
      if (!takes(g.recipe, 'closure') || !kinds.length) throw new Error(`${labelOf(g)} has no front to close`);
      const was = closureOf(look);
      if (type !== undefined && type !== null && !CLOSURES.includes(type)) throw new Error(`a closure is one of ${CLOSURES.join(', ')}, or null for none`);
      if (type != null && !kinds.includes(type)) throw new Error(`${labelOf(g)} takes ${kinds.join(', ')}, or null for none`);
      if (colour != null && !HEX.test(colour)) throw new Error('a colour is #rrggbb');
      const kind = type === undefined ? was?.type ?? null : type;
      // (a boot's one closure is its lacing, and is named so)
      const word = g.recipe.family === 'footwear' ? 'lacing' : 'closure';
      if (kind === null) {
        if (!was) return;
        change(`${labelOf(g)} ${word} off`, () => { look.closure = null; delete look.placket; });
        return;
      }
      const next = { type: kind, color: (colour ?? was?.color ?? detailColour(g.recipe, 'closure')).toLowerCase() };
      if (was && was.type === next.type && was.color === next.color && look.closure) return;
      const what = !was ? `${word} on` : was.type !== next.type ? word : `${word} colour`;
      change(`${labelOf(g)} ${what}`, () => { look.closure = next; delete look.placket; }, coalesce && was?.type === next.type ? `${id}:closure` : null);
    },
    /**
     * A painted belt at the waist: `on` false takes it off; `colour`, `width` (metres) and `buckle` (a colour, true
     * for a brass one, or false or null for none) change it, and put one on if there is none.
     */
    setBelt(id, { on, colour, width, buckle } = {}, { coalesce = true } = {}) {
      const g = garment(id), look = g.recipe.look;
      if (!takes(g.recipe, 'belt')) throw new Error(`${labelOf(g)} takes no belt`);
      const was = look.belt || null;
      if (on === false) {
        if (!was) return;
        change(`${labelOf(g)} belt off`, () => { look.belt = null; });
        return;
      }
      for (const c of [colour, typeof buckle === 'string' ? buckle : null]) if (c != null && !HEX.test(c)) throw new Error('a colour is #rrggbb');
      const next = {
        color: (colour ?? was?.color ?? detailColour(g.recipe, 'belt')).toLowerCase(),
        width: Math.round(clamp(Number(width ?? was?.width ?? BELT_WIDTH.default) || BELT_WIDTH.default, BELT_WIDTH.min, BELT_WIDTH.max) * 1000) / 1000,
        buckle: buckle === undefined ? (was ? was.buckle ?? null : DETAIL_COLOURS.buckle) : buckle === true ? was?.buckle || DETAIL_COLOURS.buckle : buckle ? buckle.toLowerCase() : null,
      };
      if (was && was.color === next.color && was.width === next.width && (was.buckle ?? null) === next.buckle) return next.width;
      change(`${labelOf(g)} belt${was ? '' : ' on'}`, () => { look.belt = next; }, coalesce && was ? `${id}:belt` : null);
      return next.width;
    },
    /** A painted ribbon bow at the collar, in a colour; null takes it off. */
    setBow(id, colour, { coalesce = true } = {}) {
      const g = garment(id), look = g.recipe.look;
      if (!takes(g.recipe, 'bow')) throw new Error(`${labelOf(g)} takes no bow`);
      const was = look.bow ?? null;
      if (colour == null || colour === false) {
        if (!was) return;
        change(`${labelOf(g)} bow off`, () => { look.bow = null; });
        return;
      }
      const v = colour === true ? was || detailColour(g.recipe, 'bow') : colour;
      if (!HEX.test(v)) throw new Error('a colour is #rrggbb');
      if (was === v.toLowerCase()) return;
      change(`${labelOf(g)} bow${was ? ' colour' : ' on'}`, () => { look.bow = v.toLowerCase(); }, coalesce && was ? `${id}:bow` : null);
    },
    /**
     * Painted lines along edges: `count` (0 for none, to vrmx-core's STRIPES_MAX), `colour`, and `at`, the edges they
     * follow (of those the garment has). Turned on, they take the pattern colour and the garment's cuffs, or its hem.
     */
    setStripes(id, { count, colour, at } = {}, { coalesce = true } = {}) {
      const g = garment(id), look = g.recipe.look;
      const was = look.stripes || null, has = edgesFor(g.recipe);
      const n = count === undefined ? was?.count ?? 2 : Math.round(clamp(Number(count) || 0, 0, STRIPES_MAX));
      if (n === 0) {
        if (!was) return 0;
        change(`${labelOf(g)} stripes off`, () => { look.stripes = null; });
        return 0;
      }
      if (colour != null && !HEX.test(colour)) throw new Error('a colour is #rrggbb');
      if (at != null && (!Array.isArray(at) || at.some((e) => !has.includes(e)))) throw new Error(`${labelOf(g)}'s edges are ${has.join(', ')}`);
      const first = ['cuff', 'hem', 'waist'].find((e) => has.includes(e)) || has[0];
      const next = { color: (colour ?? was?.color ?? look.colors.pattern).toLowerCase(), count: n, at: has.filter((e) => (at ?? was?.at ?? [first]).includes(e)) };
      if (was && was.color === next.color && was.count === next.count && was.at.join() === next.at.join()) return n;
      change(`${labelOf(g)} stripes${was ? '' : ' on'}`, () => { look.stripes = next; }, coalesce && was && at == null ? `${id}:stripes` : null);
      return n;
    },
    /**
     * A lace edge, painted with its holes cut out: `on` false takes it off; `colour`, `width` (metres) and `at` (the
     * edges it follows, of those that take lace) change it, and put one on if there is none. Turned on, it is light
     * lace along the hem, or the garment's first edge that takes it. → its width
     */
    setLace(id, { on, colour, width, at } = {}, { coalesce = true } = {}) {
      const g = garment(id), look = g.recipe.look;
      const has = laceEdgesFor(g.recipe);
      if (!has.length) throw new Error(`${labelOf(g)} takes no lace`);
      const was = look.lace || null;
      if (on === false) {
        if (!was) return;
        change(`${labelOf(g)} lace off`, () => { look.lace = null; });
        return;
      }
      if (colour != null && !HEX.test(colour)) throw new Error('a colour is #rrggbb');
      if (at != null && (!Array.isArray(at) || at.some((e) => !has.includes(e)))) throw new Error(`${labelOf(g)}'s lace edges are ${has.join(', ')}`);
      const first = ['hem', 'cuff', 'neck'].find((e) => has.includes(e)) || has[0];
      const next = {
        color: (colour ?? was?.color ?? DETAIL_COLOURS.light).toLowerCase(),
        width: Math.round(clamp(Number(width ?? was?.width ?? LACE_WIDTH.default) || LACE_WIDTH.default, LACE_WIDTH.min, LACE_WIDTH.max) * 1000) / 1000,
        at: has.filter((e) => (at ?? was?.at ?? [first]).includes(e)),
      };
      if (was && was.color === next.color && was.width === next.width && was.at.join() === next.at.join()) return next.width;
      change(`${labelOf(g)} lace${was ? '' : ' on'}`, () => { look.lace = next; }, coalesce && was && at == null ? `${id}:lace` : null);
      return next.width;
    },
    /**
     * Painted buttons at each sleeve's end, in a row up the arm: `on` false (or a `count` of 0) takes them off;
     * `colour` and `count` (1 to vrmx-core's CUFF_BUTTONS_MAX) change them, and put them on if there are none. Turned
     * on, there is one, in the closure's colour where the garment has a closure. → how many
     */
    setCuffButtons(id, { on, colour, count } = {}, { coalesce = true } = {}) {
      const g = garment(id), look = g.recipe.look;
      if (!takes(g.recipe, 'cuffButtons')) throw new Error(`${labelOf(g)} has no sleeves`);
      const was = look.cuffButtons || null;
      if (on === false || count === 0) {
        if (!was) return 0;
        change(`${labelOf(g)} cuff buttons off`, () => { look.cuffButtons = null; });
        return 0;
      }
      if (colour != null && !HEX.test(colour)) throw new Error('a colour is #rrggbb');
      const next = {
        color: (colour ?? was?.color ?? closureOf(look)?.color ?? detailColour(g.recipe, 'cuffButtons')).toLowerCase(),
        count: Math.round(clamp(Number(count ?? was?.count ?? 1) || 1, 1, CUFF_BUTTONS_MAX)),
      };
      if (was && was.color === next.color && was.count === next.count) return next.count;
      change(`${labelOf(g)} cuff buttons${was ? '' : ' on'}`, () => { look.cuffButtons = next; }, coalesce && was ? `${id}:cuffButtons` : null);
      return next.count;
    },
    /**
     * An ornamental border, painted: a motif repeated along edges. `on` false takes it off; `colour`, `width`
     * (metres: the motif's height), `motif` (one of vrmx-core's BORDERS) and `at` (the edges it follows, of those
     * that take one) change it, and put one on if there is none. Turned on, it is diamonds along the hem, or the
     * garment's first edge that takes it. → its width
     */
    setBorder(id, { on, colour, width, motif, at } = {}, { coalesce = true } = {}) {
      const g = garment(id), look = g.recipe.look;
      const has = borderEdgesFor(g.recipe);
      if (!has.length) throw new Error(`${labelOf(g)} takes no border`);
      const was = look.border || null;
      if (on === false) {
        if (!was) return;
        change(`${labelOf(g)} border off`, () => { look.border = null; });
        return;
      }
      if (colour != null && !HEX.test(colour)) throw new Error('a colour is #rrggbb');
      if (motif != null && !BORDERS.includes(motif)) throw new Error(`a border's motif is one of ${BORDERS.join(', ')}`);
      if (at != null && (!Array.isArray(at) || at.some((e) => !has.includes(e)))) throw new Error(`${labelOf(g)}'s border edges are ${has.join(', ')}`);
      const first = ['hem', 'cuff', 'neck'].find((e) => has.includes(e)) || has[0];
      const next = {
        color: (colour ?? was?.color ?? detailColour(g.recipe, 'border')).toLowerCase(),
        width: Math.round(clamp(Number(width ?? was?.width ?? BORDER_WIDTH.default) || BORDER_WIDTH.default, BORDER_WIDTH.min, BORDER_WIDTH.max) * 1000) / 1000,
        motif: motif ?? was?.motif ?? BORDERS[0],
        at: has.filter((e) => (at ?? was?.at ?? [first]).includes(e)),
      };
      if (was && was.color === next.color && was.width === next.width && was.motif === next.motif && was.at.join() === next.at.join()) return next.width;
      change(`${labelOf(g)} border${was ? '' : ' on'}`, () => { look.border = next; }, coalesce && was && at == null && motif == null ? `${id}:border` : null);
      return next.width;
    },
    /**
     * Rows of thread, painted: along the garment's hems and other free edges (`edges`), and beside its seams (`seams`),
     * each 'none', 'single', 'double' or 'zigzag'; a stitch's `length` in metres; the thread's `colour`, null for the one
     * that suits the cloth. A garment that has no seams takes them along its edges alone. → the thread as it is now, or null
     */
    setStitch(id, { edges, seams, length, colour } = {}, { coalesce = true } = {}) {
      const g = garment(id), look = g.recipe.look, was = look.stitch || null;
      for (const k of [edges, seams]) if (k != null && !STITCHES.includes(k)) throw new Error(`stitches are ${STITCHES.join(', ')}`);
      if (edges && edges !== 'none' && !stitchEdgesFor(g.recipe).length) throw new Error(`${labelOf(g)} takes no stitches`);
      if (seams && seams !== 'none' && !seamsFor(g.recipe)) throw new Error(`${labelOf(g)} has no seams to stitch`);
      if (colour != null && !HEX.test(colour)) throw new Error('a colour is #rrggbb');
      const from = was || NO_STITCH, at = colour === null ? null : (colour ?? from.color ?? null);
      const next = { edges: edges ?? from.edges, seams: seams ?? from.seams, length: Math.round(clamp(Number(length ?? from.length ?? STITCH_LENGTH.default) || STITCH_LENGTH.default, STITCH_LENGTH.min, STITCH_LENGTH.max) * 1e4) / 1e4, ...(at ? { color: at.toLowerCase() } : {}) };
      if (JSON.stringify(next) === JSON.stringify(was) || (!was && next.edges === 'none' && next.seams === 'none')) return was ? { ...was } : null;
      const slid = edges == null && seams == null;
      change(`${labelOf(g)} stitches`, () => { look.stitch = next; }, coalesce && slid ? `${id}:stitch` : null);
      return { ...next };
    },
    /**
     * A picture put on one place of the cloth, over what is there: `picture` ({ id, png }, ./pictures.js) or `image` (the
     * id of one the outfit holds), at `spot` ({ at, facing, up }, ./spots.js), `width` in metres, `turn` in degrees. → its
     * number in the garment's list
     */
    addPlaced(id, { picture = null, image = null, spot, width, turn } = {}) {
      const g = garment(id), look = g.recipe.look, list = look.placed || [];
      if (list.length >= PLACED_MAX) throw new Error(`a garment has ${PLACED_MAX} pictures at most`);
      const place = spotOf(spot);
      if (picture) hold(picture); else if (!state.pictures[image]) throw new Error('the outfit doesn\'t hold that picture');
      change(`${labelOf(g)} picture on`, () => { look.placed = [...list, { image: picture ? picture.id : image, ...place, width: widthOf(width), turn: turnOf(turn) }]; });
      return list.length;
    },
    /**
     * Changes a picture that was put on: where it is, how wide, its turn, or the picture itself. coalesce: false for a step
     * of its own, or a name: every change under one name is one step (a drag).
     * @param {string} id
     * @param {number} index
     * @param {{ spot?: any, width?: number, turn?: number, picture?: { id: string, png: Uint8Array } }} set
     * @param {{ coalesce?: boolean | string }} o
     */
    setPlaced(id, index, { spot, width, turn, picture } = {}, { coalesce = true } = {}) {
      const g = garment(id), look = g.recipe.look, list = placedOf(g, index), was = list[index];
      const next = { ...was, ...(spot ? spotOf(spot) : {}), ...(width != null ? { width: widthOf(width) } : {}), ...(turn != null ? { turn: turnOf(turn) } : {}) };
      if (picture) { hold(picture); next.image = picture.id; }
      if (JSON.stringify(next) === JSON.stringify(was)) return;
      const what = picture ? 'other picture' : spot ? 'picture moved' : width != null ? 'picture width' : 'picture turn';
      change(`${labelOf(g)} ${what}`, () => { look.placed = list.map((p, i) => (i === index ? next : p)); }, typeof coalesce === 'string' ? `hold:${coalesce}` : coalesce && !picture ? `${id}:placed:${index}:${what}` : null);
    },
    removePlaced(id, index) {
      const g = garment(id), look = g.recipe.look, list = placedOf(g, index);
      change(`${labelOf(g)} picture off`, () => { const left = list.filter((_, i) => i !== index); if (left.length) look.placed = left; else delete look.placed; });
    },
    /**
     * What is painted on the garment's sheet: { part: { id, png, rect } } (./sheet.js paintFrom), in place of what was; null
     * for none. hold: what is being painted now, by name (./painting.js): all of it is one undo step, however long it takes.
     */
    setPaint(id, paint, { hold: held = null } = {}) {
      const g = garment(id), look = g.recipe.look, parts = Object.entries(paint || {});
      for (const [part, p] of parts) if (!/^[a-z]+$/.test(part) || !Array.isArray(p?.rect) || p.rect.length !== 4) throw new Error('paint is given as { part: { id, png, rect } }');
      for (const [, p] of parts) hold(p);
      const next = parts.length ? Object.fromEntries(parts.map(([part, p]) => [part, { image: p.id, rect: [...p.rect] }])) : null;
      if (JSON.stringify(next) === JSON.stringify(look.paint || null)) return;
      const was = Object.values(look.paint || {}).map((p) => p.image);
      change(`${labelOf(g)} ${next ? 'painted' : 'paint off'}`, () => { if (next) look.paint = next; else delete look.paint; }, held ? `hold:paint:${held}` : null);
      if (held) letGo(was);
    },
    /** The edges that take the trim band, of those the garment has; null, or all of them, for every edge. */
    setTrimAt(id, edges) {
      const g = garment(id), look = g.recipe.look;
      const has = edgesFor(g.recipe);
      if (edges != null && (!Array.isArray(edges) || edges.some((e) => !has.includes(e)))) throw new Error(`${labelOf(g)}'s edges are ${has.join(', ')}`);
      const next = edges == null || has.every((e) => edges.includes(e)) ? null : has.filter((e) => edges.includes(e));
      const was = Array.isArray(look.trimAt) ? has.filter((e) => look.trimAt.includes(e)) : null;
      if ((was === null) === (next === null) && (was === null || was.join() === next.join())) return;
      change(`${labelOf(g)} trim edges`, () => { if (next) look.trimAt = next; else delete look.trimAt; });
    },
    rename(id, name) {
      const g = garment(id);
      const v = String(name).trim();
      if (!v || v === g.recipe.name) return;
      change(`Rename ${labelOf(g)}`, () => { g.recipe.name = v; });
    },
    setName(name) {
      const v = String(name).trim();
      if (!v || v === state.name) return;
      change('Rename the outfit', () => { state.name = v; });
    },
    undo() {
      const step = undoList.pop();
      if (!step) return false;
      redoList.push({ label: step.label, before: snapshot() });
      restore(step.before);
      last = null; state.dirty = true; state.changes++;
      labels();
      return true;
    },
    redo() {
      const step = redoList.pop();
      if (!step) return false;
      undoList.push({ label: step.label, before: snapshot() });
      restore(step.before);
      last = null; state.dirty = true; state.changes++;
      labels();
      return true;
    },
    toFile() {
      const file = { format: OUTFIT_FORMAT, version: OUTFIT_VERSION, name: state.name, garments: state.garments.map((g) => copy(g.recipe)) };
      if (state.garments.some((g) => state.items[g.id])) file.items = state.garments.map((g) => (state.items[g.id] ? { ...state.items[g.id] } : null));
      if (state.worn.length) file.worn = [...state.worn];
      // the pictures the garments' looks name (as a pattern now, or kept from before another was chosen)
      const named = [...new Set(state.garments.flatMap((g) => [g.recipe.look?.pattern?.image, ...picturesIn(g.recipe.look).map((p) => p.id)]).filter((x) => typeof x === 'string' && state.pictures[x]))].sort();
      if (named.length) file.pictures = Object.fromEntries(named.map((x) => [x, state.pictures[x]]));
      return file;
    },
    /** Which item each garment was made into ({ garmentId: { id, revision, created } }) and the ids worn on the
     * Avatar Editor's character. Not an undo step (undo never gives an item an older revision); marks the outfit
     * changed, as it is kept in the file. */
    setItems(refs, worn) {
      // a null ref forgets that garment's item (a garment since taken out)
      const items = Object.fromEntries(Object.entries({ ...state.items, ...refs }).filter(([, r]) => r));
      if (JSON.stringify(items) === JSON.stringify(state.items) && JSON.stringify(worn) === JSON.stringify(state.worn)) return;
      state.items = items; state.worn = [...worn];
      state.dirty = true; state.changes++;
    },
    /** Opens an outfit file (its object or its text). Recipes with errors are refused, with every finding named. */
    open(file) {
      let o = file;
      // (text that is not JSON is said in our words, not the parser's)
      if (typeof file === 'string') { try { o = JSON.parse(file); } catch { throw new Error('not an outfit file (it does not read as JSON)'); } }
      if (o?.format !== OUTFIT_FORMAT) throw new Error('not an outfit file (its format is not vrmx-outfit)');
      if (o.version > OUTFIT_VERSION) throw new Error(`this outfit file is version ${o.version}, newer than this designer reads (${OUTFIT_VERSION})`);
      if (!Array.isArray(o.garments)) throw new Error('an outfit file lists its garments');
      const bad = o.garments.flatMap((r, i) => checkRecipe(r).filter((f) => f.severity === 'error').map((f) => `garment ${i + 1}, ${f.where}: ${f.message}`));
      if (bad.length) throw new Error(`the outfit has problems: ${bad.join('; ')}`);
      state.name = String(o.name || 'Untitled outfit');
      state.garments = o.garments.map((r) => ({ id: nextId(), recipe: copy(r) }));
      state.selected = state.garments[0]?.id ?? null;
      const ref = (x) => (x && typeof x.id === 'string' && Number.isInteger(x.revision) ? { id: x.id, revision: x.revision, created: String(x.created || '') } : null);
      state.items = Object.fromEntries(state.garments.map((g, i) => [g.id, ref(Array.isArray(o.items) ? o.items[i] : null)]).filter(([, r]) => r));
      state.worn = Array.isArray(o.worn) ? o.worn.filter((x) => typeof x === 'string') : [];
      // its pictures: each under an id of the right shape, as base64 of no more than a kept picture's bytes. One that
      // isn't is left out, and the garment that names it says so (findings)
      const held = o.pictures && typeof o.pictures === 'object' && !Array.isArray(o.pictures) ? o.pictures : {};
      const once = new Set(o.garments.flatMap((r) => picturesIn(r.look)).filter((p) => p.large).map((p) => p.id)), most = (x) => Math.ceil((once.has(x) ? PAINT_MAX.bytes : PICTURE_BYTES_MAX) / 3) * 4;
      state.pictures = Object.fromEntries(Object.entries(held).filter(([x, b]) => PICTURE_ID.test(x) && typeof b === 'string' && b.length <= most(x) && readable(b, once.has(x))));
      undoList.length = 0; redoList.length = 0; last = null;
      state.dirty = false;
      labels();
      return state.garments.map((g) => g.id);
    },
    /**
     * The outfit is kept where the person keeps it. With `mark` (state.changes when what was kept was taken), only if
     * nothing changed since: a change made while a save was writing stays unsaved.
     * @param {number | null} [mark]
     */
    markSaved(mark = null) { if (mark == null || mark === state.changes) state.dirty = false; },
    /**
     * The open outfit is put aside, its undo steps with it, so that another can be open for a while. → { file (what a
     * save of it writes), name, dirty (to be cleared when it is saved meanwhile), changes (what the count was then),
     * back() }: back() opens it again in place of that other one.
     */
    setAside() {
      const held = { ...snapshot(), items: copy(state.items), worn: [...state.worn], pictures: { ...state.pictures }, undo: [...undoList], redo: [...redoList] };
      const aside = {
        file: commands.toFile(), name: state.name, dirty: state.dirty, changes: state.changes,
        back() {
          restore(held);
          Object.assign(state, { name: aside.name, dirty: aside.dirty, items: held.items, worn: held.worn, pictures: held.pictures });
          undoList.splice(0, Infinity, ...held.undo); redoList.splice(0, Infinity, ...held.redo); last = null;
          state.changes++; // (a save that was being written when it was put aside is of another count)
          labels();
        },
      };
      return aside;
    },
    /**
     * Garments of this outfit that were changed elsewhere, as items on a character: [{ id: the item's, was: its recipe
     * before, recipe, ref: { id, revision, created }, pictures }]. A garment that was made into that item, and is still
     * the recipe it was then, becomes the changed one; one changed here since stays. One undo step. → how many
     */
    takeOver(changes) {
      const found = changes.flatMap((c) => state.garments.filter((g) => state.items[g.id]?.id === c.id && JSON.stringify(g.recipe) === JSON.stringify(c.was)).map((g) => ({ g, c })));
      if (!found.length) return 0;
      if (found.some(({ c }) => JSON.stringify(c.was) !== JSON.stringify(c.recipe))) change(found.length === 1 ? `${labelOf(found[0].g)}, changed on the character` : 'Garments changed on the character', () => {
        for (const { g, c } of found) { g.recipe = copy(c.recipe); Object.assign(state.pictures, c.pictures || {}); }
      });
      commands.setItems(Object.fromEntries(found.map(({ g, c }) => [g.id, c.ref])), state.worn);
      return found.length;
    },
    /** What is kept on this computer between visits: the outfit file and whether it has changed since it was saved. */
    kept() { return { outfit: commands.toFile(), dirty: state.dirty }; },
    /** Opens what kept() gave, unsaved changes still marked as unsaved. */
    restore(kept) {
      if (!kept?.outfit) throw new Error('nothing kept');
      const ids = commands.open(kept.outfit);
      state.dirty = kept.dirty !== false;
      return ids;
    },
  };

  // the pictures the garments' looks paint with now, of those the outfit holds: { id: whether it may be a larger one }
  const painted = () => {
    const out = {};
    for (const g of state.garments) for (const { id, large } of picturesIn(g.recipe.look)) if (state.pictures[id]) out[id] = large || !!out[id];
    return out;
  };
  return {
    state,
    commands,
    recipes: () => state.garments.map((g) => g.recipe),
    unders: () => underOf(state.garments.map((g) => g.recipe)),
    findings: (id) => {
      const r = garment(id).recipe, out = checkRecipe(r), look = r.look || {}, missing = (where, message) => out.push({ severity: 'error', where, code: 'outfit.picture-missing', message });
      if (look.pattern?.type === 'image' && !state.pictures[look.pattern.image]) missing('/look/pattern/image', 'its picture is not in this outfit: choose it again');
      (look.placed || []).forEach((p, i) => { if (!state.pictures[p.image]) missing(`/look/placed/${i}/image`, 'a picture put on it is not in this outfit: choose another, or take it off'); });
      for (const [part, p] of Object.entries(look.paint || {})) if (!state.pictures[p.image]) missing(`/look/paint/${part}/image`, 'its paint is not in this outfit: open its painted sheet again, or take the paint off');
      // a character can't wear it with a garment later in the list (one item in a slot; a dress takes the place of a
      // top and of a skirt or trousers, though a top over a top is worn over it, D50; trousers and leggings take each other's place: VRMX-A §7.2), so Use on Avatar
      // would leave it off: said here, before
      const at = state.garments.findIndex((g) => g.id === id);
      const off = wornInOrder(state.garments.map((g) => g.recipe)).off.find((o) => o.index === at);
      if (off) out.push({ severity: 'warning', where: '', code: 'outfit.wear.left-off', message: `a character can't wear it with ${labelOf(state.garments[off.by])}: Use on Avatar leaves it off` });
      return out;
    },
    pictures: () => Object.fromEntries(Object.keys(painted()).map((x) => [x, fromBase64(state.pictures[x])])),
    tiles: () => Object.fromEntries(Object.entries(painted()).map(([x, large]) => [x, tileOf(state.pictures[x], () => fromBase64(state.pictures[x]), large)])),
    pictureUrl: (id) => (state.pictures[id] ? `data:image/png;base64,${state.pictures[id]}` : null),
    labelOf,
    liesOf,
  };
}
