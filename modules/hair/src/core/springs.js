// The hair's spring settings (gap plan B8, PRD H2-25): how stiff the hair is, how much it hangs, how fast it settles,
// hairstyle-wide, written into every spring joint of the item as VRMC_springBone's stiffness, gravityPower and
// dragForce. Tuned while trying it on, so what swings in Try On is what the game swings.
//
// `springs: { stiffness?, gravityPower?, dragForce? }` in the document, each optional; a setting left out is hair-locks'
// own (SPRING_DEFAULTS: 0.6, 0, 0.4), and a document without `springs` (every one before B8, and a new one) is written
// as before, byte for byte. The ranges are hair-locks' (its document.js RANGES). Gravity above 0 pulls the hair down
// from the shape drawn once it is worn (Try On, the game); the editor's views show the shape as drawn.
// Not here: the joints' hit radius (each lock's own half width) and gravity's direction (down; mirrored chains flip it).
import { SPRING_DEFAULTS } from '../hair-locks/rig.js';

export const SPRING_KEYS = Object.freeze(['stiffness', 'gravityPower', 'dragForce']);
export const SPRING_LIMITS = Object.freeze({ stiffness: Object.freeze([0, 4]), gravityPower: Object.freeze([0, 2]), dragForce: Object.freeze([0, 1]) });

/** The spring settings a document sets, kept in range, for rigDocument's `settings`: {} when it sets none. */
export function springsOf(doc) {
  const s = doc?.springs, out = {};
  if (!s || typeof s !== 'object') return out;
  for (const k of SPRING_KEYS) {
    const v = s[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.min(SPRING_LIMITS[k][1], Math.max(SPRING_LIMITS[k][0], v));
  }
  return out;
}

/** The settings the item's joints carry: the document's, hair-locks' defaults for the rest. → { stiffness, gravityPower, dragForce } */
export function springValues(doc) {
  const s = springsOf(doc);
  return Object.fromEntries(SPRING_KEYS.map((k) => [k, s[k] ?? SPRING_DEFAULTS[k]]));
}
