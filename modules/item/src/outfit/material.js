// A garment's material on the stage, apart from the preview (./preview.js) so that the preview's plain parts load in
// Node for the tests: the engine's three-vrm resolves only in the app's build.
import * as THREE from 'three';
import { MToonMaterial } from '@vrmxg/three-vrm';
/**
 * A garment's material: MToon in the colours the item gets (vrmx-core lookColours), made with the class the stage loads
 * models with (`Cls`: MToonNodeMaterial on WebGPU), else three-vrm's own.
 * @param {{ base: number[], shade: number[], toony: number }} c
 * @param {any} [Cls]
 * @param {THREE.Texture | null} [texture] a baked part's texture: `c` is then white with the baked shade
 */
export function toonMaterial(c, Cls = null, texture = null) {
  const M = Cls || MToonMaterial;
  const m = new M({
    color: new THREE.Color().setRGB(c.base[0], c.base[1], c.base[2]),
    shadeColorFactor: new THREE.Color().setRGB(c.shade[0], c.shade[1], c.shade[2]),
    shadingToonyFactor: c.toony, shadingShiftFactor: 0, side: THREE.DoubleSide,
  });
  // a baked part (vrmx-core outfit/bake.js): the texture is both base and shade, as in the item's material
  if (texture) { m.map = texture; m.shadeMultiplyTexture = texture; m.needsUpdate = true; }
  // paint with holes in it: cut out at one half, as a loader does for the item's material (alphaMode MASK).
  // three-vrm's own MToonMaterial takes the value into its shader only in update(), which a VRM calls for its
  // materials each frame and nothing calls for these: its uniform is set here
  if (texture?.userData?.cutOut) { m.alphaTest = 0.5; if (m.uniforms?.alphaTest) m.uniforms.alphaTest.value = 0.5; }
  return m;
}

