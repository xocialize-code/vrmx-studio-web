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
const r4 = (v) => v.map((x) => Math.round(x * 1e4) / 1e4);

// Spec's head, measured the way the viewport measures any head (see App.vue): the reference the sizes scale from
export const SPEC_HEAD_BOX = Object.freeze({ min: [-0.1088, -0.0199, -0.1097], max: [0.1088, 0.2064, 0.1137] });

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
export function fitColliders(json, { headBox = SPEC_HEAD_BOX } = {}) {
  const B = restBones(json);
  if (!B.head) return [];
  const ext = [0, 1, 2].map((k) => headBox.max[k] - headBox.min[k]);
  const mid = [0, 1, 2].map((k) => (headBox.max[k] + headBox.min[k]) / 2);
  const size = Math.min(...ext) / Math.min(...[0, 1, 2].map((k) => SPEC_HEAD_BOX.max[k] - SPEC_HEAD_BOX.min[k])); // ~1 on Spec
  const local = (role, p) => qrot(qinv(B[role].r), sub(p, B[role].t)); // a body point in a bone's space
  const out = [];
  const add = (role, shapes) => { if (B[role]) out.push({ role, name: B[role].name, t: r4(B[role].t), r: B[role].r.map((x) => Math.round(x * 1e7) / 1e7), shapes }); };

  // the head: the cranium (inside the scalp, so roots aren't pushed off it) and the jaw
  const minE = Math.min(...ext);
  add('head', [
    { sphere: { offset: r4([0, headBox.min[1] + 0.62 * ext[1], mid[2] - 0.008]), radius: +(0.36 * minE).toFixed(4) } },
    { sphere: { offset: r4([0, headBox.min[1] + 0.3 * ext[1], mid[2] + 0.006]), radius: +(0.27 * minE).toFixed(4) } },
  ]);
  // the neck: a capsule from its bone to the head's
  if (B.neck) add('neck', [{ capsule: { offset: [0, 0, 0], tail: r4(local('neck', B.head.t)), radius: +(0.043 * size).toFixed(4) } }]);
  // the upper body: a torso capsule down the back and front, and one across the shoulders to the upper arms
  const chest = B.upperChest ? 'upperChest' : B.chest ? 'chest' : null;
  if (chest) {
    const shapes = [{ capsule: { offset: r4([0, 0.07 * size, -0.01]), tail: r4([0, -0.2 * size, -0.01]), radius: +(0.09 * size).toFixed(4) } }];
    if (B.leftUpperArm && B.rightUpperArm) {
      const l = local(chest, B.leftUpperArm.t), r = local(chest, B.rightUpperArm.t);
      shapes.push({ capsule: { offset: r4([l[0] * 0.8, l[1] - 0.01, l[2] - 0.01]), tail: r4([r[0] * 0.8, r[1] - 0.01, r[2] - 0.01]), radius: +(0.055 * size).toFixed(4) } });
    }
    add(chest, shapes);
  }
  // the upper arms, shoulder to elbow
  for (const [arm, low] of [['leftUpperArm', 'leftLowerArm'], ['rightUpperArm', 'rightLowerArm']]) {
    if (B[arm] && B[low]) add(arm, [{ capsule: { offset: [0, 0, 0], tail: r4(local(arm, B[low].t)), radius: +(0.034 * size).toFixed(4) } }]);
  }
  return out;
}
