// The wardrobe's list and what it makes (src/wardrobe): every cut a whole item that the reference checker has nothing
// against, known again when it is worn; the cuts a module brings in their cards; and the search.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PRESETS } from '@vrmxa-core/outfit/index.js';
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { checkItem } from '@vrmxa-core/checker.js';
import { PLACES, withCuts, find, cardOf } from '../src/wardrobe/catalog.js';
import { makeCut } from '../src/wardrobe/make.js';
import { createCharacterStore } from '../src/character/store.js';

const spec = new Uint8Array(readFileSync(fileURLToPath(new URL('../../../../vrmx-specification/assets/spec/spec.vrm', import.meta.url))));
const cards = withCuts();
const cardNamed = (list, id) => list.find((c) => c.id === id);

describe('the list', () => {
  it('has every preset of the reference library but the seven that are better sewn, each card in a place, each cut once', () => {
    const cuts = cards.flatMap((c) => c.cuts);
    expect([...new Set(cuts.map((k) => k.preset))].sort()).toEqual(Object.keys(PRESETS).filter((p) => !['apron', 'cardigan', 'hoodie', 'skirt', 'pleated', 'jacket', 'dress'].includes(p)).sort());
    for (const id of ['blouse', 'cardigan', 'apron', 'hoodie', 'skirt', 'pleated', 'jacket', 'dress']) expect(cards.some((c) => c.id === id), id).toBe(false);
    expect(new Set(cuts.map((k) => k.key)).size).toBe(cuts.length);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    for (const c of cards) { expect(PLACES.map((p) => p.id)).toContain(c.place); expect(c.cuts.map((k) => k.key)).toContain(c.chosen); expect(new Set(c.cuts.map((k) => k.name)).size).toBe(c.cuts.length); }
    expect(PLACES.map((p) => find(cards, { place: p.id }).length)).toEqual([5, 2, 0, 2, 4, 3, 6, 6, 7]);
  });

  it('has dark shoes and plain knee socks beside the ones with a colored edge: outfits that modules bring name them by key', () => {
    expect(cardNamed(cards, 'shoes').cuts.map((k) => k.key)).toEqual(['shoes/plain', 'shoes/dark']);
    expect(cardNamed(cards, 'shoes').chosen).toBe('shoes/plain');
    expect(cardNamed(cards, 'socks').cuts.find((k) => k.key === 'socks/knee-plain').look).toEqual({ trimAt: [] });
    expect(cardNamed(cards, 'socks').chosen).toBe('socks/calf');
  });

  it('takes a module\'s cuts into its cards: first, last, or in a card of their own', () => {
    const list = withCuts([{ module: 'sewn', cards: [{ id: 'skirt', name: 'Skirt', place: 'skirts', after: 'longrobe', words: 'full' }, { id: 'gathered', name: 'Gathered skirt', place: 'skirts', after: 'skirt', words: 'full' }, { id: 'lost', name: 'Lost', place: 'nowhere' }],
      cuts: [{ id: 'skirt', card: 'skirt', name: 'A-line', first: true }, { id: 'wide', card: 'trousers', name: 'Sewn', first: true, picture: 'a.png' }, { id: 'bra', card: 'bra', name: 'Sewn' }, { id: 'gathered', card: 'gathered', name: 'Sewn' }, { id: 'x', card: 'none', name: 'X' }] }]);
    expect(cardNamed(list, 'trousers').cuts.map((k) => k.key)).toEqual(['sewn:wide', 'trousers/close']);
    expect([cardNamed(list, 'trousers').chosen, cardNamed(list, 'skirt').chosen]).toEqual(['sewn:wide', 'sewn:skirt']);
    expect(cardNamed(list, 'bra').cuts.at(-1).key).toBe('sewn:bra');
    expect(cardNamed(list, 'bra').chosen).toBe('bra/bra');
    expect(find(list, { place: 'skirts' }).map((c) => c.id)).toEqual(['skirt', 'gathered', 'trousers', 'shorts']);
    expect(list.some((c) => c.id === 'lost')).toBe(false);
    expect(cardNamed(cards, 'trousers').cuts.length).toBe(1); // the list itself is as it was
  });

  it('takes a module\'s cards into a place that has none of its own: where that place comes, also behind nothing', () => {
    const list = withCuts([{ module: 'sewn', cards: [{ id: 'maid', name: 'Maid dress', place: 'dresses', after: 'dress' }, { id: 'dress', name: 'Dress', place: 'dresses', after: 'longrobe' }, { id: 'skirt', name: 'Skirt', place: 'skirts', after: 'dress' }], cuts: ['maid', 'dress', 'skirt'].map((id) => ({ id, card: id, name: 'Sewn', first: true })) }]);
    expect(find(cards, { place: 'dresses' })).toEqual([]);
    expect(find(list, { place: 'dresses' }).map((c) => c.id)).toEqual(['dress', 'maid']);
    expect(list.slice(list.findIndex((c) => c.id === 'longrobe')).slice(0, 5).map((c) => c.id)).toEqual(['longrobe', 'dress', 'skirt', 'maid', 'trousers']);
  });

  it('finds by the beginning of words, in names, places and cuts', () => {
    const ids = (text) => find(cards, { place: 'tops', text }).map((c) => c.id);
    expect(ids('ski')).toEqual(['trousers', 'shorts']); // by their place
    expect(ids('jeans')).toEqual(['trousers']);
    expect(ids('knee str')).toEqual(['socks']);
    expect(ids('GOWN')).toEqual(['robe', 'longrobe']);
    expect(ids('zzz')).toEqual([]);
    expect(ids('  ').length).toBe(5);
    expect(ids('blouse')).toEqual(['shirt']);
  });

  it('knows an item by its mark, and one without it by its preset', () => {
    expect(cardOf(cards, { source: 'preset:socks', wardrobe: 'socks/knee' })).toEqual({ card: 'socks', cut: 'socks/knee' });
    expect(cardOf(cards, { source: 'preset:socks' })).toEqual({ card: 'socks', cut: null });
    expect(cardOf(cards, { source: 'preset:pants' })).toEqual({ card: 'trousers', cut: 'trousers/close' });
    expect(cardOf(cards, { source: 'preset:pants', wardrobe: 'gone:wide' })).toEqual({ card: 'trousers', cut: null });
    // one whose cut left the list: a module's card by the same name has only cuts of its own
    expect(cardOf(withCuts([{ module: 'sewn', cards: [{ id: 'skirt', name: 'Skirt', place: 'skirts' }], cuts: [{ id: 'skirt', card: 'skirt', name: 'A-line' }] }]), { source: 'preset:skirt', wardrobe: 'skirt/flared' })).toBe(null);
    for (const o of [null, {}, { source: 'a file' }, { source: 'preset:unknown' }]) expect(cardOf(cards, o)).toBe(null);
  });
});

describe('what a cut makes', () => {
  let made;
  beforeAll(async () => { made = []; for (const c of cards) for (const k of c.cuts) { const bytes = await makeCut(c, k, { spec }); made.push({ c, k, bytes, item: await readItem(bytes) }); } }, 60000);
  it('is a whole item that is known again, named as its card, free to change and pass on', async () => {
    for (const { c, k, bytes, item } of made) {
      expect(cardOf(cards, item.manifest.origin), k.key).toEqual({ card: c.id, cut: k.key });
      expect(item.manifest.name).toBe(c.name);
      expect(item.manifest.meta.modification).toBe('allowModificationRedistribution');
      expect((await checkItem(bytes)).filter((f) => f.severity !== 'info').map((f) => f.message), k.key).toEqual([]);
    }
  }, 60000);
  it('differs from cut to cut of a card', () => {
    for (const c of cards) { const sizes = made.filter((m) => m.c === c).map((m) => Buffer.from(m.item.entries.get('model.glb')).toString('base64')); expect(new Set(sizes).size, c.id).toBe(sizes.length); }
  });
});

describe('ready-made clothes in the closet', () => {
  const newStore = () => createCharacterStore({ spec: async () => spec, now: () => 1000 });
  const cards = withCuts();
  const made = async (cardId, cutId) => { const card = cards.find((c) => c.id === cardId); return makeCut(card, cutId ? card.cuts.find((k) => k.id === cutId) : card.cuts.find((k) => k.key === card.chosen), { spec: spec }); };
  const wear = async (store, ...list) => store.wearItems(list, { source: 'the wardrobe', readyMade: true });
  const named = (store, worn = true) => store.state.clothes.filter((c) => c.worn === worn).map((c) => c.name).sort();
  const nextRevision = async (bytes) => { const it = await readItem(bytes); it.manifest.revision = (it.manifest.revision ?? 1) + 1; return writeItem(it); };

  it('one that another takes the place of, or that is taken off, leaves the closet as it came; Undo brings it back', async () => {
    const store = newStore();
    await store.newCharacter({ body: { bustSize: 0.5 } });
    expect(store.state.edits.body).toEqual({ bustSize: 0.5 });
    expect(store.state.history.undo).toEqual([]);
    await wear(store, await made('shorts'));
    const r = await wear(store, await made('trousers'));
    expect(r.removed.length).toBe(1);
    expect([named(store), named(store, false)]).toEqual([['Trousers'], []]);
    store.undo();
    expect(named(store)).toEqual(['Shorts']);
    expect(cardOf(cards, store.state.clothes[0].origin)).toEqual({ card: 'shorts', cut: 'shorts/close' });
    store.redo();
    await store.takeOffItem(store.state.clothes[0].id);
    expect(store.state.clothes).toEqual([]);
  });

  it('one that was changed, or is in a saved outfit, stays as a spare', async () => {
    const store = newStore();
    await store.newCharacter();
    const shorts = await made('shorts');
    await wear(store, shorts);
    await store.wearItems([await nextRevision(shorts)], { source: 'the Item Designer' }); // edited there
    await wear(store, await made('trousers'));
    expect(named(store, false)).toEqual(['Shorts']);
    await store.saveOutfit('Trousers only');
    await store.takeOffItem(store.state.clothes.find((c) => c.worn).id);
    expect(named(store, false)).toEqual(['Shorts', 'Trousers']);
  });

  it('what a new garment moves is still the wardrobe’s, and a person’s own is still theirs', async () => {
    const store = newStore();
    await store.newCharacter();
    const shorts = await made('shorts'), shirt = await made('tshirt');
    await store.wearItems([shorts], { source: 'my-shorts.vrmxw' });
    await wear(store, shirt);
    // a module hangs both anew under a third: their next revisions come with it
    await wear(store, await made('socks'), await nextRevision(shirt), await nextRevision(shorts));
    expect(named(store).length).toBe(3);
    expect(store.state.clothes.find((c) => c.name === 'Shorts').source).toBe('my-shorts.vrmxw');
    for (const c of [...store.state.clothes]) await store.takeOffItem(c.id);
    expect(named(store, false)).toEqual(['Shorts']);
  });

  it('one that only follows a change beside it is still the wardrobe’s; the changed one is the person’s', async () => {
    const store = newStore();
    await store.newCharacter();
    const shorts = await made('shorts'), shirt = await made('tshirt');
    await wear(store, shorts);
    await wear(store, shirt);
    const id = (await readItem(shirt)).manifest.id;
    // the shorts was changed in its module; the shirt hangs with it, so it comes back made again
    await store.wearItems([await nextRevision(shorts), await nextRevision(shirt)], { source: 'the module', follow: [id] });
    expect(named(store)).toEqual(['Shorts', 'T-shirt']);
    expect(store.state.clothes.find((c) => c.id === id).source).not.toBe('the module');
    for (const c of [...store.state.clothes]) await store.takeOffItem(c.id);
    expect(named(store, false)).toEqual(['Shorts']);
  });
});
