// The Item Designer's outfit document (src/outfit/doc.js) and the Tailor panel's table (src/outfit/tailor.js): every
// change one named undo step, quick changes of one value joined, the outfit file round trip, and a table that shows
// each style exactly the values it takes.
import { describe, it, expect } from 'vitest';
import { FAMILIES, PRESETS, PRESET_IDS, FIELDS, newRecipe } from '@vrmxa-core/outfit/index.js';
import { createOutfit, fieldValue, STARTING_OUTFIT, OUTFIT_FORMAT, PATTERNS, TRIM_MAX, DETAIL_COLOURS, BANDS, detailColour, bandColour, bandsOn, edgesFor, laceEdgesFor, borderEdgesFor, closuresFor, takes } from '../src/outfit/doc.js';
import { rowsFor, groupsFor, stylesOf, TAILOR_ROWS, CHOICE_NAMES, tuckedReason } from '../src/outfit/tailor.js';
import { keptPicture } from '../src/outfit/pictures.js';
import { fromBase64 } from '../src/outfit/project.js';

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
    // every value the robe takes, but the optional ones (cuffs), held once they are set
    expect(Object.keys(o.recipes()[0].values).sort()).toEqual(FAMILIES.outer.styles.robe.fields.filter((k) => !FIELDS[k].optional).sort());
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
    expect(() => o.commands.setPattern(tee.id, { type: 'print' })).toThrow(/patterns are/);
    // a picture pattern is offered, and needs its picture (below: a picture as a pattern)
    expect(PATTERNS).toContain('image');
    expect(() => o.commands.setPattern(tee.id, { type: 'image' })).toThrow(/needs its picture/);
    expect(tee.recipe.look.pattern.type).toBe('plaid');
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

  it('puts a lace edge on the edges that take one: a colour, a width and the edges, each one undo step', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'skirt', 'jacket', 'dress', 'shoes', 'witchhat', 'hoodie'] });
    const [tee, skirt, jacket, dress, shoes, hat, hoodie] = o.state.garments;
    // none to start with
    for (const g of o.state.garments) expect(g.recipe.look.lace).toBe(null);
    // the edges: a garment's own, but a sole, an open front and the neckline that runs into it, a seam at the waist,
    // and a hood's rim; a hat takes none
    expect(laceEdgesFor(tee.recipe)).toEqual(['neck', 'cuff', 'hem']);
    expect(laceEdgesFor(skirt.recipe)).toEqual(['waist', 'hem']);
    expect(laceEdgesFor(jacket.recipe)).toEqual(['cuff', 'hem']);
    expect(laceEdgesFor(dress.recipe)).toEqual(['neck', 'cuff', 'hem']);
    expect(laceEdgesFor(shoes.recipe)).toEqual(['cuff']);
    expect(laceEdgesFor(hat.recipe)).toEqual([]);
    expect(() => o.commands.setLace(hat.id, { on: true })).toThrow(/takes no lace/);
    // on: pale, 20 mm, at the hem (else the cuff)
    expect(o.commands.setLace(tee.id, { on: true })).toBe(0.02);
    expect(tee.recipe.look.lace).toEqual({ color: DETAIL_COLOURS.light, width: 0.02, at: ['hem'] });
    expect(o.state.undoLabel).toMatch(/lace on$/);
    o.commands.setLace(shoes.id, { on: true });
    expect(shoes.recipe.look.lace.at).toEqual(['cuff']);
    // a width within 12 to 30 mm; the edges in the garment's own order; a colour in lower case
    expect(o.commands.setLace(tee.id, { width: 0.5 })).toBe(0.03);
    expect(o.commands.setLace(tee.id, { width: 0.001 })).toBe(0.012);
    o.commands.setLace(tee.id, { at: ['hem', 'neck'], colour: '#FFEEDD', width: 0.025 });
    expect(tee.recipe.look.lace).toEqual({ color: '#ffeedd', width: 0.025, at: ['neck', 'hem'] });
    expect(o.state.undoLabel).toMatch(/lace$/);
    expect(() => o.commands.setLace(tee.id, { at: ['front'] })).toThrow(/lace edges are neck, cuff, hem/);
    expect(() => o.commands.setLace(jacket.id, { at: ['neck'] })).toThrow(/lace edges are cuff, hem/);
    expect(() => o.commands.setLace(dress.id, { at: ['waist'] })).toThrow(/lace edges are neck, cuff, hem/);
    expect(() => o.commands.setLace(tee.id, { colour: 'white' })).toThrow(/#rrggbb/);
    // a hood takes the neckline: lace is not offered there while it is on
    o.commands.setLace(hoodie.id, { on: true });
    o.commands.setLace(hoodie.id, { at: ['neck', 'hem'] });
    o.commands.setValue(hoodie.id, 'hood', 'down');
    expect(laceEdgesFor(hoodie.recipe)).toEqual(['cuff', 'hem']);
    // (the neck stays named in the recipe, unpainted, until the edges are next set)
    expect(hoodie.recipe.look.lace.at).toEqual(['neck', 'hem']);
    o.commands.setLace(hoodie.id, { at: ['hem', 'cuff'] });
    expect(hoodie.recipe.look.lace.at).toEqual(['cuff', 'hem']);
    // off, and undo brings it back
    o.commands.setLace(tee.id, { on: false });
    expect(tee.recipe.look.lace).toBe(null);
    expect(o.state.undoLabel).toMatch(/lace off$/);
    o.commands.undo();
    expect(o.state.garments[0].recipe.look.lace).toEqual({ color: '#ffeedd', width: 0.025, at: ['neck', 'hem'] });
    for (const g of o.state.garments) expect(o.findings(g.id).filter((f) => f.severity === 'error')).toEqual([]);
    // it is kept in the outfit file
    const again = createOutfit();
    again.commands.open(o.commands.toFile());
    expect(again.state.garments[0].recipe.look.lace).toEqual({ color: '#ffeedd', width: 0.025, at: ['neck', 'hem'] });
  });

  it('paints braid down a front, lacing up a boot and nothing else there, and buttons at the sleeves\' ends', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['jacket', 'boots', 'shoes', 'tank', 'skirt'] });
    const [coat, boots, shoes, tank, skirt] = o.state.garments;
    // a front takes every closure, braid among them; a boot lacing alone; a shoe none
    expect(closuresFor(coat.recipe)).toEqual(['buttons', 'double', 'zip', 'lacing', 'braid']);
    expect(closuresFor(boots.recipe)).toEqual(['lacing']);
    expect([takes(boots.recipe, 'closure'), takes(shoes.recipe, 'closure'), closuresFor(shoes.recipe)]).toEqual([true, false, []]);
    o.commands.setClosure(coat.id, { type: 'braid', colour: '#d9b44a' });
    expect(coat.recipe.look.closure).toEqual({ type: 'braid', color: '#d9b44a' });
    o.commands.setClosure(boots.id, { type: 'lacing' });
    // (a boot's lacing starts pale on a dark boot, not in the sole's colour)
    expect(boots.recipe.look.closure).toEqual({ type: 'lacing', color: DETAIL_COLOURS.light });
    expect(o.state.undoLabel).toMatch(/Boots lacing on$/);
    expect(detailColour({ ...boots.recipe, look: { ...boots.recipe.look, colors: { ...boots.recipe.look.colors, base: '#f0f0f0' } } }, 'closure')).toBe(DETAIL_COLOURS.dark);
    expect(() => o.commands.setClosure(boots.id, { type: 'zip' })).toThrow(/Boots takes lacing, or null for none/);
    expect(() => o.commands.setClosure(shoes.id, { type: 'lacing' })).toThrow(/has no front to close/);
    expect(() => o.commands.setClosure(coat.id, { type: 'frogs' })).toThrow(/a closure is one of/);
    o.commands.setClosure(boots.id, { type: null });
    expect(boots.recipe.look.closure).toBe(null);
    o.commands.undo();
    expect(o.state.garments[1].recipe.look.closure.type).toBe('lacing');

    // buttons at the sleeves' ends: where there are sleeves, in the closure's colour where there is a closure
    // (undo put the garments back as copies: read them again)
    const jacket = o.state.garments[0];
    expect([takes(jacket.recipe, 'cuffButtons'), takes(tank.recipe, 'cuffButtons'), takes(skirt.recipe, 'cuffButtons')]).toEqual([true, false, false]);
    expect(o.commands.setCuffButtons(jacket.id, { on: true })).toBe(1);
    expect(jacket.recipe.look.cuffButtons).toEqual({ color: '#d9b44a', count: 1 });
    expect(o.state.undoLabel).toMatch(/cuff buttons on$/);
    expect(o.commands.setCuffButtons(jacket.id, { count: 7 })).toBe(3);
    o.commands.setCuffButtons(jacket.id, { colour: '#FFEEDD' });
    expect(jacket.recipe.look.cuffButtons).toEqual({ color: '#ffeedd', count: 3 });
    expect(() => o.commands.setCuffButtons(jacket.id, { colour: 'gold' })).toThrow(/#rrggbb/);
    expect(() => o.commands.setCuffButtons(tank.id, { on: true })).toThrow(/has no sleeves/);
    expect(() => o.commands.setCuffButtons(skirt.id, { on: true })).toThrow(/has no sleeves/);
    expect(o.commands.setCuffButtons(jacket.id, { count: 0 })).toBe(0);
    expect(jacket.recipe.look.cuffButtons).toBe(null);
    expect(o.state.undoLabel).toMatch(/cuff buttons off$/);
    o.commands.undo();
    expect(o.state.garments[0].recipe.look.cuffButtons).toEqual({ color: '#ffeedd', count: 3 });
    for (const g of o.state.garments) expect(o.findings(g.id).filter((f) => f.severity === 'error')).toEqual([]);
    const again = createOutfit();
    again.commands.open(o.commands.toFile());
    expect(again.state.garments[0].recipe.look).toMatchObject({ closure: { type: 'braid', color: '#d9b44a' }, cuffButtons: { color: '#ffeedd', count: 3 } });
    expect(again.state.garments[1].recipe.look.closure.type).toBe('lacing');
  });

  it('puts an ornamental border on the edges that take one: a motif, a colour, a width and the edges', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'skirt', 'jacket', 'witchhat'] });
    const [tee, skirt, jacket, hat] = o.state.garments;
    for (const g of o.state.garments) expect(g.recipe.look.border).toBe(null);
    // the edges lace can follow
    for (const g of o.state.garments) expect(borderEdgesFor(g.recipe)).toEqual(laceEdgesFor(g.recipe));
    expect(() => o.commands.setBorder(hat.id, { on: true })).toThrow(/takes no border/);
    // turned on: diamonds along the hem, 30 mm, in the trim's colour where that shows, else brass
    expect(o.commands.setBorder(skirt.id, { on: true })).toBe(0.03);
    expect(skirt.recipe.look.border).toEqual({ color: detailColour(skirt.recipe, 'border'), width: 0.03, motif: 'diamonds', at: ['hem'] });
    expect(o.state.undoLabel).toMatch(/border on$/);
    o.commands.setColour(tee.id, 'trim', tee.recipe.look.colors.base);
    expect(detailColour(tee.recipe, 'border')).toMatch(/^#(d9b44a|4f4037|f4f1ea)$/);
    o.commands.setBorder(skirt.id, { motif: 'key', colour: '#D9B44A', width: 0.5, at: ['waist', 'hem'] });
    expect(skirt.recipe.look.border).toEqual({ color: '#d9b44a', width: 0.06, motif: 'key', at: ['waist', 'hem'] });
    expect(o.commands.setBorder(skirt.id, { width: 0.001 })).toBe(0.012);
    expect(() => o.commands.setBorder(skirt.id, { motif: 'stars' })).toThrow(/motif is one of diamonds, zigzag, waves, key/);
    expect(() => o.commands.setBorder(skirt.id, { at: ['cuff'] })).toThrow(/border edges are waist, hem/);
    expect(() => o.commands.setBorder(jacket.id, { at: ['neck'] })).toThrow(/border edges are cuff, hem/);
    o.commands.setBorder(skirt.id, { on: false });
    expect(skirt.recipe.look.border).toBe(null);
    expect(o.state.undoLabel).toMatch(/border off$/);
    o.commands.undo();
    expect(o.state.garments[1].recipe.look.border).toEqual({ color: '#d9b44a', width: 0.012, motif: 'key', at: ['waist', 'hem'] });
    for (const g of o.state.garments) expect(o.findings(g.id).filter((f) => f.severity === 'error')).toEqual([]);
    const again = createOutfit();
    again.commands.open(o.commands.toFile());
    expect(again.state.garments[1].recipe.look.border).toEqual({ color: '#d9b44a', width: 0.012, motif: 'key', at: ['waist', 'hem'] });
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
    expect(() => p.commands.open('not json at all')).toThrow('not an outfit file (it does not read as JSON)');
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
        // with a collar, cuffs and a slit on, so their sizes have rows too; a hood's size has none until the hood is on
        const recipe = { family, style, values: { collar: 'flat', cuff: 'band', slit: 'back' } };
        const but = (...off) => s.fields.filter((k) => !off.includes(k)).sort();
        expect(rowsFor(recipe).map((r) => r.field).sort(), `${family}/${style}`).toEqual(but('hoodSize'));
        expect(groupsFor(recipe).flatMap((g) => g.rows).length).toBe(but('hoodSize').length);
        // with a hood on too: its size, and no collar (a hood has the neckline to itself)
        const hooded = { family, style, values: { collar: 'flat', cuff: 'band', slit: 'back', hood: 'down' } };
        expect(rowsFor(hooded).map((r) => r.field).sort(), `${family}/${style}`).toEqual(s.fields.includes('hood') ? but('collar', 'collarSize') : [...s.fields].sort());
        // without them a size has nothing to change, and no row
        expect(rowsFor({ family, style, values: {} }).map((r) => r.field).sort(), `${family}/${style}`).toEqual(but('collarSize', 'cuffSize', 'hoodSize', 'slitSize'));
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

describe('collars and cuffs', () => {
  it('are values a garment holds once set; put on, each takes a colour that shows on the cloth', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['dress', 'tshirt', 'jacket', 'tank', 'skirt'] });
    let [dress, tee, jacket, tank, skirt] = o.state.garments;
    // a new garment has neither, and its recipe none of the four values
    for (const g of o.state.garments) {
      expect(bandsOn(g.recipe)).toEqual([]);
      expect(['collar', 'collarSize', 'cuff', 'cuffSize'].filter((k) => k in g.recipe.values)).toEqual([]);
    }
    // the dress is dark enough for a pale collar to show; a pale T-shirt's collar stays the shirt's colour
    expect(bandColour(dress.recipe)).toBe(DETAIL_COLOURS.light);
    expect(bandColour({ look: { colors: { base: '#f0f0f0' } } })).toBe(null);
    o.commands.setValue(dress.id, 'collar', 'round');
    expect(dress.recipe.values.collar).toBe('round');
    expect(dress.recipe.look.colors.collar).toBe(DETAIL_COLOURS.light);
    expect(o.state.undoLabel).toMatch(/collar$/);
    expect(bandsOn(dress.recipe)).toEqual(['collar']);
    o.commands.setValue(dress.id, 'cuff', 'band');
    o.commands.setValue(dress.id, 'cuffSize', 0.3);
    expect(dress.recipe.look.colors.cuff).toBe(DETAIL_COLOURS.light);
    expect(bandsOn(dress.recipe)).toEqual(['collar', 'cuff']);
    // another kind of collar keeps the colour it has; one undo takes the collar and its colour off together
    o.commands.setBandColour(dress.id, 'collar', '#FFEEDD');
    o.commands.setValue(dress.id, 'collar', 'flat', { coalesce: false });
    expect(dress.recipe.look.colors.collar).toBe('#ffeedd');
    o.commands.setValue(tee.id, 'collar', 'stand');
    expect(tee.recipe.look.colors.collar).toBe(bandColour(tee.recipe) ?? undefined);
    const had = tee.recipe.look.colors.collar;
    o.commands.undo();
    [dress, tee, jacket, tank, skirt] = o.state.garments;
    expect('collar' in tee.recipe.values).toBe(false);
    expect(tee.recipe.look.colors.collar).toBe(undefined);
    o.commands.redo();
    [dress, tee, jacket, tank, skirt] = o.state.garments;
    expect([tee.recipe.values.collar, tee.recipe.look.colors.collar]).toEqual(['stand', had]);
    // the cloth's colour again, and its own again
    o.commands.setBandColour(dress.id, 'cuff', null);
    expect('cuff' in dress.recipe.look.colors).toBe(false);
    expect(o.state.undoLabel).toMatch(/cuff in the cloth's colour$/);
    o.commands.setBandColour(dress.id, 'cuff', true);
    expect(dress.recipe.look.colors.cuff).toBe(DETAIL_COLOURS.light);
    // only the garments that take them, and only while they have them
    expect(() => o.commands.setValue(skirt.id, 'collar', 'flat')).toThrow(/no collar/);
    expect(() => o.commands.setValue(tank.id, 'cuff', 'band')).toThrow(/no cuff/);
    expect(() => o.commands.setValue(dress.id, 'collar', 'ruff')).toThrow(/none, stand, flat, round/);
    expect(() => o.commands.setBandColour(jacket.id, 'cuff', '#ffffff')).toThrow(/no cuffs/);
    expect(() => o.commands.setBandColour(skirt.id, 'collar', '#ffffff')).toThrow(/no collar/);
    expect(() => o.commands.setBandColour(dress.id, 'collar', 'white')).toThrow(/#rrggbb/);
    o.commands.setValue(jacket.id, 'cuff', 'turned');
    expect(bandsOn(jacket.recipe)).toEqual(['cuff']);
    // taken off, the garment keeps the colour for when it is put back on, and builds as it did
    o.commands.setValue(dress.id, 'collar', 'none', { coalesce: false });
    expect(bandsOn(dress.recipe)).toEqual(['cuff']);
    expect(dress.recipe.look.colors.collar).toBe('#ffeedd');
    // everything set checks clean, and the outfit file brings it back
    for (const g of o.state.garments) expect(o.findings(g.id).filter((f) => f.severity === 'error')).toEqual([]);
    const q = createOutfit();
    q.commands.open(JSON.stringify(o.commands.toFile()));
    expect(q.recipes()).toEqual(o.recipes());
  });

  it('have rows in the Tailor table, named, with a size only while the garment has one', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['shirt'] });
    const g = o.state.garments[0];
    const fields = () => rowsFor(g.recipe).map((r) => r.field);
    expect(fields()).toEqual(expect.arrayContaining(['collar', 'cuff']));
    expect(fields()).not.toEqual(expect.arrayContaining(['collarSize']));
    expect(fields()).not.toEqual(expect.arrayContaining(['cuffSize']));
    o.commands.setValue(g.id, 'collar', 'flat');
    expect(fields()).toEqual(expect.arrayContaining(['collar', 'collarSize']));
    const collar = rowsFor(g.recipe).find((r) => r.field === 'collar'), cuff = rowsFor(g.recipe).find((r) => r.field === 'cuff');
    expect([collar.group, collar.name, collar.show('flat'), collar.names.round]).toEqual(['neck', 'Collar', 'Flat', 'Round']);
    expect([cuff.group, cuff.name, cuff.show('turned'), cuff.names.none]).toEqual(['sleeve', 'Cuffs', 'Turned back', 'None']);
    expect(rowsFor(g.recipe).find((r) => r.field === 'neckline').names.v).toBe('V');
  });

  it('on a jacket or a robe with an open front a flat collar is lapels and a round one a shawl collar, starting as the cloth', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['jacket', 'robe', 'shirt'] });
    let [jacket, robe, shirt] = o.state.garments;
    const row = (g, field = 'collar') => rowsFor(g.recipe).find((r) => r.field === field);
    // the choices are named for what they give: both are open as they come, a shirt has no front to open
    expect([jacket.recipe.values.open > 0.02, robe.recipe.values.open > 0.02]).toEqual([true, true]);
    expect([row(jacket).names.none, row(jacket).names.stand, row(jacket).names.flat, row(jacket).names.round]).toEqual(['None', 'Stand', 'Lapels', 'Shawl']);
    expect([row(robe).show('flat'), row(robe).show('round'), row(shirt).show('flat'), row(shirt).show('round')]).toEqual(['Lapels', 'Shawl', 'Flat', 'Round']);
    expect(row(jacket).means).toMatch(/lapels/);
    // put on, a coat's collar is its own cloth turned back: no colour of its own, where a dark shirt's is pale
    expect(bandColour(jacket.recipe)).toBe(DETAIL_COLOURS.light);
    expect(bandColour(jacket.recipe, 'collar')).toBe(null);
    expect(bandColour({ family: 'top', look: jacket.recipe.look }, 'collar')).toBe(DETAIL_COLOURS.light);
    o.commands.setValue(jacket.id, 'collar', 'flat');
    expect([jacket.recipe.values.collar, 'collar' in jacket.recipe.look.colors]).toEqual(['flat', false]);
    expect(bandsOn(jacket.recipe)).toEqual(['collar']);
    expect(row(jacket, 'collarSize').name).toBe('Collar size');
    // its own colour is the pale one it would take on any cloth it shows on; the cuffs still start pale
    o.commands.setBandColour(jacket.id, 'collar', true);
    expect(jacket.recipe.look.colors.collar).toBe(DETAIL_COLOURS.light);
    o.commands.setBandColour(jacket.id, 'collar', null);
    o.commands.setValue(jacket.id, 'cuff', 'turned');
    expect(jacket.recipe.look.colors.cuff).toBe(DETAIL_COLOURS.light);
    // shut, the front has no edge to turn back, and the collar is a top's
    o.commands.setValue(jacket.id, 'open', 0, { coalesce: false });
    expect([row(jacket).show('flat'), row(jacket).names.round]).toEqual(['Flat', 'Round']);
    o.commands.undo();
    [jacket, robe, shirt] = o.state.garments;
    expect(row(jacket).show('flat')).toBe('Lapels');
    o.commands.setValue(robe.id, 'collar', 'round');
    expect('collar' in robe.recipe.look.colors).toBe(false);
    for (const g of o.state.garments) expect(o.findings(g.id).filter((f) => f.severity === 'error')).toEqual([]);
    const q = createOutfit();
    q.commands.open(JSON.stringify(o.commands.toFile()));
    expect(q.recipes()).toEqual(o.recipes());
  });
});

describe('a frill and a petticoat', () => {
  it('are values a garment holds once set; a petticoat starts pale where that shows, a frill as the cloth', () => {
    const now = clock();
    const o = createOutfit({ now });
    o.commands.newOutfit({ presets: ['dress', 'skirt', 'apron', 'tshirt'] });
    let [dress, skirt, apron, tee] = o.state.garments;
    const again = () => { [dress, skirt, apron, tee] = o.state.garments; };
    expect(BANDS).toEqual(['collar', 'cuff', 'hood', 'frill', 'petticoat']);
    // a new garment has neither, and its recipe neither value
    for (const g of o.state.garments) {
      expect(bandsOn(g.recipe)).toEqual([]);
      expect(['frill', 'petticoat'].filter((k) => k in g.recipe.values)).toEqual([]);
    }
    // a frill is the cloth it is sewn to; a petticoat is pale under a dark dress, and the cloth's under a pale one
    expect(bandColour(dress.recipe, 'frill')).toBe(null);
    expect(bandColour(dress.recipe, 'petticoat')).toBe(DETAIL_COLOURS.light);
    expect(bandColour({ look: { colors: { base: '#f0f0f0' } } }, 'petticoat')).toBe(null);
    o.commands.setValue(dress.id, 'frill', 0.5);
    expect(dress.recipe.values.frill).toBe(0.5);
    expect('frill' in (dress.recipe.look.colors || {})).toBe(false);
    expect(o.state.undoLabel).toMatch(/frill$/);
    expect(bandsOn(dress.recipe)).toEqual(['frill']);
    // dragged, a petticoat's first value brings its colour and the next joins it: one undo takes both off
    now.add(5000);
    o.commands.setValue(dress.id, 'petticoat', 0.2);
    now.add(100);
    o.commands.setValue(dress.id, 'petticoat', 0.6);
    expect([dress.recipe.values.petticoat, dress.recipe.look.colors.petticoat]).toEqual([0.6, DETAIL_COLOURS.light]);
    expect(bandsOn(dress.recipe)).toEqual(['frill', 'petticoat']);
    o.commands.undo();
    again();
    expect('petticoat' in dress.recipe.values).toBe(false);
    expect(dress.recipe.look.colors.petticoat).toBe(undefined);
    expect(dress.recipe.values.frill).toBe(0.5);
    o.commands.redo();
    again();
    expect([dress.recipe.values.petticoat, dress.recipe.look.colors.petticoat]).toEqual([0.6, DETAIL_COLOURS.light]);
    // a frill in a colour of its own, the cloth's again, and its own again (a pale one, as the Look panel's switch gives)
    o.commands.setBandColour(dress.id, 'frill', '#C9D6E8');
    expect(dress.recipe.look.colors.frill).toBe('#c9d6e8');
    o.commands.setBandColour(dress.id, 'frill', null);
    expect('frill' in dress.recipe.look.colors).toBe(false);
    expect(o.state.undoLabel).toMatch(/frill in the cloth's colour$/);
    o.commands.setBandColour(dress.id, 'frill', true);
    expect(dress.recipe.look.colors.frill).toBe(DETAIL_COLOURS.light);
    // 0 takes it off; the garment keeps the colour for when it is put back, and no new one is given then
    o.commands.setBandColour(dress.id, 'petticoat', '#FFEEDD');
    o.commands.setValue(dress.id, 'petticoat', 0, { coalesce: false });
    expect(bandsOn(dress.recipe)).toEqual(['frill']);
    expect(dress.recipe.look.colors.petticoat).toBe('#ffeedd');
    expect(() => o.commands.setBandColour(dress.id, 'petticoat', '#ffffff')).toThrow(/no petticoat/);
    o.commands.setValue(dress.id, 'petticoat', 1, { coalesce: false });
    expect(dress.recipe.look.colors.petticoat).toBe('#ffeedd');
    // only the garments that take them: an apron has a frill and no petticoat, a T-shirt neither; numbers are kept in range
    o.commands.setValue(apron.id, 'frill', 0.7);
    expect(bandsOn(apron.recipe)).toEqual(['frill']);
    expect(() => o.commands.setValue(apron.id, 'petticoat', 0.5)).toThrow(/no petticoat/);
    expect(() => o.commands.setValue(tee.id, 'frill', 0.5)).toThrow(/no frill/);
    expect(() => o.commands.setBandColour(tee.id, 'frill', '#ffffff')).toThrow(/no frill/);
    expect(() => o.commands.setBandColour(skirt.id, 'frill', '#ffffff')).toThrow(/no frill/);
    expect(o.commands.setValue(skirt.id, 'frill', 2)).toBe(1);
    expect(o.commands.setValue(skirt.id, 'petticoat', -1)).toBe(0);
    expect(bandsOn(skirt.recipe)).toEqual(['frill']);
    // everything set checks clean, and the outfit file brings it back
    for (const g of o.state.garments) expect(o.findings(g.id).filter((f) => f.severity === 'error')).toEqual([]);
    const q = createOutfit();
    q.commands.open(JSON.stringify(o.commands.toFile()));
    expect(q.recipes()).toEqual(o.recipes());
  });

  it('have rows in the Tailor table under Hem, reading in centimetres', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['dress', 'apron', 'tshirt', 'legs'] });
    const [dress, apron, tee, trousers] = o.state.garments;
    const hem = (g) => groupsFor(g.recipe).find((x) => x.id === 'hem');
    expect(hem(dress)).toMatchObject({ name: 'Hem', open: false });
    expect(hem(dress).rows.map((r) => r.field)).toEqual(['frill', 'petticoat']);
    expect(hem(apron).rows.map((r) => r.field)).toEqual(['frill']);
    expect(hem(tee)).toBe(undefined);
    expect(hem(trousers)).toBe(undefined);
    const [frill, petticoat] = hem(dress).rows;
    expect([frill.name, frill.show(0), frill.show(0.5), frill.show(1)]).toEqual(['Frill', 'none', '5.0 cm', '8.0 cm']);
    expect([petticoat.name, petticoat.show(0), petticoat.show(0.2), petticoat.show(1)]).toEqual(['Petticoat', 'none', '2.4 cm', '6.0 cm']);
    expect([frill.def.min, frill.def.max, frill.def.default, frill.def.optional]).toEqual([0, 1, 0, true]);
  });
});

describe('a skirt\'s slit', () => {
  it('has rows under Hem while a slit would be built, and its height once it has one', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['skirt', 'dress'] });
    const [skirt, dress] = o.state.garments;
    const hem = (g) => groupsFor(g.recipe).find((x) => x.id === 'hem').rows.map((r) => r.field);
    expect(hem(skirt)).toEqual(['frill', 'petticoat', 'slit']);
    expect(hem(dress)).toEqual(['frill', 'petticoat']);
    const row = rowsFor(skirt.recipe).find((r) => r.field === 'slit');
    expect([row.name, row.def.type, row.def.default, row.def.optional]).toEqual(['Slit', 'enum', 'none', true]);
    expect(row.def.values.map((v) => row.show(v))).toEqual(['None', 'Back', 'Left side', 'Right side', 'Both sides']);
    // a new skirt holds no slit; set, the value is in its recipe and its height has a row
    expect('slit' in skirt.recipe.values).toBe(false);
    o.commands.setValue(skirt.id, 'slit', 'sides');
    expect(o.state.garments[0].recipe.values.slit).toBe('sides');
    expect(hem(o.state.garments[0])).toEqual(['frill', 'petticoat', 'slit', 'slitSize']);
    const size = rowsFor(o.state.garments[0].recipe).find((r) => r.field === 'slitSize');
    expect([size.name, size.show(0.5), size.percent, size.def.default]).toEqual(['Slit height', '50 %', true, 0.5]);
    o.commands.setValue(skirt.id, 'slitSize', 0.8);
    // with pleats, Swing, a frill or a petticoat the builder cuts none, and the rows go
    for (const [field, on, off] of [['pleats', 8, 0], ['swing', 0.5, 0], ['frill', 0.5, 0], ['petticoat', 0.5, 0]]) {
      o.commands.setValue(skirt.id, field, on);
      expect(hem(o.state.garments[0]), field).toEqual(['frill', 'petticoat']);
      o.commands.setValue(skirt.id, field, off);
      expect(hem(o.state.garments[0]), field).toEqual(['frill', 'petticoat', 'slit', 'slitSize']);
    }
    // the outfit file keeps both values, and a file opened again holds them
    const file = o.commands.toFile();
    expect(file.garments[0].values).toMatchObject({ slit: 'sides', slitSize: 0.8 });
    const q = createOutfit();
    q.commands.open(file);
    expect(q.recipes()[0].values).toMatchObject({ slit: 'sides', slitSize: 0.8 });
  });
});

describe('a top over a top (VRMX-A D49)', () => {
  it('has an Over a top row under Shape; yes is kept in its recipe, no is the top it was, and two tops are worn together', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['shirt', 'hoodie'] });
    const [shirt, hoodie] = o.state.garments.map((g) => g.id);
    const before = JSON.stringify(o.commands.toFile().garments);
    const row = rowsFor(o.state.garments[1].recipe).find((r) => r.field === 'overTop');
    expect([row.name, row.group, row.def.type, row.def.optional]).toEqual(['Over a top', 'shape', 'enum', true]);
    expect(row.def.values.map((v) => row.show(v))).toEqual(['No', 'Yes, over the other top']);
    for (const preset of ['tank', 'tshirt', 'hoodie']) expect(rowsFor({ ...PRESETS[preset], values: {} }).some((r) => r.field === 'overTop'), preset).toBe(true);
    for (const preset of ['jacket', 'dress', 'skirt']) expect(rowsFor({ ...PRESETS[preset], values: {} }).some((r) => r.field === 'overTop'), preset).toBe(false);
    // no where it is no: nothing changes
    o.commands.setValue(hoodie, 'overTop', 'no');
    expect([o.state.dirty, o.state.undoLabel]).toEqual([false, '']);
    expect(o.commands.setValue(hoodie, 'overTop', 'yes')).toBe('yes');
    expect(o.state.garments[1].recipe.values.overTop).toBe('yes');
    expect(o.state.undoLabel).toBe('Sweatshirt over a top');
    expect(o.commands.toFile().garments[1].values.overTop).toBe('yes');
    // and back: the recipe holds no word again
    o.commands.setValue(hoodie, 'overTop', 'no');
    expect('overTop' in o.state.garments[1].recipe.values).toBe(false);
    expect(JSON.stringify(o.commands.toFile().garments)).toBe(before);
    expect(shirt).toBeTruthy();
  });
});

describe('a cardigan: a top with an open front', () => {
  it('is a preset and a style: added beside a shirt it is worn over it, with an Opening that can be shut', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['shirt', 'skirt', 'cardigan'] });
    const [shirt, , cardigan] = o.state.garments;
    for (const g of o.state.garments) expect(o.findings(g.id), g.recipe.preset).toEqual([]);
    expect(o.liesOf(cardigan.id)).toMatchObject({ lies: 'out', by: 'tuck' });
    const row = () => rowsFor(cardigan.recipe).find((r) => r.field === 'open');
    expect([row().name, row().group, row().percent, row().show(0.2), row().show(0)]).toEqual(['Opening', 'shape', true, '20 %', 'shut']);
    for (const preset of ['tshirt', 'tank', 'hoodie', 'dress']) expect(rowsFor(PRESETS[preset]).some((r) => r.field === 'open'), preset).toBe(false);
    expect(rowsFor(PRESETS.jacket).find((r) => r.field === 'open').show(0)).toBe('0 %');
    expect(stylesOf('top').map((s) => s.name)).toEqual(['Regular', 'Straps', 'Loose', 'Cardigan']);
    // open: trim and stripes can follow the front, lace cannot, and there is no cloth for a bow; shut, there is
    expect(edgesFor(cardigan.recipe)).toEqual(['neck', 'cuff', 'front', 'hem']);
    expect(laceEdgesFor(cardigan.recipe)).toEqual(['cuff', 'hem']);
    expect(() => o.commands.setBow(cardigan.id, '#ff0000')).toThrow('takes no bow');
    o.commands.setValue(cardigan.id, 'open', 0);
    expect(edgesFor(cardigan.recipe)).toEqual(['neck', 'cuff', 'hem']);
    o.commands.setBow(cardigan.id, '#ff0000');
    expect(cardigan.recipe.look.bow).toBe('#ff0000');
    // a shirt made a cardigan takes the value, and a shirt again has none
    o.commands.setStyle(shirt.id, 'cardigan');
    expect(shirt.recipe.values.open).toBe(0);
    o.commands.setStyle(shirt.id, 'regular');
    expect('open' in shirt.recipe.values).toBe(false);
    expect(o.findings(shirt.id).filter((f) => f.severity === 'error')).toEqual([]);
  });
});

describe('a top worn tucked in or out', () => {
  const worn = (o, id) => rowsFor(o.state.garments.find((g) => g.id === id).recipe, o.liesOf(id)).find((r) => r.field === 'tuck');

  it('has a Worn row under Shape; worn out is kept in its recipe, and tucked in again it is the top it was', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'skirt'] });
    const [top, skirt] = o.state.garments.map((g) => g.id);
    const before = JSON.stringify(o.commands.toFile().garments);
    expect(groupsFor(o.state.garments[0].recipe).find((x) => x.id === 'shape').rows.map((r) => r.field)).toEqual(['length', 'sleeve', 'tuck', 'overTop']);
    for (const preset of ['tank', 'hoodie']) expect(rowsFor({ ...PRESETS[preset], values: {} }).some((r) => r.field === 'tuck'), preset).toBe(true);
    expect(rowsFor(o.state.garments[1].recipe).some((r) => r.field === 'tuck')).toBe(false);
    const row = worn(o, top);
    expect([row.name, row.def.type, row.def.default, row.def.optional, row.shown, row.off, row.note]).toEqual(['Worn', 'enum', 'in', true, 'in', undefined, undefined]);
    expect(row.def.values.map((v) => row.show(v))).toEqual(['Tucked in', 'Worn out']);
    expect(CHOICE_NAMES.tuck).toEqual({ in: 'Tucked in', out: 'Worn out' });
    // a new top holds no word, and how it lies is asked of the outfit; a skirt is not asked
    expect('tuck' in o.state.garments[0].recipe.values).toBe(false);
    expect(o.liesOf(top)).toEqual({ lies: 'in', by: null, over: null, name: null });
    expect(o.liesOf(skirt)).toBe(null);
    // tucked in where it is tucked in: nothing changes, and nothing to undo
    o.commands.setValue(top, 'tuck', 'in');
    expect([o.state.dirty, o.state.undoLabel]).toEqual([false, '']);
    // worn out: in the recipe, one undo step, and over the skirt
    expect(o.commands.setValue(top, 'tuck', 'out')).toBe('out');
    expect(o.state.garments[0].recipe.values.tuck).toBe('out');
    expect(o.state.undoLabel).toBe('T-shirt worn out');
    expect(o.liesOf(top)).toEqual({ lies: 'out', by: 'tuck', over: 1, name: 'Skirt' });
    expect([worn(o, top).shown, worn(o, top).off]).toEqual(['out', undefined]);
    // the outfit file keeps it, and a file opened again holds it
    const file = o.commands.toFile();
    expect(file.garments[0].values.tuck).toBe('out');
    const q = createOutfit();
    q.commands.open(file);
    expect(q.recipes()[0].values.tuck).toBe('out');
    // tucked in again: no word left, the garments as they were written before
    o.commands.setValue(top, 'tuck', 'in');
    expect('tuck' in o.state.garments[0].recipe.values).toBe(false);
    expect(JSON.stringify(o.commands.toFile().garments)).toBe(before);
    expect(o.state.undoLabel).toBe('T-shirt tucked in');
    o.commands.undo();
    expect(o.state.garments[0].recipe.values.tuck).toBe('out');
    // a skirt takes no such value
    expect(() => o.commands.setValue(skirt, 'tuck', 'out')).toThrow(/has no tuck/);
    expect(() => o.commands.setValue(top, 'tuck', 'sideways')).toThrow(/takes in, out/);
  });

  it('shows what is built: over trousers by the outfit\'s order it reads Worn out, and Tucked in is not offered until it is moved', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['pants', 'tshirt'] });
    const [pants, top] = o.state.garments.map((g) => g.id);
    expect(o.liesOf(top)).toEqual({ lies: 'out', by: 'order', over: 0, name: 'Trousers' });
    const row = worn(o, top);
    expect(row.shown).toBe('out');
    expect(row.off).toEqual({ in: tuckedReason('Trousers') });
    expect(row.note).toMatch(/^It lies over the Trousers by the outfit's order\. Move it above them/);
    expect('tuck' in o.state.garments[1].recipe.values).toBe(false);
    // it cannot be tucked in from here, with the word or without
    expect(() => o.commands.setValue(top, 'tuck', 'in')).toThrow(tuckedReason('Trousers'));
    o.commands.setValue(top, 'tuck', 'out');
    expect(o.liesOf(top)).toMatchObject({ lies: 'out', by: 'tuck', over: 0 });
    expect(worn(o, top).off).toBe(undefined);
    expect(() => o.commands.setValue(top, 'tuck', 'in')).toThrow(tuckedReason('Trousers'));
    expect(o.state.garments[1].recipe.values.tuck).toBe('out');
    // moved above the trousers it can be: tucked in, the trousers are over it
    o.commands.move(top, -1);
    expect(o.state.garments.map((g) => g.id)).toEqual([top, pants]);
    expect(o.liesOf(top)).toMatchObject({ lies: 'out', by: 'tuck', over: 1 });
    o.commands.setValue(top, 'tuck', 'in');
    expect(o.liesOf(top)).toEqual({ lies: 'in', by: null, over: null, name: null });
    expect(worn(o, top).shown).toBe('in');
    // a garment's own name is the one the reason gives
    o.commands.move(top, 1);
    o.commands.rename(pants, 'Jeans');
    expect(worn(o, top).off).toEqual({ in: tuckedReason('Jeans') });
  });
});

describe('trousers worn with footwear', () => {
  const row = (o, id) => rowsFor(o.state.garments.find((g) => g.id === id).recipe, o.liesOf(id)).find((r) => r.field === 'legTuck');

  it('offers how loose each is or over them, refuses tucked in, and reads an earlier tucked in as how loose each is (AB-D-0326, AB-D-0328)', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['pants', 'boots'] });
    const [pants] = o.state.garments.map((g) => g.id);
    // fitted trousers in boots: tucked in by how loose each is, and the first choice says so
    expect(o.liesOf(pants)).toMatchObject({ legs: true, lies: 'in', by: 'looseness', name: 'Boots' });
    expect([row(o, pants).values, row(o, pants).shown, row(o, pants).names.auto]).toEqual([['auto', 'out'], 'auto', 'Tucked into the Boots, by how loose each is']);
    expect(() => o.commands.setValue(pants, 'legTuck', 'in')).toThrow(/tucked in is not a choice/);
    expect(o.state.garments[0].recipe.values.legTuck).toBeUndefined();
    o.commands.setValue(pants, 'legTuck', 'out');
    expect([o.liesOf(pants).lies, row(o, pants).shown]).toEqual(['out', 'out']);
    // wide trousers in shoes: over them by how loose each is
    const q = createOutfit();
    q.commands.newOutfit({ presets: ['pants', 'shoes'] });
    const [p2] = q.state.garments.map((g) => g.id);
    q.commands.setValue(p2, 'fit', 1); q.commands.setValue(p2, 'flare', 0.6);
    expect(row(q, p2).names.auto).toBe('Over the Shoes, by how loose each is');
    // an earlier version's tucked in: shown as how loose each is, with a note, and drawn so (too wide: over them)
    q.state.garments[0].recipe.values.legTuck = 'in';
    expect(q.liesOf(p2)).toMatchObject({ lies: 'out', taken: false });
    expect([row(q, p2).shown, row(q, p2).note]).toEqual(['auto', 'Set to tucked in by an earlier version: worn by how loose each is.']);
  });
});

describe('a hood', () => {
  it('is a value a top holds once set; it starts as the cloth, and has the neckline to itself while it is on', () => {
    const now = clock();
    const o = createOutfit({ now });
    o.commands.newOutfit({ presets: ['hoodie', 'tshirt', 'jacket', 'dress', 'tank'] });
    let [top, tee, jacket, dress, tank] = o.state.garments;
    const again = () => { [top, tee, jacket, dress, tank] = o.state.garments; };
    // a new garment has none, and its recipe neither value
    for (const g of o.state.garments) {
      expect(bandsOn(g.recipe)).toEqual([]);
      expect(['hood', 'hoodSize'].filter((k) => k in g.recipe.values)).toEqual([]);
    }
    // a hood is the cloth it is sewn to: put on, it takes no colour
    expect(bandColour(top.recipe, 'hood')).toBe(null);
    o.commands.setValue(top.id, 'hood', 'down');
    expect(top.recipe.values.hood).toBe('down');
    expect('hood' in (top.recipe.look.colors || {})).toBe(false);
    expect(o.state.undoLabel).toMatch(/hood$/);
    expect(bandsOn(top.recipe)).toEqual(['hood']);
    o.commands.undo();
    again();
    expect('hood' in top.recipe.values).toBe(false);
    o.commands.redo();
    again();
    expect(top.recipe.values.hood).toBe('down');
    // its size, kept in range, and joined into one step while it is dragged
    now.add(5000);
    o.commands.setValue(top.id, 'hoodSize', 0.2);
    now.add(100);
    expect(o.commands.setValue(top.id, 'hoodSize', 2)).toBe(1);
    o.commands.undo();
    again();
    expect('hoodSize' in top.recipe.values).toBe(false);
    expect(top.recipe.values.hood).toBe('down');
    expect(() => o.commands.setValue(top.id, 'hood', 'up')).toThrow(/none, down/);
    // a colour of its own, the cloth's again, and its own again (a pale one, as the Look panel's switch gives)
    o.commands.setBandColour(top.id, 'hood', '#226B62');
    expect(top.recipe.look.colors.hood).toBe('#226b62');
    o.commands.setBandColour(top.id, 'hood', null);
    expect('hood' in top.recipe.look.colors).toBe(false);
    expect(o.state.undoLabel).toMatch(/hood in the cloth's colour$/);
    o.commands.setBandColour(top.id, 'hood', true);
    expect(top.recipe.look.colors.hood).toBe(DETAIL_COLOURS.light);
    // with a hood on, a collar is not one of the garment's parts: its values stay, and it is back with the hood off
    o.commands.setValue(tee.id, 'collar', 'flat');
    o.commands.setValue(tee.id, 'collarSize', 0.8, { coalesce: false });
    const collarColour = tee.recipe.look.colors.collar ?? null;
    expect(bandsOn(tee.recipe)).toEqual(['collar']);
    o.commands.setValue(tee.id, 'hood', 'down', { coalesce: false });
    expect(bandsOn(tee.recipe)).toEqual(['hood']);
    expect([tee.recipe.values.collar, tee.recipe.values.collarSize, tee.recipe.look.colors.collar ?? null]).toEqual(['flat', 0.8, collarColour]);
    expect(() => o.commands.setBandColour(tee.id, 'collar', '#ffffff')).toThrow(/no collar/);
    o.commands.setValue(tee.id, 'hood', 'none', { coalesce: false });
    expect(bandsOn(tee.recipe)).toEqual(['collar']);
    expect(() => o.commands.setBandColour(tee.id, 'hood', '#ffffff')).toThrow(/no hood/);
    // only the tops with shoulders: a jacket, a dress and a strap top take none
    for (const g of [jacket, dress, tank]) {
      expect(() => o.commands.setValue(g.id, 'hood', 'down')).toThrow(/no hood/);
      expect(() => o.commands.setBandColour(g.id, 'hood', '#ffffff')).toThrow(/no hood/);
    }
    // everything set checks clean, and the outfit file brings it back
    for (const g of o.state.garments) expect(o.findings(g.id).filter((f) => f.severity === 'error')).toEqual([]);
    const q = createOutfit();
    q.commands.open(JSON.stringify(o.commands.toFile()));
    expect(q.recipes()).toEqual(o.recipes());
  });

  it('has rows in the Tailor table under Neckline: its size only while it is on, and no collar rows then', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['hoodie', 'jacket', 'dress'] });
    const [top, jacket, dress] = o.state.garments;
    const neck = (g) => groupsFor(g.recipe).find((x) => x.id === 'neck')?.rows.map((r) => r.field);
    expect(neck(top)).toEqual(['neckline', 'neckDepth', 'collar', 'hood']);
    expect(neck(dress)).toEqual(['neckline', 'neckDepth', 'collar']);
    // a jacket takes a collar and no hood
    expect(neck(jacket)).toEqual(['collar']);
    o.commands.setValue(top.id, 'collar', 'stand');
    expect(neck(top)).toEqual(['neckline', 'neckDepth', 'collar', 'collarSize', 'hood']);
    o.commands.setValue(top.id, 'hood', 'down');
    expect(neck(top)).toEqual(['neckline', 'neckDepth', 'hood', 'hoodSize']);
    const rows = rowsFor(top.recipe), hood = rows.find((r) => r.field === 'hood'), size = rows.find((r) => r.field === 'hoodSize');
    expect([hood.name, hood.show('none'), hood.show('down'), hood.def.optional]).toEqual(['Hood', 'None', 'Down', true]);
    expect([size.name, size.show(0.5), size.def.min, size.def.max, size.def.default]).toEqual(['Hood size', '50 %', 0, 1, 0.5]);
    expect(hood.means).toMatch(/no collar/);
    o.commands.setValue(top.id, 'hood', 'none');
    expect(neck(top)).toEqual(['neckline', 'neckDepth', 'collar', 'collarSize', 'hood']);
  });
});

describe('bands: a choker, wristbands, a garter and a belt', () => {
  it('are added from their presets or their families, a limb\'s band on one side or both', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['choker', 'wristbands', 'garter', 'belt'] });
    expect(o.recipes().map((r) => `${r.family}/${r.style}`)).toEqual(['neckwear/choker', 'wrap/arm', 'wrap/leg', 'wrap/waist']);
    const garter = o.state.garments[2];
    expect(garter.recipe.values.side).toBe('left');
    expect(o.commands.setValue(garter.id, 'side', 'both')).toBe('both');
    expect(o.state.undoLabel).toMatch(/side$/i);
    expect(() => o.commands.setValue(garter.id, 'side', 'middle')).toThrow(/both/);
    // a choker and a belt go round the middle: no side
    expect(() => o.commands.setValue(o.state.garments[0].id, 'side', 'left')).toThrow(/has no side/);
    expect(() => o.commands.setValue(o.state.garments[3].id, 'side', 'left')).toThrow(/has no side/);
    // a family adds its first style; a band changes what it goes round and keeps its values
    const band = o.commands.add('wrap');
    expect(o.recipes().at(-1)).toMatchObject({ family: 'wrap', style: 'arm' });
    o.commands.setValue(band, 'rise', 0.4);
    o.commands.setStyle(band, 'leg');
    expect(o.recipes().at(-1)).toMatchObject({ family: 'wrap', style: 'leg', values: { rise: 0.4 } });
    expect(stylesOf('wrap').map((x) => x.name)).toEqual(['Arm', 'Leg', 'Waist']);
    expect(stylesOf('neckwear').map((x) => x.name)).toEqual(['Choker', 'Tie', 'Bow']);
  });

  it('have rows in the Tailor table named for a band: its width, where it is, its side', () => {
    const rows = (id, values = {}) => rowsFor({ ...PRESETS[id], values: { ...PRESETS[id].values, ...values } });
    const row = (id, field) => rows(id).find((r) => r.field === field);
    expect(rows('wristbands').map((r) => r.field).sort()).toEqual(['fit', 'length', 'rise', 'side', 'thickness']);
    expect(rows('belt').map((r) => r.field).sort()).toEqual(['fit', 'length', 'rise', 'thickness']);
    expect(['choker', 'wristbands', 'garter', 'belt'].map((id) => row(id, 'length').name)).toEqual(['Width', 'Width', 'Width', 'Width']);
    expect(['choker', 'wristbands', 'garter', 'belt'].map((id) => row(id, 'rise').name)).toEqual(['Height', 'Place', 'Place', 'Rise']);
    // a choker's and a belt's width in millimetres, as vrmx-core's ringSpan makes them on Spec
    expect(row('choker', 'length').show(PRESETS.choker.values.length)).toBe('18 mm');
    expect(row('choker', 'length').show(1)).toBe('35 mm');
    expect(row('belt', 'length').show(PRESETS.belt.values.length)).toBe('41 mm');
    expect(row('wristbands', 'length').show(0.3)).toBe('30 %');
    const side = row('garter', 'side');
    expect([side.name, side.group, side.def.type, side.show('left'), side.show('both')]).toEqual(['Side', 'shape', 'enum', 'Left', 'Both']);
    expect(side.names).toEqual({ both: 'Both', left: 'Left', right: 'Right' });
  });

  it('take trim, lace and a border on their two edges', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['belt', 'choker'] });
    const [belt, choker] = o.state.garments;
    for (const g of [belt, choker]) {
      expect(edgesFor(g.recipe)).toEqual(['upper', 'lower']);
      expect(laceEdgesFor(g.recipe)).toEqual(['upper', 'lower']);
      expect(borderEdgesFor(g.recipe)).toEqual(['upper', 'lower']);
      expect(closuresFor(g.recipe)).toEqual([]);
    }
    o.commands.setBorder(belt.id, { motif: 'key', at: ['lower'] });
    expect(belt.recipe.look.border).toMatchObject({ motif: 'key', at: ['lower'] });
    o.commands.setLace(choker.id, { at: ['lower'] });
    expect(choker.recipe.look.lace.at).toEqual(['lower']);
  });
});

describe('a tie and a bow', () => {
  it('are added from their presets, and a neckwear changes between a choker, a tie and a bow', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['shirt', 'necktie', 'ribbon'] });
    expect(o.recipes().map((r) => `${r.family}/${r.style}`)).toEqual(['top/regular', 'neckwear/tie', 'neckwear/bow']);
    const [, tie, bow] = o.state.garments;
    // a bow has tails, a tie none
    expect(o.commands.setValue(bow.id, 'tails', 0)).toBe(0);
    expect(() => o.commands.setValue(tie.id, 'tails', 0.5)).toThrow(/has no tails/);
    expect(() => o.commands.setValue(tie.id, 'rise', 0.5)).toThrow(/has no rise/);
    // a tie made a bow keeps its length and its width; made a choker, its length
    o.commands.setValue(tie.id, 'length', 0.4);
    o.commands.setStyle(tie.id, 'bow');
    expect(tie.recipe).toMatchObject({ family: 'neckwear', style: 'bow', values: { length: 0.4, flare: 0.5 } });
    o.commands.setStyle(tie.id, 'choker');
    expect(tie.recipe).toMatchObject({ family: 'neckwear', style: 'choker', values: { length: 0.4 } });
    expect(tie.recipe.values.flare).toBeUndefined();
  });

  it('have rows in the Tailor table named for them, in the sizes vrmx-core makes them', () => {
    const rows = (id) => rowsFor(PRESETS[id]);
    const row = (id, field) => rows(id).find((r) => r.field === field);
    expect(rows('necktie').map((r) => r.field).sort()).toEqual(['flare', 'length', 'thickness']);
    expect(rows('ribbon').map((r) => r.field).sort()).toEqual(['flare', 'length', 'tails', 'thickness']);
    expect([row('necktie', 'length').name, row('necktie', 'flare').name, row('ribbon', 'length').name, row('ribbon', 'flare').name, row('ribbon', 'tails').name]).toEqual(['Length', 'Width', 'Size', 'Loops', 'Tails']);
    expect([row('necktie', 'length').show(0), row('necktie', 'length').show(1), row('necktie', 'flare').show(0), row('necktie', 'flare').show(1)]).toEqual(['12 cm', '44 cm', '40 mm', '90 mm']);
    expect([row('ribbon', 'length').show(0), row('ribbon', 'length').show(1), row('ribbon', 'tails').show(0), row('ribbon', 'tails').show(1)]).toEqual(['7 cm wide', '20 cm wide', 'none', '14 cm']);
  });

  it('have no edge: no trim to place, no lace, no border, no closure', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['necktie', 'bowtie'] });
    for (const g of o.state.garments) {
      expect(edgesFor(g.recipe)).toEqual([]);
      expect(laceEdgesFor(g.recipe)).toEqual([]);
      expect(borderEdgesFor(g.recipe)).toEqual([]);
      expect(closuresFor(g.recipe)).toEqual([]);
      expect(() => o.commands.setBorder(g.id, { motif: 'key', at: ['lower'] })).toThrow();
    }
  });
});

describe('ears and a tail', () => {
  it('are added from their presets: ears are headwear, a tail a family of its own with three styles', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['catears', 'rabbitears', 'cattail', 'foxtail', 'rabbittail'] });
    expect(o.recipes().map((r) => `${r.family}/${r.style}`)).toEqual(['headwear/catEars', 'headwear/rabbitEars', 'tail/cat', 'tail/fox', 'tail/puff']);
    expect(stylesOf('tail').map((x) => x.name ?? x.label ?? x)).toEqual(['Cat', 'Fox', 'Puff']);
    expect(stylesOf('headwear').map((x) => x.name ?? x.label ?? x)).toEqual(['Beanie', 'Witch hat', 'Headband', 'Cat ears', 'Rabbit ears']);
    const [ears, , cat, , puff] = o.state.garments;
    // a hat made ears keeps what both take; a cat's tail made a puff loses its sway, and has none to set
    expect(() => o.commands.setValue(ears.id, 'sway', 0.2)).toThrow(/has no sway/);
    o.commands.setStyle(cat.id, 'fox');
    expect(cat.recipe).toMatchObject({ family: 'tail', style: 'fox', values: { length: 0.7, rise: 0.08, sway: 0.45 } });
    o.commands.setStyle(cat.id, 'puff');
    expect(cat.recipe.values.sway).toBeUndefined();
    expect(() => o.commands.setValue(puff.id, 'sway', 0.2)).toThrow(/has no sway/);
  });

  it('have rows in the Tailor table named for them; a tail sways to the wearer\'s left or right', () => {
    const rows = (id) => rowsFor(PRESETS[id]);
    const row = (id, field) => rows(id).find((r) => r.field === field);
    expect(rows('catears').map((r) => r.field).sort()).toEqual(['flare', 'length', 'thickness']);
    expect(rows('cattail').map((r) => r.field).sort()).toEqual(['flare', 'length', 'rise', 'sway', 'swing']);
    expect(rows('rabbittail').map((r) => r.field).sort()).toEqual(['flare', 'length', 'rise']);
    expect(['length', 'flare', 'thickness'].map((f) => row('catears', f).name)).toEqual(['Height', 'Apart', 'Depth']);
    expect(['length', 'rise', 'flare', 'sway'].map((f) => row('foxtail', f).name)).toEqual(['Length', 'Lift', 'Thickness', 'Sway']);
    expect(row('rabbittail', 'length').name).toBe('Size');
    expect([row('catears', 'length').show(0), row('catears', 'length').show(1), row('rabbitears', 'length').show(0), row('rabbitears', 'length').show(1)]).toEqual(['5.5 cm', '10.0 cm', '10 cm', '20 cm']);
    expect([row('cattail', 'length').show(0), row('cattail', 'length').show(1), row('foxtail', 'length').show(0), row('foxtail', 'length').show(1)]).toEqual(['30 cm', '70 cm', '25 cm', '50 cm']);
    // the one value that runs below 0
    expect([FIELDS.sway.min, FIELDS.sway.max, FIELDS.sway.default]).toEqual([-1, 1, 0]);
    expect([row('cattail', 'sway').show(0), row('cattail', 'sway').show(0.45), row('cattail', 'sway').show(-1)]).toEqual(['none', '45 % left', '100 % right']);
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['cattail'] });
    const [tail] = o.state.garments;
    expect(o.commands.setValue(tail.id, 'sway', -0.6)).toBe(-0.6);
    expect(o.commands.setValue(tail.id, 'sway', -3)).toBe(-1);
    expect(tail.recipe.values.sway).toBe(-1);
  });

  it('take a trim colour (an ear\'s inside, a fox tail\'s tip) and no lace, border or closure', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['catears', 'foxtail'] });
    for (const g of o.state.garments) {
      expect(edgesFor(g.recipe)).toEqual(['hem']);
      expect(laceEdgesFor(g.recipe)).toEqual([]);
      expect(borderEdgesFor(g.recipe)).toEqual([]);
      expect(closuresFor(g.recipe)).toEqual([]);
    }
  });
});

describe('glasses', () => {
  it('are a family of their own with two styles, and stand apart from the layers', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['longsleeve', 'glasses', 'squareglasses', 'sunglasses'] });
    expect(o.recipes().slice(1).map((r) => `${r.family}/${r.style}/${r.values.lens ?? 'none'}`)).toEqual(['eyewear/round/none', 'eyewear/square/none', 'eyewear/square/solid']);
    expect(stylesOf('eyewear').map((x) => x.name ?? x.label ?? x)).toEqual(['Round', 'Square']);
    const [top, round] = o.state.garments;
    // a round pair made square keeps every value
    o.commands.setStyle(round.id, 'square');
    expect(round.recipe).toMatchObject({ family: 'eyewear', style: 'square', values: { length: 0.5, flare: 0.85, fit: 0.17 } });
    // nothing is built over anything else for them
    expect(o.state.garments.filter((g) => g.recipe.family === 'eyewear').length).toBe(3);
    expect(() => o.commands.setValue(top.id, 'lens', 'solid')).toThrow(/has no lens/);
  });

  it('have rows in the Tailor table named for them, and a Lenses choice', () => {
    const rows = rowsFor(PRESETS.glasses), row = (field) => rows.find((r) => r.field === field);
    expect(rows.map((r) => r.field).sort()).toEqual(['fit', 'flare', 'length', 'lens', 'rise', 'thickness']);
    expect(['length', 'flare', 'thickness', 'rise', 'fit', 'lens'].map((f) => row(f).name)).toEqual(['Lens', 'Height', 'Rim', 'Sits', 'Off the face', 'Lenses']);
    expect([row('length').show(0), row('length').show(1)]).toEqual(['48 mm wide', '65 mm wide']);
    expect([row('flare').show(0), row('flare').show(1)]).toEqual(['60 % of its width', '100 % of its width']);
    expect([row('thickness').show(0), row('thickness').show(1)]).toEqual(['2.0 mm', '4.8 mm']);
    expect([row('rise').show(0), row('rise').show(0.5), row('rise').show(1)]).toEqual(['8 mm lower', 'at the eyes', '8 mm higher']);
    expect([row('fit').show(0), row('fit').show(0.17), row('fit').show(1)]).toEqual(['3 mm', '5 mm', '15 mm']);
    // a pinned piece is not cloth: every row is in Shape
    expect(groupsFor(PRESETS.glasses).map((g) => [g.id, g.rows.length])).toEqual([['shape', 6]]);
    expect(groupsFor(PRESETS.catears).map((g) => [g.id, g.rows.length])).toEqual([['shape', 3]]);
    expect(FIELDS.lens.values).toEqual(['none', 'solid']);
    expect(CHOICE_NAMES.lens).toEqual({ none: 'None', solid: 'Solid' });
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['glasses'] });
    const [g] = o.state.garments;
    expect(g.recipe.values.lens).toBeUndefined();
    expect(o.commands.setValue(g.id, 'lens', 'solid')).toBe('solid');
    expect(() => o.commands.setValue(g.id, 'lens', 'clear')).toThrow();
  });

  it('take a trim colour (their lenses) and no lace, border or closure', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['sunglasses'] });
    const [g] = o.state.garments;
    expect(edgesFor(g.recipe)).toEqual(['hem']);
    expect(laceEdgesFor(g.recipe)).toEqual([]);
    expect(borderEdgesFor(g.recipe)).toEqual([]);
    expect(closuresFor(g.recipe)).toEqual([]);
  });
});

describe('a picture as a pattern', () => {
  // a small picture drawn here: quarters of four colours, the lower right one clear
  const pixels = (w = 8, h = 8, tint = 0) => {
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = (x < w / 2 ? 0 : 1) + (y < h / 2 ? 0 : 2);
      data.set([[200, 30, 30, 255], [30, 160, 60, 255], [40, 60, 200, 255], [0, 0, 0, 0]][q], (y * w + x) * 4);
      if (q < 3) data[(y * w + x) * 4 + 1] += tint;
    }
    return { width: w, height: h, data };
  };

  it('is kept by the outfit under the name its bytes give, and named by the look: one undo step', async () => {
    const pic = await keptPicture(pixels());
    expect(pic.id).toMatch(/^[0-9a-f]{12}$/);
    expect((await keptPicture(pixels())).id).toBe(pic.id);
    const o = createOutfit();
    const [tee] = o.commands.newOutfit({ presets: ['tshirt'] });
    o.commands.setPattern(tee, { picture: pic, scale: 2 });
    const look = () => o.state.garments[0].recipe.look;
    expect(look().pattern).toEqual({ type: 'image', scale: 2, image: pic.id });
    expect(o.state.undoLabel).toMatch(/pattern$/);
    expect(o.findings(tee)).toEqual([]);
    // the bytes as kept, and the bake's tile of them
    expect(Buffer.compare(Buffer.from(o.pictures()[pic.id]), Buffer.from(pic.png))).toBe(0);
    expect(o.tiles()[pic.id]).toMatchObject({ width: 8, height: 8, opaque: false });
    expect(o.pictureUrl(pic.id)).toMatch(/^data:image\/png;base64,iVBOR/);
    // another picture is its own step; the scale joins as a slider's drag does
    const other = await keptPicture(pixels(8, 8, 40));
    expect(other.id).not.toBe(pic.id);
    o.commands.setPattern(tee, { picture: other });
    expect(o.state.undoLabel).toMatch(/picture$/);
    expect(look().pattern).toEqual({ type: 'image', scale: 2, image: other.id });
    o.commands.undo();
    expect(look().pattern.image).toBe(pic.id);
    o.commands.undo();
    expect(look().pattern?.type ?? 'none').toBe('none');
    expect(o.pictures()).toEqual({});
    o.commands.redo();
    expect(look().pattern.image).toBe(pic.id);
    expect(Object.keys(o.pictures())).toEqual([pic.id]);
    expect(() => o.commands.setPattern(tee, { picture: { id: 'nope', png: pic.png } })).toThrow(/keptPicture/);
  });

  it('stays with the look while another pattern is on, and is taken up again', async () => {
    const pic = await keptPicture(pixels());
    const o = createOutfit();
    const [tee] = o.commands.newOutfit({ presets: ['tshirt'] });
    o.commands.setPattern(tee, { picture: pic });
    o.commands.setPattern(tee, { type: 'dots' });
    expect(o.state.garments[0].recipe.look.pattern).toMatchObject({ type: 'dots', image: pic.id });
    expect(o.pictures()).toEqual({}); // none painted now
    expect(Object.keys(o.commands.toFile().pictures)).toEqual([pic.id]); // still the look's, so still in the file
    o.commands.setPattern(tee, { type: 'image' });
    expect(o.state.garments[0].recipe.look.pattern.type).toBe('image');
    expect(Object.keys(o.pictures())).toEqual([pic.id]);
  });

  it('is in the outfit file as base64 and comes back from it; a new outfit holds none', async () => {
    const pic = await keptPicture(pixels(16, 8));
    const o = createOutfit();
    const [tee] = o.commands.newOutfit({ name: 'Printed', presets: ['tshirt', 'skirt'] });
    o.commands.setPattern(tee, { picture: pic });
    const file = JSON.parse(JSON.stringify(o.commands.toFile()));
    expect(Object.keys(file.pictures)).toEqual([pic.id]);
    expect(Buffer.compare(Buffer.from(fromBase64(file.pictures[pic.id])), Buffer.from(pic.png))).toBe(0);
    const p = createOutfit();
    p.commands.open(file);
    expect(p.commands.toFile()).toEqual(file);
    expect(p.findings(p.state.garments[0].id)).toEqual([]);
    expect(p.tiles()[pic.id]).toMatchObject({ width: 16, height: 8 });
    // kept between visits too
    const q = createOutfit();
    q.commands.restore(JSON.parse(JSON.stringify(p.commands.kept())));
    expect(q.commands.toFile()).toEqual(file);
    // a garment taken out takes its picture out of the file; a new outfit holds none
    p.commands.remove(p.state.garments[0].id);
    expect(p.commands.toFile().pictures).toBeUndefined();
    p.commands.undo();
    expect(Object.keys(p.commands.toFile().pictures)).toEqual([pic.id]);
    p.commands.newOutfit();
    expect(p.state.pictures).toEqual({});
    // an outfit with no picture has no pictures in its file
    expect(createOutfit().commands.toFile().pictures).toBeUndefined();
  });

  it('a file without its picture opens, says which garment misses it, and takes the picture again', async () => {
    const pic = await keptPicture(pixels());
    const o = createOutfit();
    const [tee] = o.commands.newOutfit({ presets: ['tshirt'] });
    o.commands.setPattern(tee, { picture: pic });
    const file = JSON.parse(JSON.stringify(o.commands.toFile()));
    for (const pictures of [undefined, {}, { [pic.id]: 'not a picture' }, { [pic.id]: 42 }, { 'NOT-AN-ID': file.pictures[pic.id] }, [file.pictures[pic.id]], { [pic.id]: 'A'.repeat(600000) }]) {
      const p = createOutfit();
      const [id] = p.commands.open({ ...file, pictures });
      expect(p.state.pictures).toEqual({});
      expect(p.findings(id).map((f) => f.code)).toEqual(['outfit.picture-missing']);
      expect(p.tiles()).toEqual({});
      expect(p.state.dirty).toBe(false);
      // its scale still moves (the slider stays), and nothing else turns into a picture without one
      p.commands.setPattern(id, { scale: 3 });
      expect(p.state.garments[0].recipe.look.pattern).toEqual({ type: 'image', scale: 3, image: pic.id });
      p.commands.undo();
      expect(p.state.dirty).toBe(true); p.commands.markSaved();
      // the same picture again: no new step, and the outfit is whole and changed
      p.commands.setPattern(id, { picture: pic });
      expect(p.state.undoLabel).toBe('');
      expect(p.state.redoLabel).toMatch(/pattern scale$/);
      expect(p.findings(id)).toEqual([]);
      expect(p.state.dirty).toBe(true);
      expect(p.commands.toFile().pictures).toEqual(file.pictures);
    }
  });});

// R1 (vrmx-studio Docs/plans/CLOTHING-NEXT.md §8): a garment a character can't wear with one later in the list is marked
// before Use on Avatar leaves it off
describe('what a character can wear together', () => {
  it('warns on a garment that a later one would take off when worn', () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'dress', 'pants', 'socks', 'shoes'] });
    const [tee, dress, trousers, socks, shoes] = o.state.garments.map((g) => g.id);
    const wear = (id) => o.findings(id).filter((f) => f.code === 'outfit.wear.left-off');
    expect(wear(tee).map((f) => [f.severity, f.message])).toEqual([['warning', 'a character can\'t wear it with Dress: Use on Avatar leaves it off']]);
    expect(wear(dress).map((f) => f.message)).toEqual(['a character can\'t wear it with Trousers: Use on Avatar leaves it off']);
    for (const id of [trousers, socks, shoes]) expect(o.findings(id)).toEqual([]);
    // the trousers taken out, the dress is worn; the order changed, the other of the two is marked
    o.commands.remove(trousers);
    expect(wear(dress)).toEqual([]);
    expect(wear(tee).length).toBe(1);
    o.commands.undo();
    expect(wear(dress).length).toBe(1);
  });

  it('leggings or tights are worn under a dress and under a skirt, and not with trousers (VRMX-A §7.2, D48)', () => {
    const wearOf = (o, id) => o.findings(id).filter((f) => f.code === 'outfit.wear.left-off').map((f) => f.message);
    for (const presets of [['dress', 'leggings', 'socks', 'shoes'], ['leggings', 'dress'], ['tshirt', 'skirt', 'leggings'], ['tshirt', 'leggings', 'skirt', 'socks']]) {
      const o = createOutfit();
      o.commands.newOutfit({ presets });
      for (const g of o.state.garments) expect(wearOf(o, g.id)).toEqual([]);
    }
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'leggings', 'pants'] });
    const [tee, tights, trousers] = o.state.garments.map((g) => g.id);
    expect(wearOf(o, tights)).toEqual(['a character can\'t wear it with Trousers: Use on Avatar leaves it off']);
    expect(wearOf(o, tee)).toEqual([]);
    expect(wearOf(o, trousers)).toEqual([]);
  });

});

describe('a garment placed in the Avatar Editor (VRMX-W W48)', () => {
  it('keeps its placement through a value change, and clears it as one undo step', () => {
    const outfit = createOutfit();
    const r = newRecipe('skirt');
    r.place = [{ move: [0, 0.01, 0] }];
    const [id] = outfit.commands.open(JSON.stringify({ format: 'vrmx-outfit', version: 1, name: 'Placed', garments: [r] }));
    outfit.commands.setValue(id, 'length', 0.6);
    const g = () => outfit.state.garments.find((x) => x.id === id).recipe;
    expect(g().values.length).toBe(0.6);
    expect(g().place).toEqual([{ move: [0, 0.01, 0] }]);
    const steps = outfit.state.undoLabel;
    outfit.commands.clearPlace(id);
    expect(g().place).toBe(undefined);
    expect(outfit.state.undoLabel).not.toBe(steps);
    outfit.commands.undo();
    expect(g().place).toEqual([{ move: [0, 0.01, 0] }]);
  });
});
