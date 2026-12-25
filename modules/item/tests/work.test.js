// What is worked on a garment's cloth by hand (src/outfit/work.js, spots.js, sheet.js): stitches, pictures put on and paint,
// through the outfit's commands, the catalogue's, and into the item and back.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bakePart, buildOutfit, needsBake, outfitBody, partLooks, picturesOfItem, recipeOfItem, PLACED_MAX, PRESET_IDS, STITCH_LENGTH } from '@vrmxa-core/outfit/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { decodePng, encodePng } from '@vrmxa-core/edit/png.js';
import { createOutfit, seamsFor, stitchEdgesFor, threadFor } from '../src/outfit/doc.js';
import { catalogRows, runCatalog } from '../src/outfit/catalog.js';
import { exportItems } from '../src/outfit/export.js';
import { keptPicture } from '../src/outfit/pictures.js';
import { fromBase64, toBase64 } from '../src/outfit/project.js';
import { isFlattened, layoutOf, paintFrom, sheetPixels } from '../src/outfit/sheet.js';
import { SIDES, nearestCloth, sideSpot } from '../src/outfit/spots.js';
import { changesOf, openVisit } from '../src/outfit/visit.js';
import { createWork, isSheetName, sheetName, sideOf } from '../src/outfit/work.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const specVrm = readFileSync(`${spec}assets/spec/spec.vrm`);
let model, body;
beforeAll(() => { model = parseGlb(new Uint8Array(specVrm)); body = outfitBody(model); });

/** One colour, or by quarters. */
function picture(size, colours) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set(colours[(y * 2 >= size ? 2 : 0) + (x * 2 >= size ? 1 : 0)], (y * size + x) * 4);
  return { width: size, height: size, data };
}
const RED = [220, 30, 30, 255], BLUE = [30, 60, 220, 255], CLEAR = [0, 0, 0, 0], logo = picture(64, [RED, BLUE, BLUE, CLEAR]);
const plain = (g) => ({ id: g.id, recipe: JSON.parse(JSON.stringify(g.recipe)) });
function wearing(...presets) {
  const outfit = createOutfit(), ids = outfit.commands.newOutfit({ presets });
  const built = (id) => { const g = outfit.state.garments.map(plain); return buildOutfit(body, g.map((x) => x.recipe))[g.findIndex((x) => x.id === id)]; };
  const work = createWork({ outfit, built, take: (s, max) => keptPicture(s, max), draw: (b, layout, paint) => { const p = sheetPixels(b, layout, paint); return pngOf(p); } });
  return { outfit, ids, built, work, c: outfit.commands };
}
const pngOf = (p) => encodePng(p);
const ctxOf = ({ outfit, work }) => ({ outfit, views: ['front'], view: 'front', panels: ['look'], panel: 'look', menus: [], act: {
  setPicture: async () => '', addPicture: (id, b64, o) => work.addPicture(id, logo, o), changePicture: (id, i, { source, ...o }, p) => work.changePicture(id, i, { ...o, source: source ? logo : null }, p),
  saveSheet() {}, openSheet: async (id, b64) => work.openSheet(id, decodePng(fromBase64(b64))) } });

describe('stitches', () => {
  it('are one step each, keep to what the garment has, and follow the cloth\'s colour until one is chosen', () => {
    const { outfit, ids: [tee, hat], c } = wearing('tshirt', 'beanie'), look = () => outfit.state.garments[0].recipe.look;
    expect(c.setStitch(tee, { edges: 'none' })).toBe(null); // nothing asked for: nothing written
    expect(look().stitch).toBeFalsy();
    c.setStitch(tee, { edges: 'double' });
    expect(look().stitch).toEqual({ edges: 'double', seams: 'none', length: STITCH_LENGTH.default });
    expect(outfit.state.undoLabel).toMatch(/stitches$/);
    for (const length of [0.003, 0.0051, 5]) c.setStitch(tee, { length });
    expect(look().stitch.length).toBe(STITCH_LENGTH.max);
    c.setStitch(tee, { colour: '#FFCC00' });
    expect(look().stitch.color).toBe('#ffcc00');
    c.setStitch(tee, { colour: null }, { coalesce: false });
    expect(look().stitch).not.toHaveProperty('color');
    c.undo(); c.undo(); // the reset, then the slider and the colour as one
    expect(look().stitch).toEqual({ edges: 'double', seams: 'none', length: STITCH_LENGTH.default });
    expect(() => c.setStitch(tee, { edges: 'wavy' })).toThrow(/none, single/);
    expect(() => c.setStitch(hat, { seams: 'single' })).toThrow(/no seams/);
    expect(seamsFor(outfit.recipes()[0])).toBe(true);
    expect(stitchEdgesFor(outfit.recipes()[0])).toContain('hem');
    expect(threadFor(outfit.recipes()[0])).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('pictures put on', () => {
  it('are put on a side, moved, turned, swapped and taken off, each one undo step', async () => {
    const t = wearing('tshirt'), [tee] = t.ids, placed = () => t.outfit.state.garments[0].recipe.look.placed;
    expect(await t.work.addPicture(tee, logo)).toBe(0);
    expect(await t.work.addPicture(tee, logo, { side: 'back', width: 0.3, turn: 20 })).toBe(1);
    expect(t.work.picturesOn(tee)).toMatchObject([{ index: 0, on: 'Front', width: 0.16, turn: 0, held: true }, { index: 1, on: 'Back', side: 'back', width: 0.3, turn: 20 }]);
    const was = JSON.parse(JSON.stringify(placed()[0]));
    await t.work.changePicture(tee, 0, { across: 0.03, up: -0.05 }, { coalesce: false });
    expect(placed()[0].at[0] - was.at[0]).toBeGreaterThan(0.02); // to the onlooker's right is her left, +x
    expect(placed()[0].at[1] - was.at[1]).toBeLessThan(-0.035);
    t.c.undo();
    expect(placed()[0]).toEqual(was);
    await t.work.changePicture(tee, 0, { side: 'left' });
    expect(t.work.picturesOn(tee)[0].on).toBe('Left sleeve');
    t.c.removePlaced(tee, 0);
    expect(t.work.picturesOn(tee).map((p) => p.on)).toEqual(['Back']);
    t.c.removePlaced(tee, 0);
    expect(placed()).toBeUndefined();
    t.c.undo();
    expect(placed().length).toBe(1);
    await expect(t.work.changePicture(tee, 5, { turn: 3 })).rejects.toThrow(/no picture 5/);
    for (let i = 1; i < PLACED_MAX; i++) t.c.addPlaced(tee, { image: placed()[0].image, spot: was });
    expect(() => t.c.addPlaced(tee, { image: placed()[0].image, spot: was })).toThrow(/12 pictures at most/);
  });

  it('a drag is one step, however long it is held', async () => {
    let now = 0;
    const outfit = createOutfit({ now: () => now }), [tee] = outfit.commands.newOutfit({ presets: ['tshirt'] }), b = buildOutfit(body, outfit.recipes().map((r) => JSON.parse(JSON.stringify(r))))[0];
    outfit.commands.addPlaced(tee, { picture: await keptPicture(logo), spot: sideSpot(b, 'front') });
    const at = () => outfit.state.garments[0].recipe.look.placed[0].at, was = [...at()];
    for (let i = 1; i < 6; i++) { now += 1500; outfit.commands.setPlaced(tee, 0, { spot: { at: [0.01 * i, 1.1, 0.1], facing: [0, 0, 1], up: [0, 1, 0] } }, { coalesce: 'drag 1' }); }
    now += 10; outfit.commands.setPlaced(tee, 0, { spot: { at: [0, 1, 0.1], facing: [0, 0, 1], up: [0, 1, 0] } }, { coalesce: 'drag 2' });
    outfit.commands.undo(); expect(at()).toEqual([0.05, 1.1, 0.1]);
    outfit.commands.undo(); expect([...at()]).toEqual(was);
  });

  it('every garment has a place for one on each side, on its own cloth', () => {
    for (const preset of PRESET_IDS) {
      const t = wearing(preset);
      const b = t.built(t.ids[0]);
      for (const side of SIDES) {
        const s = sideSpot(b, side), near = nearestCloth(b, s.at, s.facing, -2);
        expect(Math.hypot(...near.at.map((x, k) => x - s.at[k])), `${preset} ${side}`).toBeLessThan(0.002);
        if (['tshirt', 'skirt', 'robe', 'pants'].includes(preset)) expect(sideOf(s).side, `${preset} ${side}`).toBe(side);
      }
    }
  });
});

describe('paint', () => {
  it('goes to the sheet and back, in place, and off again', async () => {
    const t = wearing('tshirt'), [tee] = t.ids, b = t.built(tee), layout = layoutOf(b);
    const { name, png } = t.work.saveSheet(tee);
    expect(name).toBe(sheetName(t.outfit.labelOf(t.outfit.state.garments[0])));
    expect(isSheetName(name)).toBe(true);
    const sheet = decodePng(png), S = sheet.width, pl = layout.places.find((p) => p.part === 'shell');
    await expect(t.work.openSheet(tee, sheet)).rejects.toThrow(/nothing is painted/); // the lines are not paint
    // a green square in the middle of the shirt
    const cx = Math.round(pl.x + pl.w * 0.25), cy = Math.round(pl.y + pl.h * 0.6);
    for (let y = -60; y < 60; y++) for (let x = -60; x < 60; x++) sheet.data.set([20, 200, 60, 255], ((cy + y) * S + cx + x) * 4);
    expect(await t.work.openSheet(tee, sheet)).toEqual(['shell']);
    const g = plain(t.outfit.state.garments[0]), look = partLooks(g.recipe.look, b.parts)[0];
    expect(needsBake(look)).toBe(true);
    const baked = bakePart(b.parts[0], look, { pictures: t.outfit.tiles() });
    let green = 0; for (let i = 0; i < baked.rgb.length; i += 3) if (baked.rgb[i + 1] > 150 && baked.rgb[i] < 90) green++;
    expect(green).toBeGreaterThan(500);
    // saved again, the sheet holds it at the same place
    const again = decodePng(t.work.saveSheet(tee).png), o = (cy * S + cx) * 4;
    expect([...again.data.slice(o, o + 4)]).toEqual([20, 200, 60, 255]);
    // an empty sheet takes it off; so does the button, and undo brings it back
    expect(await t.work.openSheet(tee, { width: S, height: S, data: new Uint8ClampedArray(S * S * 4) })).toEqual([]);
    expect(t.outfit.state.garments[0].recipe.look.paint).toBeUndefined();
    t.c.undo();
    expect(Object.keys(t.outfit.state.garments[0].recipe.look.paint)).toEqual(['shell']);
  });

  it('a sheet saved without its clear ground, or of another shape, is refused in words', async () => {
    const t = wearing('tshirt'), b = t.built(t.ids[0]), layout = layoutOf(b), S = 1024, white = new Uint8ClampedArray(S * S * 4).fill(255);
    expect(isFlattened(b, layout, { width: S, height: S, data: white })).toBe(true);
    await expect(paintFrom(b, layout, { width: S, height: S, data: white })).rejects.toThrow(/clear ground is gone/);
    await expect(paintFrom(b, layout, { width: 100, height: 50, data: new Uint8ClampedArray(20000) })).rejects.toThrow(/as wide as it is high/);
    // a shirt painted one colour all over, its ground still clear, is taken
    const px = sheetPixels(b, layout); for (let i = 0; i < px.data.length; i += 4) if (!px.data[i + 3]) px.data.set([255, 255, 255, 255], i);
    px.data.fill(0, 0, 400);
    expect(isFlattened(b, layout, px)).toBe(false);
  });
});

describe('the work in files, items and commands', () => {
  it('is kept in the outfit file and in the item, and an item is opened with it', async () => {
    const t = wearing('tshirt', 'skirt'), [tee, skirt] = t.ids;
    t.c.setStitch(tee, { edges: 'double', seams: 'single' });
    await t.work.addPicture(tee, logo, { width: 0.1 });
    const sheet = decodePng(t.work.saveSheet(skirt).png), pl = layoutOf(t.built(skirt)).places[0];
    for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) sheet.data.set([250, 200, 20, 255], ((Math.round(pl.y + pl.h / 2) + y) * sheet.width + Math.round(pl.x + pl.w / 2) + x) * 4);
    await t.work.openSheet(skirt, sheet);
    const file = JSON.parse(JSON.stringify(t.c.toFile()));
    expect(Object.keys(file.pictures).length).toBe(2);
    const p = createOutfit(), ids = p.commands.open(file);
    expect(p.commands.toFile()).toEqual(file);
    expect(ids.flatMap((id) => p.findings(id)).filter((f) => f.severity === 'error')).toEqual([]);
    // without its pictures it opens, and says for each what is missing
    const q = createOutfit(), qs = q.commands.open({ ...file, pictures: {} });
    expect(qs.flatMap((id) => q.findings(id)).filter((f) => f.code === 'outfit.picture-missing').map((f) => f.where)).toEqual(['/look/placed/0/image', '/look/paint/skirt/image']);

    const meta = { authors: ['A tester'], licenseUrl: 'https://vrm.dev/licenses/1.0/' }, garments = t.outfit.state.garments.map(plain);
    await expect(exportItems(model, garments, { meta, body, pictures: {} })).rejects.toThrow(/picture/);
    const out = await exportItems(model, garments, { meta, body, pictures: t.outfit.pictures() });
    for (const [i, { bytes, findings }] of out.entries()) {
      expect(findings.filter((f) => f.severity === 'error')).toEqual([]);
      expect((await recipeOfItem(bytes)).recipe.look).toEqual(garments[i].recipe.look);
      expect(Object.keys(await picturesOfItem(bytes)).length).toBe(1);
    }
    // worn, and opened again from the Clothes panel: the same garments with their pictures, nothing changed yet
    const items = await Promise.all(out.map(async ({ bytes }) => ({ bytes, id: (await (await import('@vrmxa-core/vrmxw.js')).readItem(bytes)).manifest.id })));
    const v = await openVisit(items, items[0].id), o = createOutfit(), vs = o.commands.open(v.file), of = Object.fromEntries(vs.map((x, i) => [x, v.kept[i]]));
    expect(Object.keys(o.pictures()).length).toBe(2);
    expect(changesOf({ of }, o.state.garments.map(plain)).ids).toEqual([]);
    o.commands.removePlaced(vs[0], 0);
    // (the skirt over it too, as with any change to the shirt's look: its item keeps the recipe of what it lies over)
    expect(changesOf({ of }, o.state.garments.map(plain)).ids).toContain(vs[0]);
  }, 60000);

  it('the catalogue lists it for the selected garment and runs it', async () => {
    const t = wearing('tshirt'), ctx = ctxOf(t), rows = () => Object.fromEntries(catalogRows(ctx).map((r) => [r.id, r])), look = () => t.outfit.state.garments[0].recipe.look;
    expect(rows()['garment.stitchEdges']).toMatchObject({ value: 'none', enabled: true });
    expect(rows()['garment.stitchLength'].enabled).toBe(false);
    expect(rows()).not.toHaveProperty(['garment.changePicture']);
    expect(runCatalog('garment.stitchSeams', { value: 'zigzag' }, ctx)).toEqual({ ran: true });
    expect(runCatalog('garment.stitchLength', { value: 0.006 }, ctx)).toEqual({ ran: true, value: 0.006 });
    expect(look().stitch).toEqual({ edges: 'none', seams: 'zigzag', length: 0.006 });
    const b64 = toBase64((await keptPicture(logo)).png);
    expect(await runCatalog('garment.addPicture', { value: b64, side: 'back', width: 0.2 }, ctx)).toEqual({ ran: true, value: 0 });
    expect(rows()['garment.addPicture'].display).toBe('0: Back, 20 cm wide');
    expect(await runCatalog('garment.changePicture', { index: 0, turn: 45, up: 0.05 }, ctx)).toEqual({ ran: true });
    expect(look().placed[0].turn).toBe(45);
    expect(await runCatalog('garment.changePicture', { index: 3, turn: 45 }, ctx)).toMatchObject({ ran: false });
    expect(runCatalog('garment.addPicture', { value: 5 }, ctx)).toMatchObject({ ran: false });
    expect(runCatalog('garment.removePicture', { index: 0 }, ctx)).toEqual({ ran: true });
    expect(rows()['garment.paintOff'].enabled).toBe(false);
    const sheet = decodePng(t.work.saveSheet(t.ids[0]).png); sheet.data.fill(255);
    for (let i = 0; i < sheet.data.length; i += 4) if (i % 7) sheet.data[i + 3] = 200;
    expect(await runCatalog('garment.paint', { value: toBase64(pngOf(sheet)) }, ctx)).toMatchObject({ ran: true, value: expect.arrayContaining(['shell']) });
    expect(runCatalog('garment.paintOff', {}, ctx)).toEqual({ ran: true });
    expect(look().paint).toBeUndefined();
    for (const r of catalogRows(ctx)) expect(r.schema.type, r.id).toBe('object');
  }, 30000);
});

describe('painting in a host\'s own picture editor', () => {
  // what an editor gives back: the paint it was given, with a square of a colour on the front of the body
  const ready = (...presets) => {
    const w = wearing(...presets), parts = (b, layout, paint, cloth) => ({ paint: pngOf(sheetPixels(b, layout, paint, null, { lines: false })), guide: pngOf(sheetPixels(b, layout, null, null, { cloth })) });
    return { ...w, work: createWork({ outfit: w.outfit, built: w.built, take: (s, max) => keptPicture(s, max), draw: () => new Uint8Array(), drawParts: parts }) };
  };
  const dab = (sheet, layout, part, colour, size = 40) => {
    const p = decodePng(sheet), pl = layout.places.find((x) => x.part === part), data = new Uint8ClampedArray(p.data), x0 = Math.round(pl.x + pl.w / 2), y0 = Math.round(pl.y + pl.h / 2);
    for (let y = y0; y < y0 + size; y++) for (let x = x0; x < x0 + size; x++) data.set(colour, (y * p.width + x) * 4);
    return { width: p.width, height: p.height, data };
  };
  const paintOn = (w, id) => w.outfit.state.garments.find((g) => g.id === id).recipe.look.paint;

  it('hands over the paint alone, and what helps to paint apart from it', () => {
    const w = ready('tshirt'), [tee] = w.ids; w.c.setColour(tee, 'base', '#336699');
    const s = w.work.startPainting(tee), paint = decodePng(s.paint), guide = decodePng(s.guide);
    expect(s.title).toBe(w.outfit.labelOf(w.outfit.state.garments[0]));
    expect(paint.data.every((v) => v === 0)).toBe(true);
    const seen = new Set(); for (let i = 0; i < guide.data.length; i += 4) if (guide.data[i + 3]) seen.add([...guide.data.slice(i, i + 3)].join());
    expect(seen).toEqual(new Set(['51,102,153', '120,128,140'])); // the cloth's colour, and the lines
  }, 60000);

  it('is one undo step however often it comes, and keeps only the paint that is worn', async () => {
    const w = ready('tshirt'), [tee] = w.ids, s = w.work.startPainting(tee), layout = layoutOf(w.built(tee)), n = () => Object.keys(w.outfit.state.pictures).length;
    for (const [k, colour] of [RED, BLUE, [10, 200, 90, 255]].entries()) {
      expect((await w.work.paintSheet(s.id, dab(s.paint, layout, 'shell', colour, 40 + k))).parts).toEqual(['shell']);
      expect(n()).toBe(1);
    }
    expect(w.outfit.state.undoLabel).toMatch(/painted$/);
    // the same sheet goes on, with the paint in it; another change in between makes a step of its own
    const again = w.work.startPainting(tee); expect(again.id).toBe(s.id); expect(decodePng(again.paint).data.some((v) => v > 0)).toBe(true);
    w.c.setColour(tee, 'base', '#101010');
    await w.work.paintSheet(s.id, dab(s.paint, layout, 'shell', RED));
    expect(n()).toBe(2); // (the one before the colour is an undo step's)
    w.c.undo(); expect(paintOn(w, tee)).toBeTruthy(); w.c.undo(); w.c.undo(); expect(paintOn(w, tee)).toBeFalsy();
    w.c.redo(); expect(w.outfit.state.pictures[paintOn(w, tee).shell.image]).toBeTruthy();
    // an empty sheet takes the paint off
    const blank = { width: layout.size, height: layout.size, data: new Uint8ClampedArray(layout.size ** 2 * 4) };
    expect(await w.work.paintSheet(s.id, blank)).toEqual({ ok: true, parts: [] }); expect(paintOn(w, tee)).toBeFalsy();
  }, 120000);

  it('keeps to its garment: another cut, a second sheet, a garment that is gone', async () => {
    const w = ready('tshirt', 'pants'), [tee, legs] = w.ids, s = w.work.startPainting(tee), layout = layoutOf(w.built(tee)), one = dab(s.paint, layout, 'shell', RED), t = w.work.startPainting(legs);
    expect(t.id).not.toBe(s.id);
    await w.work.paintSheet(s.id, one); expect(paintOn(w, legs)).toBeFalsy();
    // cut otherwise since, the paint still goes to the same cloth
    w.c.setValue(tee, 'length', 0.9); await w.work.paintSheet(s.id, dab(s.paint, layout, 'shell', BLUE)); expect(Object.keys(paintOn(w, tee))).toEqual(['shell']);
    // taken off in the meantime: the sheet that is open isn't what she wears, so another one is begun and the old one is done with
    w.c.setPaint(tee, null); const next = w.work.startPainting(tee); expect(next.id).not.toBe(s.id);
    expect((await w.work.paintSheet(s.id, one)).stopped).toMatch(/Paint Details again/); expect(paintOn(w, tee)).toBeFalsy();
    w.c.remove(tee); expect((await w.work.paintSheet(next.id, one)).stopped).toMatch(/isn’t open/);
    await expect(w.work.paintSheet(t.id, { width: 64, height: 32, data: new Uint8ClampedArray(64 * 32 * 4) })).rejects.toThrow(/square/);
  }, 120000);
});
