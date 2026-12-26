// Who walks through a scene, or is seen in a picture of it: Spec and the other published figures in clothes, and characters from the Avatar Editor. Nothing here draws.
//   person = { id, name, kind: 'figure' | 'own', bytes, suit }: suit: her skeleton when she has no clothes on yet, and walks in the plain grey suit; bytes are a whole character (.vrmxa) whose finished look is in it, so that the engine knows as well what she holds and how her hand closes on it
//   figure(id, { walker, spec }), character(bytes, fileName, { spec }) → person
import { rigFromVrm } from '@vrmxa-core/anim/rig.js';
import { avatarIsCurrent, closetOf, redrawAvatar } from '@vrmxa-core/closet/index.js';
import { figureById, newEdits } from '@vrmxa-core/edit/index.js';
import { readBundle, setDocument, writeBundle } from '@vrmxa-core/vrmxa.js';
import { FIGURES } from '@/people.js';
import { isBare } from '@/stage/suit.js';

/** One of the published figures, dressed like Spec. walker: Spec, dressed (scripts/walker.mjs); spec: her file as it is published, which every look is drawn from */
export async function figure(/** @type {string} */ id, { walker, spec }) {
  const f = FIGURES.find((x) => x.id === id); if (!f) throw new Error(`There is no figure “${id}”.`);
  if (id === 'spec') return { ...f, kind: 'figure', bytes: await walker() };
  const b = await readBundle(await walker()); setDocument(b, 'edits', { ...newEdits(), body: { ...figureById(id).body } }); await redrawAvatar(b, { spec: await spec() });
  return { ...f, kind: 'figure', bytes: await writeBundle(b) };
}

/** A character's file. Where it is no character it says so, in words for the person. */
export async function character(/** @type {Uint8Array} */ bytes, /** @type {string} */ fileName, { spec }) {
  let b; try { b = await readBundle(bytes); } catch (e) { throw new Error(`${fileName} can’t be read as a character (.vrmxa): ${/** @type {any} */ (e)?.message || e}`); }
  const name = b.manifest.title || fileName.replace(/\.vrmxa$/i, ''), file = b.manifest.avatar?.file || 'avatar.vrm', drawn = b.entries.has(file) && (await avatarIsCurrent(b));
  const closet = closetOf(b), worn = closet.worn.items.map((/** @type {string} */ id) => closet.items.find((/** @type {any} */ x) => x.id === id)).filter(Boolean);
  if (!drawn) await redrawAvatar(b, { spec: await spec() });   // what she wears was changed since her look was drawn
  return { id: b.manifest.id, name, kind: 'own', bytes: drawn ? bytes : await writeBundle(b), suit: isBare(worn) ? rigFromVrm(b.entries.get(file)) : null };
}
