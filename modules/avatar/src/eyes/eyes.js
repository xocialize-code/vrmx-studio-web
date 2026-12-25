// The eyes from presets (phase 1 plan §4): a preset is an eye design's template made in the Mac app's Eye Designer, one
// of the bundled ones (src/assets/library/eyes/<id>/template.json and its pictures) or one of the person's own (host-eyes.js). This file turns a preset for each eye into
// the `default` state of a VRMX-A eyes document (§6.0, §6.1), reads the panel's choices back from that document, and
// changes them. Plain functions, no Vue and no store, in Node as in the browser.
//
// The mapping (plan §4):
//   irisColour (a fill)          → a `fill` layer through the picture as its mask, with a shared fill per eye
//   irisShading, irisOverlay     → `image` layers at their blend and opacity (role `overlay`)
//   highlightOverlay             → an `image` layer (role `highlight`)
//   finished (brow, eyeline, eyelash) → `baked` pictures as they are, the two halves seamed when the eyes differ
//   sclera                       → an `image` layer (role `sclera`) with the design's colour multiplied into its greys, as the Mac does it: on the
//                                  8-bit values, so an `adjust` layer, which multiplies in linear light, would come out darker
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
const ROLE = { sclera: 'sclera', irisShading: 'overlay', irisOverlay: 'overlay', highlightOverlay: 'highlight' };
const LAYER_NAMES = { sclera: 'Eye white', irisColour: 'Iris colour', irisShading: 'Iris shading', irisOverlay: 'Iris overlay', highlightOverlay: 'Highlight' };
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
 * An eye white in greys gets its colour here, so that what is kept is the picture as it is seen.
 * → { id, name, template, pictures: { [file]: { png, picture, path } } }
 */
export async function preparePreset({ id, name, template, files }) {
  if (template?.format !== 'vrmx-studio-eye-template' || template.version !== 1) throw new Error(`${name}: not an eye template version 1`);
  const pictures = {};
  for (const [file, bytes] of Object.entries(files)) {
    let png = bytes, picture = decodePng(png);
    const of = template.textures.find((t) => t.layers.some((l) => l.file === file)), finished = !of && template.finished.some((f) => f.file === file);
    const [w, h] = of ? [1024, 512] : finished ? [1024, 256] : [picture.width, picture.height];
    if (picture.width !== w || picture.height !== h) throw new Error(`${name}: its ${file.replace(/\.png$/, '')} picture is ${picture.width} × ${picture.height} pixels, and the character's is ${w} × ${h}`);
    const white = of?.layers.find((l) => l.file === file && l.role === 'sclera'), colour = white?.colour && hexToRgb(white.colour);
    if (colour && colour.some((v) => v < 1)) { picture = tinted(picture, colour); png = encodePng(picture); }
    pictures[file] = { png, picture, path: layerPath(sha12(await sha256(png))) };
  }
  return { id, name, template, pictures, covered: isCovered(template, pictures) };
}

/** Whether the iris is drawn over its colour, so that the colour only shows once the shading is made weaker: a design painted without role folders. */
function isCovered(template, pictures) {
  const layers = template.textures.flatMap((t) => t.layers), fill = layers.find((l) => l.fill), over = layers.find((l) => l.role === 'irisOverlay' && l.blend === 'normal' && (l.opacity ?? 1) > 0.99);
  if (!fill || !over) return false;
  const a = pictures[fill.file].picture.data, b = pictures[over.file].picture.data;
  for (let i = 3; i < a.length; i += 4) if (a[i] > 32 && b[i] < a[i] - 32) return false;
  return true;
}

/** Whether two prepared presets look the same: the same layers, put together the same way, of the same pictures. */
export function sameLook(a, b) {
  const parts = (p) => [...p.template.textures.flatMap((t) => t.layers.map((l) => [`${t.texture} ${l.role} ${l.blend} ${l.opacity ?? 1} ${l.fill ? l.colour?.toLowerCase() : ''}`, p.pictures[l.file].picture])), ...p.template.finished.map((f) => [f.texture, p.pictures[f.file].picture])].sort(([x], [y]) => (x < y ? -1 : 1));
  const of = parts(a), and = parts(b);
  return of.length === and.length && of.every(([what, one], i) => { const [other, two] = and[i]; return what === other && one.data.length === two.data.length && one.data.every((v, k) => v === two.data[k]); });
}

const tinted = ({ width, height, data }, colour) => ({ width, height, data: data.map((v, i) => (i % 4 === 3 ? v : Math.round(v * colour[i % 4]))) });

/**
 * What an eye shows in a document, as a preset again: for the eye that is kept when the other one changes, where the design it came from may have been painted on since, or isn't in this app.
 *   read: (path) => its PNG bytes
 * → a prepared preset, its layers at the strength they have now
 */
export function presetFrom(doc, side, read) {
  const def = doc.states.find((s) => s.name === 'default'), ours = sideLayers(def, side).filter((l) => l.source?.kind === 'preset'), { preset: id, name } = ours[0].source, pictures = {}, textures = [];
  const keep = (path) => { if (!pictures[path]) { const png = read(path); if (!png) throw new Error(`picture not found: ${path}`); pictures[path] = { png, picture: decodePng(png), path }; } return path; };
  for (const l of ours) {
    if (!textures.some((t) => t.texture === l.target)) textures.push({ texture: l.target, layers: [] });
    textures.find((t) => t.texture === l.target).layers.push({ role: l.id.slice(side.length + 1), file: keep(l.mask ?? l.image), blend: l.blend ?? 'normal', opacity: l.opacity ?? 1, ...(l.kind === 'fill' && { fill: true, colour: '#ffffff' }) });
  }
  const finished = FINISHED_TARGETS.filter((t) => typeof def.baked?.[t] === 'string').map((t) => ({ texture: t, file: keep(def.baked[t]) }));
  return { id, name, template: { format: 'vrmx-studio-eye-template', version: 1, textures, finished }, pictures };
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
      const from = { kind: 'preset', preset: c.preset.id, name: c.preset.name };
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
        // its own opacity, which a strength scales: a design of somebody's own isn't there to ask when the file is opened again
        out.source = l.fill || (l.opacity ?? 1) === 1 ? from : { ...from, opacity: l.opacity };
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

/** A layer's own opacity, at full strength: kept with it, or, in a file from before it was, the preset's. */
const ownOpacity = (l, side, p) => l.source?.opacity ?? p?.template.textures.flatMap((t) => t.layers).find((x) => `${side}-${x.role}` === l.id)?.opacity ?? 1;

/**
 * The panel's view of an eyes document: for each eye, the preset it shows (by the layers' `source`) and its settings.
 * → { kind: 'spec' | 'presets' | 'own', left: side | null, right: side | null, states: [names] }
 *   side: { preset, name, colour, overlay, highlight, has: { overlay, highlight } } (overlay and highlight as strengths, 0 … 1,
 *   relative to the preset's own opacity; null when the eye's preset has none); `covered` once its iris is drawn over its colour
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
      return r3((l.opacity ?? 1) / (ownOpacity(l, side, p) || 1));
    };
    const fill = doc.fills?.[fillName(side)];
    return {
      preset: id, name: ours[0].source.name || p?.name || id,
      colour: fill?.type === 'solid' ? fill.color : null,
      overlay: strength('overlay'), highlight: strength('highlight'),
      has: { overlay: ours.some((l) => l.role === 'overlay'), highlight: ours.some((l) => l.role === 'highlight') },
      ...(p?.covered && { covered: true }),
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
      const o = r3(ownOpacity(l, side, p) * v);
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


// ---- a state's own eyes (VRMX-A §6.4, D43) ------------------------------------------------------------------------
// The Eyes panel edits a state's eyes as it edits the character's: the same documents, made by the same functions. A
// state's eyes document holds one state, `default`, and every picture it names sits in the state's folder
// (`appearance/states/<state>/<sha12>.png`, named by content as the shared store names them).

/** The file a state's own eyes go in: `eyes.json` for the state itself, `eyes-<band>.json` for a band. */
export const stateEyesFile = (state, band = null) => `appearance/states/${state}/${band ? `eyes-${band}` : 'eyes'}.json`;

/**
 * A state's eyes document to start from: the character's own eyes (its default state, fills, targets), so an eye the
 * state doesn't change shows as the character's. With no eyes document, one on the base's targets with a bare default.
 */
export function stateEyesStart(charEyes, base) {
  if (!charEyes) return { format: 'vrmxa-eyes', version: 1, size: base.size, targets: clone(base.targets), eyes: clone(base.eyes), states: [{ name: 'default' }] };
  const next = clone(charEyes);
  next.states = [next.states.find((s) => s.name === 'default') || { name: 'default' }];
  return next;
}

/**
 * The eyes document with every picture moved into a state's folder (the same content name), and the pictures under
 * their new paths. `read` gives a picture's bytes by its path.
 * → { doc, pictures: Map(path → PNG bytes) }
 */
export function intoStateFolder(doc, state, read) {
  const folder = `appearance/states/${state}/`;
  const pictures = new Map();
  const move = (p) => {
    if (typeof p !== 'string' || p.startsWith(folder)) return p;
    const name = p.split('/').pop();
    const to = `${folder}${name}`;
    if (!pictures.has(to)) {
      const bytes = read(p);
      if (!bytes) throw new Error(`picture not found: ${p}`);
      pictures.set(to, bytes);
    }
    return to;
  };
  const next = clone(doc);
  for (const s of next.states || []) {
    for (const l of s.layers || []) {
      if (l.image) l.image = move(l.image);
      if (l.mask) l.mask = move(l.mask);
      for (const k of Object.keys(l.images || {})) l.images[k] = move(l.images[k]);
      for (const k of Object.keys(l.masks || {})) l.masks[k] = move(l.masks[k]);
    }
    for (const k of Object.keys(s.baked || {})) if (k !== 'of') s.baked[k] = move(s.baked[k]);
  }
  return { doc: next, pictures };
}
