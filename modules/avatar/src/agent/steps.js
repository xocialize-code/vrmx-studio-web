// What an AI agent changes about the open character, a step at a time (agent.js). Each says in a line what came of it, or throws with what is wrong and what there is instead.
import { listed, many, no, said, same } from '@/words.js';
import { BODY_SLIDERS, FACE_SHAPES } from '@vrmxa-core/edit/index.js';
import { FIT_CONTROLS } from '@vrmxa-core/closet/fit.js';
import { STATES } from '../states/show.js';
import { BLUSH, HEAD_PICKS, IRIS_SIZE, MOUTH_COLOUR, fromHex, isMouthShape, offeredPresets, presetChanges } from '../character/look.js';

/** The colors by the names an agent gives, each an edit's path. */
export const COLORS = { skin: 'face.colors.skin', blush: BLUSH.colour.path, eyebrows: 'face.colors.brow', eyeline: 'face.colors.eyeline', mouth: MOUTH_COLOUR.path };
/** What a reset takes back, by the panel that owns it. */
export const RESETS = ['body', 'face', 'skin', 'mouth', 'eyes', 'hair fit', 'expressions'];
/** The hair's fit, with sizes in cm as everywhere for agents. */
export const FITS = FIT_CONTROLS.map((c) => ({ ...c, by: c.unit === 'mm' ? 100 : 1, unit: c.unit === 'mm' ? 'cm' : c.unit }));

const rest = (/** @type {any} */ step, ...known) => Object.fromEntries(Object.entries(step).filter(([k]) => k !== 'do' && !known.includes(k)));
/** What a step sets: { set: { … } }, or the same without the `set`. */
const setOf = (/** @type {any} */ step) => ({ ...rest(step, 'set'), ...(step.set && typeof step.set === 'object' ? step.set : {}) });
const color = (/** @type {any} */ v, /** @type {string} */ what) => fromHex(typeof v === 'string' ? v : '') ?? no(`${what} is a color such as "#8a5a3c", not ${JSON.stringify(v)}`);
function within(/** @type {string} */ name, /** @type {any} */ v, /** @type {number} */ min, /** @type {number} */ max, unit = '') {
  if (typeof v !== 'number' || !Number.isFinite(v)) no(`\`${name}\` is a number from ${said(min, 2)} to ${said(max, 2)}${unit && ` ${unit}`}, or null for how it was`);
  if (v < min - 1e-9 || v > max + 1e-9) no(`\`${name}\` goes from ${said(min, 2)} to ${said(max, 2)}${unit && ` ${unit}`}, not to ${v}`);
  return v;
}
const only = (/** @type {any} */ step, /** @type {string[]} */ keys) => { const odd = Object.keys(rest(step, ...keys)); if (odd.length) no(`\`${step.do}\` has no ${odd.map((k) => `\`${k}\``).join(' and no ')}. It has: ${keys.map((k) => `\`${k}\``).join(', ')}`); };

/** The one of these that is called so, or the only one with that in its name. all: [{ name, words? }]. It throws with what there is. */
export function named(/** @type {any[]} */ all, /** @type {any} */ name, /** @type {string} */ what) {
  const n = String(name ?? '').trim(); if (!n) no(`Say which ${what}: ${listed(all.map((x) => x.name))}`);
  const exact = all.filter((x) => same(x.name, n)); if (exact.length) return exact[0];
  const low = n.toLowerCase(), near = all.filter((x) => x.name.toLowerCase().includes(low)); if (near.length === 1) return near[0];
  const words = near.length ? near : all.filter((x) => (x.words ?? '').toLowerCase().split(/\s+/).includes(low)); if (words.length === 1) return words[0];
  const from = /** @type {any} */ ({ 'eye design': 'eyes', hair: 'hair' })[what];
  return no(words.length ? `“${n}” could be ${listed(words.map((x) => x.name))}. Say which` : `There is no ${what} “${n}”${from ? ' in the Library' : ''}. There are: ${listed(all.map((x) => x.name), 80)}${from ? `. One that is open and not saved comes with \`studio_send\`, from "${from}" to "avatar"` : ''}`);
}

/** A place for a hem by its name, of those a garment's length has (wardrobe/clothes.js, choicesOf). It throws with what there is. */
function endsAt(/** @type {string} */ name, /** @type {any[]} */ hems, /** @type {string} */ what) {
  const plain = (/** @type {string} */ s) => s.trim().toLowerCase().replace(/^(at )?(the |her )?/, '').replace(/[ -]+/g, '-').replace(/s$/, ''), n = plain(name);
  return hems.find((h) => plain(h.name) === n || h.id === n) ?? no(hems.length ? `The hem of ${what} can’t end at “${name.trim()}”. It can end at: ${listed(hems.map((h) => h.name.toLowerCase()))}. Or \`length\` is a number, in centimeters` : `\`length\` of ${what} is a number, as \`avatar_read\` with { "of": "clothes" } says`);
}

/** The changes of a body or face step: [[path, value]] and what they are in words. */
function sliders(/** @type {any} */ given, /** @type {(key: string) => { path: string, min: number, max: number } | null} */ of, /** @type {string} */ none) {
  const out = Object.entries(given).map(([key, v]) => { const s = of(key) ?? no(`${none.replace('%', key)}`); return [s.path, v === null ? null : within(key, v, s.min, s.max)]; });
  return out.length ? out : no('Name at least one thing to change, such as { "do": "body", "set": { "height": 0.3 } }');
}
const told = (/** @type {any} */ given) => Object.entries(given).map(([k, v]) => `${k} ${v === null ? 'as it was' : v}`).join(', ');
/** What a thing worn before it, or left off, is told as. */
const alsoTold = (/** @type {any} */ r, /** @type {any} */ ch, /** @type {Map<string, string>} */ names) => {
  const off = (r?.removed ?? []).map((/** @type {string} */ id) => names.get(id) ?? ch.clothes.find((/** @type {any} */ c) => c.id === id)?.name).filter(Boolean), left = (r?.left ?? []).map((/** @type {any} */ l) => `${l.name} is not on${l.by ? `: ${l.by.name} takes its place` : ''}`);
  return `${off.length ? `. It took the place of ${listed(off)}` : ''}${left.length ? `. ${left.join('. ')}` : ''}`;
};
export const wornNow = (/** @type {any} */ ch) => ch.clothes.filter((/** @type {any} */ c) => c.worn);
const worn = (/** @type {any} */ ch, /** @type {any} */ of) => { const on = wornNow(ch); if (!on.length) no('She wears no clothes yet'); return named(on, of, 'thing she wears'); };

/** Everything she can put on, by name: the person's own first, then outfits, then what is ready-made. */
export async function wardrobeOf(/** @type {any} */ clothes) {
  const w = await clothes.open(), o = clothes.outfits.value, seen = new Set();
  // (two cards can have one name: glasses that bend with her face, and those of the 3D Builder)
  const cards = w.cards.map((/** @type {any} */ c) => { const again = seen.has(c.name); seen.add(c.name); return { ...c, name: again ? `${c.name} (${c.word || 'others'})` : c.name }; });
  return { own: clothes.own.value.list, outfits: [...o.own, ...o.ready], cards };
}

/** @type {Record<string, (step: any, ctx: any) => Promise<string> | string>} */
export const STEPS = {
  /** What she is called. */
  name(step, { store, ch }) { only(step, ['to']); if (typeof step.to !== 'string' || !step.to.trim()) no('`to` is what she is called, such as { "do": "name", "to": "Mira" }'); store.rename(step.to); return `She is called ${ch.name}`; },
  /** One of the starting figures: every body slider, as one change. */
  figure(step, { store, now }) { only(step, ['to']); const p = named(offeredPresets(now()), step.to, 'figure'); store.setEdits(presetChanges(p)); return `The figure is ${p.name}`; },
  body(step, { store }) {
    const g = setOf(step); store.setEdits(sliders(g, (k) => (BODY_SLIDERS[k] ? { path: `body.${k}`, min: BODY_SLIDERS[k].min, max: BODY_SLIDERS[k].max } : null), `The body has no \`%\`. It has: ${Object.keys(BODY_SLIDERS).join(', ')}`));
    return `Body: ${told(g)}`;
  },
  face(step, { store, ch }) {
    const g = setOf(step), { head, ...others } = g, all = Object.keys(others).length || head === undefined ? sliders(others, (k) => {
      if (k === 'iris') return { path: IRIS_SIZE.path, min: IRIS_SIZE.min, max: IRIS_SIZE.max };
      if (k !== 'blush' && FACE_SHAPES[k]) return { path: `face.shapes.${k}`, min: FACE_SHAPES[k].min, max: FACE_SHAPES[k].max };
      return ch.morphs.some((/** @type {any} */ m) => m.key === k) ? { path: `face.morphs.${k}`, min: 0, max: 1 } : null;
    }, `The face has no \`%\`. \`avatar_read\` with { "of": "face" } or { "of": "mouth" } lists what it has`) : [];
    if (head !== undefined) all.push(['face.headShape', head === null ? null : (HEAD_PICKS.find((h) => same(h.id, String(head)) || same(h.name, String(head))) ?? no(`\`head\` is one of ${HEAD_PICKS.map((h) => h.id).join(', ')}`)).id]);
    store.setEdits(all); return `Face: ${told(g)}`;
  },
  color(step, { store }) {
    const { blushStrength, ...g } = setOf(step), all = Object.entries(g).map(([k, v]) => [/** @type {any} */ (COLORS)[k] ?? no(`There is no color \`${k}\` here. There are: ${Object.keys(COLORS).join(', ')} and \`blushStrength\`. The eyes, the hair and the clothes have steps of their own`), v === null ? null : color(v, `\`${k}\``)]);
    if (blushStrength !== undefined) all.push([BLUSH.strength.path, blushStrength === null ? null : within('blushStrength', blushStrength, 0, 1)]);
    if (!all.length) no('Name at least one color, such as { "do": "color", "set": { "skin": "#f2c9a8" } }');
    store.setEdits(all); return `Colors: ${told(setOf(step))}`;
  },
  async eyes(step, { store, page, ch }) {
    only(step, ['design', 'side', 'color', 'shading', 'highlight']); const side = step.side ?? 'both', done = []; if (!['left', 'right', 'both'].includes(side)) no('`side` is "left", "right" or "both": her own left and right');
    if (step.design !== undefined) { if (step.design === null) await store.setEyePreset(side, null); else { const d = named(await page.designs(), step.design, 'eye design'); await page.readDesign(d.id); await store.setEyePreset(side, d.id); } done.push(step.design === null ? 'Spec’s own eyes' : ch.eyes[side === 'both' ? 'left' : side]?.name ?? step.design); }
    const set = { ...(step.color !== undefined && { colour: color(step.color, '`color`') }), ...(step.shading !== undefined && { overlay: within('shading', step.shading, 0, 1) }), ...(step.highlight !== undefined && { highlight: within('highlight', step.highlight, 0, 1) }) };
    if (Object.keys(set).length) { if (ch.eyes.kind !== 'presets') no('These eyes have no color of their own to change. Give her a `design` first, in the same step if you like'); store.setEyeSettings(side, set, { coalesce: false }); done.push(told(rest(step, 'design', 'side'))); }
    return done.length ? `${side === 'both' ? 'Eyes' : `Her ${side} eye`}: ${done.join(', ')}` : no('Say what of the eyes: `design`, `color`, `shading` or `highlight`');
  },
  async hair(step, { store, page, ch }) {
    only(step, ['wear', 'color', 'fit', 'clear']); const done = [];
    if (step.wear === null) { if (!ch.hair) no('She wears no hair'); await store.takeOffHair(); done.push('taken off'); }
    else if (step.wear !== undefined) { const all = page.hairs(), h = named(all, step.wear, 'hair'); if (h.closet) await store.wearClosetHair(h.closet); else await page.wearPreset(h.id); done.push(`“${ch.hair?.name ?? h.name}”`); }
    if ((step.color ?? step.fit ?? step.clear) !== undefined && !ch.hair) no('She wears no hair yet. Give her one with `wear`, in the same step if you like');
    if (step.color !== undefined) { color(step.color, '`color`'); await page.recolor(step.color); done.push(`in ${step.color}`); }
    if (step.fit !== undefined) {
      const next = { ...(step.fit === null ? {} : ch.hair.adjust ?? {}) };
      for (const [k, v] of Object.entries(step.fit ?? {})) { const c = FITS.find((x) => x.key === k) ?? no(`The hair’s \`fit\` has no \`${k}\`. It has: ${FITS.map((x) => x.key).join(', ')}`); if (v === null) delete next[k]; else next[k] = within(k, v, c.min * c.by, c.max * c.by, c.unit === '×' ? '' : c.unit) / c.by; }
      await store.setHairFit(Object.keys(next).length ? next : null); done.push(step.fit === null ? 'fitted as it was made' : `fitted: ${told(step.fit)}`);
    }
    if (step.clear) {
      const r = await store.pushHairOut();
      done.push(!r || (!r.before.inside && !r.changed) ? 'none of it was in her head' : r.cleared ? 'brought out of her head' : `still ${many(r.after.inside, 'point')} in her head, up to ${said(r.after.deepest * 1000)} mm: the hair itself has to change, in Hair`);
    }
    return done.length ? `Hair: ${done.join(', ')}` : no('Say what of the hair: `wear`, `color`, `fit` or `clear`');
  },
  async wear(step, { clothes, ch }) {
    only(step, ['what', 'cut']); const w = await wardrobeOf(clothes), names = new Map(ch.clothes.map((/** @type {any} */ c) => [c.id, c.name]));
    // whoever asks for a cut means the kind of garment, not one of hers that happens to be called the same
    const cards = w.cards.map((/** @type {any} */ c) => ({ name: c.name, words: c.words, card: c })), hers = w.own.filter((/** @type {any} */ g) => step.cut === undefined || !cards.some((/** @type {any} */ c) => same(c.name, g.name)));
    const all = [...hers.map((/** @type {any} */ g) => ({ name: g.name, own: g })), ...w.outfits.filter((/** @type {any} */ o) => step.cut === undefined || !cards.some((/** @type {any} */ c) => same(c.name, o.name))).map((/** @type {any} */ o) => ({ name: o.name, outfit: o })), ...cards];
    let x; try { x = named(all, step.what, 'thing to wear'); } catch (e) { if (step.what && !all.some((a) => a.name.toLowerCase().includes(String(step.what).toLowerCase()))) no(`There is nothing “${step.what}” to wear. \`avatar_read\` with { "of": "wardrobe" } lists what there is`); throw e; }
    if (x.outfit) { if (step.cut !== undefined) no('An outfit has no cuts'); await clothes.wearOutfit(x.outfit.key); const alone = cards.find((/** @type {any} */ c) => same(c.name, x.name)); return `She wears the outfit “${x.name}”: ${listed(wornNow(ch).map((/** @type {any} */ c) => c.name))}${alone ? `. (There is a garment of that name too: say its \`cut\` for it alone, such as “${alone.card.cuts[0].name}”)` : ''}`; }
    if (x.own) { if (step.cut !== undefined) no(`${x.name} is the person’s own, and has the one cut`); const r = await clothes.wearOwn(x.own.key); return `She wears ${x.name}, the person’s own${alsoTold(r, ch, names)}`; }
    const cuts = x.card.cuts, cut = step.cut === undefined ? cuts.find((/** @type {any} */ c) => c.key === x.card.chosen) ?? cuts[0] : named(cuts, step.cut, `cut of ${x.name}`);
    const r = await clothes.wearCut(cut.key); return `She wears ${x.name}${cuts.length > 1 ? `, cut “${cut.name}”` : ''}${alsoTold(r, ch, names)}`;
  },
  async off(step, { store, ch }) {
    only(step, ['what']); if (step.what === 'all') { const n = wornNow(ch).length; if (!n) no('She wears no clothes'); await store.wearOnly([]); return `Taken off: all ${n} of her clothes`; }
    const c = worn(ch, step.what); await store.takeOffItem(c.id); return `${c.name} is taken off`;
  },
  async change(step, { clothes, ch }) {
    only(step, ['what', 'part', 'sleeves', 'cloth', 'pattern', 'color', 'length', 'size']); const c = worn(ch, step.what), of = await clothes.choicesOf(c.id) ?? no(`${c.name} can’t be changed here. What can be is told by \`avatar_read\` with { "of": "clothes" }`);
    const part = step.part === undefined ? of.parts[0] : named(of.parts, step.part, `part of ${c.name}`), sets = [], base = part.id === of.parts[0].id ? {} : { part: part.id };
    if (step.sleeves !== undefined) { const s = of.sleeves ?? no(`${c.name} has no sleeves to change`); sets.push({ sleeves: step.sleeves === null ? s.start : (s.list.find((/** @type {any} */ x) => x.id === step.sleeves) ?? named(s.list, step.sleeves, 'kind of sleeves')).id }); }
    if (step.cloth !== undefined) { if (!of.cloths.length) no(`${c.name} has one kind of cloth. It can have another \`pattern\`: ${listed(of.prints.map((/** @type {any} */ p) => p.name))}`); sets.push({ ...base, cloth: named(of.cloths, step.cloth, 'cloth').id }); }
    if (step.pattern !== undefined) sets.push({ ...base, print: named(of.prints, step.pattern, 'pattern').id });
    if (step.color !== undefined) for (const [k, v] of typeof step.color === 'object' && step.color ? Object.entries(step.color) : [[part.colors[0]?.name ?? '', step.color]]) sets.push({ ...base, color: { id: named(part.colors, k, `color of ${c.name}`).id, hex: (color(v, '`color`'), String(v).replace(/^#?/, '#').toLowerCase()) } });
    /** @type {any} */ let hem = null;
    for (const k of /** @type {const} */ (['length', 'size'])) if (step[k] !== undefined) {
      if (k === 'length' && typeof step.length === 'string') { hem = endsAt(step.length, of.length?.hems ?? [], c.name); sets.push({ hem: hem.id }); continue; }
      // (of a ribbon the length is called its size: the name it has here counts too)
      const at = of[k] ? k : /** @type {const} */ (['length', 'size']).find((o) => of[o]?.name && same(of[o].name, k)) ?? no(`${c.name} has no ${k} to change`), s = of[at], pct = s.unit === '%', v = step[k] === null ? s.start : within(k, step[k], pct ? s.min * 100 : s.min, pct ? s.max * 100 : s.max, s.unit) / (pct ? 100 : 1); sets.push({ [at]: v }); }
    if (!sets.length) no(`Say what of ${c.name}: ${of.sleeves ? '\`sleeves\`, ' : ''}\`cloth\`, \`pattern\`, \`color\`, \`length\` or \`size\``);
    let changed = false; for (const set of sets) changed = !!(await clothes.changeGarment(c.id, set))?.changed || changed;
    const long = hem && changed ? (await clothes.choicesOf(c.id))?.length : null;
    return changed ? `${c.name}: ${Object.entries(rest(step, 'what')).map(([k, v]) => k === 'length' && hem ? `its hem at ${hem.at ?? hem.name.toLowerCase()}${long ? `, its length ${long.value > 0 ? '+' : ''}${said(long.value)} cm` : ''}` : `${k} ${v === null ? 'as it was made' : typeof v === 'object' ? told(v) : v}`).join(', ')}` : `${c.name} was so already`;
  },
  /** How she looks in one of her expressions: a state of the format. */
  expression(step, { store, ch }) {
    only(step, ['of', 'face', 'mouth', 'blush']); const name = STATES.find((/** @type {string} */ s) => same(s, String(step.of ?? ''))) ?? no(`\`of\` is one of ${STATES.join(', ')}`);
    if (step.face === null && step.mouth === undefined && step.blush === undefined) { store.setStateDoc(name, null, { coalesce: false }); return `The expression “${name}” is as it was`; }
    if (step.face !== undefined) {
      const face = /** @type {any} */ ({ expressions: {}, morphs: {} });
      for (const [k, v] of Object.entries(step.face ?? {})) { within(k, v, 0, 1); if (ch.morphs.some((/** @type {any} */ m) => m.key === k)) face.morphs[k] = v; else if (EXPRESSIONS.includes(k)) face.expressions[k] = v; else no(`An expression’s \`face\` is made of ${EXPRESSIONS.join(', ')} and of the face’s own shapes such as BRW_Angry, each 0 to 1. There is no \`${k}\``); }
      store.editState(name, { face: step.face === null ? undefined : face }, { coalesce: false });
    }
    if (step.blush !== undefined) store.editState(name, { blush: step.blush === null ? undefined : within('blush', step.blush, 0, 1) }, { coalesce: false });
    if (step.mouth !== undefined) { if (step.mouth === null) store.resetStateMouth(name); else { for (const [k, v] of Object.entries(step.mouth)) { within(k, v, 0, 1); if (!ch.morphs.some((/** @type {any} */ m) => m.key === k && isMouthShape(m))) no(`There is no mouth shape \`${k}\`. \`avatar_read\` with { "of": "mouth" } lists them`); } store.setStateMouth(name, step.mouth, { coalesce: false }); } }
    return step.face === undefined && step.mouth === undefined && step.blush === undefined ? no('Say what of the expression: `face`, `mouth` or `blush`') : `The expression “${name}”: ${Object.entries(rest(step, 'of')).map(([k, v]) => `${k} ${v === null ? 'as it was' : typeof v === 'object' ? told(v) : v}`).join(', ')}`;
  },
  async reset(step, { store, page }) {
    only(step, ['what']); const what = RESETS.find((r) => same(r, String(step.what ?? ''))) ?? no(`\`what\` is one of ${RESETS.join(', ')}`);
    if (what === 'hair fit') await store.setHairFit(null); else if (what === 'expressions') { for (const s of STATES) store.setStateDoc(s, null, { coalesce: false }); } else await page.resetPanel(what);
    return `As it was: ${what}`;
  },
};
/** VRM's own faces, which an expression mixes. */
export const EXPRESSIONS = ['neutral', 'happy', 'angry', 'sad', 'relaxed', 'surprised'];

/** One after the other until one fails. tell: throws once the person has stopped the agent. → { done: [{ name, text }], failed: { at, why } | null } */
export async function runSteps(/** @type {any[]} */ steps, /** @type {any} */ ctx, tell = (/** @type {number} */ _n, /** @type {number} */ _of, /** @type {string} */ _words) => {}) {
  const done = /** @type {{ name: string, text: string }[]} */ ([]);
  for (const [i, step] of steps.entries()) {
    try {
      if (!step || typeof step !== 'object') no('A step is such as { "do": "wear", "what": "Shirt" }');
      const fn = STEPS[step.do] ?? no(`There is no step \`${step.do}\`. There are: ${Object.keys(STEPS).join(', ')}, and \`undo\` alone in a call`);
      tell(i, steps.length, `${step.do}${step.what ? ` ${step.what}` : ''}`);
      done.push({ name: step.do, text: await fn(step, ctx) });
    } catch (e) { const t = /** @type {any} */ (e)?.message ?? String(e); return { done, failed: { at: i + 1, why: t.charAt(0).toUpperCase() + t.slice(1) } }; }
  }
  return { done, failed: null };
}
