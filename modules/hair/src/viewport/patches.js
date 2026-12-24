// Many rays against one large still mesh (stage.headField's 2,592). three.js tests every triangle for every ray, and
// adds up the morph targets at every corner, also when all of them are at zero: 10 seconds for Spec in WebKit. Here the
// mesh is cut into patches of triangles that lie near each other, each a small mesh of its own with its own bounding
// sphere, so a ray that misses the sphere is done with the whole patch. The triangles, and three's own test of them, are
// the same, so every hit is the same to the last bit.
import * as THREE from 'three';

/** Triangles in a patch. */
export const PATCH = 32; // of 8 to 1024, the quickest for Spec (9,408 triangles, 0.6 s); fewer would cost a larger model

// 10 bits spread out to every third place
function spread(v) {
  v = (v | (v << 16)) & 0x030000ff;
  v = (v | (v << 8)) & 0x0300f00f;
  v = (v | (v << 4)) & 0x030c30c3;
  return (v | (v << 2)) & 0x09249249;
}

/**
 * `geometry` as it is stored (not skinned, no morph targets), in patches → [THREE.Mesh] at `matrixWorld`, for
 * raycaster.intersectObjects. They share its positions: drop them when the rays are done, there is nothing to dispose.
 * A hit's distance, point and sides are the mesh's; its `object` is the patch, and it has no texture coordinates.
 */
export function patchesOf(geometry, material, matrixWorld, size = PATCH) {
  const pos = geometry.attributes.position, index = geometry.index, out = [];
  const count = index ? index.count : pos.count, { start, count: drawn } = geometry.drawRange;
  const from = Math.max(0, start), to = Math.min(count, start + drawn);
  if (Array.isArray(material)) {
    for (const g of geometry.groups) if (material[g.materialIndex]) cut(Math.max(from, g.start), Math.min(to, g.start + g.count), material[g.materialIndex]);
  } else if (material) cut(from, to, material);
  return out;

  function cut(a, b, mat) {
    const n = Math.floor((b - a) / 3);
    if (n <= 0) return;
    const corner = (t, k) => (index ? index.getX(a + t * 3 + k) : a + t * 3 + k);
    // the triangles in order along a curve that fills the box, by their middles: neighbours in the list are neighbours
    const mid = new Float32Array(n * 3), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let t = 0; t < n; t++) {
      for (let k = 0; k < 3; k++) { const v = corner(t, k); mid[t * 3] += pos.getX(v) / 3; mid[t * 3 + 1] += pos.getY(v) / 3; mid[t * 3 + 2] += pos.getZ(v) / 3; }
      for (let d = 0; d < 3; d++) { const m = mid[t * 3 + d]; if (m < lo[d]) lo[d] = m; if (m > hi[d]) hi[d] = m; }
    }
    const step = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 1023 || 1;
    const order = new Float64Array(n);
    for (let t = 0; t < n; t++) {
      const [x, y, z] = [0, 1, 2].map((d) => spread(Math.floor((mid[t * 3 + d] - lo[d]) / step)));
      order[t] = (x + y * 2 + z * 4) * 0x400000 + t; // room for 4 million triangles below the place on the curve
    }
    order.sort();
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (let s = 0; s < n; s += size) {
      const m = Math.min(size, n - s), own = new Uint32Array(m * 3);
      for (let i = 0; i < m; i++) { const t = order[s + i] % 0x400000; for (let k = 0; k < 3; k++) own[i * 3 + k] = corner(t, k); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', pos);
      g.setIndex(new THREE.BufferAttribute(own, 1));
      box.makeEmpty();
      for (const i of own) box.expandByPoint(v.fromBufferAttribute(pos, i));
      const ball = box.getBoundingSphere(new THREE.Sphere());
      ball.radius = ball.radius * 1.0001 + 1e-6; // a hair wider than it needs, so rounding never loses a triangle at its rim
      g.boundingSphere = ball;
      const mesh = new THREE.Mesh(g, mat);
      mesh.matrixAutoUpdate = false;
      mesh.matrixWorld.copy(matrixWorld);
      out.push(mesh);
    }
  }
}
