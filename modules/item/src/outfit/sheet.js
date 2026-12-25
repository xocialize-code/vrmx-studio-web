// A garment's cloth as a sheet to paint on (vrmx-core outfit/placed.js; the look's `paint`): every part flat on one clear
// picture, lines and names round them and what is painted so far on them. Saved, painted in any picture editor
// that keeps a PNG clear, and opened again: only what lies on a part is taken.
//
//   sheetPixels(built, layout, paint, labels?) → { width, height, data }   the sheet's RGBA; `labels` draws the names (a browser)
//   sheetPng(built, layout, paint) → PNG bytes            (a browser: names are drawn with a canvas)
//   sheetParts(built, layout, paint, cloth) → { paint, guide }   the same as two PNGs, for an editor with layers: what is painted
//                                                          so far, and the lines and names, with the parts in the cloth's colour
//   readSheet(fileOrBytes) → { width, height, data }      a painted sheet's pixels
//   paintFrom(built, layout, pixels) → { part: { id, png, rect } }   what was painted, for the outfit's setPaint
import { clothScale, paintOf, pictureId, sheetMask, sheetNames, sheetOf, PAINT_MAX } from '@vrmxa-core/outfit/index.js';
import { decodePng, encodePng, isPng } from '@vrmxa-core/edit/png.js';
import { PICTURE_FILE_MAX } from './pictures.js';

export const layoutOf = (built) => sheetOf(built.parts, clothScale);
export const SHEET_SUFFIX = '-details.png';
const LINE = [120, 128, 140, 255];

/**
 * paint: { part: { tile, rect } } (what the bake is given), or null. labels: (names, size) → RGBA of the names' drawing.
 * lines: whether the parts have a line round them; cloth: '#rrggbb' to fill them with
 */
export function sheetPixels(built, layout, paint = null, labels = null, { lines = true, cloth = null } = {}) {
  const S = layout.size, mask = sheetMask(built.parts, layout), data = new Uint8ClampedArray(S * S * 4);
  if (cloth) { const n = parseInt(cloth.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255, 255]; for (let i = 0; i < S * S; i++) if (mask[i]) data.set(c, i * 4); }
  // what is painted so far, each part's in its place: the kept picture's own pixels, the nearest one
  layout.places.forEach((pl, k) => {
    const p = paint?.[pl.part];
    if (!p) return;
    const [u0, v0, u1, v1] = pl.rect, [a0, b0, a1, b1] = p.rect, L = p.tile.levels[0];
    for (let y = Math.max(0, Math.floor(pl.y)); y < Math.min(S, pl.y + pl.h); y++) for (let x = Math.max(0, Math.floor(pl.x)); x < Math.min(S, pl.x + pl.w); x++) {
      if (mask[y * S + x] !== k + 1) continue;
      const u = u0 + ((x + 0.5 - pl.x) / pl.w) * (u1 - u0), v = v0 + ((y + 0.5 - pl.y) / pl.h) * (v1 - v0), s = (u - a0) / (a1 - a0), t = (v - b0) / (b1 - b0);
      if (s < 0 || s >= 1 || t < 0 || t >= 1) continue;
      const o = (Math.floor(t * L.h) * L.w + Math.floor(s * L.w)) * 4, al = L.d[o + 3], d = (y * S + x) * 4;
      if (al <= 0) continue;
      for (let c = 0; c < 3; c++) data[d + c] = Math.round((L.d[o + c] / al) * 255);
      data[d + 3] = Math.round(al * 255);
    }
  });
  // a line round each part, two pixels wide and just outside it, so it is never taken for paint
  if (lines) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (mask[y * S + x]) continue;
    let by = false;
    for (let j = -2; j <= 2 && !by; j++) for (let i = -2; i <= 2 && !by; i++) if (i * i + j * j <= 5) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < S && yy < S && mask[yy * S + xx]) by = true; }
    if (by) data.set(LINE, (y * S + x) * 4);
  }
  if (labels) {
    const drawn = labels(sheetNames(built.parts, layout, built.landmarks || {}), S);
    for (let i = 0; i < S * S; i++) if (!mask[i] && drawn[4 * i + 3] > data[4 * i + 3]) for (let c = 0; c < 4; c++) data[4 * i + c] = drawn[4 * i + c];
  }
  return { width: S, height: S, data };
}

// the names over the parts, drawn with a canvas
function drawnNames(names, S) {
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : Object.assign(document.createElement('canvas'), { width: S, height: S });
  const ctx = /** @type {any} */ (canvas.getContext('2d', { willReadFrequently: true }));
  ctx.font = '600 26px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = 'rgb(120,128,140)';
  for (const n of names) { const w = ctx.measureText(n.text).width / 2 + 6; ctx.fillText(n.text, Math.min(S - w, Math.max(w, n.x)), Math.max(28, n.y - 12)); }
  return ctx.getImageData(0, 0, S, S).data;
}

export const sheetPng = (built, layout, paint) => encodePng(sheetPixels(built, layout, paint, drawnNames));
/** labels: as sheetPixels' (a browser draws the names; null leaves them out) */
export const sheetParts = (built, layout, paint, cloth, labels = drawnNames) => ({
  paint: encodePng(sheetPixels(built, layout, paint, null, { lines: false })), guide: encodePng(sheetPixels(built, layout, null, labels, { cloth })),
});

/** @param {Blob | Uint8Array | ArrayBuffer} file */
export async function readSheet(file) {
  const blob = file instanceof Blob ? file : new Blob([/** @type {any} */ (file)]);
  if (blob.size > PICTURE_FILE_MAX) throw new Error(`the sheet is ${Math.round(blob.size / 1048576)} MB; one of 40 MB or less is read`);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // (our own reader first: a canvas rounds the colours of what is half clear)
  if (isPng(bytes)) { try { return decodePng(bytes, { max: PAINT_MAX.source }); } catch { /* a kind of PNG it doesn't read: the browser may */ } }
  if (typeof createImageBitmap === 'undefined') throw new Error('that file is not a PNG this reads');
  let bitmap;
  try { bitmap = await createImageBitmap(blob); } catch { throw new Error('that file is not a picture this browser reads (a PNG is)'); }
  try {
    const { width, height } = bitmap;
    if (Math.max(width, height) > PAINT_MAX.source) throw new Error(`a painted sheet is ${PAINT_MAX.source} pixels a side at most (this one is ${width} × ${height})`);
    const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height });
    const ctx = /** @type {any} */ (canvas.getContext('2d', { willReadFrequently: true }));
    ctx.drawImage(bitmap, 0, 0);
    return { width, height, data: ctx.getImageData(0, 0, width, height).data };
  } finally { bitmap.close?.(); }
}

/** Whether a sheet was saved without its clear ground: one flat colour, black or white, all round the parts and over most of them. */
export function isFlattened(built, layout, { width: W, height: H, data }) {
  if (!data[3] || data[3] < 255) return false;
  const ground = [data[0], data[1], data[2]];
  if (!(ground.every((c) => c >= 250) || ground.every((c) => c <= 5))) return false;
  let out = 0, open = 0, on = 0, plain = 0;
  const mask = sheetMask(built.parts, { size: W, places: layout.places.map((p) => { const k = W / layout.size; return { ...p, x: p.x * k, y: p.y * k, w: p.w * k, h: p.h * k }; }) });
  for (let i = 0; i < W * H; i++) {
    const same = data[4 * i + 3] === 255 && [0, 1, 2].every((c) => Math.abs(data[4 * i + c] - ground[c]) <= 3);
    if (mask[i]) { on++; if (same) plain++; } else { out++; if (data[4 * i + 3] < 255) open++; }
  }
  return open < out * 0.01 && plain > on * 0.4;
}

export async function paintFrom(built, layout, pixels) {
  if (pixels.width === pixels.height && isFlattened(built, layout, pixels)) throw new Error('its clear ground is gone: save it as a PNG that keeps what is clear (not a JPEG)');
  const out = {};
  for (const [part, { png, rect }] of Object.entries(paintOf(built.parts, layout, pixels))) {
    if (png.length > PAINT_MAX.bytes) throw new Error(`what is painted on the ${part} is ${(png.length / 1e6).toFixed(1)} MB; ${PAINT_MAX.bytes / 1e6} MB is kept at most: fewer colours or less grain make it smaller`);
    out[part] = { id: await pictureId(png), png, rect };
  }
  return out;
}
