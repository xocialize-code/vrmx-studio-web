// Finished hats, glasses and bags that a host has beside the page's own clothes (src/wardrobe/models.js): the ready-made
// ones on cards of their own, a person's own from the Library, and the host's designer that changes them. The host here
// is a small one, and its things are the wardrobe's own with nothing left that says how they were made.
import { afterEach, describe, expect, it } from 'vitest';
import { effectScope, nextTick, reactive } from 'vue';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { OUTFITS, withCuts } from '../src/wardrobe/catalog.js';
import { createClothes } from '../src/wardrobe/clothes.js';
import { makeCut } from '../src/wardrobe/make.js';
import { openedByHost, modelOfKey } from '../src/wardrobe/models.js';
import { createCharacterStore } from '../src/character/store.js';

const spec = new Uint8Array(readFileSync(fileURLToPath(new URL('../../../../vrmx-specification/assets/spec/spec.vrm', import.meta.url))));
const cards = withCuts();
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const base64 = (b) => Buffer.from(b).toString('base64');
/** A finished item as another program makes one: no recipe, no picture. */
async function thing(card, name, { type = null, revision = 1 } = {}) {
  const c = cards.find((x) => x.id === card), it = await readItem(await makeCut(c, c.cuts[0], { spec }));
  it.manifest = { ...it.manifest, name, revision, extensions: {}, origin: { made: 'authored' }, thumbnail: null };
  if (type) it.manifest = { ...it.manifest, type, slot: 'accessory', kind: 'pin', attach: { bone: 'head' }, fit: { method: 'pin' } };
  it.entries.delete('thumbnail.png');
  for (const k of [...it.entries.keys()]) if (k.startsWith('extensions/')) it.entries.delete(k);
  return writeItem(it);
}
const scopes = [];
afterEach(() => { for (const s of scopes.splice(0)) s.stop(); });
/** The hat a host makes, and the projects it keeps: { id: { name, modified, bytes } } */
async function start({ projects = {}, late = false } = {}) {
  const store = createCharacterStore({ spec: async () => spec, now: () => 1000 }), scope = effectScope(), asked = [];
  scopes.push(scope);
  await store.newCharacter();
  const parts = {
    clothes: async () => ({ projects: Object.entries(projects).map(([id, p]) => ({ format: 'vrmxw', id, name: p.name, modified: p.modified, word: '3D Builder' })) }),
    clothesFiles: async ({ id }) => ({ files: { 'Thing.vrmxw': base64(projects[id].bytes), 'icon.png': PNG } }),
    readyClothes: async () => ({ word: '3D Builder', cards: [{ id: 'H1', name: 'Hat', type: 'hat', words: 'bowler', picture: PNG, cuts: [{ id: 'top', name: 'Top hat' }, { id: 'sun', name: 'Sun hat', picture: PNG }] }] }),
    makeReady: async (of) => { asked.push(['make', of]); return of.cut === 'sun' ? { failed: 'The engine stopped.' } : { file: base64(await thing('beanie', 'model')) }; },
    editClothes: async (of) => { asked.push(['edit', of]); return {}; },
  };
  const host = reactive(late ? {} : parts);
  const clothes = scope.run(() => createClothes({ store, host: () => host, load: async () => ({ cards, outfits: OUTFITS, more: {} }) }));
  await clothes.open();
  const settled = async () => { for (let i = 0; i < 20; i++) { await nextTick(); await new Promise((r) => setTimeout(r, 1)); } };
  return { store, clothes, host, parts, asked, settled, worn: () => store.state.clothes.filter((c) => c.worn).map((c) => c.name).sort(), closet: () => store.state.clothes.length, card: () => clothes.wardrobe.value.cards.find((c) => c.id === 'models-H1') };
}

describe('a host’s ready-made things', () => {
  it('stand on cards in their place, also when the host comes after the page', async () => {
    const t = await start({ late: true });
    expect(t.card()).toBeUndefined();
    expect(t.clothes.wardrobe.value.cards).toHaveLength(cards.length);
    Object.assign(t.host, t.parts);
    await t.clothes.open();
    expect(t.card()).toMatchObject({ name: 'Hat', place: 'head', word: '3D Builder', chosen: 'models:H1/top', cuts: [{ name: 'Top hat' }, { name: 'Sun hat' }] });
    await t.clothes.open(); // the list is asked for once
    expect(t.clothes.wardrobe.value.cards.filter((c) => c.id === 'models-H1')).toHaveLength(1);
  });
  it('are made when they are put on, one hat at a time, and leave the closet when they come off', async () => {
    const t = await start();
    const { id } = await t.clothes.wearCut('models:H1/top');
    expect(t.asked).toEqual([['make', { id: 'H1', cut: 'top' }]]);
    expect(t.worn()).toEqual(['Hat']);
    expect(t.clothes.wornCards.value['models-H1']).toEqual({ item: id, cut: 'models:H1/top' });
    expect(t.clothes.own.value.list).toEqual([]);
    expect(t.store.state.clothes[0].thumbnail).toBeTruthy(); // the card's picture is in the item
    await t.clothes.wearCut('glasses/round');
    expect(t.worn()).toEqual(['Glasses', 'Hat']);
    await t.clothes.wearCut('witchhat/plain');
    expect(t.worn()).toEqual(['Glasses', 'Witch hat']);
    expect(t.closet()).toBe(2);
    await t.store.undo();
    expect(t.worn()).toEqual(['Glasses', 'Hat']);
  });
  it('say why when the host couldn’t make one', async () => {
    const t = await start();
    await expect(t.clothes.wearCut('models:H1/sun')).rejects.toThrow('The engine stopped.');
    expect(t.worn()).toEqual([]);
  });
});

describe('a person’s own finished things', () => {
  it('are listed from the Library and worn as they are; what is held isn’t clothing', async () => {
    const t = await start({ projects: { A: { name: 'Red hat', modified: '1', bytes: await thing('beanie', 'Red hat') }, S: { name: 'Sword', modified: '1', bytes: await thing('beanie', 'Sword', { type: 'handR' }) } } });
    expect(t.clothes.own.value.list.map((g) => [g.name, g.place, g.word])).toEqual([['Red hat', 'head', '3D Builder']]);
    await t.clothes.wearOwn(t.clothes.own.value.list[0].key);
    expect(t.worn()).toEqual(['Red hat']);
    expect(t.clothes.own.value.list).toHaveLength(1);
    expect(t.clothes.own.value.list[0].worn).toBe(true);
    await t.store.takeOffItem(t.store.state.clothes[0].id);
    expect(t.closet()).toBe(0);
  });
  it('take the place of their older version once they were changed', async () => {
    const projects = { A: { name: 'Red hat', modified: '1', bytes: await thing('beanie', 'Red hat') } }, t = await start({ projects });
    const first = await t.clothes.wearOwn(t.clothes.own.value.list[0].key);
    projects.A = { name: 'Red hat', modified: '2', bytes: await thing('witchhat', 'Red hat', { revision: 2 }) };
    await t.clothes.open();
    await t.settled();
    expect(t.clothes.own.value.list.map((g) => [g.name, g.worn, !!g.project])).toEqual([['Red hat', false, true], ['Red hat', true, false]]);
    const model = t.store.state.clothes[0].model, r = await t.clothes.wearHost({ id: 'A' });
    expect(r.id).toBe(first.id);
    expect(t.closet()).toBe(1);
    expect(t.store.state.clothes[0].model).not.toBe(model);
    expect(t.clothes.own.value.list.map((g) => [g.name, g.worn, !!g.project])).toEqual([['Red hat', true, true]]);
    // worn already as it is: nothing is made
    expect((await t.clothes.wearHost({ id: 'A' })).id).toBe(first.id);
    await expect(t.clothes.wearHost({ id: 'gone' })).rejects.toThrow('isn’t in the Library');
  });
  it('and the ready-made ones are opened by the host’s designer, others not', async () => {
    const t = await start({ projects: { A: { name: 'Red hat', modified: '1', bytes: await thing('beanie', 'Red hat') } } });
    const own = await t.clothes.wearOwn(t.clothes.own.value.list[0].key);
    expect(t.clothes.madeIn.value[own.id]).toMatchObject({ verb: 'Edit in the 3D Builder', word: '3D Builder' });
    await t.clothes.editModel(own.id);
    const ready = await t.clothes.wearCut('models:H1/top');
    await t.clothes.editModel(ready.id);
    expect(t.asked.filter(([what]) => what === 'edit').map(([, of]) => of)).toEqual([{ format: 'vrmxw', id: 'A' }, { ready: 'H1', cut: 'top' }]);
    const other = await t.clothes.wearCut('glasses/round');
    expect(t.clothes.madeIn.value[other.id]).toBeUndefined();
    t.host.editClothes = async () => ({ failed: 'It is no longer in the Library.' });
    await expect(t.clothes.editModel(ready.id)).rejects.toThrow('no longer');
    expect(openedByHost({ library: { project: 'gone' } }, [])).toBeNull();
    expect(modelOfKey('socks/knee')).toBeNull();
  });
});

describe('a file somebody opened with the host', () => {
  it('says where it is worn, so that hair goes on as hair, or why it can’t be', async () => {
    const t = await start();
    expect(await t.store.slotOf(await thing('beanie', 'Hat'), 'Hat.vrmxw')).toBe('accessory');
    await expect(t.store.slotOf(new Uint8Array([1, 2, 3]), 'Hat.vrmxw')).rejects.toThrow(/^Hat\.vrmxw is not an item/);
  });
});
