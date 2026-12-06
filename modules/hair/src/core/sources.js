// What made a face of the converted hair, and what that means for picking and lighting (gap plan B16).
//
// convertDocument tags each face (`src`): { wall } for a walled lock's wall, { curve } for a profile or flat lock's
// curve, { crown } or { scalp }. A click on the converted hair in Mesh mode selects what made the face it hits; a row
// hovered in the outliner, and the selection in Mesh mode, light the faces they made. Plain functions, no three.js.
import { getWall } from './document.js';

/** What a click on a face selects: → { kind: 'wall' | 'curve' | 'group', id }. A crown or scalp cover: its group. */
export function selectionOfSource(groupId, src) {
  if (src?.wall) return { kind: 'wall', id: src.wall };
  if (src?.curve) return { kind: 'curve', id: src.curve };
  if (src?.mesh) return { kind: 'mesh', id: src.mesh }; // a lock turned into a mesh (H2-29)
  return { kind: 'group', id: groupId };
}

/** Does a face (of group `groupId`, made by `src`) belong to `target` ({ kind: 'curve' | 'wall' | 'group', id })? */
export function sourceMatches(doc, groupId, src, target) {
  if (!target || !src) return false;
  if (target.kind === 'group') return groupId === target.id;
  if (target.kind === 'wall') return src.wall === target.id;
  if (target.kind === 'mesh') return src.mesh === target.id;
  if (target.kind === 'curve') {
    if (src.curve === target.id) return true;
    if (src.wall) { const w = getWall(doc, src.wall); return !!w && (w.a === target.id || w.b === target.id); }
  }
  return false;
}

/**
 * What to light for a selection: its curves and walls if it has any, else its group (so one lock picked inside a selected
 * group isn't lost among the rest). → [{ kind, id }]
 */
export function selectionTargets(sel) {
  const t = [...(sel.curves || []).map((id) => ({ kind: 'curve', id })), ...(sel.walls || []).map((id) => ({ kind: 'wall', id })), ...(sel.meshes || []).map((id) => ({ kind: 'mesh', id }))];
  if (!t.length && sel.group) t.push({ kind: 'group', id: sel.group });
  return t;
}

/** The edges (pairs of points) of the converted faces that belong to any of `targets`. */
export function litEdges(meshes, doc, targets) {
  const out = [];
  if (!targets?.length) return out;
  for (const g of meshes) {
    if (!g.src) continue;
    const seen = new Set();
    g.faces.forEach((f, fi) => {
      if (!targets.some((t) => sourceMatches(doc, g.group, g.src[fi], t))) return;
      f.forEach((a, k) => { const b = f[(k + 1) % f.length]; const key = a < b ? `${a}_${b}` : `${b}_${a}`; if (!seen.has(key)) { seen.add(key); out.push([g.pos[a], g.pos[b]]); } });
    });
  }
  return out;
}

/** For each triangle the overlay draws (a quad as two, any other face as one, from its first three corners), its face. */
export function triangleFaces(faces) {
  const out = [];
  faces.forEach((f, fi) => { out.push(fi); if (f.length === 4) out.push(fi); });
  return Int32Array.from(out);
}
