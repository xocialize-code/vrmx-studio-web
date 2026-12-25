// What an agent does to the open hairstyle (agent.js), step by step: a new color, shorter, waves at the ends, a row of new locks, a braid.
// Each step works on a copy of the document, so one that can't be done leaves nothing half done, and the person's selection is never used. The first that fails stops the rest, and what came before it stays. Plain maths, no page.
//
//   runSteps(doc, steps, ctx) → { doc, done: [{ do, text }], failed: { n, what, why } | null }
//   ctx: { head: { centre, chin (y of the chin), surface | null, marks }, body: { hits(a, b) } | null, field: the head measured for a scalp cover | null, sample: the document the ready-made pieces come from | null,
//          meshes(doc): the hair as meshes, clearEyes(doc): core/eyes.js clearEyes for this head, or null when it has no eyes }
import * as D from '../core/document.js';
import { sampleCurves } from '../core/wall.js';
import { polylineLength, resample } from '../core/curve.js';
import { add, addScaled, scale, sub, length, normalize, clamp } from '../core/vec.js';
import { setTips } from '../core/tips.js';
import { lengthPlan, lengthenMoves } from '../core/length.js';
import { addWaves, setWaves, removeWaves } from '../core/waves.js';
import { MASK_N, makeDrill } from '../core/tube.js';
import { makeBraid, setBraid } from '../core/braid.js';
import { cutReach, suggestCut, CUT_SLOPE } from '../core/straightCut.js';
import { CURTAIN_WALL, curtainSide, drape } from '../core/curtain.js';
import { LOOK_DEFAULTS } from '../core/look.js';
import { BUILT_IN_ELEMENTS, builtInElement } from '../core/presets.js';
import { insertElement } from '../core/element.js';
import { LIBRARY, accessoryFrom, clampAccessory } from '../core/accessory.js';
import { attachAccessory, lineFrame } from '../core/accessoryFollow.js';
import { firstHit, trianglesOf } from './check.js';
import { allLocks, atHead, curvesOf, filled, fromCm, groupNamed, heightOf, listed, many, no, offHead, pick, pickGroups, said, same, wayTo } from './locks.js';

// ---- what each step takes ----
const num = (/** @type {number} */ lo, /** @type {number} */ hi, unit = '') => (/** @type {any} */ v) => (Number.isFinite(v) && v >= lo && v <= hi ? null : `is a number from ${lo} to ${hi}${unit}`);
/** One number, or two: from the first lock of a row to the last. */
const span = (/** @type {number} */ lo, /** @type {number} */ hi, unit = '') => (/** @type {any} */ v) => ([v].flat().length <= 2 && [v].flat().length > 0 && [v].flat().every((n) => Number.isFinite(n) && n >= lo && n <= hi) ? null : `is a number from ${lo} to ${hi}${unit}, or two of them: [first lock, last lock]`);
const hex = (/** @type {any} */ v) => (/^#[0-9a-f]{6}$/i.test(v) ? null : 'is such as "#7a4a2b"');
const yes = (/** @type {any} */ v) => (typeof v === 'boolean' ? null : 'is true or false');
const word = (/** @type {string[]} */ ...all) => (/** @type {any} */ v) => (all.includes(v) ? null : `is one of ${all.join(', ')}`);
const text = (/** @type {any} */ v) => (typeof v === 'string' && v.trim() && v.length <= 60 ? null : 'is a text of 1 to 60 letters');
const point = (/** @type {any} */ v) => (Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n) && Math.abs(n) <= 150) ? null : 'is [x, y, z] in centimeters: to her left, up, to the front');
const points = (/** @type {any} */ v) => (Array.isArray(v) && v.length >= 2 && v.length <= 40 && !v.some(point) ? null : 'is a list of 2 to 40 places, each [x, y, z] in centimeters from the chin: to her left, up, to the front');
const which = (/** @type {any} */ v) => { const a = [v].flat(); return a.length && a.length <= 200 && a.every((x) => typeof x === 'string' && x.trim()) ? null : 'is "all", a group, a lock, or a list of them'; };
const side = word('left', 'right', 'front', 'back'), end = word('point', 'blunt'), kind = word('lock', 'flat', 'sheet'), who = { of: which, side };
/** takes: what each step takes, with what is wrong with a value. needs: what it can't do without. any: at least one of these */
export const STEPS = /** @type {Record<string, { takes: Record<string, (v: any) => string | null>, needs?: string[], any?: string[] }>} */ ({
  color: { takes: { of: which, color: hex, root: hex, shade: hex }, any: ['color', 'root', 'shade'] },
  look: { takes: { shine: num(0, 1), rim: num(0, 1), outline: num(0, 3, ' mm'), lines: num(0, 12) }, any: ['shine', 'rim', 'outline', 'lines'] },
  swing: { takes: { stiffness: num(0, 4), gravity: num(0, 2), drag: num(0, 1), off: yes }, any: ['stiffness', 'gravity', 'drag', 'off'] },
  length: { takes: { ...who, by: num(-100, 100, ' cm'), to: num(2, 150, ' cm'), from: num(0, 0.9) }, any: ['by', 'to'] },
  width: { takes: { ...who, width: num(0.2, 12, ' cm'), times: num(0.2, 5), root: num(0.05, 1.5), tip: num(0.05, 1.5) }, any: ['width', 'times', 'root', 'tip'] },
  tips: { takes: { ...who, end, taper: num(0.01, 1) }, any: ['end', 'taper'] },
  wave: { takes: { ...who, depth: num(0, 6, ' cm'), count: num(0.5, 12), plane: num(-180, 180, '°'), off: yes } },
  curl: { takes: { ...who, radius: num(0.2, 6, ' cm'), turns: num(0.25, 32), off: yes } },
  twist: { takes: { ...who, turns: num(-12, 12), off: yes }, any: ['turns', 'off'] },
  ringlet: { takes: { ...who, turns: num(0.25, 12) } },
  braid: { takes: { ...who, tight: num(0.25, 4), depth: num(0.3, 2), tail: num(0, 0.4), off: yes } },
  cut: { takes: { of: which, height: num(-120, 30, ' cm'), back: num(-CUT_SLOPE, CUT_SLOPE, '°'), sides: num(-CUT_SLOPE, CUT_SLOPE, '°'), off: yes } },
  bend: { takes: { ...who, by: point, out: num(-10, 20, ' cm'), from: num(0, 0.9) }, any: ['by', 'out'] },
  grow: { takes: { group: text, around: span(-360, 360, '°'), down: span(0, 130, '°'), count: num(1, 40), length: span(2, 150, ' cm'), width: num(0.2, 12, ' cm'), end, as: kind, lift: num(0, 6, ' cm'), vary: num(0, 1) }, needs: ['around', 'length'] },
  draw: { takes: { group: text, points, width: num(0.2, 12, ' cm'), end, as: word('lock', 'flat') }, needs: ['points'] },
  add: { takes: { piece: word(...BUILT_IN_ELEMENTS.map((p) => p.name)) }, needs: ['piece'] },
  scalp: { takes: { front: num(10, 150, '°'), sides: num(10, 150, '°'), back: num(10, 150, '°'), lift: num(0, 2, ' cm'), off: yes } },
  ornament: { takes: { ornament: word(...LIBRARY.map((e) => e.name)), lock: text, at: num(0, 1), around: num(-360, 360, '°'), down: num(0, 130, '°'), size: num(0.5, 30, ' cm'), color: hex, turn: num(-180, 180, '°'), pair: yes }, needs: ['ornament'] },
  group: { takes: { ...who, name: text }, needs: ['of', 'name'] },
  rename: { takes: { of: text, name: text }, needs: ['of', 'name'] },
  mirror: { takes: { of: which, off: yes }, needs: ['of'] },
  remove: { takes: who, needs: ['of'] },
  eyes: { takes: {} },
});
/** What is wrong with a step before anything is done, in words, or null. */
export function misfit(/** @type {any} */ s) {
  const step = STEPS[s?.do]; if (!step || !Object.hasOwn(STEPS, s.do)) return `there is no step ${JSON.stringify(s?.do ?? null)}. There are: ${Object.keys(STEPS).join(', ')}, undo`;
  const names = Object.keys(step.takes);
  for (const [k, v] of Object.entries(s)) {
    if (k === 'do') continue; if (!names.includes(k)) return `\`${s.do}\` doesn’t take \`${k}\`. It takes: ${names.join(', ') || 'nothing'}`;
    const why = step.takes[k](v); if (why) return `\`${k}\` ${why}, not ${JSON.stringify(v)?.slice(0, 80)}`;
  }
  const gone = (step.needs ?? []).filter((k) => s[k] === undefined); if (gone.length) return `\`${s.do}\` needs ${gone.map((k) => `\`${k}\``).join(' and ')}`;
  if (step.any && !step.any.some((k) => s[k] !== undefined)) return `\`${s.do}\` needs ${step.any.length > 1 ? `one of ${step.any.map((k) => `\`${k}\``).join(', ')}` : `\`${step.any[0]}\``}`;
  if (s.do === 'length' && s.by !== undefined && s.to !== undefined) return '`length` takes `by` or `to`, not both';
  if (s.do === 'width' && s.width !== undefined && s.times !== undefined) return '`width` takes `width` or `times`, not both';
  if (s.do === 'ornament' && s.lock === undefined && (s.around === undefined || s.down === undefined)) return '`ornament` needs `lock`, or `around` and `down`';
  return null;
}

export function runSteps(/** @type {any} */ doc, /** @type {any[]} */ steps, /** @type {any} */ ctx) {
  const done = /** @type {any[]} */ ([]); let failed = /** @type {any} */ (null), now = doc;
  for (const [i, s] of steps.entries()) {
    try {
      const why = misfit(s); if (why) no(why);
      const next = structuredClone(now), words = one[s.do](next, s, ctx), v = D.validateDocument(next);
      if (!v.ok) no(`that would be no hairstyle: ${v.errors[0]?.path} ${v.errors[0]?.message}`);
      now = next; done.push({ do: s.do, text: words });
    } catch (e) { failed = { n: i + 1, what: s?.do ?? '?', why: /** @type {any} */ (e)?.message ?? String(e) }; break; }
  }
  return { doc: now, done, failed };
}

// ---- helpers ----
const locksSaid = (/** @type {any[]} */ l) => (l.length === 1 ? l[0].id : many(l.length, 'lock'));
const tubes = (/** @type {any[]} */ locks) => locks.filter((l) => l.tube).map((l) => l.tube);
/** The profile locks among these: what only they can do, refused when there is none, and told when some were left out. */
function round(/** @type {any[]} */ locks, /** @type {string} */ what) {
  const t = tubes(locks); if (!t.length) no(`only round locks can ${what}, and ${locks.length === 1 ? `${locks[0].id} is ${{ flat: 'a flat one', sheet: 'a sheet', mesh: 'a mesh' }[locks[0].kind]}` : 'none of these is one'}`);
  return { t, left: t.length < locks.length ? `; ${locks.length - t.length} that aren’t round stayed as they are` : '' };
}
const lengthOf = (/** @type {any} */ doc, /** @type {any} */ tube, lines = sampleCurves(doc)) => polylineLength(lines.get(tube.curve) ?? []);
const range = (/** @type {number[]} */ v, unit = 'cm') => { const lo = Math.min(...v), hi = Math.max(...v); return hi - lo < 0.15 ? `${said((lo + hi) / 2)} ${unit}` : `${said(lo)} to ${said(hi)} ${unit}`; };
/** From the first of a row to the last. */
const along = (/** @type {any} */ v, /** @type {number} */ t) => { const [a, b = a] = [v].flat(); return a + (b - a) * t; };
/** The same every time: 0 to 1 for the n-th of a row. */
const chance = (/** @type {number} */ n, /** @type {number} */ k) => { const x = Math.sin((n + 1) * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
/** A group by its name, made in the hair's colors when there is none. */
function into(doc, name = 'Locks') {
  const there = groupNamed(doc, name); if (there) { if ((doc.scalps || []).some((/** @type {any} */ s) => s.group === there.id)) no(`${there.name} is the scalp cover’s: take another \`group\``); return there; }
  const colors = D.hairColours(doc), g = D.addGroup(doc, { name: name.trim() }); if (colors) Object.assign(g, colors); return g;
}
/** A lock along a line, wide in the middle and narrower to both ends, lying flat on the head. */
function makeLock(doc, head, line, { group, width, ending = 'point', as = 'lock', root = 0.75 }) {
  const c = D.addCurve(doc, line, { group: group.id }), w = width / 200;
  if (as === 'flat') {
    const mid = line[Math.floor(line.length / 2)], out = [mid[0] - head.centre[0], 0, mid[2] - head.centre[2]], r = D.addRibbon(doc, c.id, { w, view: length(out) > 1e-6 ? normalize(out) : [0, 0, 1] }); r.tip = ending === 'blunt' ? 0 : 0.4; return c.id;
  }
  const t = D.addTube(doc, c.id, { profile: 'Quad', radius: w }); t.r = [w * root, w, w * 0.65]; t.face = 'head'; t.collapse = ending !== 'blunt'; t.tipLen = 0.35; return c.id;
}
function dropEmpty(doc, /** @type {string[]} */ ids) { const full = new Set(filled(doc).map((/** @type {any} */ g) => g.id)); if (doc.groups.length > 1) doc.groups = doc.groups.filter((/** @type {any} */ g, /** @type {number} */ i, /** @type {any[]} */ all) => !ids.includes(g.id) || full.has(g.id) || doc.curves.some((/** @type {any} */ c) => c.group === g.id) || all.length === 1); }

// ---- the steps: each changes `doc` and says what came of it ----
const one = /** @type {Record<string, (doc: any, s: any, ctx: any) => string>} */ ({
  color(doc, s) {
    const all = pickGroups(doc, s.of, 'the color'), full = new Set(filled(doc).map((/** @type {any} */ g) => g.id));
    for (const g of all) { if (s.color) { g.color = s.color.toLowerCase(); delete g.root; delete g.shade; } for (const k of ['root', 'shade']) if (s[k]) g[k] = s[k].toLowerCase(); }
    const named = all.filter((/** @type {any} */ g) => full.has(g.id)); return `${s.of === undefined || s.of === 'all' ? 'all the hair' : listed((named.length ? named : all).map((/** @type {any} */ g) => g.name))}: ${['color', 'root', 'shade'].filter((k) => s[k]).map((k) => `${k} ${s[k]}`).join(', ')}`;
  },
  look(doc, s) {
    const l = { ...LOOK_DEFAULTS, ...(doc.look ?? {}) }; for (const k of ['shine', 'rim']) if (s[k] !== undefined) l[k] = s[k];
    if (s.outline !== undefined) l.outline = s.outline / 1000; if (s.lines !== undefined) l.strandLines = Math.round(s.lines); doc.look = l;
    return `the hair’s look: ${['shine', 'rim', 'outline', 'lines'].filter((k) => s[k] !== undefined).map((k) => `${k} ${s[k]}${k === 'outline' ? ' mm' : ''}`).join(', ')}`;
  },
  swing(doc, s) {
    if (s.off) { delete doc.springs; return 'it swings as hair does without settings of its own'; }
    doc.springs = { ...(doc.springs ?? {}), ...(s.stiffness !== undefined ? { stiffness: s.stiffness } : {}), ...(s.gravity !== undefined ? { gravityPower: s.gravity } : {}), ...(s.drag !== undefined ? { dragForce: s.drag } : {}) };
    return `how it swings: ${['stiffness', 'gravity', 'drag'].filter((k) => s[k] !== undefined).map((k) => `${k} ${s[k]}`).join(', ')}`;
  },
  length(doc, s, { head }) {
    const locks = pick(doc, s.of, s.side, head), ids = curvesOf(locks), plan = lengthPlan(doc, ids, { from: s.from ?? 1 / 3 }); if (!plan.length) no('none of these can change its length: they are meshes, loops, or share all their points');
    for (const e of plan) for (const [id, p] of lengthenMoves([e], s.to !== undefined ? s.to / 100 - e.total : s.by / 100)) D.moveAnchor(doc, id, p);
    D.followEnds(doc); const now = pick(doc, s.of, s.side, head);
    return `${locksSaid(now)}, now ${range(now.map((l) => l.length * 100))} long, the lowest at ${said(heightOf(head, Math.min(...now.map((l) => l.low))))}`;
  },
  width(doc, s, { head }) {
    const locks = pick(doc, s.of, s.side, head).filter((l) => l.tube || l.ribbon); if (!locks.length) no('a sheet or a mesh has no width of its own');
    for (const l of locks) {
      const k = s.times ?? (s.width !== undefined ? s.width / 100 / l.width : 1);
      if (l.tube) { l.tube.r = l.tube.r.map((/** @type {number} */ r) => clamp(r * k, 0.0005, 0.08)); setTips([l.tube], { ...(s.root !== undefined ? { rootWidth: s.root } : {}), ...(s.tip !== undefined ? { tipWidth: s.tip } : {}) }); }
      else for (const a of Object.values(l.ribbon.k)) a.w = clamp(a.w * k, 0.0005, 0.08);
    }
    return `${locksSaid(locks)}, now ${range(pick(doc, s.of, s.side, head).filter((l) => l.width).map((l) => l.width * 100))} wide`;
  },
  tips(doc, s, { head }) {
    const locks = pick(doc, s.of, s.side, head), t = tubes(locks), blunt = s.end === 'blunt';
    setTips(t, { ...(s.end ? { collapse: !blunt } : {}), ...(s.taper !== undefined ? { tipLen: s.taper } : {}) }); if (blunt) for (const u of t) if (u.r[2] < u.r[1] * 0.6) setTips([u], { tipWidth: 0.7 });
    for (const l of locks) if (l.ribbon) l.ribbon.tip = blunt ? 0 : clamp(s.taper ?? Math.max(0.25, l.ribbon.tip ?? 0), 0, 0.95);
    // sheets take theirs from the group
    if (s.end) for (const id of new Set(locks.filter((l) => l.kind === 'sheet').map((l) => l.group))) { const g = D.getGroup(doc, id); g.conv = { ...(g.conv ?? {}), tip: blunt ? 'open' : 'point' }; }
    return `${locksSaid(locks)}: ${[s.end && (blunt ? 'blunt ends' : 'pointed ends'), s.taper !== undefined && `narrowing over ${Math.round(s.taper * 100)} % of the length`].filter(Boolean).join(', ')}`;
  },
  wave(doc, s, { head }) {
    const { t, left } = round(pick(doc, s.of, s.side, head), 'wave'); if (s.off) return `waves off ${many(removeWaves(t), 'lock')}`;
    const p = { ...(s.depth !== undefined ? { amp: s.depth / 100 } : {}), ...(s.count !== undefined ? { freq: s.count } : {}), ...(s.plane !== undefined ? { rot: s.plane } : {}) };
    addWaves(t, p, doc.tubes); setWaves(t, p); return `${many(t.length, 'lock')} with ${said(t[0].wave.freq)} waves, ${range(t.map((/** @type {any} */ u) => u.wave.amp * 100))} deep${left}`;
  },
  curl(doc, s, { head }) {
    const { t, left } = round(pick(doc, s.of, s.side, head), 'curl'); if (s.off) { for (const u of t) u.curl = null; return `curls off ${many(t.length, 'lock')}`; }
    for (const u of t) { D.addCurl(doc, u.id); const r = s.radius !== undefined ? s.radius / 100 : u.curl.r[0], q = (s.turns ?? 4 * Math.abs(u.curl.d[0])) / 4, way = Math.sign(u.curl.d[0]) || 1; u.curl.r = [r, r, r, r]; u.curl.d = [q, q, q, q].map((v) => v * way); }
    return `${many(t.length, 'lock')} with curls of ${said(4 * Math.abs(t[0].curl.d[0]))} turns, ${range(t.map((/** @type {any} */ u) => u.curl.r[0] * 100))} in radius${left}`;
  },
  twist(doc, s, { head }) {
    const { t, left } = round(pick(doc, s.of, s.side, head), 'twist'); for (const u of t) u.twist = s.off || !s.turns ? null : { deg: s.turns * 360, mask: [...Array(MASK_N).keys()].map((i) => i / (MASK_N - 1)), smooth: true };
    return `${many(t.length, 'lock')} ${s.off || !s.turns ? 'without a twist' : `twisted ${said(s.turns)} times`}${left}`;
  },
  ringlet(doc, s, { head }) {
    const { t, left } = round(pick(doc, s.of, s.side, head), 'be ringlets'), lines = sampleCurves(doc); for (const u of t) makeDrill(u, lengthOf(doc, u, lines), s.turns !== undefined ? { turns: s.turns } : {});
    return `${many(t.length, 'ringlet')} of ${said(Math.abs(t[0].twist.deg) / 360)} turns${left}`;
  },
  braid(doc, s, { head }) {
    const { t, left } = round(pick(doc, s.of, s.side, head), 'be braided'), lines = sampleCurves(doc), p = { tight: s.tight, depth: s.depth, tail: s.tail };
    if (s.off) { for (const u of t) delete u.braid; return `${many(t.length, 'lock')} without a braid`; }
    for (const u of t) { const c = D.getCurve(doc, u.curve); if (c.closed) no(`${u.curve} is a loop: a braid needs ends`); if (u.braid) setBraid(u.braid, p); else { const was = Math.max(...u.r); makeBraid(u, lengthOf(doc, u, lines), p); const k = clamp(was / u.r[0], 0.2, 4); u.r = u.r.map((/** @type {number} */ r) => r * k); } } // as wide as the lock was
    return `${many(t.length, 'braid')} of three strands, ${range(t.map((/** @type {any} */ u) => u.r[0] * 200))} wide${left}`;
  },
  cut(doc, s, { head }) {
    const full = allLocks(doc), all = pickGroups(doc, s.of, 'the cut').filter((/** @type {any} */ g) => full.some((l) => l.group === g.id)); if (!all.length) no('there are no locks to cut');
    if (s.off) { for (const g of all) delete g.cut; return `${listed(all.map((/** @type {any} */ g) => g.name))}: as long as the locks are`; }
    const lines = sampleCurves(doc), start = all[0].cut ?? suggestCut(doc, all[0].id, lines), y = s.height !== undefined ? head.chin + s.height / 100 : start?.y; if (y === undefined) no('say how high with `height`');
    let reached = 0, gone = 0, count = 0;
    for (const g of all) { g.cut = { y: +y.toFixed(4), back: s.back ?? g.cut?.back ?? 0, side: s.sides ?? g.cut?.side ?? 0 }; const r = cutReach(doc, g, lines); reached += r.reached; gone += r.gone; count += r.count; }
    if (gone && gone === count) no(`a cut at ${said(heightOf(head, y))} takes everything off: all of it grows below that line`);
    if (!reached && !gone) for (const g of all) delete g.cut;
    if (!reached && !gone) no(`nothing hangs down to ${said(heightOf(head, y))}: the longest ends at ${said(heightOf(head, Math.min(...full.filter((l) => all.some((/** @type {any} */ g) => g.id === l.group)).map((l) => l.low))))}`);
    return `cut straight at ${said(heightOf(head, y))}: ${many(reached, 'lock')} shortened${gone ? `, ${gone} taken off whole` : ''}`;
  },
  bend(doc, s, { head }) {
    const locks = pick(doc, s.of, s.side, head), lines = sampleCurves(doc), moved = new Map(), from = s.from ?? 0, by = s.by ? [s.by[0] / 100, s.by[1] / 100, s.by[2] / 100] : [0, 0, 0]; if (locks.some((l) => l.kind === 'mesh') && locks.every((l) => l.kind === 'mesh')) no('a mesh doesn’t bend this way');
    for (const id of curvesOf(locks)) {
      const c = D.getCurve(doc, id), P = lines.get(id), total = polylineLength(P); if (!total) continue; let at = 0, k = 0; const per = (P.length - 1) / Math.max(1, c.anchors.length - 1);
      c.anchors.forEach((/** @type {string} */ a, /** @type {number} */ i) => {
        for (; k < Math.round(i * per); k++) at += length(sub(P[k + 1], P[k])); if (!i || moved.has(a)) return;
        const t = clamp((at / total - from) / (1 - from), 0, 1), p = doc.anchors[a], v = [p[0] - head.centre[0], 0, p[2] - head.centre[2]], up = Math.min(1, t * 2.5);
        let q = addScaled(p, by, t * t); if (s.out) q = add(q, scale(length(v) > 1e-6 ? normalize(v) : [0, 0, 1], (s.out / 100) * up * up * (3 - 2 * up)));
        moved.set(a, t > 0 ? offHead(head, q, 0.004) : p);
      });
    }
    for (const [id, p] of moved) D.moveAnchor(doc, id, p); D.followEnds(doc);
    return `${locksSaid(locks)} bent${s.by ? `, the tips by [${s.by.map((/** @type {number} */ v) => said(v)).join(', ')}] cm` : ''}${s.out ? `, ${said(Math.abs(s.out))} cm ${s.out > 0 ? 'out from' : 'in to'} the head` : ''}`;
  },
  grow(doc, s, { head, body }) {
    const n = Math.round(s.count ?? 1), [a, b = a] = [s.around].flat(), turn = Math.abs(b - a) >= 359.9, as = s.as ?? 'lock', width = s.width ?? 2.5, vary = s.vary ?? 0;
    if (n > 1 && a === b && [s.down].flat().length < 2) no('several locks need two ends to grow between: `around` as [from, to]'); if (as === 'sheet' && n < 2) no('a sheet needs a `count` of 2 or more');
    const g = into(doc, s.group), gap = (s.lift ?? width * 0.18 + 0.25) / 100, made = [], roots = [];
    for (let i = 0; i < n; i++) { const t = n > 1 ? i / (turn ? n : n - 1) : 0; roots.push({ t, p: atHead(head, a + (b - a) * t, along(s.down ?? 35, t), Math.min(gap, 0.004)) }); }
    const report = { slid: 0, stuck: 0 }, way = body ? curtainSide(roots.map((r) => r.p), head.centre) : undefined, surface = head.surface ? { centre: head.centre, radius: head.surface.radius } : no('the head couldn’t be measured, so nothing grows on it');
    for (const [i, r] of roots.entries()) {
      const long = (along(s.length, r.t) / 100) * (1 - vary * 0.35 * chance(i, 1)), line = drape(r.p, long, surface, { gap, body, side: way, report }), pts = resample(line, Math.max(3, Math.round(long / 0.028) + 1));
      // where locks meet near the top of the head there is less room for each
      const root = clamp(Math.sin((along(s.down ?? 35, r.t) * Math.PI) / 180) * 1.1, 0.18, 0.75);
      made.push(as === 'sheet' ? D.addCurve(doc, pts, { group: g.id }).id : makeLock(doc, head, pts, { group: g, width: width * (1 - vary * 0.4 * chance(i, 2)), ending: s.end, as, root }));
    }
    if (as === 'sheet') { for (let i = 0; i + 1 < made.length; i++) D.addWall(doc, made[i], made[i + 1], { ...CURTAIN_WALL }); if (turn) D.addWall(doc, made[made.length - 1], made[0], { ...CURTAIN_WALL }); g.conv = { ...(g.conv ?? {}), tip: s.end === 'point' ? 'point' : 'open', clump: 3 }; }
    const lows = allLocks(doc).filter((l) => l.curves.some((/** @type {string} */ c) => made.includes(c)));
    return `${as === 'sheet' ? `a sheet over ${made.length} lines` : `${many(made.length, 'lock')} ${made.length > 2 ? `(${made[0]} to ${made[made.length - 1]})` : `(${made.join(', ')})`}`} in ${g.name}${g.sym ? ', which is mirrored, so as many again on the other side' : ''}, down to ${said(heightOf(head, Math.min(...lows.map((l) => l.low))))}${report.stuck ? `; ${report.stuck} found no way past the body and run through it` : ''}`;
  },
  draw(doc, s, { head }) {
    const g = into(doc, s.group), pts = s.points.map((/** @type {number[]} */ p) => offHead(head, fromCm(head, p), 0.003)), id = makeLock(doc, head, pts, { group: g, width: s.width ?? 2.5, ending: s.end, as: s.as ?? 'lock' });
    return `${id} in ${g.name}, ${said(polylineLength(sampleCurves(doc).get(id)) * 100)} cm long`;
  },
  add(doc, s, { sample }) {
    const p = /** @type {any} */ (BUILT_IN_ELEMENTS.find((x) => x.name === s.piece)), had = doc.groups.map((/** @type {any} */ g) => g.id), r = /** @type {any} */ (insertElement(doc, builtInElement(p.id, sample))); if (r.error) no(r.error);
    return `${p.about.charAt(0).toLowerCase()}${p.about.slice(1)}, as ${listed(doc.groups.filter((/** @type {any} */ g) => !had.includes(g.id)).map((/** @type {any} */ g) => g.name))}`;
  },
  scalp(doc, s, { field }) {
    if (s.off) { if (!doc.scalps?.length) no('there is no scalp cover'); const ids = doc.scalps.map((/** @type {any} */ k) => k.group); D.removeItems(doc, doc.scalps.map((/** @type {any} */ k) => k.id)); dropEmpty(doc, ids); return 'no scalp cover any more'; }
    let k = doc.scalps?.[0]; if (!k) { if (!field) no('the head couldn’t be measured, so it can’t be covered'); k = D.addScalp(doc, field).scalp; }
    if (s.front !== undefined || s.sides !== undefined || s.back !== undefined) delete k.line;
    if (s.front !== undefined) k.front = s.front; if (s.sides !== undefined) k.side = s.sides; if (s.back !== undefined) k.back = s.back; if (s.lift !== undefined) k.gap = s.lift / 100;
    return `a scalp cover down to ${said(k.front)}° in front, ${said(k.side)}° at the sides and ${said(k.back)}° at the back`;
  },
  ornament(doc, s, { head, meshes }) {
    const entry = /** @type {any} */ (LIBRARY.find((e) => e.name === s.ornament)), lines = sampleCurves(doc); let p, normal;
    if (s.lock !== undefined) {
      const l = pick(doc, s.lock)[0]; if (!l.lines.length) no(`${l.id} is a mesh: say where with \`around\` and \`down\``); const f = lineFrame(l.lines[0], s.at ?? 0.9), r = l.tube ? l.tube.r[1] : 0;
      p = f.p; normal = sub(f.p, head.centre); if (entry.kind !== 'band') p = addScaled(p, normalize(normal), r * (l.tube?.braid ? 0.9 : 0.4)); normal = normalize([normal[0], 0, normal[2]]);
    } else {
      const way = wayTo(s.around, s.down), from = atHead(head, s.around, s.down, 0.35), hit = firstHit(trianglesOf(meshes(doc)), from, scale(way, -1), 0.4);
      p = hit ? addScaled(from, way, -hit.t) : atHead(head, s.around, s.down); normal = way;
    }
    if ((doc.accessories ?? []).length >= 64) no('a hairstyle has 64 ornaments at most');
    const a = accessoryFrom(entry, p, normal, D.newId(doc, 'x')); if (s.size !== undefined) a.size = s.size / 100; if (s.color) a.colour = s.color.toLowerCase(); if (s.turn !== undefined) a.spin = s.turn; if (s.pair) a.mirror = true; clampAccessory(a);
    attachAccessory(doc, a, lines, true); (doc.accessories ||= []).push(a);
    return `${entry.name} (${a.id})${s.pair ? ', and another on the other side' : ''}, ${a.on ? `on ${a.on.ref}, moving with it` : 'on the head'}, ${said(a.size * 100)} cm`;
  },
  group(doc, s, { head }) {
    const locks = pick(doc, s.of, s.side, head), was = [...new Set(locks.map((l) => l.group))], first = D.getGroup(doc, was[0]), there = groupNamed(doc, s.name), g = there ?? D.addGroup(doc, { name: s.name.trim() }); if (!there) { Object.assign(g, D.groupColours(first)); g.sym = first.sym; g.conv = { ...first.conv }; }
    if ((doc.scalps ?? []).some((/** @type {any} */ k) => k.group === g.id)) no(`${g.name} is the scalp cover’s`); const ids = new Set(curvesOf(locks));
    for (const c of doc.curves) if (ids.has(c.id)) c.group = g.id;
    for (const w of doc.walls) if (ids.has(w.a) || ids.has(w.b)) w.group = g.id;
    for (const l of locks) for (const x of [l.tube, l.ribbon, l.mesh]) if (x) x.group = g.id;
    dropEmpty(doc, was.filter((id) => id !== g.id)); return `${locksSaid(locks)} in ${there ? '' : 'the new group '}${g.name}${g.sym ? ', which is mirrored' : ''}`;
  },
  rename(doc, s) { const g = groupNamed(doc, s.of) ?? no(`there is no group called ${JSON.stringify(s.of)}. There are: ${listed(filled(doc).map((/** @type {any} */ x) => x.name))}`), was = g.name; if (doc.groups.some((/** @type {any} */ x) => x !== g && same(x.name, s.name))) no(`there is a group ${s.name} already`); g.name = s.name.trim(); return `${was} is ${g.name} now`; },
  mirror(doc, s) { const all = pickGroups(doc, s.of, 'mirroring'); for (const g of all) g.sym = !s.off; return `${listed(all.map((/** @type {any} */ g) => g.name))} ${s.off ? 'as drawn, not mirrored' : 'mirrored to the other side'}`; },
  remove(doc, s, { head }) {
    const refs = [s.of].flat(), ids = /** @type {string[]} */ ([]), was = /** @type {string[]} */ ([]), rest = [], words = [];
    for (const r of refs) {
      const x = (doc.accessories ?? []).filter((/** @type {any} */ a) => a.id === r || same(a.name, r)), g = r === 'all' ? null : groupNamed(doc, r), k = g ? (doc.scalps ?? []).filter((/** @type {any} */ c) => c.group === g.id) : [];
      if (g) was.push(g.id); if (x.length || k.length) { ids.push(...x.map((/** @type {any} */ a) => a.id), ...k.map((/** @type {any} */ c) => c.id)); words.push(...x.map((/** @type {any} */ a) => a.name), ...k.map(() => 'the scalp cover')); } else rest.push(r);
    }
    if (rest.length) { const locks = pick(doc, rest, s.side, head); ids.push(...curvesOf(locks), ...locks.filter((l) => l.mesh).map((l) => l.id)); was.push(...locks.map((l) => l.group)); words.unshift(locksSaid(locks)); }
    D.removeItems(doc, ids); dropEmpty(doc, was); return `gone: ${listed(words)}`;
  },
  eyes(doc, _s, { clearEyes }) {
    const r = clearEyes?.(doc); if (!r) return no('this head has no eyes the check knows'); if (r.before.clear) return 'no hair was in the eyes';
    for (const [id, p] of r.moves) D.moveAnchor(doc, id, p); D.followEnds(doc);
    const id = (/** @type {any} */ l) => [...r.before.locks, ...r.after.locks].find((/** @type {any} */ x) => x.key === l.key)?.curves?.[0] ?? l.name;
    return `moved out to the side at the eyes: ${listed(r.locks.map(id), 8)}${r.cleared ? '. Nothing is in them now' : '. Some of it is still in the eyes: bend those locks or take them away'}`;
  },
});
