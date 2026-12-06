// Export: a document to a VRM hair item (plan §7; phase 5), and an item back to its document.
//
//   rig (rig.js) → GLB (hair-locks' writeHairGlb, placed by the body's head bone at rest) → .vrmxw (vrmxa-core's item
//   writer), with the editor's document stored inside so the item can be opened and edited again.
import { writeHairGlb, headOf } from '@hair-locks';
import { createItem, writeItem, readItem } from '@vrmxa-core/vrmxw.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { rigDocument } from './rig.js';
import { fitColliders, hitRoom } from './colliders.js';
import { serializeDocument, parseDocument } from './document.js';
import { EDITOR_VERSION } from './version.js';
import { lookForItem, lookOf } from './look.js';
import { APP_NAME, CREDIT_TEXT, CREDIT_URL } from '../credit.js';

// PROVISIONAL, not yet settled: where the editor's document lives in an item. A vendor extension of its own for now
// (hair-locks' documents use x-xocialize.hair-locks).
export const DOCUMENT_EXTENSION = 'x-xocialize.hair-editor';
export const DOCUMENT_FILE = 'document.json';
// PROVISIONAL, not yet settled: the credit travels in the item's origin, beside the tool that made it.
export const TOOL = `${APP_NAME} ${EDITOR_VERSION}`;

/** The licences offered when exporting (a VRMXW item names its authors and a licence URL). */
export const LICENCES = [
  { name: 'VRM Public License 1.0', url: 'https://vrm.dev/licenses/1.0/' },
  { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { name: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' },
];

/**
 * The finished hair as a GLB hair item, placed by `body` (a VRM's glTF JSON, or its bytes). → { glb, hair }
 * @param {any} doc
 * @param {{ body?: any, settings?: any, name?: string, colliders?: boolean, headBox?: any }} [o]
 */
export function hairGlb(doc, { body, settings, name = 'Hair', colliders = true, headBox } = {}) {
  // edge lines (B24): a hem along the open sheets' free edges, for the outline to line
  const hair = rigDocument(doc, { settings, hem: !!lookOf(doc)?.edgeLines, accessories: true });
  if (!hair.groups.some((g) => g.mesh.vertexCount)) throw new RangeError('there is no hair to export: wall some curves first');
  const json = body ? (body instanceof Uint8Array || body instanceof ArrayBuffer ? parseGlb(new Uint8Array(body)).json : body) : null;
  // spring colliders fitted to the body (PRD 2.0 H2-12): on its head, neck, upper chest and upper arms
  const fitted = colliders && json ? fitColliders(json, headBox ? { headBox } : {}) : [];
  // no joint starting inside them: each joint's hit radius kept to its room at rest, arms out and relaxed
  const head = json ? headOf(json) : {};
  if (fitted.length) hitRoom(hair.rig, fitted, head);
  // the highlight and rim (B12), when the hairstyle has a look; without one the item is as before
  const glb = writeHairGlb(hair, { ...head, name, generator: TOOL, colliders: fitted, look: lookForItem(doc) });
  return { glb, hair, colliders: fitted };
}

/**
 * The models that generated the hair, as the item core's `madeWith` (shared/ITEM.md §8): one entry per licence record a
 * design took from a generated hair (project.js licenceOf: HairDeck's carries Meta's DINOv3 terms and the "Built with
 * DINOv3" attribution, which must be shown wherever the hair is credited). Never a local path. → [] without any
 * @param {any[]} [licences]
 * @param {{ seed?: number | null, input?: string | null }} [o]
 */
export function madeWithOf(licences = [], { seed = null, input = null } = {}) {
  const out = [];
  for (const l of licences || []) {
    if (!l?.model && !l?.licence && !l?.attribution) continue;
    const license = Object.fromEntries(Object.entries({ spdx: l.licence, attribution: l.attribution, notice: l.notice }).filter(([, v]) => v));
    const entry = { model: l.model || l.generator || 'unknown', ...(l.generator ? { version: l.generator } : {}), license, seed: l.seed ?? seed, prompt: null, input: l.input ?? input };
    if (!out.some((x) => JSON.stringify(x) === JSON.stringify(entry))) out.push(entry);
  }
  return out;
}

/** An item's `madeWith` back as the design's licence records (madeWithOf's other way), so an edited item keeps them. */
export function licencesOfMadeWith(madeWith) {
  if (!Array.isArray(madeWith)) return [];
  return madeWith.filter((m) => m?.model).map((m) => Object.fromEntries(Object.entries({
    model: m.model, generator: m.version, licence: m.license?.spdx, attribution: m.license?.attribution, notice: m.license?.notice, seed: m.seed ?? undefined, input: m.input ?? undefined,
  }).filter(([, v]) => v != null && v !== '')));
}

/**
 * The hair as a .vrmxw item. → { bytes, item, hair }
 *   meta: { authors: [names], licenseUrl } (required by VRMXW §11), name: the item's name.
 *   previous: the manifest of the item this replaces ({ id, revision, created }): the same item, its next revision.
 *   thumbnail: PNG bytes, the item's picture for closet lists (VRMXW: `thumbnail.png`); the viewport makes one.
 *   licences: the design's licence records (a generated hair's), written as the item's `madeWith` (madeWithOf).
 *   source: what it was made from, as the item core's `origin.source` (an edited preset names the preset).
 * @param {any} doc
 * @param {{ body?: any, meta?: any, name?: string, settings?: any, previous?: any, colliders?: boolean, headBox?: any, thumbnail?: Uint8Array | null, licences?: any[], source?: string | null }} [o]
 */
export async function hairItem(doc, { body, meta, name = 'Hair', settings, previous = null, colliders = true, headBox, thumbnail = /** @type {Uint8Array | null} */ (null), licences = [], source = null } = {}) {
  if (!meta?.authors?.length || !meta.licenseUrl) throw new Error('an item needs its authors and a licence');
  const { glb, hair } = hairGlb(doc, { body, settings, name, colliders, headBox });
  const item = await createItem({
    model: glb, name, type: 'hair', rig: { humanBones: glb.humanBones || { head: 0 } }, meta,
    ...(thumbnail ? { thumbnail } : {}),
    ...(previous?.id ? { id: previous.id, revision: (previous.revision || 1) + 1, created: previous.created } : {}),
    generator: TOOL,
    origin: { made: 'authored', tool: TOOL, credit: `${CREDIT_TEXT} (${CREDIT_URL})`, ...(source ? { source } : {}) },
    extensions: {
      [DOCUMENT_EXTENSION]: {
        data: { format: 'vrmxa-hair-editor', version: 1, editor: EDITOR_VERSION, file: DOCUMENT_FILE },
        files: { [DOCUMENT_FILE]: new TextEncoder().encode(serializeDocument(doc)) },
      },
    },
  });
  const madeWith = madeWithOf(licences);
  if (madeWith.length) item.manifest.madeWith = madeWith;
  return { bytes: await writeItem(item), item, hair };
}

/** The editor's document inside an item (.vrmxw bytes). → { ok, document } or { ok: false, message } */
export async function documentFromItem(bytes) {
  let item;
  try { item = await readItem(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)); } catch (e) { return { ok: false, message: `Not a hair item: ${e.message}` }; }
  const ext = item.manifest?.extensions?.[DOCUMENT_EXTENSION];
  const file = item.entries?.get(`extensions/${DOCUMENT_EXTENSION}/${ext?.file || DOCUMENT_FILE}`);
  if (!ext || !file) return { ok: false, message: 'This item was not made with the hair editor: it holds no editor document' };
  const parsed = parseDocument(new TextDecoder().decode(file));
  if (!parsed.ok) return { ok: false, message: `The document inside the item is broken: ${parsed.errors?.[0]?.message || 'unreadable'}` };
  const m = item.manifest;
  // the item it came from, so the next export is the same item at its next revision (hairItem's `previous`)
  return { ok: true, document: parsed.document, item: { id: m.id, revision: m.revision ?? 1, created: m.created, name: m.name, meta: m.meta }, licences: licencesOfMadeWith(m.madeWith) };
}
