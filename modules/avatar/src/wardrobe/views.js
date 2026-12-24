// How a garment is seen in its small picture: the wardrobe's ready-made ones (scripts/make-wardrobe-pictures.mjs) and a
// person's own (./pictures.js) alike, by vrmx-core's plain drawing (character/thumbnail.js drawItem and drawFigure).
import { withCuts, cardOf } from './catalog.js';

/** How wide a garment's picture is, and an outfit's, which is a whole figure. */
export const SIZE = 224;
export const TALL = Object.freeze({ width: 200, height: 350 });
/** The one color of what is drawn as a plain shape. */
export const FLAT = Object.freeze([0.63, 0.7, 0.78]);

/** By card, when not from the front and a little to the side: { yaw, pitch, roll } in degrees; half: one of a pair. */
const VIEWS = {
  shoes: { yaw: 35, pitch: 25 }, boots: { yaw: 35, pitch: 10 }, beanie: { pitch: 15 }, witchhat: { pitch: 15 }, tail: { yaw: 90 }, glasses: { yaw: 25, pitch: 10 },
  choker: { pitch: 25 }, belt: { pitch: 25 }, garter: { pitch: 25 }, wristbands: { yaw: 50, pitch: 25, half: true }, gloves: { yaw: 0, pitch: 65, roll: 60, half: true },
  armcovers: { yaw: 0, pitch: 25, roll: 55, half: true }, headband: { yaw: 30, pitch: 15 },
};
/** By VRMX-W's type, for one that is of no card. */
const OF_TYPE = { shoes: VIEWS.shoes, gloves: VIEWS.gloves, hat: VIEWS.witchhat, glasses: VIEWS.glasses, tail: VIEWS.tail };
/** Underwear and swimwear are plain shapes. */
export const isFlat = (type) => /^inner/.test(type || '');

/** drawItem's options for a card of the wardrobe. */
export const viewOfCard = (id, { flat = false } = {}) => ({ size: SIZE, ...(VIEWS[id] || {}), ...(flat ? { flat: [...FLAT], yaw: 0 } : {}) });
let cards = null;
/** The same for any item, by its type and what it says it was made from. */
export function viewOf({ type, origin }) {
  if (isFlat(type)) return viewOfCard(null, { flat: true });
  const card = cardOf(cards ||= withCuts(), origin)?.card;
  return { size: SIZE, ...(VIEWS[card] || OF_TYPE[type] || {}) };
}
