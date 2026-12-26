// Bytes as text and back: what goes to the app the page is in, whose messages carry no bytes. The browser does it itself
// where it can; 25 MB take 3 ms that way and more than 200 the long way.
const STEP = 0x8000;

/** @param {Uint8Array} bytes */
export function toBase64(bytes) {
  const own = /** @type {any} */ (bytes); if (own.toBase64) return /** @type {string} */ (own.toBase64());
  let s = ''; for (let i = 0; i < bytes.length; i += STEP) s += String.fromCharCode(...bytes.subarray(i, i + STEP));
  return btoa(s);
}

/** @param {string} text @returns {Uint8Array<ArrayBuffer>} */
export function fromBase64(text) {
  const own = /** @type {any} */ (Uint8Array); if (own.fromBase64) return own.fromBase64(text);
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}
