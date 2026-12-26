// The pictures of a scene on their way to the graphics card.
//
// three.js keeps what it was given after it has handed it over: an unpacked copy of every picture, four bytes a pixel, for
// as long as the scene is open. For the coffee shop that is 395 MB, beside the 527 MB on the card. Nothing reads them again
// but a new renderer, after the card was lost, so they are let go here and the scene is read again in that case (`onAgain`).
// Handing them all over at once also spares the hitch when one first looks at something.
//
// Where memory is short (the host says so, `pictures: 'half'`), they are made half as wide and half as high before they go there: a quarter of the memory. It is done as each file is read
// (scene/world.js), so the full ones are never there all at once. The files themselves stay as they are, and with them everything that is saved, exported or passed on.

/** Pictures up to this wide and high stay as they are: they take next to nothing, and what they are on has few pixels to lose. */
export const SMALL = 256;

/** Every picture that some models use, once. @param {any[]} models @returns {Set<any>} three.js textures */
export function picturesOf(models) {
  const all = new Set(), take = (/** @type {any} */ v) => { if (v?.isTexture) all.add(v); };
  for (const model of models) model?.traverse((/** @type {any} */ o) => { for (const m of [o.userData?.own ?? o.material].flat()) if (m) { Object.values(m).forEach(take); for (const u of Object.values(m.uniforms ?? {})) take(/** @type {any} */ (u)?.value); } });
  return all;
}

/**
 * Makes pictures half as wide and half as high, before any of them went to the graphics card.
 * @param {Iterable<any>} pictures three.js textures; several can share one image, which is made smaller once
 * @returns {Promise<number>} how many images were made smaller
 */
export async function halve(pictures) {
  let done = 0;
  await Promise.all([...new Set([...pictures].filter((t) => !t.isCompressedTexture).map((t) => t.source))].map(async (source) => {
    const image = source.data; if (!image || !(Math.max(image.width, image.height) > SMALL)) return;
    const width = Math.max(1, Math.round(image.width / 2)), height = Math.max(1, Math.round(image.height / 2));
    let small; try { small = image.data ? halfOf(image, width, height) : typeof image.close === 'function' ? await createImageBitmap(image, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null; } catch (e) { console.info('[scene] a picture stays as large as it is:', /** @type {any} */ (e)?.message ?? e); }
    if (!small) return;
    if (source.data !== image) { small.close?.(); return; }   // it went to the card or was let go meanwhile
    source.data = small; image.close?.(); done++;
  }));
  return done;
}

/** An ImageData (what WebKit gives for a picture with transparency, @vrmxg/pictures) at this size: each pixel the mean of those it stands for, colours by how much of them is seen. */
export function halfOf(image, width, height) {
  const { data, width: w, height: h } = image, out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const x0 = Math.floor((x * w) / width), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / width)), y0 = Math.floor((y * h) / height), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / height));
    let r = 0, g = 0, b = 0, a = 0, n = 0, pr = 0, pg = 0, pb = 0;
    for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) { const i = (v * w + u) * 4, q = data[i + 3]; n++; a += q; r += data[i] * q; g += data[i + 1] * q; b += data[i + 2] * q; pr += data[i]; pg += data[i + 1]; pb += data[i + 2]; }
    const o = (y * width + x) * 4; out[o] = a ? r / a : pr / n; out[o + 1] = a ? g / a : pg / n; out[o + 2] = a ? b / a : pb / n; out[o + 3] = a / n;
  }
  return new ImageData(out, width, height);
}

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
