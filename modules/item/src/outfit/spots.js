// Places on a garment's cloth, for the pictures put on it (vrmx-core outfit/placed.js; the look's `placed`): the middle
// of a side, the nearest cloth to a point, a step up or across. All on the garment as built, its cloth at rest, so a place
// is the same whatever the body on the stage is doing. Plain JavaScript: it runs in Node for the tests.
//
//   sideSpot(built, side) → { at, facing, up }      the middle of the garment's front, back, left or right
//   nudgedSpot(built, placed, across, up) → { … }   a placed picture's place, moved over the cloth (metres; the onlooker's
//                                                   right, and up as the picture has it before it is turned)
//   nearestCloth(built, point, facing) → { at, facing } the cloth's nearest point to one in space, of what faces that way
//   spotAt(built, point, facing) → { at, facing, up }   a point of the cloth as a picture's place
import { frameOf, spotOn } from '@vrmxa-core/outfit/index.js';

export const SIDES = Object.freeze(['front', 'back', 'left', 'right']);
const WAYS = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0] };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// the nearest point of a triangle to p, as its corners' shares
function nearestIn(p, a, b, c) {
  const ab = minus(b, a), ac = minus(c, a), ap = minus(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = minus(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
  const cp = minus(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return [0, 1 - w, w]; }
  const k = 1 / (va + vb + vc);
  return [1 - (vb + vc) * k, vb * k, vc * k];
}

/** @param {{ parts: any[] }} built */
export function nearestCloth(built, point, facing, least = 0.3) {
  let best = null, near = Infinity;
  for (const part of built.parts) {
    const P = part.restCloth || part.restPosition, N = part.restClothNormal || part.restNormal, I = part.index;
    const at = (A, i) => [A[3 * i], A[3 * i + 1], A[3 * i + 2]];
    for (let t = 0; t < I.length; t += 3) {
      const [i, j, k] = [I[t], I[t + 1], I[t + 2]], a = at(P, i);
      // (too far off to be nearer: its first corner is further than the nearest so far by more than a triangle's size)
      if (near < Infinity && Math.hypot(...minus(a, point)) > Math.sqrt(near) + 0.15) continue;
      const w = nearestIn(point, a, at(P, j), at(P, k)), mix = (A) => [0, 1, 2].map((c) => w[0] * A[3 * i + c] + w[1] * A[3 * j + c] + w[2] * A[3 * k + c]);
      const n = mix(N), l = Math.hypot(...n) || 1;
      if (dot(n, facing) / l < least) continue;
      const q = mix(P), d = minus(q, point), e = dot(d, d);
      if (e < near) { near = e; best = { at: q, facing: n.map((x) => x / l), part: part.name }; }
    }
  }
  return best;
}

/** A point of the cloth and the way it faces, as a picture's place (rounded, with which way is up there). */
export const spotAt = (built, at, facing) => spotOn(at, facing, built.landmarks || {});

export function sideSpot(built, side) {
  const way = WAYS[side];
  if (!way) throw new Error(`a side is one of ${SIDES.join(', ')}`);
  const cloth = built.parts.find((p) => p.name === 'shell') || built.parts[0], hang = built.parts.find((p) => p.name === 'skirt' || p.name === 'panel');
  const { shoulderX = 0.114, shoulderY = 1.259, crotchY = 0.801, kneeY = 0.501 } = built.landmarks || {};
  const P = cloth.restCloth || cloth.restPosition;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
  const sideways = side === 'left' || side === 'right', s = side === 'right' ? -1 : 1, mid = (k) => (lo[k] + hi[k]) / 2;
  const upper = cloth.seams === 'body', sleeved = upper && hi[0] > shoulderX + 0.09;
  let want, facing = way;
  if (sideways && sleeved) { want = [s * Math.min(hi[0] - 0.03, shoulderX + 0.11), shoulderY + 0.2, mid(2)]; facing = [0, 1, 0]; } // the outer side of the upper arm: up, arms held out
  else if (upper) want = [sideways ? s * 0.3 : 0, sideways ? mid(1) : Math.min(shoulderY - 0.13, hi[1] - 0.06), way[2] * 0.3];
  // trousers, shoes, gloves: on the left one (a picture on both is put on twice), trousers half way down the thigh
  else if (hi[0] > 0 && lo[0] < 0 && !hang && (cloth.seams === 'legs' || hi[1] < crotchY || lo[1] > crotchY + 0.2)) want = [sideways ? s * 0.8 : hi[0] / 2, cloth.seams === 'legs' ? Math.max((crotchY + kneeY) / 2, lo[1] + 0.05) : mid(1), sideways ? mid(2) : way[2] * 0.4];
  else want = [sideways ? s * 0.8 : 0, mid(1), way[2] * 0.6];
  const hit = nearestCloth(built, want, facing, 0.6) || nearestCloth(built, want, facing, 0.1) || nearestCloth(built, want, facing, -2);
  if (!hit) throw new Error('the garment has no cloth to put a picture on');
  return spotAt(built, hit.at, hit.facing);
}

export function nudgedSpot(built, placed, across, up) {
  const f = frameOf({ ...placed, turn: 0 }), to = [0, 1, 2].map((k) => f.at[k] + f.right[k] * across + f.up[k] * up);
  const hit = nearestCloth(built, to, f.out, 0.2);
  return hit ? spotAt(built, hit.at, hit.facing) : null;
}
