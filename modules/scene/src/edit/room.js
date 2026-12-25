// The room somebody furnishes, in numbers: how far it is from wall to wall, where its floor and ceiling are, and where its walls
// are open. Worked out with rays from inside, so it holds for any model of a room. For whoever can't see it: an AI agent.
//
//   roomOf(world)  → { node, name, x: [left, right], z: [back, front], floor, ceiling, beams, openings } | null when nothing encloses a place
//   beams: how low the lowest of them comes, when there are any
//
// back is where one looks on coming in (-z), front is +z, left -x, right +x: a room of VRMX Studio has its front door at the front.
import { Vector3 } from 'three';
import { Shapes } from './placing.js';

export const WALLS = {
  back: { way: new Vector3(0, 0, -1), along: 'x' }, front: { way: new Vector3(0, 0, 1), along: 'x' },
  left: { way: new Vector3(-1, 0, 0), along: 'z' }, right: { way: new Vector3(1, 0, 0), along: 'z' },
};
const DOWN = new Vector3(0, -1, 0), UP = new Vector3(0, 1, 0);
/** Sampled this fine along a wall, metres. */
const STEP = 0.1, FAR = 60;
const cm = (/** @type {number} */ v) => Math.round(v * 100) / 100 + 0;
/** The value that comes most often, within two centimetres. */
function usual(/** @type {number[]} */ all) {
  let best = NaN, most = 0;
  for (const v of all) { const near = all.filter((w) => Math.abs(w - v) < 0.02); if (near.length > most || (near.length === most && v < best)) { most = near.length; best = Math.min(...near); } }
  return best;
}

/** The ceiling among what is overhead: the highest that comes in several places. Not the most frequent, since from some places in a small room more rays meet its beams. A slope has no such height: then the usual one. */
function highest(/** @type {number[]} */ all) {
  const enough = Math.max(4, all.length / 5), high = all.filter((v) => all.filter((w) => Math.abs(w - v) < 0.02).length >= enough);
  return high.length ? usual(high.filter((v) => v > Math.max(...high) - 0.02)) : usual(all);
}

/** @param {import('../scene/world.js').World} world */
export function roomOf(world) {
  const shapes = new Shapes(world, new Set()), way = world.entrance()?.at;
  const around = shapes.all.filter((s) => !s.overhead && s.box.max.y - s.box.min.y > 1.6 && s.box.max.x - s.box.min.x > 1.6 && s.box.max.z - s.box.min.z > 1.6)
    .sort((a, b) => size(b.box) - size(a.box));
  let best = /** @type {any} */ (null);
  for (const s of around.slice(0, 3)) {
    const c = s.box.getCenter(new Vector3()), places = [way, c, ...[-0.25, 0.25].flatMap((x) => [-0.25, 0.25].map((z) => new Vector3(c.x + x * (s.box.max.x - s.box.min.x), 0, c.z + z * (s.box.max.z - s.box.min.z))))];
    for (const p of places) {
      if (!p || !s.box.containsPoint(new Vector3(p.x, (s.box.min.y + s.box.max.y) / 2, p.z))) continue;
      const r = measured(shapes, s, p); if (r && (!best || (r.x[1] - r.x[0]) * (r.z[1] - r.z[0]) > (best.x[1] - best.x[0]) * (best.z[1] - best.z[0]) * 1.02)) best = r;
    }
    if (best) break;
  }
  if (!best) return null;
  return { ...best, name: world.names.get(best.node), openings: openings(shapes, best) };
}
const size = (/** @type {any} */ b) => (b.max.x - b.min.x) * (b.max.z - b.min.z);

/** From one place: the walls round it, or null where one side is open to the end. */
function measured(shapes, s, p) {
  const only = s.node, down = shapes.through(new Vector3(p.x, Math.min(s.box.max.y, s.box.min.y + 1.5), p.z), DOWN, { only }).find((h) => h.normal.y > 0.7);
  const floor = down ? down.point.y : Math.max(0, s.box.min.y), top = s.box.max.y;
  /** @type {Record<string, number>} */ const at = {};
  for (const [side, w] of Object.entries(WALLS)) {
    const all = /** @type {number[]} */ ([]);
    for (const h of [0.3, 0.7, 1.2, 1.7, 2.15]) for (const off of [-0.4, 0, 0.4]) {
      if (floor + h > top - 0.05) continue;
      const o = new Vector3(p.x, floor + h, p.z); o[w.along] += off;
      const hit = shapes.through(o, w.way, { only, far: FAR }).find((k) => Math.abs(k.normal.y) < 0.35 && k.normal.dot(w.way) < 0); if (hit) all.push(hit.distance);
    }
    if (all.length < 4) return null;
    at[side] = usual(all);
  }
  // in several places, since a beam may run over the middle
  const overs = /** @type {number[]} */ ([]); for (const u of [-0.7, -0.35, 0, 0.35, 0.7]) for (const v of [-0.7, -0.35, 0, 0.35, 0.7]) {
    const o = new Vector3(p.x + (u < 0 ? -u * -at.left : u * at.right), floor + 1.7, p.z + (v < 0 ? -v * -at.back : v * at.front)), h = shapes.through(o, UP, { overhead: true }).find((k) => k.normal.y < -0.5 && size(k.box) > 2); if (h) overs.push(h.point.y);
  }
  const over = overs.length > 12 ? highest(overs) : null;
  return { node: only, x: [cm(p.x - at.left), cm(p.x + at.right)], z: [cm(p.z - at.back), cm(p.z + at.front)], floor: cm(floor), ceiling: over === null ? null : cm(over), beams: over !== null && Math.min(...overs) < over - 0.03 ? cm(Math.min(...overs)) : null };
}

/** Where a wall lets through: doorways and windows. Each { wall, from, to (along it), low, high, door } */
function openings(shapes, r) {
  const out = /** @type {any[]} */ ([]), top = (r.ceiling ?? r.floor + 2.6) - 0.1;
  for (const [side, w] of Object.entries(WALLS)) {
    const across = w.along === 'x' ? 'z' : 'x', plane = side === 'back' ? r.z[0] : side === 'front' ? r.z[1] : side === 'left' ? r.x[0] : r.x[1], [a, b] = r[w.along];
    /** Whether the wall is there: something of it no more than a hand's breadth behind its face. */
    const solid = (/** @type {number} */ along, /** @type {number} */ y) => {
      const o = new Vector3(0, r.floor + y, 0); o[w.along] = along; o[across] = plane - w.way[across] * 0.45;
      return shapes.through(o, w.way, { only: r.node, far: 0.45 + 0.05 }).some((/** @type {any} */ h) => h.normal.dot(w.way) < -0.3);
    };
    let from = null; const many = Math.max(2, Math.round((b - a) / STEP));
    for (let i = 0; i <= many; i++) {
      const at = a + ((i + 0.5) / (many + 1)) * (b - a), open = !solid(at, 1.5) && !solid(at, 1.25);
      if (open && from === null) from = at;
      if (from !== null && (!open || i === many)) {
        const to = open ? at : at - (b - a) / (many + 1), half = (b - a) / (many + 1) / 2, mid = (from + to) / 2, side1 = from + (to - from) * 0.25;
        if (to - from > 0.15) {
          let low = 1.25, high = 1.5; const free = (/** @type {number} */ y) => !solid(mid, y) || !solid(side1, y);
          while (low > 0.05 && free(low - 0.05)) low -= 0.05; while (high < top - r.floor && free(high + 0.05)) high += 0.05;
          out.push({ wall: side, from: cm(from - half), to: cm(to + half), low: low < 0.12 ? 0 : cm(low), high: cm(high), door: low < 0.12 });
        }
        from = null;
      }
    }
  }
  return out;
}
