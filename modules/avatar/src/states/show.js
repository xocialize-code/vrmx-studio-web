// What the stage shows for an expression state (VRMX-A 0.40 §6.4): the state's face as VRM morph binds on the model the
// stage loaded, the eye state to show, the mouth state and whether the stage can show it, and the blush. Plain
// functions over vrmx-core's states module, so they run in Node (the tests) as in the browser.
//
//   stateShow('angry', 0.8, { doc, json, eyesDoc, mouthDoc }) →
//     { look, binds, parts, missing, eyes, mouth, blush }
//   createStateEyes(read) → (eyesDoc, eyes, baseTargets) → { pictures, hide } for an eye state other than the default
import { stateLook, faceBinds, stateMouthState, STATES, STATE_TABLE, DEFAULT_INTENSITY, BANDS, bandOf, ALIASES, STATE_BLUSH_COLOUR } from '@vrmxa-core/states/index.js';
import { blushOn, SHAPES } from '@vrmxa-core/edit/face.js';
import { EYE_STATE_KINDS } from '@vrmxa-core/layers/documents.js';
import { ANIMATION_SLOTS } from '@vrmxa-core/vocab.js';
import { findEyeState, flattenEyes, eyeStateTextures } from '@vrmxa-core/layers/index.js';
import { decodePng } from '@vrmxa-core/edit/png.js';

export { STATES, STATE_TABLE, DEFAULT_INTENSITY, BANDS, bandOf };

/** The states in our words, for menus and the panel. */
export const STATE_NAMES = Object.freeze({ default: 'Default', happy: 'Happy', angry: 'Angry', sad: 'Sad', confused: 'Confused', love: 'Love', scared: 'Scared' });

/** Voice labels for the panel: the table's and the alias table's (the audio profile's emotion labels they use). */
export const VOICE_LABELS = Object.freeze([...new Set([...Object.values(STATE_TABLE).map((t) => t.voice?.label), ...Object.values(ALIASES).map((a) => a.voice)].filter(Boolean))].sort());
/** Voice styles offered (any other may be typed): the table's `warm`, and the audio profile's common ones. */
export const VOICE_STYLES = Object.freeze(['warm', 'calm', 'serious', 'soft', 'whisper', 'excited', 'cold']);
/** Eye state kinds (VRMX-A §6.1, D39), and the animation slots a state may play (§8.2). */
export { EYE_STATE_KINDS, ANIMATION_SLOTS };

/** The blush colour the stage uses for a state when the character's edit document gives none (white is no blush). */
export const BLUSH_COLOUR = STATE_BLUSH_COLOUR;

/** The character's own blush strength from its edit document: 0 when it has none (a white colour, or 0). */
export function restBlush(edits) {
  const face = edits?.face;
  return face && blushOn(face) ? (face.shapes?.blush ?? SHAPES.blush.def) : 0;
}

/**
 * What a state, or one of its bands, has for a key: its own value, else what it inherits (a band: the state's own; the
 * state: §6.4's table for `face`, nothing for `blush`, which is then the character's own). The Face and Skin panels show
 * this in state context, and a change writes the whole key.
 * → { value, own } (`own`: set here)
 * @param {Record<string, any>} states
 * @param {string} name
 * @param {'low' | 'high' | null} band
 * @param {'face' | 'blush'} key
 */
export function stateKeyOf(states, name, band, key) {
  const own = states?.[name] || {};
  const scope = band ? own.bands?.[band] || {} : own;
  if (key in scope) return { value: scope[key], own: true };
  if (band && key in own) return { value: own[key], own: false };
  return { value: key === 'face' ? STATE_TABLE[name]?.face ?? null : null, own: false };
}

/**
 * Which eye state a state's `eyes` asks for, in an eyes document (§6.4 `eyes`): a name, `{ kind }` (the first state of
 * that kind; an alias's kind falls back to `else`), the state's own eyes document (`{ file, document }`, D43), or the
 * state's own art `{ baked, hide }`.
 * → { name } (a state of the eyes document other than `default`), { doc, file } (its own eyes document), { baked, hide }
 *   (own art), or null (the default eyes)
 */
export function resolveEyes(eyes, eyesDoc) {
  if (eyes == null) return null;
  if (typeof eyes === 'object' && typeof eyes.file === 'string') return eyes.document ? { doc: eyes.document, file: eyes.file } : null;
  if (typeof eyes === 'string') return eyes !== 'default' && findEyeState(eyesDoc, { name: eyes }) ? { name: eyes } : null;
  if (typeof eyes === 'object' && eyes.baked) return { baked: eyes.baked, hide: Array.isArray(eyes.hide) ? eyes.hide : [] };
  if (typeof eyes === 'object' && typeof eyes.kind === 'string') {
    const s = findEyeState(eyesDoc, { kind: eyes.kind });
    if (s) return s.name === 'default' ? null : { name: s.name };
    return 'else' in eyes ? resolveEyes(eyes.else, eyesDoc) : null;
  }
  return null;
}

/**
 * What showing a state at an intensity puts on the stage.
 * - `binds`: the face (VRM morph binds on `json`, the model the stage loaded), at full weight: the stage shows them at
 *   the intensity, as VRM shows an expression at its weight.
 * - `parts`: the eye state's face shapes and the mouth state's shapes, shown whole while they are switched on (above
 *   0.5, or within a band that names them).
 * - `eyes`: the eye state to show (`resolveEyes`), only while switched on.
 * - `mouth`: { name, shown, found, shapes, file? } — `shapes` is false for a mouth state made of offsets, which the
 *   stage can't show yet; `file` is the state's own mouth document (D44, `mouth: { file, document }`).
 * - `blush`: 0 … 1, from the character's own (`rest`, restBlush) to the state's with the intensity, as avatar.vrm's colour
 *   bind does (D45); or null for the character's own.
 * @param {string} state
 * @param {number} intensity
 * @param {{ doc?: any, json: any, eyesDoc?: any, mouthDoc?: any, rest?: number }} o
 */
export function stateShow(state, intensity, { doc = null, json, eyesDoc = null, mouthDoc = null, rest = 0 }) {
  const look = stateLook(state, intensity, { doc, rest });
  let mouth = null, mouthState = null;
  if (look.mouth && typeof look.mouth === 'object' && typeof look.mouth.file === 'string') {
    // the state's own mouth document (D44): its second state is what the state shows
    mouthState = look.mouth.document ? stateMouthState(look.mouth.document) : null;
    const m = mouthState;
    mouth = { name: m?.name || null, file: look.mouth.file, shown: look.showMouth && !!m, found: !!m, shapes: !!m && !m.offsets };
  } else if (look.mouth) {
    mouthState = (mouthDoc?.states || []).find((s) => s.name === look.mouth) || null;
    const m = mouthState;
    mouth = { name: look.mouth, shown: look.showMouth && !!m, found: !!m, shapes: !!m && !m.offsets && !!m.morphs };
  }
  const face = faceBinds(look.face, json, { mouthFree: look.mouthFree });
  const eyes = look.showEyes ? resolveEyes(look.eyes, eyesDoc) : null;
  const extra = {};
  const add = (morphs) => { for (const [k, v] of Object.entries(morphs || {})) if (Number.isFinite(v)) extra[k] = (extra[k] || 0) + v; };
  if (eyes?.name) add(findEyeState(eyesDoc, { name: eyes.name })?.morphs);
  if (eyes?.doc) add(eyes.doc.states?.[0]?.morphs);
  if (mouth?.shown && mouth.shapes) add(mouthState?.morphs);
  const parts = Object.keys(extra).length ? faceBinds({ morphs: extra }, json) : { binds: [], missing: [] };
  return { look, binds: face.binds, parts: parts.binds, missing: [...face.missing, ...parts.missing], eyes, mouth, blush: look.blush };
}

/**
 * The finished textures for an eye state other than the default, by material name, and the materials it hides (§6.1
 * "Showing a state"): a state of the eyes document flattened by vrmx-core, or a state's own art (`baked`, pictures in
 * the state's folder or not yet saved), each target it leaves out as in `default`. Flattened once per document and
 * state (documents are never changed in place, so the document itself is the key).
 * @param {(path: string) => Uint8Array | null} read  a picture's PNG bytes by its path
 */
export function createStateEyes(read) {
  const decoded = new Map();
  const load = (path) => {
    if (!decoded.has(path)) {
      const bytes = read(path);
      if (!bytes) throw new Error(`picture not found: ${path}`);
      decoded.set(path, decodePng(bytes));
    }
    return decoded.get(path);
  };
  let cacheDoc = null;
  const cache = new Map();
  const own = new WeakMap(); // a state's own eyes document → its textures (documents are never changed in place)
  /**
   * @param {any} eyesDoc  the eyes document (null: Spec's own eyes)
   * @param {{ name?: string, doc?: any, baked?: Record<string, string>, hide?: string[] } | null} eyes  resolveEyes' answer
   * @param {Record<string, { material: string }>} baseTargets  the base's eye targets, for own art when there is no eyes document
   * → { pictures: { [material]: picture }, hide: [material] }; empty for the default eyes
   */
  return function stateEyes(eyesDoc, eyes, baseTargets = {}) {
    if (!eyes) return { pictures: {}, hide: [] };
    if (eyes.doc) {
      // the state's own eyes document (D43): its default flattened; a target it leaves out keeps the character's
      if (!own.has(eyes.doc)) {
        const flat = flattenEyes(eyes.doc, load, { states: ['default'] });
        own.set(eyes.doc, eyeStateTextures(eyes.doc, flat, 'default'));
      }
      const t = own.get(eyes.doc);
      return { pictures: { ...t.pictures }, hide: [...t.hide] };
    }
    if (cacheDoc !== eyesDoc) { cacheDoc = eyesDoc; cache.clear(); }
    if (eyes.name) {
      if (!cache.has(eyes.name)) {
        const flat = flattenEyes(eyesDoc, load, { states: eyes.name === 'default' ? ['default'] : ['default', eyes.name] });
        cache.set(eyes.name, eyeStateTextures(eyesDoc, flat, eyes.name));
      }
      const t = cache.get(eyes.name);
      return { pictures: { ...t.pictures }, hide: [...t.hide] };
    }
    const targets = eyesDoc?.targets || baseTargets;
    const pictures = {};
    for (const [t, path] of Object.entries(eyes.baked || {})) {
      const material = targets[t]?.material;
      if (material && typeof path === 'string') pictures[material] = load(path);
    }
    const hide = (eyes.hide || []).map((t) => targets[t]?.material).filter(Boolean);
    return { pictures, hide };
  };
}
