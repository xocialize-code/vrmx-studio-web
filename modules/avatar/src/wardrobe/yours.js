// A person's own clothes among the ready-made ones: the garments of the projects in their Library (./library.js) and those
// in this character's closet, as one list of cards; and the outfits, saved, in the Library and ready-made. Plain lists
// from plain lists, so that everything about what is shown where is here, and in the tests.
import { cardOf, placeOf, PLACES } from './catalog.js';

/** A short print of a text (two 32-bit FNV-1a, forwards and backwards). */
export function short(text) {
  let a = 0x811c9dc5, b = 0x811c9dc5;
  for (let i = 0, j = text.length - 1; j >= 0; i++, j--) { a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0; b = Math.imul(b ^ text.charCodeAt(j), 0x01000193) >>> 0; }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** The Library's garment that a closet item is, unchanged: by the mark it was made with, or by the item the project was worn as. */
function libraryOf(item, projects, prints) {
  const mark = item.asMade ? item.origin?.library : null;
  if (mark) {
    const p = projects.find((x) => x.id === mark.project), g = p?.garments.find((x) => x.print === mark.made);
    if (g) return { project: p, garment: g };
  }
  for (const p of projects) for (const g of p.garments) if (g.item && g.item === item.id && prints[item.id] === g.print) return { project: p, garment: g };
  return null;
}

/**
 * The person's own garments.
 *   projects: ./library.js's; clothes: the store's state.clothes; cards: the wardrobe's; words: { closet item's id: "Sliders" }
 *   prints: { closet item's id: print of what it was made from }, wanted for those a project names (needsPrint)
 * → { list: [{ key, name, place, type, word, sub, project, garment (the Library's, or null), item (in the closet, or null), worn, removable, thumbnail }],
 *     of: { closet item's id: the key of its card } }: one of a project, whether it is in the closet or not; then those that are only
 *     in the closet. A ready-made garment nobody changed is on its own card, not here.
 */
export function ownGarments({ projects = [], clothes = [], cards = [], words = {}, prints = {} }) {
  const held = new Map(), of = {}, rest = [];
  for (const c of clothes) {
    const l = libraryOf(c, projects, prints);
    if (l) {
      const key = garmentKey(l.project, l.garment), was = held.get(key);
      of[c.id] = key;
      if (!was || (c.worn && !was.worn)) held.set(key, c);
    } else if (!isReadyMade(c, cards)) { of[c.id] = `closet:${c.id}`; rest.push(c); }
  }
  const list = [];
  for (const p of projects) for (const g of p.garments) {
    const key = garmentKey(p, g), c = held.get(key) || null;
    list.push({ key, name: g.name, place: placeOf(g.type), type: g.type, word: p.word, sub: g.sub || '', project: p, garment: g, item: c?.id ?? null, worn: !!c?.worn, removable: false, thumbnail: null });
  }
  for (const c of rest) list.push({ key: of[c.id], name: c.name, place: placeOf(c.type), type: c.type, word: words[c.id] || '', sub: c.worn ? '' : 'in her closet', project: null, garment: null, item: c.id, worn: c.worn, removable: !c.worn && !c.kept, thumbnail: c.thumbnail });
  return { list, of };
}
export const garmentKey = (p, g) => `library:${p.id}/${g.id}`;
/** Whether a closet item is a garment of the wardrobe as it was made, so that its card is the ready-made one. One whose cut
 * is no longer there isn't: nobody can make it again, so it is the person's own from then on. */
export const isReadyMade = (c, cards) => c.asMade && !c.origin?.library && !!cardOf(cards, c.origin)?.cut;
/** Closet items whose print has to be known: a project says it was worn as this one. */
export const needsPrint = (projects, clothes) => clothes.filter((c) => !c.origin?.library && projects.some((p) => p.garments.some((g) => g.item === c.id))).map((c) => c.id);
/** Whether an item nobody changed can be made again here, so that it needn't stay in the closet. entry: the closet's. */
export function canMakeAgain(entry, { projects = [], cards = [] }) {
  const mark = entry.origin?.library;
  if (mark) return projects.some((p) => p.id === mark.project && p.garments.some((g) => g.print === mark.made));
  const key = entry.origin?.wardrobe;
  return cards.some((c) => c.cuts.some((k) => k.key === key));
}

/** Whether exactly these are worn: worn: the ids of all the clothes worn. */
const justThese = (ids, worn) => ids.length > 0 && ids.every(Boolean) && new Set(ids).size === worn.length && worn.every((id) => ids.includes(id));
const count = (n) => `${n} garment${n === 1 ? '' : 's'}`;
/**
 * The outfits: those saved in this character's closet, the projects of the Library with several garments, and the ready-made ones.
 *   saved: the store's state.outfits; own: ownGarments' list; ready: [{ id, name, wear: [keys], picture, words }]; of: { closet item's id: the wardrobe's cut it is, as made }
 * → { own: [{ key, name, sub, worn, changed, names, items | project }], ready: [{ key, name, sub, worn, names, wear, picture }] }
 */
export function allOutfits({ saved = [], projects = [], own = [], clothes = [], ready = [], cards = [] }) {
  const worn = clothes.filter((c) => c.worn).map((c) => c.id);
  const list = saved.map((o) => ({ key: `closet:${o.id}`, id: o.id, name: o.name, sub: count(o.items.length), names: o.names, worn: o.worn && !o.changed, changed: o.worn && o.changed, items: o.items, project: null }));
  for (const p of projects) {
    if (p.garments.length < 2) continue;
    const items = p.garments.map((g) => own.find((x) => x.key === garmentKey(p, g))?.item ?? null);
    list.push({ key: `library:${p.id}`, id: null, name: p.name, sub: count(p.garments.length), names: p.garments.map((g) => g.name), worn: justThese(items, worn), changed: false, items, project: p });
  }
  const cutNow = Object.fromEntries(clothes.filter((c) => c.worn && isReadyMade(c, cards)).map((c) => [c.id, c.origin?.wardrobe]));
  const nameOf = (key) => cards.find((c) => c.cuts.some((k) => k.key === key))?.name;
  return {
    own: list,
    ready: ready.filter((o) => o.wear.every(nameOf)).map((o) => ({ key: `ready:${o.id}`, id: null, name: o.name, sub: count(o.wear.length), names: o.wear.map(nameOf), worn: justThese(o.wear.map((k) => worn.find((id) => cutNow[id] === k)), worn), changed: false, wear: o.wear, picture: o.picture ?? null, words: o.words || '' })),
  };
}

/** Garments and outfits by the words somebody typed, as catalog.js find() does for the cards. */
export function findOwn(list, text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((g) => {
    const said = [g.name, g.word, g.words, g.sub, g.project?.name, ...(g.names || []), PLACES.find((p) => p.id === g.place)?.name].filter(Boolean).join(' ').toLowerCase().split(/[^\p{L}\p{N}-]+/u);
    return words.every((w) => said.some((s) => s.startsWith(w)));
  });
}
