// The host seam (docs/item/HOST.md): an outfit as a project's files and back, a save marking only what it wrote, and
// the controls as commands (src/outfit/catalog.js), listed and run as an agent would through the Mac app.
import { describe, it, expect } from 'vitest';
import { createOutfit } from '../src/outfit/doc.js';
import { projectFiles, readProjectFiles, outfitText, fromBase64, toBase64, PROJECT_FILE, DESIGN_FILE } from '../src/outfit/project.js';
import { catalogRows, runCatalog } from '../src/outfit/catalog.js';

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
