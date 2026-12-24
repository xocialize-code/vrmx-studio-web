// The Clothes panel's Edit (src/outfit/visit.js): what the character wears opened as an outfit, and only what was
// changed made again, with the items' own identity, maker and licence.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { outfitBody, recipeOfItem } from '@vrmxa-core/outfit/index.js';
import { createOutfit } from '../src/outfit/doc.js';
import { exportItems } from '../src/outfit/export.js';
import { changesOf, openVisit } from '../src/outfit/visit.js';
import { keptPicture } from '../src/outfit/pictures.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const HERS = { authors: ['Mia'], licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' }, MINE = { authors: ['Me'], licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };
let body;
beforeAll(() => { body = outfitBody(specVrm); });

async function worn(presets, change = () => {}) {
  const o = createOutfit();
  o.commands.newOutfit({ presets });
  change(o);
  const made = await exportItems(specVrm, o.state.garments, { meta: HERS, body, pictures: o.pictures() });
  o.commands.setItems(Object.fromEntries(made.map((r) => [r.id, { id: r.item.manifest.id, revision: 1, created: r.item.manifest.created }])), made.map((r) => r.item.manifest.id));
  return { o, made, items: made.map((r) => ({ id: r.item.manifest.id, bytes: r.bytes })) };
}
async function visiting(items, chosen) {
  const v = await openVisit(items, chosen), o = createOutfit();
  const ids = o.commands.open(v.file);
  return { o, v, ids, visit: { of: Object.fromEntries(ids.map((id, i) => [id, v.kept[i]])) } };
}

describe('editing what a character wears', () => {
  it('nothing changed, nothing made again', async () => {
    const { items } = await worn(['dress', 'apron', 'socks', 'boots']);
    const { o, v, visit } = await visiting(items, items[1].id);
    expect(v.at).toBe(1);
    expect(o.state.dirty).toBe(false);
    expect(changesOf(visit, o.state.garments)).toEqual({ ids: [], fresh: [], drop: [] });
  });

  it('a changed garment is made again, and what clears it, with the maker and the licence they had', async () => {
    const { items } = await worn(['dress', 'apron', 'boots']);
    const { o, ids, visit } = await visiting(items, items[0].id);
    o.commands.setValue(ids[0], 'flare', 0.7);
    const c = changesOf(visit, o.state.garments);
    expect(c).toEqual({ ids: [ids[0], ids[1]], fresh: [], drop: [] }); // the apron clears the wider dress; the boots stay
    const keep = Object.fromEntries(c.ids.map((id) => [id, { meta: visit.of[id].meta }])), refs = Object.fromEntries(c.ids.map((id) => [id, { ...visit.of[id], revision: 2 }]));
    const out = await exportItems(specVrm, o.state.garments, { meta: { authors: [] }, body, ids: c.ids, keep, refs });
    expect(out.map((r) => [r.item.manifest.id, r.item.manifest.revision])).toEqual([[items[0].id, 2], [items[1].id, 2]]);
    for (const r of out) { expect(r.findings).toEqual([]); expect(r.item.manifest.meta).toMatchObject(HERS); }
    expect((await recipeOfItem(out[1].item)).build.under).toBe(0.7);
    // changed back, it is what it was
    o.commands.undo();
    expect(changesOf(visit, o.state.garments).ids).toEqual([]);
  });

  it('a garment added needs a maker of its own; one taken out is named', async () => {
    const { items } = await worn(['tshirt', 'skirt']);
    const { o, ids, visit } = await visiting(items, items[0].id);
    const hat = o.commands.add('beanie');
    o.commands.remove(ids[1]);
    const c = changesOf(visit, o.state.garments);
    expect(c.fresh).toEqual([hat]);
    expect(c.ids).toContain(hat);
    expect(c.drop).toEqual([items[1].id]);
    const keep = { [ids[0]]: { meta: HERS } };
    await expect(exportItems(specVrm, o.state.garments, { meta: { authors: [] }, body, keep })).rejects.toThrow(/names its authors/);
    const out = await exportItems(specVrm, o.state.garments, { meta: MINE, body, keep });
    expect(out.map((r) => r.item.manifest.meta.authors)).toEqual([['Mia'], ['Me']]);
  });

  it('a name given since, a type of its own and a picture come along', async () => {
    const picture = await keptPicture({ width: 4, height: 4, data: new Uint8Array(64).fill(200) });
    const { o: first, made } = await worn(['tshirt'], (o) => { o.commands.rename(o.state.garments[0].id, 'Blue'); o.commands.setPattern(o.state.garments[0].id, { picture }); });
    const again = await exportItems(specVrm, first.state.garments, { meta: HERS, body, pictures: first.pictures(), keep: { [first.state.garments[0].id]: { meta: HERS, type: 'coat' } } });
    expect(again[0].item.manifest.type).toBe('coat');
    const { o, v } = await visiting([{ id: again[0].item.manifest.id, bytes: again[0].bytes }], again[0].item.manifest.id);
    expect(v.kept[0]).toMatchObject({ name: 'Blue', type: 'coat' });
    expect(o.recipes()[0].name).toBe('Blue');
    expect(Object.keys(o.pictures())).toEqual([picture.id]);
    expect(o.findings(o.state.garments[0].id).filter((f) => f.severity === 'error')).toEqual([]);
    expect(made.length).toBe(1);
  });

  it('an outfit put aside comes back with its steps, and takes over what was changed on the character', async () => {
    const { o, items } = await worn(['tshirt', 'skirt'], (x) => x.commands.setName('Mine'));
    const [shirt, skirt] = o.state.garments.map((g) => g.id), steps = o.state.undoLabel, count = o.state.changes, was = JSON.parse(JSON.stringify(o.recipes()[1]));
    const aside = o.commands.setAside(), v = await openVisit(items, items[1].id), ids = o.commands.open(v.file);
    expect(o.state.undoLabel).toBe('');
    o.commands.setValue(ids[1], 'length', 0.62);
    const recipe = JSON.parse(JSON.stringify(o.recipes()[1]));
    expect(aside).toMatchObject({ name: 'Mine', dirty: true });
    expect(aside.file.garments.length).toBe(2);
    aside.back();
    expect(o.state.name).toBe('Mine');
    expect(o.state.garments.map((g) => g.id)).toEqual([shirt, skirt]);
    expect(o.state.undoLabel).toBe(steps);
    expect(o.state.changes).toBeGreaterThan(count);
    expect(o.recipes()[1]).toEqual(was);
    const change = { id: items[1].id, was: v.kept[1].recipe, recipe, ref: { id: items[1].id, revision: 2, created: v.kept[1].created } };
    expect(o.commands.takeOver([change])).toBe(1);
    expect(o.recipes()[1].values.length).toBe(0.62);
    expect(o.state.items[skirt].revision).toBe(2);
    o.commands.undo();
    expect(o.recipes()[1]).toEqual(was);
    // one that was changed here since stays as it is here
    o.commands.setValue(skirt, 'length', 0.4);
    expect(o.commands.takeOver([change])).toBe(0);
    expect(o.recipes()[1].values.length).toBe(0.4);
  });

  it('says what can’t be edited', async () => {
    const { items } = await worn(['tshirt']);
    await expect(openVisit(items, 'nobody')).rejects.toThrow(/not among them/);
  });
});
