// A sculpt's vertices as a small GLB the repository can keep: POSITION alone, drawn as points, no faces, normals or
// textures. A TRELLIS.2 mesh is about 13 MB; 40,000 of its vertices are under half a megabyte, and enough for what the
// checks ask of it (where it sits, its size, how much of its scalp is inside the head). fit-report-lib's loadAtRest
// reads it like any other GLB.
import { loadAtRest } from './fit-report-lib.mjs';

/** Every vertex of a .glb, in world space, as one Float32Array. */
export function glbPoints(bytes) {
  const { geometries } = loadAtRest(bytes);
  const n = geometries.reduce((s, g) => s + g.attributes.position.array.length, 0), all = new Float32Array(n);
  let o = 0; for (const g of geometries) { all.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  return all;
}

/**
 * At most `want` of `points` (every k-th, so the same input always gives the same file) as a GLB of points. `asset`
 * is the source's glTF asset record, kept so its licence notice and attribution travel with the copy.
 */
export function pointsGlb(points, want, { asset = {}, generator = 'points' } = {}) {
  const n = points.length / 3, step = Math.max(1, Math.ceil(n / want)), m = Math.ceil(n / step);
  const pos = new Float32Array(m * 3), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0, j = 0; i < n; i += step, j++) for (let c = 0; c < 3; c++) {
    const v = points[i * 3 + c]; pos[j * 3 + c] = v; if (v < min[c]) min[c] = v; if (v > max[c]) max[c] = v;
  }
  const json = {
    asset: { ...asset, version: '2.0', generator: `${generator} (vrmx-studio-web points-glb)` },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'points' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, mode: 0 }] }],
    buffers: [{ byteLength: pos.byteLength }], bufferViews: [{ buffer: 0, byteLength: pos.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: m, type: 'VEC3', min, max }],
  };
  let text = new TextEncoder().encode(JSON.stringify(json));
  const pad = (4 - (text.length % 4)) % 4;
  text = Uint8Array.from([...text, ...new Array(pad).fill(0x20)]);
  const total = 12 + 8 + text.length + 8 + pos.byteLength, out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, text.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(text, 20);
  const b = 20 + text.length;
  dv.setUint32(b, pos.byteLength, true); dv.setUint32(b + 4, 0x004e4942, true); out.set(new Uint8Array(pos.buffer), b + 8);
  return out;
}
