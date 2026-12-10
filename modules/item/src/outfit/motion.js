// The motions the Item Designer's stage plays, so a garment is seen moving: the two the clothing measure plays (a walk
// on the spot and a dance; vrmx-studio Docs/plans/CLOTHING-NEXT.md, B5), and the two poses that show most of what a
// skirt's swing does: a quarter turn made quickly, which its hem trails behind, and sitting down, which folds it over
// the thighs. Each is a pose of the model's normalized humanoid bones at a time, and keeps nothing between frames; the
// arms hang as the stage's own relaxed pose has them. A change of motion is eased in from the pose it starts from.
//
//   poseAt(name, t)        → [[bone, x, y, z]]: rotations (radians, XYZ) of the bones the motion moves at t seconds
//   mixPose(a, b, k)       → the pose k of the way from a to b (a bone one of them leaves out stands at rest in it)
//   applyPose(humanoid, p) → the model's normalized bones set to it, every other bone at rest
//   createStepper()        → { steps(dt), reset() }: a frame's time as whole steps of the motions' clock
//
// The motions' clock counts whole steps of MOTION_STEP, the engine's own (vrmx-engine's core clock: 60 a second,
// always), not frames. A spring bone takes its drag once a step, so a chain stepped at the display's rate would swing
// differently on a 120 Hz screen, or with the page under load, than it will in a game. Each frame buys whole steps; the
// body is posed and the chains stepped once for each, with the pose of that step's own moment.
import { RELAXED } from '@avatar/stage/views.js';

export const MOTIONS = Object.freeze(['still', 'walk', 'dance', 'turn', 'sit']);
export const MOTION_NAMES = Object.freeze({ still: 'Still', walk: 'Walk', dance: 'Dance', turn: 'Turn', sit: 'Sit' });
export const MOTION_HELP = Object.freeze({
  still: 'standing still',
  walk: 'walking on the spot',
  dance: 'a dance: the hips sway and one knee lifts',
  turn: 'a quarter turn made in a quarter of a second, and back: a loose hem trails behind it',
  sit: 'sitting down and standing up: a skirt folds over the thighs',
});
/** A change of motion is eased in over this long, in seconds. */
export const MOTION_BLEND = 0.3;
/** One step of the motions' clock, in seconds. */
export const MOTION_STEP = 1 / 60;
/** The most steps one frame buys: a frame that comes late slows the motion down, it does not make it leap. */
export const MOTION_CATCH = 4;

/**
 * A frame's time as whole steps. steps(dt): the steps the time since the last frame buys, what is left over kept for
 * the next (a hair under a whole step counts as one, so a display at the clock's own rate gets one a frame).
 */
export function createStepper(step = MOTION_STEP, most = MOTION_CATCH) {
  let owed = 0;
  return {
    steps(dt) {
      owed = Math.min(owed + Math.max(0, dt || 0), most * step);
      const n = Math.floor(owed / step + 0.02);
      owed = Math.max(0, owed - n * step);
      return n;
    },
    reset() { owed = 0; },
  };
}

export const ease = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };
// into a held pose and out of it, round and round: in over `rise` seconds, held until `hold`, out over `rise`, at rest
// until `period`. → 0 (at rest) to 1 (held)
const held = (t, { rise, hold, period }) => { const u = ((t % period) + period) % period; return u < hold ? ease(u / rise) : 1 - ease((u - hold) / rise); };
const TURN = Object.freeze({ rise: 0.25, hold: 1.5, period: 3 });
const SIT = Object.freeze({ rise: 1, hold: 3.5, period: 6 });

/** A motion's pose at a time. @param {string} name one of MOTIONS @param {number} [t] seconds since it began */
export function poseAt(name, t = 0) {
  const down = Math.abs(RELAXED.find(([b]) => b === 'leftUpperArm')?.[1] ?? 1.12);
  const arms = [['leftUpperArm', 0, 0, -down], ['rightUpperArm', 0, 0, down]];
  if (name === 'walk') {
    const s = Math.sin(t * 4.2), c = Math.cos(t * 4.2);
    return [
      ['leftUpperLeg', -s * 0.5, 0, 0], ['rightUpperLeg', s * 0.5, 0, 0],
      ['leftLowerLeg', Math.max(0, c) * 0.8, 0, 0], ['rightLowerLeg', Math.max(0, -c) * 0.8, 0, 0],
      ['leftUpperArm', s * 0.45, 0, -down], ['rightUpperArm', -s * 0.45, 0, down],
      ['leftLowerArm', 0, -0.3, 0], ['rightLowerArm', 0, 0.3, 0],
      ['spine', 0, s * 0.08, 0], ['hips', 0, -s * 0.06, 0],
    ];
  }
  if (name === 'dance') {
    const s = Math.sin(t * 3), c = Math.cos(t * 3);
    return [
      ['leftUpperArm', 0, 0, -0.4 + s * 0.4], ['rightUpperArm', 0, 0, 0.4 + s * 0.4],
      ['leftLowerArm', 0, -0.9, 0], ['rightLowerArm', 0, 0.9, 0],
      ['hips', 0, 0, s * 0.08], ['spine', 0, c * 0.2, -s * 0.06],
      ['leftUpperLeg', -0.25 - c * 0.25, 0, 0.05], ['leftLowerLeg', 0.5 + c * 0.3, 0, 0],
      ['rightUpperLeg', 0.1, 0, -0.05],
    ];
  }
  if (name === 'turn') return [['hips', 0, (Math.PI / 2) * held(t, TURN), 0], ...arms];
  if (name === 'sit') {
    const e = held(t, SIT);
    return [['leftUpperLeg', -1.4 * e, 0, 0], ['rightUpperLeg', -1.4 * e, 0, 0], ['leftLowerLeg', 1.4 * e, 0, 0], ['rightLowerLeg', 1.4 * e, 0, 0], ...arms];
  }
  if (name === 'still') return arms;
  throw new Error(`no motion "${name}"; the motions: ${MOTIONS.join(', ')}`);
}

/** The pose `k` (0 to 1) of the way from `a` to `b`, bone by bone. */
export function mixPose(a, b, k) {
  if (k >= 1) return b;
  const from = new Map(a.map((r) => [r[0], r])), to = new Map(b.map((r) => [r[0], r]));
  const out = [];
  for (const bone of new Set([...from.keys(), ...to.keys()])) {
    const p = from.get(bone) || [bone, 0, 0, 0], q = to.get(bone) || [bone, 0, 0, 0];
    out.push([bone, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k, p[3] + (q[3] - p[3]) * k]);
  }
  return out;
}

/** Sets a model's normalized humanoid bones to a pose (three-vrm's VRMHumanoid): every bone the pose leaves out at rest. */
export function applyPose(humanoid, pose) {
  humanoid.resetNormalizedPose();
  for (const [bone, x, y, z] of pose) humanoid.getNormalizedBoneNode(bone)?.rotation.set(x, y, z);
}
