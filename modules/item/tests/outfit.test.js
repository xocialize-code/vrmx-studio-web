// The Item Designer's outfit document (src/outfit/doc.js) and the Tailor panel's table (src/outfit/tailor.js): every
// change one named undo step, quick changes of one value joined, the outfit file round trip, and a table that shows
// each style exactly the values it takes.
import { describe, it, expect } from 'vitest';
import { FAMILIES, PRESETS, PRESET_IDS, FIELDS } from '@vrmxa-core/outfit/index.js';
import { createOutfit, fieldValue, STARTING_OUTFIT, OUTFIT_FORMAT, PATTERNS, TRIM_MAX, DETAIL_COLOURS, detailColour, edgesFor, takes } from '../src/outfit/doc.js';
import { rowsFor, groupsFor, stylesOf, TAILOR_ROWS } from '../src/outfit/tailor.js';

const clock = () => { let t = 0; const now = () => t; now.add = (ms) => { t += ms; }; return now; };

describe('the outfit', () => {
  it('starts with the starting outfit, nothing to undo, the first garment selected', () => {
    const o = createOutfit();
    const ids = o.commands.newOutfit();
    expect(o.recipes().map((r) => r.preset)).toEqual([...STARTING_OUTFIT]);
    expect(o.state.selected).toBe(ids[0]);
    expect(o.state.undoLabel).toBe('');
    expect(o.state.dirty).toBe(false);
  });

  it('adds, removes and moves garments, each one undo step', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt'] });
    const robe = o.commands.add('robe');
    expect(o.state.selected).toBe(robe);
    expect(o.state.undoLabel).toBe('Add Robe');
    o.commands.move(robe, -1);
    expect(o.recipes().map((r) => r.preset)).toEqual(['robe', 'tshirt']);
    o.commands.remove(robe);
    expect(o.recipes().map((r) => r.preset)).toEqual(['tshirt']);
    expect(o.state.undoLabel).toBe('Remove Robe');
    o.commands.undo(); o.commands.undo();
    expect(o.recipes().map((r) => r.preset)).toEqual(['tshirt', 'robe']);
    o.commands.undo();
    expect(o.recipes().map((r) => r.preset)).toEqual(['tshirt']);
    o.commands.redo();
    expect(o.recipes().map((r) => r.preset)).toEqual(['tshirt', 'robe']);
    expect(o.state.redoLabel).toBe('Move Robe');
  });

  it('a family adds its default style', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: [] });
    o.commands.add('legs');
    expect(o.recipes()[0]).toMatchObject({ family: 'legs', style: FAMILIES.legs.style });
  });

  it('joins a slider drag into one step, and separates changes more than a second apart', () => {
    const now = clock();
    const o = createOutfit({ now });
    const [id] = o.commands.newOutfit({ presets: ['skirt'] });
    for (const v of [0.4, 0.5, 0.6]) { o.commands.setValue(id, 'length', v); now.add(100); }
    expect(o.recipes()[0].values.length).toBe(0.6);
    now.add(2000);
    o.commands.setValue(id, 'length', 0.7);
    o.commands.undo();
    expect(o.recipes()[0].values.length).toBe(0.6);
    o.commands.undo();
    expect(o.recipes()[0].values.length).toBe(PRESETS.skirt.values.length ?? FIELDS.length.default);
    expect(o.state.undoLabel).toBe('');
  });

  it('keeps values in range and refuses what a style does not take', () => {
    const o = createOutfit();
    const [id] = o.commands.newOutfit({ presets: ['skirt'] });
    expect(o.commands.setValue(id, 'flare', 3)).toBe(1);
    expect(o.commands.setValue(id, 'pleats', 7)).toBe(8);
    expect(() => o.commands.setValue(id, 'sleeve', 0.5)).toThrow(/has no sleeve/);
    expect(() => fieldValue('neckline', 'square')).toThrow(/crew/);
    expect(fieldValue('neckline', 'v')).toBe('v');
  });

  it('restyles, recolours and renames', () => {
    const o = createOutfit();
    const [id] = o.commands.newOutfit({ presets: ['jacket'] });
    o.commands.setStyle(id, 'robe');
    expect(o.recipes()[0].style).toBe('robe');
    expect(Object.keys(o.recipes()[0].values).sort()).toEqual([...FAMILIES.outer.styles.robe.fields].sort());
    expect(() => o.commands.setStyle(id, 'cape')).toThrow(/no style/);
    o.commands.setColour(id, 'base', '#AABBCC');
    expect(o.recipes()[0].look.colors.base).toBe('#aabbcc');
    expect(() => o.commands.setColour(id, 'base', 'red')).toThrow(/#rrggbb/);
    o.commands.setShading(id, 'soft');
    o.commands.rename(id, 'Long coat');
    expect(o.labelOf(o.state.garments[0])).toBe('Long coat');
    expect(o.findings(id).filter((f) => f.severity === 'error')).toEqual([]);
  });

  it('sets trim, pattern and lining, each one undo step, within the ranges the designer draws', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'robe'] });
    const [tee, robe] = o.state.garments;
    expect(o.commands.setTrimWidth(tee.id, 0.5)).toBe(TRIM_MAX);
    expect(o.commands.setTrimWidth(tee.id, -1, { coalesce: false })).toBe(0);
    expect(tee.recipe.look.trimWidth).toBe(0);
    o.commands.setPattern(tee.id, { type: 'plaid' });
    expect(tee.recipe.look.pattern).toMatchObject({ type: 'plaid', scale: 1 });
    expect(o.state.undoLabel).toMatch(/pattern$/);
    o.commands.setPattern(tee.id, { scale: 9 });
    expect(tee.recipe.look.pattern.scale).toBe(4);
    expect(() => o.commands.setPattern(tee.id, { type: 'image' })).toThrow(/patterns are/);
    expect(PATTERNS).not.toContain('image');
    // lining: on takes the preset's lining colour (the robe's), else the trim's; off removes it
    o.commands.setLining(tee.id, true);
    expect(tee.recipe.look.colors.lining).toBe(tee.recipe.look.colors.trim);
    expect(robe.recipe.look.colors.lining).toBe(PRESETS.robe.look.colors.lining);
    o.commands.setLining(robe.id, false);
    expect('lining' in robe.recipe.look.colors).toBe(false);
    o.commands.undo(); // undo puts back a copy: read the garment again
    expect(o.state.garments[1].recipe.look.colors.lining).toBe(PRESETS.robe.look.colors.lining);
    // every look the designer can set checks clean against the recipe's schema
    expect(o.findings(tee.id).filter((f) => f.severity === 'error')).toEqual([]);
  });

  it('paints a closure, a belt and a bow on the garments that take them, each one undo step', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['shirt', 'tshirt', 'pants', 'socks'] });
    let [shirt, tee, trousers, socks] = o.state.garments;
    // which details a family takes
    expect(['closure', 'belt', 'bow'].map((d) => takes(tee.recipe, d))).toEqual([true, true, true]);
    expect(['closure', 'belt', 'bow'].map((d) => takes(trousers.recipe, d))).toEqual([false, true, false]);
    expect(['closure', 'belt', 'bow'].some((d) => takes(socks.recipe, d))).toBe(false);
    expect(() => o.commands.setClosure(trousers.id, { type: 'zip' })).toThrow(/no front to close/);
    expect(() => o.commands.setBow(trousers.id, '#112233')).toThrow(/no bow/);
    expect(() => o.commands.setBelt(socks.id, { on: true })).toThrow(/no belt/);
    // the shirt comes with buttons; another kind keeps their colour; none takes them off
    expect(shirt.recipe.look.closure).toEqual(PRESETS.shirt.look.closure);
    o.commands.setClosure(shirt.id, { type: 'zip' });
    expect(shirt.recipe.look.closure).toEqual({ type: 'zip', color: PRESETS.shirt.look.closure.color });
    expect(o.state.undoLabel).toMatch(/closure$/);
    expect(() => o.commands.setClosure(shirt.id, { type: 'toggles' })).toThrow(/buttons, double, zip, lacing/);
    expect(() => o.commands.setClosure(shirt.id, { colour: 'white' })).toThrow(/#rrggbb/);
    o.commands.setClosure(shirt.id, { type: null });
    expect(shirt.recipe.look.closure).toBe(null);
    o.commands.undo();
    [shirt, tee, trousers, socks] = o.state.garments; // undo puts back copies: read the garments again
    expect(shirt.recipe.look.closure.type).toBe('zip');
    // turned on where there was none, a detail starts in a colour that shows on its cloth: the trim's where that
    // differs (a closure, a belt), else its usual colour, or a dark or light one where the usual would not show
    expect(detailColour(tee.recipe, 'closure')).toBe(DETAIL_COLOURS.dark); // a pale T-shirt, its trim the cloth's colour
    expect(detailColour(tee.recipe, 'bow')).toBe(DETAIL_COLOURS.bow);
    expect(detailColour({ ...tee.recipe, look: { colors: { base: '#101010', trim: '#101010' } } }, 'closure')).toBe(DETAIL_COLOURS.closure);
    expect(detailColour({ ...tee.recipe, look: { colors: { base: '#2a1c14', trim: '#2a1c14' } } }, 'belt')).toBe(DETAIL_COLOURS.light);
    expect(detailColour({ ...tee.recipe, look: { colors: { base: '#a83442', trim: '#ffffff' } } }, 'bow')).toBe(DETAIL_COLOURS.light);
    expect(detailColour({ ...tee.recipe, look: { colors: { base: '#a83442', trim: '#FFFFFF' } } }, 'belt')).toBe('#ffffff');
    expect(detailColour(shirt.recipe, 'closure')).toBe(PRESETS.shirt.look.closure.color);
    o.commands.setClosure(tee.id, { type: 'buttons' });
    expect(tee.recipe.look.closure.color).toBe(detailColour(tee.recipe, 'closure'));
    o.commands.setClosure(tee.id, { colour: '#AA0000' });
    expect(tee.recipe.look.closure).toEqual({ type: 'buttons', color: '#aa0000' });
    // a belt: on with a buckle, its width kept in range, the buckle off and on again
    expect(o.commands.setBelt(trousers.id, { on: true })).toBe(0.03);
    expect(trousers.recipe.look.belt).toMatchObject({ width: 0.03, buckle: DETAIL_COLOURS.buckle });
    expect(o.state.undoLabel).toMatch(/belt on$/);
    expect(o.commands.setBelt(trousers.id, { width: 1 })).toBe(0.08);
    expect(o.commands.setBelt(trousers.id, { width: 0.0456 })).toBe(0.046);
    o.commands.setBelt(trousers.id, { buckle: false });
    expect(trousers.recipe.look.belt.buckle).toBe(null);
    o.commands.setBelt(trousers.id, { buckle: true });
    expect(trousers.recipe.look.belt.buckle).toBe(DETAIL_COLOURS.buckle);
    o.commands.setBelt(trousers.id, { buckle: '#C0C0C0', colour: '#101010' });
    expect(trousers.recipe.look.belt).toEqual({ color: '#101010', width: 0.046, buckle: '#c0c0c0' });
    o.commands.setBelt(trousers.id, { on: false });
    expect(trousers.recipe.look.belt).toBe(null);
    // a bow: on in its starting colour, another colour, off
    o.commands.setBow(tee.id, true);
    expect(tee.recipe.look.bow).toBe(DETAIL_COLOURS.bow);
    o.commands.setBow(tee.id, '#0000FF');
    expect(tee.recipe.look.bow).toBe('#0000ff');
    o.commands.setBow(tee.id, null);
    expect(tee.recipe.look.bow).toBe(null);
    // every look the designer can set checks clean against the recipe's schema
    o.commands.setBow(tee.id, true);
    o.commands.setBelt(tee.id, { on: true });
    for (const g of o.state.garments) expect(o.findings(g.id).filter((f) => f.severity === 'error')).toEqual([]);
  });

  it('puts the trim and stripes on the edges a garment has', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'skirt', 'jacket'] });
    const [tee, skirt, jacket] = o.state.garments;
    expect(edgesFor(tee.recipe)).toEqual(['neck', 'cuff', 'hem']);
    expect(edgesFor(skirt.recipe)).toEqual(['waist', 'hem']);
    expect(edgesFor(jacket.recipe)).toContain('front');
    // trim on some edges; every edge again (or null) leaves the look as it was
    expect('trimAt' in tee.recipe.look).toBe(false);
    o.commands.setTrimAt(tee.id, ['hem', 'neck']);
    expect(tee.recipe.look.trimAt).toEqual(['neck', 'hem']); // in the garment's own order
    expect(o.state.undoLabel).toMatch(/trim edges$/);
    expect(() => o.commands.setTrimAt(tee.id, ['front'])).toThrow(/edges are neck, cuff, hem/);
    o.commands.setTrimAt(tee.id, []);
    expect(tee.recipe.look.trimAt).toEqual([]);
    o.commands.setTrimAt(tee.id, ['neck', 'cuff', 'hem']);
    expect('trimAt' in tee.recipe.look).toBe(false);
    o.commands.setTrimAt(tee.id, ['cuff']);
    o.commands.setTrimAt(tee.id, null);
    expect('trimAt' in tee.recipe.look).toBe(false);
    // stripes: on at the cuffs (a skirt: its hem) in the pattern colour, 1 to 3 lines, off at 0
    expect(o.commands.setStripes(tee.id, { count: 2 })).toBe(2);
    expect(tee.recipe.look.stripes).toEqual({ color: tee.recipe.look.colors.pattern.toLowerCase(), count: 2, at: ['cuff'] });
    expect(o.commands.setStripes(skirt.id, { count: 9 })).toBe(3);
    expect(skirt.recipe.look.stripes.at).toEqual(['hem']);
    o.commands.setStripes(tee.id, { at: ['hem', 'cuff'], colour: '#FFFFFF' });
    expect(tee.recipe.look.stripes).toEqual({ color: '#ffffff', count: 2, at: ['cuff', 'hem'] });
    expect(() => o.commands.setStripes(skirt.id, { at: ['cuff'] })).toThrow(/edges are waist, hem/);
    expect(o.commands.setStripes(tee.id, { count: 0 })).toBe(0);
    expect(tee.recipe.look.stripes).toBe(null);
    o.commands.undo();
    expect(o.state.garments[0].recipe.look.stripes.count).toBe(2);
    for (const g of o.state.garments) expect(o.findings(g.id).filter((f) => f.severity === 'error')).toEqual([]);
  });

  it('saves and opens the outfit file; refuses one that is not', () => {
    const o = createOutfit();
    o.commands.newOutfit({ name: 'Day out', presets: ['dress', 'apron', 'boots'] });
    o.commands.setValue(o.state.garments[0].id, 'flare', 0.7);
    const file = o.commands.toFile();
    expect(file).toMatchObject({ format: OUTFIT_FORMAT, version: 1, name: 'Day out' });
    expect(o.unders()).toEqual([0, 0.7, 0]);
    const p = createOutfit();
    p.commands.open(JSON.stringify(file));
    expect(p.commands.toFile()).toEqual(file);
    expect(p.state.dirty).toBe(false);
    expect(() => p.commands.open({ format: 'other' })).toThrow(/not an outfit file/);
    expect(() => p.commands.open({ format: OUTFIT_FORMAT, version: 9, garments: [] })).toThrow(/newer/);
    const bad = structuredClone(file);
    bad.garments[0].values.flare = 'lots';
    expect(() => p.commands.open(bad)).toThrow(/garment 1/);
    expect(p.commands.toFile()).toEqual(file); // left as it was
  });

  it('keeps an outfit between visits with its unsaved changes still marked', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt'] });
    o.commands.add('jacket');
    const kept = JSON.parse(JSON.stringify(o.commands.kept()));
    expect(kept.dirty).toBe(true);
    const p = createOutfit();
    p.commands.restore(kept);
    expect(p.state.dirty).toBe(true);
    expect(p.commands.toFile()).toEqual(o.commands.toFile());
    o.commands.markSaved();
    const q = createOutfit();
    q.commands.restore(o.commands.kept());
    expect(q.state.dirty).toBe(false);
  });
});

describe('the tailor table', () => {
  it('shows every style exactly the values it takes, each with a row', () => {
    expect(Object.keys(TAILOR_ROWS).sort()).toEqual(Object.keys(FIELDS).sort());
    for (const [family, f] of Object.entries(FAMILIES)) {
      for (const [style, s] of Object.entries(f.styles)) {
        const recipe = { family, style, values: {} };
        expect(rowsFor(recipe).map((r) => r.field).sort(), `${family}/${style}`).toEqual([...s.fields].sort());
        expect(groupsFor(recipe).flatMap((g) => g.rows).length).toBe(s.fields.length);
      }
      expect(stylesOf(family).map((x) => x.id)).toEqual(Object.keys(f.styles));
    }
  });

  it('names headwear\'s values for what they mean, with the witch hat in metres', () => {
    const hat = PRESETS.witchhat;
    const rows = rowsFor({ family: hat.family, style: hat.style, values: hat.values });
    const brim = rows.find((r) => r.field === 'length'), crown = rows.find((r) => r.field === 'fit');
    expect([brim.name, crown.name]).toEqual(['Brim', 'Crown']);
    expect(brim.show(0.25)).toBe('0.25 m wide');
    expect(crown.show(0.85)).toBe('0.44 m tall');
  });

  it('every preset gives rows (so no garment shows an empty panel)', () => {
    for (const id of PRESET_IDS) expect(rowsFor(PRESETS[id]).length, id).toBeGreaterThan(0);
  });
});

describe('the items the garments were made into (slice 8)', () => {
  const ref = (n) => ({ id: `item-${n}`, revision: n, created: '2026-12-08T00:00:00.000Z' });
  it('keeps them in the outfit file beside the garments, with what was last worn, and reads them back', () => {
    const o = createOutfit();
    const ids = o.commands.newOutfit({ presets: ['tshirt', 'skirt', 'shoes'] });
    expect(o.commands.toFile().items).toBeUndefined();
    o.commands.setItems({ [ids[0]]: ref(1), [ids[2]]: ref(3) }, ['item-1', 'item-3']);
    const file = o.commands.toFile();
    expect(file.items).toEqual([ref(1), null, ref(3)]);
    expect(file.worn).toEqual(['item-1', 'item-3']);
    const back = createOutfit();
    back.commands.open(JSON.stringify(file));
    const g = back.state.garments.map((x) => x.id);
    expect(back.state.items).toEqual({ [g[0]]: ref(1), [g[2]]: ref(3) });
    expect(back.state.worn).toEqual(['item-1', 'item-3']);
  });

  it('is no undo step, marks the outfit changed, and a null forgets a garment\'s item', () => {
    const o = createOutfit();
    const ids = o.commands.newOutfit({ presets: ['tshirt', 'skirt'] });
    o.commands.setItems({ [ids[0]]: ref(1), [ids[1]]: ref(2) }, []);
    expect(o.state.undoLabel).toBe('');
    expect(o.state.dirty).toBe(true);
    const changes = o.state.changes;
    o.commands.setItems({ [ids[0]]: ref(1) }, []);
    expect(o.state.changes).toBe(changes); // the same again changes nothing
    o.commands.setItems({ [ids[1]]: null }, ['item-1']);
    expect(o.state.items).toEqual({ [ids[0]]: ref(1) });
    o.commands.newOutfit();
    expect(o.state.items).toEqual({});
    expect(o.state.worn).toEqual([]);
  });
});
