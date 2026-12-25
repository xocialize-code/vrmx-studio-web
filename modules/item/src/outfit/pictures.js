// The pictures an outfit's looks repeat as their pattern (vrmx-core outfit/picture.js; the recipe's `pattern.type:
// 'image'`, its `pattern.image` the picture's id).
//
// A picture is taken in once: the browser decodes what the person gave (a PNG, a JPEG, whatever it reads), and
// vrmx-core reduces it to at most 256 pixels a side and writes the PNG the outfit keeps. From then on those bytes are
// the picture: named by their hash, kept in the outfit file as base64 (`pictures`), given to the bake as a tile and
// written into the item beside its recipe. The stage, Node and the Mac app's page all paint from the same bytes.
//
// A picture put on one place of a garment (the look's `placed`) is kept larger, at 512 pixels a side at most, and a part's
// paint (./sheet.js) at 1024: they are there once.
//
//   keptPicture({ width, height, data }, max?) → { id, png }   RGBA pixels → the picture as kept (runs in Node too)
//   pictureFromFile(blobOrBytes, max?) → { id, png }     a picture file → the same (a browser only)
//   tileOf(key, png, large?) → the bake's tile for a kept picture, read once
//   lookHeld(look, held) → the look without the pictures that are not among `held` ({ id: … })
import { makePicture, pictureId, readPicture } from '@vrmxa-core/outfit/index.js';

/** A picture is drawn down to this many pixels on its longer side before vrmx-core reduces it to what is kept. */
export const PICTURE_TAKEN_MAX = 1024;
/** A picture file larger than this is not read. */
export const PICTURE_FILE_MAX = 40 * 1024 * 1024;

/** @param {{ width: number, height: number, data: ArrayLike<number> }} pixels RGBA, rows top to bottom
 * @param {number} [max] its longer side, at most (PICTURE_MAX) */
export async function keptPicture(pixels, max = undefined) {
  const png = makePicture(pixels, max ? { max } : {});
  return { id: await pictureId(png), png };
}

/**
 * A picture file as a person gives it → the picture as kept. Decoded by the browser, once.
 * @param {Blob | Uint8Array | ArrayBuffer} file
 * @param {number} [max]
 */
export async function pictureFromFile(file, max = undefined) {
  const blob = file instanceof Blob ? file : new Blob([file]);
  if (blob.size > PICTURE_FILE_MAX) throw new Error(`the picture is ${Math.round(blob.size / 1048576)} MB; one of 40 MB or less is read`);
  let bitmap;
  try { bitmap = await createImageBitmap(blob); } catch { throw new Error('that file is not a picture this browser reads (a PNG or a JPEG is)'); }
  try {
    const long = Math.max(bitmap.width, bitmap.height), k = long > PICTURE_TAKEN_MAX ? PICTURE_TAKEN_MAX / long : 1;
    const w = Math.max(1, Math.round(bitmap.width * k)), h = Math.max(1, Math.round(bitmap.height * k));
    const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = /** @type {any} */ (canvas.getContext('2d', { willReadFrequently: true }));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);
    return await keptPicture({ width: w, height: h, data: ctx.getImageData(0, 0, w, h).data }, max);
  } finally { bitmap.close?.(); }
}

const tiles = new Map();
/**
 * The bake's tile for a kept picture (vrmx-core readPicture), read once. `key`: what stands for the picture's bytes
 * (the outfit's base64 of them: an id alone would not, in a file whose id is not its picture's); `png`: () → the bytes.
 */
export function tileOf(key, png, large = false) {
  if (!tiles.has(key)) {
    // (a session's pictures are few: the oldest goes when there are many)
    if (tiles.size >= 24) tiles.delete(tiles.keys().next().value);
    tiles.set(key, readPicture(png(), { large }));
  }
  return tiles.get(key);
}

/** A look without what the outfit doesn't hold the picture of: its pattern, a picture put on it, a part's paint. */
export function lookHeld(look, held) {
  let out = look;
  if (look?.pattern?.type === 'image' && !held[look.pattern.image]) out = { ...out, pattern: { ...look.pattern, type: 'none' } };
  if (look?.placed?.some((p) => !held[p.image])) out = { ...out, placed: look.placed.filter((p) => held[p.image]) };
  if (look?.paint && Object.values(look.paint).some((p) => !held[p.image])) out = { ...out, paint: Object.fromEntries(Object.entries(look.paint).filter(([, p]) => held[p.image])) };
  return out;
}
