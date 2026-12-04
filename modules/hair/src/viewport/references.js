// Reference pictures in the viewport (PRD 2.0 H2-1): a picture on a plane behind the head for each side (front, back,
// left, right), with opacity, scale and height; each shown only while the camera looks from its side (or always).
// Pictures stay in this session's memory: whether they travel with the document by path or embedded is the PRD's Q1.
import * as THREE from 'three';

export const SIDES = ['front', 'back', 'left', 'right'];
// where each plane faces from, in the head bone's space (VRM 1.0 faces +Z): the camera direction it belongs to
const FACING = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0] };

export function createReferences(stage) {
  const group = new THREE.Group();
  group.name = 'references';
  const planes = {};
  const settings = Object.fromEntries(SIDES.map((s) => [s, { url: '', name: '', opacity: 0.6, scale: 1, lift: 0, visible: true }]));
  let onlyOwnView = true;
  let attached = false;

  function attach() {
    const bone = stage.headBone;
    if (!bone || attached) return;
    bone.add(group);
    attached = true;
  }

  function place(side) {
    const p = planes[side];
    if (!p) return;
    const s = settings[side];
    const f = FACING[side];
    const h = 0.42 * s.scale;
    p.scale.set(h * p.userData.aspect, h, 1);
    // behind the head as seen from that side, centred a little above the head bone
    p.position.set(-f[0] * 0.3, 0.07 + s.lift, -f[2] * 0.3 - 0.012);
    p.rotation.set(0, { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 }[side], 0);
    p.material.opacity = s.opacity;
  }

  function set(side, url, name = '') {
    attach();
    if (planes[side]) { planes[side].material.map?.dispose(); planes[side].material.dispose(); planes[side].geometry.dispose(); planes[side].removeFromParent(); delete planes[side]; }
    settings[side].url = url || '';
    settings[side].name = name;
    if (!url) return Promise.resolve();
    return new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: settings[side].opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        mesh.userData.overlay = true;
        mesh.userData.aspect = tex.image.width / tex.image.height || 1;
        mesh.renderOrder = -1;
        mesh.name = `reference-${side}`;
        group.add(mesh);
        planes[side] = mesh;
        group.updateWorldMatrix(true, true);
        place(side);
        resolve();
      }, undefined, reject);
    });
  }

  const dir = new THREE.Vector3(), local = new THREE.Vector3();
  return {
    group, settings,
    get onlyOwnView() { return onlyOwnView; },
    set onlyOwnView(v) { onlyOwnView = !!v; },
    attach,
    set,
    update(side, o) { Object.assign(settings[side], o); place(side); },
    /** Each frame: show a plane while its side faces the camera (within about 40°), or always. */
    tick() {
      if (!attached) return;
      const bone = stage.headBone;
      bone.updateWorldMatrix(true, false);
      dir.subVectors(stage.camera.position, new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld)).normalize();
      local.copy(dir).transformDirection(new THREE.Matrix4().copy(bone.matrixWorld).invert());
      for (const s of SIDES) {
        const p = planes[s];
        if (!p) continue;
        const f = FACING[s];
        const facing = local.x * f[0] + local.z * f[2];
        p.visible = settings[s].visible && (!onlyOwnView || facing > 0.76);
      }
    },
    dispose() { for (const s of SIDES) set(s, ''); group.removeFromParent(); },
  };
}
