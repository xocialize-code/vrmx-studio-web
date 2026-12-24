// Finished things that a host has beside the clothes this page makes (docs/avatar/HOST.md): hats, glasses, bags. Two kinds.
// Those a person keeps in the host's Library are projects of the format below, each with its item, and are worn as they are;
// the ready-made ones stand on cards of their own, and the host makes one when somebody puts it on. Only the host can
// change what they look like, so Edit opens them there.
import { placeOf } from './catalog.js';

/** What the wardrobe calls the maker of these: `origin.wardrobe` of a ready-made one is "models:<its id>/<the cut's>". */
export const MODELS = 'models';
/** The format of a Library's project that holds a finished item: its files are the one .vrmxw and, if there is one, icon.png. */
export const FINISHED = 'vrmxw';
/** What is held is no clothing, and a hair is worn in the Hair panel. */
const notWorn = (m) => m.type === 'handR' || m.type === 'handL' || m.slot === 'hair';
/** Of these only one is worn at a time: another hat takes the place of the first. The format itself allows any number of accessories (VRMX-A §7.2). */
export const ALONE = Object.freeze(['hat', 'glasses', 'back']);

const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const vrmxw = () => import('@vrmxa-core/vrmxw.js');
async function itemIn(files) {
  const path = Object.keys(files).find((p) => /^[^/]+\.vrmxw$/i.test(p));
  if (!path) throw new Error('The project has no finished item.');
  return (await vrmxw()).readItem(fromBase64(files[path]));
}

/** A picture without the empty edges round what it shows, as large as the others on the cards. Where nothing can draw (the tests), it stays as it is. */
export async function trimmed(png, size = 224) {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return png;
  try {
    const im = await createImageBitmap(new Blob([png], { type: 'image/png' })), { width, height } = im;
    const c = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    c.drawImage(im, 0, 0);
    const d = c.getImageData(0, 0, width, height).data;
    let x0 = width, y0 = height, x1 = -1, y1 = -1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (d[4 * (y * width + x) + 3] > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < x0 || (x0 === 0 && y0 === 0 && x1 === width - 1 && y1 === height - 1)) { im.close(); return png; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, k = (0.88 * size) / Math.max(w, h), out = new OffscreenCanvas(size, size), o = out.getContext('2d');
    o.imageSmoothingQuality = 'high';
    // a pale rim: black glasses could hardly be seen on the dark cards, and on light ones it doesn't show
    o.shadowColor = 'rgba(255, 255, 255, 0.75)'; o.shadowBlur = 9;
    o.drawImage(im, x0, y0, w, h, (size - k * w) / 2, (size - k * h) / 2, k * w, k * h);
    im.close();
    return new Uint8Array(await (await out.convertToBlob({ type: 'image/png' })).arrayBuffer());
  } catch { return png; }
}
/** An item with its picture in it, unless it has one. */
async function pictured(it, png) {
  if (!png || it.entries.has('thumbnail.png')) return;
  it.entries.set('thumbnail.png', png);
  it.manifest.thumbnail = 'thumbnail.png';
}

/** What docs/MORE-MODULES.md calls `yours`, for the finished items in a host's Library. */
export const finished = {
  format: FINISHED,
  word: 'Finished',
  async read(files) {
    const { manifest: m } = await itemIn(files);
    // the print is the model's own: whatever else a save changes, she wears the same thing
    return { name: null, garments: notWorn(m) ? [] : [{ id: 'item', name: m.name, type: m.type, made: (m.files || []).map((f) => `${f.path}:${f.sha256}`).join() || `${m.id}:${m.revision}` }] };
  },
  /** over: { id, revision } of the closet's item that an older version of the project became: this takes its place. */
  async make(files, { over = null } = {}) {
    const it = await itemIn(files);
    it.manifest.id = over?.id ?? crypto.randomUUID();
    it.manifest.revision = (over?.revision ?? 0) + 1;
    await pictured(it, await this.picture(files));
    return { items: [await (await vrmxw()).writeItem(it)] };
  },
  picture: async (files) => (files['icon.png'] ? trimmed(fromBase64(files['icon.png'])) : null),
  madeOf: async () => null,
  /** An older version that is worn is replaced, not joined. */
  replaces: true,
};

const keyOf = (id, cut) => `${MODELS}:${id}/${cut}`;
/** The host's id and the cut's of a ready-made one's key, or null. */
export function modelOfKey(key) {
  const m = new RegExp(`^${MODELS}:([^/]+)/(.+)$`).exec(key || '');
  return m && { ready: m[1], cut: m[2] };
}

/**
 * The wardrobe with a host's finished things. wardrobe: browser.js's; ready: what the host's readyClothes() answered, or null;
 * makeReady({ id, cut }) → { file: base64 } or { failed }; address: a picture's bytes → its address on the page
 */
export async function withModels(wardrobe, ready, makeReady, address = (png) => URL.createObjectURL(new Blob([png], { type: 'image/png' }))) {
  const cards = [...wardrobe.cards], pictures = new Map(), word = ready?.word || '';
  for (const c of ready?.cards || []) {
    if (!c?.id || !c.cuts?.length || cards.some((x) => x.id === `${MODELS}-${c.id}`)) continue;
    const cuts = await Promise.all(c.cuts.map(async (k) => {
      const png = k.picture || c.picture, bytes = png ? await trimmed(fromBase64(png)) : null, key = keyOf(c.id, k.id);
      if (bytes) pictures.set(key, bytes);
      return { id: `${c.id}/${k.id}`, key, name: k.name, module: MODELS, picture: bytes && address(bytes), flat: false };
    }));
    const place = placeOf(c.type), last = cards.findLastIndex((x) => x.place === place);
    cards.splice(last + 1, 0, { id: `${MODELS}-${c.id}`, name: c.name, place, word, words: `${word} ${c.words || ''}`, cuts, chosen: cuts[0].key });
  }
  async function make(id, { name }) {
    const of = modelOfKey(`${MODELS}:${id}`), r = await makeReady({ id: of.ready, cut: of.cut });
    if (!r?.file) throw new Error(r?.failed || `The ${name} couldn’t be made.`);
    const { readItem, writeItem } = await vrmxw(), it = await readItem(fromBase64(r.file)), key = `${MODELS}:${id}`;
    Object.assign(it.manifest, { id: crypto.randomUUID(), revision: 1, name, origin: { ...it.manifest.origin, wardrobe: key } });
    await pictured(it, pictures.get(key));
    return { items: [await writeItem(it)] };
  }
  return { ...wardrobe, cards, more: { ...wardrobe.more, [MODELS]: { module: MODELS, cuts: [], make, yours: finished } } };
}

/** What the host's own designer opens for a closet item: { format, id } of a project, { ready, cut }, or null. */
export function openedByHost(origin, projects) {
  const id = origin?.library?.project;
  if (id) return projects.some((p) => p.module === MODELS && p.id === id) ? { format: FINISHED, id } : null;
  return modelOfKey(origin?.wardrobe);
}
