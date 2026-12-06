// A TRELLIS.2 sculpt of a wig sheet with its head taken out (corpus/hair/README.md). TRELLIS.2 models a wig on a head:
// seven runs of seven on one sheet had a white mannequin inside the hair, whether the sheet's face area was white,
// transparent or opened into the background. The mannequin is light and the hair is not, so this keeps only the
// triangles whose three corners are darker than `light` in the base colour texture, and drops the vertices left unused.
//
//   node scripts/hair-only.mjs SCULPT.glb OUT.glb [--light 0.5]
//
// The result keeps the source's material, textures and asset record (its licence notice). A hair as light as the
// mannequin (blond, white, pastel) can't be told from it this way.
import { readFileSync, writeFileSync, unlinkSync, mkdtempSync, rmdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseGlb, readAccessor } from '../../../../vrmx-core/src/glb.js';

export const HAIR_ONLY = { light: 0.5 };

/** The base colour texture of `json`'s first material as { w, h, at(u, v) → luminance 0…1 }, read through sips. */
function baseColour(json, bin) {
  const img = json.images[json.textures[json.materials[0].pbrMetallicRoughness.baseColorTexture.index].source];
  const bv = json.bufferViews[img.bufferView], dir = mkdtempSync(join(tmpdir(), 'hair-only-'));
  const png = join(dir, 'base'), bmp = join(dir, 'base.bmp');
  writeFileSync(png, bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength));
  execFileSync('sips', ['-s', 'format', 'bmp', png, '--out', bmp], { stdio: 'ignore' });
  const b = readFileSync(bmp); unlinkSync(png); unlinkSync(bmp); rmdirSync(dir);
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), hs = b.readInt32LE(22), h = Math.abs(hs), bpp = b.readUInt16LE(28) / 8;
  const row = Math.ceil((w * bpp) / 4) * 4;
  return {
    w, h,
    at(u, v) {
      const x = Math.min(w - 1, Math.max(0, Math.floor(u * w))), y0 = Math.min(h - 1, Math.max(0, Math.floor(v * h)));
      const o = off + (hs > 0 ? h - 1 - y0 : y0) * row + x * bpp;
      return (0.2126 * b[o + 2] + 0.7152 * b[o + 1] + 0.0722 * b[o]) / 255;
    },
  };
}

/** A GLB of `json` with each bufferView's bytes from `views` (index → bytes), laid out again 4-byte aligned. */
function writeGlb(json, views) {
  const parts = [];
  let at = 0;
  json.bufferViews = json.bufferViews.map((v, i) => {
    const data = views[i], pad = (4 - (at % 4)) % 4;
    if (pad) { parts.push(new Uint8Array(pad)); at += pad; }
    const out = { ...v, byteOffset: at, byteLength: data.byteLength };
    parts.push(data); at += data.byteLength;
    return out;
  });
  const binPad = (4 - (at % 4)) % 4; if (binPad) { parts.push(new Uint8Array(binPad)); at += binPad; }
  json.buffers = [{ byteLength: at }];
  let text = new TextEncoder().encode(JSON.stringify(json));
  const tp = (4 - (text.length % 4)) % 4;
  if (tp) text = Uint8Array.from([...text, ...new Array(tp).fill(0x20)]);
  const total = 12 + 8 + text.length + 8 + at, out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, text.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(text, 20);
  let o = 20 + text.length;
  dv.setUint32(o, at, true); dv.setUint32(o + 4, 0x004e4942, true); o += 8;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
}

/** The sculpt with its light (mannequin) triangles dropped: → { glb, triangles: [kept, of], vertices: [kept, of] }. */
export function hairOnly(bytes, { light = HAIR_ONLY.light } = {}) {
  const { json, bin } = parseGlb(bytes);
  if (json.meshes.length !== 1 || json.meshes[0].primitives.length !== 1) throw new Error('hair-only takes a sculpt of one mesh and one primitive');
  const prim = json.meshes[0].primitives[0], A = prim.attributes;
  const read = (a) => { const x = readAccessor(json, bin, a); return x.data ?? x; };
  const uv = read(A.TEXCOORD_0), idx = read(prim.indices), tex = baseColour(json, bin);
  const n = uv.length / 2, dark = new Uint8Array(n);
  for (let i = 0; i < n; i++) dark[i] = tex.at(uv[i * 2], uv[i * 2 + 1]) < light ? 1 : 0;
  const remap = new Int32Array(n).fill(-1), order = [], tris = [];
  for (let k = 0; k + 2 < idx.length; k += 3) {
    const t = [idx[k], idx[k + 1], idx[k + 2]];
    if (!t.every((v) => dark[v])) continue;
    for (const v of t) { if (remap[v] < 0) { remap[v] = order.length; order.push(v); } tris.push(remap[v]); }
  }
  // every accessor the primitive uses gets its own bufferView of kept data; other bufferViews (the images) stay
  const views = json.bufferViews.map((v) => bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
  const take = (a, size, Arr) => {
    const src = read(a), out = new Arr(order.length * size);
    order.forEach((v, j) => { for (let c = 0; c < size; c++) out[j * size + c] = src[v * size + c]; });
    return out;
  };
  const sizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  for (const [name, a] of Object.entries(A)) {
    const acc = json.accessors[a], size = sizes[acc.type];
    if (acc.componentType !== 5126) throw new Error(`${name} isn't float`);
    const data = take(a, size, Float32Array);
    views[acc.bufferView] = new Uint8Array(data.buffer);
    json.bufferViews[acc.bufferView] = { buffer: 0, ...(json.bufferViews[acc.bufferView].target ? { target: json.bufferViews[acc.bufferView].target } : {}) };
    delete acc.byteOffset; acc.count = order.length;
    if (acc.min) { acc.min = Array(size).fill(Infinity); acc.max = Array(size).fill(-Infinity); for (let j = 0; j < data.length; j++) { const c = j % size; acc.min[c] = Math.min(acc.min[c], data[j]); acc.max[c] = Math.max(acc.max[c], data[j]); } }
  }
  const ia = json.accessors[prim.indices], ib = Uint32Array.from(tris);
  views[ia.bufferView] = new Uint8Array(ib.buffer);
  delete ia.byteOffset; ia.count = ib.length; ia.componentType = 5125;
  json.asset = { ...json.asset, generator: `${json.asset.generator ?? 'sculpt'}, head taken out (vrmx-studio-web hair-only, light ${light})` };
  return { glb: writeGlb(json, views), triangles: [tris.length / 3, idx.length / 3], vertices: [order.length, n] };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2), [src, dst] = args;
  if (!src || !dst) { console.log('usage: node scripts/hair-only.mjs SCULPT.glb OUT.glb [--light 0.5]'); process.exit(2); }
  const light = args.includes('--light') ? Number(args[args.indexOf('--light') + 1]) : HAIR_ONLY.light;
  const r = hairOnly(new Uint8Array(readFileSync(src)), { light });
  writeFileSync(dst, r.glb);
  console.log(`${dst}: ${r.triangles[0]} of ${r.triangles[1]} triangles, ${r.vertices[0]} of ${r.vertices[1]} vertices kept (lighter than ${light} dropped), ${(r.glb.length / 1048576).toFixed(1)} MB`);
}
