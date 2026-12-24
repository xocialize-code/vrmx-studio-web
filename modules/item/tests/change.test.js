// A garment changed beside the character (src/wardrobe/change.js): what there is to change of each ready-made kind, and the
// change made as its next revision, with what is worn over it.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FIELDS, PRESET_IDS, newRecipe, outfitItems, recipeOfItem } from '@vrmxa-core/outfit/index.js';
import { checkItem } from '@vrmxa-core/checker.js';
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { choicesOf } from '../src/wardrobe/change.js';
import wardrobe from '../src/wardrobe/index.js';

const specVrm = new Uint8Array(readFileSync(fileURLToPath(new URL('../../../../vrmx-specification/assets/spec/spec.vrm', import.meta.url)))), spec = async () => specVrm;
const META = { authors: ['Mia'], licenseUrl: 'https://vrm.dev/licenses/1.0/' };
const worn = async (...recipes) => (await outfitItems(specVrm, recipes, { meta: META })).map(({ bytes, item }) => ({ id: item.manifest.id, bytes }));
const { choices, make } = wardrobe.change;

describe('what can be changed about a garment beside her', () => {
  it('is there for every ready-made one, within what its values may be', () => {
    for (const id of PRESET_IDS) {
      const r = newRecipe(id), c = choicesOf(r);
      expect(c.parts.length).toBe(1);
      expect(c.parts[0].colors[0]).toEqual({ id: 'base', name: 'Cloth', hex: r.look.colors.base });
      expect(c.prints.map((p) => p.id)).toContain(c.parts[0].print);
      for (const s of [c.length, c.size]) if (s) { expect(s.value).toBeGreaterThanOrEqual(s.min); expect(s.value).toBeLessThanOrEqual(s.max); expect(s.start).toBe(s.value); expect(s.name).toBeTruthy(); }
      expect(c.length === null).toBe(r.values.length === undefined);
    }
    expect(choicesOf(newRecipe('skirt')).size).toBe(null);
    expect(choicesOf(newRecipe('socks')).length.name).toBe('Height');
    expect(FIELDS.length.max).toBe(1);
  });
  it('names the colours it has: the cloth’s, the print’s while there is one, the trim’s, and a collar’s own', () => {
    const names = (changes) => choicesOf(newRecipe('dress', changes)).parts[0].colors.map((c) => c.id);
    expect(names({ look: { trimWidth: 0, pattern: { type: 'none', scale: 1, image: null } }, values: { collar: 'none' } })).toEqual(['base']);
    expect(names({ look: { trimWidth: 0.02, pattern: { type: 'dots', scale: 1, image: null } }, values: { collar: 'round' } })).toEqual(['base', 'pattern', 'trim', 'collar']);
  });
});

describe('the change', () => {
  it('is the same garment at its next revision, with a picture of how it is now', async () => {
    const [skirt] = await worn(newRecipe('skirt')), was = await readItem(skirt.bytes);
    was.manifest.origin = { ...was.manifest.origin, wardrobe: 'skirt/flared' };
    skirt.bytes = await writeItem(was);
    const { items } = await make(skirt.id, { color: { id: 'base', hex: '#A03040' }, print: 'none', length: 0.2 }, { worn: [skirt], body: {}, spec });
    expect(items.length).toBe(1);
    const now = await readItem(items[0]), m = now.manifest, { recipe } = await recipeOfItem(now);
    expect([m.id, m.revision, m.name, m.meta.authors, m.origin.wardrobe, m.created]).toEqual([skirt.id, 2, was.manifest.name, ['Mia'], 'skirt/flared', was.manifest.created]);
    expect([recipe.look.colors.base, recipe.look.pattern.type, recipe.values.length]).toEqual(['#a03040', 'none', 0.2]);
    expect((await checkItem(items[0])).filter((p) => p.severity === 'error')).toEqual([]);
    expect(now.entries.get(m.thumbnail).length).toBeGreaterThan(100);
    const c = await choices(items[0]);
    expect([c.parts[0].colors[0].hex, c.parts[0].print, c.length.value]).toEqual(['#a03040', 'none', 0.2]);
    expect(c.length.start).toBe((await choices(skirt.bytes)).length.start);
    expect((await make(skirt.id, { length: 0.2 }, { worn: [{ id: skirt.id, bytes: items[0] }], body: {}, spec })).items).toEqual([]);
  });
  it('makes what is worn over it again, and leaves what isn’t', async () => {
    const on = await worn(newRecipe('socks'), newRecipe('shirt'), newRecipe('jacket')), [, shirt, jacket] = on;
    const roomy = await make(shirt.id, { size: 0.9 }, { worn: on, body: {}, spec });
    expect(await Promise.all(roomy.items.map(async (b) => (await readItem(b)).manifest.id))).toEqual([shirt.id, jacket.id]);
    const sleeves = await make(jacket.id, { color: { id: 'trim', hex: '#112233' } }, { worn: on, body: {}, spec });
    expect(sleeves.items.length).toBe(1);
  });
  it('says what it can’t do', async () => {
    const [skirt] = await worn(newRecipe('skirt'));
    await expect(make('nobody', { length: 0.3 }, { worn: [skirt], body: {}, spec })).rejects.toThrow(/not among them/);
    await expect(make(skirt.id, { size: 0.3 }, { worn: [skirt], body: {}, spec })).rejects.toThrow(/has no fit/);
    await expect(make(skirt.id, { color: { id: 'base', hex: 'red' } }, { worn: [skirt], body: {}, spec })).rejects.toThrow(/#rrggbb/);
  });
});
