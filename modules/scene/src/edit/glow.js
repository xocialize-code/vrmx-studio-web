// A lamp that glows doesn't light the room by itself: a file's own lights aren't read (VRMX-S S5). Furnishing gives such a
// thing a light where it glows, which is on in the states in which it does.
import { Box3, Vector3 } from 'three';
import { eachSeen } from '../scene/world.js';

/** What is meant to give light, by the words of its tags and of its name. */
const LAMP = /(^|[:_-])(lamp|light|lantern|candle|torch|chandelier|sconce)s?($|[:_-])/i;
export const isLamp = (/** @type {any} */ node) => [...(node.manifest?.tags ?? []), ...String(node.manifest?.name ?? '').split(/\s+/)].some((/** @type {any} */ t) => LAMP.test(String(t)));

/**
 * Where a thing glows, in its own frame, what colour that is and in which states.
 * @returns {{ at: Vector3, color: string, states: string[] | null } | null} states: null when it always does
 */
export function glowOf(node) {
  const find = () => {
    const box = new Box3(), one = new Box3(); let color = null, most = 0;
    node.object3d.updateWorldMatrix(true, true); const inv = node.object3d.matrixWorld.clone().invert();
    eachSeen(node.model, (o) => {
      const m = [o.userData.own ?? o.material].flat().find((/** @type {any} */ x) => x?.emissive && (x.emissiveIntensity ?? 1) * Math.max(x.emissive.r, x.emissive.g, x.emissive.b) > 0.25); if (!m) return;
      o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); one.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).applyMatrix4(inv); box.union(one);
      const strong = (m.emissiveIntensity ?? 1) * (m.emissive.r + m.emissive.g + m.emissive.b); if (strong > most) { most = strong; color = `#${m.emissive.getHexString()}`; }
    });
    return box.isEmpty() ? null : { at: box.getCenter(new Vector3()), color };
  };
  const states = (node.states ?? []).map((/** @type {any} */ s) => s.name);
  if (states.length < 2) { const g = find(); return g ? { ...g, color: warm(g.color), states: null } : null; }
  const now = node.current, on = /** @type {string[]} */ ([]); let glow = /** @type {any} */ (null);
  const look = (/** @type {any} */ s) => { node.current = s; node.applyState(s, { instant: true }); };   // what a state shows goes by the one it is in
  for (const s of states) { look(s); const g = find(); if (g) { on.push(s); glow ??= g; } }
  look(now);
  return glow ? { ...glow, color: warm(glow.color), states: on.length === states.length ? null : on } : null;
}
/** A glow that is only white or strongly coloured makes a light nobody has at home: nearer to a flame or a bulb. */
const warm = (/** @type {string | null} */ c) => (!c || /^#(f[0-9a-f]){3}$/i.test(c) ? '#ffd9a8' : c);
