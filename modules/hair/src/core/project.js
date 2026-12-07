// A hair project (gap plan A2, §3): everything a session holds, in the Library's layout, so the web saves it as one ZIP
// and the Mac app keeps the same files as a folder, `Library/Hair/<Name>/`:
//
//   hair.json            what is in the folder: name, id, dates, licence records, which files are which, the placement
//   Design/hairstyle.json  the editor's document
//   Design/generated.glb   the hair as Gaea made it, untouched (keeps HairDeck's licence record)
//   Design/edited.glb      that hair with its vertex edits (the fit's lengths, Fit to scalp, the brushes), not yet placed:
//                          hair.json's `generated.placement` says where it sits (Export GLB bakes it in)
//   References/<side>.<ext>  the reference pictures (ours; never inside an item)
//                          and hair.json's `sketches`: strokes drawn over them to plan the hairstyle (H2-31)
//   icon.png             the working project's icon: the hair alone, drawn as an item's picture is, so a list of
//                          projects (the Avatar Editor's Hair panel; later the Mac Library) shows it without opening
//                          the project. hair.json's `icon.of` is the fingerprint of the hairstyle it was drawn from
//                          (iconOf), so a stale icon can be told. Optional: an older project has none
//   Output/<Name>.vrmxw    the last hair item exported
//   Output/thumbnail.png   its picture (the same as the item's own thumbnail.png)
//
// `hair.json` follows the Eye Designer's `eyes.json` (vrmx-studio, EyeLibrary.swift): sorted keys, ISO 8601 dates without
// fractions (what Swift's .iso8601 reads), the id an upper-case UUID. A design is known by its id, not its folder's name.
// Pure: no DOM, so the checks run it in Node.
import { writeZip, readZip } from '../../../../../vrmx-core/src/zip.js';
import { readSketches, writeSketches } from './sketch.js';

export const PROJECT_FORMAT = 'vrmx-studio-hair-design';
export const PROJECT_VERSION = 1;
export const MANIFEST = 'hair.json';
const SIDES = ['front', 'back', 'left', 'right'];
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const TYPE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const enc = new TextEncoder(), dec = new TextDecoder();

/** Now, as hair.json writes dates: ISO 8601, whole seconds. */
export const stamp = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, 'Z');
/** Add a licence record unless the same one is there. → the new list */
export function withLicence(list, record) {
  const key = JSON.stringify(record);
  return list.some((r) => JSON.stringify(r) === key) ? list : [...list, record];
}
/** A new design's id. */
export const newId = () => (globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16))).toUpperCase();

/** The project icon's file, beside hair.json (every designer's library folder keeps its icon so). */
export const ICON = 'icon.png';
/**
 * The fingerprint an icon records: of the hairstyle document's text (FNV-1a, 32 bits, as 8 hex digits). Pure and
 * synchronous, so a reader can tell a stale icon by hashing Design/hairstyle.json. → string
 */
export function iconOf(text) {
  let h = 0x811c9dc5;
  const b = enc.encode(String(text ?? ''));
  for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** A design's name as a folder's: no slashes or colons, no leading dot, trimmed (EyeLibrary.folderName). */
export function folderName(name) {
  let plain = String(name ?? '').trim().replace(/[/\\]/g, '-').replace(/:/g, '-');
  while (plain.startsWith('.')) plain = plain.slice(1);
  return plain || 'Hair Design';
}

const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' && !(v instanceof Uint8Array)
  ? Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, sortKeys(v[k])])) : v);

/**
 * The project as its files, path → bytes (paths inside the design's folder), hair.json first.
 * p: {
 *   id, name, created, modified (ISO strings; filled in when missing),
 *   document: string (the hairstyle document's text) | null,
 *   generated: { bytes, name, edited: Uint8Array | null, placement, look, warp: [{ mesh, delta: Float32Array }] } | null,
 *   licences: [licenceOf records]: every generated hair this design took from, kept when it's closed or replaced,
 *   references: { [side]: { bytes, type, name, opacity, scale, lift, visible } }, onlyOwnView,
 *   sketches: [{ id, side, colour, width, points }] (H2-31, core/sketch.js), sketchOwnView,
 *   output: { bytes, thumbnail?: PNG bytes } | null,
 *   icon: { png: PNG bytes, of: iconOf(the document it was drawn from) } | null,
 * }
 * → { manifest, files: Map(path → Uint8Array) }
 */
export function projectFiles(p) {
  const files = new Map();
  const name = String(p.name || '').trim() || 'Hair';
  const m = {
    format: PROJECT_FORMAT, version: PROJECT_VERSION,
    id: p.id || newId(), name,
    created: p.created || stamp(), modified: p.modified || stamp(),
    editor: 'VRMXA Hair Editor 2.0 (web)',
  };
  const later = [];
  if (p.document != null) { m.hairstyle = 'Design/hairstyle.json'; later.push([m.hairstyle, enc.encode(p.document)]); }
  const g = p.generated;
  if (g?.bytes) {
    m.generated = { file: 'Design/generated.glb', name: g.name || 'generated.glb' };
    later.push([m.generated.file, g.bytes]);
    if (g.edited) { m.generated.edited = 'Design/edited.glb'; later.push([m.generated.edited, g.edited]); }
    if (g.placement) m.generated.placement = g.placement;
    if (g.look) m.generated.look = g.look;
    // Fit to head's reshaping, per mesh, so it can still be taken out after the project is opened again
    if (g.warp?.length) m.generated.warp = g.warp.map((w) => ({ mesh: w.mesh, file: `Design/warp-${w.mesh}.bin` }));
    for (const w of g.warp || []) later.push([`Design/warp-${w.mesh}.bin`, new Uint8Array(w.delta.buffer, w.delta.byteOffset, w.delta.byteLength)]);
  }
  // the items this project last made for a character (the Avatar's round trip): { hair, accessories } manifests
  // ({ id, revision, created }) and the meta they carried, so the next is the same item at its next revision
  if (p.item?.hair?.id || p.item?.source) m.item = p.item;
  const lic = p.licences || [];
  if (lic.length) m.licences = lic;
  if (lic.length || p.madeFromGenerated) m.madeFrom = 'generated';
  const refs = {};
  for (const side of SIDES) {
    const r = p.references?.[side];
    if (!r?.bytes) continue;
    const ext = EXT[r.type] || (/\.(\w+)$/.exec(r.name || '')?.[1] || 'png').toLowerCase();
    const file = `References/${side}.${ext}`;
    refs[side] = { file, name: r.name || '', opacity: r.opacity ?? 0.6, scale: r.scale ?? 1, lift: r.lift ?? 0, visible: r.visible !== false };
    later.push([file, r.bytes]);
  }
  if (Object.keys(refs).length) m.references = { ...refs, onlyOwnView: p.onlyOwnView !== false };
  // the sketches (H2-31): a plan of the hairstyle drawn over the pictures, kept in the manifest itself (they are small)
  if (p.sketches?.length) m.sketches = { ownView: p.sketchOwnView !== false, strokes: writeSketches(p.sketches) };
  if (p.icon?.png) { m.icon = { file: ICON, of: String(p.icon.of || '') }; later.push([ICON, p.icon.png]); }
  if (p.output?.bytes) {
    m.output = { item: `Output/${folderName(name)}.vrmxw` };
    later.push([m.output.item, p.output.bytes]);
    if (p.output.thumbnail) { m.output.thumbnail = 'Output/thumbnail.png'; later.push([m.output.thumbnail, p.output.thumbnail]); }
  }
  const manifest = sortKeys(m);
  files.set(MANIFEST, enc.encode(JSON.stringify(manifest, null, 2) + '\n'));
  for (const [k, v] of later) files.set(k, v);
  return { manifest, files };
}

/** The licence record of a generated hair (`name`: its file's name), from describeGlb's `info`. */
export function licenceOf(info, name = '') {
  return sortKeys({
    source: name || undefined, copyright: info.copyright || undefined, licence: info.licence || undefined,
    attribution: info.attribution || undefined, notice: info.notice || undefined, model: info.model || undefined,
    generator: info.generator || undefined, aiGenerated: info.aiGenerated || undefined,
  });
}

/** The project as one ZIP, everything inside `<folder name>/`. `store`: no deflate (quicker, bigger). → Uint8Array */
export function writeProject(p, { store = false } = {}) {
  const { manifest, files } = projectFiles(p);
  const root = folderName(manifest.name);
  return writeZip([...files].map(([k, data]) => ({ name: `${root}/${k}`, data, store: store || undefined })));
}

/**
 * Read a project ZIP (hair.json at its root, or in one folder). Never throws.
 * → { ok: true, project (projectFiles' shape, with bytes), manifest } | { ok: false, message }
 */
export function readProject(bytes) {
  let entries;
  try { entries = readZip(bytes); } catch (e) { return { ok: false, message: `That file isn't a readable ZIP: ${e?.message || e}` }; }
  const manifests = entries.filter((e) => e.name === MANIFEST || /^[^/]+\/hair\.json$/.test(e.name));
  if (manifests.length !== 1) return { ok: false, message: manifests.length ? 'That ZIP holds more than one hair project' : 'That ZIP isn\'t a hair project: it has no hair.json' };
  const root = manifests[0].name.slice(0, -MANIFEST.length);
  const byPath = new Map(entries.filter((e) => e.name.startsWith(root) && !e.name.endsWith('/')).map((e) => [e.name.slice(root.length), e.data]));
  return projectFromFiles(byPath);
}

/** The same, from files already apart (path → bytes, inside the design's folder), as a folder gives them. */
export function projectFromFiles(byPath) {
  let m;
  try { m = JSON.parse(dec.decode(byPath.get(MANIFEST))); } catch { return { ok: false, message: 'hair.json isn\'t readable JSON' }; }
  if (m?.format !== PROJECT_FORMAT) return { ok: false, message: 'hair.json isn\'t a hair design' };
  if (!(m.version <= PROJECT_VERSION)) return { ok: false, message: `This hair project is version ${m.version}; this editor reads up to ${PROJECT_VERSION}` };
  const need = (path) => { const b = path ? byPath.get(path) : null; if (path && !b) throw new Error(`${path} is missing`); return b || null; };
  try {
    const p = { id: m.id, name: m.name, created: m.created, modified: m.modified, licences: m.licences || [], madeFromGenerated: m.madeFrom === 'generated', item: m.item?.hair?.id || m.item?.source ? m.item : null };
    p.document = m.hairstyle ? dec.decode(need(m.hairstyle)) : null;
    if (m.generated?.file) {
      const g = m.generated;
      p.generated = { bytes: need(g.file), name: g.name, edited: need(g.edited), placement: g.placement || null, look: g.look || null, warp: [] };
      for (const w of g.warp || []) {
        const b = need(w.file);
        p.generated.warp.push({ mesh: w.mesh, delta: new Float32Array(b.slice().buffer) });
      }
    } else p.generated = null;
    p.references = {};
    for (const side of SIDES) {
      const r = m.references?.[side];
      if (!r?.file) continue;
      p.references[side] = { bytes: need(r.file), type: TYPE[/\.(\w+)$/.exec(r.file)?.[1]?.toLowerCase()] || 'image/png', name: r.name || '', opacity: r.opacity, scale: r.scale, lift: r.lift, visible: r.visible };
    }
    p.onlyOwnView = m.references?.onlyOwnView !== false;
    p.sketches = readSketches(m.sketches?.strokes);
    p.sketchOwnView = m.sketches?.ownView !== false;
    // the icon is a convenience: a missing or unreadable one is no icon, never a broken project
    p.icon = m.icon?.file && byPath.get(m.icon.file) ? { png: byPath.get(m.icon.file), of: String(m.icon.of || '') } : null;
    p.output = m.output?.item ? { bytes: need(m.output.item), name: m.output.item.split('/').pop(), thumbnail: need(m.output.thumbnail) } : null;
    return { ok: true, project: p, manifest: m };
  } catch (e) { return { ok: false, message: `The hair project is incomplete: ${e?.message || e}` }; }
}
