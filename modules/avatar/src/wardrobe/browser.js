// The wardrobe in the browser: the cards with their pictures, the cuts that other modules of the shell bring
// (docs/MORE-MODULES.md `wardrobe`), and the making of whichever is chosen.
import { OUTFITS, outfitPicture, withCuts, pictureName } from './catalog.js';

const urls = /** @type {Record<string, string>} */ (import.meta.glob('@shell/assets/library/wardrobe/*.png', { query: '?url', import: 'default', eager: true }));
const pictures = Object.fromEntries(Object.entries(urls).map(([k, v]) => [k.split('/').at(-1), v]));

/**
 * modules: the shell's rows. A module whose list can't be read is left out, and said in the console: the rest is there all the same.
 * → { cards (catalog.js withCuts, each cut with its picture's address), outfits: the ready-made ones, more: { module id: what it brings } }
 */
export async function loadWardrobe(modules = []) {
  const more = (await Promise.all(modules.filter((m) => m.wardrobe).map(async (m) => {
    try { return { ...(await m.wardrobe()).default, module: m.id }; } catch (e) { console.error(`[avatar] the ${m.title}'s ready-made clothes`, e); return null; }
  }))).filter(Boolean);
  const cards = withCuts(more).map((c) => ({ ...c, cuts: c.cuts.map((k) => (k.module ? k : { ...k, picture: pictures[pictureName(k.key)] || null })) }));
  const outfits = [...OUTFITS.map((o) => ({ ...o, picture: pictures[outfitPicture(o.id)] || null })), ...more.flatMap((m) => (m.outfits || []).map((o) => ({ ...o, id: `${m.module}:${o.id}` })))];
  return { cards, outfits, more: Object.fromEntries(more.map((m) => [m.module, m])) };
}

/** The card and the cut of a key, or null. */
export function cutOf(cards, key) {
  for (const card of cards) { const cut = card.cuts.find((k) => k.key === key); if (cut) return { card, cut }; }
  return null;
}

async function pictureBytes(url) {
  if (!url) return null;
  try { const r = await fetch(url); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch { return null; }
}

/**
 * Makes a cut as an item, or as several: a module may change what is worn of its own making, which lies otherwise with the new garment on.
 * spec: gives spec.vrm's bytes; body: the character's body sliders; worn(module id): what is worn of its making, [{ id, bytes }] → [.vrmxw bytes], the chosen one first
 */
export async function makeOf({ more }, { card, cut }, { spec, body, worn }) {
  if (cut.module) return (await more[cut.module].make(cut.id, { name: card.name, body, worn: await worn(cut.module) })).items;
  const { makeCut } = await import('./make.js');
  return [await makeCut(card, cut, { spec: await spec(), thumbnail: await pictureBytes(cut.picture) })];
}

/** Makes the cuts of an outfit, those of one module together where it can do that. of: cutOf's, in the outfit's order. → [.vrmxw bytes] in that order */
export async function makeOutfit(wardrobe, of, { spec, body }) {
  const out = new Array(of.length);
  for (const module of new Set(of.map((o) => o.cut.module))) {
    const at = of.flatMap((o, i) => (o.cut.module === module ? [i] : [])), all = module && wardrobe.more[module].makeAll;
    if (all) { const { items } = await all(at.map((i) => ({ id: of[i].cut.id, name: of[i].card.name })), { body }); at.forEach((i, k) => { out[i] = items[k]; }); }
    else for (const i of at) [out[i]] = await makeOf(wardrobe, of[i], { spec, body, worn: async () => [] });
  }
  return out;
}
