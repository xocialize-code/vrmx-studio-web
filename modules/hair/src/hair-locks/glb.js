// Write finished hair as a GLB hair item. No three.js, no other dependency.
//
// The file has the shape of the HairDeck plugin's hair item, so the step that merges a hair item
// into an avatar takes either:
//   - node 0 is the head bone, named as the body names it, carrying the body's head transform;
//   - the chain joints hang under it; one skin lists the head and every chain joint;
//   - one skinned mesh in the body's coordinates, one MToon material, one small colour texture (and, with a look, a
//     rim mask and a matcap for its highlight and rim light);
//   - VRMC_springBone holds one spring per chain; the last joint of each is its tail.
// The file is plain glTF 2.0 with two VRM extensions; it is an item, not an avatar.

export const HEAD_BONE_NAME = 'J_Bip_C_Head';

/** The colour ramp of a group that names no colour (sRGB, 0 to 1). */
export const DEFAULT_COLOR = Object.freeze({ root: [0.3, 0.22, 0.2], tip: [0.46, 0.35, 0.31] });
/** MToon's shadeColorFactor when no group has a shade of its own (linear): the colour texture a little darker and cooler. */
export const SHADE_FACTOR = Object.freeze([0.68, 0.64, 0.72]);

// ---- a minimal PNG encoder (no compression: the texture is a few hundred pixels) ---------------

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function adler32(bytes) {
  let a = 1, b = 0;
  for (let i = 0; i < bytes.length; i++) { a = (a + bytes[i]) % 65521; b = (b + a) % 65521; }
  return ((b << 16) | a) >>> 0;
}

/** RGBA pixels (top row first) to PNG bytes. */
export function encodePng(width, height, rgba) {
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  const blocks = Math.max(1, Math.ceil(raw.length / 65535));
  const z = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  const zv = new DataView(z.buffer);
  z[0] = 0x78; z[1] = 0x01;
  let o = 2;
  for (let b = 0; b < blocks; b++) {
    const chunk = raw.subarray(b * 65535, Math.min(raw.length, (b + 1) * 65535));
    z[o] = b === blocks - 1 ? 1 : 0;
    zv.setUint16(o + 1, chunk.length, true);
    zv.setUint16(o + 3, ~chunk.length & 0xffff, true);
    z.set(chunk, o + 5);
    o += 5 + chunk.length;
  }
  zv.setUint32(o, adler32(raw));
  const chunkOf = (type, data) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, width); iv.setUint32(4, height);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  const parts = [Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), chunkOf('IHDR', ihdr), chunkOf('IDAT', z), chunkOf('IEND', new Uint8Array(0))];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { png.set(p, at); at += p.length; }
  return png;
}

/**
 * Strand lines across a band (PRD H2-11): a brightness factor per column, 1 where there's no line. `lines` darker lines
 * spread evenly across the band, each nudged a little and of its own darkness (a fixed pattern, so an item is the same
 * every time it is written), `depth` the darkest a line takes the colour (0.25: to 75 %). The band's two middle
 * columns are kept at 1: the crown and the scalp cover sample there and stay plain.
 */
export function strandColumns(band, { lines, depth }) {
  const f = new Array(band).fill(1);
  if (!(lines > 0) || !(depth > 0)) return f;
  const mid = band / 2;
  for (let k = 0; k < lines; k++) {
    const jitter = Math.sin((k + 1) * 12.9898) * 43758.5453, j = jitter - Math.floor(jitter); // 0…1, fixed per line
    let at = ((k + 0.5 + (j - 0.5) * 0.5) / lines) * band;
    if (Math.abs(at - mid) < 2) at = mid + (at < mid ? -2 : 2);
    const dark = depth * (0.65 + 0.35 * ((j * 7) % 1));
    for (let x = 0; x < band; x++) f[x] *= 1 - dark * Math.exp(-((x + 0.5 - at) ** 2) / (2 * 0.55 * 0.55));
  }
  f[Math.floor(mid) - 1] = 1; f[Math.floor(mid)] = 1;
  return f;
}

/**
 * The colour texture: one vertical band per group, root colour at the top, tip colour at the
 * bottom. Colours are sRGB values 0..1, as a colour picker shows them.
 * `uv(groupIndex, u, v)` maps a piece's own UV into its band, half a texel in from the edges.
 * With `lines` ({ lines, depth }, H2-11) each band is `band` wide with strand lines along it (strandColumns), `cols`.
 */
export function colorAtlas(groups, { band = 8, height = 64, lines = null } = {}) {
  const count = Math.max(1, groups.length);
  const width = count * band;
  const rgba = new Uint8Array(width * height * 4);
  const cols = lines ? strandColumns(band, lines) : new Array(band).fill(1);
  for (let g = 0; g < count; g++) {
    const color = groups[g]?.color || DEFAULT_COLOR;
    const root = color.root, tip = color.tip || color.root;
    for (let y = 0; y < height; y++) {
      const t = y / (height - 1);
      const base = [0, 1, 2].map((c) => root[c] + (tip[c] - root[c]) * t);
      for (let x = g * band; x < (g + 1) * band; x++) {
        const k = cols[x - g * band];
        rgba.set([...base.map((v) => Math.round(255 * Math.min(1, Math.max(0, v * k)))), 255], (y * width + x) * 4);
      }
    }
  }
  const uv = (g, u, v) => [(g + (0.5 + u * (band - 1)) / band) / count, (0.5 + v * (height - 1)) / height];
  return { width, height, rgba, uv, band, cols };
}

/**
 * A second atlas laid out as colorAtlas's (the same UVs), each group's band one colour scaled along it: `colorOf(group)`
 * → [r, g, b] (sRGB, 0 to 1), `along(t)` → its share at t (0 root, 1 tip). For MToon's rimMultiplyTexture.
 */
export function bandAtlas(groups, colorOf, along = () => 1, { band = 8, height = 64 } = {}) {
  const count = Math.max(1, groups.length);
  const width = count * band;
  const rgba = new Uint8Array(width * height * 4);
  for (let g = 0; g < count; g++) {
    const c = groups[g] ? colorOf(groups[g]) : [0, 0, 0];
    for (let y = 0; y < height; y++) {
      const k = along(y / (height - 1));
      const px = [0, 1, 2].map((i) => Math.round(255 * Math.min(1, Math.max(0, c[i] * k))));
      for (let x = g * band; x < (g + 1) * band; x++) rgba.set([px[0], px[1], px[2], 255], (y * width + x) * 4);
    }
  }
  return { width, height, rgba };
}

const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const luminance = (lin) => 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];

/**
 * The shade's own atlas (MToon's shadeMultiplyTexture, with shadeColorFactor 1), laid out as colorAtlas's `atlas` (the
 * same UVs), for hair where some group has a shade colour of its own (`group.shade`, sRGB 0 to 1):
 *   - such a group's band is its shade, darkened towards the root as its colour is (by the colour's linear luminance
 *     there over at the tip), so dark roots stay dark in the shade too;
 *   - every other group's band is its colour times `factor` (linear, as shadeColorFactor multiplies), the shade it had
 *     with the shared texture.
 */
export function shadeAtlas(groups, atlas, factor, { band = atlas.band || 8 } = {}) {
  const { width, height } = atlas, rgba = new Uint8Array(atlas.rgba.length), cols = atlas.cols || new Array(band).fill(1);
  const linAt = (x, y) => [0, 1, 2].map((c) => toLinear(atlas.rgba[(y * width + x) * 4 + c] / 255));
  for (let g = 0; g * band < width; g++) {
    // the band's middle column has no strand line (strandColumns), so it gives the colour's own luminance
    const shade = groups[g]?.shade ? groups[g].shade.map(toLinear) : null, x0 = g * band, xm = x0 + Math.floor(band / 2);
    const tipL = luminance(linAt(xm, height - 1));
    for (let y = 0; y < height; y++) {
      const k = shade ? (tipL > 1e-6 ? luminance(linAt(xm, y)) / tipL : 1) : 0;
      for (let x = x0; x < x0 + band; x++) {
        const base = shade ? null : linAt(x, y), line = cols[x - x0];
        // the line darkens the shade as it does the colour: by the same share in sRGB
        const px = [0, 1, 2].map((c) => Math.round(255 * (shade ? line * toSrgb(Math.min(1, Math.max(0, shade[c] * k))) : toSrgb(Math.min(1, Math.max(0, base[c] * factor[c]))))));
        rgba.set([px[0], px[1], px[2], 255], (y * width + x) * 4);
      }
    }
  }
  return { width, height, rgba };
}

// ---- GLB -----------------------------------------------------------------------------------------

function rotationMatrix([x, y, z, w]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

/**
 * @param {{groups: object[], rig: {joints: object[], springs: object[]}}} hair  the result of a build
 * @param {{headBoneName?: string, headTranslation?: number[], headRotation?: number[], name?: string,
 *          shadeColor?: number[], generator?: string, colliders?: object[], look?: object}} [options]
 *   look (optional): a highlight and rim light (the editor's core/look.js lookForItem): { matcap: { width, height, rgba },
 *   mtoon: { more VRMC_materials_mtoon fields }, rimOf(group) → [r, g, b] sRGB, along?(t) → 0…1 }. The material gains
 *   the matcap and a rimMultiplyTexture (bandAtlas of rimOf); without it the file is as it was. `look.strands`
 *   ({ lines, depth }, H2-11) draws strand lines along every band of the colour and shade textures.
 *   A group with `shade` (sRGB, B6) gives the material a shade texture of its own (shadeAtlas), written after the look's
 *   images so their indices stay; without one the shade is the colour texture times shadeColor, as it was.
 *   colliders: [{ role, name, t, r, shapes }] (core/colliders.js fitColliders): the 'head' set goes on the head node, each
 *   other on a node of its own at the bone's rest place, named as the body names it; every spring collides with them all.
 *   The returned bytes carry `humanBones` (role → node), for the item's rig.
 *   headTranslation / headRotation: where the body's head bone is in the body's coordinates at rest
 *   (translation in metres, rotation as a quaternion x, y, z, w). The hair is written in those coordinates.
 * @returns {Uint8Array} the .glb file
 */
export function writeHairGlb(hair, options = {}) {
  const {
    headBoneName = HEAD_BONE_NAME, headTranslation = [0, 0, 0], headRotation = [0, 0, 0, 1],
    name = 'Hair_locks', shadeColor = SHADE_FACTOR, generator = 'vrmxa-hair-locks', colliders = [], look = null,
  } = options;
  const groups = hair.groups.filter((g) => g.mesh.vertexCount > 0);
  const V = groups.reduce((n, g) => n + g.mesh.vertexCount, 0);
  const I = groups.reduce((n, g) => n + g.mesh.indices.length, 0);
  if (!V || !I) throw new RangeError('there is no hair to write');

  const Rm = rotationMatrix(headRotation), t = headTranslation;
  const rotate = (p) => [0, 1, 2].map((r) => Rm[r][0] * p[0] + Rm[r][1] * p[1] + Rm[r][2] * p[2]);

  // ---- one mesh in the body's coordinates -----------------------------------------------------
  // strand lines (H2-11) widen each band to 32 columns; without them the texture is as it was
  const atlas = colorAtlas(groups, look?.strands ? { band: 32, lines: look.strands } : {});
  const positions = new Float32Array(V * 3), normals = new Float32Array(V * 3), uvs = new Float32Array(V * 2);
  const jointIdx = new Uint16Array(V * 4), weights = new Float32Array(V * 4), indices = new Uint32Array(I);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let v0 = 0, i0 = 0;
  groups.forEach((g, gi) => {
    const m = g.mesh;
    for (let i = 0; i < m.vertexCount; i++) {
      const p = rotate([m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]]);
      const n = rotate([m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]]);
      for (let c = 0; c < 3; c++) {
        const value = Math.fround(p[c] + t[c]);
        positions[(v0 + i) * 3 + c] = value;
        normals[(v0 + i) * 3 + c] = n[c];
        if (value < min[c]) min[c] = value;
        if (value > max[c]) max[c] = value;
      }
      uvs.set(atlas.uv(gi, m.uvs[i * 2], m.uvs[i * 2 + 1]), (v0 + i) * 2);
    }
    jointIdx.set(m.skinIndex, v0 * 4);
    weights.set(m.skinWeight, v0 * 4);
    for (let k = 0; k < m.indices.length; k++) indices[i0 + k] = m.indices[k] + v0;
    v0 += m.vertexCount; i0 += m.indices.length;
  });

  // ---- nodes: the head, the chains, the mesh ---------------------------------------------------
  const joints = hair.rig.joints;
  const nodes = joints.map((j, k) => {
    if (k === 0) return { name: headBoneName, translation: [...t], rotation: [...headRotation] };
    const parent = joints[j.parent].position;
    return { name: j.name, translation: [j.position[0] - parent[0], j.position[1] - parent[1], j.position[2] - parent[2]] };
  });
  joints.forEach((j, k) => { if (k > 0) (nodes[j.parent].children ||= []).push(k); });
  const meshNode = nodes.length;
  nodes.push({ name, mesh: 0, skin: 0 });
  // the bones the colliders hang on: the head node, and a node per other bone (mapped by role when the item is worn)
  const humanBones = { head: 0 };
  const colliderList = [];
  for (const c of colliders || []) {
    let node = 0;
    if (c.role !== 'head') { node = nodes.length; nodes.push({ name: c.name || c.role, translation: [...c.t], rotation: [...c.r] }); humanBones[c.role] = node; }
    for (const shape of c.shapes || []) colliderList.push({ node, shape });
  }

  // inverse bind matrices: joint world = head rotation, at (R p + t); column-major
  const ibm = new Float32Array(joints.length * 16);
  const Rt = [0, 1, 2].map((r) => Rm[0][r] * t[0] + Rm[1][r] * t[1] + Rm[2][r] * t[2]); // R^T t
  joints.forEach((j, k) => {
    const o = k * 16;
    for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) ibm[o + col * 4 + row] = Rm[col][row];
    for (let row = 0; row < 3; row++) ibm[o + 12 + row] = -(j.position[row] + Rt[row]);
    ibm[o + 15] = 1;
  });

  // ---- binary buffer ---------------------------------------------------------------------------
  const png = encodePng(atlas.width, atlas.height, atlas.rgba);
  const chunks = [], bufferViews = [];
  let length = 0;
  const view = (typed, target) => {
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (length % 4)) % 4;
    if (pad) { chunks.push(new Uint8Array(pad)); length += pad; }
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...(target ? { target } : {}) });
    chunks.push(bytes);
    length += bytes.length;
    return bufferViews.length - 1;
  };
  const accessors = [
    { bufferView: view(positions, 34962), componentType: 5126, count: V, type: 'VEC3', min, max },
    { bufferView: view(normals, 34962), componentType: 5126, count: V, type: 'VEC3' },
    { bufferView: view(uvs, 34962), componentType: 5126, count: V, type: 'VEC2' },
    { bufferView: view(jointIdx, 34962), componentType: 5123, count: V, type: 'VEC4' },
    { bufferView: view(weights, 34962), componentType: 5126, count: V, type: 'VEC4' },
    { bufferView: view(indices, 34963), componentType: 5125, count: I, type: 'SCALAR' },
    { bufferView: view(ibm), componentType: 5126, count: joints.length, type: 'MAT4' },
  ];
  const imageView = view(png);
  const lookViews = look ? [
    view(encodePng(atlas.width, atlas.height, bandAtlas(groups, look.rimOf, look.along, { band: atlas.band }).rgba)),
    view(encodePng(look.matcap.width, look.matcap.height, look.matcap.rgba)),
  ] : [];
  const ownShade = groups.some((g) => g.shade);
  const shadeView = ownShade ? view(encodePng(atlas.width, atlas.height, shadeAtlas(groups, atlas, shadeColor).rgba)) : null;
  const shadeTex = 1 + lookViews.length;
  // the line's thickness (H2-27): the outline's width scaled per group and along each lock, in the green channel as
  // MToon reads it (linear bytes, no colour space), after every other texture so their indices stay
  const lineWidth = look?.lineWidth && look.mtoon?.outlineWidthFactor > 0 ? look.lineWidth : null;
  const lineView = lineWidth ? view(encodePng(atlas.width, atlas.height, bandAtlas(groups, (g) => { const k = lineWidth.of(g); return [k, k, k]; }, lineWidth.along, { band: atlas.band }).rgba)) : null;
  const lineTex = shadeTex + (ownShade ? 1 : 0);
  // accessories that follow a lock (the hair editor's H2-14): each a primitive of the hair's mesh, on its skin, with a
  // plain MToon material in its own colour; without them the file is as it was
  const extraPrims = [], extraMats = [];
  for (const x of (hair.accessories || []).filter((a) => a.mesh?.vertexCount > 0)) {
    const m = x.mesh, n = m.vertexCount;
    const xp = new Float32Array(n * 3), xn = new Float32Array(n * 3);
    const xmin = [Infinity, Infinity, Infinity], xmax = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      const p = rotate([m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]]);
      const nn = rotate([m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]]);
      for (let c = 0; c < 3; c++) {
        const value = Math.fround(p[c] + t[c]);
        xp[i * 3 + c] = value; xn[i * 3 + c] = nn[c];
        if (value < xmin[c]) xmin[c] = value;
        if (value > xmax[c]) xmax[c] = value;
      }
    }
    const a0 = accessors.length;
    accessors.push(
      { bufferView: view(xp, 34962), componentType: 5126, count: n, type: 'VEC3', min: xmin, max: xmax },
      { bufferView: view(xn, 34962), componentType: 5126, count: n, type: 'VEC3' },
      { bufferView: view(m.skinIndex, 34962), componentType: 5123, count: n, type: 'VEC4' },
      { bufferView: view(m.skinWeight, 34962), componentType: 5126, count: n, type: 'VEC4' },
      { bufferView: view(m.indices, 34963), componentType: 5125, count: m.indices.length, type: 'SCALAR' },
    );
    const lin = (x.color || [0.8, 0.2, 0.3]).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    extraPrims.push({ attributes: { POSITION: a0, NORMAL: a0 + 1, JOINTS_0: a0 + 2, WEIGHTS_0: a0 + 3 }, indices: a0 + 4, material: 1 + extraMats.length, mode: 4 });
    extraMats.push({
      name: `${x.name || 'Accessory'}_MToon`, doubleSided: true,
      pbrMetallicRoughness: { baseColorFactor: [...lin, 1], metallicFactor: 0, roughnessFactor: 1 },
      extensions: { VRMC_materials_mtoon: { specVersion: '1.0', shadeColorFactor: lin.map((v) => v * 0.55) } },
    });
  }
  const bin = new Uint8Array(length + ((4 - (length % 4)) % 4));
  let at = 0;
  for (const c of chunks) { bin.set(c, at); at += c.length; }

  // ---- JSON ------------------------------------------------------------------------------------
  const extensionsUsed = ['VRMC_materials_mtoon'];
  const json = {
    asset: { generator, version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0, meshNode, ...Object.values(humanBones).filter((i) => i > 0)] }],
    nodes,
    skins: [{ name, skeleton: 0, joints: joints.map((_, k) => k), inverseBindMatrices: 6 }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, JOINTS_0: 3, WEIGHTS_0: 4 }, indices: 5, material: 0, mode: 4 }, ...extraPrims] }],
    materials: [{
      name: `${name}_MToon`,
      doubleSided: true,
      pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 },
      extensions: { VRMC_materials_mtoon: {
        specVersion: '1.0', shadeColorFactor: ownShade ? [1, 1, 1] : [...shadeColor], shadeMultiplyTexture: { index: ownShade ? shadeTex : 0 },
        ...(look ? { ...look.mtoon, rimMultiplyTexture: { index: 1 }, matcapTexture: { index: 2 } } : {}),
        ...(lineWidth ? { outlineWidthMultiplyTexture: { index: lineTex } } : {}),
      } },
    }, ...extraMats],
    textures: [{ sampler: 0, source: 0 }, ...lookViews.map((_, k) => ({ sampler: 0, source: k + 1 })), ...(ownShade ? [{ sampler: 0, source: shadeTex }] : []), ...(lineWidth ? [{ sampler: 0, source: lineTex }] : [])],
    samplers: [{ magFilter: 9729, minFilter: 9729, wrapS: 33071, wrapT: 33071 }],
    images: [
      { name: `${name}_colors`, mimeType: 'image/png', bufferView: imageView },
      ...(look ? [{ name: `${name}_rim`, mimeType: 'image/png', bufferView: lookViews[0] }, { name: `${name}_matcap`, mimeType: 'image/png', bufferView: lookViews[1] }] : []),
      ...(ownShade ? [{ name: `${name}_shade`, mimeType: 'image/png', bufferView: shadeView }] : []),
      ...(lineWidth ? [{ name: `${name}_line`, mimeType: 'image/png', bufferView: lineView }] : []),
    ],
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.length }],
    extensionsUsed,
  };
  if (hair.rig.springs.length) {
    extensionsUsed.push('VRMC_springBone');
    json.extensions = {
      VRMC_springBone: {
        specVersion: '1.0',
        ...(colliderList.length ? { colliders: colliderList, colliderGroups: [{ name: 'Body', colliders: colliderList.map((_, k) => k) }] } : {}),
        springs: hair.rig.springs.map((s) => ({
          name: s.name,
          ...(colliderList.length ? { colliderGroups: [0] } : {}),
          joints: s.joints.map((j) => ('stiffness' in j
            ? { node: j.joint, hitRadius: j.hitRadius, stiffness: j.stiffness, gravityPower: j.gravityPower, gravityDir: [...j.gravityDir], dragForce: j.dragForce }
            : { node: j.joint })),
        })),
      },
    };
  }

  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = text.length + ((4 - (text.length % 4)) % 4);
  const total = 12 + 8 + jsonLength + 8 + bin.length;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jsonLength, true); dv.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20);
  out.fill(0x20, 20 + text.length, 20 + jsonLength);
  dv.setUint32(20 + jsonLength, bin.length, true); dv.setUint32(24 + jsonLength, 0x004e4942, true);
  out.set(bin, 28 + jsonLength);
  Object.defineProperty(out, 'humanBones', { value: humanBones, enumerable: false });
  return out;
}
