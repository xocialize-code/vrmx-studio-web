// The outfit on the stage: each garment built by vrmx-core's makeGarment and drawn as skinned meshes on Spec's own
// skeleton, so it moves with the body exactly as the exported item will (the item is the same parts on the same joints,
// vrmx-core outfit/item.js). The skin each garment covers is hidden while it is worn. Garments are built in their
// layers' order (vrmx-core outfit/layers.js), each outer one clearing the cloth it is worn over, so a garment is built
// again when it changes or when anything under it does. Live: a rebuild takes 30–160 ms, so a slider redraws as it
// moves.
//
//   createOutfitPreview({ model, body, material }) → { update(garments) → { rebuilt, ms }, built(id), hidden,
//     dispose() }
//   model:    the stage's model (a three-vrm VRM or its scene), loaded from Spec
//   body:     vrmx-core outfitBody(spec), from the same file
//   material: (colours) → a three material (the stage's MToon class), colours as vrmx-core lookColours gives them
//
// Which three mesh is the body: the one the stage marks as the body's file primitive (userData.piece, "mesh/primitive").
// The garments' joints index that skin's joints, which three keeps in the file's order (the stage never combines
// skeletons), so a garment binds to the body's skeleton as it is. The stage drops unused vertices
// (VRMUtils.removeUnnecessaryVertices), which renumbers them but keeps the triangles in order, so covered skin is
// hidden by triangle: one the file's index makes of three covered vertices is left out.
import * as THREE from 'three';
import { makeGarment, lookColours, underOf, wornOver, buildOrder } from '@vrmxa-core/outfit/index.js';

/** The three mesh drawing the body's primitive, or null. */
export function bodyMeshOf(model, body) {
  const root = model?.scene || model;
  const piece = `${body.mesh}/${body.primitive}`;
  let found = null;
  root?.traverse((o) => { if (!found && o.isSkinnedMesh && o.userData.piece === piece) found = o; });
  return found;
}

/**
 * The body's triangles left showing once `covered` (one flag per file vertex) is hidden. `fileIndex` is the file's
 * index, which says which triangles are covered; `drawn` is the index drawn (the same triangles, maybe renumbered), from
 * which the kept ones are copied. → a new index
 */
export function shownTriangles(fileIndex, covered, drawn = fileIndex) {
  if (!covered) return drawn.slice();
  const out = new Uint32Array(drawn.length);
  let n = 0;
  for (let t = 0; t < fileIndex.length; t += 3) {
    if (covered[fileIndex[t]] && covered[fileIndex[t + 1]] && covered[fileIndex[t + 2]]) continue;
    out[n++] = drawn[t]; out[n++] = drawn[t + 1]; out[n++] = drawn[t + 2];
  }
  return out.slice(0, n);
}

function geometryOf(part) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
  if (part.uv) g.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(part.joints, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(part.weights, 4));
  g.setIndex(new THREE.BufferAttribute(part.index, 1));
  g.computeBoundingSphere();
  return g;
}

const lookSig = (r) => JSON.stringify([r.look?.colors?.base, r.look?.shading]);
// a garment's shape: its own values, the flare it clears and what is built under it (each inner garment's build count)
const shapeSig = (r, under, inner) => JSON.stringify([r.family, r.style, r.values, under, inner]);

export function createOutfitPreview({ model, body, material }) {
  const bodyMesh = bodyMeshOf(model, body);
  if (!bodyMesh) throw new Error('the stage has no body mesh to dress (the model is not the one the body was read from)');
  // three's index, triangle for triangle the file's, renumbered: kept to hide covered skin and to show it again
  const threeIndex = bodyMesh.geometry.index.array.slice();
  if (threeIndex.length !== body.index.length) throw new Error(`the body on the stage has ${threeIndex.length / 3} triangles, the file ${body.index.length / 3}`);
  const parent = bodyMesh.parent;
  const shown = new Map(); // id → { shape, look, built, meshes, material, build }
  let builds = 0; // counts every build: an inner garment's count in an outer one's shape rebuilds it when the inner one changes
  let hidden = 0;

  function drop(entry) {
    for (const m of entry.meshes) { m.removeFromParent(); m.geometry.dispose(); }
    entry.material?.dispose();
  }

  function meshesOf(built, mat, name) {
    return built.parts.map((part) => {
      const m = new THREE.SkinnedMesh(geometryOf(part), mat);
      m.name = `outfit:${name}:${part.name}`;
      m.position.copy(bodyMesh.position);
      m.quaternion.copy(bodyMesh.quaternion);
      m.scale.copy(bodyMesh.scale);
      m.frustumCulled = false; // skinned bounds lag the pose, as the stage's own meshes
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.outfitPart = part.name;
      parent.add(m);
      m.updateMatrixWorld(true);
      m.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
      return m;
    });
  }

  function hide() {
    let covered = null;
    for (const e of shown.values()) {
      if (!e.built.covered) continue;
      covered = covered || new Uint8Array(body.count);
      const c = e.built.covered;
      for (let i = 0; i < c.length; i++) if (c[i]) covered[i] = 1;
    }
    const out = shownTriangles(body.index, covered, threeIndex);
    hidden = (threeIndex.length - out.length) / 3;
    bodyMesh.geometry.setIndex(new THREE.BufferAttribute(out, 1));
  }

  return {
    get bodyMesh() { return bodyMesh; },
    /** Triangles of skin hidden under the garments. */
    get hidden() { return hidden; },
    /** What a garment was built as (makeGarment's result), or null. */
    built(id) { return shown.get(id)?.built ?? null; },
    /** The meshes drawing a garment. */
    meshes(id) { return shown.get(id)?.meshes ?? []; },
    /**
     * Shows these garments ([{ id, recipe }], in the outfit's order): builds, in layer order, what changed shape or has
     * changed cloth under it, recolours what changed colour, drops what is gone. → { rebuilt: [ids], ms }
     */
    update(garments) {
      const t0 = performance.now();
      const rebuilt = [];
      const ids = new Set(garments.map((g) => g.id));
      let dropped = false;
      for (const [id, e] of shown) if (!ids.has(id)) { drop(e); shown.delete(id); dropped = true; }
      const recipes = garments.map((g) => g.recipe);
      const unders = underOf(recipes), over = wornOver(recipes);
      for (const i of buildOrder(recipes)) {
        const g = garments[i];
        const inner = over[i].map((j) => `${garments[j].id}:${shown.get(garments[j].id).build}`);
        const shape = shapeSig(g.recipe, unders[i], inner), look = lookSig(g.recipe);
        let e = shown.get(g.id);
        if (e && e.shape === shape && e.look === look) continue;
        if (e && e.shape === shape) { // only the colour changed: a new material on the same meshes
          const mat = material(lookColours(g.recipe));
          for (const m of e.meshes) m.material = mat;
          e.material?.dispose();
          e.material = mat; e.look = look;
          continue;
        }
        if (e) drop(e);
        const built = makeGarment(body, g.recipe, { under: unders[i], inner: over[i].map((j) => shown.get(garments[j].id).built) });
        const mat = material(lookColours(g.recipe));
        e = { shape, look, built, material: mat, meshes: meshesOf(built, mat, g.id), build: ++builds };
        shown.set(g.id, e);
        rebuilt.push(g.id);
      }
      if (rebuilt.length || dropped) hide();
      return { rebuilt, ms: +(performance.now() - t0).toFixed(1) };
    },
    dispose() {
      for (const e of shown.values()) drop(e);
      shown.clear();
      bodyMesh.geometry.setIndex(new THREE.BufferAttribute(threeIndex, 1));
    },
  };
}
