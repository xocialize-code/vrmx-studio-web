// Dragging a picture over a garment on the stage (the look's `placed`): a press on a picture of the garment that is being
// edited takes hold of it, and it follows the cloth under the pointer; a press anywhere else is the camera's, as before.
//
//   createTouch({ stage, preview, now, ids }) → { holding, dispose() }      ids(): every garment on the stage
//   now():  { id (the garment being edited), placed (its pictures), tall(image) (a picture's height for its width),
//             pick(index), move(index, spot, name) (name: one for the whole drag), done() } or null
import * as THREE from 'three';
import { placedAt } from '@vrmxa-core/outfit/index.js';
import { nearestCloth, spotAt } from './spots.js';

export function createTouch({ stage, preview, now, ids }) {
  const canvas = stage.renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let held = null, queued = null, drags = 0;

  // what lies under the pointer: the nearest of these meshes, as a place of its garment's cloth at rest
  function under(e, meshes) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    let best = null;
    for (const m of meshes) {
      // (the body moves: where the mesh is now, not where it was when it was last asked)
      m.mesh.computeBoundingSphere?.();
      const hit = ray.intersectObject(m.mesh, false)[0];
      if (hit && (!best || hit.distance < best.hit.distance)) best = { ...m, hit };
    }
    if (!best || !best.part) return null;
    const { a, b, c } = best.hit.face, w = best.hit.barycoord || weights(best.hit, best.mesh), P = best.part.restCloth, N = best.part.restClothNormal;
    const mix = (A) => [0, 1, 2].map((k) => w.x * A[3 * a + k] + w.y * A[3 * b + k] + w.z * A[3 * c + k]), n = mix(N), l = Math.hypot(...n) || 1;
    return { id: best.id, at: mix(P), facing: n.map((x) => x / l) };
  }
  const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  function weights(hit, mesh) {
    const p = mesh.worldToLocal(hit.point.clone()), { a, b, c } = hit.face;
    [a, b, c].forEach((i, k) => mesh.getVertexPosition(i, corner[k]));
    return THREE.Triangle.getBarycoord(p, corner[0], corner[1], corner[2], new THREE.Vector3());
  }
  const clothOf = (id) => { const built = preview().built(id); return built ? preview().meshes(id).map((mesh, k) => ({ id, mesh, part: built.parts[k] })) : []; };
  const all = () => [...ids().flatMap(clothOf), { id: null, mesh: preview().bodyMesh, part: null }];

  function down(e) {
    const o = e.button === 0 && !e.altKey && !e.metaKey && !e.ctrlKey ? now() : null;
    if (!o?.placed?.length || !preview()) return;
    const at = under(e, all());
    if (at?.id !== o.id) return;
    const index = placedAt(o.placed, at.at, at.facing, o.tall);
    if (index < 0) return;
    e.stopImmediatePropagation(); e.preventDefault();
    // (held where it was taken: its middle keeps its distance from the pointer)
    held = { pointer: e.pointerId, id: o.id, index, off: [0, 1, 2].map((k) => o.placed[index].at[k] - at.at[k]), name: `drag ${++drags}` };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ }
    canvas.style.cursor = 'grabbing';
    o.pick(index);
  }
  function go() {
    const e = queued; queued = null;
    const o = held && now();
    if (!e || !o || o.id !== held.id) return;
    const at = under(e, clothOf(held.id));
    if (!at) return;
    const built = preview().built(held.id);
    // (near where it was taken it moves as one; over a fold of the body the pointer's own place is what counts)
    const p = at.at.map((x, k) => x + held.off[k]), d = Math.hypot(...held.off), k = d > 0 ? held.off.reduce((s, x, c) => s + x * at.facing[c], 0) : 0;
    const to = nearestCloth(built, p.map((x, c) => x - k * at.facing[c]), at.facing, 0.2) || at;
    o.move(held.index, spotAt(built, to.at, to.facing), held.name);
  }
  function move(e) {
    if (!held || e.pointerId !== held.pointer) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const was = queued; queued = e;
    if (!was) requestAnimationFrame(go);
  }
  function up(e) {
    if (!held || e.pointerId !== held.pointer) return;
    e.stopImmediatePropagation();
    if (queued) go();
    const o = now();
    held = null; queued = null; canvas.style.cursor = '';
    try { canvas.releasePointerCapture(e.pointerId); } catch { /* released already */ }
    o?.done();
  }
  const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]];
  for (const [name, fn] of on) canvas.addEventListener(name, fn, { capture: true });
  return {
    get holding() { return !!held; },
    dispose() { for (const [name, fn] of on) canvas.removeEventListener(name, fn, { capture: true }); },
  };
}
