// Spring colliders for a hair item (PRD 2.0 H2-12): shapes on the body the hair is made for, so its spring chains don't
// swing through the head, neck, shoulders, back or upper arms. Spec has no colliders of its own (its VRMC_springBone
// lists none), so a fixed set is fitted to the body's bones at rest (the PRD's Q3, answered "a fixed set fitted to the
// body"): head spheres sized from the head measured in the viewport, a neck capsule to the head, a torso capsule down
// the upper chest, one across the shoulders, and one along each upper arm.
//
// Each collider set hangs on a humanoid bone (its role) with the bone's rest place in the body's coordinates; shapes
// are in that bone's space (VRMC_springBone 1.0 sphere and capsule). A hair item carries these bones as extra nodes
// mapped by role (rig.humanBones), and vrmxa-core's merge puts the colliders on the wearer's own bones.
// No three.js, so it runs in Node too.
//
// Inside the skin (2026-12-05): the first fit stood out of Spec's body (the shoulder capsule 8 mm above the shoulder
// and 22 mm behind the back, the neck capsule 14 mm behind the nape, the torso capsule about 5 cm behind the back and
// tilted 19° forward, its offsets written in the upper chest bone's own space, which Spec turns 19°), so hair lying on
// the body started inside a collider and was thrown off it when worn: a 60 cm curtain's outer clumps swung 30–36 cm
// over the shoulders, held still. Each shape is now placed from points in the body's axes and sized to sit about 3 mm
// inside Spec's skin as measured on the stage: the neck 28 mm (the nape 30–34 mm from its axis), the torso 55 mm along
// the back (the back from 67 mm behind the upper chest at the shoulder blades to 25 mm at the waist), the shoulders
// 35 mm under their top and inside the back, the upper arms 20 mm (30 mm thick at the shoulder, 19 mm at the elbow).
// The head's spheres were inside already. And a joint's hit radius is kept to the room it has at rest (hitRoom).
//
// The eyes (2026-12-05): a short capsule lying in each eye opening, so a lock that swings across the face is kept out of
// the eye rather than through it. Fitted on Spec (EYE_CAPSULE): 12 mm round, its axis 34 to 52 mm out from the middle
// at the opening's height, sloping back as the face does, so it fills the visible eye and its surface stays inside the
// skin around it (hair 2 mm off the skin is outside it). Springs only move hair: hair already in an eye at rest is the
// eye check's (Meshes › Check Hair in the Eyes), and a joint left in a capsule at rest is pushed out of it when worn.

const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qrot = (q, v) => {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
};
const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
// unit length: a body's rotations are 32-bit, so they add up to a hair over 1, and glTF takes no number past 1
const unit = (q) => { const l = Math.hypot(...q) || 1; return q.map((x) => x / l); };
const r4 = (v) => v.map((x) => Math.round(x * 1e4) / 1e4);

// Spec's head, measured the way the viewport measures any head (see App.vue): the reference the sizes scale from
export const SPEC_HEAD_BOX = Object.freeze({ min: [-0.1088, -0.0199, -0.1097], max: [0.1088, 0.2064, 0.1137] });
// The left eye's capsule on Spec, in head-bone space (metres): the opening's inner and outer ends of its axis, and its
// radius; the right eye's is its mirror. Measured from Spec's eye white and the face skin round it (the opening from
// 1.418 to 1.442 m up, the white 0 to 3 mm behind the lids, the face turning back 11 mm across the eye).
export const EYE_CAPSULE = Object.freeze({ inner: Object.freeze([0.034, 0.0592, 0.0741]), outer: Object.freeze([0.052, 0.0591, 0.0631]), radius: 0.012 });

/** The rest places of a VRM 1.0 body's humanoid bones: { role: { name, t, r } } in the body's coordinates. */
export function restBones(json) {
  const bones = json?.extensions?.VRMC_vrm?.humanoid?.humanBones || {};
  const nodes = json?.nodes || [];
  const parent = new Map();
  nodes.forEach((n, i) => (n.children || []).forEach((c) => parent.set(c, i)));
  const world = (i) => {
    const n = nodes[i];
    const t = n.translation || [0, 0, 0], r = n.rotation || [0, 0, 0, 1];
    if (!parent.has(i)) return { t, r };
    const p = world(parent.get(i));
    const pt = qrot(p.r, t);
    return { t: [p.t[0] + pt[0], p.t[1] + pt[1], p.t[2] + pt[2]], r: qmul(p.r, r) };
  };
  const out = {};
  for (const [role, b] of Object.entries(bones)) if (Number.isInteger(b?.node) && nodes[b.node]) out[role] = { name: nodes[b.node].name || role, ...world(b.node) };
  return out;
}

/**
 * The colliders for a body (its glTF JSON) → [{ role, name, t, r, shapes: [{ sphere: { offset, radius } } |
 * { capsule: { offset, radius, tail } }] }]. `headBox`: the head's box in head-bone space (metres), else Spec's.
 * A body with no humanoid but a head (the clay head's stand-in) gets the head's colliders only.
 */
export function fitColliders(json, { headBox = SPEC_HEAD_BOX, eyes = true } = {}) {
  const B = restBones(json);
  if (!B.head) return [];
  const ext = [0, 1, 2].map((k) => headBox.max[k] - headBox.min[k]);
  const mid = [0, 1, 2].map((k) => (headBox.max[k] + headBox.min[k]) / 2);
  const size = Math.min(...ext) / Math.min(...[0, 1, 2].map((k) => SPEC_HEAD_BOX.max[k] - SPEC_HEAD_BOX.min[k])); // ~1 on Spec
  const local = (role, p) => qrot(qinv(B[role].r), sub(p, B[role].t)); // a body point in a bone's space
  const out = [];
  const add = (role, shapes) => { if (B[role]) out.push({ role, name: B[role].name, t: r4(B[role].t), r: unit(B[role].r).map((x) => Math.round(x * 1e7) / 1e7), shapes }); };

  // the head: the cranium (inside the scalp, so roots aren't pushed off it) and the jaw
  const minE = Math.min(...ext);
  const head = [
    { sphere: { offset: r4([0, headBox.min[1] + 0.62 * ext[1], mid[2] - 0.008]), radius: +(0.36 * minE).toFixed(4) } },
    { sphere: { offset: r4([0, headBox.min[1] + 0.3 * ext[1], mid[2] + 0.006]), radius: +(0.27 * minE).toFixed(4) } },
  ];
  // the eyes: Spec's capsule, carried to this head by its box (each axis in step with the head's size along it)
  if (eyes) {
    const S = SPEC_HEAD_BOX, onHead = (p, side) => r4([side * p[0] * (ext[0] / (S.max[0] - S.min[0])), headBox.min[1] + (p[1] - S.min[1]) * (ext[1] / (S.max[1] - S.min[1])), headBox.min[2] + (p[2] - S.min[2]) * (ext[2] / (S.max[2] - S.min[2]))]);
    for (const side of [1, -1]) head.push({ capsule: { offset: onHead(EYE_CAPSULE.inner, side), tail: onHead(EYE_CAPSULE.outer, side), radius: +(EYE_CAPSULE.radius * size).toFixed(4) } });
  }
  add('head', head);
  // the neck: a capsule from its bone to the head's
  if (B.neck) add('neck', [{ capsule: { offset: [0, 0, 0], tail: r4(local('neck', B.head.t)), radius: +(0.028 * size).toFixed(4) } }]);
  // the upper body: a torso capsule down the back, leaning as the back does, and one across the shoulders under their
  // top; points in the body's axes from the chest bone, then into its space (local), so a turned bone doesn't tilt them
  const chest = B.upperChest ? 'upperChest' : B.chest ? 'chest' : null;
  if (chest) {
    const c = B[chest].t, at = (d) => r4(local(chest, [c[0] + d[0] * size, c[1] + d[1] * size, c[2] + d[2] * size]));
    const shapes = [{ capsule: { offset: at([0, 0.084, -0.0135]), tail: at([0, -0.126, 0.0285]), radius: +(0.055 * size).toFixed(4) } }];
    if (B.leftUpperArm && B.rightUpperArm) {
      const across = (a) => r4(local(chest, [a[0] * 0.8, a[1] - 0.008 * size, a[2] + 0.0015 * size]));
      shapes.push({ capsule: { offset: across(B.leftUpperArm.t), tail: across(B.rightUpperArm.t), radius: +(0.035 * size).toFixed(4) } });
    }
    add(chest, shapes);
  }
  // the upper arms, shoulder to elbow
  for (const [arm, low] of [['leftUpperArm', 'leftLowerArm'], ['rightUpperArm', 'rightLowerArm']]) {
    if (B[arm] && B[low]) add(arm, [{ capsule: { offset: [0, 0, 0], tail: r4(local(arm, B[low].t)), radius: +(0.02 * size).toFixed(4) } }]);
  }
  return out;
}

// The arms hanging relaxed (the stage's still pose, as a body stands in the game): each upper arm turned about the
// body's forward axis, radians (the normalized bone's rotation.z), from the T-pose the item's colliders are written in.
export const RELAXED_ARMS = Object.freeze([['leftUpperArm', -1.12], ['rightUpperArm', 1.12]]);

const rotZ = (a, v) => [Math.cos(a) * v[0] - Math.sin(a) * v[1], Math.sin(a) * v[0] + Math.cos(a) * v[1], v[2]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The colliders' shapes in the body's coordinates: [{ a, b, r }] (a sphere has a = b); with `relaxed`, the arms down. */
export function colliderShapes(colliders, { relaxed = false } = {}) {
  const out = [];
  for (const c of colliders || []) {
    const turn = relaxed ? RELAXED_ARMS.find(([role]) => role === c.role)?.[1] : null;
    const place = (p) => { const v = qrot(c.r, p); return [c.t[0] + (turn ? rotZ(turn, v)[0] : v[0]), c.t[1] + (turn ? rotZ(turn, v)[1] : v[1]), c.t[2] + (turn ? rotZ(turn, v)[2] : v[2])]; };
    for (const s of c.shapes || []) {
      const g = s.sphere || s.capsule;
      out.push({ a: place(g.offset), b: place(s.capsule ? g.tail : g.offset), r: g.radius });
    }
  }
  return out;
}
/** How far `p` is outside a shape (negative: inside it). */
export function outside(p, { a, b, r }) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const u = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / L2)) : 0;
  return dist(p, [a[0] + ab[0] * u, a[1] + ab[1] * u, a[2] + ab[2] * u]) - r;
}

export const HIT_ROOM = Object.freeze({ margin: 0.001, least: 0.002 });

/**
 * Keep each spring joint's hit radius to the room it has at rest, so no joint starts inside a collider and is thrown
 * off when worn. A joint's sphere sits on its tail (the next joint along the spring, as VRMC_springBone collides it); its
 * room is its distance from the nearest collider's surface, with the item's arms out (the T-pose it is written in) and
 * hanging relaxed, less `margin`; never below `least`, and never more than the lock's own (its half width). Changed in
 * place: `rig` is a rig's { joints, springs } (joint positions in head-bone space), `head` where the head bone is in
 * the body ({ headTranslation, headRotation }). → how many joints were narrowed
 */
export function hitRoom(rig, colliders, head = {}) {
  const shapes = [...colliderShapes(colliders), ...colliderShapes(colliders.filter((c) => RELAXED_ARMS.some(([role]) => role === c.role)), { relaxed: true })];
  if (!shapes.length) return 0;
  const R = head.headRotation || [0, 0, 0, 1], T = head.headTranslation || [0, 0, 0];
  const body = (p) => { const v = qrot(R, p); return [v[0] + T[0], v[1] + T[1], v[2] + T[2]]; };
  let n = 0;
  for (const s of rig.springs || []) {
    s.joints.forEach((j, k) => {
      if (!('hitRadius' in j) || k + 1 >= s.joints.length) return;
      const tail = body(rig.joints[s.joints[k + 1].joint].position);
      const room = Math.min(...shapes.map((x) => outside(tail, x))) - HIT_ROOM.margin;
      const r = Math.max(HIT_ROOM.least, Math.min(j.hitRadius, room));
      if (r < j.hitRadius) { j.hitRadius = +r.toFixed(4); n++; }
    });
  }
  return n;
}
