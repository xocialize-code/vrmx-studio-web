// Where a thing goes, said in words instead of with the pointer: "against the back wall", "on the table", "to the right of the sofa".
// For whoever furnishes without seeing the picture first, an AI agent. The numbers are taken as they are given: nothing is pulled
// to a wall or into steps, and what then stands in something else is told, not mended (edit/overlap.js).
//
//   placeOf(world, node, where, room)  → { matrix, on, moves }     moves: everything that goes along, for Furnishing.move; it throws with what is wrong, in words
//
//   where: one of   at: [x, z]            its own place there, on the floor or on what lies there; [x, y, z]: its lowest point at the height y
//                   on: thing             on top of it, in its middle or at `at`, or beside what stands there already; with [x, y, z] on the shelf of it that is nearest to the height y
//                   wall: 'back' …        its back to that wall, or hung on it; along: where on it (x for back and front, z for left and right); up: the height of its lowest point
//                   beside: thing         with side: 'left' | 'right' | 'front' | 'back' as one looks at that thing's front; gap: metres between them; shift: metres to the right along that side
//          and      turn: degrees         0 looks to the front (+z), 90 to the right (+x)
//                   facing: thing | [x, z]   instead of turn
//   nothing of these: the free place that is nearest to the middle of the room
import { Box3, Quaternion, Vector3 } from 'three';
import { Placing, feetOf } from './placing.js';
import { WALLS } from './room.js';

const UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0);
/** Somebody walks onto what is lower than this without noticing: a rug, a step, a platform. */
const LOW = 0.32;
/** What is thinner than this and wider than that lies under other things: a rug, a mat. */
const THIN = 0.03, WIDE = 0.6;
/** So far off a wall it stands, so that the two don't run into each other. */
const AIR = 0.005;
/** The middle of what hangs is this high when nobody says: where people look. */
const EYES = 1.55;
const turned = (/** @type {number} */ degrees) => new Quaternion().setFromAxisAngle(UP, (degrees * Math.PI) / 180);
const said = (/** @type {number} */ v) => `${Math.round(v * 100) / 100 + 0}`;
const no = (/** @type {string} */ text) => { throw new Error(text); };
/** The sides of a thing in its own frame, as one looks at its front: its right is one's own right. */
const SIDES = { left: new Vector3(-1, 0, 0), right: new Vector3(1, 0, 0), front: new Vector3(0, 0, 1), back: new Vector3(0, 0, -1) };

/** @param {import('../scene/world.js').World} world @param {any} node a live node @param {any} where nodes in place of names @param {any} room what roomOf gives */
export function placeOf(world, node, where, room) {
  const p = new Placing(world, node, { snap: false }), name = world.names.get(node) ?? node.name ?? node.id, { at, on, wall, beside, turn, facing } = where;
  if ([on, wall, beside].filter((v) => v !== undefined).length > 1) no('give one of `on`, `wall` and `beside`, not several');
  if (turn !== undefined && facing !== undefined) no('give `turn` or `facing`, not both');
  if (on === node || beside === node || facing === node) no(`${name} can’t be placed by itself`);
  const c = { world, p, name, where, room, floor: room?.floor ?? p.floor, half: p.half,
    /** How it is turned when it is at `spot`; `other`: when nobody says. */
    look(/** @type {Vector3 | null} */ spot, other = p.turn) {
      if (turn !== undefined) return turned(turn);
      if (facing === undefined || !spot) return other;
      const to = Array.isArray(facing) ? new Vector3(facing[0], 0, facing[1]) : world.boxOf(facing).getCenter(new Vector3()), x = to.x - spot.x, z = to.z - spot.z;
      return Math.hypot(x, z) < 0.01 ? other : turned((Math.atan2(x, z) * 180) / Math.PI);
    } };
  let made;
  if (wall !== undefined) made = toWall(c, wall);
  else if (on) made = onTop(c, on);
  else if (beside) made = besideOf(c, beside);
  else if (at?.length === 3) made = { p: new Vector3(at[0], at[1] - p.low, at[2]), q: c.look(new Vector3(...at)), on: null };
  else if (p.belongs === 'wall') made = at ? no(`${name} hangs on a wall: give \`wall\`, with \`along\` and \`up\` for where on it`) : toWall(c, 'back');
  else if (p.belongs === 'ceiling') made = under(c, at ?? middle(c));
  else made = at ? level(c, at) : anywhere(c, middle(c));
  const matrix = p.matrix(made.p, made.q);
  return { matrix, on: made.on ?? null, moves: p.all(matrix) };
}
const middle = (/** @type {any} */ c) => { const r = c.room, b = c.world.box; return r ? [(r.x[0] + r.x[1]) / 2, (r.z[0] + r.z[1]) / 2] : [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2]; };
/** Where its middle is, away from its own place, when it is turned like that. */
const off = (/** @type {any} */ c, /** @type {Quaternion} */ q) => c.p.middle.clone().setY(0).applyQuaternion(q);
/** Where it meets the ground when it is `at` there, turned like that; drawn in a little, so that an edge isn't beside what it stands on. */
function feet(c, /** @type {Vector3} */ at, /** @type {Quaternion} */ q) {
  c.feet ??= c.p.node.model ? feetOf(c.p.node, c.p.low, c.p.middle) : []; const all = c.feet.length ? c.feet : [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([a, b]) => new Vector3(c.p.middle.x + a * c.half.x, 0, c.p.middle.z + b * c.half.z));
  return all.map((/** @type {Vector3} */ f) => new Vector3(c.p.middle.x + (f.x - c.p.middle.x) * 0.95, 0, c.p.middle.z + (f.z - c.p.middle.z) * 0.95).applyQuaternion(q).add(at));
}

/** Whether what is there is a floor, or low as a whole: a rug, a step. Not the bar between a table's legs, nor the frame inside a sofa. */
const isLow = (/** @type {any} */ c, /** @type {any} */ h) => h.node === c.room?.node || h.box.max.y <= c.floor + LOW + 0.01 || (h.box.max.x - h.box.min.x > 3 && h.box.max.z - h.box.min.z > 3);
/** On the floor, or on what lies on it: as high as the highest thing under it, so that none of it is in a rug. */
function level(c, [x, z]) {
  const at = new Vector3(x, 0, z), q = c.look(at), flat = c.half.y * 2 < THIN && Math.max(c.half.x, c.half.z) * 2 > WIDE;
  const high = flat ? c.room && { point: new Vector3(x, c.floor, z), node: c.room.node } : feet(c, at, q).map((/** @type {Vector3} */ f) => c.p.shapes.through(new Vector3(f.x, c.floor + LOW, f.z), DOWN, { far: LOW + 0.5 }).find((/** @type {any} */ h) => h.normal.y > 0.7 && isLow(c, h))).filter(Boolean).sort((a, b) => b.point.y - a.point.y)[0];
  return { p: at.setY((high?.point.y ?? c.floor) - c.p.low), q, on: high?.node ?? null };
}

/** So far from the height that was asked for a shelf may be. */
const NEAR = 0.15;
/** On top of another thing, or on a shelf of it: at its middle, or the free place there that is nearest to it. */
function onTop(c, on) {
  const { p, world, where, name } = c, b = world.boxOf(on), mid = b.getCenter(new Vector3()), asked = where.at, start = asked ? new Vector3(asked[0], 0, asked.at(-1)) : mid.clone().setY(0), of = world.names.get(on);
  const others = world.things.filter((/** @type {any} */ n) => n !== c.p.node && n !== on && n !== c.room?.node && !p.load.some((/** @type {any} */ l) => l.node === n)).map((/** @type {any} */ n) => world.boxOf(n));
  const high = asked?.length === 3 ? asked[1] : null, levels = new Set();
  const tries = asked ? [start] : [start, ...rings(start, 0.05, Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2)]; let blocked = '';
  for (const at of tries) {
    const q = c.look(at, asked ? p.turn : turnedWith(on)), own = asked ? at.clone() : at.clone().sub(off(c, q)), ups = feet(c, own, q).map((/** @type {Vector3} */ f) => p.shapes.through(new Vector3(f.x, b.max.y + 0.1, f.z), DOWN, { only: on }).filter((/** @type {any} */ h) => h.normal.y > 0.7));
    for (const u of ups) for (const h of u) levels.add(Math.round(h.point.y * 100) / 100);
    const hits = ups.map((/** @type {any[]} */ u) => (high === null ? u[0] : u.filter((h) => Math.abs(h.point.y - high) <= NEAR).sort((h, k) => Math.abs(h.point.y - high) - Math.abs(k.point.y - high))[0]));
    if (high !== null && !hits.some(Boolean)) no(`${of} has nothing to stand on at the height ${said(high)} there${levels.size ? `. It has at ${[...levels].sort((x, y) => x - y).map(said).join(', ')}` : ''}. Leave the height out for the top of it`);
    const top = Math.max(...hits.map((/** @type {any} */ h) => h?.point.y ?? -Infinity)); if (hits.filter((/** @type {any} */ h) => h && Math.abs(h.point.y - top) < 0.01).length < hits.length * 0.8) { blocked ||= `${name} doesn’t fit on ${of} there: too little of it is under it. ${of} is ${said(b.max.x - b.min.x)} × ${said(b.max.z - b.min.z)} m and ${name} ${said(c.half.x * 2)} × ${said(c.half.z * 2)} m`; continue; }
    const box = footprint(c, own.setY(top - p.low), q);
    if (!asked && others.some((/** @type {Box3} */ o) => o.intersectsBox(box))) { blocked ||= `there is no free place left for ${name} on ${of}`; continue; }
    return { p: own, q, on };
  }
  return no(blocked || `nothing can stand on ${of}`);
}
const turnedWith = (/** @type {any} */ n) => { const q = n.object3d.getWorldQuaternion(new Quaternion()), f = new Vector3(0, 0, 1).applyQuaternion(q); return turned((Math.atan2(f.x, f.z) * 180) / Math.PI); };
/** Its box in the world, a hair smaller, so that what touches isn't in it. */
function footprint(c, at, q) { const b = new Box3(); for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) b.expandByPoint(new Vector3(c.p.middle.x + x * c.half.x, c.p.middle.y + y * c.half.y, c.p.middle.z + z * c.half.z).applyQuaternion(q).add(at)); return b.expandByScalar(-0.004); }
/** Places round one, nearest first. */
function rings(at, step, far) {
  const out = []; for (let x = -Math.floor(far / step); x * step <= far; x++) for (let z = -Math.floor(far / step); z * step <= far; z++) if (x || z) out.push(new Vector3(at.x + x * step, at.y, at.z + z * step));
  return out.sort((a, b) => a.distanceToSquared(at) - b.distanceToSquared(at)).slice(0, 4000);
}

/** Its back to a wall of the room: standing there, or hung on it. */
function toWall(c, side) {
  const { p, room, name, where } = c, w = WALLS[side] ?? no(`there is no wall ${side}. There are: ${Object.keys(WALLS).join(', ')}`); if (!room) no('there is no room here, so there are no walls: give `at` instead');
  const way = w.way, hangs = p.belongs === 'wall', in_ = way.clone().negate(), q = c.look(null, turned((Math.atan2(in_.x, in_.z) * 180) / Math.PI)), [from, to] = room[w.along];
  const side_ = new Vector3(+(w.along === 'x'), 0, +(w.along === 'z')), half = Math.abs(side_.dot(new Vector3(1, 0, 0).applyQuaternion(q))) * c.half.x + Math.abs(side_.dot(new Vector3(0, 0, 1).applyQuaternion(q))) * c.half.z, deep = Math.abs(in_.dot(new Vector3(1, 0, 0).applyQuaternion(q))) * c.half.x + Math.abs(in_.dot(new Vector3(0, 0, 1).applyQuaternion(q))) * c.half.z;
  const high = c.half.y * 2, over = room.ceiling ?? Infinity, up = where.up !== undefined ? where.up : hangs ? Math.min(room.floor + EYES - high / 2, over - high - 0.05) : null;
  if (hangs && (up < room.floor || up + high > over + 0.001)) no(`${name} is ${said(high)} m high: with \`up\` ${said(up)} it doesn’t fit between the floor at ${said(room.floor)} and the ceiling${room.ceiling === null ? '' : ` at ${said(over)}`}`);
  const place = (/** @type {number} */ along) => {
    if (along - half < from - 0.001 || along + half > to + 0.001) return { why: `${name} is ${said(half * 2)} m wide, and at ${said(along)} it goes past the end of the ${side} wall, which goes from ${said(from)} to ${said(to)}` };
    const face = [], heights = hangs ? [up + 0.03, up + high / 2, up + high - 0.03] : [0.04, 0.3, high / 2, high - 0.03].filter((h) => h < high).map((h) => room.floor + h), start = 0.5 * (room[w.along === 'x' ? 'z' : 'x'][0] + room[w.along === 'x' ? 'z' : 'x'][1]);
    for (const y of heights) for (const s of [-0.95, -0.5, 0, 0.5, 0.95]) { const o = new Vector3(start, y, start); o[w.along] = along + s * half; const h = p.shapes.through(o, way, { only: room.node }).find((/** @type {any} */ k) => k.normal.dot(way) < -0.3); if (h) face.push(h.point.dot(in_)); else if (hangs) face.push(-Infinity); }
    if (!face.length) return { why: `there is no wall behind ${name} at ${said(along)}` };
    const near = Math.max(...face);
    if (hangs && Math.min(...face) < near - 0.02) { const o = room.openings.find((/** @type {any} */ k) => k.wall === side && k.from < along + half && k.to > along - half); return { why: `the ${side} wall isn’t flat behind ${name} at ${said(along)}${o ? `: there is a ${o.door ? 'doorway' : 'window'} from ${said(o.from)} to ${said(o.to)}` : ''}` }; }
    const at = in_.clone().multiplyScalar(near + deep + (hangs ? 0.001 : AIR)); at[w.along] = along; at.sub(off(c, q));
    if (hangs || up !== null) return { p: at.setY(up - p.low), q, on: room.node };
    const l = level({ ...c, look: () => q }, [at.x, at.z]); return { ...l, q };
  };
  if (where.along !== undefined) { const r = place(where.along); return r.p ? r : no(r.why); }
  // nobody says where on it: the free place that is nearest to its middle
  const mid = (from + to) / 2, others = c.world.things.filter((/** @type {any} */ n) => n !== p.node && n !== room.node && !p.load.some((/** @type {any} */ l) => l.node === n)).map((/** @type {any} */ n) => c.world.boxOf(n)); let first = null, why = '';
  for (let k = 0; k * 0.05 <= (to - from) / 2; k++) for (const s of k ? [1, -1] : [1]) {
    const along = mid + s * k * 0.05, r = place(along); if (!r.p) { why ||= r.why; continue; }
    first ??= r; if (others.some((/** @type {Box3} */ o) => o.max.y > r.p.y + p.low + 0.03 && o.intersectsBox(footprint(c, r.p, q))) || (!hangs && room.openings.some((/** @type {any} */ o) => o.wall === side && o.door && o.from < along + half && o.to > along - half))) continue;
    return r;
  }
  return first ?? no(why);
}

/** Beside another thing, on the same level. */
function besideOf(c, other) {
  const { p, world, where } = c, side = where.side ?? 'right', s = SIDES[side] ?? no(`there is no side ${side}. There are: ${Object.keys(SIDES).join(', ')}`), q0 = turnedWith(other), its = world.ownBox(other), scale = other.object3d.getWorldScale(new Vector3());
  if (its.isEmpty()) no('that has no shape to stand beside'); its.min.multiply(scale); its.max.multiply(scale);
  const mid = its.getCenter(new Vector3()).setY(0).applyQuaternion(q0).add(new Vector3().setFromMatrixPosition(other.object3d.matrixWorld).setY(0)), size = its.getSize(new Vector3());
  const way = s.clone().applyQuaternion(q0), along = (s.x ? new Vector3(0, 0, -s.x) : new Vector3(1, 0, 0)).applyQuaternion(q0), reach = Math.abs(s.x) * size.x / 2 + Math.abs(s.z) * size.z / 2, gap = where.gap ?? 0.05, shift = where.shift ?? 0;
  let q = c.look(null, q0), at = new Vector3();
  for (let i = 0; i < 3; i++) {   // how far off it is hangs on how it is turned, and the other way round
    const r = new Vector3(c.half.x, 0, c.half.z), mine = Math.abs(way.dot(new Vector3(1, 0, 0).applyQuaternion(q))) * r.x + Math.abs(way.dot(new Vector3(0, 0, 1).applyQuaternion(q))) * r.z;
    at = mid.clone().addScaledVector(way, reach + gap + mine).addScaledVector(along, shift); q = c.look(at, q0);
  }
  const l = level({ ...c, look: () => q }, [at.x - off(c, q).x, at.z - off(c, q).z]);
  // what is beside something on a table stands on the table
  const under = p.shapes.through(new Vector3(at.x, world.boxOf(other).min.y + 0.05, at.z), DOWN, { far: 0.12 }).find((/** @type {any} */ h) => h.normal.y > 0.7);
  if (under && under.point.y > l.p.y + p.low + LOW) l.p.y = under.point.y - p.low;
  return { ...l, q, on: under?.node ?? l.on };
}

/** Hanging from the ceiling over a place. */
function under(c, [x, z]) {
  const at = new Vector3(x, 0, z), over = c.p.shapes.through(new Vector3(x, c.floor + 1, z), UP, { overhead: true }).find((/** @type {any} */ h) => h.normal.y < -0.5);
  return { p: at.setY((over?.point.y ?? c.floor + 2.6) - c.p.high), q: c.look(at), on: over?.node ?? null };
}

/** The free place on the floor that is nearest to the middle, and in no doorway. */
function anywhere(c, [x, z]) {
  const { world, room, p, name } = c, q = c.look(new Vector3(x, 0, z)), others = world.things.filter((/** @type {any} */ n) => n !== p.node && n !== room?.node).map((/** @type {any} */ n) => world.boxOf(n)).filter((/** @type {Box3} */ b) => b.max.y > c.floor + LOW && b.min.y < c.floor + 2 && (room || b.max.x - b.min.x < 3 || b.max.z - b.min.z < 3));
  const start = new Vector3(x, 0, z), wide = room ? Math.max(room.x[1] - room.x[0], room.z[1] - room.z[0]) / 2 : 6;
  for (const at of [start, ...rings(start, 0.1, wide)]) {
    const spot = at.clone().sub(off(c, q)).setY(c.floor + 0.02 - p.low), b = footprint(c, spot, q).expandByVector(new Vector3(0.05, 0, 0.05));
    if (room && (b.min.x < room.x[0] || b.max.x > room.x[1] || b.min.z < room.z[0] || b.max.z > room.z[1])) continue;
    if (others.some((/** @type {Box3} */ o) => o.intersectsBox(b)) || room?.openings.some((/** @type {any} */ o) => o.door && inDoorway(b, o, room))) continue;
    return level({ ...c, look: () => q }, [spot.x, spot.z]);
  }
  return no(`there is no free place on the floor for ${name}, which is ${said(c.half.x * 2)} × ${said(c.half.z * 2)} m: say where it should stand`);
}
/** Whether it stands where people come in: before a doorway, 90 cm deep. */
export function inDoorway(/** @type {Box3} */ b, /** @type {any} */ o, /** @type {any} */ room) {
  const [x0, x1, z0, z1] = o.wall === 'back' ? [o.from, o.to, room.z[0], room.z[0] + 0.9] : o.wall === 'front' ? [o.from, o.to, room.z[1] - 0.9, room.z[1]] : o.wall === 'left' ? [room.x[0], room.x[0] + 0.9, o.from, o.to] : [room.x[1] - 0.9, room.x[1], o.from, o.to];
  return b.min.x < x1 && b.max.x > x0 && b.min.z < z1 && b.max.z > z0;
}
