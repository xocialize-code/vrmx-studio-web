// What the look's panels offer: the edit document's controls (vrmx-core `edit/`, EDITS.md) grouped as the design draws
// them (docs/avatar/DESIGN.md §4), with names in our words. Plain data and plain functions, no Vue and no store, so a
// native panel on the Mac can be built from the same table (DESIGN §8) and the tests can read it in Node.
//
// Ported from VRMXA Avatar Studio's look table (app/src/character/look.js: FACE_WORK, HEAD_PICKS, BODY_WORK,
// BODY_PRESETS), split into the design's panels: Body; Face (head shape, the face's shapes, the resting face but the
// mouth); Skin (skin tone, blush, the colours of eyebrows and eyeline); Mouth (the resting mouth and teeth, its colour); Eyes (the iris size here; the presets and their colours are
// the eyes document's, eyes/eyes.js). The measurements go to Save (step 7).
import { FACE_SHAPES, BODY_SLIDERS, BONE_ROLES, FIGURES } from '@vrmxa-core/edit/index.js';

const shape = (key, label) => {
  const s = FACE_SHAPES[key];
  return { key, path: `face.shapes.${key}`, label, min: s.min, max: s.max, def: s.def ?? 0, centred: s.min < 0 };
};
// each slider's range is vrmx-core's (Bust Size goes on to 1.5, Waist Size to 2, EDITS.md §4); the mark is at 0, the body as it came
const body = (key, label) => ({ key, path: `body.${key}`, label: label || BODY_SLIDERS[key].label, min: BODY_SLIDERS[key].min, max: BODY_SLIDERS[key].max, def: 0, centred: true, origin: 0 });
const colour = (role, label, caption) => ({ role, path: `face.colors.${role}`, label, caption, def: [1, 1, 1] });

/** Body: the 20 sliders in five groups; the first two open. */
export const BODY_GROUPS = [
  { id: 'build', name: 'Height and build', open: true, sliders: [body('height', 'Height'), body('physique', 'Female / male physique'), body('slender', 'Slender')] },
  { id: 'head', name: 'Head and neck', open: true, sliders: [body('headSize', 'Head size'), body('headWidth', 'Head narrow / wide'), body('neckLength', 'Neck length'), body('neckWidth', 'Neck width')] },
  { id: 'arms', name: 'Shoulders and arms', sliders: [body('shoulderWidth', 'Shoulder width'), body('armLength', 'Arm length'), body('handSize', 'Hand size')] },
  { id: 'chest', name: 'Chest and waist', sliders: [body('chestLength', 'Upper body length'), body('chestSize', 'Chest size'), body('bustSize', 'Bust size'), body('bustY', 'Bust up / down'), body('bustOpen', 'Bust open / close'), body('waistLength', 'Waist length'), body('waistSize', 'Waist size')] },
  { id: 'legs', name: 'Hips and legs', sliders: [body('hipSize', 'Hip size'), body('legLength', 'Leg length'), body('footSize', 'Foot size')] },
];

// what a published figure's tile says and how it is drawn (`scale`: wider, taller); its name and values are vrmx-core's
const PUBLISHED = {
  spec: { id: 'neutral', about: 'The android: Spec\'s own body', scale: [1, 1] },
  'spec-f': { about: 'Female: the proportions sewing patterns are drawn for, with Spec\'s long legs', scale: [0.94, 1.04] },
  'spec-m': { about: 'Male, provisional: the lengths of his upper body are an estimate', scale: [1.14, 1.05] },
};

/**
 * Starting figures: first the published ones (VRMX-A §5.1, D52), read from vrmx-core's list, then this app's own, values
 * of the body sliders. Spec keeps the id `neutral` it has always had here. Female and Male are from before Spec-F and
 * Spec-M: a character made on one is still known by it, but they are no longer offered (`old`).
 */
export const BODY_PRESETS = [
  ...FIGURES.map((f) => ({ id: f.id, name: f.name, about: f.note, scale: [1, 1], ...PUBLISHED[f.id], values: f.body, published: true })),
  { id: 'slender', name: 'Slender', about: 'Slimmer all over', scale: [0.82, 1], values: { slender: 0.6 } },
  { id: 'tall', name: 'Tall', about: 'Taller, with longer legs', scale: [0.95, 1.1], values: { height: 0.7, legLength: 0.4 } },
  { id: 'petite', name: 'Petite', about: 'Smaller, with shorter legs', scale: [0.88, 0.86], values: { height: -0.7, headSize: 0.3, legLength: -0.2 } },
  { id: 'female', name: 'Female', old: true, about: 'Fuller bust, narrower waist. From before Spec-F', scale: [0.9, 0.97], values: { physique: -0.6, bustSize: 0.7, shoulderWidth: -0.3, waistSize: -0.3, height: -0.1 } },
  { id: 'male', name: 'Male', old: true, about: 'Broader and taller. From before Spec-M', scale: [1.1, 1.04], values: { physique: 1, bustSize: -1, shoulderWidth: 0.6, height: 0.5, neckWidth: 0.4, handSize: 0.3, footSize: 0.3, waistSize: 0.3 } },
];

/** The figures to choose from: an old one only while the character stands on it (its id, from presetOf). */
export const offeredPresets = (now = null) => BODY_PRESETS.filter((p) => !p.old || p.id === now);

/** A preset as one step of changes: its values, and every other body slider back to Spec's. */
export const presetChanges = (p) => Object.keys(BODY_SLIDERS).map((k) => [`body.${k}`, p.values[k] ?? null]);

/** Which preset the body matches, if any (its id), else null. */
export function presetOf(bodyValues = {}) {
  const v = (k) => bodyValues?.[k] ?? 0;
  return BODY_PRESETS.find((p) => Object.keys(BODY_SLIDERS).every((k) => Math.abs(v(k) - (p.values[k] ?? 0)) < 1e-3))?.id ?? null;
}

/** Head shapes to pick (EDITS.md §3.5), each drawn as a simple outline (the old studio's drawings). */
export const HEAD_PICKS = [
  { id: 'spec', name: 'Spec', d: 'M50 8C74 8 86 28 86 50C86 74 70 92 50 92C30 92 14 74 14 50C14 28 26 8 50 8Z' },
  { id: 'egg', name: 'Blank egg', d: 'M50 6C72 6 84 30 84 52C84 76 68 94 50 94C32 94 16 76 16 52C16 30 28 6 50 6Z' },
  { id: 'round', name: 'Round', d: 'M50 10C76 10 90 30 90 52C90 76 72 90 50 90C28 90 10 76 10 52C10 30 24 10 50 10Z' },
  { id: 'oval', name: 'Oval', d: 'M50 4C70 4 80 28 80 50C80 78 66 96 50 96C34 96 20 78 20 50C20 28 30 4 50 4Z' },
  { id: 'heart', name: 'Heart', d: 'M50 8C76 8 88 26 88 46C88 66 66 94 50 94C34 94 12 66 12 46C12 26 24 8 50 8Z' },
  { id: 'square', name: 'Square', d: 'M50 8C76 8 86 24 86 46C86 72 80 90 50 90C20 90 14 72 14 46C14 24 24 8 50 8Z' },
];

/** Face: the face's shapes in four groups; the first two open. The resting face follows them (Spec's own morphs). */
export const FACE_GROUPS = [
  { id: 'head', name: 'Head', open: true, sliders: [shape('canvas', 'From blank egg to head shape'), shape('headFemale', 'Head shape, female'), shape('headMale', 'Head shape, male'),
    shape('faceRound', 'Round face'), shape('headWidth', 'Head width'), shape('headHeight', 'Head height'), shape('headDepth', 'Head depth'), shape('forehead', 'Forehead')] },
  { id: 'lower', name: 'Lower face', open: true, sliders: [shape('cheekbone', 'Cheekbone width'), shape('jawSize', 'Jaw size'), shape('chinSlim', 'Chin slim'), shape('chinLength', 'Chin tip, up or down')] },
  { id: 'nose', name: 'Nose', sliders: [shape('noseY', 'Nose position'), shape('noseSize', 'Nose size'), shape('noseWidth', 'Nose width'),
    shape('noseTipY', 'Nose tip, up or down'), shape('noseTipZ', 'Nose tip, forward or back'), shape('noseBridge', 'Nose bridge width')] },
  { id: 'cheeks', name: 'Cheeks', sliders: [shape('cheekZ', 'Cheekbones, forward or back'), shape('cheekFull', 'Full or sunken cheeks')] },
];

/** The resting face's groups, by the morph key's prefix (EDITS.md §3.1). */
export const MORPH_GROUP_NAMES = { BRW: 'Eyebrows', EYE: 'Eyes', MTH: 'Mouth', HA: 'Teeth', ALL: 'Whole face' };

/** The resting face's sliders, grouped, from Spec's offered morphs ([{ key, group, label }]). */
export function morphGroups(morphs = []) {
  const out = new Map();
  for (const m of morphs) {
    if (!out.has(m.group)) out.set(m.group, { id: m.group, name: MORPH_GROUP_NAMES[m.group] || m.group, sliders: [] });
    out.get(m.group).sliders.push({ key: m.key, path: `face.morphs.${m.key}`, label: m.label, min: 0, max: 1, def: 0, centred: false });
  }
  return [...out.values()];
}

/** Skin: the skin tone and blush, then the colours drawn on the face. Each colour tints the part as Spec draws it. */
export const SKIN_COLOURS = [colour('skin', 'Skin tone')];
export const BLUSH = { colour: colour('cheek', 'Blush colour', 'White is no blush'), strength: shape('blush', 'Blush strength') };
export const FACE_COLOURS = [colour('brow', 'Eyebrows'), colour('eyeline', 'Eyeline')];
/** The mouth's colour, in the Mouth panel. */
export const MOUTH_COLOUR = colour('mouth', 'Mouth colour');
/** The resting face's shape groups the Mouth panel owns (the mouth and the teeth); the Face panel has the rest. */
export const MOUTH_GROUPS = ['MTH', 'HA'];
export const isMouthShape = (m) => MOUTH_GROUPS.includes(m.group);

/** The iris size (the edit document's `face.bones.iris`), on the Eyes panel. The eyes' colours are the presets' (plan §4). */
export const IRIS_SIZE = { key: 'iris', path: 'face.bones.iris', label: 'Iris size', min: BONE_ROLES.iris.min, max: BONE_ROLES.iris.max, def: BONE_ROLES.iris.def, centred: true };

/** The rail's look panels in order, with their icons and the view each opens with (DESIGN §3, §4). */
export const LOOK_PANELS = [
  { id: 'body', name: 'Body', icon: 'person-standing', view: 'front', title: 'Body: starting figures and the body sliders' },
  { id: 'face', name: 'Face', icon: 'scan-face', view: 'face', title: 'Face: head shape, the face\'s shapes, the resting face' },
  { id: 'skin', name: 'Skin', icon: 'droplet', view: 'face', title: 'Skin: skin tone, blush, and the face\'s colours' },
  { id: 'mouth', name: 'Mouth', icon: 'laugh', view: 'face', title: 'Mouth: the resting mouth and teeth shapes, the mouth\'s colour' },
  { id: 'eyes', name: 'Eyes', icon: 'eye', view: 'face', title: 'Eyes: a preset for each eye, its colour and strengths, the iris size' },
  { id: 'hair', name: 'Hair', icon: 'waves', view: 'face', title: 'Hair: the hair worn, from the closet, a file or the hair designer' },
];

/**
 * The edit paths a panel owns, so its reset puts back only its own (a Face reset never touches the skin's colours or
 * the eyes'). The resting face's paths depend on Spec's morphs, so they are passed in.
 */
export function panelPaths(panel, morphs = []) {
  if (panel === 'body') return BODY_GROUPS.flatMap((g) => g.sliders.map((s) => s.path));
  if (panel === 'face') return ['face.headShape', ...FACE_GROUPS.flatMap((g) => g.sliders.map((s) => s.path)), ...morphs.filter((m) => !isMouthShape(m)).map((m) => `face.morphs.${m.key}`)];
  if (panel === 'skin') return [...SKIN_COLOURS, BLUSH.colour, BLUSH.strength, ...FACE_COLOURS].map((c) => c.path);
  if (panel === 'mouth') return [...morphs.filter(isMouthShape).map((m) => `face.morphs.${m.key}`), MOUTH_COLOUR.path];
  if (panel === 'eyes') return [IRIS_SIZE.path];
  return [];
}

// ---- values and colours --------------------------------------------------------------------------------------------

/** The value an edit has in readEdits' edits (the applied, clamped one), or its default. */
export function valueOf(edits, path, def = 0) {
  if (!edits) return def;
  const [top, group, key] = path.split('.');
  if (top === 'body') return edits.body?.[group] ?? def;
  if (group === 'headShape') return edits.face?.headShape ?? def;
  return edits.face?.[group]?.[key] ?? def;
}

/** Whether a slider differs from its default. */
export const isChanged = (edits, s) => Math.abs(valueOf(edits, s.path, s.def) - s.def) > 1e-4;

/** A slider's value as a change: null when it is back at the default (the document then drops the key). */
export const sliderValue = (s, v) => (Math.abs(v - s.def) < 1e-6 ? null : v);

/** The edit document's [r, g, b] (0 … 1) as #rrggbb. */
export const toHex = (c) => `#${(c || [1, 1, 1]).map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

/** #rrggbb as the edit document's [r, g, b], rounded to 3 places; null for anything else. */
export function fromHex(h) {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round((v / 255) * 1000) / 1000);
}
