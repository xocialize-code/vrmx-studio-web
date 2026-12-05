// The spring colliders inside the skin and each joint's hit radius kept to its room at rest (src/core/colliders.js):
// worn, no joint starts inside a collider, so hair lying on the shoulders or the nape isn't thrown off it (a 60 cm
// curtain's outer clumps swung 30–36 cm over the shoulders, held still, with the first fit).
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fitColliders, colliderShapes, outside, hitRoom, HIT_ROOM, RELAXED_ARMS } from '../src/core/colliders.js';
import { parseDocument } from '../src/core/document.js';
import { hairGlb } from '../src/core/export.js';
import { headOf } from '../src/hair-locks/body.js';
import { parseGlb } from '@vrmxa-core/glb.js';

const specPath = process.env.VRMXA_SPEC_VRM || path.resolve(__dirname, '../../../../vrmx-specification/assets/spec/spec.vrm');
const spec = () => parseGlb(new Uint8Array(readFileSync(specPath))).json;
const sample = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;

// a body of bones only: the head, a turned upper chest (as Spec's, 19°), the upper arms and the lower arms
const q = (deg) => [Math.sin((deg * Math.PI) / 360), 0, 0, Math.cos((deg * Math.PI) / 360)];
function bonesOnly(chestTurn = -19.4) {
  const nodes = [
    { name: 'Hips', translation: [0, 0.9, 0], children: [1] },
    { name: 'UpperChest', translation: [0, 0.27, 0], rotation: q(chestTurn), children: [2, 4, 6] },
    { name: 'Neck', translation: [0, 0.13, -0.04], rotation: q(-chestTurn), children: [3] },
    { name: 'Head', translation: [0, 0.07, 0.01] },
    { name: 'L_UpperArm', translation: [0.11, 0.09, -0.03], rotation: q(-chestTurn), children: [5] },
    { name: 'L_LowerArm', translation: [0.22, 0, 0] },
    { name: 'R_UpperArm', translation: [-0.11, 0.09, -0.03], rotation: q(-chestTurn), children: [7] },
    { name: 'R_LowerArm', translation: [-0.22, 0, 0] },
  ];
  const humanBones = { hips: { node: 0 }, upperChest: { node: 1 }, neck: { node: 2 }, head: { node: 3 }, leftUpperArm: { node: 4 }, leftLowerArm: { node: 5 }, rightUpperArm: { node: 6 }, rightLowerArm: { node: 7 } };
  return { nodes, extensions: { VRMC_vrm: { humanoid: { humanBones } } } };
}

describe('the colliders', () => {
  it('places the torso and shoulders in the body\'s axes, whatever way the chest bone is turned', () => {
    const turned = colliderShapes(fitColliders(bonesOnly(-19.4)));
    const straight = colliderShapes(fitColliders(bonesOnly(0)));
    expect(turned.length).toBe(straight.length);
    // the chest bone sits in the same place both ways, so the torso and shoulder capsules come out the same in the body
    const torso = (s) => s.find((x) => Math.abs(x.r - 0.055) < 1e-9 && x.a[0] === 0);
    for (const k of ['a', 'b']) for (let c = 0; c < 3; c++) expect(torso(turned)[k][c]).toBeCloseTo(torso(straight)[k][c], 3);
    // the torso leans as a back does: its foot forward of its top, by 42 mm over 21 cm (not the 9 cm of a turned bone)
    expect(torso(turned).b[2] - torso(turned).a[2]).toBeCloseTo(0.042, 3);
  });

  it.skipIf(!existsSync(specPath))('sits inside Spec as measured: the neck, torso, shoulders and arms', () => {
    const s = colliderShapes(fitColliders(spec()));
    const by = (r) => s.filter((x) => Math.abs(x.r - r) < 1e-9);
    expect(by(0.028)).toHaveLength(1); // the neck: its back 30–34 mm from the axis
    const [torso, shoulders] = [by(0.055)[0], by(0.035)[0]];
    // the torso's back a few mm inside Spec's, whose back is 68 mm behind at the shoulder blades (1.25 m) and 24 mm at 1.06 m
    expect(torso.a[1]).toBeCloseTo(1.25, 2); expect(torso.a[2] - 0.055).toBeCloseTo(-0.0645, 2);
    expect(torso.b[1]).toBeCloseTo(1.04, 2); expect(torso.b[2] - 0.055).toBeCloseTo(-0.022, 2);
    // the shoulders under their top (1.289–1.292 m at ±9 cm) and inside the back (−64 mm there)
    expect(shoulders.a[1] + 0.035).toBeLessThan(1.289);
    expect(shoulders.a[2] - 0.035).toBeGreaterThan(-0.064);
    expect(by(0.02)).toHaveLength(2); // the upper arms: 30 mm thick at the shoulder, 19 at the elbow
  });
});

describe('a joint\'s hit radius kept to its room at rest', () => {
  // a rig of one spring down past a sphere collider on the head bone at the origin: joints at y 0, −0.05, −0.10
  const rig = (x, r = 0.02) => ({
    joints: [{ position: [0, 0, 0] }, { position: [x, -0.05, 0] }, { position: [x, -0.1, 0] }],
    springs: [{ joints: [{ joint: 0, hitRadius: r }, { joint: 1, hitRadius: r }, { joint: 2 }] }],
  });
  const ball = [{ role: 'head', t: [0, 0, 0], r: [0, 0, 0, 1], shapes: [{ sphere: { offset: [0, -0.05, 0], radius: 0.03 } }] }];

  it('narrows a joint whose sphere would start inside a collider, on its tail, to the room less the margin', () => {
    const g = rig(0.045);
    expect(hitRoom(g, ball)).toBe(1);
    expect(g.springs[0].joints[0].hitRadius).toBeCloseTo(0.045 - 0.03 - HIT_ROOM.margin, 6); // its tail, joint 1
    expect(g.springs[0].joints[1].hitRadius).toBe(0.02); // joint 2, 0.054 from the centre: room enough
  });

  it('never widens one, and keeps a least radius for a tail inside a collider', () => {
    const g = rig(0.2, 0.01);
    expect(hitRoom(g, ball)).toBe(0);
    expect(g.springs[0].joints.map((j) => j.hitRadius)).toEqual([0.01, 0.01, undefined]);
    const inside = rig(0.01);
    hitRoom(inside, ball);
    expect(inside.springs[0].joints[0].hitRadius).toBe(HIT_ROOM.least);
  });

  it('allows for the arms hanging relaxed, as well as out in the T-pose the item is written in', () => {
    const arm = [{ role: 'leftUpperArm', t: [0.1, 0, 0], r: [0, 0, 0, 1], shapes: [{ capsule: { offset: [0, 0, 0], tail: [0.2, 0, 0], radius: 0.02 } }] }];
    const turn = RELAXED_ARMS.find(([r]) => r === 'leftUpperArm')[1];
    const hand = [0.1 + 0.1 * Math.cos(turn), 0.1 * Math.sin(turn), 0]; // halfway down the relaxed arm
    expect(colliderShapes(arm, { relaxed: true })[0].b[1]).toBeLessThan(-0.15);
    const g = { joints: [{ position: [0.3, 0.2, 0] }, { position: [hand[0], hand[1], 0.035] }], springs: [{ joints: [{ joint: 0, hitRadius: 0.03 }, { joint: 1 }] }] };
    expect(outside([hand[0], hand[1], 0.035], colliderShapes(arm)[0])).toBeGreaterThan(0.03); // far from the arm held out
    hitRoom(g, arm);
    expect(g.springs[0].joints[0].hitRadius).toBeCloseTo(0.035 - 0.02 - HIT_ROOM.margin, 6);
  });

  it.skipIf(!existsSync(specPath))('leaves no joint of the sample, worn on Spec, starting inside a collider, arms out or relaxed', () => {
    const json = spec(), { hair, colliders } = hairGlb(sample(), { body: json });
    const wide = hairGlb(sample(), { body: json, colliders: false }).hair.rig; // as drawn: each joint's half width
    const shapes = [...colliderShapes(colliders), ...colliderShapes(colliders, { relaxed: true })];
    const { headTranslation: T, headRotation: R } = headOf(json);
    const rot = (p) => { const [x, y, z, w] = R, tx = 2 * (y * p[2] - z * p[1]), ty = 2 * (z * p[0] - x * p[2]), tz = 2 * (x * p[1] - y * p[0]); return [p[0] + w * tx + (y * tz - z * ty) + T[0], p[1] + w * ty + (z * tx - x * tz) + T[1], p[2] + w * tz + (x * ty - y * tx) + T[2]]; };
    let narrowed = 0, checked = 0;
    hair.rig.springs.forEach((s, i) => s.joints.forEach((j, k) => {
      if (!('hitRadius' in j) || k + 1 >= s.joints.length) return;
      const tail = rot(hair.rig.joints[s.joints[k + 1].joint].position);
      const room = Math.min(...shapes.map((x) => outside(tail, x)));
      checked++;
      expect(room).toBeGreaterThan(0); // the tail itself outside every collider
      if (j.hitRadius > HIT_ROOM.least) expect(j.hitRadius).toBeLessThanOrEqual(room - HIT_ROOM.margin + 1e-4);
      const was = wide.springs[i].joints[k].hitRadius;
      expect(j.hitRadius).toBeLessThanOrEqual(was);
      if (j.hitRadius < was) narrowed++;
    }));
    expect(checked).toBeGreaterThan(20);
    expect(narrowed).toBeGreaterThan(0);
  });
});
