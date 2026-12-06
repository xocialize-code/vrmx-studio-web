// The accessories as an item of their own (PRD H2-14): a pinned accessory item (VRMX-W §5.4, slot accessory, following
// the head), separate from the hair item, so a character can wear them with any hair. They stay in the hair's
// document too, so the hair item opened again brings them back to edit.
import { headOf } from '@hair-locks';
import { createItem, writeItem } from '@vrmxa-core/vrmxw.js';
import { parseGlb, BinWriter, buildGlb } from '@vrmxa-core/glb.js';
import { accessoryMeshes, writeAccessoryGlb, ACCESSORY_TYPE } from './accessory.js';
import { lockFrame } from './accessoryFollow.js';
import { sampleCurves } from './wall.js';
import { TOOL } from './export.js';
import { CREDIT_TEXT, CREDIT_URL } from '../credit.js';

/** Whether an accessory goes in the accessory item: it follows the head (one that follows a lock goes in the hair item). */
export function headOnly(doc, samples = sampleCurves(doc)) {
  return (a) => !lockFrame(doc, a, samples);
}

/**
 * The accessories' GLB (those that follow the head), placed by `body` (a VRM's glTF JSON or bytes; without one, the head bone at the origin).
 * @param {any} doc
 * @param {{ body?: any }} [o]
 */
export function accessoryGlb(doc, { body } = {}) {
  const json = body ? (body instanceof Uint8Array || body instanceof ArrayBuffer ? parseGlb(new Uint8Array(body)).json : body) : null;
  return writeAccessoryGlb(accessoryMeshes(doc, { only: headOnly(doc) }), { BinWriter, buildGlb }, { ...(json ? headOf(json) : {}), generator: TOOL });
}

/**
 * The accessories as a .vrmxw item. → { bytes, item } (meta: { authors, licenseUrl }, as the hair item's)
 * @param {any} doc
 *   withHair: the id of the hair item made with them (VRMX-W §11 `origin.withHair`, W36): a closet wears and changes them
 *   with that hair. previous: the manifest of the item this replaces ({ id, revision, created }), as the hair item's.
 * @param {{ body?: any, meta?: any, name?: string, thumbnail?: Uint8Array | null, withHair?: string | null, previous?: any }} [o]
 */
export async function accessoryItem(doc, { body, meta, name = 'Hair accessories', thumbnail = null, withHair = null, previous = null } = {}) {
  if (!meta?.authors?.length || !meta.licenseUrl) throw new Error('an item needs its authors and a licence');
  const samples = sampleCurves(doc);
  if (!(doc.accessories || []).some(headOnly(doc, samples))) throw new Error('no accessory follows the head: those on locks go out with the hair item');
  const glb = accessoryGlb(doc, { body });
  const item = await createItem({
    model: glb, name, type: ACCESSORY_TYPE, slot: 'accessory', kind: 'pin', attach: 'head', rig: { humanBones: { head: 0 } }, meta,
    ...(thumbnail ? { thumbnail } : {}),
    ...(previous?.id ? { id: previous.id, revision: (previous.revision || 1) + 1, created: previous.created } : {}),
    generator: TOOL,
    origin: { made: 'authored', tool: TOOL, credit: `${CREDIT_TEXT} (${CREDIT_URL})`, ...(withHair ? { withHair } : {}) },
  });
  return { bytes: await writeItem(item), item };
}
