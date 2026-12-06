// The stage's plain parts, with no three.js and no GPU, so they can be unit-tested.

/** The options row's views (docs/avatar/DESIGN.md §3): the full figure from the front or the side, or the face close. */
export const VIEWS = ['front', 'side', 'face'];
export const VIEW_NAMES = { front: 'Front', side: 'Side', face: 'Face' };

/** A view as the studio kit's framing (src/studio/stage/framing.js) and the side it is seen from. */
export function framingOf(view) {
  if (view === 'face') return { framing: 'bust', side: 'front' }; // head and shoulders (the kit's 'face' crops the crown on a tall stage)
  if (view === 'side') return { framing: 'body', side: 'side' };
  return { framing: 'body', side: 'front' };
}

// The display pose: arms relaxed down, as in the design pictures. Normalized bones rest in a T-pose in VRM 1.0, so this
// gives the same pose whatever the model's own rest pose is (the old studio's).
export const RELAXED = [['leftUpperArm', -1.12], ['rightUpperArm', 1.12]];

// How long a model waits for its materials to compile before it is shown anyway (cold WebGPU compiles took 10-12 s).
export const COMPILE_WAIT_MS = 20000;

/** The renderer asked for in the address (`?renderer=webgpu|webgl`), else 'auto'. */
export function rendererChoice(value = new URLSearchParams(globalThis.location?.search || '').get('renderer')) {
  return value === 'webgpu' || value === 'webgl' ? value : 'auto';
}

/** The appear animation's look for the stage behind it: a glow on the dark stage, the accent drawn normally on a light one. */
export function revealLook({ dark, wire, band }) {
  return { wireColor: wire || (dark ? '#8fb4ff' : '#2f6fed'), bandColor: band || (dark ? '#e3edff' : '#1d4fd0'), blending: dark ? 'additive' : 'normal' };
}

// VRM 1.0's preset expressions, in the order the menu shows them (the eyes' and the mouth's presets last), and their
// names in our words. A character's custom expressions follow, by their own names.
const PRESETS = [
  ['neutral', 'Neutral'], ['happy', 'Happy'], ['angry', 'Angry'], ['sad', 'Sad'], ['relaxed', 'Relaxed'], ['surprised', 'Surprised'],
  ['aa', 'Mouth: aa'], ['ih', 'Mouth: ih'], ['ou', 'Mouth: ou'], ['ee', 'Mouth: ee'], ['oh', 'Mouth: oh'],
  ['blinkLeft', 'Blink left'], ['blinkRight', 'Blink right'],
  ['lookUp', 'Look up'], ['lookDown', 'Look down'], ['lookLeft', 'Look left'], ['lookRight', 'Look right'],
];
// driven by the stage itself (Blink, the gaze), so not offered as a held face
const NOT_HELD = new Set(['blink']);

/** The expressions menu for a character's expression names: [{ value, label }], Neutral first. */
export function expressionMenu(names = []) {
  const have = new Set(names);
  const out = [{ value: 'neutral', label: 'Neutral' }];
  for (const [value, label] of PRESETS) if (value !== 'neutral' && have.has(value)) out.push({ value, label });
  const known = new Set(PRESETS.map(([v]) => v));
  for (const n of names) if (!known.has(n) && !NOT_HELD.has(n)) out.push({ value: n, label: n });
  return out;
}
