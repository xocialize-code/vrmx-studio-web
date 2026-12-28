// The ready-made clothes, in one list: places (Tops, Skirts & trousers …), in each its cards (Skirt), and for each card
// its cuts (Flared, Knee high …). A cut of this list is one of vrmx-core's presets (src/outfit/presets.js), with other
// values or another look where it says so; it is made as an item when it is chosen (./make.js). The clothes Perfect Fit
// was tried with are cuts here.
//
// A module that is built in may bring cuts of its own making (docs/MORE-MODULES.md, `wardrobe`): withCuts() puts them
// into the cards they belong to, or adds cards. Nothing here names such a module.

/** The places, in the order of the list on the left. */
export const PLACES = Object.freeze([
  ['tops', 'Tops'],
  ['jackets', 'Jackets & robes'],
  ['dresses', 'Dresses & aprons'],
  ['skirts', 'Skirts & trousers'],
  ['legs', 'Legs & feet'],
  ['gloves', 'Gloves & sleeves'],
  ['underwear', 'Underwear & swim'],
  ['head', 'Head & face'],
  ['neck', 'Neck, waist & back'],
].map(([id, name]) => Object.freeze({ id, name })));

const RED = { colors: { base: '#c0392b', pattern: '#ffffff', trim: '#f5f5f5' } };
/** A cut: its id within the card, its name on the button, the preset it is of, and what is different from it. */
const cut = (id, name, preset, change = {}) => ({ id, name, preset, ...change });
/** The one cut of a card that has the preset's name. */
const card = (id, name, place, cuts, more = {}) => ({ id, name, place, words: '', cuts: typeof cuts === 'string' ? [cut('plain', 'Plain', cuts)] : cuts, ...more });

const CARDS = [
  // what hangs gets a sewn cut where a module makes one, and then that one comes first; this one clings
  card('tshirt', 'T-shirt', 'tops', [cut('close', 'Close fit', 'tshirt')], { words: 'tee short sleeves' }),
  card('shirt', 'Shirt', 'tops', [cut('close', 'Close fit', 'shirt')], { words: 'blouse button up collar' }),
  card('blouse', 'Puff-sleeve blouse', 'tops', [
    cut('short', 'Short sleeves', 'shirt', { values: { sleeve: 0.34, puff: 0.75, fit: 0.3, cuff: 'band', cuffSize: 0.3, collar: 'stand', collarSize: 0.3, neckDepth: 0.1 }, look: { colors: { base: '#f4f0e8', trim: '#e8e0d2' }, closure: { type: 'buttons', color: '#d9cfbd' } } }),
    cut('long', 'Long sleeves', 'shirt', { values: { sleeve: 1, puff: 0.6, fit: 0.3, cuff: 'band', cuffSize: 0.7, collar: 'stand', collarSize: 0.3, neckDepth: 0.1 }, look: { colors: { base: '#f4f0e8', trim: '#e8e0d2' }, closure: { type: 'buttons', color: '#d9cfbd' } } }),
  ], { words: 'shirt balloon sleeve corset dirndl' }),
  card('longsleeve', 'Long sleeve', 'tops', [cut('close', 'Close fit', 'longsleeve')], { words: 'pullover jumper top' }),
  card('tank', 'Tank top', 'tops', [cut('close', 'Close fit', 'tank')], { words: 'vest sleeveless singlet' }),
  card('crop', 'Crop top', 'tops', 'crop', { words: 'short belly' }),
  card('hoodie', 'Hoodie', 'tops', [cut('close', 'Sweatshirt', 'hoodie')], { words: 'hood sweater pullover' }),
  card('cardigan', 'Cardigan', 'tops', 'cardigan', { words: 'knit buttons sweater' }),

  card('jacket', 'Jacket', 'jackets', [cut('open', 'Open', 'jacket')], { words: 'blazer coat suit' }),
  card('robe', 'Robe', 'jackets', 'robe', { words: 'gown coat wizard' }),
  card('longrobe', 'Long robe', 'jackets', [
    cut('plain', 'Low waist', 'longrobe'),
    cut('waist', 'At the waist', 'longrobe', { values: { drop: 0 } }),
    cut('hip', 'At the hips', 'longrobe', { values: { drop: 1 } }),
    cut('no-vee', 'Straight seam', 'longrobe', { values: { vee: 0 } }),
    cut('round', 'Flared all round', 'longrobe', { values: { backFlare: 0 } }),
    cut('swings', 'Swinging', 'longrobe', { values: { swing: 0.5 } }),
  ], { words: 'gown coat wizard hanfu' }),

  card('dress', 'Dress', 'dresses', [cut('close', 'Close fit', 'dress')], { words: 'gown frock' }),
  card('apron', 'Apron', 'dresses', 'apron', { words: 'maid pinafore cook' }),

  card('skirt', 'Skirt', 'skirts', [cut('flared', 'Flared', 'skirt')], { words: 'plaid a-line' }),
  card('pleated', 'Pleated skirt', 'skirts', 'pleated', { words: 'school uniform pleats' }),
  card('trousers', 'Trousers', 'skirts', [cut('close', 'Close fit', 'pants')], { words: 'pants jeans' }),
  card('shorts', 'Shorts', 'skirts', [cut('close', 'Close fit', 'shorts')], { words: 'short pants' }),

  card('leggings', 'Leggings', 'legs', 'leggings', { words: 'tights stockings' }),
  card('socks', 'Socks', 'legs', [
    cut('ankle', 'Ankle', 'socks', { values: { length: 0 } }),
    cut('crew', 'Crew', 'socks', { values: { length: 0.14 } }),
    cut('calf', 'Mid-calf', 'socks'),
    cut('knee', 'Knee', 'socks', { values: { length: 0.54 } }),
    cut('knee-plain', 'Knee, plain', 'socks', { values: { length: 0.54 }, look: { trimAt: [] } }),
    cut('striped', 'Knee, striped', 'socks', { values: { length: 0.54 }, look: { colors: { base: '#f4f1ea', pattern: '#1d1d24' }, pattern: { type: 'stripes', scale: 1, image: null } } }),
    cut('over-knee', 'Over the knee', 'socks', { values: { length: 0.75 } }),
    cut('thigh', 'Thigh high', 'socks', { values: { length: 1, thickness: 0.03 } }),
  ], { first: 'calf', words: 'stockings hose thigh-highs knee-highs' }),
  card('shoes', 'Shoes', 'legs', [
    cut('plain', 'Plain', 'shoes'),
    cut('dark', 'Dark leather', 'shoes', { values: { length: 0, thickness: 0.45 }, look: { colors: { base: '#46322d', trim: '#211715' } } }),
  ], { words: 'sneakers trainers' }),
  card('boots', 'Boots', 'legs', 'boots'),

  card('gloves', 'Gloves', 'gloves', [
    cut('wrist', 'Wrist', 'gloves', { values: { length: 0 } }),
    cut('short', 'Short', 'gloves'),
    cut('white', 'White', 'gloves', { values: { length: 0.35, thickness: 0.1 }, look: { colors: { base: '#f5f5f5', trim: '#e6e6e6' } } }),
    cut('gauntlets', 'Gauntlets', 'gloves', { values: { length: 0.7, thickness: 0.5 } }),
    cut('long', 'Long', 'gloves', { values: { length: 1 } }),
  ], { first: 'short', words: 'butler opera evening' }),
  card('armcovers', 'Arm covers', 'gloves', [
    cut('covers', 'Arm covers', 'armcovers'),
    cut('warmers', 'Arm warmers', 'armcovers', { values: { rise: 0.48, length: 0.71, fit: 0.2, thickness: 0.4 } }),
    cut('full', 'Full arm', 'armcovers', { values: { rise: 1, length: 1 } }),
    cut('upper', 'Upper arm', 'armcovers', { values: { rise: 1, length: 0.62 } }),
    cut('one', 'One arm', 'armcovers', { values: { rise: 1, length: 1, side: 'left' } }),
  ], { words: 'sleeves detached warmers' }),
  card('wristbands', 'Wristbands', 'gloves', [
    cut('wrists', 'Wrists', 'wristbands'),
    cut('armlet', 'Armlet', 'wristbands', { values: { rise: 0.85, length: 0.22, thickness: 0.6 } }),
  ], { words: 'cuffs sweatband bracelet' }),

  // (flat: its picture is a plain shape)
  card('bra', 'Bra or bikini top', 'underwear', [
    cut('bra', 'Bra', 'bra'),
    cut('full', 'Full cups', 'bra', { values: { cover: 0.75, gore: 0.45 } }),
    cut('thin', 'Thin straps', 'bra', { values: { strapWidth: 0 } }),
    cut('triangle', 'Triangle', 'bra', { values: { cover: 0.2, gore: 1 }, look: RED }),
    cut('halter', 'Halter', 'bra', { values: { cover: 0.3, gore: 1, straps: 'halter', strapWidth: 0.15 }, look: RED }),
  ], { flat: true, words: 'swimwear underwear' }),
  card('sporttop', 'Sports top', 'underwear', [
    cut('short', 'Short', 'sporttop'),
    cut('longline', 'Longline', 'sporttop', { values: { length: 0.5, cover: 0.55, gore: 0.6 } }),
  ], { flat: true, words: 'bra running' }),
  card('bandeau', 'Bandeau', 'underwear', 'bandeau', { flat: true, words: 'strapless tube top' }),
  card('briefs', 'Briefs', 'underwear', [
    cut('briefs', 'Briefs', 'briefs'),
    cut('bikini', 'Bikini', 'briefs', { values: { rise: 0, cut: 0.85 }, look: RED }),
    cut('high', 'High waist', 'briefs', { values: { rise: 1, cut: 0.55 } }),
  ], { flat: true, words: 'panties swimwear bottoms' }),
  card('boyshorts', 'Boy shorts', 'underwear', 'boyshorts', { flat: true, words: 'boxers trunks swimwear' }),
  card('swimsuit', 'Swimsuit', 'underwear', [
    cut('plain', 'One piece', 'swimsuit'),
    cut('halter', 'Halter', 'swimsuit', { values: { straps: 'halter', cover: 0.85 } }),
    cut('high-cut', 'High cut', 'swimsuit', { values: { cut: 1, cover: 0.9, gore: 0 } }),
  ], { flat: true, words: 'bathing swimwear leotard' }),

  card('beanie', 'Beanie', 'head', 'beanie', { words: 'hat cap knit' }),
  card('witchhat', 'Witch hat', 'head', 'witchhat', { words: 'wizard' }),
  card('headband', 'Headband', 'head', 'headband', { words: 'alice band hair' }),
  card('catears', 'Cat ears', 'head', 'catears', { words: 'animal neko' }),
  card('rabbitears', 'Rabbit ears', 'head', 'rabbitears', { words: 'animal bunny' }),
  card('glasses', 'Glasses', 'head', [cut('round', 'Round', 'glasses'), cut('square', 'Square', 'squareglasses'), cut('sun', 'Sunglasses', 'sunglasses')], { words: 'spectacles eyewear' }),

  card('choker', 'Choker', 'neck', 'choker', { words: 'necklace collar' }),
  card('necktie', 'Tie', 'neck', 'necktie', { words: 'necktie suit' }),
  card('bowtie', 'Bow tie', 'neck', 'bowtie', { words: 'suit' }),
  card('ribbon', 'Ribbon', 'neck', 'ribbon', { words: 'bow school uniform' }),
  card('belt', 'Belt', 'neck', 'belt', { words: 'waist buckle' }),
  card('garter', 'Garter', 'neck', 'garter', { words: 'leg thigh band' }),
  card('tail', 'Tail', 'neck', [cut('cat', 'Cat', 'cattail'), cut('fox', 'Fox', 'foxtail'), cut('rabbit', 'Rabbit', 'rabbittail')], { words: 'animal neko kitsune bunny' }),
];

/** The place of a garment that is on no card, by VRMX-W's type and slot. */
const PLACE_OF = { top: 'tops', coat: 'jackets', dress: 'dresses', skirt: 'skirts', pants: 'skirts', shorts: 'skirts', legwear: 'legs', socks: 'legs', shoes: 'legs', gloves: 'gloves', innerTop: 'underwear', innerBottom: 'underwear', innerSuit: 'underwear', hat: 'head', glasses: 'head', earrings: 'head' };
export const placeOf = (type) => PLACE_OF[type] || 'neck';

/**
 * The ready-made outfits. wear: the cuts, from the skin outwards, each by its key. They are the same in every build, so
 * they name only cuts of this list; a module may bring outfits with its own.
 */
export const OUTFITS = Object.freeze([
  { id: 'school', name: 'School uniform', wear: ['shirt/close', 'pleated/plain', 'ribbon/plain', 'socks/knee', 'shoes/plain'], words: 'student blouse' },
  { id: 'weekend', name: 'Weekend', wear: ['hoodie/close', 'shorts/close', 'socks/striped', 'shoes/plain'], words: 'casual' },
  { id: 'smart', name: 'Jacket and tie', wear: ['shirt/close', 'trousers/close', 'necktie/plain', 'jacket/open', 'shoes/plain'], words: 'suit office formal' },
  { id: 'cat', name: 'Cat', wear: ['longsleeve/close', 'skirt/flared', 'choker/plain', 'catears/plain', 'tail/cat', 'socks/over-knee', 'boots/plain'], words: 'animal neko' },
  { id: 'cafe', name: 'Café', wear: ['longsleeve/close', 'pleated/plain', 'apron/plain', 'headband/plain', 'socks/thigh', 'shoes/plain'], words: 'maid waitress coffee' },
  { id: 'sporty', name: 'Sporty', wear: ['tank/close', 'shorts/close', 'wristbands/wrists', 'socks/crew', 'shoes/plain'], words: 'sport running gym' },
  { id: 'robe', name: 'Long robe', wear: ['longsleeve/close', 'trousers/close', 'longrobe/plain', 'shoes/plain'], words: 'wizard hanfu' },
  { id: 'witch', name: 'Witch', wear: ['dress/close', 'witchhat/plain', 'socks/thigh', 'boots/plain'], words: 'magic halloween' },
].map(Object.freeze));
/** The file of a ready-made outfit's picture. */
export const outfitPicture = (id) => `outfit.${id}.png`;

/** The key a cut is known by in a worn item (`origin.wardrobe`): "socks/knee", or "<module>:<its own id>". */
export const keyOf = (cardId, c) => (c.module ? `${c.module}:${c.id}` : `${cardId}/${c.id}`);
/** The file of a cut's picture (scripts/make-wardrobe-pictures.mjs): "socks/knee" → "socks.knee.png". */
export const pictureName = (key) => `${key.replaceAll('/', '.')}.png`;

/**
 * The cards with the cuts that modules bring. more: [{ module, cuts, cards }], for each module
 *   cuts: [{ id, card, name, first (it comes first in its card), picture (its address), flat }]
 *   cards: [{ id, name, place, after (the card it stands behind), words }] that aren't in this list.
 * → [{ id, name, place, words, cuts: [{ id, key, name, preset … or module, picture }] }], the first cut the one a click puts on
 */
export function withCuts(more = []) {
  const cards = CARDS.map((c) => {
    const first = c.cuts.find((k) => k.id === c.first) ?? c.cuts[0];
    return { ...c, cuts: c.cuts.map((k) => ({ ...k, flat: !!c.flat })), chosen: first.id, picture: null };
  });
  for (const m of more) {
    for (const n of m.cards || []) {
      if (cards.some((c) => c.id === n.id)) continue;
      const behind = cards.findIndex((c) => c.id === n.after);
      const last = cards.findLastIndex((c) => c.place === n.place);
      if (last < 0) continue; // no such place
      cards.splice((behind < 0 ? last : behind) + 1, 0, { id: n.id, name: n.name, place: n.place, words: n.words || '', cuts: [], chosen: null });
    }
    // the ones that come first keep the order the module lists them in
    const ahead = {};
    for (const k of m.cuts || []) {
      const c = cards.find((x) => x.id === k.card);
      if (!c) continue;
      const made = { id: k.id, name: k.name, module: m.module, picture: k.picture || null, flat: !!k.flat, ...(k.instead?.length ? { instead: k.instead.map((id) => `${m.module}:${id}`) } : {}) };
      if (k.first) { const at = ahead[c.id] || 0; c.cuts.splice(at, 0, made); ahead[c.id] = at + 1; if (!at) c.chosen = made.id; } else c.cuts.push(made);
    }
  }
  return cards.filter((c) => c.cuts.length).map(({ first, flat, ...c }) => {
    const cuts = c.cuts.map((k) => ({ ...k, key: keyOf(c.id, k) }));
    return { ...c, cuts, chosen: (cuts.find((k) => k.id === c.chosen) ?? cuts[0]).key };
  });
}

/** The cards of a place, or every card that has all the words somebody typed: in its name, its place, its cuts' names or its other words.
 * @param {any[]} cards @param {{ place?: string | null, text?: string }} [o] */
export function find(cards, { place = null, text = '' } = {}) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return place ? cards.filter((c) => c.place === place) : cards;
  const said = (c) => [c.name, PLACES.find((p) => p.id === c.place)?.name, c.words, ...c.cuts.map((k) => k.name)].join(' ').toLowerCase().split(/[^a-z0-9-]+/);
  return cards.filter((c) => { const s = said(c); return words.every((w) => s.some((x) => x.startsWith(w))); });
}

/**
 * Which card, and which of its cuts, an item is: by the wardrobe's mark, and an item without one (made or changed in the
 * Item Designer) by the preset it began as, whose cut is known only if the card has a single one of it.
 * origin: the item's or closet entry's. → { card: id, cut: key | null } or null
 */
export function cardOf(cards, origin) {
  const mark = origin?.wardrobe;
  if (typeof mark === 'string') for (const c of cards) if (c.cuts.some((k) => k.key === mark)) return { card: c.id, cut: mark };
  const preset = /^preset:(.+)$/.exec(origin?.source || '')?.[1];
  if (!preset) return null;
  for (const c of cards) {
    const of = c.cuts.filter((k) => k.preset === preset);
    if (of.length) return { card: c.id, cut: of.length === 1 && typeof mark !== 'string' ? of[0].key : null };
  }
  return null;
}
