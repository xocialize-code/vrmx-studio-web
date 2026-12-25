// The open hairstyle in words, for whoever can't see it: an AI agent (agent.js). Everything here only reads.
import { getGroup } from '../core/document.js';
import { rootHexOf, shadeHexOf } from '../core/rig.js';
import { lookOf } from '../core/look.js';
import { springValues } from '../core/springs.js';
import { allLocks, bareLines, filled, heightOf, heightSaid, listed, many, onHead, pick, said, sideSaid } from './locks.js';

const KIND = /** @type {Record<string, string>} */ ({ lock: '', flat: 'flat, ', sheet: 'a sheet, ', mesh: 'a mesh, ' });
/** What makes a lock more than a smooth one. */
function shapeSaid(/** @type {any} */ l) {
  const u = l.tube; if (!u) return l.ribbon ? [(l.ribbon.tip ?? 0) < 0.05 ? 'blunt' : ''] : [];
  if (u.braid) return ['a braid'];
  return [u.collapse ? '' : 'blunt', u.wave?.amp ? `${said(u.wave.freq)} waves ${said(u.wave.amp * 100)} deep` : '', u.curl ? `curls of ${said(4 * Math.abs(u.curl.d[0]))} turns, ${said(u.curl.r[0] * 100)} in radius` : '', u.twist?.deg ? `twisted ${said(u.twist.deg / 360)} times` : ''];
}
/** One lock in a line. */
export function lockText(/** @type {any} */ l, /** @type {any} */ head) {
  const at = onHead(head, l.root), named = /^(profile|curve|flat lock|wall|lock) ?\d*$/i.test(l.name ?? '') ? '' : ` “${l.name}”`;
  return `${l.id}${named}: ${KIND[l.kind]}${sideSaid(at)}, ${at.around}° round, ${at.down}° down; ${[l.length ? `${said(l.length * 100)} long` : '', `ends at ${heightSaid(head, l.low)}`, l.width ? `${said(l.width * 100)} wide` : '', ...shapeSaid(l)].filter(Boolean).join(', ')}`;
}
const colorsOf = (/** @type {any} */ g) => `${g.color}${g.root ? `, root ${g.root}` : ''}${g.shade ? `, shade ${g.shade}` : ''}`;

/** The whole hairstyle, or only what `of` names. state: { name, unsaved, saved, generated }; count: its triangles */
export function readText(doc, head, state, count, of = /** @type {any} */ (undefined)) {
  const all = allLocks(doc), some = of === undefined || of === 'all' ? all : pick(doc, of), groups = filled(doc, all), out = [];
  if (some === all) {
    out.push(`“${state.name}” is open${state.unsaved ? ', with changes that aren’t saved' : ''}: ${many(all.length, 'lock')}${count ? `, ${Math.round(count).toLocaleString('en-US')} triangles` : ''}.`);
    if (state.generated) out.push('A generated hair lies over it, which these tools don’t touch. The person makes locks of it, or closes it.');
    out.push(`Heights, in centimeters from the chin: ${(head.marks ?? []).map((/** @type {any} */ m) => `${m.name} ${said(heightOf(head, m.y), 0)}`).join(', ')}.`);
    const look = lookOf(doc), sw = springValues(doc); if (look) out.push(`Look: shine ${said(look.shine, 2)}, rim ${said(look.rim, 2)}, outline ${said((look.outline ?? 0) * 1000, 2)} mm, ${many(look.strandLines ?? 0, 'line')} on each lock.`);
    out.push(`Swing: stiffness ${said(sw.stiffness, 2)}, gravity ${said(sw.gravityPower, 2)}, drag ${said(sw.dragForce, 2)}.`);
    const k = doc.scalps?.[0]; out.push(k ? `Scalp cover, ${colorsOf(getGroup(doc, k.group))}: ${k.line ? 'with a hairline drawn by hand' : `down to ${said(k.front)}° in front, ${said(k.side)}° at the sides, ${said(k.back)}° at the back`}.` : 'No scalp cover.');
    if (doc.accessories?.length) out.push(`Ornaments: ${doc.accessories.map((/** @type {any} */ a) => `${a.id} ${a.name}, ${a.colour}, ${said(a.size * 100)} cm${a.on ? `, on ${a.on.ref}` : ''}${a.mirror ? ', a pair' : ''}`).join('; ')}.`);
    const bare = bareLines(doc); if (bare.length) out.push(`${many(bare.length, 'line')} drawn that no hair grows on: ${listed(bare.map((/** @type {any} */ c) => c.name), 6)}. They don’t show in a game.`);
    if (!all.length) out.push('There are no locks yet: `grow` and `add` make some.');
  }
  for (const g of groups) {
    const own = some.filter((l) => l.group === g.id); if (!own.length) continue;
    out.push('', `## ${g.name}: ${many(own.length, 'lock')}${some === all ? '' : ` of ${all.filter((l) => l.group === g.id).length}`}, ${colorsOf(g)}${g.sym ? ', mirrored to the other side' : ''}${g.cut ? `, cut straight at ${said(heightOf(head, g.cut.y))}` : ''}`, ...own.map((l) => lockText(l, head)));
  }
  if (some !== all) for (const g of groups.filter((/** @type {any} */ x) => some.some((l) => l.group === x.id))) out.push('', `Of ${g.name}, worked out where it has none of its own: root ${rootHexOf(g)}, shade ${shadeHexOf(g)}.`);
  return out.join('\n');
}
/** What came of a call of `do`. wrong: what is wrong with the hair now */
export function doneText(r, /** @type {string[]} */ wrong = []) {
  const out = r.done.map((/** @type {any} */ d, /** @type {number} */ i) => `${i + 1}. ${d.do}: ${d.text}.`);
  if (r.failed) out.push(`${r.failed.n}. ${r.failed.what} wasn’t done: ${r.failed.why}.${r.done.length ? ' What came before it stays.' : ' Nothing was changed.'}`);
  if (wrong.length) out.push('', ...wrong); return out.join('\n');
}
