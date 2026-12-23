// What the viewport draws for a document: curves as lines, anchors as dots, walls as surfaces with their grid, the
// curve being drawn with a ghost to the pointer, and the selection in the accent colour. Rebuilt from the document
// on every change (documents are small); picking works on the same samples, in screen space.
import { sampleCurves, buildWalls, SPEC_HEAD } from '../core/wall.js';
import { convertDocument, pointAt, convOf } from '../core/convert.js';
import { crownMesh } from '../core/crown.js';
import { tubeMesh, MASK_N, maskPlaces } from '../core/tube.js';
import { ribbonMesh } from '../core/ribbon.js';
import { litEdges, triangleFaces, sourceMatches } from '../core/sources.js';
import { SAMPLES_PER_SPAN } from '../core/wall.js';
import { LAYERS } from '../core/document.js';
import { cutReach, cutGrid } from '../core/straightCut.js';
import { accessoryMeshes } from '../core/accessory.js';
import { placeOf, copyPlaceOf } from '../core/accessoryFollow.js';
const LAYER_COLOR = Object.fromEntries(LAYERS.filter((l) => l.id !== 'mid').map((l) => [l.id, l.color]));

const CURVE = '#e8e8e8', CURVE_SEL = null, ANCHOR = '#ffffff', GHOST = '#ffaa33', GUIDE = '#5fe39a', CAGE = '#ffb347', ROOTS = '#7ee081', OUTLINE = '#ffd166', CUT = '#ff8a5c';
// twist weights shown along a curve (V1's colours): clockwise green, anticlockwise pink
const TWIST_CW = '#5fe39a', TWIST_CCW = '#ff6fb1';
const mirrorPts = (pts) => pts.map((p) => [-p[0], p[1], p[2]]);

export function createHairView(overlay, { accent = '#2f6fed', head = SPEC_HEAD } = {}) {
  let parts = [];
  let samples = new Map();
  let walls = [];
  let ghost = null;
  let anchorPts = [];
  let meshes = [];
  let guideLines = [];
  let lit = null;
  let hairObjects = [];
  // Mesh mode with the item's look shown over it (B21): the flat meshes kept for picking but not drawn, their edges left out
  let lookOn = false, flatParts = [], edgeParts = [];
  // the lattice's cage (H2-21): drawn on its own, so picking its points needn't convert the hair again
  let cageParts = [], cagePts = [];
  let outlineParts = [], outlinePts = [], rootParts = [], ring = null;
  const sel = { accent };

  function clear() { for (const p of parts) p.dispose(); parts = []; hairObjects = []; flatParts = []; edgeParts = []; if (lit) { lit.forEach((p) => p.dispose()); lit = null; } }

  return {
    get samples() { return samples; },
    get walls() { return walls; },
    get anchors() { return anchorPts; },
    get guides() { return guideLines; },
    /** The lattice's points as drawn: [{ id: index, p }]. */
    get cagePoints() { return cagePts; },
    /** The scalp outline's handles (H2-28): [{ id: point index, p }] */
    get outlinePoints() { return outlinePts; },
    /**
     * A scalp cover's hairline outline (H2-28): its points as handles on the hairline the cover follows (`curve`, closed;
     * the points joined when there is none), or null. The line shows through the head, faint, so the whole outline
     * reads; the handles are hidden behind it, so only those on the near side are seen and picked.
     */
    setOutline(points, picked = -1, curve = null) {
      for (const p of outlineParts) p.dispose();
      outlineParts = []; outlinePts = [];
      if (!points?.length) return;
      outlineParts.push(overlay.polyline(curve?.length ? curve : [...points, points[0]], { color: OUTLINE, width: 2, onTop: true, opacity: 0.6 }));
      outlinePts = points.map((p, id) => ({ id, p }));
      const plain = points.filter((_, i) => i !== picked);
      if (plain.length) outlineParts.push(overlay.anchors(plain, { color: OUTLINE, radius: head.scale * 0.014, onTop: false }));
      if (picked >= 0 && points[picked]) outlineParts.push(overlay.anchors([points[picked]], { color: sel.accent, radius: head.scale * 0.019, onTop: false }));
    },
    /** The painted root area (H2-28): small dots on the head at its cells, or none. */
    setRootArea(points) {
      for (const p of rootParts) p.dispose();
      rootParts = [];
      if (points?.length) rootParts.push(overlay.anchors(points, { color: ROOTS, radius: head.scale * 0.006, onTop: false }));
    },
    /** The root brush's ring (head-space points round the pointer), or null. */
    setRing(points, color = ROOTS) {
      if (ring) { ring.dispose(); ring = null; }
      if (points?.length >= 2) ring = overlay.polyline(points, { color, width: 2, onTop: true });
    },
    /**
     * The lattice's cage (editor ui.lattice: { counts, ctrl, picked }), or null: its points, the picked ones in the
     * accent colour and larger, and the lines between neighbours.
     */
    setCage(cage) {
      for (const p of cageParts) p.dispose();
      cageParts = []; cagePts = [];
      if (!cage) return;
      const [nx, ny, nz] = cage.counts, at = (i, j, k) => cage.ctrl[(k * ny + j) * nx + i], lines = [];
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        if (i + 1 < nx) lines.push([at(i, j, k), at(i + 1, j, k)]);
        if (j + 1 < ny) lines.push([at(i, j, k), at(i, j + 1, k)]);
        if (k + 1 < nz) lines.push([at(i, j, k), at(i, j, k + 1)]);
      }
      cageParts.push(overlay.segments(lines, { color: CAGE, opacity: 0.7, onTop: true }));
      cagePts = cage.ctrl.map((p, id) => ({ id, p }));
      const picked = new Set(cage.picked), plain = cage.ctrl.filter((_, i) => !picked.has(i)), on = cage.ctrl.filter((_, i) => picked.has(i));
      if (plain.length) cageParts.push(overlay.anchors(plain, { color: CAGE, radius: head.scale * 0.013 }));
      if (on.length) cageParts.push(overlay.anchors(on, { color: sel.accent, radius: head.scale * 0.018 }));
    },
    setHead(h) { head = h; },

    /** The converted meshes of the last render in 'mesh' mode (convertDocument's groups), else []. */
    get meshes() { return meshes; },
    /** Mesh mode: the three.js objects of the converted hair, for picking (userData: { meshIndex, triFace }). */
    get hairObjects() { return hairObjects; },

    /** The item's look shown (B21): the flat meshes not drawn (still picked), their edges hidden; false brings them back. */
    setLook(on) {
      lookOn = !!on;
      for (const m of flatParts) m.object.material.visible = !lookOn;
      for (const e of edgeParts) e.object.visible = !lookOn;
    },

    /**
     * Light what `targets` made ([{ kind: 'curve' | 'wall' | 'group', id }]): in Mesh mode the edges of its converted
     * faces, in Walls mode the edges of its walls and its curves, in the accent colour on top. From the last render, so
     * a hovered row lights without converting again; [] puts the light out.
     */
    light(doc, targets) {
      if (lit) { lit.forEach((p) => p.dispose()); lit = null; }
      if (!targets?.length) return;
      lit = [];
      if (meshes.length) {
        const pairs = litEdges(meshes, doc, targets);
        if (pairs.length) lit.push(overlay.segments(pairs, { color: sel.accent, opacity: 1, onTop: true }));
        return;
      }
      const pairs = [];
      for (const w of walls) {
        const src = { wall: w.wall };
        if (!targets.some((t) => sourceMatches(doc, w.group, src, t))) continue;
        for (const f of w.faces) f.forEach((a, k) => pairs.push([w.pos[a], w.pos[f[(k + 1) % f.length]]]));
      }
      if (pairs.length) lit.push(overlay.segments(pairs, { color: sel.accent, opacity: 1, onTop: true }));
      for (const c of doc.curves) {
        const on = targets.some((t) => (t.kind === 'curve' && t.id === c.id) || (t.kind === 'group' && t.id === c.group));
        const pts = on && samples.get(c.id);
        if (pts?.length >= 2) lit.push(overlay.polyline(pts, { color: sel.accent, width: 4, onTop: true }));
      }
    },

    /**
     * Draw `doc` with `selection` ({ curves, walls, anchors }) and the curve being drawn. `mode`: 'walls' (editing:
     * curves, anchors, walls with their loops) or 'mesh' (the converted hair with its edges, curves faint on top).
     */
    render(doc, selection, { drawing = null, showWalls = true, wallOpacity = 0.92, mode = 'walls', roots = false } = {}) {
      clear();
      samples = sampleCurves(doc);
      meshes = [];
      // hair accessories (H2-14), in both modes: picked and slid with Select and Move; a mirrored copy faint
      const selAcc = new Set(selection.accessories || []);
      for (const a of accessoryMeshes(doc, { place: (x) => placeOf(doc, x, samples), copy: (x) => copyPlaceOf(doc, x, samples) })) {
        const pts = [], faces = [];
        for (let i = 0; i < a.pos.length; i += 3) pts.push([a.pos[i], a.pos[i + 1], a.pos[i + 2]]);
        for (let i = 0; i < a.idx.length; i += 3) faces.push([a.idx[i], a.idx[i + 1], a.idx[i + 2]]);
        const m = overlay.mesh(pts, faces, { color: a.colour, opacity: a.mirror ? 0.6 : 1, emissive: !a.mirror && selAcc.has(a.id) ? sel.accent : 0x000000 });
        if (a.mirror) m.object.userData.accessoryCopy = a.id; else m.object.userData.accessory = a.id;
        if (a.lock) m.object.userData.onLock = a.lock;
        parts.push(m);
      }
      // the selected group's straight cut, as a grid over its locks, in both modes
      const cutGroup = doc.groups.find((g) => g.id === selection.group && g.cut);
      if (cutGroup) {
        const reach = cutReach(doc, cutGroup, samples);
        if (reach.count) parts.push(overlay.segments(cutGrid(cutGroup.cut, !!cutGroup.sym, reach.box), { color: CUT, opacity: 0.6 }));
      }
      if (mode === 'mesh') {
        const color = new Map(doc.groups.map((g) => [g.id, g.color]));
        meshes = convertDocument(doc, { head, samples });
        guideLines = []; // not drawn here, so not picked
        meshes.forEach((g, mi) => {
          const m = overlay.mesh(g.pos, g.faces, { color: color.get(g.group) || '#6b4a3a' });
          m.object.userData.meshIndex = mi;
          m.object.userData.triFace = triangleFaces(g.faces);
          m.object.material.visible = !lookOn;
          hairObjects.push(m.object);
          flatParts.push(m);
          parts.push(m);
          const edges = new Map();
          for (const f of g.faces) f.forEach((a, k) => { const b = f[(k + 1) % f.length]; const key = a < b ? `${a}_${b}` : `${b}_${a}`; if (!edges.has(key)) edges.set(key, [g.pos[a], g.pos[b]]); });
          const e = overlay.segments([...edges.values()], { color: '#ffffff', opacity: 0.35 });
          e.object.visible = !lookOn;
          edgeParts.push(e);
          parts.push(e);
        });
        walls = [];
        anchorPts = []; // not drawn here, so not picked, dragged or snapped to
        for (const c of doc.curves) { const pts = samples.get(c.id); if (pts?.length >= 2) parts.push(overlay.polyline(pts, { color: CURVE, width: 1, onTop: true, opacity: 0.35 })); }
        return;
      }
      const selCurves = new Set(selection.curves), selWalls = new Set(selection.walls), selAnchors = new Set(selection.anchors);
      const color = new Map(doc.groups.map((g) => [g.id, g.color]));
      walls = showWalls ? buildWalls(doc, { head, samples }) : [];
      for (const w of walls) {
        const on = selWalls.has(w.wall);
        const m = overlay.mesh(w.pos, w.faces, { color: color.get(w.group) || '#6b4a3a', opacity: wallOpacity, emissive: on ? sel.accent : 0x000000 });
        m.object.userData.wall = w.wall; // for picking
        parts.push(m);
        const grid = [];
        for (let k = 0; k < w.rows; k++) for (let j = 0; j < w.cols - 1; j++) grid.push([w.pos[k * w.cols + j], w.pos[k * w.cols + j + 1]]);
        for (let j = 0; j < w.cols; j++) for (let k = 0; k < w.rows - 1; k++) grid.push([w.pos[k * w.cols + j], w.pos[(k + 1) * w.cols + j]]);
        parts.push(overlay.segments(grid, { color: on ? sel.accent : '#ffffff', opacity: on ? 0.9 : 0.25 }));
      }
      // crowns: their surface, live, while editing (as V1 shows it)
      for (const k of doc.crowns || []) {
        const g = doc.groups.find((x) => x.id === k.group);
        const m = crownMesh(doc, k, samples, { step: convOf(g).step, perSpan: SAMPLES_PER_SPAN });
        if (!m) continue;
        parts.push(overlay.mesh(m.pos, m.faces, { color: color.get(k.group) || '#6b4a3a', opacity: wallOpacity }));
        const edges = new Map();
        for (const f of m.faces) f.forEach((a, i) => { const b = f[(i + 1) % f.length]; const key = a < b ? `${a}_${b}` : `${b}_${a}`; if (!edges.has(key)) edges.set(key, [m.pos[a], m.pos[b]]); });
        parts.push(overlay.segments([...edges.values()], { color: '#ffffff', opacity: 0.2 }));
      }
      // profile locks: their surface, live, with its rings; twist weights as dots along the curve
      for (const u of doc.tubes || []) {
        const g = doc.groups.find((x) => x.id === u.group);
        const line = samples.get(u.curve);
        const m = tubeMesh(u, line, { conv: convOf(g), center: head.center, closed: !!doc.curves.find((c) => c.id === u.curve)?.closed });
        if (!m) continue;
        const on = selCurves.has(u.curve);
        const tm = overlay.mesh(m.pos, m.faces, { color: color.get(u.group) || '#6b4a3a', opacity: wallOpacity, emissive: on ? sel.accent : 0x000000 });
        parts.push(tm);
        if (g?.sym) parts.push(overlay.mesh(mirrorPts(m.pos), m.faces.map((f) => f.slice().reverse()), { color: color.get(u.group) || '#6b4a3a', opacity: 0.45 }));
        const grid = [];
        const pc = m.strand || m.cols; // a braid's ring is its three strands' rings (braid.js): each closed on its own
        for (let k = 0; k < m.rows; k++) for (let j = 0; j < m.cols; j++) { const o = j - (j % pc); grid.push([m.pos[k * m.cols + j], m.pos[k * m.cols + o + ((j - o + 1) % pc)]]); }
        parts.push(overlay.segments(grid, { color: on ? sel.accent : '#ffffff', opacity: on ? 0.8 : 0.25 }));
        if (u.twist && line?.length >= 2) {
          const cw = [], ccw = [];
          const loop = !!m.closed; // a loop's weights lie out from the join and back (H2-9)
          for (let i = 0; i < MASK_N; i += 2) { const w = u.twist.mask[i]; if (Math.abs(w) > 0.04) for (const t of maskPlaces(i, MASK_N, loop)) (w > 0 ? cw : ccw).push(pointAt(line, t)); }
          if (cw.length) parts.push(overlay.anchors(cw, { color: TWIST_CW, radius: head.scale * 0.007 }));
          if (ccw.length) parts.push(overlay.anchors(ccw, { color: TWIST_CCW, radius: head.scale * 0.007 }));
        }
      }
      // flat locks: their strip, live, with its edges
      for (const r of doc.ribbons || []) {
        const c = doc.curves.find((x) => x.id === r.curve);
        const g = doc.groups.find((x) => x.id === r.group);
        const ends = r.ends && r.ends.every((a) => doc.anchors[a]) ? r.ends.map((a) => doc.anchors[a]) : null;
        const m = c && ribbonMesh(r, samples.get(r.curve), c.anchors, { conv: convOf(g), per: SAMPLES_PER_SPAN, center: head.center, ends });
        if (!m) continue;
        const on = selCurves.has(r.curve);
        parts.push(overlay.mesh(m.pos, m.faces, { color: color.get(r.group) || '#6b4a3a', opacity: wallOpacity, emissive: on ? sel.accent : 0x000000 }));
        if (g?.sym) parts.push(overlay.mesh(mirrorPts(m.pos), m.faces.map((f) => f.slice().reverse()), { color: color.get(r.group) || '#6b4a3a', opacity: 0.45 }));
        const edges = [];
        if (m.vrow) { // split tips (B9): the faces' edges, each once
          const seen = new Set();
          for (const f of m.faces) for (let q = 0; q < f.length; q++) {
            const a = f[q], b = f[(q + 1) % f.length], key = a < b ? `${a},${b}` : `${b},${a}`;
            if (!seen.has(key)) { seen.add(key); edges.push([m.pos[a], m.pos[b]]); }
          }
        } else {
          for (let k = 0; k < m.rows - 1; k++) for (const j of [0, 1]) edges.push([m.pos[k * 2 + j], m.pos[(k + 1) * 2 + j]]);
          for (let k = 0; k < m.rows; k++) edges.push([m.pos[k * 2], m.pos[k * 2 + 1]]);
        }
        parts.push(overlay.segments(edges, { color: on ? sel.accent : '#ffffff', opacity: on ? 0.8 : 0.3 }));
      }
      // locks turned into meshes (H2-29): their surface and edges, picked by their id
      const selMeshes = new Set(selection.meshes || []);
      for (const k of doc.meshes || []) {
        const g = doc.groups.find((x) => x.id === k.group), on = selMeshes.has(k.id);
        const mm = overlay.mesh(k.pos, k.faces, { color: color.get(k.group) || '#6b4a3a', opacity: wallOpacity, emissive: on ? sel.accent : 0x000000 });
        mm.object.userData.meshItem = k.id;
        parts.push(mm);
        if (g?.sym) parts.push(overlay.mesh(mirrorPts(k.pos), k.faces.map((f) => f.slice().reverse()), { color: color.get(k.group) || '#6b4a3a', opacity: 0.45 }));
        const seen = new Set(), edges = [];
        for (const f of k.faces) for (let q = 0; q < f.length; q++) {
          const a = f[q], b = f[(q + 1) % f.length], key = a < b ? `${a},${b}` : `${b},${a}`;
          if (!seen.has(key)) { seen.add(key); edges.push([k.pos[a], k.pos[b]]); }
        }
        parts.push(overlay.segments(edges, { color: on ? sel.accent : '#ffffff', opacity: on ? 0.8 : 0.3 }));
      }
      // a mirrored group: its walls and curves shown faint on the other side of the head (V1's live mirror)
      const mirrored = new Set(doc.groups.filter((g) => g.sym).map((g) => g.id));
      for (const w of walls) if (mirrored.has(w.group)) parts.push(overlay.mesh(mirrorPts(w.pos), w.faces.map((f) => f.slice().reverse()), { color: color.get(w.group) || '#6b4a3a', opacity: 0.45 }));
      for (const c of doc.curves) {
        const pts = samples.get(c.id);
        if (!pts || pts.length < 2) continue;
        const on = selCurves.has(c.id) || c.id === drawing;
        parts.push(overlay.polyline(pts, { color: on ? sel.accent : LAYER_COLOR[c.layer] || CURVE_SEL || CURVE, width: on ? 3 : 2, onTop: true }));
        if (mirrored.has(c.group)) parts.push(overlay.polyline(mirrorPts(pts), { color: CURVE, width: 1, onTop: true, opacity: 0.4 }));
      }
      // guides: a green line through their hits, in the order they were drawn
      guideLines = [];
      for (const g of doc.guides || []) {
        const pts = g.hits.map((h) => pointAt(samples.get(h.curve), h.t)).filter(Boolean);
        if (pts.length < 2) continue;
        guideLines.push({ id: g.id, pts });
        const on = (selection.guides || []).includes(g.id);
        parts.push(overlay.polyline(pts, { color: on ? sel.accent : GUIDE, width: on ? 4 : 3, onTop: true }));
        parts.push(overlay.anchors(pts, { color: on ? sel.accent : GUIDE, radius: head.scale * 0.008 }));
      }
      const all = Object.entries(doc.anchors);
      anchorPts = all.map(([id, p]) => ({ id, p }));
      const plain = all.filter(([id]) => !selAnchors.has(id)).map(([, p]) => p);
      const picked = all.filter(([id]) => selAnchors.has(id)).map(([, p]) => p);
      if (plain.length) parts.push(overlay.anchors(plain, { color: ANCHOR, radius: head.scale * 0.011 }));
      if (picked.length) parts.push(overlay.anchors(picked, { color: sel.accent, radius: head.scale * 0.016 }));
      // while drawing: the crown's parting line and lower connector anchors, where locks root (plan §11.1)
      if (roots) {
        const ids = new Set((doc.crowns || []).flatMap((k) => [k.part, k.low]).flatMap((id) => doc.curves.find((c) => c.id === id)?.anchors || []));
        const pts = [...ids].map((id) => doc.anchors[id]).filter(Boolean);
        if (pts.length) parts.push(overlay.anchors(pts, { color: GUIDE, radius: head.scale * 0.014 }));
      }
    },

    /** The ghost line from the last anchor of the curve being drawn to the pointer (null hides it). */
    setGhost(from, to) {
      if (ghost) { ghost.dispose(); ghost = null; }
      if (from && to) ghost = overlay.polyline([from, to], { color: GHOST, width: 2, onTop: true, opacity: 0.8 });
    },

    /** The stroke being drawn freehand (head-space points), or null. */
    setStroke(points) {
      if (ghost) { ghost.dispose(); ghost = null; }
      if (points && points.length >= 2) ghost = overlay.polyline(points, { color: GHOST, width: 2, onTop: true });
    },

    dispose() { clear(); if (ghost) ghost.dispose(); if (ring) ring.dispose(); ring = null; for (const p of [...cageParts, ...outlineParts, ...rootParts]) p.dispose(); cageParts = []; cagePts = []; outlineParts = []; outlinePts = []; rootParts = []; },
  };
}

/** Screen-space picking over head-space points. `project(p)` → [x, y] in client pixels. */
export function pickNearest(items, project, x, y, radius) {
  let best = null, bd = radius * radius;
  for (const it of items) {
    const [sx, sy] = project(it.p);
    const d = (sx - x) ** 2 + (sy - y) ** 2;
    if (d <= bd) { bd = d; best = it; }
  }
  return best;
}

/** Fit a freehand stroke (head-space points, about 3 mm apart) with anchors about every `spacing` metres. */
export function strokeAnchors(points, spacing = 0.025, resampleFn) {
  if (points.length < 2) return points;
  let len = 0;
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]);
  const n = Math.max(2, Math.min(30, Math.round(len / spacing) + 1));
  return resampleFn(points, n);
}
