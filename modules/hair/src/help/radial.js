// Radial menus (H2-30): items in a ring round the pointer, the first straight up and the rest clockwise. Which item the
// pointer points at is found from its angle from the ring's middle, once it is past a small dead zone. Plain maths.

export const RADIAL = Object.freeze({ radius: 110, dead: 24, per: 16.5 });

/** The ring's radius for n items: wider as there are more, so items about 100 px wide don't overlap. */
export const radiusFor = (n) => Math.max(RADIAL.radius, n * RADIAL.per);

/** Where item i of n sits, relative to the middle (screen pixels, y down). @param {number} i @param {number} n @param {number} [radius] */
export function slotAt(i, n, radius = RADIAL.radius) {
  const a = (i / n) * Math.PI * 2;
  return [Math.sin(a) * radius, -Math.cos(a) * radius];
}

/** The item the pointer at (dx, dy) from the middle points at: −1 inside the dead zone or with no items. @param {number} dx @param {number} dy @param {number} n @param {number} [dead] */
export function sliceAt(dx, dy, n, dead = RADIAL.dead) {
  if (!n || Math.hypot(dx, dy) < dead) return -1;
  let a = Math.atan2(dx, -dy); // 0 straight up, clockwise
  if (a < 0) a += Math.PI * 2;
  return Math.floor((a / (Math.PI * 2)) * n + 0.5) % n;
}

/** The middle of a ring kept inside a w × h window, so every item shows. @param {number} x @param {number} y @param {number} w @param {number} h @param {number} [radius] @param {number} [pad] */
export function ringInside(x, y, w, h, radius = RADIAL.radius, pad = 40) {
  const m = radius + pad;
  return [Math.min(Math.max(x, m), Math.max(m, w - m)), Math.min(Math.max(y, m), Math.max(m, h - m))];
}
