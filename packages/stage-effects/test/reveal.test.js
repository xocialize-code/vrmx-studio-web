// The reveal's clipping cut on the real model: taken off at the end, also from a material cloned while it ran (the live
// edits split the iris into one material per eye, and a split made mid-reveal used to keep the cut, hiding one eye).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { reveal } from '../src/reveal.js';

const scene = () => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.6, 0.3), new THREE.MeshBasicMaterial({ name: 'Iris' }));
  mesh.position.y = 0.8;
  root.add(mesh);
  return { root, mesh };
};

test('the cut is on while it runs and off at the end', () => {
  const { root, mesh } = scene();
  const r = reveal(root, { autoplay: false, ring: false });
  assert.equal(mesh.material.clippingPlanes.length, 1);
  r.seek(1);
  assert.equal(mesh.material.clippingPlanes, null);
});

test('a material cloned mid-reveal loses the cut at the end, and keeps planes of its own', () => {
  const { root, mesh } = scene();
  const own = new THREE.Plane(new THREE.Vector3(1, 0, 0), 2);
  const second = new THREE.MeshBasicMaterial({ name: 'Other', clippingPlanes: [own] });
  mesh.geometry.addGroup(0, 18, 0); mesh.geometry.addGroup(18, 18, 1);
  mesh.material = [mesh.material, second];
  const r = reveal(root, { autoplay: false, ring: false });
  r.seek(0.4);
  // what the live edits do: one material becomes two, the copy made from the cut original
  const [a, b] = mesh.material;
  mesh.material = [a, a.clone(), b.clone()];
  assert.equal(mesh.material[1].clippingPlanes.length, 1, 'the clone carries the cut while it runs');
  r.seek(1);
  assert.equal(mesh.material[0].clippingPlanes, null);
  assert.equal(mesh.material[1].clippingPlanes, null, 'the clone is whole again');
  assert.equal(mesh.material[2].clippingPlanes.length, 1, 'a clone keeps its own plane');
  assert.ok(mesh.material[2].clippingPlanes[0].normal.equals(own.normal));
});

// Node materials (WebGPURenderer, the VRMXG engine's stage): the cut is the material's maskNode, the wire a
// MeshBasicNodeMaterial built from TSL the caller hands in; at the end every material has its own mask back.
const tsl = await import('three/tsl');
const { MeshBasicNodeMaterial } = await import('three/webgpu');
const nodes = { ...tsl, MeshBasicNodeMaterial };
const nodeScene = () => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.6, 0.3), new MeshBasicNodeMaterial({ name: 'Iris' }));
  mesh.position.y = 0.8;
  root.add(mesh);
  return { root, mesh };
};

test('node materials: the cut is a mask while it runs, and the material\'s own mask comes back', () => {
  const { root, mesh } = nodeScene();
  const own = tsl.positionWorld.x.lessThan(5);
  mesh.material.maskNode = own;
  const r = reveal(root, { autoplay: false, ring: false, nodes });
  assert.ok(mesh.material.maskNode && mesh.material.maskNode !== own, 'the cut is added to its mask');
  const wire = mesh.children.find((c) => c.userData.revealWire);
  assert.ok(wire.material.isNodeMaterial && wire.material.wireframe, 'the wire is a node material');
  assert.ok(wire.material.colorNode && wire.material.opacityNode && wire.material.maskNode);
  r.seek(0.4);
  const clone = mesh.material.clone(); // a live edit's iris split, mid-reveal
  mesh.material = [mesh.material, clone];
  r.seek(1);
  assert.equal(mesh.material[0].maskNode, own);
  assert.equal(mesh.material[1].maskNode, own, 'the clone gets the mask it came with');
  assert.equal(mesh.children.filter((c) => c.userData.revealWire).length, 0, 'the wire is gone');
});

test('node materials without TSL from the caller: it says so rather than half-work', () => {
  const { root } = nodeScene();
  assert.throws(() => reveal(root, { autoplay: false, ring: false }), /node materials/);
});

test('autoplay false waits for play(), and play() after the end does nothing', async () => {
  const { root, mesh } = scene();
  const r = reveal(root, { autoplay: false, ring: false, duration: 0.05, respectReducedMotion: false });
  await new Promise((res) => setTimeout(res, 120));
  assert.equal(r.done, false, 'nothing ran before play()');
  r.play();
  await r.finished;
  assert.equal(r.done, true);
  assert.equal(mesh.material.clippingPlanes, null);
  r.play(); // no-op
});

test('node materials: a material with no mask of its own is left with none', () => {
  const { root, mesh } = nodeScene();
  const r = reveal(root, { autoplay: false, ring: false, nodes });
  assert.ok(mesh.material.maskNode);
  r.cancel();
  assert.equal(mesh.material.maskNode, null);
});

// A garment fitted to the body while the reveal runs: its geometry's bone numbers are of a longer skeleton the mesh is
// bound to, and the wire shares that geometry. Left on the old skeleton, measuring it threw (bones it doesn't have).
const skinnedScene = () => {
  const bones = (n) => Array.from({ length: n }, () => new THREE.Bone());
  const geometry = new THREE.BoxGeometry(0.4, 1.6, 0.3);
  const n = geometry.attributes.position.count;
  const weigh = (bone) => {
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : bone)), 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  };
  weigh(0);
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  const own = new THREE.Skeleton(bones(2)), wide = new THREE.Skeleton(bones(7));
  mesh.bind(own, new THREE.Matrix4());
  const root = new THREE.Group();
  root.add(mesh, ...own.bones, ...wide.bones);
  return { root, mesh, own, fit() { weigh(6); mesh.bind(wide, mesh.bindMatrix); }, unfit() { weigh(0); mesh.bind(own, mesh.bindMatrix); } };
};
const measure = (root) => { root.updateMatrixWorld(true); root.traverse((o) => { if (o.isSkinnedMesh) o.computeBoundingBox(); }); return new THREE.Box3().setFromObject(root); };

for (const how of ['follow', 'seek']) test(`the wire takes the skeleton its mesh is bound to mid-reveal (${how})`, () => {
  const { root, mesh, own, fit, unfit } = skinnedScene();
  const r = reveal(root, { autoplay: false, ring: false });
  r.seek(0.3);
  const twin = mesh.children.find((c) => c.userData.revealWire), made = twin.material.version;
  const next = () => (how === 'follow' ? r.follow() : r.seek(0.4));
  next();
  assert.equal(twin.material.version, made, 'nothing is made again while the skeleton is the same');
  fit(); next();
  assert.ok(twin.skeleton === mesh.skeleton, 'bound to the longer one');
  assert.equal(twin.material.version, made + 1);
  assert.ok(Math.abs(measure(root).max.y - 0.8) < 1e-6, 'measured as the model is');
  unfit(); next();
  assert.ok(twin.skeleton === own, 'and back to its own');
  measure(root);
  r.seek(1);
  assert.equal(mesh.children.length, 0);
  r.follow(); // after the end: nothing to do
});
