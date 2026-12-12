// A picture reader's reply → the outfit it gives. vrmx-core holds the question a reader is asked and what its reply
// makes (outfit READING_QUESTION, fromReading); this is the Item Designer's side of it, for a host that has a reader:
// VRMX Studio on the Mac asks one in its Gaea Item Creator and hands the reply here (docs/item/HOST.md, "A reading").
// The web has no reader of its own.
//
// The reply is what a host keeps, never the outfit made from it: what a reply gives changes as vrmx-core learns.
import { READING_QUESTION, fromReading, PRESETS, FAMILIES } from '@vrmxa-core/outfit/index.js';
import { OUTFIT_FORMAT, OUTFIT_VERSION } from './doc.js';

/** The question to ask a reader about a picture of one figure, as vrmx-core holds it. */
export const readingQuestion = () => READING_QUESTION;

const labelOf = (r) => r.name || PRESETS[r.preset]?.label || FAMILIES[r.family]?.label || r.family;
// a finding's words for a person: without the specification's section numbers
const plain = (message) => String(message).replace(/\s*\(VRMX-[A-Z] §[\d.]+\)/g, '');
// what the notes leave out: a length the reader is known to give wrongly, kept at the preset's (most tops), which a
// person need not be told; and what was set aside, which `aside` says with what it clashes with
const QUIET = new Set(['outfit.reading.length-kept', 'outfit.reading.set-aside']);

/**
 * What a reader's reply (its text, or its JSON) gives, with nothing opened:
 * `{ ok, garments, aside, notes, triggers, findings, file }` or, when no garment could be made, `{ ok: false, message,
 * … }` with the same lists.
 *   garments  what is made, in the reply's order: [{ name, family, preset, colour, pattern }]
 *   aside     what was read and cannot be worn with the rest: [{ name, said, with: [names] }] (never dropped silently)
 *   notes     what else a person should know, in words: what was not understood, or made as something else
 *   triggers  vrmx-core's READING_TRIGGERS raised;  findings  every finding as vrmx-core gives it
 *   file      the outfit file ({ format, version, name, garments: [recipe] }) under `name`
 * @param {string | object} reply
 * @param {{ name?: string }} [o]
 */
export function readReply(reply, { name = 'From a picture' } = {}) {
  const r = fromReading(reply);
  const garments = r.recipes.map((x) => ({ name: labelOf(x), family: x.family, preset: x.preset ?? null, colour: x.look?.colors?.base ?? null, pattern: x.look?.pattern?.type ?? 'none' }));
  const aside = (r.setAside || []).map((s) => ({ name: labelOf(s.recipe), said: s.said, with: s.with.map((k) => garments[k]?.name).filter(Boolean) }));
  const notes = [...new Set(r.findings.filter((f) => !QUIET.has(f.code)).map((f) => plain(f.message)))];
  const out = { garments, aside, notes, triggers: [...r.triggers], findings: r.findings.map((f) => ({ ...f })) };
  if (!r.recipes.length) {
    const why = r.triggers.includes('no-json') ? 'the reader\'s reply holds no list of garments' : 'no garment in the reply is one the designer makes';
    return { ok: false, message: why, ...out };
  }
  return { ok: true, ...out, file: { format: OUTFIT_FORMAT, version: OUTFIT_VERSION, name: String(name || 'From a picture'), garments: r.recipes } };
}

/**
 * Opens what a reply gives in `outfit` (createOutfit's) in place of the outfit there, as changed work: nothing keeps
 * it yet. It does not ask about the outfit it replaces (the host does). → readReply's answer without the file, or
 * `{ ok: false, message }` with the outfit untouched.
 * @param {{ state: any, commands: Record<string, Function> }} outfit
 * @param {string | object} reply
 * @param {{ name?: string }} [o]
 */
export function openReply(outfit, reply, o = {}) {
  const r = readReply(reply, o);
  if (!r.ok) return r;
  const { file, ...said } = r;
  try { outfit.commands.open(file); } catch (e) { return { ...said, ok: false, message: e?.message || String(e) }; }
  outfit.state.dirty = true;
  return said;
}
