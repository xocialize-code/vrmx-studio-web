// Where a thing stands when somebody drags it: on the floor, on a table, against a wall or on one, under the ceiling. Worked
// out from the shapes that are seen, so it holds for any file, and without a picture, so the tests can drag too.
//
//   const p = new Placing(world, node)            node: the thing that is held
//   p.at(ray, { free })  → { matrix, on, touches } | null     where it stands with its foot under the pointer
//   p.load                                         what stood on it and goes along
//
// The rules: what stands goes to the nearest level place under the pointer that is large enough for it, and furniture stays on
// floors. What hangs (`placementOf`) goes flat onto the wall under the pointer. Near a wall or another thing it touches
// it, and it is never put into one. `free` (a key that is held) leaves out the touching and the steps.
import { Box3, Matrix4, Quaternion, Raycaster, Vector3 } from 'three';
import { eachSeen } from '../scene/world.js';

/** Nearer than this to a wall, a thing goes to touch it, metres. */
const NEAR = 0.09;
/** What is higher than this is furniture: it stands on floors, not on tables. A step or a platform is a floor. */
const TALL = 0.6, STEP = 0.32;
/** A thing's place goes in steps of this much: furniture, and what is small. */
const GRID = { large: 0.05, small: 0.01 };
/**
 * So far above what it stands on a loose thing is put down. In Rapier 0.21 a cylinder that touches a flat cylinder with a gap of exactly 0 falls through it: a round cup through a round table. The engine rounds the edges of
 * loose cylinders since e7ace76, so there a gap of 0 holds, and only a cup that stands 0.31 mm inside the table still falls. A thing put down with this gap is never at either.
 */
export const HAIR = 1e-4;
const UP = new Vector3(0, 1, 0), DOWN = new Vector3(0, -1, 0);
const round = (/** @type {number} */ v, /** @type {number} */ step) => Math.round(v / step) * step;

/**
 * Where a thing belongs: 'floor' (it stands), 'wall' or 'ceiling' (it hangs). What its file says (VRMX-I `placement`), else what its
 * shape says: its back is at its own place and it reaches below it, as a picture does.
 */
export function placementOf(world, node) {
  const said = node.manifest?.placement; if (['floor', 'wall', 'ceiling'].includes(said)) return said;
  if (!node.model) return 'floor';
  const b = world.ownBox(node); if (b.isEmpty()) return 'floor';
  return b.min.y < -0.02 && b.max.y > 0.02 && Math.abs(b.min.z) < 0.03 && b.max.z < 0.8 ? 'wall' : 'floor';
}

/** The shapes of a scene for rays: what is where, without what is held. */
export class Shapes {
  constructor(world, without) {
    this.ray = new Raycaster(); this.all = [];
    for (const n of world.things) if (!without.has(n)) {
      const box = world.boxOf(n); if (box.isEmpty()) continue;
      const meshes = /** @type {any[]} */ ([]); eachSeen(n.model, (o) => { if (![o.userData.own ?? o.material].flat().every((/** @type {any} */ m) => m?.transparent)) meshes.push(o); });
      this.all.push({ node: n, box, meshes, overhead: overheadOf(n) });
    }
  }
  /** Everything a ray goes through, nearest first: { point, normal, node, distance }. */
  through(origin, direction, { far = 200, overhead = false, only = null } = {}) {
    const { ray } = this, out = []; ray.set(origin, direction); ray.near = 0; ray.far = far;
    for (const s of this.all) {
      if (s.overhead && !overhead) continue;
      if (only && s.node !== only) continue;
      if (!ray.ray.intersectsBox(s.box)) continue;
      for (const h of ray.intersectObjects(s.meshes, false)) {
        if (!h.face) continue;
        const normal = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        out.push({ point: h.point, normal, node: s.node, distance: h.distance, box: s.box });
      }
    }
    return out.sort((a, b) => a.distance - b.distance);
  }
}
export function overheadOf(/** @type {any} */ n) { for (let p = n; p; p = p.parent) if (p.tags?.includes('overhead')) return true; return false; }

/** Whether a ray meets a wall there, from its front. The front of a cupboard is none. */
function isWall(/** @type {any} */ h, /** @type {Vector3} */ way) { const a = h.box.getSize(new Vector3()); return Math.abs(h.normal.y) < 0.35 && h.normal.dot(way) < 0 && a.y > 1.2 && Math.max(a.x, a.z) > 1.5; }

export class Placing {
  /**
   * @param {import('../scene/world.js').World} world
   * @param {any} node a live node; one without a shape (a light, the way in) is a point
   * @param {{ snap?: boolean }} [o]
   */
  constructor(world, node, { snap = true } = {}) {
    this.world = world; this.node = node; this.snap = snap;
    node.object3d.updateWorldMatrix(true, true);
    this.start = node.object3d.matrixWorld.clone();
    this.belongs = node.type === 'Marker' ? 'floor' : node.model ? placementOf(world, node) : 'air';
    this.own = node.model ? world.ownBox(node) : new Box3();
    this.scale = node.object3d.getWorldScale(new Vector3());
    /** Its half width and depth, its middle and its lowest point, in its own frame but in the world's metres. */
    const b = this.own.isEmpty() ? new Box3(new Vector3(-0.05, 0, -0.05), new Vector3(0.05, 0.05, 0.05)) : new Box3(this.own.min.clone().multiply(this.scale), this.own.max.clone().multiply(this.scale));
    this.half = b.getSize(new Vector3()).multiplyScalar(0.5); this.middle = b.getCenter(new Vector3()); this.low = b.min.y; this.high = b.max.y;
    this.hair = node.file?.plan?.bodies?.some((/** @type {any} */ k) => !k.kinematic) ? HAIR : 0;
    this.tall = this.half.y * 2 > TALL; this.wide = Math.max(this.half.x, this.half.z) * 2 > 0.3;
    this.load = node.model ? loadOf(world, node) : [];
    this.shapes = new Shapes(world, new Set([node, ...this.load.map((l) => l.node), ...below(node)]));
    this.floor = this.level();
    this.last = /** @type {any} */ (null);
  }

  /** The height of the scene's floor: the lowest level place that a lot stands on, or 0. */
  level() { const e = this.start.elements, h = this.shapes.through(new Vector3(e[12], e[13] + this.low + 0.05, e[14]), DOWN).find((x) => x.normal.y > 0.7 && x.box.max.x - x.box.min.x > 1.5 && x.box.max.z - x.box.min.z > 1.5); return h ? h.point.y : 0; }

  /** How it is turned now, in the world. */
  get turn() { return new Quaternion().setFromRotationMatrix((this.last?.matrix ?? this.start).clone().scale(new Vector3(1 / this.scale.x, 1 / this.scale.y, 1 / this.scale.z))); }

  /** @param {{ origin: Vector3, direction: Vector3 }} ray through the place on the screen where its foot is held @param {{ free?: boolean, turn?: Quaternion }} [o] */
  at(ray, { free = false, turn = this.turn } = {}) {
    const snap = this.snap && !free, found = this.belongs === 'air' ? this.inAir(ray, turn, snap) : this.belongs === 'wall' ? this.onWall(ray, snap) ?? this.standing(ray, turn, snap, free) : this.belongs === 'ceiling' ? this.underCeiling(ray, turn, snap) : this.standing(ray, turn, snap, free);
    if (!found) return this.last;
    this.last = { matrix: this.matrix(found.p, found.q), on: found.on ?? null, touches: found.touches ?? false };
    return this.last;
  }
  matrix(p, q) { return new Matrix4().compose(this.hair ? p.clone().setY(p.y + this.hair) : p, q, this.scale); }
  /** Everything that moves with it, where it is then: for the document. */
  all(matrix = (this.last?.matrix ?? this.start)) {
    const by = new Matrix4().multiplyMatrices(matrix, this.start.clone().invert());
    return [{ id: this.node.id, matrix }, ...this.load.map((l) => ({ id: l.node.id, matrix: new Matrix4().multiplyMatrices(by, l.start) }))];
  }

  /** On the first level place under the pointer that holds it. */
  standing(ray, turn, snap, free) {
    const hits = this.shapes.through(ray.origin, ray.direction);
    for (const h of hits) {
      if (h.normal.y < 0.7 || !this.holds(h, turn)) continue;
      return this.stand(h.point.clone(), h, turn, snap, free);
    }
    // the pointer is on a wall: at its foot, as far out as it needs
    const t = (this.floor - ray.origin.y) / ray.direction.y, wall = hits.find((h) => isWall(h, ray.direction));
    if (wall && !(t > 0 && t < wall.distance)) {
      const out = wall.normal.clone().setY(0).normalize(), deep = Math.abs(out.dot(new Vector3(1, 0, 0).applyQuaternion(turn))) * this.half.x + Math.abs(out.dot(new Vector3(0, 0, 1).applyQuaternion(turn))) * this.half.z;
      const p = wall.point.clone().addScaledVector(out, deep + 0.01); p.y = this.floor + 0.05;
      const h = this.shapes.through(p, DOWN, { far: 1 }).find((k) => k.normal.y > 0.7);
      if (h) return this.stand(h.point.clone(), h, turn, snap, free);
    }
    // beside everything: on the level of the floor, as if it went on
    if (!(t > 0) || t > 60) return null;
    return this.stand(ray.origin.clone().addScaledVector(ray.direction, t), null, turn, snap, free);
  }
  /** Whether a level place is one for it: furniture stays on floors, and most of what it stands on has to be there. */
  holds(h, turn) {
    const large = h.box.max.x - h.box.min.x > 1.5 && h.box.max.z - h.box.min.z > 1.5;
    if (this.tall && h.point.y > this.floor + STEP && !(large && h.box.max.y - h.point.y > 1)) return false;
    let held = 0;
    for (const [x, z] of [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) {
      const at = new Vector3(this.half.x * x, 0, this.half.z * z).applyQuaternion(turn).add(h.point); at.y = h.point.y + 0.03;
      if (this.shapes.through(at, DOWN, { far: 0.08 }).some((/** @type {any} */ k) => k.normal.y > 0.7)) held++;
    }
    return held >= 3;
  }
  stand(p, on, turn, snap, free) {
    const step = this.wide ? GRID.large : GRID.small;
    if (snap) { p.x = round(p.x, step); p.z = round(p.z, step); }
    const y = on ? on.point.y : this.floor, base = new Vector3(p.x, y - this.low, p.z);
    const touches = free || !this.node.model ? false : this.beside(base, turn);
    return { p: base, q: turn, on: on?.node ?? null, touches };
  }
  /**
   * Out of what it would stand in, and against what it nearly touches: from its middle to each of its four sides, low down and
   * halfway up. Two walls in a corner both hold it. → whether it touches something
   */
  beside(p, q) {
    const tall = this.half.y * 2, heights = [Math.min(0.12, tall / 2), tall / 2].filter((v, i, a) => !i || v - a[0] > 0.05);
    let touches = false;
    for (const [axis, half] of /** @type {[Vector3, number][]} */ ([[new Vector3(1, 0, 0), this.half.x], [new Vector3(0, 0, 1), this.half.z]])) {
      const side = axis.clone().applyQuaternion(q), gaps = [1, -1].map((sign) => {
        const way = side.clone().multiplyScalar(sign); let near = Infinity;
        for (const h of heights) {
          const from = this.middle.clone().applyQuaternion(q).add(p); from.y = p.y + this.low + h;
          const hit = this.shapes.through(from, way, { far: half + NEAR }).find((/** @type {any} */ k) => k.normal.dot(way) < -0.5);
          if (hit) near = Math.min(near, hit.distance - half);
        }
        return near;
      });
      const [a, b] = gaps; if (a === Infinity && b === Infinity) continue;
      if (a !== Infinity && b !== Infinity && a + b < 0) continue;   // no room at all: it stays where it is held
      const by = a < b ? a : -b;
      p.addScaledVector(side, by); touches = true;
    }
    return touches;
  }

  /** Flat on the wall under the pointer, its back to it. */
  onWall(ray, snap) {
    for (const h of this.shapes.through(ray.origin, ray.direction)) {
      if (!isWall(h, ray.direction)) { if (h.normal.y > 0.7) break; continue; }
      const out = h.normal.clone().setY(0).normalize(), q = new Quaternion().setFromAxisAngle(UP, Math.atan2(out.x, out.z)), p = h.point.clone();
      if (snap) { const along = new Vector3(-out.z, 0, out.x), way = p.dot(along); p.addScaledVector(along, round(way, GRID.large) - way); p.y = round(p.y, GRID.large); }
      p.addScaledVector(out, 0.001 - this.own.min.z * this.scale.z);
      return { p, q, on: h.node, touches: true };
    }
    return null;
  }

  /** Over the place under the pointer, as high as what is over it lets it. */
  underCeiling(ray, turn, snap) {
    const floor = this.shapes.through(ray.origin, ray.direction).find((/** @type {any} */ h) => h.normal.y > 0.7), t = (this.floor - ray.origin.y) / ray.direction.y;
    const p = floor ? floor.point.clone() : t > 0 && t < 60 ? ray.origin.clone().addScaledVector(ray.direction, t) : null;
    if (!p) return null;
    if (snap) { p.x = round(p.x, GRID.large); p.z = round(p.z, GRID.large); }
    const over = this.shapes.through(new Vector3(p.x, Math.max(p.y, this.floor) + 0.3, p.z), UP, { overhead: true }).find((/** @type {any} */ h) => h.normal.y < -0.5);
    p.y = (over ? over.point.y : this.start.elements[13] + this.high > this.floor + 1.5 ? this.start.elements[13] + this.high : this.floor + 2.6) - this.high;
    return { p, q: turn, on: over?.node ?? null, touches: !!over };
  }

  /** As high as it is, wherever the pointer goes: a light. */
  inAir(ray, turn, snap) {
    const y = this.start.elements[13], t = (y - ray.origin.y) / ray.direction.y;
    if (!(t > 0) || t > 60) return null;
    const p = ray.origin.clone().addScaledVector(ray.direction, t);
    if (snap) { p.x = round(p.x, GRID.large); p.z = round(p.z, GRID.large); }
    p.y = y; return { p, q: turn };
  }
}

/**
 * Where a thing meets the ground, in its own frame but in the world's metres: the places of its lowest edges, 5 cm apart at least, and its middle
 * when there is something low there too. So a bench round a corner doesn't stand on a rug that lies in the corner.
 */
export function feetOf(node, low, middle) {
  const inv = node.object3d.matrixWorld.clone().invert(), scale = node.object3d.getWorldScale(new Vector3()), into = new Matrix4(), v = new Vector3(), seen = new Map(), meshes = /** @type {any[]} */ ([]);
  eachSeen(node.model, (o) => {
    meshes.push(o); const at = o.geometry.attributes.position; if (!at) return; into.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(into).multiply(scale); if (v.y > low + 0.02) continue; const k = `${Math.round(v.x * 20)},${Math.round(v.z * 20)}`; if (!seen.has(k)) seen.set(k, new Vector3(v.x, 0, v.z)); }
  });
  const under = new Vector3(middle.x, low - 0.01, middle.z).divide(scale).applyMatrix4(node.object3d.matrixWorld), ray = new Raycaster(under, UP, 0, 0.04);
  if (ray.intersectObjects(meshes, false).length) seen.set('middle', new Vector3(middle.x, 0, middle.z));
  const all = [...seen.values()], most = 60; return all.length > most ? all.filter((_, i) => i % Math.ceil(all.length / most) === 0) : all;
}

/** What hangs on a node as a node of its own, all the way down. */
function below(node) { const out = /** @type {any[]} */ ([]); for (const c of node.children) out.push(c, ...below(c)); return out; }

/** What stands on a thing, and on that: { node, start (its matrix in the world) }. What hangs on it as a node goes along by itself. */
export function loadOf(world, node) {
  const out = /** @type {any[]} */ ([]), hung = new Set([node, ...below(node)]), boxes = new Map(world.things.map((/** @type {any} */ n) => [n, world.boxOf(n)]));
  const wide = (/** @type {Box3} */ b) => (b.max.x - b.min.x) * (b.max.z - b.min.z), room = wide(world.box);
  const ray = new Raycaster();
  for (let on = [node], i = 0; i < on.length && i < 40; i++) {
    const under = boxes.get(on[i]); if (!under || wide(under) > room * 0.5) continue;   // the floor takes nobody along
    for (const n of world.things) {
      if (hung.has(n) || on.includes(n) || n.inner) continue;
      const b = boxes.get(n), c = b.getCenter(new Vector3());
      if (b.isEmpty() || b.min.y < under.min.y + 0.05 || b.min.y > under.max.y + 0.02 || c.x < under.min.x || c.x > under.max.x || c.z < under.min.z || c.z > under.max.z || wide(b) > wide(under) * 1.2) continue;
      ray.set(new Vector3(c.x, b.min.y + 0.02, c.z), DOWN); ray.far = 0.06;
      const meshes = /** @type {any[]} */ ([]); eachSeen(on[i].model, (o) => meshes.push(o));
      const edge = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([x, z]) => { ray.ray.origin.set(c.x + x * (b.max.x - b.min.x), b.min.y + 0.02, c.z + z * (b.max.z - b.min.z)); return ray.intersectObjects(meshes, false).length > 0; });
      if (!edge) continue;
      on.push(n); n.object3d.updateWorldMatrix(true, false); out.push({ node: n, start: n.object3d.matrixWorld.clone() });
    }
  }
  return out;
}

/** Straight down from where it is until it stands on something: what stood on a table that is gone. → its matrix in the world */
export function letDown(world, node, without = /** @type {any[]} */ ([])) {
  const p = new Placing(world, node); p.shapes.all = p.shapes.all.filter((s) => !without.includes(s.node));
  const e = p.start.elements, y = e[13] + p.low, c = p.middle.clone().applyQuaternion(p.turn).add(new Vector3(e[12], 0, e[14]));
  const h = p.shapes.through(new Vector3(c.x, y + 0.02, c.z), DOWN).find((k) => k.normal.y > 0.7), m = p.start.clone();
  m.elements[13] = (h ? h.point.y + p.hair : Math.min(p.floor, y)) - p.low; return m;
}
