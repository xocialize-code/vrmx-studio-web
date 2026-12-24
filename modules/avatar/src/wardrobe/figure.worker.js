// Draws outfits off the page's own thread (./pictures.js figureInWorker): { spec } first, then { n, items } → { n, png } or { n, error }.
import { drawOutfit } from './figure.js';

let spec = null, last = Promise.resolve();
async function decode(bytes, type) {
  const im = await createImageBitmap(new Blob([bytes], { type })), { width, height } = im;
  const c = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  c.drawImage(im, 0, 0);
  im.close();
  return { width, height, data: c.getImageData(0, 0, width, height).data };
}
self.onmessage = ({ data }) => {
  if (data.spec) { spec = data.spec; return; }
  last = last.then(async () => {
    try { self.postMessage({ n: data.n, png: await drawOutfit(spec, data.items, { decode }) }); } catch (e) { self.postMessage({ n: data.n, error: e?.message || String(e) }); }
  });
};
