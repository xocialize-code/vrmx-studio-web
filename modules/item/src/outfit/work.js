// What is done to a garment's cloth by hand: pictures put on it, moved and taken off, and its sheet saved and opened
// again. The Look panel, a drag on the stage, the command catalogue and the handle all go through here, and it goes
// through the outfit's own commands (./doc.js), so each is one undo step. In Node for the tests.
//
//   createWork({ outfit, built, take }) → { addPicture, changePicture, picturesOn, saveSheet, openSheet, startPainting, paintSheet }
//     built(id): the garment as it is built on the stage now, or null;  take(source, max) → { id, png } a picture as kept
import { PLACED_PICTURE_MAX } from '@vrmxa-core/outfit/index.js';
import { SIDES, nudgedSpot, sideSpot } from './spots.js';
import { SHEET_SUFFIX, layoutOf, paintFrom, readSheet, sheetParts, sheetPng } from './sheet.js';

const SIDE_NAMES = { front: 'Front', back: 'Back', left: 'Left side', right: 'Right side' };
const SLEEVE_NAMES = { left: 'Left sleeve', right: 'Right sleeve' };

/** Which side of the garment a placed picture is on (`left` is her left), and that in words. */
export function sideOf(placed) {
  const [x, , z] = placed.facing, sleeve = placed.up[0] !== 0;
  const side = sleeve ? (placed.at[0] > 0 ? 'left' : 'right') : Math.abs(x) > Math.abs(z) ? (x > 0 ? 'left' : 'right') : z >= 0 ? 'front' : 'back';
  return { side, name: sleeve ? SLEEVE_NAMES[side] : SIDE_NAMES[side] };
}

/** The file name a garment's sheet is saved under. */
export const sheetName = (label) => `${String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'garment'}${SHEET_SUFFIX}`;
export const isSheetName = (name) => String(name || '').toLowerCase().endsWith(SHEET_SUFFIX);

export function createWork({ outfit, built, take, draw = sheetPng, drawParts = sheetParts }) {
  const c = outfit.commands;
  // where each garment's parts lay on the sheet that was saved last: what is painted on it goes back to the same cloth,
  // also when the garment was cut otherwise since
  const layouts = new Map();
  // the sheets that are open in a host's own picture editor: { their id: { garment, layout, put: the paint it gave last } }
  const open = new Map();
  const paintNow = (id) => JSON.stringify(recipeOf(id).look.paint || null);
  const tilesOf = (id) => { const tiles = outfit.tiles(); return Object.fromEntries(Object.entries(recipeOf(id).look.paint || {}).filter(([, p]) => tiles[p.image]).map(([part, p]) => [part, { tile: tiles[p.image], rect: p.rect }])); };
  const labelOf = (id) => outfit.labelOf(outfit.state.garments.find((g) => g.id === id));
  const recipeOf = (id) => {
    const g = outfit.state.garments.find((x) => x.id === id);
    if (!g) throw new Error(`no garment "${id}" in the outfit`);
    return g.recipe;
  };
  const now = (id) => { recipeOf(id); const b = built(id); if (!b) throw new Error('the garment is not on the stage yet'); return b; };
  const sided = (id, side) => { if (!SIDES.includes(side)) throw new Error(`a side is one of ${SIDES.join(', ')}`); return sideSpot(now(id), side); };

  return {
    /** Puts a picture (a file, bytes, base64 or pixels) on a garment, on `side` or at `spot`. → its number in the list */
    async addPicture(id, source, { side = 'front', spot = null, width, turn } = {}) {
      const picture = await take(source, PLACED_PICTURE_MAX);
      return c.addPlaced(id, { picture, spot: spot || sided(id, side), width, turn });
    },
    /**
     * Changes one: another picture (`source`), another side, a step over the cloth (`across`, to the onlooker's right, and
     * `up`, in metres), its width in metres, its turn in degrees.
     */
    async changePicture(id, index, { source = null, side = null, spot = null, across = 0, up = 0, width, turn } = {}, o = {}) {
      const picture = source ? await take(source, PLACED_PICTURE_MAX) : undefined, was = recipeOf(id).look.placed?.[index];
      if (!was) throw new Error(`the garment has no picture ${index}`);
      let to = spot || (side ? sided(id, side) : undefined);
      if (across || up) {
        const at = JSON.parse(JSON.stringify(was));
        to = nudgedSpot(now(id), { ...at, ...(to || {}) }, across, up);
        if (!to) throw new Error('there is no cloth there');
      }
      c.setPlaced(id, index, { spot: to, width, turn, picture }, o);
    },
    /** The pictures on a garment, in words: [{ index, on, side, width, turn, image, held }]. */
    picturesOn: (id) => (recipeOf(id).look.placed || []).map((p, index) => ({ index, ...(({ side, name }) => ({ side, on: name }))(sideOf(p)), width: p.width, turn: p.turn || 0, image: p.image, held: !!outfit.state.pictures[p.image] })),
    /** A garment's sheet to paint on, with what is painted so far. → { name, png } */
    saveSheet(id) {
      const b = now(id), layout = layoutOf(b), png = draw(b, layout, tilesOf(id));
      layouts.set(id, layout);
      return { name: sheetName(labelOf(id)), png };
    },
    /** Takes in a painted sheet (a file, bytes, or pixels), in place of what was painted. → the parts that have paint now */
    async openSheet(id, file) {
      const pixels = file && typeof file === 'object' && 'width' in file && 'data' in file ? file : await readSheet(file);
      const b = now(id), layout = layouts.get(id) || layoutOf(b), paint = await paintFrom(b, layout, pixels), parts = Object.keys(paint);
      if (!parts.length && !recipeOf(id).look.paint) throw new Error('nothing is painted on the cloth: only what lies inside a line is taken');
      c.setPaint(id, parts.length ? paint : null);
      return parts;
    },
    /**
     * A garment's sheet for a host's own picture editor, which gives it back with every change (paintSheet).
     * → { id: the sheet's, title: the garment's name, paint, guide: PNGs (./sheet.js sheetParts) }. It is the sheet that
     * is open already as long as the parts lie as they did and the garment wears what was painted there last; else it is
     * another one, and the one before is done with: two sheets can't paint one garment.
     */
    startPainting(id) {
      const b = now(id), layout = layoutOf(b), was = [...open].find(([, p]) => p.garment === id);
      let sheet = was?.[0];
      if (!was || JSON.stringify(was[1].layout) !== JSON.stringify(layout) || was[1].put !== paintNow(id)) {
        if (was) open.delete(was[0]);
        sheet = `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        open.set(sheet, { garment: id, layout, put: paintNow(id) });
      }
      return { id: sheet, title: labelOf(id), ...drawParts(b, layout, tilesOf(id), recipeOf(id).look.colors?.base || '#ffffff') };
    },
    /** The garment a sheet belongs to, or null once it belongs to nothing. */
    garmentOf: (sheet) => { const g = open.get(sheet)?.garment; return outfit.state.garments.some((x) => x.id === g) ? g : null; },
    /**
     * What the sheet looks like now (a file, bytes, or pixels). An empty one takes the paint off. All that comes from one
     * sheet, with nothing else done in between, is one undo step.
     * → { ok: true, parts }, or { stopped: why } where the sheet belongs to nothing any more
     */
    async paintSheet(sheet, file) {
      const p = open.get(sheet), there = () => outfit.state.garments.some((g) => g.id === p.garment);
      if (!p) return { stopped: 'This sheet is no longer the garment’s. Choose Paint Details again.' };
      if (!there()) return { stopped: 'The garment isn’t open any more.' };
      const pixels = file && typeof file === 'object' && 'width' in file && 'data' in file ? file : await readSheet(file);
      if (pixels.width !== pixels.height) throw new Error('the sheet has to stay square');
      const paint = await paintFrom(now(p.garment), p.layout, pixels), parts = Object.keys(paint);
      if (!there()) return { stopped: 'The garment isn’t open any more.' };
      c.setPaint(p.garment, parts.length ? paint : null, { hold: sheet });
      p.put = paintNow(p.garment);
      return { ok: true, parts };
    },
  };
}
