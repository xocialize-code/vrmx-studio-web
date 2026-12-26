// The plain grey suit of whoever has no clothes on yet, in the modules that show a character among other things (the Animation Studio, Scenes): her own skin from the neck to the thighs, a little further out, in one color. It bends with her, whatever pose she takes.
// The same suit as the 3D Builder's (vrmx-studio web/src/worn.js, suitOf), so that she looks the same everywhere. Here she also moves: the skin under it isn't drawn, or it would come
// through where her soft parts swing further than the suit stands off.
import * as THREE from 'three';

/** Where it ends, between two of her joints, and how far it stands off her skin, in meters. On Spec the hem is at 60 cm, the neck at 1.27 m and a sleeve 25 cm from her middle. */
const SUIT = { hem: 0.2805, neck: -0.028, sleeve: 0.621, off: 0.003, color: 0x596273 };
const edgesOf = ({ restWorld: w }) => ({ hem: w.leftLowerLeg[1] + SUIT.hem * (w.leftUpperLeg[1] - w.leftLowerLeg[1]), neck: w.neck[1] + SUIT.neck, sleeve: w.leftUpperArm[0] + SUIT.sleeve * (w.leftLowerArm[0] - w.leftUpperArm[0]) });
/** How far inside the suit's edges her skin ends, so that no gap shows at the hem, the neck and the sleeves. */
const UNDER = 0.03;

/** Whether nothing covers her: neither a top, trousers, a skirt nor a dress. worn: what she has on, as her closet lists it (vrmx-core) */
export const isBare = (worn) => !worn.some((x) => !['accessory', 'shoes', 'socks'].includes(x.slot));

/** Puts the suit on her. rig: her skeleton (vrmx-core's rigFromVrm). → { mesh, dispose() }, or null for a figure without a skinned body */
export function suitOf(vrm, rig) {
  const { hem, neck, sleeve } = edgesOf(rig); let body = null;
  vrm.scene.traverse((o) => { if (o.isSkinnedMesh && (o.geometry.index?.count ?? 0) > (body?.geometry.index.count ?? 0)) body = o; });
  if (!body) return null;
  const { index, attributes: { position, normal, skinIndex, skinWeight } } = body.geometry, v = new THREE.Vector3(), n = new THREE.Vector3();
  const at = new Float32Array(position.count * 3), inside = new Uint8Array(position.count), covered = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i); // as she is made: her arms straight out
    const x = Math.abs(v.x);
    inside[i] = v.y > hem && v.y < neck + (x > 0.06 ? 0.06 : 0) && x < sleeve ? 1 : 0;
    covered[i] = v.y > hem + UNDER && v.y < neck + (x > 0.06 ? 0.06 : 0) - UNDER && x < sleeve - UNDER ? 1 : 0;
    v.addScaledVector(n.fromBufferAttribute(normal, i), SUIT.off).toArray(at, i * 3);
  }
  const all = [], bare = [], g = new THREE.BufferGeometry();
  for (let i = 0; i < index.count; i += 3) { const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]; if (t.every((k) => inside[k])) all.push(...t); if (!t.every((k) => covered[k])) bare.push(...t); }
  const whole = body.geometry, skin = whole.clone();
  skin.setIndex(bare);
  if (whole.groups.length) { if (!whole.groups.every((o) => o.start === 0 && o.count >= index.count)) throw new Error('Her body is drawn in parts, which the suit doesn’t know.'); skin.groups = whole.groups.map((o) => ({ ...o, count: bare.length })); }
  body.geometry = skin;
  g.setIndex(all);
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  for (const [name, a] of Object.entries({ normal, skinIndex, skinWeight })) g.setAttribute(name, a.clone());
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ color: SUIT.color, roughness: 0.9, side: THREE.DoubleSide }));
  mesh.name = 'suit';
  mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.copy(body.position); mesh.quaternion.copy(body.quaternion); mesh.scale.copy(body.scale);
  body.parent.add(mesh);
  mesh.bind(body.skeleton, body.bindMatrix);
  return { mesh, dispose() { body.geometry = whole; skin.dispose(); mesh.removeFromParent(); g.dispose(); mesh.material.dispose(); } };
}
