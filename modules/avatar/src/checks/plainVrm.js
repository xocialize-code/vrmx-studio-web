// The plan's §7 check that an exported avatar.vrm opens in plain three-vrm, with no engine: three's GLTFLoader and
// @pixiv/three-vrm's VRMLoaderPlugin, as any VRM viewer loads it. For the handle (`vrmLoads`); loaded only when asked.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin } from '@pixiv/three-vrm';

/** → { ok, version, name, humanBones, expressions, springJoints, meshes, materials } or { ok: false, error } */
export async function vrmLoads(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  try {
    const buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    const gltf = await loader.parseAsync(buf, '');
    const vrm = gltf.userData.vrm;
    if (!vrm) return { ok: false, error: 'three-vrm found no VRM in it' };
    let meshes = 0;
    const materials = new Set();
    vrm.scene.traverse((o) => { if (o.isMesh) { meshes++; for (const m of [].concat(o.material)) materials.add(m.type); } });
    return {
      ok: true,
      version: vrm.meta?.metaVersion ?? null,
      name: vrm.meta?.name ?? null,
      humanBones: Object.keys(vrm.humanoid?.humanBones || {}).length,
      expressions: vrm.expressionManager?.expressions.length ?? 0,
      springJoints: vrm.springBoneManager?.joints.size ?? 0,
      meshes,
      materials: [...materials],
    };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}
