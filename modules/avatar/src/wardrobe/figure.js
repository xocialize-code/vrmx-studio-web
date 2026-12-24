// An outfit's picture: the whole of Spec wearing it, drawn by vrmx-core on the processor (character/thumbnail.js). For the
// worker that draws a person's own outfits (./figure.worker.js) and the script that draws the ready-made ones.
import { createBundle } from '@vrmxa-core/vrmxa.js';
import { addItem, putOn } from '@vrmxa-core/closet/ops.js';
import { drawAvatar } from '@vrmxa-core/closet/avatar.js';
import { drawFigure } from '@vrmxa-core/character/thumbnail.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { FLAT, TALL } from './views.js';

/** Whether she is dressed above and below; else the outfit is drawn as plain shapes on a plain figure. */
const dressed = (types) => types.some((t) => /^(top|coat|dress)$/.test(t)) && types.some((t) => /^(skirt|pants|shorts|dress)$/.test(t));

/**
 * spec: Spec's model; items: the .vrmxw, from the skin outwards. decode(bytes, mime) → { width, height, data } or null: a
 * picture that vrmx-core doesn't read itself. → PNG bytes
 */
export async function drawOutfit(spec, items, { decode = null } = {}) {
  const b = createBundle({ avatar: spec }), types = [];
  for (const bytes of items) { const { id, entry } = await addItem(b, bytes); await putOn(b, id); types.push(entry.type); }
  const { bytes } = await drawAvatar(b, { spec });
  const images = {};
  if (decode) {
    const { json, bin } = parseGlb(bytes);
    for (const [i, im] of (json.images || []).entries()) {
      if (im.mimeType === 'image/png' || im.bufferView == null) continue;
      const v = json.bufferViews[im.bufferView], at = v.byteOffset || 0, d = await decode(bin.subarray(at, at + v.byteLength), im.mimeType).catch(() => null);
      if (d) images[i] = d;
    }
  }
  return drawFigure(bytes, { ...TALL, images, ...(dressed(types) ? {} : { body: [0.8, 0.8, 0.82], items: [...FLAT] }) });
}
