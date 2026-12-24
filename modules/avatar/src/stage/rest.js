// The clothes she wears beside those being edited, in gray, on the stage of the module that edits (docs/MORE-MODULES.md,
// `rest`): seen, never changed. They hang on the skeleton of the stage's body, so they move and are shaped as she is. The
// shapes come from the Avatar Editor's store (restShapes), fitted to the figure that stage shows.
import * as THREE from 'three';

const GRAY = 0x8d929b;
/** What a garment of one slot can lie over: drawn see-through there, or it would hide the one being edited. */
const COVERS = { outer: ['tops', 'onepiece', 'bottoms', 'inner'], onepiece: ['inner', 'legwear'], tops: ['inner'], bottoms: ['inner', 'legwear'], shoes: ['legwear', 'socks'] };
export const liesOver = (slot, edited) => edited.some((s) => (COVERS[slot] || []).includes(s));

/**
 * @param {() => any} model the stage's model as it is now (it may load another)
 * @returns {{ show(shapes: any[], edited?: string[]): void, visible: boolean, count: number, place(): void, clear(): void, dispose(): void }}
 *   show: puts these on her in place of those before; edited: the slots of what is being edited. place: once a frame, hangs them on a model that was loaded since
 */
export function createRest(model) {
  const solid = new THREE.MeshStandardMaterial({ color: GRAY, roughness: 1, side: THREE.DoubleSide });
  const sheer = new THREE.MeshStandardMaterial({ color: GRAY, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.22, depthWrite: false });
  let meshes = [], visible = true, on = null;
  const bodyOf = (root, piece) => { let found = null; root?.traverse((o) => { if (!found && o.isSkinnedMesh && o.userData.piece === piece) found = o; }); return found; };
  const clear = () => { for (const m of meshes) { m.removeFromParent(); m.geometry.dispose(); } meshes = []; on = null; };
  function hang() {
    const root = model()?.scene || model() || null;
    if (root === on) return;
    on = root;
    for (const m of meshes) {
      const body = bodyOf(root, m.userData.on);
      m.removeFromParent();
      if (!body) continue;
      m.position.copy(body.position); m.quaternion.copy(body.quaternion); m.scale.copy(body.scale);
      body.parent.add(m);
      m.updateMatrixWorld(true);
      m.bind(body.skeleton, body.bindMatrix);
    }
  }
  return {
    show(shapes, edited = []) {
      clear();
      meshes = shapes.map((s) => {
        const g = new THREE.BufferGeometry(), over = liesOver(s.slot, edited);
        g.setAttribute('position', new THREE.BufferAttribute(s.position, 3));
        g.setIndex(new THREE.BufferAttribute(s.index, 1));
        if (s.normal) g.setAttribute('normal', new THREE.BufferAttribute(s.normal, 3)); else g.computeVertexNormals();
        g.setAttribute('skinIndex', new THREE.BufferAttribute(s.joint, 4));
        g.setAttribute('skinWeight', new THREE.BufferAttribute(s.weight, 4));
        const m = new THREE.SkinnedMesh(g, over ? sheer : solid);
        m.name = `rest:${s.name}`; m.userData.on = s.piece; m.visible = visible;
        m.frustumCulled = false; // (skinned bounds lag the pose, as the stage's own meshes)
        m.castShadow = !over; m.receiveShadow = !over; m.renderOrder = over ? 2 : 0;
        return m;
      });
      hang();
    },
    get visible() { return visible; },
    set visible(v) { visible = !!v; for (const m of meshes) m.visible = visible; },
    get count() { return meshes.length; },
    place() { if (meshes.length) hang(); },
    clear,
    dispose() { clear(); solid.dispose(); sheer.dispose(); },
  };
}
