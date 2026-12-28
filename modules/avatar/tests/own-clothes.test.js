// What the Clothes panel shows and does (src/wardrobe/clothes.js, yours.js, library.js): the person's own garments from the
// Library and this character's closet beside the ready-made ones, outfits that take the place of what is worn, and what
// stays in the closet afterwards. The module that keeps projects is a small one made here; a project holds the wardrobe's
// cuts by their keys.
import { afterEach, describe, expect, it } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { OUTFITS, cardOf, withCuts, placeOf, PLACES } from '../src/wardrobe/catalog.js';
import { allOutfits, findOwn, ownGarments, short } from '../src/wardrobe/yours.js';
import { createClothes } from '../src/wardrobe/clothes.js';
import { createPictures } from '../src/wardrobe/pictures.js';
import { makeCut } from '../src/wardrobe/make.js';
import { createCharacterStore } from '../src/character/store.js';

const spec = new Uint8Array(readFileSync(fileURLToPath(new URL('../../../../vrmx-specification/assets/spec/spec.vrm', import.meta.url))));
const cards = withCuts(), HOLDS = 'x-xocialize.outfit-recipe';
const cutNamed = (key) => { for (const card of cards) { const cut = card.cuts.find((k) => k.key === key); if (cut) return { card, cut }; } return null; };
const made = new Map(); // each cut made once; every use of it is an item of its own
let ids = 0;
async function madeOf(key) {
  if (!made.has(key)) { const of = cutNamed(key); made.set(key, await makeCut(of.card, of.cut, { spec })); }
  const it = await readItem(made.get(key));
  it.manifest.id = `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`;
  return it;
}
const named = async (key, name) => { const it = await madeOf(key); it.manifest.name = name; delete it.manifest.origin.wardrobe; return writeItem(it); };

/** A module whose projects are { path: text of { name, garments: [[cut's key, name, item]] } }. */
const calls = [];
const drawer = (projects) => ({
  module: 'drawer', cuts: [],
  again: async (worn) => { calls.push(['again', worn.length]); return { items: [] }; },
  yours: {
    format: 'drawer', word: 'Drawn',
    read: async (files) => { const p = JSON.parse(atob(files['p.json'])); return { name: p.name, garments: p.garments.map(([key, name, item], id) => ({ id, name, type: { shirt: 'top', shorts: 'shorts', socks: 'legwear' }[key.split('/')[0]], sub: null, item: item || null, made: `${name}${key}` })) }; },
    madeOf: async (bytes) => { const { name, origin } = (await readItem(bytes)).manifest; return name + (origin.drawn || ''); },
    make: async (files, { only }) => { calls.push(['make', only]); const p = JSON.parse(atob(files['p.json'])); return { items: await Promise.all(p.garments.filter((g, i) => !only || only.includes(i)).map(([key, name]) => named(key, name))) }; },
  },
});
const project = (id, name, garments, modified = '2026-12-24T10:00:00Z') => ({ format: 'drawer', id, name, modified, files: { 'p.json': btoa(JSON.stringify({ name, garments })) } });
const scopes = [];
afterEach(() => { for (const s of scopes.splice(0)) s.stop(); calls.length = 0; });
async function start(projects = [], { cards: shown = cards, make } = {}) {
  const store = createCharacterStore({ spec: async () => spec, now: () => 1000 }), scope = effectScope();
  scopes.push(scope);
  await store.newCharacter();
  const host = { clothes: async () => ({ projects: projects.map(({ files, ...p }) => p) }), clothesFiles: async ({ id }) => { const p = projects.find((x) => x.id === id); return p.files ? { files: p.files } : { failed: 'gone' }; } };
  const wardrobe = { cards: shown, outfits: OUTFITS, more: { drawer: { ...drawer(projects), ...(make ? { make } : {}) } } };
  const clothes = scope.run(() => createClothes({ store, makers: [{ id: 'drawer', holds: HOLDS, verb: 'Edit' }], host: () => host, load: async () => wardrobe }));
  await clothes.open();
  const settled = async () => { for (let i = 0; i < 20; i++) { await nextTick(); await new Promise((r) => setTimeout(r, 1)); } };
  const worn = () => store.state.clothes.filter((c) => c.worn).map((c) => c.name).sort(), spare = () => store.state.clothes.filter((c) => !c.worn).map((c) => c.name).sort();
  const own = () => clothes.own.value.list.map((g) => `${g.name}: ${[g.word, g.sub, g.worn ? 'worn' : ''].filter(Boolean).join(', ')}`);
  return { store, clothes, projects, settled, worn, spare, own };
}
const SCHOOL = () => project('p1', 'School', [['shirt/close', 'My blouse'], ['shorts/close', 'My shorts']]);

describe('the lists', () => {
  it('has ready-made outfits of cuts that exist and can be worn together', () => {
    for (const o of OUTFITS) for (const key of o.wear) expect(cutNamed(key), `${o.id}: ${key}`).toBeTruthy();
    expect(new Set(OUTFITS.map((o) => o.id)).size).toBe(OUTFITS.length);
  });
  it('puts every kind of garment in a place', () => {
    for (const t of ['top', 'coat', 'dress', 'skirt', 'pants', 'legwear', 'innerTop', 'hat', 'tail', 'something new']) expect(PLACES.map((p) => p.id)).toContain(placeOf(t));
  });
  it('knows a garment of a project in the closet by its mark or by the id it was worn as, only while neither changed', () => {
    const p = { key: 'k', id: 'p', word: 'Drawn', name: 'P', garments: [{ id: 0, name: 'A', type: 'top', item: 'i2', print: 'x' }] };
    const c = (o) => ({ id: 'i1', name: 'A', type: 'top', worn: true, asMade: true, origin: null, ...o });
    const keys = (clothes, prints) => Object.values(ownGarments({ projects: [p], clothes, cards, prints }).of);
    expect(keys([c({ origin: { library: { project: 'p', made: 'x' } } })])).toEqual(['library:p/0']);
    expect(keys([c({ origin: { library: { project: 'p', made: 'old' } } })])).toEqual(['closet:i1']);
    expect(keys([c({ asMade: false, origin: { library: { project: 'p', made: 'x' } } })])).toEqual(['closet:i1']);
    expect(keys([c({ id: 'i2', asMade: false })], { i2: 'x' })).toEqual(['library:p/0']);
    expect(keys([c({ id: 'i2', asMade: false })], { i2: 'y' })).toEqual(['closet:i2']);
    expect(keys([c({ origin: { source: 'preset:shorts', wardrobe: 'shorts/close' } })])).toEqual([]); // the wardrobe's own card is lit
    expect(short('abc')).toBe(short('abc'));
    expect(short('abc')).not.toBe(short('acb'));
  });
  it('finds the person’s own by name, kind, project and place', () => {
    const p = { key: 'k', id: 'p', word: 'Drawn', name: 'Summer', garments: [{ id: 0, name: 'Red top', type: 'top', item: null, print: 'x' }, { id: 1, name: 'Blue one', type: 'skirt', item: null, print: 'y' }] };
    const { list } = ownGarments({ projects: [p], cards }), names = (t) => findOwn(list, t).map((g) => g.name);
    expect([names('red'), names('summer'), names('drawn blue'), names('skirts'), names('zzz')]).toEqual([['Red top'], ['Red top', 'Blue one'], ['Blue one'], ['Blue one'], []]);
    expect(findOwn(allOutfits({ projects: [p], own: list, cards }).own, 'red').map((o) => o.name)).toEqual(['Summer']);
  });
});

describe('the person’s own clothes', () => {
  it('are listed from the Library, made when they are worn, and leave the closet as they came', async () => {
    const t = await start([SCHOOL()]);
    expect(t.own()).toEqual(['My blouse: Drawn', 'My shorts: Drawn']);
    await t.clothes.wearOwn('library:p1/1');
    await t.settled();
    expect([t.worn(), t.own()]).toEqual([['My shorts'], ['My blouse: Drawn', 'My shorts: Drawn, worn']]);
    expect(t.store.state.clothes[0].origin.library).toEqual({ project: 'p1', made: short('My shortsshorts/close') });
    expect(t.clothes.wornCards.value).toEqual({}); // its preset's card isn't lit: it is on a card of its own
    await t.clothes.wearCut('trousers/close');
    expect([t.worn(), t.spare()]).toEqual([['Trousers'], []]);
    t.store.undo();
    await t.store.takeOffItem(t.store.state.clothes[0].id);
    expect(t.store.state.clothes).toEqual([]);
  });

  it('stay in the closet when the project was changed or is gone, on a card that can be removed', async () => {
    const t = await start([SCHOOL()]);
    await t.clothes.wearOwn('library:p1/1');
    t.projects[0] = project('p1', 'School', [['shirt/close', 'My blouse'], ['shorts/close', 'My longer shorts']], '2026-12-24T11:00:00Z');
    await t.clothes.open();
    await t.store.takeOffItem(t.store.state.clothes[0].id);
    await t.settled();
    expect(t.own()).toEqual(['My blouse: Drawn', 'My longer shorts: Drawn', 'My shorts: Drawn, in her closet']);
    const spare = t.clothes.own.value.list.at(-1);
    expect([spare.removable, spare.place]).toEqual([true, 'skirts']);
    await t.clothes.wearOwn(spare.key);
    expect(t.worn()).toEqual(['My shorts']);
    await expect(t.store.removeSpare(spare.item)).rejects.toThrow(/take it off first/);
    await t.store.takeOffItem(spare.item);
    await t.store.removeSpare(spare.item);
    expect(t.store.state.clothes).toEqual([]);
    t.store.undo();
    expect(t.spare()).toEqual(['My shorts']);
  });

  it('show the item that a project was last worn as on its own card', async () => {
    const it0 = await madeOf('shorts/close');
    Object.assign(it0.manifest, { name: 'My shorts', origin: { source: 'preset:shorts', drawn: 'shorts/close' } });
    const t = await start([project('p1', 'School', [['shorts/close', 'My shorts', it0.manifest.id]])]);
    await t.store.wearItems([await writeItem(it0)], { source: 'the module' });
    await t.settled();
    expect(t.own()).toEqual(['My shorts: Drawn, worn']);
    await t.store.takeOffItem(it0.manifest.id); // put on by the person: it stays
    calls.length = 0;
    await t.clothes.wearOwn('library:p1/0');
    expect(t.worn()).toEqual(['My shorts']);
    expect(calls.map((c) => c[0])).toEqual(['again']); // the one in the closet is put on, not another made
  });

  it('are kept apart from a project that can’t be read', async () => {
    const t = await start([SCHOOL(), { ...SCHOOL(), id: 'p2', name: 'Broken', files: null }]);
    expect(t.clothes.library.state.failed).toEqual(['Broken']);
    expect(t.own().length).toBe(2);
  });

  it('become the closet’s own when they are placed', async () => {
    const t = await start([SCHOOL()]);
    await t.clothes.wearOwn('library:p1/1');
    const { id } = t.store.state.clothes[0];
    await t.store.changeItemPlace(id, { place: { move: [0, 0.01, 0], turn: [0, 0, 0], size: 1 } });
    await t.settled();
    expect(t.own()).toEqual(['My blouse: Drawn', 'My shorts: Drawn', 'My shorts: Drawn, worn']);
    await t.store.takeOffItem(id);
    expect(t.spare()).toEqual(['My shorts']);
  });
});

describe('outfits', () => {
  const both = (t) => Object.fromEntries([...t.clothes.outfits.value.own, ...t.clothes.outfits.value.ready].filter((o) => o.worn || o.changed).map((o) => [o.key, o.worn ? 'worn' : 'changed']));
  it('take the place of all the clothes, ready-made and own alike, in one step', async () => {
    const t = await start([SCHOOL()]);
    await t.clothes.wearOutfit('ready:sporty');
    expect(t.worn()).toEqual(['Shoes', 'Shorts', 'Socks', 'Tank top', 'Wristbands'].sort());
    expect(both(t)).toEqual({ 'ready:sporty': 'worn' });
    await t.clothes.wearOutfit('library:p1');
    await t.settled();
    expect([t.worn(), t.spare()]).toEqual([['My blouse', 'My shorts'], []]);
    expect(both(t)).toEqual({ 'library:p1': 'worn' });
    t.store.undo();
    await t.settled();
    expect(both(t)).toEqual({ 'ready:sporty': 'worn' });
    await t.store.takeOffItem(t.store.state.clothes[0].id);
    expect(both(t)).toEqual({});
  }, 60000);

  it('keep a garment whose cut is no longer in the wardrobe as the person\'s own: nobody could make it again', () => {
    const item = (id, wardrobe, preset) => ({ id, name: id, type: 'top', worn: false, asMade: true, kept: false, origin: { source: `preset:${preset}`, wardrobe } });
    const { list, of } = ownGarments({ clothes: [item('Shirt', 'shirt/close', 'shirt'), item('Puff-sleeve blouse', 'blouse/short', 'shirt'), item('Cardigan', 'cardigan/plain', 'cardigan')], cards });
    expect(list.map((g) => [g.name, g.sub, g.removable])).toEqual([['Puff-sleeve blouse', 'in her closet', true], ['Cardigan', 'in her closet', true]]);
    expect(of.Shirt).toBeUndefined();
  });

  it('takes off what a module says its cut is worn instead of, and undoes that in one step', async () => {
    const list = withCuts([{ module: 'drawer', cards: [{ id: 'bodice', name: 'Bodice', place: 'tops' }, { id: 'set', name: 'Bodice and skirt', place: 'skirts' }], cuts: [{ id: 'bodice', card: 'bodice', name: 'Drawn', instead: ['set'] }, { id: 'set', card: 'set', name: 'Drawn', instead: ['bodice'] }] }]);
    expect(list.find((c) => c.id === 'set').cuts[0].instead).toEqual(['drawer:bodice']);
    const seen = [], from = { bodice: 'shirt/close', set: 'shorts/close' };
    const t = await start([], { cards: list, make: async (id, { name, worn }) => { seen.push(worn.length); const it = await madeOf(from[id]); it.manifest.name = name; it.manifest.origin.wardrobe = `drawer:${id}`; return { items: [await writeItem(it)] }; } });
    await t.clothes.wearCut('socks/knee');
    await t.clothes.wearCut('drawer:bodice');
    expect(t.worn()).toEqual(['Bodice', 'Socks']);
    await t.clothes.wearCut('drawer:set');
    expect(t.worn()).toEqual(['Bodice and skirt', 'Socks']);
    expect(seen).toEqual([1, 1]); // the socks only: the bodice isn't handed over to be hung beneath
    await t.store.undo();
    expect(t.worn()).toEqual(['Bodice', 'Socks']);
  }, 60000);

  it('that are saved keep garments of every kind, and know when they were changed', async () => {
    const t = await start([SCHOOL()]);
    await t.clothes.wearOwn('library:p1/1');
    await t.clothes.wearCut('shirt/close');
    await t.clothes.wearCut('socks/knee');
    await t.store.saveOutfit('Monday');
    await t.settled();
    const key = t.clothes.outfits.value.own[0].key;
    expect(t.clothes.outfits.value.own.map((o) => [o.name, o.sub, o.worn])).toEqual([['Monday', '3 garments', true], ['School', '2 garments', false]]);
    await t.clothes.wearCut('trousers/close');
    expect(both(t)).toEqual({ [key]: 'changed' });
    await t.clothes.wearOutfit('ready:sporty');
    expect(t.spare().length).toBe(3); // the outfit's stay, the trousers don't
    await t.clothes.wearOutfit(key);
    expect([t.worn().length, t.spare(), both(t)]).toEqual([3, [], { [key]: 'worn' }]);
    // one that the outfit keeps is put on again from its card, not made a second time
    await t.clothes.wearOutfit('ready:sporty');
    await t.clothes.wearCut('shirt/close');
    expect(t.store.state.clothes.filter((c) => c.origin?.wardrobe === 'shirt/close').length).toBe(1);
    const spare = t.store.state.clothes.find((c) => !c.worn);
    await expect(t.store.removeSpare(spare.id)).rejects.toThrow(/part of the outfit Monday/);
  }, 60000);

  it('from a module replace what is worn when she wears none of them, and else change what she wears', async () => {
    const t = await start(), of = async (...keys) => Promise.all(keys.map((k) => named(k, k)));
    await t.clothes.wearCut('trousers/close');
    await t.clothes.wearCut('socks/knee');
    const one = await of('hat/plain').catch(() => of('beanie/plain'));
    await t.store.wearItems(one, { source: 'the module', replace: 'new' }); // a single garment only joins
    expect(t.worn().length).toBe(3);
    const outfit = await of('shirt/close', 'shorts/close');
    await t.store.wearItems(outfit, { source: 'the module', replace: 'new' });
    expect(t.worn()).toEqual(['shirt/close', 'shorts/close']);
    await t.clothes.wearCut('shoes/plain');
    const next = await Promise.all(outfit.map(async (b) => { const it = await readItem(b); it.manifest.revision = 2; return writeItem(it); }));
    await t.store.wearItems(next, { source: 'the module', replace: 'new' }); // worn again after a change there
    expect(t.worn()).toEqual(['Shoes', 'shirt/close', 'shorts/close']);
  }, 60000);
});

describe('the pictures', () => {
  it('are made once each, one after another, kept, and not while she is being dressed', async () => {
    const kept = new Map(), made = [];
    let busy = true;
    const make = (keys) => ({ keys, make: async () => { made.push(keys[0]); return Object.fromEntries(keys.map((k) => [k, k === 'none' ? null : new Uint8Array([1])])); } });
    const pictures = () => createPictures({ figure: null, busy: () => busy, cache: { get: async (k) => kept.get(k), put: async (k, b) => { kept.set(k, b); } }, show: () => 'address' });
    const p = pictures(), run = p.want([make(['a', 'b']), make(['c'])]);
    await new Promise((r) => setTimeout(r, 30));
    expect(made).toEqual([]);
    p.want([make(['a', 'b']), make(['none'])]); // c isn't seen any more
    busy = false;
    await run;
    expect([made, Object.keys(p.urls)]).toEqual([['a', 'none'], ['a', 'b']]);
    await p.want([make(['none']), make(['a', 'b'])]);
    const again = pictures();
    await again.want([make(['a', 'b'])]);
    expect([made.length, again.urls.b]).toEqual([2, 'address']);
  });
});
