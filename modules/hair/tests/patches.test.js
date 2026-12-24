// A large mesh cut into patches for many rays (src/viewport/patches.js): the same hits as three.js finds on the whole
// mesh, to the last bit, for fewer triangles tested.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { patchesOf, PATCH } from '../src/viewport/patches.js';

const place = new THREE.Matrix4().compose(new THREE.Vector3(0.2, 1.3, -0.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.1, -0.3)), new THREE.Vector3(1.3, 0.8, 1));
const middle = new THREE.Vector3().setFromMatrixPosition(place);

/** Rays towards the middle from all round and rays past it, some that miss: → each one's distances, near to far. */
function distances(objects, far = Infinity) {
  const ray = new THREE.Raycaster(), out = [];
  for (let i = 0; i < 10; i++) for (let j = 0; j < 20; j++) for (const aside of [0, 0.35, 0.9]) {
    const phi = ((i + 0.5) / 10) * Math.PI, th = (j / 20) * Math.PI * 2;
    const d = new THREE.Vector3(Math.sin(phi) * Math.sin(th), Math.cos(phi), Math.sin(phi) * Math.cos(th));
    ray.set(middle.clone().addScaledVector(d, 4).add(new THREE.Vector3(aside, aside / 2, 0)), d.clone().negate());
    ray.far = far;
    out.push(ray.intersectObjects(objects, false).map((h) => h.distance));
  }
  return out;
}
function whole(geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.matrixAutoUpdate = false;
  m.matrixWorld.copy(place);
  return m;
}
const same = (geometry, material, far) => {
  const a = distances([whole(geometry, material)], far), b = distances(patchesOf(geometry, material, place), far);
  expect(a.filter((h) => h.length).length).toBeGreaterThan(100);
  expect(a.filter((h) => !h.length).length).toBeGreaterThan(100);
  expect(b).toEqual(a);
};
const knot = () => new THREE.TorusKnotGeometry(0.6, 0.22, 160, 16);

describe('a mesh in patches', () => {
  it('gives a ray the hits the whole mesh gives it', () => {
    same(knot(), new THREE.MeshBasicMaterial());
    same(knot(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    same(knot(), new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
    same(knot(), new THREE.MeshBasicMaterial(), 3.6); // rays that end inside it
  });

  it('also without an index, with a part of it drawn, and with a material per group', () => {
    same(knot().toNonIndexed(), new THREE.MeshBasicMaterial());
    const part = knot();
    part.setDrawRange(600, 9000);
    same(part, new THREE.MeshBasicMaterial());
    const groups = knot();
    groups.addGroup(0, 6000, 0); groups.addGroup(6000, 3000, 2); groups.addGroup(9000, 6000, 1);
    same(groups, [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ side: THREE.BackSide })]);
  });

  it('leaves out morph targets, which are at zero in a mesh nobody has set', () => {
    const g = knot(), moved = g.attributes.position.clone();
    for (let i = 0; i < moved.count; i++) moved.setX(i, moved.getX(i) + 5);
    g.morphAttributes.position = [moved];
    same(g, new THREE.MeshBasicMaterial());
    expect(patchesOf(g, new THREE.MeshBasicMaterial(), place)[0].geometry.morphAttributes.position).toBe(undefined);
  });

  it('has every triangle once, in patches that are small beside the mesh', () => {
    const g = knot(), P = patchesOf(g, new THREE.MeshBasicMaterial(), place), n = g.index.count / 3;
    const of = (idx) => { const l = []; for (let t = 0; t < idx.count; t += 3) l.push([idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)].join()); return l; };
    expect(P.length).toBe(Math.ceil(n / PATCH));
    expect(P.flatMap((m) => of(m.geometry.index)).sort()).toEqual(of(g.index).sort());
    g.computeBoundingSphere();
    const radii = P.map((m) => m.geometry.boundingSphere.radius).sort((a, b) => a - b);
    expect(radii[radii.length >> 1]).toBeLessThan(g.boundingSphere.radius / 2);
  });

  it('is empty for a mesh with nothing to draw', () => {
    expect(patchesOf(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3)), new THREE.MeshBasicMaterial(), place)).toEqual([]);
  });
});
