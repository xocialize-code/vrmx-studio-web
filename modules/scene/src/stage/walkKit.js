// What a walk needs besides the scene: her, dressed (scripts/walker.mjs makes her when the page is built), and the VRMX
// Engine's free motions (content/starter, CC0). Fetched when somebody first walks, not when the page opens.
const at = (/** @type {string} */ p) => `${import.meta.env.BASE_URL}models/walker/${p}`;
async function read(/** @type {string} */ p) {
  const res = await fetch(at(p));
  // a server that answers every address with the page itself has no such file either
  if (!res.ok || /text\/html/.test(res.headers.get('content-type') ?? '')) throw new Error('This build has nobody to walk with: it was made without Spec.');
  return new Uint8Array(await res.arrayBuffer());
}
/** @type {Promise<{ body: Uint8Array, motions: { doc: any, clips: Map<string, Uint8Array> } }> | null} */
let kit = null;
export function walkKit() {
  kit ??= (async () => {
    const [body, text] = await Promise.all([read('walker.vrm'), read('animations.json')]), doc = JSON.parse(new TextDecoder().decode(text));
    return { body, motions: { doc, clips: new Map(await Promise.all(doc.clips.map(async (/** @type {any} */ c) => /** @type {[string, Uint8Array]} */ ([c.sha256, await read(c.file)])))) } };
  })();
  kit.catch(() => { kit = null; });   // the next try reads again
  return kit;
}
