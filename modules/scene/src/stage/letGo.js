// Whether a pointer that drags was let go where the page didn't hear of it, such as when another window came in between.
// The view would go on turning with it, and a thing that is being moved would stick to it.
//
// A move without a button isn't enough to tell. WebKit says which buttons are down now, not when the event happened, so a
// quick drag that is over by the time the page hears of it has none at all. Then `pointerup` follows at once.

/** How long a pointer moves without a button before that counts, in milliseconds. */
const WHILE = 250;

/** @returns {(e: PointerEvent) => boolean} asked with every move of one drag */
export function letGo() {
  let since = /** @type {number | null} */ (null);
  return (e) => { if (e.buttons) { since = null; return false; } since ??= e.timeStamp; return e.timeStamp - since > WHILE; };
}
