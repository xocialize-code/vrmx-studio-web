// What a walk needs besides the scene: the VRMX Engine's free motions (content/starter, CC0), and Spec dressed (scripts/walker.mjs makes her when the page is built).
// Fetched when somebody first walks, not when the page opens; Spec only when it is she.
const at = (/** @type {string} */ p) => `${import.meta.env.BASE_URL}models/${p}`;
async function read(/** @type {string} */ p) {
  const res = await fetch(at(p));
  // a server that answers every address with the page itself has no such file either
  if (!res.ok || /text\/html/.test(res.headers.get('content-type') ?? '')) throw new Error('This build has nobody to walk with: it was made without Spec.');
  return new Uint8Array(await res.arrayBuffer());
}
/** Read once and kept; after a failure the next try reads again. @template T @param {() => Promise<T>} fn @returns {() => Promise<T>} */
function once(fn) { let got = /** @type {Promise<T> | null} */ (null); return () => { if (!got) { got = fn(); got.catch(() => { got = null; }); } return got; }; }

/** The motions of whoever has none of their own: an animations document and its clips by their sha256. */
export const motions = once(async () => {
  const doc = JSON.parse(new TextDecoder().decode(await read('walker/animations.json')));
  return { doc, clips: /** @type {Map<string, Uint8Array>} */ (new Map(await Promise.all(doc.clips.map(async (/** @type {any} */ c) => /** @type {[string, Uint8Array]} */ ([c.sha256, await read(`walker/${c.file}`)]))))) };
});
/** Spec in clothes, as a character's file. */
export const walker = once(() => read('walker/walker.vrmxa'));
/** Spec as she is published: every other look is drawn from her. */
export const spec = () => read('spec.vrm');
