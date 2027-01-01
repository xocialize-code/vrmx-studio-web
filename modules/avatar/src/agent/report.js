// The open character in words (agent.js), as its panels show it.
import { listed, said } from '@/words.js';
import { BODY_SLIDERS, FACE_SHAPES } from '@vrmxa-core/edit/index.js';
import { STATES } from '../states/show.js';
import { BLUSH, BODY_GROUPS, BODY_PRESETS, FACE_GROUPS, HEAD_PICKS, IRIS_SIZE, isMouthShape, offeredPresets, presetOf, toHex, valueOf } from '../character/look.js';
import { COLORS, FITS, wardrobeOf, wornNow } from './steps.js';

/** What `avatar_read` can tell more of. */
export const PARTS = ['body', 'face', 'mouth', 'eyes', 'hair', 'clothes', 'wardrobe', 'expressions'];
const changed = (/** @type {Record<string, any>} */ of, /** @type {Record<string, any>} */ known) => Object.entries(of ?? {}).filter(([k, v]) => k in known && typeof v === 'number' && Math.abs(v - (known[k].def ?? 0)) > 1e-4).map(([k, v]) => `${k} ${said(v, 2)}`);
const NEEDS = [['chest', ['tops', 'onepiece', 'outer'], ['innerTop', 'innerSuit']], ['hips', ['bottoms', 'onepiece'], ['innerBottom', 'innerSuit']]];
/** Where she wears nothing yet: of ['chest', 'hips']. */
export const bare = (/** @type {any} */ ch) => { const on = wornNow(ch); return NEEDS.filter(([, slots, types]) => !on.some((/** @type {any} */ c) => slots.includes(c.slot) || types.includes(c.type))).map(([name]) => /** @type {string} */ (name)); };
export const bareSaid = (/** @type {string[]} */ where) => (where.length === 2 ? 'She wears nothing on her body yet' : where[0] === 'chest' ? 'She wears nothing on her upper body yet' : 'She wears nothing below the waist yet');
const eyeSaid = (/** @type {any} */ e) => (e ? `“${e.name}”${e.colour ? ` in ${toHex(e.colour)}` : ''}${e.overlay != null && e.overlay < 1 ? `, shading ${e.overlay}` : ''}${e.highlight != null && e.highlight < 1 ? `, highlight ${e.highlight}` : ''}` : 'Spec’s own');
function eyesSaid(/** @type {any} */ eyes) { if (eyes.kind === 'spec') return 'Spec’s own'; if (eyes.kind === 'own') return 'art of the character’s own'; const l = eyeSaid(eyes.left), r = eyeSaid(eyes.right); return l === r ? l : `left ${l}, right ${r}`; }
const figure = (/** @type {any} */ edits) => { const p = BODY_PRESETS.find((x) => x.id === presetOf(edits?.body)); return p ? p.name : ''; };

/** The whole in a few lines. */
export function summary(/** @type {any} */ ch, /** @type {any} */ state, /** @type {string | null} */ hairColor) {
  const e = ch.edits ?? {}, on = wornNow(ch), spare = ch.clothes.filter((/** @type {any} */ c) => !c.worn), body = changed(e.body, BODY_SLIDERS), shapes = Object.fromEntries(Object.entries(FACE_SHAPES).filter(([k]) => k !== 'blush')), face = changed(e.face?.shapes, shapes), look = Object.keys(e.face?.morphs ?? {}), f = figure(e), none = bare(ch);
  const colors = Object.entries(COLORS).flatMap(([k, path]) => { const v = valueOf(e, path, null); return v && toHex(v) !== '#ffffff' ? [`${k} ${toHex(v)}`] : []; });
  return [
    `“${state.name}”${state.unsaved ? ', with changes that aren’t saved' : ''}`,
    `Figure: ${f || `its own (${body.join(', ')})`}${f && f !== 'Spec' ? '' : f ? ', an android’s body' : ''}`,
    `Face: ${HEAD_PICKS.find((h) => h.id === (e.face?.headShape ?? 'spec'))?.id} head${face.length ? `, ${face.join(', ')}` : ', its shapes as Spec’s'}${look.length ? `, at rest with ${listed(look.map((k) => `${k} ${said(e.face.morphs[k], 2)}`))}` : ''}`,
    `Colors: ${colors.length ? colors.join(', ') : 'as Spec’s'}`,
    `Eyes: ${ch.eyesLock ? `can’t be changed here: ${ch.eyesLock}` : eyesSaid(ch.eyes)}`,
    `Hair: ${ch.hair ? `“${ch.hair.name}”${hairColor ? ` in ${hairColor}` : ''}${ch.hair.accessories.length ? `, with ${listed(ch.hair.accessories)}` : ''}` : 'none'}`,
    `Clothes: ${on.length ? listed(on.map((/** @type {any} */ c) => c.name)) : 'none'}${none.length && on.length ? `. ${bareSaid(none)}` : ''}${spare.length ? `. In her closet, not worn: ${listed(spare.map((/** @type {any} */ c) => c.name))}` : ''}`,
    `Expressions of her own: ${listed(Object.keys(ch.states ?? {}))}`,
    ...(ch.refusal ? [`Her figure and face can’t be changed here: ${ch.refusal}`] : []), ...(ch.closetLock ? [`What she wears can’t be changed here: ${ch.closetLock}`] : []),
  ].join('\n');
}

const slider = (/** @type {any} */ edits, /** @type {any} */ s) => { const v = valueOf(edits, s.path, s.def); return `- ${s.key ?? s.path}: ${s.label}, ${said(s.min, 2)} to ${said(s.max, 2)}, now ${said(v, 2)}`; };
const slide = (/** @type {any} */ s) => (s.unit === '%' ? `${Math.round(s.min * 100)} to ${Math.round(s.max * 100)} %, now ${Math.round(s.value * 100)}` : `${s.min} to ${s.max} cm, now ${s.value}`);
/** Where a garment's hem is kept, and where it can be asked to end. */
const hemsOf = (/** @type {any} */ { hem, hems }) => { const now = hems.find((/** @type {any} */ h) => h.id === hem); return `${now ? `. Its hem is kept at ${now.at ?? now.name.toLowerCase()}` : ''}. Its hem can end at: ${hems.map((/** @type {any} */ h) => h.name.toLowerCase()).join(', ')}`; };

/** One part of it, with everything an agent can set there. */
export async function partOf(/** @type {string} */ of, /** @type {any} */ { ch, clothes, page }) {
  const e = ch.edits;
  if (of === 'body') return [`Figures to start from: ${offeredPresets(presetOf(e?.body)).map((p) => `${p.name} (${p.about})`).join('; ')}`, ...BODY_GROUPS.flatMap((g) => [`${g.name}:`, ...g.sliders.map((s) => slider(e, s))])].join('\n');
  if (of === 'face') return [`head: ${HEAD_PICKS.map((h) => h.id).join(', ')}. Now ${e?.face?.headShape ?? 'spec'}`, ...FACE_GROUPS.flatMap((g) => [`${g.name}:`, ...g.sliders.map((s) => slider(e, s))]), 'Eyes:', slider(e, IRIS_SIZE), `How the face rests, each 0 to 1: ${ch.morphs.filter((/** @type {any} */ m) => !isMouthShape(m)).map((/** @type {any} */ m) => m.key).join(', ')}`, `Colors: ${Object.entries(COLORS).map(([k, p]) => `${k} ${toHex(valueOf(e, p, [1, 1, 1]))}`).join(', ')}, blushStrength ${said(valueOf(e, BLUSH.strength.path, BLUSH.strength.def), 2)}. White leaves a part as Spec has it, any other color tints it`].join('\n');
  if (of === 'mouth') return `The mouth and the teeth at rest, each 0 to 1: ${ch.morphs.filter(isMouthShape).map((/** @type {any} */ m) => `${m.key}${e?.face?.morphs?.[m.key] ? ` (now ${said(e.face.morphs[m.key], 2)})` : ''}`).join(', ')}`;
  if (of === 'eyes') return `Now: ${eyesSaid(ch.eyes)}\nDesigns: ${listed((await page.designs()).map((/** @type {any} */ d) => `“${d.name}”${d.own ? ' (the person’s own)' : ''}`))}`;
  if (of === 'hair') return [`Now: ${ch.hair ? `“${ch.hair.name}”` : 'none'}`, `Hair there is: ${listed(page.hairs().map((/** @type {any} */ h) => `“${h.name}”${h.closet ? ' (in her closet)' : ''}`))}. Each can be worn in any color, so choose by the cut: { "do": "hair", "wear": "…", "color": "#c9ccd6" }. More comes from Hair, with \`studio_send\``, ...(ch.hair ? ['Its fit:', ...FITS.map((c) => `- ${c.key}: ${c.label}, ${said(c.min * c.by, 2)} to ${said(c.max * c.by, 2)} ${c.unit}, now ${said((ch.hair.adjust?.[c.key] ?? c.def) * c.by, 2)}`)] : [])].join('\n');
  if (of === 'clothes') {
    const out = []; for (const c of wornNow(ch)) {
      const x = await clothes.choicesOf(c.id); out.push(`${c.name}${c.asMade ? ', ready-made' : ''}${x ? '' : ': nothing about it can be changed here'}`); if (!x) continue;
      for (const p of x.parts) out.push(`- ${x.parts.length > 1 ? `part “${p.name}”: ` : ''}${p.cloth ? `cloth ${x.cloths.find((/** @type {any} */ k) => k.id === p.cloth)?.name}, ` : ''}pattern ${x.prints.find((/** @type {any} */ k) => k.id === p.print)?.name}, colors ${p.colors.map((/** @type {any} */ k) => `${k.name} ${k.hex}`).join(', ')}`);
      if (x.cloths.length) out.push(`- cloths: ${x.cloths.map((/** @type {any} */ k) => k.name).join(', ')}`); out.push(`- patterns: ${x.prints.map((/** @type {any} */ k) => k.name).join(', ')}`);
      if (x.sleeves) out.push(`- sleeves: ${x.sleeves.list.map((/** @type {any} */ k) => `“${k.name}”`).join(', ')}. Now “${x.sleeves.list.find((/** @type {any} */ k) => k.id === x.sleeves.value)?.name}”${x.sleeves.value === x.sleeves.start ? '' : `, made with “${x.sleeves.list.find((/** @type {any} */ k) => k.id === x.sleeves.start)?.name}”`}`);
      for (const k of /** @type {const} */ (['length', 'size'])) if (x[k]) out.push(`- ${k}${x[k].name && x[k].name.toLowerCase() !== k ? ` (${x[k].name})` : ''}: ${slide(x[k])}${k === 'length' && x.length.hems?.length ? hemsOf(x.length) : ''}`);
    }
    return out.length ? out.join('\n') : 'She wears no clothes yet. `avatar_read` with { "of": "wardrobe" } lists what there is';
  }
  if (of === 'wardrobe') {
    const w = await wardrobeOf(clothes), places = [...new Set(w.cards.map((/** @type {any} */ c) => c.place))];
    return [w.own.length ? `The person’s own: ${listed(w.own.map((/** @type {any} */ g) => `“${g.name}”`), 80)}` : '', `Outfits: ${w.outfits.map((/** @type {any} */ o) => `${o.name} (${o.names.join(', ')})`).join('; ')}`, ...places.map((p) => `${String(p).charAt(0).toUpperCase()}${String(p).slice(1)}: ${w.cards.filter((/** @type {any} */ c) => c.place === p).map((/** @type {any} */ c) => `${c.name}${c.cuts.length > 1 ? ` [${c.cuts.map((/** @type {any} */ k) => k.name).join(' | ')}]` : ''}`).join(', ')}`)].filter(Boolean).join('\n');
  }
  return [`There are: ${STATES.join(', ')}`, ...Object.entries(ch.states ?? {}).map(([k, v]) => `- ${k}: ${JSON.stringify({ face: v.face, blush: v.blush, mouth: v.mouth ? 'its own' : undefined })}`), 'The others are as Spec’s'].join('\n');
}

/** What came of a call's steps. */
export const doneText = (/** @type {{ done: { text: string }[], failed: { at: number, why: string } | null }} */ r) => [...r.done.map((d) => `- ${d.text}`), ...(r.failed ? [`Step ${r.failed.at} failed, and nothing after it was done: ${r.failed.why}`] : [])].join('\n');
