// Hair that comes through a hat: measured on the character as she is drawn (avatar.vrm with all she wears and its
// fits). The hair under a hat is pressed down there and on the stage (vrmx-core closet/hats.js; VRMX-A §5.2, D53), so this
// finds what that leaves: a hat whose item forbids it, or one that sits below where hair has room.
//
// The measure: from the middle of her head out to each point of the hair piece. When a wall of the hat lies on the way,
// the point is outside the hat although it grows inside. Only what closes over the head counts as a hat (the
// directions around its top are covered): hair lies over a headband, round horns and through a tiara as it should.
import { parseGlb, readAccessor } from '@vrmxa-core/glb.js';
import { worldMatrix, parents, transformPoint } from '@vrmxa-core/math.js';
import { faceLandmarks } from '@vrmxa-core/edit/face.js';
import { HAIR_MARK } from '@vrmxa-core/edit/merge.js';
import { TriangleIndex } from '@vrmxa-core/measure/meshIndex.js';
import { matrixOf, restMatrices } from './clearance.js';

/** A point this far behind a wall is outside; with another wall this near beyond it, it lies between the lining and the hat. */
const BEHIND = 0.003, WALL = 0.008;
/** How far a hat reaches from the middle of her head. */
const REACH = 0.8;
/** What share of the directions round the top of her head has to be covered, from 50° up. */
const CLOSED = 0.85;

/** @param {Uint8Array} bytes the drawn character → [{ item: the item's id, points: hair points outside it, of: all points of the hair }], the hats that hair comes through */
export function hairThroughHats(bytes) {
  const { json, bin } = parseGlb(bytes), c = faceLandmarks(json, bin)?.head?.c;
  if (!c) return [];
  const up = parents(json.nodes), W = json.nodes.map((_, i) => worldMatrix(json.nodes, i, up)), hair = /** @type {number[][]} */ ([]), done = new Set(), items = new Map();
  json.nodes.forEach((/** @type {any} */ node, /** @type {number} */ n) => {
    const item = node.extras?.vrmxaFit?.item; if (node.mesh == null || !item) return;
    for (const p of json.meshes[node.mesh].primitives) {
      const isHair = json.materials?.[p.material]?.extras?.[HAIR_MARK] === 'piece', key = `${n}/${p.attributes.POSITION}`;
      if (p.indices == null || (isHair && done.has(key))) continue;
      const pos = readAccessor(json, bin, p.attributes.POSITION), rest = restMatrices(json, bin, n, p, W), at = [];
      for (let i = 0; i * 3 < pos.length; i++) at.push(transformPoint(matrixOf(rest, i), [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]));
      if (isHair) { done.add(key); hair.push(...at); continue; }
      const it = items.get(item) ?? { verts: [], tris: [] }, first = it.verts.length / 3; items.set(item, it);
      for (const q of at) it.verts.push(q[0], q[1], q[2]);
      for (const i of readAccessor(json, bin, p.indices)) it.tris.push(first + i);
    }
  });
  const found = [];
  for (const [item, { verts, tris }] of hair.length ? items : []) {
    if (!verts.some((/** @type {number} */ v, /** @type {number} */ i) => i % 3 === 1 && v > c[1] + 0.08)) continue; // nothing of it above her brow
    const index = new TriangleIndex(verts, tris), wall = (/** @type {number[]} */ d, /** @type {number} */ from, /** @type {number} */ to) => index.ray(c[0], c[1], c[2], d[0], d[1], d[2], from, to);
    let covered = 0, asked = 0;
    for (const lat of [50, 65, 80]) for (let lon = 0; lon < 360; lon += 30) {
      const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180; asked++;
      if (wall([Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)], 0, REACH)) covered++;
    }
    if (covered < CLOSED * asked) continue;
    let points = 0;
    for (const q of hair) {
      const d = [q[0] - c[0], q[1] - c[1], q[2] - c[2]], r = Math.hypot(d[0], d[1], d[2]); if (r < 0.02 || r > REACH) continue;
      for (let k = 0; k < 3; k++) d[k] /= r;
      if (wall(d, 0, r - BEHIND) && !wall(d, r, r + WALL)) points++;
    }
    if (points) found.push({ item, points, of: hair.length });
  }
  return found.sort((a, b) => b.points - a.points);
}
