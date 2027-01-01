// What the Clothes panel shows and does: the ready-made clothes, the person's own from the Library and from this
// character's closet (./yours.js), and the outfits; and the wearing of any of them, one undo step each. The panels only
// draw what is here.
import { computed, ref, shallowRef, watch } from 'vue';
import { LIBRARY, WARDROBE } from '../character/store.js';
import { cutOf, loadWardrobe, makeOf, makeOutfit } from './browser.js';
import { cardOf } from './catalog.js';
import { createLibrary } from './library.js';
import { ALONE, MODELS, openedByHost, withModels } from './models.js';
import { allOutfits, canMakeAgain, needsPrint, ownGarments, short } from './yours.js';

/** Says in an item which project it was made from (docs/avatar/HOST.md; VRMX-W §11 origin). */
async function marked(bytes, library) {
  const { readItem, writeItem } = await import('@vrmxa-core/vrmxw.js');
  const it = await readItem(bytes);
  it.manifest.origin = { ...it.manifest.origin, library };
  return writeItem(it);
}

/**
 * store: the character's; modules: the shell's rows; makers: those that make clothes ([{ id, holds, verb }]); host: () => the host's parts;
 * author: () => who the person is, or null; pictures: ./pictures.js's, or null for none
 * @param {{ store: any, modules?: any[], makers?: any[], host?: () => any, author?: () => string | null, pictures?: any, load?: (modules: any[]) => Promise<any> }} o
 */
export function createClothes({ store, modules = [], makers = [], host = () => ({}), author = () => null, pictures = null, load = loadWardrobe }) {
  const ch = store.state;
  const wardrobe = shallowRef(/** @type {any} */ (null));
  let opening = null, asking = null, adding = Promise.resolve(), had;
  /** The host's ready-made things, once there is a host: it may come after the page. None if it can't say. */
  const readyMade = () => (host()?.readyClothes ? (asking ??= Promise.resolve(host().readyClothes()).catch((e) => { console.error('[avatar] the host’s ready-made things', e); return null; })) : null);
  /** The ready-made clothes' list, read when the Clothes panel is first shown; the Library is read again each time. */
  async function open() {
    const base = await (opening ??= load(modules)), ready = await readyMade();
    await (adding = adding.then(async () => { if (had !== ready || !wardrobe.value) { wardrobe.value = await withModels(base, ready, (of) => host().makeReady(of)); had = ready; } }));
    await library.load().catch((e) => console.error('[avatar] the Library', e));
    return wardrobe.value;
  }
  const kinds = () => Object.values(wardrobe.value?.more || {}).filter((m) => m.yours).map((m) => ({ ...m.yours, module: m.module }));
  const library = createLibrary({ host, kinds });
  const cards = () => wardrobe.value?.cards || [];
  store.setMakesAgain((entry) => canMakeAgain(entry, { projects: library.state.projects, cards: cards() }));

  // ---- what each of the closet's clothes is ------------------------------------------------------------------------
  /** For each that a module can open again, which one. */
  const madeIn = ref(/** @type {Record<string, { module: string, verb: string }>} */ ({}));
  let read = 0;
  async function readMadeIn() {
    const n = ++read, all = makers.length ? await store.clothesAsItems().catch(() => []) : [];
    if (n !== read) return; // a newer read is under way
    madeIn.value = Object.fromEntries(all.flatMap((c) => { const m = makers.find((x) => c.holds.includes(x.holds)); return m ? [[c.id, { module: m.id, verb: m.verb }]] : []; }));
  }
  watch(() => ch.clothes.map((c) => `${c.id}:${c.model}`).join(), readMadeIn, { immediate: true });
  /** A print of what an item was made from, for those that a project of the Library says it was worn as. */
  const prints = ref(/** @type {Record<string, string>} */ ({}));
  const printed = new Map();
  let printing = 0;
  watch(() => needsPrint(library.state.projects, ch.clothes).map((id) => `${id}:${ch.clothes.find((c) => c.id === id).model}:${madeIn.value[id]?.module}`).join(), async () => {
    const n = ++printing, next = {};
    for (const id of needsPrint(library.state.projects, ch.clothes)) {
      const c = ch.clothes.find((x) => x.id === id), kind = kinds().find((k) => k.module === madeIn.value[id]?.module);
      if (!c || !kind) continue;
      const key = `${id}:${c.model}`;
      if (!printed.has(key)) { const made = await kind.madeOf(store.itemBytes(id)).catch(() => null); printed.set(key, made && short(made)); }
      if (n !== printing) return;
      if (printed.get(key)) next[id] = printed.get(key);
    }
    prints.value = next;
  }, { immediate: true });
  /** What the host's designer opens, of those that no module of the page made: { closet item's id: { module, verb, word, opens } }. */
  const modelled = computed(() => Object.fromEntries((host()?.editClothes ? ch.clothes : []).flatMap((c) => {
    const opens = madeIn.value[c.id] ? null : openedByHost(c.origin, library.state.projects);
    if (!opens) return [];
    const word = opens.id ? library.state.projects.find((p) => p.id === opens.id).word : cards().find((x) => x.id === `${MODELS}-${opens.ready}`)?.word;
    return word ? [[c.id, { module: MODELS, verb: `Edit in the ${word}`, word, opens }]] : [];
  })));
  const words = computed(() => { const of = Object.fromEntries(kinds().map((k) => [k.module, k.word])); return Object.fromEntries([...Object.entries(madeIn.value).map(([id, m]) => [id, of[m.module] || '']), ...Object.entries(modelled.value).map(([id, m]) => [id, m.word])]); });
  /** Opens a closet item where the host made it. The host brings its designer to the front; wearing the changed one is a new wish (wearHost). */
  async function editModel(id) {
    const r = await host().editClothes({ ...modelled.value[id].opens });
    if (r?.failed) throw new Error(r.failed);
    return true;
  }

  /** Which card, and which of its cuts, each of the closet's clothes is. */
  const ofCard = computed(() => Object.fromEntries(ch.clothes.flatMap((c) => { const of = cardOf(cards(), c.origin); return of ? [[c.id, { card: cards().find((x) => x.id === of.card), cut: of.cut }]] : []; })));
  const own = computed(() => ownGarments({ projects: library.state.projects, clothes: ch.clothes, cards: cards(), words: words.value, prints: prints.value }));
  /** The ready-made cards that are worn: one that is on a card of the person's own isn't. */
  const wornCards = computed(() => Object.fromEntries(ch.clothes.filter((c) => c.worn && ofCard.value[c.id] && !own.value.of[c.id]).map((c) => [ofCard.value[c.id].card.id, { item: c.id, cut: ofCard.value[c.id].cut }])));
  const outfits = computed(() => allOutfits({ saved: ch.outfits, projects: library.state.projects, own: own.value.list, clothes: ch.clothes, ready: wardrobe.value?.outfits || [], cards: cards() }));

  // ---- wearing -----------------------------------------------------------------------------------------------------
  /** The worn item the dock shows: chosen on its card or in the list, or the one put on last. */
  const chosen = ref(/** @type {string | null} */ (null));
  /** The card that is being made. */
  const making = ref(/** @type {string | null} */ (null));
  const body = () => /** @type {Record<string, number>} */ (Object.fromEntries(Object.entries(ch.edits?.body || {}).filter(([, v]) => typeof v === 'number' && v)));
  /** Those of these items that a module made, as it reads them. */
  async function madeBy(module, ids) {
    const holds = makers.find((m) => m.id === module)?.holds;
    return (await store.clothesAsItems()).filter((c) => ids.includes(c.id) && c.holds.includes(holds)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)).map((c) => ({ id: c.id, bytes: store.itemBytes(c.id) }));
  }
  const wornIds = () => ch.clothes.filter((c) => c.worn).map((c) => c.id);
  const wornOf = (module) => madeBy(module, wornIds());
  /** What modules make anew of the closet's items when just these are worn together: sewn cloth lies over what is under it. */
  async function together(ids) {
    const out = [];
    for (const m of Object.values(wardrobe.value?.more || {})) {
      if (!m.again) continue;
      const list = await madeBy(m.module, ids);
      if (list.length) out.push(...(await m.again(list, { body: body() })).items);
    }
    return out;
  }
  async function during(key, run) { making.value = key; try { return await run(); } finally { making.value = null; } }
  /** What comes off for a hat, glasses or a bag: the one she wears. */
  const instead = (type, ids) => (ALONE.includes(type) ? ch.clothes.filter((c) => c.worn && c.type === type && !ids.includes(c.id)).map((c) => c.id) : []);
  /** What comes off for a cut that says so itself (`instead`, docs/MORE-MODULES.md): two of these could be worn, but hardly are. */
  const insteadOfCut = (key) => { const of = key && cutOf(cards(), key)?.cut.instead; return of?.length ? ch.clothes.filter((c) => c.worn && of.includes(c.origin?.wardrobe)).map((c) => c.id) : []; };
  async function insteadOf(items) {
    const { readItem } = await import('@vrmxa-core/vrmxw.js'), { manifest: m } = await readItem(items[0]);
    return instead(m.type, [m.id]);
  }
  const putOn = async (id) => {
    const c = ch.clothes.find((x) => x.id === id), gone = insteadOfCut(c?.origin?.wardrobe);
    const r = await store.putOnItem(id, { again: await together(store.wornWith(id).filter((x) => !gone.includes(x))), off: [...instead(c?.type, [id]), ...gone] });
    chosen.value = id;
    return { ...r, ids: [id], id };
  };

  /** A ready-made garment, by its cut's key. */
  async function wearCut(key) {
    const w = await open(), of = cutOf(w.cards, key);
    if (!of) throw new Error(`The wardrobe has no “${key}”`);
    return during(of.card.id, async () => {
      // one that a saved outfit keeps in the closet is put on again
      const spare = ch.clothes.find((c) => !c.worn && c.asMade && !c.origin?.library && c.origin?.wardrobe === key);
      if (spare) return putOn(spare.id);
      const gone = insteadOfCut(key);
      const items = await makeOf(w, of, { spec: store.specBytes, body: body(), worn: (m) => madeBy(m, wornIds().filter((id) => !gone.includes(id))) });
      const r = await store.wearItems(items, { source: WARDROBE, label: `Wear ${of.card.name}`, readyMade: true, off: [...await insteadOf(items), ...gone] });
      chosen.value = r.ids[0];
      return { ...r, id: r.ids[0] };
    });
  }
  /** Makes garments of a project of the Library. → the items, each saying which it is; then the worn ones it changed */
  async function fromLibrary(p, garments, worn, over = null) {
    const kind = kinds().find((k) => k.module === p.module), files = await library.files(p);
    const { items } = await kind.make(files, { only: garments.map((g) => g.id), body: body(), worn, author: author(), spec: store.specBytes, over });
    return Promise.all(items.map((bytes, i) => (garments[i] ? marked(bytes, { project: p.id, made: garments[i].print }) : bytes)));
  }
  /** One of the person's own garments, by its card's key (./yours.js). */
  async function wearOwn(key) {
    const g = own.value.list.find((x) => x.key === key);
    if (!g) throw new Error('That garment is no longer there.');
    if (g.worn) { chosen.value = g.item; return { ids: [g.item], id: g.item, removed: [] }; }
    return during(key, async () => {
      if (g.item) return putOn(g.item);
      // an older version of it that she wears: the new one takes its place, and is what the Library has again
      const old = kinds().find((k) => k.module === g.project.module)?.replaces && ch.clothes.find((c) => c.worn && c.origin?.library?.project === g.project.id);
      const over = old ? { id: old.id, revision: (await store.clothesAsItems()).find((c) => c.id === old.id).revision } : null;
      const items = await fromLibrary(g.project, [g.garment], await wornOf(g.project.module), over);
      const r = await store.wearItems(items, { source: LIBRARY, label: over ? `Change ${g.name}` : `Wear ${g.name}`, readyMade: !over, off: await insteadOf(items) });
      chosen.value = r.ids[0];
      return { ...r, id: r.ids[0] };
    });
  }
  /** What the host's designer asks for with its Use on Avatar: { id } of a project of its Library, or { ready, cut }.
   * @param {{ id?: string | null, ready?: string | null, cut?: string | null }} of */
  async function wearHost({ id = null, ready = null, cut = null }) {
    await open();
    if (ready) return wearCut(`${MODELS}:${ready}/${cut}`);
    const g = own.value.list.find((x) => x.project?.module === MODELS && x.project.id === id);
    if (!g) throw new Error('It isn’t in the Library as something she can wear.');
    return wearOwn(g.key);
  }
  /** An outfit, by its card's key: it takes the place of all the clothes she wears. */
  async function wearOutfit(key) {
    const w = await open(), o = [...outfits.value.own, ...outfits.value.ready].find((x) => x.key === key);
    if (!o) throw new Error('That outfit is no longer there.');
    const label = `Wear the outfit ${o.name}`;
    return during(key, async () => {
      if (o.id) await store.applyOutfit(o.id, { again: await together(o.items) });
      else if (o.wear) await store.wearItems(await makeOutfit(w, o.wear.map((k) => cutOf(w.cards, k)), { spec: store.specBytes, body: body() }), { source: WARDROBE, label, readyMade: true, replace: true });
      else if (o.items.every(Boolean)) await store.wearOnly(o.items, { again: await together(o.items), label });
      else await store.wearItems(await fromLibrary(o.project, o.project.garments, []), { source: LIBRARY, label, readyMade: true, replace: true });
      chosen.value = null;
      return { ids: wornIds() };
    });
  }

  // ---- changing what she wears --------------------------------------------------------------------------------------
  // Sleeves, fabric, colour, length and size, beside her: the module that made the garment says what there is to change and makes its
  // next revision, with those of its making that lie otherwise then (docs/MORE-MODULES.md `change`). One undo step each.
  /** What can be changed about the chosen garment, and how it is now: { id, model, … the module's }; null while there is nothing. */
  const choices = shallowRef(/** @type {any} */ (null));
  /** A change is being made: { id, count }. */
  const changing = ref(/** @type {string | null} */ (null));
  const changerOf = (id) => wardrobe.value?.more?.[madeIn.value[id]?.module]?.change || null;
  let asked = 0;
  watch(() => { const c = ch.clothes.find((x) => x.id === chosen.value && x.worn); return c && changerOf(c.id) ? `${c.id}|${c.model}` : ''; }, async (key) => {
    const n = ++asked, id = key.split('|')[0];
    // (the rows of the same garment stay while its next revision is read)
    if (choices.value?.id !== id) choices.value = null;
    if (!key) return;
    try { const of = await changerOf(id).choices(store.itemBytes(id)); if (n === asked) choices.value = { id, ...of }; } catch (e) { if (n === asked) choices.value = null; console.error('[avatar] what can be changed', e); }
  }, { immediate: true });
  /** What can be changed about a garment she wears, whichever is chosen, and how it is now: the module's choices, or null when it can't be changed here. */
  async function choicesOf(id) {
    await open(); await readMadeIn();
    return (await changerOf(id)?.choices(store.itemBytes(id))) ?? null;
  }
  const WORDS = { cloth: 'fabric', print: 'fabric', color: 'color', length: 'length', hem: 'hem', size: 'size', sleeves: 'sleeves' };
  async function changeOnce(id, set) {
    await open();
    const c = ch.clothes.find((x) => x.id === id), change = c?.worn && changerOf(id);
    if (!change) throw new Error('That garment can’t be changed here.');
    const worn = await wornOf(madeIn.value[id].module), { items } = await change.make(id, set, { body: body(), worn, spec: store.specBytes });
    if (!items.length) return { changed: false, ids: [] };
    const what = [...new Set(Object.keys(set).map((k) => WORDS[k]).filter(Boolean))].join(' and ');
    // changed, it is the person's own: it stays when it comes off. Those that only hang with it are what they were
    return store.wearItems(items, { source: c.asMade ? `${c.source}, changed` : c.source, follow: worn.map((w) => w.id).filter((x) => x !== id), label: `Change ${c.name}: ${what}` });
  }
  let waiting = null, turning = null;
  /**
   * Changes a garment she wears. set: { part, cloth, print, color: { id, hex }, length, hem, size, sleeves }, what is changed only. Asked again while one is
   * being made, the latest is made next, together with whatever else was asked for meanwhile of the same part. Of a length and a place for its hem, the later counts.
   */
  function changeGarment(id, set) {
    const joins = waiting && waiting.id === id && (waiting.set.part ?? null) === (set.part ?? null) && (!waiting.set.color || !set.color || waiting.set.color.id === set.color.id);
    if (joins) {
      if (set.length != null) delete waiting.set.hem;
      if (set.hem != null) delete waiting.set.length;
      Object.assign(waiting.set, set);
      return waiting.done;
    }
    const mine = { id, set: { ...set }, done: null };
    const before = turning;
    mine.done = turning = (async () => {
      await before?.catch(() => {});
      if (waiting === mine) waiting = null;
      changing.value = id;
      try { return await changeOnce(id, mine.set); } finally { if (turning === mine.done) { changing.value = null; turning = null; } }
    })();
    waiting = mine;
    return mine.done;
  }

  // ---- the pictures ------------------------------------------------------------------------------------------------
  // The person's own clothes have none until somebody looks: they are made then, a project at a time, and kept (./pictures.js)
  const modelOf = (id) => ch.clothes.find((c) => c.id === id)?.model;
  const outfitKey = (o) => (o.project ? `outfit/${o.project.key}` : `outfit/${short(o.items.map((id) => `${id}:${modelOf(id)}`).join())}`);
  const garmentKeyOf = (p, g) => `garment/${p.key}/${g.id}`;
  /** Where the picture of one of the person's own garments or outfits is, once there is one. thumbs: the closet's own, by item */
  const pictureOf = (x, thumbs = {}) => (x.picture !== undefined ? x.picture : x.garment ? pictures?.urls[garmentKeyOf(x.project, x.garment)] || (x.item && thumbs[x.item]) : x.place ? thumbs[x.item] : pictures?.urls[outfitKey(x)]) || null;
  async function drawProject(p) {
    const { readItem } = await import('@vrmxa-core/vrmxw.js');
    const kind = kinds().find((k) => k.module === p.module);
    if (kind.picture) { const png = await kind.picture(await library.files(p)); return Object.fromEntries(p.garments.map((g) => [garmentKeyOf(p, g), png])); }
    const { items } = await kind.make(await library.files(p), { body: {}, worn: [], author: author(), spec: store.specBytes });
    const out = {};
    for (const [i, g] of p.garments.entries()) out[garmentKeyOf(p, g)] = (await readItem(items[i])).entries.get('thumbnail.png') || null;
    if (p.garments.length > 1) out[outfitKey({ project: p })] = await pictures.figure(await store.specBytes(), items);
    return out;
  }
  /** These cards are seen: their pictures are made, unless they are there. */
  function seen(list) {
    if (!pictures) return;
    const jobs = new Map();
    for (const x of list) {
      const p = x.project;
      if (p) jobs.set(p.key, { keys: [...p.garments.map((g) => garmentKeyOf(p, g)), ...(p.garments.length > 1 ? [outfitKey({ project: p })] : [])], make: () => drawProject(p) });
      else if (x.id && x.items?.length) { const key = outfitKey(x); jobs.set(key, { keys: [key], make: async () => ({ [key]: await pictures.figure(await store.specBytes(), x.items.filter(modelOf).map((id) => store.itemBytes(id))) }) }); }
    }
    pictures.want([...jobs.values()]);
  }
  return { open, wardrobe, library, madeIn: computed(() => ({ ...madeIn.value, ...modelled.value })), editModel, wearHost, ofCard, own, wornCards, outfits, chosen, making, choices, choicesOf, changing, changeGarment, wearCut, wearOwn, wearOutfit, putOn, pictureOf, seen };
}
