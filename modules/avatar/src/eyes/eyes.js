// The eyes from bundled presets (phase 1 plan §4): a preset is an eye design's template made in the Mac app's Eye
// Designer (src/assets/library/eyes/<id>/template.json and its pictures). This file turns a preset for each eye into
// the `default` state of a VRMX-A eyes document (§6.0, §6.1), reads the panel's choices back from that document, and
// changes them. Plain functions, no Vue and no store, in Node as in the browser.
//
// The mapping (plan §4):
//   irisColour (a fill)          → a `fill` layer through the picture as its mask, with a shared fill per eye
//   irisShading, irisOverlay     → `image` layers at their blend and opacity (role `overlay`)
//   highlightOverlay             → an `image` layer (role `highlight`)
//   finished (brow, eyeline, eyelash) → `baked` pictures as they are, the two halves seamed when the eyes differ
//   sclera                       → refused: the plan marks its mapping unchecked, and no bundled preset has one
// Each eye's layers carry `eye: left | right`, so one texture holds both eyes. The character's left eye is the right half
// of every eye texture (x ≥ w/2). A texture one eye's preset makes and the other's doesn't gets Spec's own art for the
// other half. The choices are read back from the document (the layers' `source`, the fills), never kept beside it.
import { decodePng, encodePng } from '@vrmxa-core/edit/png.js';
import { sha256, sha12 } from '@vrmxa-core/hash.js';
import { layerPath, bakedPath } from '@vrmxa-core/layout.js';
import { materialPicture, eyesFromArt } from '@vrmxa-core/layers/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';

export const SIDES = ['left', 'right'];
/** The side's names for a person: by the character's side, and by where it shows (DESIGN §4). */
export const SIDE_NAMES = { left: { name: 'Left eye', seen: 'Seen on your right' }, right: { name: 'Right eye', seen: 'Seen on your left' } };
/** The targets a template paints with layers, and those it gives finished. */
export const LAYER_TARGETS = ['white', 'iris', 'highlight'];
export const FINISHED_TARGETS = ['brow', 'eyeline', 'eyelash'];

// the base's eye textures by role, by the material names VRoid writes (as vrmx-core's starter eyes find them)
const EYE_MATERIALS = { white: /EyeWhite/, iris: /EyeIris/, highlight: /EyeHighlight/, brow: /FaceBrow/, eyeline: /FaceEyeline/, eyelash: /FaceEyelash/ };
const ROLE = { irisShading: 'overlay', irisOverlay: 'overlay', highlightOverlay: 'highlight' };
const LAYER_NAMES = { irisColour: 'Iris colour', irisShading: 'Iris shading', irisOverlay: 'Iris overlay', highlightOverlay: 'Highlight' };
const fillName = (side) => `irisColour-${side}`;
const clone = (v) => JSON.parse(JSON.stringify(v));
const r3 = (v) => Math.round(v * 1000) / 1000;

/** #rrggbb → [r, g, b], 0 … 1, rounded to 3 places. */
export function hexToRgb(h) {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
  if (!m) throw new Error(`not a colour: ${h}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => r3(v / 255));
}

/**
 * What the eyes need from the base (Spec): its eye targets (material and size), where each eye sits, and its own art
 * for each target, for the half of a texture one eye's preset doesn't make.
 * → { size, targets, eyes, art: { [target]: picture } }
 */
export function baseEyes(specBytes) {
  const { json } = parseGlb(specBytes);
  const targets = {}, art = {};
  for (const [t, re] of Object.entries(EYE_MATERIALS)) {
    const m = (json.materials || []).find((x) => re.test(x.name || ''));
    if (!m) continue;
    const p = materialPicture(specBytes, m.name);
    if (!p) continue;
    art[t] = p;
    targets[t] = { material: m.name };
  }
  if (!art.iris) throw new Error('the base has no iris texture');
  const size = [art.iris.width, art.iris.height];
  for (const [t, d] of Object.entries(targets)) if (art[t].width !== size[0] || art[t].height !== size[1]) d.size = [art[t].width, art[t].height];
  const eyes = eyesFromArt(art.iris);
  if (!eyes) throw new Error('no iris art in each half of the base\'s iris texture');
  return { size, targets, eyes, art };
}

/** A target's size in an eyes document. */
const sizeOf = (doc, t) => doc.targets?.[t]?.size || doc.size;

/**
 * Why a preset can't go on this eyes document, or null: its targets must be the six at the template's sizes.
 */
export function presetProblem(doc) {
  if (!doc) return null;
  for (const t of [...LAYER_TARGETS, ...FINISHED_TARGETS]) if (!doc.targets?.[t]) return `its eyes have no ${t} texture`;
  for (const t of LAYER_TARGETS) { const s = sizeOf(doc, t); if (s[0] !== 1024 || s[1] !== 512) return `its ${t} texture is ${s.join('×')}, not the presets' 1024×512`; }
  for (const t of FINISHED_TARGETS) { const s = sizeOf(doc, t); if (s[0] !== 1024 || s[1] !== 256) return `its ${t} texture is ${s.join('×')}, not the presets' 1024×256`; }
  return null;
}

/**
 * A preset, ready to use: its template, and each picture as its PNG bytes, its decoded pixels and its path in the
 * bundle's picture store (named by content, VRMX-A §6.0).
 *   files: { [file]: Uint8Array } the template's pictures
 * → { id, name, template, pictures: { [file]: { png, picture, path } } }
 */
export async function preparePreset({ id, name, template, files }) {
  if (template?.format !== 'vrmx-studio-eye-template' || template.version !== 1) throw new Error(`${name}: not an eye template version 1`);
  if (template.textures.some((t) => t.layers.some((l) => l.role === 'sclera'))) throw new Error(`${name}: a sclera colour role isn't supported yet`);
  const pictures = {};
  for (const [file, png] of Object.entries(files)) pictures[file] = { png, picture: decodePng(png), path: layerPath(sha12(await sha256(png))) };
  return { id, name, template, pictures };
}

/** A side's settings as the preset gives them: its colour, and its overlays at full strength. */
export function presetDefaults(preset) {
  const fill = preset.template.textures.flatMap((t) => t.layers).find((l) => l.fill);
  return { colour: fill ? hexToRgb(fill.colour) : null, overlay: 1, highlight: 1 };
}

// a half of a picture from `a` (x < w/2) and the other from `b`
function seam(a, b) {
  const { width: w, height: h } = a;
  const data = new Uint8ClampedArray(a.data);
  for (let y = 0; y < h; y++) data.set(b.data.subarray((y * w + w / 2) * 4, (y * w + w) * 4), (y * w + w / 2) * 4);
  return { width: w, height: h, data };
}

/**
 * The `default` state for a preset on each eye (null: Spec's own eye), with each side's settings.
 *   choice: { left: { preset, colour, overlay, highlight } | null, right: … }
 *   base: baseEyes(spec)
 * → { state, fills, pictures: Map(path → PNG bytes) }: the state's layers and baked pictures, the fills it uses, and
 *   every picture it names, to put in the bundle on Save. null when neither eye has a preset.
 */
export async function presetState(choice, base) {
  if (!choice.left && !choice.right) return null;
  const pictures = new Map();
  const specArt = {};
  const specPath = async (t) => {
    if (!specArt[t]) { const png = encodePng(base.art[t]); specArt[t] = layerPath(sha12(await sha256(png))); pictures.set(specArt[t], png); }
    return specArt[t];
  };
  const layers = [];
  const fills = {};
  for (const t of LAYER_TARGETS) {
    const makes = (side) => !!choice[side]?.preset.template.textures.find((x) => x.texture === t);
    if (!SIDES.some(makes)) continue;
    for (const side of SIDES) {
      const c = choice[side];
      if (!makes(side)) {
        if (base.art[t]) layers.push({ id: `${side}-${t}-base`, name: `Spec's ${t}`, target: t, kind: 'image', image: await specPath(t), eye: side, source: { kind: 'base' } });
        continue;
      }
      const tex = c.preset.template.textures.find((x) => x.texture === t);
      const source = { kind: 'preset', preset: c.preset.id, name: c.preset.name };
      for (const l of tex.layers) {
        const p = c.preset.pictures[l.file];
        if (!p) throw new Error(`${c.preset.name}: ${l.file} is missing`);
        pictures.set(p.path, p.png);
        const out = { id: `${side}-${l.role}`, name: LAYER_NAMES[l.role] || l.role, target: t };
        if (l.fill) {
          fills[fillName(side)] = { type: 'solid', color: (c.colour || hexToRgb(l.colour)).map(r3) };
          Object.assign(out, { kind: 'fill', fill: fillName(side), mask: p.path });
          if ((l.opacity ?? 1) !== 1) out.opacity = l.opacity;
          out.role = 'eyeColour';
        } else {
          const role = ROLE[l.role] || 'overlay';
          const strength = role === 'highlight' ? c.highlight ?? 1 : c.overlay ?? 1;
          const opacity = r3((l.opacity ?? 1) * strength);
          Object.assign(out, { kind: 'image', image: p.path });
          if ((l.blend || 'normal') !== 'normal') out.blend = l.blend;
          if (opacity !== 1) out.opacity = opacity;
          out.role = role;
        }
        out.eye = side;
        out.source = source;
        layers.push(out);
      }
    }
  }
  const baked = {};
  for (const t of FINISHED_TARGETS) {
    const pic = (side) => {
      const f = choice[side]?.preset.template.finished.find((x) => x.texture === t);
      return f ? choice[side].preset.pictures[f.file] : null;
    };
    const L = pic('left'), R = pic('right');
    if (!L && !R) continue;
    let png;
    if (L && R && L.path === R.path) png = L.png; // one preset on both eyes: its picture as it is
    else {
      // the character's right eye is the texture's left half
      const right = R?.picture || base.art[t], left = L?.picture || base.art[t];
      png = encodePng(seam(right, left));
    }
    const path = bakedPath(sha12(await sha256(png)));
    pictures.set(path, png);
    baked[t] = path;
  }
  return { state: { name: 'default', layers, ...(Object.keys(baked).length ? { baked } : {}) }, fills, pictures };
}

/**
 * The eyes document with the presets' default state: the document's other states, fills and targets are kept (a file's
 * own `confused` or `squint` stays); with no document, one is made on the base's targets. `made` is presetState's.
 * With no preset on either eye (`made` null), the default state goes back to Spec's own textures: the document goes
 * when it has nothing else, else its default keeps only its name.
 */
export function withPresetState(doc, made, base) {
  const next = doc ? clone(doc) : { format: 'vrmxa-eyes', version: 1, size: base.size, targets: clone(base.targets), eyes: clone(base.eyes), states: [] };
  const fills = Object.fromEntries(Object.entries(next.fills || {}).filter(([k]) => !/^irisColour-(left|right)$/.test(k)));
  Object.assign(fills, made?.fills || {});
  if (Object.keys(fills).length) next.fills = fills; else delete next.fills;
  const rest = (next.states || []).filter((s) => s.name !== 'default');
  if (!made) {
    if (!rest.length && !next.fills) return null;
    next.states = [{ name: 'default' }, ...rest];
    return next;
  }
  next.states = [made.state, ...rest];
  return next;
}

/** The fill-layer roles' first layer for a side in a state. */
const sideLayers = (state, side) => (state?.layers || []).filter((l) => l.eye === side);

/**
 * The panel's view of an eyes document: for each eye, the preset it shows (by the layers' `source`) and its settings.
 * → { kind: 'spec' | 'presets' | 'own', left: side | null, right: side | null, states: [names] }
 *   side: { preset, name, colour, overlay, highlight, has: { overlay, highlight } } (overlay and highlight as strengths, 0 … 1,
 *   relative to the preset's own opacity; null when the eye's preset has none)
 */
export function readEyes(doc, presets = []) {
  const states = (doc?.states || []).map((s) => s.name);
  const def = doc?.states?.find((s) => s.name === 'default');
  if (!doc || !def || (!def.layers?.length && !def.baked)) return { kind: 'spec', left: null, right: null, states };
  const read = (side) => {
    const ls = sideLayers(def, side);
    const ours = ls.filter((l) => l.source?.kind === 'preset');
    if (!ours.length) return null;
    const id = ours[0].source.preset;
    const p = presets.find((x) => x.id === id);
    const strength = (role) => {
      const l = ours.find((x) => x.role === role);
      if (!l) return null;
      const own = p?.template.textures.flatMap((t) => t.layers).find((x) => `${side}-${x.role}` === l.id)?.opacity ?? 1;
      return r3((l.opacity ?? 1) / (own || 1));
    };
    const fill = doc.fills?.[fillName(side)];
    return {
      preset: id, name: ours[0].source.name || p?.name || id,
      colour: fill?.type === 'solid' ? fill.color : null,
      overlay: strength('overlay'), highlight: strength('highlight'),
      has: { overlay: ours.some((l) => l.role === 'overlay'), highlight: ours.some((l) => l.role === 'highlight') },
    };
  };
  const left = read('left'), right = read('right');
  return { kind: left || right ? 'presets' : 'own', left, right, states };
}

/**
 * The eyes document with one eye's settings changed, nothing else (no picture changes: the colour is the fill, the
 * strengths the layers' opacity). changes: { colour: [r, g, b], overlay: 0 … 1, highlight: 0 … 1 }
 *   presets: the prepared presets (for each layer's own opacity, which a strength scales)
 */
export function withSideSettings(doc, side, changes, presets = []) {
  const next = clone(doc);
  const def = next.states.find((s) => s.name === 'default');
  const ours = sideLayers(def, side).filter((l) => l.source?.kind === 'preset');
  if (!ours.length) throw new Error(`the ${side} eye has no preset to change`);
  const p = presets.find((x) => x.id === ours[0].source.preset);
  if (changes.colour !== undefined) {
    const c = changes.colour;
    if (!(Array.isArray(c) && c.length === 3 && c.every((v) => Number.isFinite(v) && v >= 0 && v <= 1))) throw new Error('an iris colour is [r, g, b], each 0 to 1');
    if (!next.fills?.[fillName(side)]) throw new Error(`the ${side} eye's preset has no iris colour`);
    next.fills[fillName(side)] = { type: 'solid', color: c.map(r3) };
  }
  for (const role of ['overlay', 'highlight']) {
    if (changes[role] === undefined) continue;
    const v = changes[role];
    if (!(Number.isFinite(v) && v >= 0 && v <= 1)) throw new Error(`${role} strength is 0 to 1`);
    const ls = ours.filter((l) => l.role === role);
    if (!ls.length) throw new Error(`the ${side} eye's preset has no ${role}`);
    for (const l of ls) {
      const own = p?.template.textures.flatMap((t) => t.layers).find((x) => `${side}-${x.role}` === l.id)?.opacity ?? 1;
      const o = r3(own * v);
      if (o === 1) delete l.opacity; else l.opacity = o;
    }
  }
  return next;
}

/** Every picture an appearance document names (layers' pictures and masks, states' baked). */
export function picturesNamed(doc) {
  const out = new Set();
  const add = (p) => { if (typeof p === 'string') out.add(p); };
  for (const s of doc?.states || []) {
    for (const l of s.layers || []) { add(l.image); add(l.mask); for (const p of Object.values(l.images || {})) add(p); for (const p of Object.values(l.masks || {})) add(p); }
    for (const [k, p] of Object.entries(s.baked || {})) if (k !== 'of') add(p);
  }
  for (const l of doc?.layers || []) { add(l.image); add(l.mask); for (const p of Object.values(l.images || {})) add(p); for (const p of Object.values(l.masks || {})) add(p); }
  return out;
}

// ---- eye states from presets (expression states plan, step 3's gap) ------------------------------------------------
// An expression state (VRMX-A §6.4) may show its eyes from a bundled preset: the editor makes a named eye state in the
// eyes document (§6.1) from the preset on both eyes and the state names it. It carries the iris and the highlight only
// (the brow, eyeline and eyelash stay the character's own), hides the highlight when the preset has none, and has a
// fill of its own (`<name>-irisColour`), so changing the default eyes never changes it. Its layers' `source` says which
// expression state it was made for, so the editor can tell its own from a file's.

/** The eye state's fill. */
export const stateFillName = (name) => `${name}-irisColour`;

/** Whether an eye state was made by the editor from a preset for an expression state (and which: `source.state`). */
export function presetEyeStateOf(eyeState) {
  const l = (eyeState?.layers || []).find((x) => x.source?.kind === 'preset' && typeof x.source.state === 'string');
  return l ? { preset: l.source.preset, name: l.source.name, state: l.source.state, band: l.source.band || null } : null;
}

/**
 * A named eye state from a preset on both eyes.
 *   preset: a prepared preset; colour: [r, g, b] or null (the preset's own)
 *   o: { name, kind (or null), state, band (or null) }
 * → { state, fills, pictures: Map(path → PNG bytes) }
 */
export async function presetEyeState(preset, colour, base, { name, kind = null, state, band = null }) {
  const side = { preset, ...presetDefaults(preset), ...(colour ? { colour } : {}) };
  const made = await presetState({ left: side, right: side }, base);
  const fill = stateFillName(name);
  const layers = made.state.layers
    .filter((l) => l.source?.kind === 'preset')
    .map((l) => {
      const out = { ...l, source: { ...l.source, state, ...(band ? { band } : {}) } };
      if (out.kind === 'fill') out.fill = fill;
      return out;
    });
  const colourOf = Object.values(made.fills)[0];
  const pictures = new Map([...made.pictures].filter(([p]) => layers.some((l) => l.image === p || l.mask === p)));
  const hide = layers.some((l) => l.target === 'highlight') ? [] : ['highlight'];
  const s = { name, ...(kind ? { kind } : {}), layers, ...(hide.length ? { hide } : {}) };
  return { state: s, fills: colourOf ? { [fill]: colourOf } : {}, pictures };
}

/**
 * The eyes document with an eye state put in (replacing one of the same name) or taken out (`made` null, by `name`),
 * and its fill with it. With no document, one is made on the base's targets with a bare `default`. A document left
 * with only a bare `default` and no fills goes (null), as withPresetState's does.
 */
export function withEyeState(doc, made, base, name = made?.state.name) {
  const next = doc ? clone(doc) : { format: 'vrmxa-eyes', version: 1, size: base.size, targets: clone(base.targets), eyes: clone(base.eyes), states: [{ name: 'default' }] };
  const at = next.states.findIndex((s) => s.name === name);
  const fills = { ...(next.fills || {}) };
  delete fills[stateFillName(name)];
  if (made) {
    if (at > 0) next.states[at] = made.state; else next.states.push(made.state);
    Object.assign(fills, made.fills);
  } else if (at > 0) next.states.splice(at, 1);
  if (Object.keys(fills).length) next.fills = fills; else delete next.fills;
  const def = next.states[0];
  if (next.states.length === 1 && !next.fills && !def.layers?.length && !def.baked && !def.hide && !def.morphs) return null;
  return next;
}

/** A free name for an eye state: `want`, or `want-2`, `want-3` … when the document has a state of that name the editor didn't make for `owner`. */
export function freeEyeStateName(doc, want, owner) {
  const taken = (n) => {
    const s = (doc?.states || []).find((x) => x.name === n);
    if (!s) return false;
    const o = presetEyeStateOf(s);
    return !(o && o.state === owner.state && (o.band || null) === (owner.band || null));
  };
  let n = want, i = 2;
  while (taken(n)) n = `${want}-${i++}`;
  return n;
}
