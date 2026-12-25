// The pictures of a scene on their way to the graphics card.
//
// three.js keeps what it was given after it has handed it over: an unpacked copy of every picture, four bytes a pixel, for
// as long as the scene is open. For the coffee shop that is 395 MB, beside the 527 MB on the card. Nothing reads them again
// but a new renderer, after the card was lost, so they are let go here and the scene is read again in that case (`onAgain`).
// Handing them all over at once also spares the hitch when one first looks at something.

/**
 * Hands `pictures` to the renderer and lets go of the page's copies. Several textures can share one image: it goes when
 * the last of them is over.
 * @param {{ initTexture: (t: any) => void }} renderer
 * @param {Iterable<any>} pictures three.js textures
 * @returns {number} how many images were let go
 */
export function handOver(renderer, pictures) {
  /** @type {Map<any, any[]>} */
  const by = new Map();
  for (const t of pictures) { const of = by.get(t.source); if (of) of.push(t); else by.set(t.source, [t]); }
  let gone = 0;
  for (const [source, textures] of by) {
    const image = source.data;
    if (!image?.width || typeof image.close !== 'function') continue;   // not an ImageBitmap, or gone already
    for (const t of textures) renderer.initTexture(t);
    source.data = { width: image.width, height: image.height };         // its size is still asked for
    image.close();
    gone++;
  }
  return gone;
}
