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

/** The framing (the kit's cameraFor) that shows one part of what stands there whole and as near as it goes: its box, on a stage this wide for its height. */
export function closeOn({ min, max }, aspect = 1, side = 'front') {
  const high = Math.max(max[1] - min[1], 1e-3), wide = side === 'side' ? max[2] - min[2] : max[0] - min[0];
  return { anchor: 'box', worldHeight: Math.max(1, wide / aspect / high), offset: 0, height: 0.88, bottom: 0.06 };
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

// The options row's Expression menu (expression states plan step 3): the seven expression states first (VRMX-A §6.4),
// then VRM's mouth, blink and gaze shapes for checking the model, then a character's own custom expressions. VRM's
// emotion presets are not offered on their own: each is a state's face now (neutral default, happy, angry, sad; relaxed
// and surprised are aliases of default and scared). A state's value is `state:<name>`.
export const STATE_ITEMS = [['default', 'Default'], ['happy', 'Happy'], ['angry', 'Angry'], ['sad', 'Sad'], ['confused', 'Confused'], ['love', 'Love'], ['scared', 'Scared']];
const EMOTION_PRESETS = new Set(['neutral', 'happy', 'angry', 'sad', 'relaxed', 'surprised']);
const SHAPES = [
  ['aa', 'Mouth: aa'], ['ih', 'Mouth: ih'], ['ou', 'Mouth: ou'], ['ee', 'Mouth: ee'], ['oh', 'Mouth: oh'],
  ['blinkLeft', 'Blink left'], ['blinkRight', 'Blink right'],
  ['lookUp', 'Look up'], ['lookDown', 'Look down'], ['lookLeft', 'Look left'], ['lookRight', 'Look right'],
];
// driven by the stage itself (Blink, the gaze), so not offered as a held face; the states' own (stage) and avatar.vrm's
// state faces (written from the states) are not shapes to check
const NOT_HELD = new Set(['blink', 'vrmxa-state-face', 'vrmxa-state-parts', 'confused', 'love', 'scared']);

/** The value a state has in the Expression menu, and the state a menu value names (or null for a shape). */
export const stateValue = (name) => `state:${name}`;
export const stateOfValue = (value) => (typeof value === 'string' && value.startsWith('state:') ? value.slice(6) : null);

/**
 * The Expression menu for a character's expression names: [{ value, label, group }], the seven states first (always:
 * a state's fallback face is made of VRM's presets), then the shapes the character has, then its own expressions.
 */
export function expressionMenu(names = []) {
  const have = new Set(names);
  const out = STATE_ITEMS.map(([v, label]) => ({ value: stateValue(v), label, group: 'States' }));
  for (const [value, label] of SHAPES) if (have.has(value)) out.push({ value, label, group: 'Shapes, for checking' });
  const known = new Set(SHAPES.map(([v]) => v));
  for (const n of names) if (!known.has(n) && !NOT_HELD.has(n) && !EMOTION_PRESETS.has(n)) out.push({ value: n, label: n, group: 'Its own' });
  return out;
}
