// Elements (gap plan B14, PRD H2-16): a part of a hairstyle — a fringe, a lock, a bun — lifted out of one document and
// added to another in one step.
//
// An element is itself a hairstyle document (document.js), holding only the groups it was made from and what belongs
// to them: their curves (all, or the ones picked), the walls between those curves, the profile and flat locks on them,
// the guides whose every hit is on them, the locks made meshes (H2-29) among them, and the anchors they use. So it is checked, saved and drawn as any hairstyle
// is. Anchors a picked curve shares with a curve left behind (a fringe's roots on the crown's lower connector) are
// copied, so the element stands alone; added back, those roots sit where they were, unwelded.
//
// Crowns and scalp covers are not elements: a second crown would lie on the first, and a cover's field is the head it
// was measured on. Their groups can't be picked.
//
// Adding gives everything fresh ids (as bakeMirror does), so an element can go in any number of times. It lands where
// it was made: the points are head-bone space of the same head (`head`), and an element made on another head is
// refused. The groups take the hairstyle's colours when it has hair already (as a curtain or a cover does), so a fringe
// added to a black bob is black; into an empty hairstyle they keep their own. The hairstyle's look and springs stay
// its own: an element adds locks, not a look.
// Ours: plain data, no three.js.
import { newDocument, newId, addAnchor, getGroup, hairColours, validateDocument, parseDocument } from './document.js';

/** Why a group can't be part of an element, or null when it can. */
export function groupNotElement(doc, groupId) {
  if ((doc.crowns || []).some((k) => k.group === groupId)) return 'a crown can\'t be an element: a hairstyle has its own';
  if ((doc.scalps || []).some((k) => k.group === groupId)) return 'a scalp cover can\'t be an element: it is measured on its head';
  return null;
}

/**
 * Copy groups from `src` into `dst` with fresh ids. `groups`: group ids; `curves`: curve ids, or null for every curve of
 * those groups. Groups left with nothing are not copied. → { groups: [new ids], curves: [new ids] }
 */
function copyInto(dst, src, groups, curves) {
  const gset = new Set(groups), pick = curves ? new Set(curves) : null;
  const take = src.curves.filter((c) => gset.has(c.group) && (!pick || pick.has(c.id)));
  const takeMeshes = (src.meshes || []).filter((k) => gset.has(k.group) && (!pick || pick.has(k.id)));
  const amap = new Map(), gmap = new Map(), cmap = new Map();
  const anchor = (id) => {
    if (!amap.has(id)) amap.set(id, addAnchor(dst, src.anchors[id]));
    return amap.get(id);
  };
  const names = new Set(dst.groups.map((g) => g.name));
  const unique = (name) => {
    if (!names.has(name)) { names.add(name); return name; }
    let i = 2;
    while (names.has(`${name} ${i}`)) i++;
    names.add(`${name} ${i}`);
    return `${name} ${i}`;
  };
  // groups in the source's order, those with a curve picked
  const used = new Set([...take, ...takeMeshes].map((c) => c.group));
  for (const g of src.groups) {
    if (!used.has(g.id)) continue;
    const n = { ...structuredClone(g), id: newId(dst, 'g'), name: unique(g.name) };
    dst.groups.push(n);
    gmap.set(g.id, n.id);
  }
  for (const c of take) {
    const n = { ...structuredClone(c), id: newId(dst, 'c'), group: gmap.get(c.group), anchors: c.anchors.map(anchor) };
    dst.curves.push(n);
    cmap.set(c.id, n.id);
  }
  const groupOf = (curveId) => dst.curves.find((c) => c.id === cmap.get(curveId)).group;
  for (const w of src.walls) {
    if (!cmap.has(w.a) || !cmap.has(w.b)) continue;
    dst.walls.push({ ...structuredClone(w), id: newId(dst, 'w'), group: gmap.get(w.group) || groupOf(w.a), a: cmap.get(w.a), b: cmap.get(w.b) });
  }
  for (const u of src.guides || []) {
    if (!u.hits.length || !u.hits.every((h) => cmap.has(h.curve))) continue;
    (dst.guides ||= []).push({ ...structuredClone(u), id: newId(dst, 'u'), hits: u.hits.map((h) => ({ curve: cmap.get(h.curve), t: h.t })) });
  }
  for (const t of src.tubes || []) {
    if (!cmap.has(t.curve)) continue;
    (dst.tubes ||= []).push({ ...structuredClone(t), id: newId(dst, 't'), group: gmap.get(t.group) || groupOf(t.curve), curve: cmap.get(t.curve) });
  }
  for (const r of src.ribbons || []) {
    if (!cmap.has(r.curve)) continue;
    // its widths are keyed by anchor, and a branch names the two anchors it starts between: those come too
    const k = {};
    for (const [a, v] of Object.entries(r.k)) if (src.anchors[a]) k[anchor(a)] = structuredClone(v);
    (dst.ribbons ||= []).push({
      ...structuredClone(r), id: newId(dst, 'r'), group: gmap.get(r.group) || groupOf(r.curve), curve: cmap.get(r.curve), k,
      ends: r.ends && r.ends.every((a) => src.anchors[a]) ? r.ends.map(anchor) : null,
    });
  }
  const meshes = [];
  for (const k of takeMeshes) {
    const n = { ...structuredClone(k), id: newId(dst, 'm'), group: gmap.get(k.group) };
    if (n.lock) n.lock = lockCopy(n.lock, amap);
    (dst.meshes ||= []).push(n);
    meshes.push(n.id);
  }
  return { groups: [...gmap.values()], curves: [...cmap.values()], meshes };
}

// A mesh's kept lock, for another document: its anchors under keys of their own, and its shared root kept only when a
// copied curve brought that anchor along (otherwise the lock comes back with a root of its own).
function lockCopy(L, amap) {
  const root = L.shared?.[0], keys = new Map();
  Object.keys(L.anchors).forEach((a, i) => keys.set(a, a === root && amap.has(root) ? amap.get(root) : `s${i}`));
  const key = (a) => keys.get(a) ?? a;
  const out = { ...L, anchors: Object.fromEntries(Object.entries(L.anchors).map(([a, p]) => [key(a), p])), curves: L.curves.map((c) => ({ ...c, anchors: c.anchors.map(key) })) };
  if (L.ribbons) out.ribbons = L.ribbons.map((r) => ({ ...r, k: Object.fromEntries(Object.entries(r.k || {}).map(([a, v]) => [key(a), v])) }));
  if (root !== undefined && amap.has(root)) out.shared = [key(root)]; else delete out.shared;
  return out;
}

/**
 * An element from `doc`: `groups` (ids) and optionally only `curves` (ids) of them. The source is left as it was. The
 * element keeps the source's look and springs, so its picture looks as it did there (adding it ignores them).
 * → { element } (a document) or { error }
 */
export function extractElement(doc, { groups = [], curves = null } = {}) {
  const gs = [...new Set(groups)].filter((id) => getGroup(doc, id));
  for (const id of gs) { const why = groupNotElement(doc, id); if (why) return { error: why }; }
  const el = newDocument({ head: doc.head });
  el.groups = [];
  el.look = structuredClone(doc.look ?? el.look);
  if (doc.look === undefined) delete el.look;
  if (doc.springs) el.springs = structuredClone(doc.springs);
  const got = copyInto(el, doc, gs, curves);
  if (!got.curves.length && !got.meshes.length) return { error: 'nothing to keep: pick a group or locks with curves in them' };
  return { element: el };
}

/** Is `el` (a document) an element that can be added? → null, or why not */
export function elementProblem(el) {
  const v = validateDocument(el);
  if (!v.ok) return `not a hair document: ${v.errors[0]?.path} ${v.errors[0]?.message}`;
  if ((el.crowns || []).length || (el.scalps || []).length) return 'an element has no crown or scalp cover';
  if (!el.curves.length && !(el.meshes || []).length) return 'an element has curves in it';
  return null;
}

/** An element from its saved text. → { element } or { error } */
export function parseElement(text) {
  const r = parseDocument(text);
  if (!r.ok) return { error: `not a hair document: ${r.errors[0]?.path || ''} ${r.errors[0]?.message || ''}`.trim() };
  const why = elementProblem(r.document);
  return why ? { error: why } : { element: r.document };
}

/**
 * Add element `el` to `doc` (changed in place): every group, curve, wall, guide, lock and mesh with fresh ids; the groups
 * take the hairstyle's colours when it has hair. → { groups, curves, meshes } (the new ids), or { error } with `doc` unchanged
 */
export function insertElement(doc, el) {
  const why = elementProblem(el);
  if (why) return { error: why };
  if ((el.head || 'spec') !== (doc.head || 'spec')) return { error: `made on another head (${el.head}): its points would land in the wrong place` };
  const colours = hairColours(doc);
  const got = copyInto(doc, el, el.groups.map((g) => g.id), null);
  // its own root and shade go too, so none is left over from the element's colour
  if (colours) for (const id of got.groups) { const g = getGroup(doc, id); delete g.root; delete g.shade; Object.assign(g, colours); }
  return got;
}
