// One colour for the whole hair (phase 1 plan §5, decided): a hair item made again in another colour, as a new item
// whose origin names the one it came from. Plain functions on bytes, so the tests run them in Node.
//
// - A hair made in the hair designer carries its document: its groups' colours are moved by the Lab difference from the
//   hair's colour to the one chosen (the designer's recolour.js) and the item is made again by the designer's own
//   export, its springs and colliders as they were.
// - Any other hair has its colour textures (and its colour factors where it has none) moved by the same Lab difference,
//   as VRMX-A's `adjust` layer's `tone` moves a texture (vrmx-core layers/flatten.js `adjuster`), so the art keeps its
//   light and shade. Only PNG textures can be moved here; a hair with others is refused.
//
// The new item: a new id, the name with its colour, `origin.source` naming the hair it was made from and
// `origin.recolourOf` that hair's id (a writer's own key, VRMX-W §11), so a second recolour starts from the same hair
// and the accessories made with it stay worn.
import { readItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { parseGlb, buildGlb, bufferViewBytes } from '@vrmxa-core/glb.js';
import { decodePng, encodePng, isPng } from '@vrmxa-core/edit/png.js';
import { toLab, fromLab, adjuster } from '@vrmxa-core/layers/flatten.js';

export const DESIGNER_DOCUMENT = 'x-xocialize.hair-editor';

/** #rrggbb → [r, g, b] in 0 … 1; null for anything else. */
export function hexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}
export const rgbHex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055);

const hasDocument = (item) => !!item.manifest?.extensions?.[DESIGNER_DOCUMENT];
const hair = () => import('../../../hair/src/core/export.js');
const hairColours = () => import('../../../hair/src/core/recolour.js');

// the textures that colour a material: its base colour and MToon's shade
function colourTextures(json) {
  const out = [];
  for (const m of json.materials || []) {
    for (const t of [m.pbrMetallicRoughness?.baseColorTexture, m.extensions?.VRMC_materials_mtoon?.shadeMultiplyTexture]) {
      const src = t ? json.textures?.[t.index]?.source : null;
      if (src != null && !out.includes(src)) out.push(src);
    }
  }
  return out;
}

/** The colour a model is (#rrggbb): its colour textures' visible pixels averaged in Lab, else its base colour factors. */
export function modelColour(glb) {
  const { json, bin } = parseGlb(glb);
  const sum = [0, 0, 0];
  let n = 0;
  for (const src of colourTextures(json).slice(0, 1)) {
    const img = json.images?.[src];
    const bytes = img?.bufferView != null ? bufferViewBytes(json, bin, img.bufferView) : null;
    if (!bytes || !isPng(bytes)) continue;
    const { width, height, data } = decodePng(bytes);
    const step = Math.max(1, Math.floor((width * height) / 40000));
    for (let p = 0; p < width * height; p += step) {
      if (data[p * 4 + 3] < 128) continue;
      const lab = toLab(data[p * 4] / 255, data[p * 4 + 1] / 255, data[p * 4 + 2] / 255);
      sum[0] += lab[0]; sum[1] += lab[1]; sum[2] += lab[2]; n++;
    }
  }
  if (!n) {
    for (const m of json.materials || []) {
      const f = m.pbrMetallicRoughness?.baseColorFactor;
      if (!f) continue;
      const lab = toLab(srgb(f[0]), srgb(f[1]), srgb(f[2]));
      sum[0] += lab[0]; sum[1] += lab[1]; sum[2] += lab[2]; n++;
    }
  }
  return n ? rgbHex(fromLab(sum[0] / n, sum[1] / n, sum[2] / n)) : null;
}

/** The colour of a hair item (#rrggbb): its document's main colour when the designer made it, else its model's. */
export async function hairColour(bytes) {
  const item = await readItem(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  if (hasDocument(item)) {
    const r = await (await hair()).documentFromItem(bytes);
    if (r.ok) return (await hairColours()).hairColourOf(r.document);
  }
  return modelColour(item.entries.get(item.manifest.model?.file || 'model.glb'));
}

// a GLB with some of its images' bytes replaced: every buffer view written again, in order, 4-byte aligned
function withImages(json, bin, replaced) {
  const parts = [];
  let at = 0;
  json.bufferViews = (json.bufferViews || []).map((bv, i) => {
    const img = (json.images || []).findIndex((x) => x.bufferView === i);
    const bytes = replaced.get(img) || bufferViewBytes(json, bin, i);
    const pad = (4 - (at % 4)) % 4;
    if (pad) { parts.push(new Uint8Array(pad)); at += pad; }
    parts.push(bytes);
    const out = { ...bv, buffer: 0, byteOffset: at, byteLength: bytes.length };
    at += bytes.length;
    return out;
  });
  const next = new Uint8Array(at);
  let o = 0;
  for (const p of parts) { next.set(p, o); o += p.length; }
  if (json.buffers?.[0]) json.buffers = [{ ...json.buffers[0], byteLength: next.length }];
  return buildGlb(json, next);
}

/** A model moved from one colour to another by their Lab difference: its PNG colour textures, else its colour factors. */
export function tintModel(glb, from, to) {
  const { json, bin } = parseGlb(glb);
  const adjust = adjuster({ tone: { from: hexRgb(from), to: hexRgb(to) } });
  const replaced = new Map();
  for (const src of colourTextures(json)) {
    const img = json.images?.[src];
    const bytes = img?.bufferView != null ? bufferViewBytes(json, bin, img.bufferView) : null;
    if (!bytes || !isPng(bytes)) throw new Error('its textures are not PNG pictures, which this recolour can\'t change');
    const pic = decodePng(bytes);
    const d = pic.data;
    for (let p = 0; p < d.length; p += 4) {
      const [r, g, b] = adjust(d[p] / 255, d[p + 1] / 255, d[p + 2] / 255);
      d[p] = Math.round(r * 255); d[p + 1] = Math.round(g * 255); d[p + 2] = Math.round(b * 255);
    }
    replaced.set(src, encodePng(pic));
  }
  for (const m of json.materials || []) {
    const pbr = m.pbrMetallicRoughness;
    if (pbr && !pbr.baseColorTexture) {
      const f = pbr.baseColorFactor || [1, 1, 1, 1];
      const c = adjust(srgb(f[0]), srgb(f[1]), srgb(f[2]));
      pbr.baseColorFactor = [lin(c[0]), lin(c[1]), lin(c[2]), f[3] ?? 1];
    }
    const mt = m.extensions?.VRMC_materials_mtoon;
    if (mt?.shadeColorFactor && !mt.shadeMultiplyTexture) {
      const f = mt.shadeColorFactor, c = adjust(srgb(f[0]), srgb(f[1]), srgb(f[2]));
      mt.shadeColorFactor = [lin(c[0]), lin(c[1]), lin(c[2])];
    }
  }
  return withImages(json, bin, replaced);
}

const hasColliders = (glb) => {
  const sb = parseGlb(glb).json.extensions?.VRMC_springBone;
  return !!(sb?.colliders?.length || sb?.springs?.some((s) => s.colliderGroups?.length));
};

/**
 * A hair item in another colour, as a new item. → { bytes, id, name, from (the colour it had) }
 *   spec: Spec's bytes (the body the designer's export places hair on); baseId: the id `origin.recolourOf` names (the
 *   item's own by default); thumbnail(glb): draws the new item's picture (the hair designer's stage), or null to keep
 *   none; newId and now: for the tests.
 */
export async function recolourItem(bytes, hex, { spec, baseId = null, thumbnail = async () => null, newId = () => crypto.randomUUID(), now = () => new Date().toISOString() } = {}) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!hexRgb(hex)) throw new Error(`"${hex}" is not a colour`);
  const item = await readItem(u8);
  const m = item.manifest;
  const sourceId = m.id;
  const from = await hairColour(u8);
  if (!from) throw new Error(`"${m.name}" has no colour this recolour can read`);
  const name = `${m.origin?.recolourOf ? m.name.replace(/ \(#[0-9a-f]{6}\)$/i, '') : m.name} (${hex.toLowerCase()})`;
  const source = `${m.name}, recoloured`;
  let out;
  const pic = async (glb) => { try { return (await thumbnail(glb)) || null; } catch { return null; } };
  if (hasDocument(item)) {
    const h = await hair();
    const r = await h.documentFromItem(u8);
    if (!r.ok) throw new Error(r.message);
    const doc = (await hairColours()).recolourDocument(r.document, hex);
    const colliders = hasColliders(item.entries.get(m.model?.file || 'model.glb'));
    const shot = await pic(h.hairGlb(doc, { body: spec, colliders }).glb);
    out = await readItem((await h.hairItem(doc, { body: spec, name, meta: m.meta, colliders, thumbnail: shot, licences: r.licences, source })).bytes);
  } else {
    const file = m.model?.file || 'model.glb';
    const model = tintModel(item.entries.get(file), from, hex);
    out = item;
    out.entries.set(file, model);
    const shot = await pic(model);
    if (shot) { out.entries.set('thumbnail.png', shot); out.manifest.thumbnail = 'thumbnail.png'; } else { out.entries.delete('thumbnail.png'); out.manifest.thumbnail = null; }
    out.manifest.name = name;
    out.manifest.origin = { ...(m.origin || {}), source };
  }
  Object.assign(out.manifest, { id: newId(), revision: 1, created: now() });
  out.manifest.origin = { ...(out.manifest.origin || {}), recolourOf: baseId || sourceId };
  if (m.listing) out.manifest.listing = m.listing;
  return { bytes: await writeItem(out), id: out.manifest.id, name, from };
}
