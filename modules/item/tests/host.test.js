// The host seam (docs/item/HOST.md): an outfit as a project's files and back, a save marking only what it wrote, and
// the controls as commands (src/outfit/catalog.js), listed and run as an agent would through the Mac app.
import { describe, it, expect } from 'vitest';
import { createOutfit } from '../src/outfit/doc.js';
import { fromBase64, toBase64 } from '@/base64.js';
import { projectFiles, readProjectFiles, outfitText, PROJECT_FILE, DESIGN_FILE } from '../src/outfit/project.js';
import { catalogRows, runCatalog , PICTURE_BASE64_MAX } from '../src/outfit/catalog.js';
import { keptPicture } from '../src/outfit/pictures.js';

const text = (b64) => new TextDecoder().decode(fromBase64(b64));

describe('projects', () => {
  it('writes the outfit file as the web saves it, with a record that names the project, and reads both back', () => {
    const o = createOutfit();
    o.commands.newOutfit({ name: 'Day out', presets: ['dress', 'apron', 'boots'] });
    const file = o.commands.toFile();
    const { files, record } = projectFiles({ project: { id: 'p-1', created: null }, file, now: new Date('2026-12-08T10:00:00Z') });
    expect(Object.keys(files).sort()).toEqual([DESIGN_FILE, PROJECT_FILE].sort());
    expect(text(files[DESIGN_FILE])).toBe(outfitText(file));
    expect(record).toMatchObject({ format: 'vrmx-studio-outfit-design', version: 1, id: 'p-1', name: 'Day out', created: '2026-12-08T10:00:00.000Z' });
    const back = readProjectFiles(files);
    expect(back.record.id).toBe('p-1');
    expect(back.file).toEqual(file);
    // a later save keeps when it was made
    expect(projectFiles({ project: { id: 'p-1', created: record.created }, file, now: new Date('2026-12-09T00:00:00Z') }).record.created).toBe(record.created);
  });

  it('refuses what is not an outfit project, and files outside it', () => {
    const o = createOutfit();
    o.commands.newOutfit();
    const { files, record } = projectFiles({ project: { id: 'p-2' }, file: o.commands.toFile() });
    expect(() => readProjectFiles({})).toThrow(/no outfit.json/);
    const enc = (x) => toBase64(new TextEncoder().encode(JSON.stringify(x)));
    expect(() => readProjectFiles({ ...files, [PROJECT_FILE]: enc({ ...record, format: 'other' }) })).toThrow(/not an outfit project/);
    expect(() => readProjectFiles({ ...files, [PROJECT_FILE]: enc({ ...record, files: { outfit: '../x.json' } }) })).toThrow(/outside the project/);
    expect(() => readProjectFiles({ ...files, [PROJECT_FILE]: enc({ ...record, id: '' }) })).toThrow(/no id/);
  });

  it('a save marks the outfit saved only when nothing changed while it was written', () => {
    const o = createOutfit();
    o.commands.newOutfit();
    o.commands.setName('One');
    const mark = o.state.changes;
    o.commands.setName('Two'); // a change while the host writes
    o.commands.markSaved(mark);
    expect(o.state.dirty).toBe(true);
    o.commands.markSaved(o.state.changes);
    expect(o.state.dirty).toBe(false);
    o.commands.undo();
    expect(o.state.dirty).toBe(true);
  });
});

describe('the catalog', () => {
  const ctx = (o, more = {}) => ({
    outfit: o, menus: [{ id: 'itFile', label: 'File', items: [{ id: 'it-export-all', label: 'Export All Items…', key: '⇧⌘E', disabled: false }, { sep: true }, { id: 'it-undo', label: 'Undo', disabled: true }] }],
    view: 'front', views: ['front', 'side', 'face'], panel: 'outfit', panels: ['outfit', 'tailor', 'look', 'export'],
    act: { setView: () => {}, showPanel: () => {}, runMenu: (id) => { ctx.ran = id; }, newOutfit: (x) => o.commands.newOutfit(x) },
    ...more,
  });

  it('offers no new glasses, which VRMX Studio\'s 3D Builder makes, and still tailors those there are', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['longsleeve', 'glasses'] });
    o.commands.select(o.state.garments.find((g) => g.recipe.family === 'eyewear').id);
    const by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    const offered = by['outfit.add'].schema.properties.value.enum;
    expect(offered).toContain('tshirt'); expect(offered).toContain('headwear');
    for (const id of ['glasses', 'squareglasses', 'sunglasses', 'eyewear']) expect(offered).not.toContain(id);
    expect(by['garment.style'].schema.properties.value.enum).toEqual(['round', 'square']);
    expect(by['garment.length'].enabled).toBe(true);
  });

  it('lists the outfit, the selected garment\'s fields with their ranges and values, and the menus', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['skirt', 'witchhat'] });
    const rows = catalogRows(ctx(o));
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by['garment.select'].schema.properties.value.enum).toEqual(o.state.garments.map((g) => g.id));
    expect(by['garment.length']).toMatchObject({ kind: 'setting', params: '{"value":0..1}', enabled: true, menu: ['Tailor', 'Shape'] });
    expect(by['garment.pleats'].schema.properties.value).toMatchObject({ type: 'integer', minimum: 0, maximum: 24 });
    expect(by['garment.moveUp']).toMatchObject({ enabled: false, disabledReason: 'it is first' });
    expect(by['menu.it-export-all']).toMatchObject({ kind: 'dialog', shortcut: '⇧⌘E', menu: ['File'] });
    expect(by['menu.it-undo']).toBeUndefined(); // edit.undo stands for it
    expect(by['edit.undo']).toMatchObject({ enabled: false, disabledReason: 'nothing to undo' });
    // a tail's sway runs below 0: its row says so, and a command sets it there
    const t = createOutfit();
    t.commands.newOutfit({ presets: ['cattail'] });
    const sway = () => Object.fromEntries(catalogRows(ctx(t)).map((r) => [r.id, r]))['garment.sway'];
    expect(sway()).toMatchObject({ label: 'Sway', params: '{"value":-1..1}', value: 0.45, display: '45 % left', menu: ['Tailor', 'Shape'] });
    expect(sway().schema.properties.value).toMatchObject({ type: 'number', minimum: -1, maximum: 1 });
    expect(runCatalog('garment.sway', { value: -0.6 }, ctx(t))).toMatchObject({ ran: true });
    expect(sway()).toMatchObject({ value: -0.6, display: '60 % right' });
    // glasses: their lenses are a choice, their stand-off reads in millimetres
    const e = createOutfit();
    e.commands.newOutfit({ presets: ['glasses'] });
    const eye = () => Object.fromEntries(catalogRows(ctx(e)).map((r) => [r.id, r]));
    expect(eye()['garment.lens']).toMatchObject({ label: 'Lenses', value: 'none', display: 'None', menu: ['Tailor', 'Shape'] });
    expect(eye()['garment.lens'].schema.properties.value.enum).toEqual(['none', 'solid']);
    expect(eye()['garment.fit']).toMatchObject({ label: 'Off the face', display: '5 mm' });
    expect(runCatalog('garment.lens', { value: 'solid' }, ctx(e))).toMatchObject({ ran: true });
    expect(eye()['garment.lens']).toMatchObject({ value: 'solid', display: 'Solid' });
    // how a top is worn: what is built is the value; over trousers by the order, Tucked in is not among the choices
    const w = createOutfit();
    w.commands.newOutfit({ presets: ['tshirt', 'pants'] });
    const tuck = () => Object.fromEntries(catalogRows(ctx(w)).map((r) => [r.id, r]))['garment.tuck'];
    expect(tuck()).toMatchObject({ label: 'Worn', value: 'in', display: 'Tucked in', menu: ['Tailor', 'Shape'], enabled: true });
    expect(tuck().schema.properties.value.enum).toEqual(['in', 'out']);
    expect(runCatalog('garment.tuck', { value: 'out' }, ctx(w))).toMatchObject({ ran: true });
    expect(tuck()).toMatchObject({ value: 'out', display: 'Worn out' });
    expect(runCatalog('garment.tuck', { value: 'in' }, ctx(w))).toMatchObject({ ran: true });
    expect('tuck' in w.state.garments[0].recipe.values).toBe(false);
    expect(runCatalog('garment.moveDown', {}, ctx(w))).toMatchObject({ ran: true });
    expect(tuck()).toMatchObject({ value: 'out', display: 'Worn out' });
    expect(tuck().schema.properties.value.enum).toEqual(['out']);
    expect(tuck().help).toMatch(/Tucked in is not offered: it lies over the Trousers by the outfit's order/);
    expect(runCatalog('garment.tuck', { value: 'in' }, ctx(w))).toMatchObject({ ran: false });
    // the hat's length reads as its brim
    runCatalog('garment.select', { value: o.state.garments[1].id }, ctx(o));
    const hat = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    expect(hat['garment.length'].label).toBe('Brim');
    expect(hat['garment.length'].display).toMatch(/m wide/);
    expect(hat['garment.style'].schema.properties.value.enum).toContain('witchHat');
  });

  it('runs a command as the panel would, and refuses one that is off or unknown', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['skirt'] });
    expect(runCatalog('garment.length', { value: 0.8 }, ctx(o))).toEqual({ ran: true });
    expect(o.state.garments[0].recipe.values.length).toBe(0.8);
    expect(o.state.undoLabel).toMatch(/length/i);
    expect(runCatalog('garment.neckline', { value: 'v' }, ctx(o)).ran).toBe(false); // a skirt has no neckline
    expect(runCatalog('garment.moveUp', {}, ctx(o))).toEqual({ ran: false, why: 'it is first' });
    expect(runCatalog('garment.colour.base', { value: '#123456' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('outfit.add', { value: 'robe' }, ctx(o)).ran).toBe(true);
    expect(o.state.garments.at(-1).recipe.preset).toBe('robe');
    // a new outfit over unsaved changes needs discard
    expect(runCatalog('outfit.new', { presets: ['socks'] }, ctx(o)).ran).toBe(false);
    expect(runCatalog('outfit.new', { presets: ['socks'], discard: true }, ctx(o)).ran).toBe(true);
    expect(o.state.garments.map((g) => g.recipe.preset)).toEqual(['socks']);
    expect(runCatalog('garment.setThing', {}, ctx(o)).ran).toBe(false);
  });

  it('lists the look as commands: trim width, pattern and its scale, lining, the colours each one uses', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt'] });
    const rows = () => Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    let by = rows();
    expect(by['garment.pattern'].schema.properties.value.enum).toEqual(['none', 'stripes', 'plaid', 'dots', 'knit', 'denim', 'camo']);
    expect(by['garment.patternScale']).toMatchObject({ enabled: false, disabledReason: 'the garment has no pattern' });
    expect(by['garment.lining']).toMatchObject({ value: false, params: '{"value":true|false}' });
    expect(by['garment.colour.lining']).toBeUndefined();
    expect(by['garment.trimWidth'].schema.properties.value).toMatchObject({ type: 'number', minimum: 0, maximum: 0.06 });
    expect(JSON.stringify(catalogRows(ctx(o)))).not.toMatch(/exclusiveM|"type":\[/); // the host's validator reads neither
    expect(runCatalog('garment.pattern', { value: 'stripes' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.patternScale', { value: 2 }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.trimWidth', { value: 0.02 }, ctx(o))).toEqual({ ran: true, value: 0.02 });
    expect(runCatalog('garment.lining', { value: 1 }, ctx(o)).ran).toBe(false);
    expect(runCatalog('garment.lining', { value: true }, ctx(o))).toEqual({ ran: true });
    by = rows();
    expect(by['garment.patternScale']).toMatchObject({ enabled: true, value: 2, display: '2.00×' });
    expect(by['garment.colour.lining'].value).toMatch(/^#[0-9a-f]{6}$/);
    expect(o.state.garments[0].recipe.look).toMatchObject({ trimWidth: 0.02, pattern: { type: 'stripes', scale: 2 } });
  });

  it('lists a picture pattern as commands: the picture as base64, the garment\'s own picture as a pattern once it has one', async () => {
    const o = createOutfit();
    const [tee] = o.commands.newOutfit({ presets: ['tshirt'] });
    const data = new Uint8Array(8 * 8 * 4).fill(255);
    for (let i = 0; i < data.length; i += 8) data[i] = 40;
    const pic = await keptPicture({ width: 8, height: 8, data });
    const given = [];
    const act = { setPicture: async (id, base64) => { given.push([id, base64]); if (base64 === 'bm8=') throw new Error('that file is not a picture'); o.commands.setPattern(id, { picture: pic }, { coalesce: false }); return pic.id; } };
    const c = () => { const x = ctx(o); return { ...x, act: { ...x.act, ...act } }; };
    const rows = () => Object.fromEntries(catalogRows(c()).map((r) => [r.id, r]));
    let by = rows();
    expect(by['garment.pattern'].schema.properties.value.enum).not.toContain('image');
    expect(by['garment.picture']).toMatchObject({ enabled: true, display: 'none', schema: { properties: { value: { type: 'string', maxLength: PICTURE_BASE64_MAX } } } });
    expect(by['garment.picture'].value).toBeUndefined();
    expect(runCatalog('garment.pattern', { value: 'image' }, c()).ran).toBe(false);
    // what is not a picture is refused with the reason; a picture is taken, and its id is the answer
    expect(runCatalog('garment.picture', { value: '' }, c()).ran).toBe(false);
    expect(await runCatalog('garment.picture', { value: 'bm8=' }, c())).toEqual({ ran: false, why: 'that file is not a picture' });
    expect(await runCatalog('garment.picture', { value: 'aGVsbG8=' }, c())).toEqual({ ran: true, value: pic.id });
    expect(given.at(-1)).toEqual([tee, 'aGVsbG8=']);
    by = rows();
    expect(by['garment.picture']).toMatchObject({ value: pic.id, display: `picture ${pic.id}` });
    expect(by['garment.pattern']).toMatchObject({ value: 'image' });
    expect(by['garment.pattern'].schema.properties.value.enum).toContain('image');
    expect(by['garment.patternScale']).toMatchObject({ enabled: true, value: 1, display: '100 mm a repeat' });
    expect(runCatalog('garment.patternScale', { value: 2 }, c())).toEqual({ ran: true });
    expect(rows()['garment.patternScale'].display).toBe('50 mm a repeat');
    // another pattern, and back to the garment's picture by name
    expect(runCatalog('garment.pattern', { value: 'dots' }, c())).toEqual({ ran: true });
    expect(rows()['garment.picture']).toMatchObject({ display: 'none' });
    expect(runCatalog('garment.pattern', { value: 'image' }, c())).toEqual({ ran: true });
    expect(o.state.garments[0].recipe.look.pattern).toEqual({ type: 'image', scale: 2, image: pic.id });
    expect(JSON.stringify(catalogRows(c()))).not.toMatch(/exclusiveM|"type":\[/);
  });

  it('lists the painted details and the edges as commands, each only where the garment takes it', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'pants'] });
    let by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    expect(by['garment.trimAt']).toMatchObject({ value: ['neck', 'cuff', 'hem'] });
    expect(by['garment.trimAt'].schema.properties.value).toMatchObject({ type: 'array', items: { enum: ['neck', 'cuff', 'hem'] } });
    expect(by['garment.closure']).toMatchObject({ value: 'none' });
    expect(by['garment.closure'].schema.properties.value.enum).toEqual(['none', 'buttons', 'double', 'zip', 'lacing', 'braid']);
    expect(by['garment.closureColour'].disabledReason).toMatch(/no closure/);
    expect(by['garment.beltWidth'].schema.properties.value).toMatchObject({ type: 'number', minimum: 0.01, maximum: 0.08 });
    expect(by['garment.stripes']).toMatchObject({ value: 0 });
    expect(by['garment.stripesAt'].disabledReason).toMatch(/no stripes/);
    expect(runCatalog('garment.closure', { value: 'double' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.closureColour', { value: '#ddeeff' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.closure', { value: 'toggles' }, ctx(o)).ran).toBe(false);
    expect(runCatalog('garment.belt', { value: true }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.belt', { value: 'yes' }, ctx(o)).ran).toBe(false);
    expect(runCatalog('garment.beltWidth', { value: 0.05 }, ctx(o))).toEqual({ ran: true, value: 0.05 });
    expect(runCatalog('garment.buckle', { value: false }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.buckleColour', { value: '#c0c0c0' }, ctx(o)).ran).toBe(false); // the belt has no buckle
    expect(runCatalog('garment.bow', { value: true }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.bowColour', { value: '#0000ff' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.stripes', { value: 3 }, ctx(o))).toEqual({ ran: true, value: 3 });
    expect(runCatalog('garment.stripesAt', { value: ['hem'] }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.stripesAt', { value: ['front'] }, ctx(o)).ran).toBe(false);
    expect(runCatalog('garment.trimAt', { value: ['neck'] }, ctx(o))).toEqual({ ran: true });
    expect(o.state.garments[0].recipe.look).toMatchObject({
      closure: { type: 'double', color: '#ddeeff' }, belt: { width: 0.05, buckle: null }, bow: '#0000ff', trimAt: ['neck'],
      stripes: { count: 3, at: ['hem'] },
    });
    by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    expect(by['garment.closure'].value).toBe('double');
    expect(by['garment.stripesAt'].value).toEqual(['hem']);
    // trousers take a belt and nothing else of these
    runCatalog('garment.select', { value: o.state.garments[1].id }, ctx(o));
    by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    expect(by['garment.belt']).toBeTruthy();
    expect(by['garment.closure']).toBeUndefined();
    expect(by['garment.bow']).toBeUndefined();
    expect(by['garment.trimAt'].value).toEqual(['waist', 'hem']);
    expect(runCatalog('garment.closure', { value: 'zip' }, ctx(o)).ran).toBe(false);
  });

  it('lists a lace edge as commands, only where the garment has edges that take one', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['dress', 'witchhat'] });
    let by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    expect(by['garment.lace']).toMatchObject({ value: false, params: '{"value":true|false}' });
    expect(by['garment.laceColour'].disabledReason).toMatch(/no lace/);
    expect(by['garment.laceWidth'].schema.properties.value).toMatchObject({ type: 'number', minimum: 0.012, maximum: 0.03 });
    expect(by['garment.laceAt'].schema.properties.value).toMatchObject({ type: 'array', items: { enum: ['neck', 'cuff', 'hem'] } });
    expect(runCatalog('garment.laceWidth', { value: 0.02 }, ctx(o)).ran).toBe(false); // no lace yet
    expect(runCatalog('garment.lace', { value: 'yes' }, ctx(o)).ran).toBe(false);
    expect(runCatalog('garment.lace', { value: true }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.laceColour', { value: '#ffffff' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.laceWidth', { value: 0.015 }, ctx(o))).toEqual({ ran: true, value: 0.015 });
    expect(runCatalog('garment.laceAt', { value: ['neck', 'cuff'] }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.laceAt', { value: ['waist'] }, ctx(o)).ran).toBe(false);
    expect(o.state.garments[0].recipe.look.lace).toEqual({ color: '#ffffff', width: 0.015, at: ['neck', 'cuff'] });
    by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    expect(by['garment.lace'].value).toBe(true);
    expect(by['garment.laceWidth']).toMatchObject({ value: 0.015, display: '15 mm' });
    expect(by['garment.laceAt'].value).toEqual(['neck', 'cuff']);
    // a hat takes none
    runCatalog('garment.select', { value: o.state.garments[1].id }, ctx(o));
    by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    for (const id of ['garment.lace', 'garment.laceColour', 'garment.laceWidth', 'garment.laceAt']) expect(by[id]).toBeUndefined();
    expect(runCatalog('garment.lace', { value: true }, ctx(o)).ran).toBe(false);
  });

  it('lists a boot\'s lacing, cuff buttons and a border as commands, each only where the garment takes it', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['boots', 'jacket', 'shoes', 'witchhat'] });
    let by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    // a boot: lacing or none, nothing else; no cuff buttons; a border along its top
    expect(by['garment.closure']).toMatchObject({ label: 'Lacing', value: 'none' });
    expect(by['garment.closure'].schema.properties.value.enum).toEqual(['none', 'lacing']);
    expect(by['garment.cuffButtons']).toBeUndefined();
    expect(by['garment.borderAt'].schema.properties.value).toMatchObject({ type: 'array', items: { enum: ['cuff'] } });
    expect(runCatalog('garment.closure', { value: 'zip' }, ctx(o)).ran).toBe(false);
    expect(runCatalog('garment.closure', { value: 'lacing' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.closureColour', { value: '#e8e0d0' }, ctx(o))).toEqual({ ran: true });
    expect(o.state.garments[0].recipe.look.closure).toEqual({ type: 'lacing', color: '#e8e0d0' });
    // a jacket: braid among its closures, buttons at its cuffs, a border
    runCatalog('garment.select', { value: o.state.garments[1].id }, ctx(o));
    by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    expect(by['garment.closure']).toMatchObject({ label: 'Closure' });
    expect(by['garment.cuffButtons']).toMatchObject({ value: 0, params: '{"value":0..3}' });
    expect(by['garment.cuffButtonsColour'].disabledReason).toMatch(/no cuff buttons/);
    expect(by['garment.border']).toMatchObject({ value: false, params: '{"value":true|false}' });
    expect(by['garment.borderMotif'].schema.properties.value.enum).toEqual(['diamonds', 'zigzag', 'waves', 'key']);
    expect(by['garment.borderMotif'].disabledReason).toMatch(/no border/);
    expect(by['garment.borderWidth'].schema.properties.value).toMatchObject({ type: 'number', minimum: 0.012, maximum: 0.06 });
    expect(runCatalog('garment.closure', { value: 'braid' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.cuffButtonsColour', { value: '#ffffff' }, ctx(o)).ran).toBe(false); // none yet
    expect(runCatalog('garment.cuffButtons', { value: 4 }, ctx(o))).toEqual({ ran: true, value: 3 }); // as many as a sleeve takes
    expect(runCatalog('garment.cuffButtons', { value: 2 }, ctx(o))).toEqual({ ran: true, value: 2 });
    expect(runCatalog('garment.cuffButtonsColour', { value: '#ffffff' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.borderWidth', { value: 0.02 }, ctx(o)).ran).toBe(false); // no border yet
    expect(runCatalog('garment.border', { value: 'yes' }, ctx(o)).ran).toBe(false);
    expect(runCatalog('garment.border', { value: true }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.borderMotif', { value: 'waves' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.borderMotif', { value: 'stars' }, ctx(o)).ran).toBe(false);
    expect(runCatalog('garment.borderColour', { value: '#d9b44a' }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.borderWidth', { value: 0.02 }, ctx(o))).toEqual({ ran: true, value: 0.02 });
    expect(runCatalog('garment.borderAt', { value: ['cuff', 'hem'] }, ctx(o))).toEqual({ ran: true });
    expect(runCatalog('garment.borderAt', { value: ['front'] }, ctx(o)).ran).toBe(false);
    expect(o.state.garments[1].recipe.look).toMatchObject({
      closure: { type: 'braid' }, cuffButtons: { color: '#ffffff', count: 2 }, border: { color: '#d9b44a', width: 0.02, motif: 'waves', at: ['cuff', 'hem'] },
    });
    by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    expect(by['garment.cuffButtons'].value).toBe(2);
    expect(by['garment.borderWidth']).toMatchObject({ value: 0.02, display: '20 mm' });
    expect(by['garment.borderAt'].value).toEqual(['cuff', 'hem']);
    expect(runCatalog('garment.cuffButtons', { value: 0 }, ctx(o))).toEqual({ ran: true, value: 0 });
    expect(o.state.garments[1].recipe.look.cuffButtons).toBe(null);
    // a shoe takes no closure; a hat no border
    runCatalog('garment.select', { value: o.state.garments[2].id }, ctx(o));
    by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    expect(by['garment.closure']).toBeUndefined();
    expect(runCatalog('garment.closure', { value: 'lacing' }, ctx(o)).ran).toBe(false);
    runCatalog('garment.select', { value: o.state.garments[3].id }, ctx(o));
    by = Object.fromEntries(catalogRows(ctx(o)).map((r) => [r.id, r]));
    for (const id of ['garment.border', 'garment.borderMotif', 'garment.borderColour', 'garment.borderWidth', 'garment.borderAt', 'garment.cuffButtons']) expect(by[id]).toBeUndefined();
    expect(runCatalog('garment.border', { value: true }, ctx(o)).ran).toBe(false);
  });

  it('sets the export author and licence, and says why Export is off', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['socks'] });
    const exportForm = { author: '', licence: 'https://a.example/1' };
    const why = 'an item needs its author';
    const menus = [{ id: 'itFile', label: 'File', items: [{ id: 'it-export-all', label: 'Export All Items…', disabled: true, why }] }];
    const c = ctx(o, { exportForm, licences: ['https://a.example/1', 'https://a.example/2'], menus });
    const rows = Object.fromEntries(catalogRows(c).map((r) => [r.id, r]));
    expect(rows['menu.it-export-all']).toMatchObject({ enabled: false, disabledReason: why });
    expect(rows['export.licence'].schema.properties.value.enum).toHaveLength(2);
    expect(runCatalog('export.author', { value: 'Test' }, c)).toEqual({ ran: true });
    expect(runCatalog('export.licence', { value: 'https://a.example/2' }, c)).toEqual({ ran: true });
    expect(exportForm).toEqual({ author: 'Test', licence: 'https://a.example/2' });
  });
});

describe('collars and cuffs as commands', () => {
  const ctxOf = (outfit) => ({ outfit, menus: [], view: 'front', views: ['front'], viewNames: {}, panel: 'tailor', panels: ['tailor'], act: {} });
  it('lists a collar and cuffs with the garment\'s values, and their colours while it has them', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['dress'] });
    const rows = () => Object.fromEntries(catalogRows(ctxOf(o)).map((r) => [r.id, r]));
    let by = rows();
    expect(by['garment.collar']).toMatchObject({ value: 'none', display: 'None', menu: ['Tailor', 'Neckline'] });
    expect(by['garment.collar'].schema.properties.value.enum).toEqual(['none', 'stand', 'flat', 'round']);
    expect(by['garment.cuff'].schema.properties.value.enum).toEqual(['none', 'band', 'turned']);
    for (const id of ['garment.collarSize', 'garment.cuffSize', 'garment.collarOwn', 'garment.collarColour', 'garment.cuffOwn', 'garment.cuffColour']) expect(by[id], id).toBeUndefined();
    expect(JSON.stringify(catalogRows(ctxOf(o)))).not.toMatch(/exclusiveM|"type":\[/); // the host's validator reads neither
    expect(runCatalog('garment.collar', { value: 'round' }, ctxOf(o))).toEqual({ ran: true });
    expect(runCatalog('garment.cuff', { value: 'ruffle' }, ctxOf(o)).ran).toBe(false);
    by = rows();
    expect(by['garment.collar']).toMatchObject({ value: 'round', display: 'Round' });
    // on a jacket's open front the same values read as what they give there
    const j = createOutfit();
    j.commands.newOutfit({ presets: ['jacket'] });
    expect(runCatalog('garment.collar', { value: 'flat' }, ctxOf(j))).toEqual({ ran: true });
    const jby = Object.fromEntries(catalogRows(ctxOf(j)).map((r) => [r.id, r]));
    expect(jby['garment.collar']).toMatchObject({ value: 'flat', display: 'Lapels', menu: ['Tailor', 'Neckline'] });
    expect(jby['garment.collar'].schema.properties.value.enum).toEqual(['none', 'stand', 'flat', 'round']);
    expect(jby['garment.collar'].help).toMatch(/lapels/);
    expect(jby['garment.collarOwn']).toMatchObject({ value: false });
    expect(jby['garment.collarColour'].disabledReason).toMatch(/cloth's colour/);
    expect(by['garment.collarSize']).toMatchObject({ value: 0.5, display: '50 %' });
    expect(by['garment.collarOwn']).toMatchObject({ value: true, params: '{"value":true|false}' });
    expect(by['garment.collarColour'].value).toMatch(/^#[0-9a-f]{6}$/);
    expect(by['garment.cuffOwn']).toBeUndefined();
    expect(runCatalog('garment.collarSize', { value: 0.8 }, ctxOf(o))).toEqual({ ran: true });
    expect(runCatalog('garment.collarColour', { value: '#AABBCC' }, ctxOf(o))).toEqual({ ran: true });
    expect(o.state.garments[0].recipe.look.colors.collar).toBe('#aabbcc');
    expect(runCatalog('garment.collarOwn', { value: 0 }, ctxOf(o)).ran).toBe(false);
    expect(runCatalog('garment.collarOwn', { value: false }, ctxOf(o))).toEqual({ ran: true });
    by = rows();
    expect(by['garment.collarOwn'].value).toBe(false);
    expect(by['garment.collarColour']).toMatchObject({ enabled: false, disabledReason: 'the collar is in the cloth\'s colour' });
    expect(runCatalog('garment.collarColour', { value: '#112233' }, ctxOf(o)).ran).toBe(false);
    expect(runCatalog('garment.collarOwn', { value: true }, ctxOf(o))).toEqual({ ran: true });
    expect(runCatalog('garment.cuff', { value: 'band' }, ctxOf(o))).toEqual({ ran: true });
    expect(rows()['garment.cuffColour'].enabled).toBe(true);
  });
});

describe('a frill and a petticoat as commands', () => {
  const ctxOf = (outfit) => ({ outfit, menus: [], view: 'front', views: ['front'], viewNames: {}, panel: 'tailor', panels: ['tailor'], act: {} });
  it('lists them under Tailor, Hem with the garment\'s values, and their colours while it has them', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['dress', 'apron', 'tshirt'] });
    const rows = () => Object.fromEntries(catalogRows(ctxOf(o)).map((r) => [r.id, r]));
    let by = rows();
    expect(by['garment.frill']).toMatchObject({ value: 0, display: 'none', menu: ['Tailor', 'Hem'] });
    expect(by['garment.petticoat']).toMatchObject({ value: 0, display: 'none', menu: ['Tailor', 'Hem'] });
    expect(by['garment.frill'].schema.properties.value).toMatchObject({ type: 'number', minimum: 0, maximum: 1 });
    const own = ['garment.frillOwn', 'garment.frillColour', 'garment.petticoatOwn', 'garment.petticoatColour'];
    for (const id of own) expect(by[id], id).toBeUndefined();
    expect(JSON.stringify(catalogRows(ctxOf(o)))).not.toMatch(/exclusiveM|"type":\[/); // the host's validator reads neither
    // a frill is the cloth until it is given a colour; a petticoat comes with one
    expect(runCatalog('garment.frill', { value: 0.5 }, ctxOf(o))).toEqual({ ran: true });
    expect(runCatalog('garment.petticoat', { value: 1 }, ctxOf(o))).toEqual({ ran: true });
    expect(runCatalog('garment.frill', { value: 'deep' }, ctxOf(o)).ran).toBe(false);
    by = rows();
    expect(by['garment.frill']).toMatchObject({ value: 0.5, display: '5.0 cm' });
    expect(by['garment.petticoat']).toMatchObject({ value: 1, display: '6.0 cm' });
    expect(by['garment.frillOwn']).toMatchObject({ value: false, menu: ['Look'] });
    expect(by['garment.frillColour']).toMatchObject({ enabled: false, disabledReason: 'the frill is in the cloth\'s colour' });
    expect(by['garment.petticoatOwn'].value).toBe(true);
    expect(by['garment.petticoatColour'].value).toMatch(/^#[0-9a-f]{6}$/);
    expect(runCatalog('garment.frillColour', { value: '#112233' }, ctxOf(o)).ran).toBe(false);
    expect(runCatalog('garment.frillOwn', { value: 1 }, ctxOf(o)).ran).toBe(false);
    expect(runCatalog('garment.frillOwn', { value: true }, ctxOf(o))).toEqual({ ran: true });
    expect(runCatalog('garment.frillColour', { value: '#C9D6E8' }, ctxOf(o))).toEqual({ ran: true });
    expect(o.state.garments[0].recipe.look.colors.frill).toBe('#c9d6e8');
    expect(runCatalog('garment.petticoatOwn', { value: false }, ctxOf(o))).toEqual({ ran: true });
    expect('petticoat' in o.state.garments[0].recipe.look.colors).toBe(false);
    // 0 takes the part off, and its colour rows with it
    expect(runCatalog('garment.frill', { value: 0 }, ctxOf(o))).toEqual({ ran: true });
    by = rows();
    expect(by['garment.frillOwn']).toBeUndefined();
    expect(by['garment.frillColour']).toBeUndefined();
    expect(by['garment.petticoatOwn'].value).toBe(false);
    // an apron has a frill and no petticoat; a T-shirt neither
    o.commands.select(o.state.garments[1].id);
    by = rows();
    expect(by['garment.frill']).toMatchObject({ value: 0, menu: ['Tailor', 'Hem'] });
    expect(by['garment.petticoat']).toBeUndefined();
    expect(runCatalog('garment.petticoat', { value: 0.5 }, ctxOf(o)).ran).toBe(false);
    o.commands.select(o.state.garments[2].id);
    expect(rows()['garment.frill']).toBeUndefined();
  });
});

describe('a hood as commands', () => {
  const ctxOf = (outfit) => ({ outfit, menus: [], view: 'front', views: ['front'], viewNames: {}, panel: 'tailor', panels: ['tailor'], act: {} });
  it('lists it under Tailor, Neckline with its size and colours while it is on, and no collar rows then', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['hoodie', 'jacket'] });
    const rows = () => Object.fromEntries(catalogRows(ctxOf(o)).map((r) => [r.id, r]));
    expect(runCatalog('garment.collar', { value: 'flat' }, ctxOf(o))).toEqual({ ran: true });
    let by = rows();
    expect(by['garment.hood']).toMatchObject({ value: 'none', display: 'None', menu: ['Tailor', 'Neckline'] });
    expect(by['garment.hood'].schema.properties.value).toMatchObject({ enum: ['none', 'down'] });
    for (const id of ['garment.hoodSize', 'garment.hoodOwn', 'garment.hoodColour']) expect(by[id], id).toBeUndefined();
    for (const id of ['garment.collar', 'garment.collarSize', 'garment.collarOwn', 'garment.collarColour']) expect(by[id], id).toBeDefined();
    expect(runCatalog('garment.hood', { value: 'up' }, ctxOf(o)).ran).toBe(false);
    expect(runCatalog('garment.hood', { value: 'down' }, ctxOf(o))).toEqual({ ran: true });
    by = rows();
    expect(by['garment.hood']).toMatchObject({ value: 'down', display: 'Down' });
    expect(by['garment.hoodSize']).toMatchObject({ value: 0.5, display: '50 %', menu: ['Tailor', 'Neckline'] });
    expect(by['garment.hoodOwn']).toMatchObject({ value: false, menu: ['Look'] });
    expect(by['garment.hoodColour']).toMatchObject({ enabled: false, disabledReason: 'the hood is in the cloth\'s colour' });
    for (const id of ['garment.collar', 'garment.collarSize', 'garment.collarOwn', 'garment.collarColour']) expect(by[id], id).toBeUndefined();
    expect(JSON.stringify(catalogRows(ctxOf(o)))).not.toMatch(/exclusiveM|"type":\[/); // the host's validator reads neither
    expect(runCatalog('garment.hoodSize', { value: 0.8 }, ctxOf(o))).toEqual({ ran: true });
    expect(runCatalog('garment.hoodColour', { value: '#112233' }, ctxOf(o)).ran).toBe(false);
    expect(runCatalog('garment.hoodOwn', { value: true }, ctxOf(o))).toEqual({ ran: true });
    expect(runCatalog('garment.hoodColour', { value: '#226B62' }, ctxOf(o))).toEqual({ ran: true });
    expect(o.state.garments[0].recipe.values).toMatchObject({ hood: 'down', hoodSize: 0.8, collar: 'flat' });
    expect(o.state.garments[0].recipe.look.colors.hood).toBe('#226b62');
    // off again: its rows go, and the collar's are back with the collar
    expect(runCatalog('garment.hood', { value: 'none' }, ctxOf(o))).toEqual({ ran: true });
    by = rows();
    for (const id of ['garment.hoodSize', 'garment.hoodOwn', 'garment.hoodColour']) expect(by[id], id).toBeUndefined();
    expect(by['garment.collar']).toMatchObject({ value: 'flat' });
    expect(by['garment.collarOwn']).toBeDefined();
    // a jacket has no hood row
    o.commands.select(o.state.garments[1].id);
    expect(rows()['garment.hood']).toBeUndefined();
    expect(runCatalog('garment.hood', { value: 'down' }, ctxOf(o)).ran).toBe(false);
  });
});
