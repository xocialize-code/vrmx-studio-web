<script setup>
// The viewport: the head on the stage (stage.js: three.js and three-vrm, WebGL), framed for hair, with the document
// drawn over it (hairView.js, on overlay.js) and the tools' pointer handling:
//   draw     click on the head to place anchors one by one (Enter, Esc or a double click finishes the curve), or drag to
//            draw freehand: the stroke is fitted with anchors about every 2.5 cm
//   select   click an anchor, a curve or a wall (Shift adds); drag an anchor to move it over the head's surface
//   move     the gizmo (three's TransformControls) on the selected anchors
//   guide, scissors, twist   as in 1.0
//   roots    (H2-28, core/roots.js) paint where hair may root on the head; Ctrl/⌘ (or the bar's Rub out) rubs out
//   (select and move also drag a scalp cover's hairline points, H2-28, when its outline is being shaped)
//   sketch   (H2-31, core/sketch.js) freehand strokes on the plane of the side the view looks from, to plan the hairstyle;
//            the eraser (or Shift) rubs out whole strokes it touches
//   sculpt   (2.0) move, smooth or inflate brushes on the generated hair shown as a guide, or (B5, core/sculpt.js) on
//            the locks' anchors when `sculpt.target` is 'locks'
// Alt + left drag always turns the view, right drag pans, the wheel zooms. Points are lifted off the head by 1.2 % of
// its size, as V1 does. The draw surface can include the generated hair (H2-32), so locks can be traced over it.
// With keepOut (B1, core/body.js), where the way between two drawn points cuts through the body, points are put
// between on the body's surface on the side the view looks from, so the curve goes over the shoulder, not through it.
import { ref, shallowRef, onMounted, onBeforeUnmount, watch, inject } from 'vue';
import * as THREE from 'three';
import { createStage, hasWebGL } from './stage.js';
import { createOverlay } from './overlay.js';
import { createHairView, pickNearest, strokeAnchors } from './hairView.js';
import { selectionOfSource, selectionTargets } from '../core/sources.js';
import { getCurve as curveOf, getWall as wallOf, getGroup as groupOf } from '../core/document.js';
import { createBrush } from './generated.js';
import { createReferences } from './references.js';
import { createSketchLayer } from './sketches.js';
import { SKETCH, SKETCH_SIDES, sideOfView, sidePlane, onPlane, strokesAt, traceStroke } from '../core/sketch.js';
import { headFrame } from '../core/wall.js';
import { placeCrown, CROWN_TEMPLATE } from '../core/crown.js';
import { resample } from '../core/curve.js';
import { pointAt } from '../core/convert.js';
import { maskPlaces } from '../core/tube.js';
import { scalpField, headSurface, outlinePoints, outlineCurve, outlineAngle } from '../core/scalp.js';
import { areaPoints } from '../core/roots.js';
import { brushable, brushCentre, brushWeights, moveDab, smoothDab, inflateDab, neighbours, keepOff } from '../core/sculpt.js';
import { brushDoc, meshBrushable, meshNeighbours } from '../core/meshItem.js';
import { proportionalWeights, proportionalMove, onMirrorPlane } from '../core/proportional.js';
import { between, outsidePath, outsideCurve } from '../core/body.js';
import { fixedLightDirection } from '@/stage/framing.js';

const props = defineProps({
  editor: { type: Object, required: true },
  tool: { type: String, default: 'select' }, // 'select' | 'draw' | 'move' | 'guide' | 'scissors' | 'twist' | 'sculpt'
  brush: { type: Object, default: () => ({ strength: 0.5, radius: 60, amount: 0.35 }) }, // the twist brush
  sculpt: { type: Object, default: () => ({ kind: 'move', radius: 0.02, strength: 0.5, target: 'guide', holdRoots: true }) }, // the brushes: on the guide, or on the locks (B5)
  showWalls: { type: Boolean, default: true },
  mode: { type: String, default: 'walls' }, // 'walls' | 'mesh'
  accent: { type: String, default: '#63c7ff' },
  surface: { type: String, default: 'head' }, // 'head' | 'guide': what drawing lands on
  guide: { type: Object, default: null }, // the generated hair (generated.js), or null
  headLook: { type: String, default: 'bust' }, // 'bust' | 'clay' | 'textured'
  headHandle: { type: Boolean, default: false }, // Try on (B8): a drag turns the head, whatever the tool
  previewLight: { type: Object, default: null }, // the key light (B25): { fixed, turn, height } (framing.js's previewLightOf); null or not fixed, from the camera
  // the generated hair's placement, for the Place tool's handles: { t, r, s: [x, y, z], pivot } and the handles' mode
  placement: { type: Object, default: null },
  placeMode: { type: String, default: 'move' }, // 'move' | 'turn' | 'size'
  // proportional editing (B13): { on, radius, falloff, along, holdRoots } (core/proportional.js)
  proportional: { type: Object, default: null },
  hover: { type: Object, default: null }, // the outliner row under the pointer: { kind: 'curve' | 'wall' | 'group', id }, lit
  keepOut: { type: Boolean, default: true }, // keep drawn curves outside the body (B1)
  // the sketches (H2-31): { strokes, colour, width, mode: 'pen' | 'erase', ownView, shown }
  sketch: { type: Object, default: null },
  // a scalp cover's hairline being shaped (H2-28): { id, mirror }, its points dragged with Select or Move
  outline: { type: Object, default: null },
  // the root brush and the root area (H2-28): { radius (m), erase, mirror, shown }
  roots: { type: Object, default: null },
});
const emit = defineEmits(['ready', 'failed', 'converted', 'stroke', 'cursor', 'place', 'picked', 'cards', 'moving', 'sketch']);

const host = ref(null);
const status = ref('Loading the head…');
const failed = ref('');
const stage = shallowRef(null);
let overlay = null, view = null, headBone = null, head = null, ro = null, brushTool = null, refs = null, sketches = null;
const ed = props.editor;

const v3 = new THREE.Vector3();
function toScreen(p) {
  v3.set(p[0], p[1], p[2]);
  headBone.localToWorld(v3).project(stage.value.camera);
  const r = host.value.getBoundingClientRect();
  return [r.left + ((v3.x + 1) / 2) * r.width, r.top + ((1 - v3.y) / 2) * r.height];
}
const toWorld = (p) => headBone.localToWorld(new THREE.Vector3(p[0], p[1], p[2]));
const toHead = (w) => { const l = headBone.worldToLocal(w.clone()); return [l.x, l.y, l.z]; };
const lift = () => head.scale * 0.012;
// the draw surface: the head, the head and the generated hair, or a 2D plane facing the view (through the last anchor,
// else the head's middle), for hair drawn out past the head
const onHead = (e, plane = null) => stage.value.pointOnHead(e.clientX, e.clientY, { lift: lift(), plane, guides: props.surface === 'guide' && !!props.guide?.look.visible, planeOnly: props.surface === 'plane' });

// the body drawn curves are kept outside of (B1): the stage's posed body, seen the way the view looked when the press
// began (ed.ui.view points back towards the camera); null when keeping out is off
function bodyNow() {
  if (!props.keepOut || !stage.value?.bodyHits) return null;
  const v = ed.ui.view, d = [-v[0], -v[1], -v[2]];
  return { hits: (a, b) => stage.value.bodyHits(a, b), facing: (p) => stage.value.bodyFacing(p, d, lift()) };
}

// While trying on, the overlay shows only the accessories that follow the head (H2-14): it hangs under the head bone, so
// they move with the head as the accessory item's would; those on locks are in the worn hair item; the lines, dots and
// handles are set aside.
let tryingOn = false;
function onlyAccessories() {
  if (!overlay) return;
  for (const o of overlay.root.children) {
    // one on a lock is in the worn hair item, swinging with its lock: the editor's still copy is set aside
    o.visible = !!(o.userData.accessory || o.userData.accessoryCopy) && !o.userData.onLock;
    if (o.visible) o.material?.emissive?.setHex(0x000000); // the item's look, without the selection's glow
  }
}
function render() {
  if (!view) return;
  view.render(ed.document, ed.sel, { drawing: ed.ui.drawing, showWalls: props.showWalls, mode: props.mode, roots: props.tool === 'draw' });
  emit('converted', props.mode === 'mesh' ? view.meshes.map((g) => ({ group: g.group, quads: g.quads, tris: g.tris, vertices: g.pos.length, locks: g.locks, tubes: g.tubes || 0 })) : null);
  if (props.tool === 'move') placeGizmo();
  decorate();
  if (tryingOn) onlyAccessories();
  lightNow();
}

// ---- the scalp outline's handles and the root area (H2-28) ----
let rootsShown = null; // [area, shown], so the dots are made again only when the area changes
function decorate() {
  if (!view) return;
  const d = ed.document, k = props.outline && (d.scalps || []).find((x) => x.id === props.outline.id);
  view.setOutline(k?.line ? outlinePoints(k) : null, press?.kind === 'outline' ? press.i : -1, k?.line ? outlineCurve(k) : null);
  const shown = !!d.rootArea && (props.roots?.shown || props.tool === 'roots' || props.tool === 'draw');
  if (rootsShown && rootsShown[0] === d.rootArea && rootsShown[1] === shown) return;
  rootsShown = [d.rootArea, shown];
  const surf = shown ? headSurfAny() : null; // measured only when there are dots to put on it
  view.setRootArea(surf ? areaPoints(d.rootArea, surf.radius, 0.0008) : null);
}
// the brush's ring: a circle of `radius` round p on the plane touching the head there
function ringAt(p, radius) {
  const c = head?.center || [0, 0.09, 0], n = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(...n) || 1;
  const u = n.map((v) => v / l), a = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const t1 = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]], m = Math.hypot(...t1);
  const e1 = t1.map((v) => v / m), e2 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]];
  return Array.from({ length: 41 }, (_, i) => { const t = (i / 40) * Math.PI * 2, cs = Math.cos(t) * radius, sn = Math.sin(t) * radius; return [0, 1, 2].map((k) => p[k] + e1[k] * cs + e2[k] * sn + u[k] * 0.001); });
}
const onHeadOnly = (e) => stage.value.pointOnHead(e.clientX, e.clientY, { lift: 0 });
function paintRoots(e, pr) {
  const p = onHeadOnly(e);
  view.setRing(p ? ringAt(p, props.roots.radius) : null, pr?.erase ? '#ff7a7a' : undefined);
  if (!p || !pr) { if (pr) pr.last = null; return; }
  // a fast stroke moves further than the brush between two pointer events: paint along the way, every half radius.
  // A point on the chord between two hits lies inside the head, and the brush's reach is an angle (radius over the
  // distance from the middle), so each is put back out at the head's distance there, or it would paint too wide
  const R = props.roots.radius, o = { on: !pr.erase, centre: head?.center, mirror: !!props.roots.mirror };
  const a = pr.last, gap = a ? Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) : 0, n = Math.min(64, Math.floor(gap / (R * 0.5)));
  const c = head?.center || [0, 0.09, 0], from = (q) => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]);
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1), q = [0, 1, 2].map((k) => a[k] + (p[k] - a[k]) * t), want = from(a) + (from(p) - from(a)) * t, l = from(q);
    if (l < 1e-6) continue; // straight through the middle: no direction to paint
    ed.paintRoots([0, 1, 2].map((k) => c[k] + (q[k] - c[k]) * (want / l)), R, o);
  }
  ed.paintRoots(p, R, o);
  pr.last = p;
}
function outlinePress(e) {
  // only the handles on the near side of the head (the far ones are hidden by it)
  const c = head?.center || [0, 0.09, 0], v = sketches ? sketches.viewerDir() : [0, 0, 1];
  const near = view.outlinePoints.filter(({ p }) => (p[0] - c[0]) * v[0] + (p[1] - c[1]) * v[1] + (p[2] - c[2]) * v[2] > 0);
  const q = pickNearest(near, toScreen, e.clientX, e.clientY, 12);
  if (!q) return false;
  stage.value.setOrbit(false);
  press = { x: e.clientX, y: e.clientY, kind: 'outline', i: q.id, id: props.outline.id, mirror: !!props.outline.mirror, moved: false };
  decorate();
  e.target.setPointerCapture?.(e.pointerId);
  return true;
}
function outlineDrag(e, pr) {
  const k = (ed.document.scalps || []).find((x) => x.id === pr.id), p = onHeadOnly(e);
  if (!k || !p) return;
  pr.moved = true;
  ed.setScalpOutlinePoint(pr.id, pr.i, outlineAngle(k, p), pr.mirror);
}

// the light (B16): in Mesh mode the selection, in both modes the hovered outliner row, if it's still there
function lightNow() {
  if (!view) return;
  const d = ed.document, h = props.hover;
  const there = h && (h.kind === 'curve' ? curveOf(d, h.id) : h.kind === 'wall' ? wallOf(d, h.id) : groupOf(d, h.id));
  view.light(d, [...(props.mode === 'mesh' ? selectionTargets(ed.sel) : []), ...(there ? [h] : [])]);
}

// one dab of the twist brush (V1's paintMask)
function dabTwist(e, pr) {
  const u = (ed.document.tubes || []).find((x) => x.id === pr.tube);
  const line = u && view.samples.get(u.curve);
  if (!line) return;
  const { strength, radius, amount } = props.brush;
  const n = 96;
  // a loop's weight lies at two places, out from the join and back (H2-9): the brush takes the nearer
  const loop = !!ed.document.curves.find((c) => c.id === u.curve)?.closed;
  const under = (t) => { const s = toScreen(pointAt(line, t)); const d = Math.hypot(s[0] - e.clientX, s[1] - e.clientY) / radius; return d < 1 ? (1 - d * d) ** 2 : 0; };
  const near = Array.from({ length: n }, (_, i) => Math.max(...maskPlaces(i, n, loop).map(under)));
  if (!near.some((w) => w > 0)) return;
  const sign = e.metaKey || e.ctrlKey ? -1 : 1;
  ed.paintTwist(pr.tube, (i) => near[i], { target: e.altKey ? 0 : sign * strength, amount, smooth: e.shiftKey });
}

// ---- brushes on the locks (B5, core/sculpt.js) ----
// the head's surface, for keeping brushed anchors off it: measured once per head (stage.headField), as the scalp cover is
let headSurf = null, headSurfOf = null;
const headSurfaceNow = () => (props.keepOut ? headSurfAny() : null);
function headSurfAny() {
  if (headSurfOf !== head) {
    headSurfOf = head;
    const c = head?.center, f = c && stage.value?.headField({ centre: c });
    headSurf = f ? headSurface(scalpField(f, c)) : null;
  }
  return headSurf;
}
// the pointer's ray in head space, and how many head-space metres a world metre is
function rayInHead(e) {
  const s = stage.value, r = s.renderer.domElement.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), s.camera);
  const inv = new THREE.Matrix4().copy(headBone.matrixWorld).invert();
  const o = ray.ray.origin.clone().applyMatrix4(inv), d = ray.ray.direction.clone().transformDirection(inv);
  const k = 1 / (headBone.getWorldScale(new THREE.Vector3()).x || 1);
  return { o: [o.x, o.y, o.z], d: [d.x, d.y, d.z], k };
}
// the brushes work on the anchors and on the vertices of locks turned into meshes (H2-29: brushDoc names them as anchors)
// with a selection, only the selected locks' and meshes'; without, everything
const allNeighbours = (doc) => meshNeighbours(doc, neighbours(doc));
function lockBrushBegin(e) {
  const doc = ed.document, d = brushDoc(doc), { kind, radius: R, strength, holdRoots = true } = props.sculpt;
  const picked = ed.sel.curves.length || ed.sel.meshes.length;
  const allowed = new Set([
    ...(picked && !ed.sel.curves.length ? [] : brushable(doc, { curveIds: ed.sel.curves, holdRoots })),
    ...(picked && !ed.sel.meshes.length ? [] : meshBrushable(doc, { meshIds: ed.sel.meshes.length ? ed.sel.meshes : null, holdRoots })),
  ]);
  const { o, d: dir, k } = rayInHead(e), radius = R * k;
  const c = brushCentre(d, o, dir, radius, allowed);
  if (!c) return null;
  const st = { kind, allowed, radius, strength, head: headSurfaceNow(), before: new Map(), nb: kind === 'smooth' ? allNeighbours(doc) : null, from: c, normal: dir, weights: null, start: null };
  if (kind === 'move') {
    st.weights = brushWeights(d, c, radius, allowed);
    st.start = new Map(st.weights.map(([id]) => [id, d.anchors[id].slice()]));
  }
  for (const id of allowed) st.before.set(id, d.anchors[id].slice());
  return st;
}
function lockBrushDab(e, st) {
  const doc = ed.document, d = brushDoc(doc), { o, d: dir } = rayInHead(e);
  let out;
  if (st.kind === 'move') {
    // the pointer on the plane through where the stroke began, facing the view
    const den = dir[0] * st.normal[0] + dir[1] * st.normal[1] + dir[2] * st.normal[2];
    if (Math.abs(den) < 1e-6) return;
    const t = ((st.from[0] - o[0]) * st.normal[0] + (st.from[1] - o[1]) * st.normal[1] + (st.from[2] - o[2]) * st.normal[2]) / den;
    const p = [o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t];
    out = moveDab(st.start, st.weights, [p[0] - st.from[0], p[1] - st.from[1], p[2] - st.from[2]]);
  } else {
    const c = brushCentre(d, o, dir, st.radius, st.allowed);
    if (!c) return;
    const w = brushWeights(d, c, st.radius, st.allowed);
    // Shift with Inflate smooths, as item-scene-tools' sculptor does with any brush
    out = st.kind === 'smooth' || e.shiftKey ? smoothDab(d, w, st.strength, st.nb || (st.nb = allNeighbours(doc))) : inflateDab(d, w, { centre: st.head?.centre || head?.center || [0, 0.09, 0], strength: st.strength, radius: st.radius, inward: e.altKey || e.metaKey || e.ctrlKey });
  }
  // kept off the head, but never pushed out past where an anchor was when the stroke began
  if (out.length) ed.setAnchors(keepOff(out, st.head, undefined, (id) => st.before.get(id) || d.anchors[id]));
}

// ---- the lattice (H2-21): pick its points (Shift adds or lets go) and drag them on the plane facing the view ----
function cagePress(e) {
  const q = pickNearest(view.cagePoints, toScreen, e.clientX, e.clientY, 12);
  if (!q) return false;
  const L = ed.ui.lattice;
  if (e.shiftKey) { ed.pickLattice(q.id, true); if (!ed.ui.lattice.picked.includes(q.id)) return true; } // let go: no drag
  else if (!L.picked.includes(q.id)) ed.pickLattice(q.id);
  stage.value.setOrbit(false);
  const d = ed.document, before = new Map(Object.entries(d.anchors).map(([id, p]) => [id, p.slice()]));
  press = { x: e.clientX, y: e.clientY, kind: 'cage', from: L.ctrl[q.id].slice(), normal: rayInHead(e).d, start: L.ctrl.map((p) => p.slice()), picked: [...ed.ui.lattice.picked], before, head: headSurfaceNow(), moved: false };
  e.target.setPointerCapture?.(e.pointerId);
  return true;
}
function cageDrag(e, pr) {
  const { o, d: dir } = rayInHead(e), n = pr.normal;
  const den = dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2];
  if (Math.abs(den) < 1e-6) return;
  const t = ((pr.from[0] - o[0]) * n[0] + (pr.from[1] - o[1]) * n[1] + (pr.from[2] - o[2]) * n[2]) / den;
  const p = [o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t], dl = [p[0] - pr.from[0], p[1] - pr.from[1], p[2] - pr.from[2]];
  if (!pr.moved && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) < 2) return;
  pr.moved = true;
  const picked = new Set(pr.picked), ctrl = pr.start.map((q, i) => (picked.has(i) ? [q[0] + dl[0], q[1] + dl[1], q[2] + dl[2]] : q));
  // kept off the head, but never pushed out past where an anchor was when the drag began (as the brushes)
  ed.setLattice(ctrl, (moves) => keepOff(moves, pr.head, undefined, (id) => pr.before.get(id)));
}

// ---- pointer ----
let press = null;
const FREEHAND_PX = 6;

// ---- sketches (H2-31) ----
// the point under the pointer on a side's plane: the camera's ray through it, in head-bone space
function sketchPoint(e, plane) {
  const rect = host.value.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), stage.value.camera);
  headBone.updateWorldMatrix(true, false);
  const inv = new THREE.Matrix4().copy(headBone.matrixWorld).invert();
  const o = ray.ray.origin.clone().applyMatrix4(inv), d = ray.ray.direction.clone().transformDirection(inv);
  return onPlane(plane, [o.x, o.y, o.z], [d.x, d.y, d.z]);
}
function eraseAt(e) {
  const ids = strokesAt(props.sketch?.strokes || [], toScreen, e.clientX, e.clientY, 8, (s) => sketches.shows(s));
  if (ids.length) emit('sketch', { type: 'erase', ids });
}
function showSketches() {
  const k = props.sketch;
  sketches?.set(k?.strokes || [], { own: k?.ownView !== false, shown: k?.shown !== false });
}
watch(() => props.sketch && [props.sketch.strokes, props.sketch.ownView, props.sketch.shown], showSketches);
/**
 * Strokes traced onto the body, each fitted with anchors about every 2.5 cm (as a freehand stroke drawn on the head
 * is), kept outside the body where keeping out is on. → [{ id, side, anchors }]
 */
function traceSketches(strokes) {
  if (!stage.value?.bodyFacing) return [];
  return strokes.map((s) => {
    const n = SKETCH_SIDES[s.side], dir = [-n[0], -n[1], -n[2]];
    const traced = traceStroke(s, (p, d) => stage.value.bodyFacing(p, d, lift()));
    const body = props.keepOut && stage.value.bodyHits ? { hits: (a, b) => stage.value.bodyHits(a, b), facing: (p) => stage.value.bodyFacing(p, dir, lift()) } : null;
    const kept = body ? outsidePath(traced, body) : traced;
    return { id: s.id, side: s.side, anchors: outsideCurve(strokeAnchors(kept, 0.025, resample), body) };
  });
}

// ---- hair accessories (H2-14): put on the hair (or the head, the body) where the pointer is, facing out of it ----
// the first surface under the pointer, accessories left out → { p, n, hair } in head space (n towards the viewer;
// hair: it is the hairstyle's, so the accessory follows the lock nearest it), or null
function surfaceHit(e) {
  const ray = rayAt(e), targets = [], hair = new Set();
  for (const o of overlay.root.children) if (o.isMesh && !o.userData.accessory && !o.userData.accessoryCopy && o.material?.visible !== false) { targets.push(o); hair.add(o); }
  for (const o of view.hairObjects) { targets.push(o); hair.add(o); }
  stage.value.model?.scene.traverse((m) => { if (m.isMesh && m.visible && !m.userData.overlay) targets.push(m); });
  const hit = ray.intersectObjects(targets, false)[0];
  if (!hit) return null;
  const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : ray.ray.direction.clone().negate();
  if (n.dot(ray.ray.direction) > 0) n.negate(); // a two-sided sheet: the side looked at
  const inv = new THREE.Matrix4().copy(headBone.matrixWorld).invert();
  n.transformDirection(inv);
  return { p: toHead(hit.point), n: [n.x, n.y, n.z], hair: hair.has(hit.object) };
}
function accessoryAt(e) {
  return rayAt(e).intersectObjects(overlay.root.children.filter((o) => o.userData.accessory), false)[0]?.object.userData.accessory ?? null;
}

function onDownCapture(e) {
  if (!stage.value || !view || e.button !== 0 || e.altKey) return; // Alt + drag: the view turns whatever the tool
  if (ed.ui.placing && !stage.value.tryingOn) {
    // putting an accessory on (H2-14): the click places it, whatever the tool
    const s = surfaceHit(e);
    if (!s) { ed.ui.message = 'Click on the hair or the head to put it there'; return; }
    stage.value.setOrbit(false);
    ed.addAccessory(ed.ui.placing, s.p, s.n, s.hair);
    ed.ui.placing = null;
    press = { x: e.clientX, y: e.clientY, kind: 'placed' };
    e.target.setPointerCapture?.(e.pointerId);
    return;
  }
  if (props.headHandle && stage.value.tryingOn) {
    // trying on with the head handle (B8): the drag turns the head, held until let go
    stage.value.setOrbit(false);
    press = { x: e.clientX, y: e.clientY, kind: 'head' };
    e.target.setPointerCapture?.(e.pointerId);
    return;
  }
  if (props.tool === 'sculpt' && props.sculpt.kind === 'cards') {
    // picking cards (B15): on release, if the pointer hardly moved, so a drag still turns the view
    if (!props.guide || !props.guide.look.visible) { ed.ui.message = 'Show the generated hair to pick its cards'; return; }
    press = { x: e.clientX, y: e.clientY, kind: 'cards', shift: e.shiftKey };
  } else if (props.tool === 'sculpt' && props.sculpt.target === 'locks') {
    const st = lockBrushBegin(e);
    if (!st) return; // no lock under the brush: the view turns
    stage.value.setOrbit(false);
    press = { x: e.clientX, y: e.clientY, kind: 'lockBrush', st };
    if (st.kind !== 'move') lockBrushDab(e, st);
  } else if (props.tool === 'sculpt') {
    if (!props.guide || !props.guide.look.visible) { ed.ui.message = 'Open a generated hair (File › Open generated hair) to shape it with the brushes'; return; }
    if (!brushTool.begin(props.guide.meshes, e, props.sculpt)) return; // off the hair: the view turns
    stage.value.setOrbit(false);
    press = { x: e.clientX, y: e.clientY, kind: 'sculpt' };
  } else if (props.tool === 'sketch') {
    if (!sketches || !props.sketch) return;
    stage.value.setOrbit(false);
    if (props.sketch.mode === 'erase' || e.shiftKey) {
      press = { x: e.clientX, y: e.clientY, kind: 'erase' };
      emit('sketch', { type: 'begin' });
      eraseAt(e);
    } else {
      const side = sideOfView(sketches.viewerDir()), plane = sidePlane(side, head?.center);
      const p = sketchPoint(e, plane);
      if (!p) { stage.value.setOrbit(true); return; }
      press = { x: e.clientX, y: e.clientY, kind: 'sketch', side, plane, pts: [p], last: [e.clientX, e.clientY] };
    }
  } else if (props.tool === 'draw') {
    const dir = new THREE.Vector3();
    stage.value.camera.getWorldDirection(dir);
    const inv = new THREE.Matrix4().copy(headBone.matrixWorld).invert();
    dir.transformDirection(inv);
    ed.ui.view = [-dir.x, -dir.y, -dir.z];
    const crownIds = new Set((ed.document.crowns || []).flatMap((k) => [k.part, k.low]).flatMap((id) => ed.document.curves.find((c) => c.id === id)?.anchors || []));
    const a = pickNearest(view.anchors.filter((x) => crownIds.has(x.id)), toScreen, e.clientX, e.clientY, 18) || pickNearest(view.anchors, toScreen, e.clientX, e.clientY, 10);
    const p = a ? ed.document.anchors[a.id].slice() : onHead(e);
    if (!p) return;
    stage.value.setOrbit(false);
    press = { x: e.clientX, y: e.clientY, kind: 'draw', start: p, stroke: [p], anchor: a?.id || null, fork: e.shiftKey }; // Shift: a fork even from a tip (B2)
  } else if (props.tool === 'scissors') {
    const w = wallHit(e);
    if (!w) return;
    stage.value.setOrbit(false);
    press = { x: e.clientX, y: e.clientY, kind: 'scissors', wall: w.wall, stroke: [w.p] };
  } else if (props.tool === 'twist') {
    const tube = (ed.document.tubes || []).find((u) => ed.sel.curves.includes(u.curve));
    if (!tube) { ed.ui.message = 'Select a curve with a profile, then paint twist along it'; return; }
    stage.value.setOrbit(false);
    press = { x: e.clientX, y: e.clientY, kind: 'twist', tube: tube.id };
    dabTwist(e, press);
  } else if (props.tool === 'guide') {
    stage.value.setOrbit(false);
    press = { x: e.clientX, y: e.clientY, kind: 'guide', from: [e.clientX, e.clientY], to: [e.clientX, e.clientY] };
  } else if (props.tool === 'roots') {
    if (!props.roots || !onHeadOnly(e)) return; // off the head: the view turns
    stage.value.setOrbit(false);
    press = { x: e.clientX, y: e.clientY, kind: 'roots', erase: !!props.roots.erase || e.metaKey || e.ctrlKey };
    paintRoots(e, press);
  } else if ((props.tool === 'select' || props.tool === 'move') && props.outline && outlinePress(e)) {
    // a scalp cover's hairline points (H2-28) come first
  } else if ((props.tool === 'select' || props.tool === 'move') && ed.ui.lattice && cagePress(e)) {
    // the lattice's points (H2-21) come before the anchors under them
  } else if ((props.tool === 'select' || props.tool === 'move') && accessoryAt(e)) {
    // an accessory: picked, and dragged slides it over the hair under the pointer
    const id = accessoryAt(e);
    if (!ed.sel.accessories.includes(id) || !e.shiftKey) ed.select('accessory', id, { add: e.shiftKey && !ed.sel.accessories.includes(id) });
    stage.value.setOrbit(false);
    press = { x: e.clientX, y: e.clientY, kind: 'accessory', id, moved: false };
  } else if (props.tool === 'select' || props.tool === 'move') {
    const a = pickNearest(view.anchors, toScreen, e.clientX, e.clientY, 10);
    if (a && props.tool === 'select') {
      stage.value.setOrbit(false);
      if (!ed.sel.anchors.includes(a.id)) ed.select('anchor', a.id, { add: e.shiftKey });
      const ids = ed.movingAnchors();
      press = { x: e.clientX, y: e.clientY, kind: 'drag', anchor: a.id, from: ed.document.anchors[a.id].slice(), ids, ...dragsWith(ids), moved: false };
      render();
      return;
    }
    press = { x: e.clientX, y: e.clientY, kind: 'pick', shift: e.shiftKey };
  }
  e.target.setPointerCapture?.(e.pointerId);
}

function onMove(e) {
  if (!stage.value || !view) return;
  emit('cursor', { x: e.clientX, y: e.clientY });
  if (!press) {
    if (props.tool === 'roots' && props.roots) { paintRoots(e, null); return; }
    if (props.tool === 'draw' && ed.ui.drawing) {
      const c = ed.document.curves.find((x) => x.id === ed.ui.drawing);
      const last = c && ed.document.anchors[c.anchors[c.anchors.length - 1]];
      view.setGhost(last, last ? onHead(e, last) : null);
    }
    return;
  }
  if (press.kind === 'head') { stage.value.setHeadTurn((e.clientX - press.x) / 250, (e.clientY - press.y) / 250); return; }
  if (press.kind === 'sculpt') { brushTool.drag(e); return; }
  if (press.kind === 'lockBrush') { lockBrushDab(e, press.st); return; }
  if (press.kind === 'cage') { cageDrag(e, press); return; }
  if (press.kind === 'accessory') {
    if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 3) return;
    const s = surfaceHit(e);
    if (s) { press.moved = true; press.hair = s.hair; ed.placeAccessory(press.id, s.p, s.n); }
    return;
  }
  if (press.kind === 'erase') { eraseAt(e); return; }
  if (press.kind === 'roots') { paintRoots(e, press); return; }
  if (press.kind === 'outline') { outlineDrag(e, press); return; }
  if (press.kind === 'sketch') {
    if (Math.hypot(e.clientX - press.last[0], e.clientY - press.last[1]) < SKETCH.stepPx || press.pts.length >= SKETCH.most) return;
    const p = sketchPoint(e, press.plane);
    if (!p) return;
    press.pts.push(p); press.last = [e.clientX, e.clientY];
    sketches.setLive(press.pts, props.sketch);
    return;
  }
  if (press.kind === 'scissors') {
    const w = wallHit(e, press.wall);
    const last = press.stroke[press.stroke.length - 1];
    if (w && Math.hypot(w.p[0] - last[0], w.p[1] - last[1], w.p[2] - last[2]) >= 0.003) { press.stroke.push(w.p); view.setStroke(press.stroke); }
    return;
  }
  if (press.kind === 'twist') { dabTwist(e, press); return; }
  if (press.kind === 'guide') {
    press.to = [e.clientX, e.clientY];
    const a = onHead({ clientX: press.from[0], clientY: press.from[1] }), b = onHead(e, a);
    view.setStroke(a && b ? [a, b] : null);
    return;
  }
  if (press.kind === 'draw' || press.kind === 'stroke') {
    if (press.kind === 'draw' && Math.hypot(e.clientX - press.x, e.clientY - press.y) > FREEHAND_PX && !ed.ui.drawing) press.kind = 'stroke';
    if (press.kind !== 'stroke') return;
    const p = onHead(e, press.stroke[press.stroke.length - 1]);
    const last = press.stroke[press.stroke.length - 1];
    if (p && Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) >= 0.003) { press.stroke.push(p); view.setStroke(press.stroke); }
  } else if (press.kind === 'drag') {
    const p = onHead(e, press.from);
    if (!p) return;
    const d = [p[0] - press.from[0], p[1] - press.from[1], p[2] - press.from[2]];
    if (!press.moved && press.weights.length) emit('moving', true); // the reach shown once it moves, not on a click
    press.moved = true;
    ed.setAnchors(movedBy(press, d, (id) => (id === press.anchor ? p : null)));
  }
}

function onUp(e) {
  if (!press) return;
  const pr = press;
  press = null;
  stage.value?.setOrbit(true);
  if (pr.kind === 'head') { stage.value?.setHeadTurn(null); return; }
  if (pr.kind === 'sculpt') { const rec = brushTool.end(); if (rec) { props.guide.edited = true; emit('stroke', rec); } }
  else if (pr.kind === 'draw') {
    // a click going on from the curve being drawn: points between first where the way to it cuts through the body
    const body = bodyNow(), cur = ed.ui.drawing && curveOf(ed.document, ed.ui.drawing);
    const last = cur && ed.document.anchors[cur.anchors[cur.anchors.length - 1]];
    if (body && last) for (const q of between(last, pr.start, body)) ed.drawPoint(q);
    ed.drawPoint(pr.start, { anchor: pr.anchor, fork: pr.fork });
  }
  else if (pr.kind === 'stroke') {
    view.setStroke(null);
    // the stroke as drawn kept outside first: its points are, but where it jumps from the body to the plane behind, an
    // anchor fitted on the jump lands inside (seen on Spec's shoulder); then the fitted curve itself
    const body = bodyNow();
    const kept = body ? outsidePath(pr.stroke, body) : pr.stroke;
    ed.addStroke(outsideCurve(strokeAnchors(kept, 0.025, resample), body), { start: pr.anchor, fork: pr.fork });
  }
  else if (pr.kind === 'drag') { if (pr.moved) ed.commitMove(pr.ids.length, pr.weights.length); emit('moving', false); }
  else if (pr.kind === 'lockBrush') ed.commitBrush(pr.st.kind);
  else if (pr.kind === 'cage') { if (pr.moved) ed.commitLattice(pr.picked.length); }
  else if (pr.kind === 'accessory') { if (pr.moved) ed.commitAccessory(`Move ${ed.document.accessories?.find((a) => a.id === pr.id)?.name || 'accessory'}`, { id: pr.id, hair: !!pr.hair }); }
  else if (pr.kind === 'sketch') { sketches?.setLive(null); if (pr.pts.length >= 2) emit('sketch', { type: 'add', points: pr.pts, side: pr.side }); }
  else if (pr.kind === 'erase') emit('sketch', { type: 'end' });
  else if (pr.kind === 'roots') ed.commitRoots(!pr.erase);
  else if (pr.kind === 'outline') { if (pr.moved) ed.commitProps('Move a hairline point'); decorate(); }
  else if (pr.kind === 'twist') ed.commitProps('Paint twist');
  else if (pr.kind === 'guide') { view.setStroke(null); ed.addGuide(guideHits(pr.from, pr.to)); }
  else if (pr.kind === 'scissors') { view.setStroke(null); ed.cutWallAlong(pr.wall, strokeAnchors(pr.stroke, 0.025, resample)); }
  else if (pr.kind === 'pick' && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) < 4) { if (!pr.shift) ed.pickLattice(null); pick(e, pr.shift); }
  else if (pr.kind === 'cards' && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) < 4) pickCard(e, pr.shift);
}

function onDouble() { if (props.tool === 'draw') { ed.finishDrawing(); view?.setGhost(null); } }

function guideHits(a, b) {
  const hits = [];
  const cross = (p, q) => {
    const r = [b[0] - a[0], b[1] - a[1]], s = [q[0] - p[0], q[1] - p[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-9) return null;
    const w = [p[0] - a[0], p[1] - a[1]], u = (w[0] * s[1] - w[1] * s[0]) / den, v = (w[0] * r[1] - w[1] * r[0]) / den;
    return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? [u, v] : null;
  };
  for (const [id, pts] of view.samples) {
    const scr = pts.map(toScreen);
    let best = null;
    const lens = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
    const L = lens[lens.length - 1] || 1;
    for (let i = 0; i < scr.length - 1; i++) {
      const c = cross(scr[i], scr[i + 1]);
      if (c && (!best || c[0] < best.u)) best = { u: c[0], t: (lens[i] + (lens[i + 1] - lens[i]) * c[1]) / L };
    }
    if (best) hits.push({ curve: id, t: best.t, u: best.u });
  }
  return hits.sort((x, y) => x.u - y.u).map(({ curve, t }) => ({ curve, t }));
}

// Mesh mode: the converted hair under the pointer, unless the head is in front of it → true when the click was decided
function meshPick(e, add) {
  const objs = view.hairObjects;
  if (!objs.length) return false;
  const ray = rayAt(e);
  const hit = ray.intersectObjects(objs, false)[0];
  const body = [];
  stage.value.model?.scene.traverse((m) => { if (m.isMesh && m.visible && !m.userData.overlay) body.push(m); });
  const front = ray.intersectObjects(body, false)[0];
  if (!hit || (front && front.distance < hit.distance)) {
    if (!hit && !front) return false; // nothing there: the curves may still be picked
    if (!add) { ed.clearSelection(); ed.sel.group = null; emit('picked', null); } // the head (or the body) in front
    return true;
  }
  const g = view.meshes[hit.object.userData.meshIndex];
  const fi = hit.object.userData.triFace[hit.faceIndex];
  const s = selectionOfSource(g.group, g.src?.[fi]);
  if (s.kind === 'group') ed.selectGroup(s.id);
  else ed.select(s.kind, s.id, { add });
  emit('picked', s);
  return true;
}

// a card of the generated hair under the pointer (B15), unless the head or the body is in front of it
function pickCard(e, add) {
  const g = props.guide;
  if (!g) return;
  const ray = rayAt(e);
  const hit = ray.intersectObjects(g.meshes.filter((m) => m.visible), false)[0];
  const body = [];
  stage.value.model?.scene.traverse((m) => { if (m.isMesh && m.visible && !m.userData.overlay) body.push(m); });
  const front = ray.intersectObjects(body, false)[0];
  if (!hit || (front && front.distance < hit.distance)) { if (!add) g.clearCards(); }
  else g.pickCard(hit, add);
  emit('cards', g.cardsPicked);
}

function pick(e, add) {
  if (props.mode === 'mesh' && meshPick(e, add)) return;
  const items = [];
  for (const [id, pts] of view.samples) for (const p of pts) items.push({ id, p });
  const g = pickNearest(view.guides.flatMap((x) => x.pts.map((p) => ({ id: x.id, p }))), toScreen, e.clientX, e.clientY, 8);
  if (g) return ed.select('guide', g.id, { add });
  const c = pickNearest(items, toScreen, e.clientX, e.clientY, 8);
  if (c) return ed.select('curve', c.id, { add });
  const w = wallAt(e);
  if (w) return ed.select('wall', w, { add });
  // a lock turned into a mesh (H2-29)
  const mi = rayAt(e).intersectObjects(overlay.root.children.filter((o) => o.userData.meshItem), false)[0]?.object.userData.meshItem;
  if (mi) return ed.select('mesh', mi, { add });
  if (!add) { ed.clearSelection(); ed.sel.group = null; }
}
function rayAt(e) {
  const r = host.value.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), stage.value.camera);
  return ray;
}
function wallHit(e, only = null) {
  const meshes = overlay.root.children.filter((o) => o.userData.wall && (!only || o.userData.wall === only));
  const hit = rayAt(e).intersectObjects(meshes, false)[0];
  return hit ? { wall: hit.object.userData.wall, p: toHead(hit.point) } : null;
}
function wallAt(e) {
  const meshes = overlay.root.children.filter((o) => o.userData.wall);
  return rayAt(e).intersectObjects(meshes, false)[0]?.object.userData.wall ?? null;
}

// a ray at the head, in head space: the first point it hits on the head, or null
function headRay(origin, dir) {
  const o = toWorld(origin), d = toWorld([origin[0] + dir[0], origin[1] + dir[1], origin[2] + dir[2]]).sub(o).normalize();
  const ray = new THREE.Raycaster(o, d);
  const meshes = [];
  stage.value.model.scene.traverse((m) => { if (m.isMesh && m.visible && !m.userData.overlay) meshes.push(m); });
  const hit = ray.intersectObjects(meshes, false)[0];
  return hit ? toHead(hit.point) : null;
}

// V1's crownFit on the head: its top, its width at the connector's height, the back of the head there
function fitCrown() {
  const T = CROWN_TEMPLATE, big = 1, R = head.scale * 0.06, c = head.center;
  let top = null;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    const h = headRay([c[0] + (i * R) / 3, 0.6, c[2] + (j * R) / 3], [0, -1, 0]);
    if (h && (!top || h[1] > top[1])) top = h;
  }
  if (!top) return null;
  let s = 0.0125, cx = top[0], y = top[1];
  for (let it = 0; it < 4; it++) {
    y = top[1] - T.depth * s;
    const l = headRay([top[0] - big, y, top[2]], [1, 0, 0]), r = headRay([top[0] + big, y, top[2]], [-1, 0, 0]);
    if (!l || !r || !(r[0] - l[0] > 1e-6)) break;
    s = (r[0] - l[0]) / T.width; cx = (l[0] + r[0]) / 2;
  }
  const bk = headRay([cx, y, -big], [0, 0, 1]);
  const placed = placeCrown({ scale: s, back: [cx, y, bk ? bk[2] : top[2] - 6 * s] });
  const all = [...placed.part, ...placed.rad.flat()];
  const lo = all.reduce((m, p) => [Math.min(m[0], p[0]), Math.min(m[1], p[1]), Math.min(m[2], p[2])], [Infinity, Infinity, Infinity]);
  const hi = all.reduce((m, p) => [Math.max(m[0], p[0]), Math.max(m[1], p[1]), Math.max(m[2], p[2])], [-Infinity, -Infinity, -Infinity]);
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const C0 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2 - size * 0.6, (lo[2] + hi[2]) / 2];
  const out = (p) => {
    const d = [p[0] - C0[0], p[1] - C0[1], p[2] - C0[2]], L = Math.hypot(...d);
    const far = [C0[0] + d[0] * 3, C0[1] + d[1] * 3, C0[2] + d[2] * 3];
    const h = headRay(far, [-d[0], -d[1], -d[2]]);
    if (!h) return p;
    const hd = Math.hypot(h[0] - C0[0], h[1] - C0[1], h[2] - C0[2]);
    if (hd < L) return p;
    const k = (hd + lift()) / L;
    return [C0[0] + d[0] * k, C0[1] + d[1] * k, C0[2] + d[2] * k];
  };
  return { part: placed.part.map(out), rad: placed.rad.map((r) => r.map(out)), scale: s };
}

// ---- a move's neighbours (B13) ----
// at the press: the anchors that move fully (`ids`), those dragged with them and their weights (none with proportional
// editing off), where all of them were, the mirror planes' anchors and the head's surface to keep them off
function dragsWith(ids) {
  const d = ed.document, pr = props.proportional;
  const weights = pr?.on ? proportionalWeights(d, ids, pr) : [];
  const start = new Map([...ids, ...weights.map(([id]) => id)].map((id) => [id, d.anchors[id].slice()]));
  return { weights, start, plane: weights.length ? onMirrorPlane(d) : new Set(), head: weights.length ? headSurfaceNow() : null };
}
// the positions for a move by `delta` (head space): the moving anchors by all of it (or where `at(id)` puts one), the
// rest by their weight, kept off the head but never pushed out past where they were at the press
function movedBy(m, delta, at = () => null) {
  const full = m.ids.map((id) => { const q = m.start.get(id); return [id, at(id) || [q[0] + delta[0], q[1] + delta[1], q[2] + delta[2]]]; });
  if (!m.weights.length) return full;
  return [...full, ...keepOff(proportionalMove(m.start, m.weights, delta, m.plane), m.head, undefined, (id) => m.start.get(id))];
}

// ---- the move gizmo ----
let gizmo = null;
function placeGizmo() {
  const ids = ed.movingAnchors();
  if (!ids.length) { stage.value.setHandles(null); gizmo = null; return; }
  if (gizmo?.dragging) return;
  const c = ids.reduce((s, id) => s.add(toWorld(ed.document.anchors[id])), new THREE.Vector3()).divideScalar(ids.length);
  gizmo = { centre: c, ids };
  stage.value.setHandles({
    centre: c.toArray(), place: { move: [0, 0, 0], turn: [0, 0, 0], size: 1 }, mode: 'move',
    onChange: (place) => {
      if (!gizmo.dragging) { gizmo = { ...gizmo, dragging: true, ...dragsWith(ids), ids }; if (gizmo.weights.length) emit('moving', true); }
      // the handles' move, in head space (the head bone's frame: the same for every anchor)
      const m = new THREE.Vector3(...place.move), a = toHead(c), b = toHead(c.clone().add(m));
      ed.setAnchors(movedBy(gizmo, [b[0] - a[0], b[1] - a[1], b[2] - a[2]]));
    },
    onCommit: () => { if (gizmo?.dragging) { gizmo.dragging = false; ed.commitMove(gizmo.ids.length, gizmo.weights.length); emit('moving', false); placeGizmo(); } },
  });
}

// ---- the Place tool: handles on the generated hair (move, turn or size it about the head bone) ----
let placing = false;
function placeGuide() {
  if (props.tool !== 'place' || !props.guide || !props.placement) { if (props.tool === 'place') stage.value?.setHandles(null); return; }
  if (placing) return;
  const p = props.placement;
  stage.value.setHandles({
    centre: p.pivot, place: { move: p.t, turn: p.r, size: p.s }, mode: props.placeMode,
    onChange: (pl) => { placing = true; emit('place', pl); },
    onCommit: (pl) => { placing = false; emit('place', pl); },
  });
}
watch(() => [props.placement, props.placeMode, props.guide], () => placeGuide(), { deep: true });

watch(() => props.tool, (t, old) => {
  if (old === 'draw' && ed.ui.drawing) ed.finishDrawing();
  view?.setGhost(null);
  if (t === 'move') placeGizmo(); else if (t === 'place') { gizmo = null; placeGuide(); } else { stage.value?.setHandles(null); gizmo = null; }
  if (t === 'draw' || old === 'draw' || t === 'roots' || old === 'roots') render();
  if (old === 'roots') view?.setRing(null);
});
watch(() => [props.outline, props.roots?.shown], () => decorate(), { deep: true });
watch(() => [ed.ui.revision, ed.sel.curves, ed.sel.walls, ed.sel.anchors, ed.sel.guides, ed.sel.meshes, ed.sel.accessories, props.showWalls, props.mode], render, { deep: true });
watch(() => props.headLook, (v) => stage.value?.setHeadLook(v));
watch(() => ed.ui.lattice, (c) => view?.setCage(c), { deep: true });
const lightDir = (l) => (l?.fixed ? fixedLightDirection(l) : null);
watch(() => props.previewLight, (l) => stage.value?.setPreviewLight(lightDir(l)), { deep: true });
watch(() => [props.hover, ed.sel.group], lightNow, { deep: true });
watch(() => props.guide, (g, old) => {
  if (old && old !== g) stage.value?.removeGuide(old.object);
  if (g && stage.value) stage.value.addGuide(g.object);
});

// inside VRMX Studio's shell, only while the hair designer is in front
const shell = inject('vrmx-studio-shell', null);
function onKey(e) {
  if (shell?.active && shell.active.value !== 'hair') return;
  if (e.target?.closest?.('input, textarea, select')) return;
  if (ed.ui.placing && e.key === 'Escape') { ed.ui.placing = null; e.preventDefault(); return; } // not putting it on after all
  if (ed.ui.lattice && e.key === 'Escape') { ed.endLattice(); e.preventDefault(); return; } // done with the lattice
  if (props.tool === 'draw' && (e.key === 'Enter' || e.key === 'Escape')) { ed.finishDrawing(); view?.setGhost(null); e.preventDefault(); }
}

// the head's size and middle in head-bone space, from the meshes' vertices around and above the head bone
function measureHead(root, bone) {
  bone.updateWorldMatrix(true, false);
  root.updateWorldMatrix(true, true);
  const inv = bone.matrixWorld.clone().invert(), v = new THREE.Vector3(), pts = [];
  root.traverse((o) => {
    if (!o.isMesh || o.userData.overlay) return;
    const n = o.geometry.attributes.position.count;
    const step = n > 20000 ? 4 : 1;
    for (let i = 0; i < n; i += step) {
      o.getVertexPosition(i, v);
      v.applyMatrix4(o.matrixWorld).applyMatrix4(inv);
      if (v.y > -0.02 && v.y < 0.35 && Math.hypot(v.x, v.z) < 0.2) pts.push([v.x, v.y, v.z]);
    }
  });
  // and its box, for Fit to head (the same region Spec's reference box was measured in)
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; }
  return { ...headFrame(pts), box: pts.length ? { min, max } : null };
}

/** Put a head on the stage: a VRM's bytes, or null for the clay head. */
async function setHead(bytes) {
  const s = stage.value;
  view?.dispose(); sketches?.dispose(); overlay?.dispose(); refs?.dispose();
  let loaded;
  if (bytes) {
    loaded = await s.load(bytes);
    if (!s.headBone) { loaded = s.useClayHead(); loaded.note = 'That model has no head bone: the clay head is shown instead'; }
  } else loaded = s.useClayHead();
  headBone = s.headBone;
  head = measureHead(s.model.scene, headBone);
  overlay = await createOverlay(s.renderer, headBone);
  view = createHairView(overlay, { accent: props.accent, head });
  rootsShown = null; // a new view: the root area's dots made again
  refs = createReferences(s);
  refs.attach();
  sketches = createSketchLayer(overlay, s);
  showSketches();
  overlay.setSize(host.value.clientWidth, host.value.clientHeight);
  render();
  view.setCage(ed.ui.lattice);
  return loaded;
}

let thumbQueue = Promise.resolve();
// the item's picture, with the drawing lines, the generated hair and the reference pictures set aside (thumbnail, below)
async function takeThumbnail(bytes, o, how = 'thumbnail') {
  const lines = overlay?.root.visible, guides = stage.value.guides.visible, pictures = refs?.group.visible;
  if (overlay) overlay.root.visible = false;
  stage.value.guides.visible = false;
  if (refs) refs.group.visible = false; // the reference pictures stay out of the item's picture
  try { return await stage.value[how](bytes, o); } finally {
    if (overlay) overlay.root.visible = lines;
    if (stage.value) stage.value.guides.visible = guides;
    if (refs) refs.group.visible = pictures;
    render();
  }
}
defineExpose({
  get stage() { return stage.value; }, get overlay() { return overlay; }, get view() { return view; }, get references() { return refs; },
  toScreen: (p) => toScreen(p), get head() { return head; }, fitCrown: () => fitCrown(), headRay: (o, d) => headRay(o, d),
  restoreStroke: (rec) => { const r = brushTool.restore(rec); props.guide?.clearCards(); emit('cards', 0); return r; },
  setHead: async (bytes) => { const r = await setHead(bytes); emit('ready', { backend: stage.value.backend, title: r.title, version: r.version, head, clay: stage.value.isClay, note: r.note }); return r; },
  /** The head bone's world matrix (column-major) and its position. */
  headWorld: () => { const b = stage.value?.headBone; if (!b) return null; b.updateWorldMatrix(true, false); return { matrix: b.matrixWorld.toArray(), position: new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).toArray() }; },
  viewFrom: (side) => stage.value?.view(side),
  /** Try on: the hair item worn on the head; the editor's lines and the guides hidden meanwhile. */
  tryOn: async (bytes, o = {}) => {
    const r = await stage.value.tryOn(bytes, o);
    tryingOn = true;
    onlyAccessories();
    stage.value.guides.visible = false;
    stage.value.setHandles(null);
    return r;
  },
  endTryOn: () => {
    stage.value?.endTryOn();
    tryingOn = false;
    if (overlay) for (const o of overlay.root.children) o.visible = true;
    if (stage.value) { stage.value.guides.visible = true; stage.value.setFraming('hair'); }
    render();
  },
  /** The hair item's picture for closet lists: worn at rest, from the front, square (stage.thumbnail). → PNG bytes.
   *  One at a time (the Preset Library draws several, B14): each sets the camera and what is shown aside and puts them
   *  back, so a second begun meanwhile would put back the first one's changes. */
  thumbnail: (bytes, o = {}) => {
    const run = thumbQueue.then(() => takeThumbnail(bytes, o));
    thumbQueue = run.catch(() => {});
    return run;
  },
  /** The same from several places, for an agent (stage.shots). */
  shots: (bytes, o) => {
    const run = thumbQueue.then(() => takeThumbnail(bytes, o, 'shots'));
    thumbQueue = run.catch(() => {});
    return run;
  },
  /** Mesh mode with the item's look (B21): the item shown still on the head in place of the flat meshes, which stay for
   *  picking; the last look stays until this one is ready. → true when shown */
  showLook: async (bytes, o = {}) => { const shown = await stage.value?.showLook(bytes, o); if (shown) view?.setLook(true); return !!shown; },
  endLook: () => { stage.value?.endLook(); view?.setLook(false); },
  playMotion: (kind) => stage.value?.playMotion(kind),
  resetSprings: () => stage.value?.resetSprings(),
  setSprings: (s) => stage.value?.setSprings(s),
  shake: () => stage.value?.shake(),
  showColliders: (on) => stage.value?.showColliders(on),
  headField: (o) => stage.value?.headField({ centre: head?.center, ...o }),
  /** The head's shape for a scalp cover (core/scalp.js): the head field, resampled small, its centre in head-bone space. */
  scalpField: () => { const c = head?.center; const f = c && stage.value?.headField({ centre: c }); return f ? scalpField(f, c) : null; },
  /** The body a curtain is kept outside of (B18): the stage's posed body, as drawing's (B1); null when keeping out is off. */
  traceSketches: (strokes) => traceSketches(strokes),
  /** Whether a stroke shows from the view as it is now. */
  sketchShows: (s) => !!sketches?.shows(s),
  /** The side the view looks from (sketch.js's sides). */
  sketchSide: () => (sketches ? sideOfView(sketches.viewerDir()) : 'front'),
  curtainBody: () => (props.keepOut && stage.value?.bodyHits ? { hits: (a, b) => stage.value.bodyHits(a, b) } : null),
});

onMounted(async () => {
  window.addEventListener('keydown', onKey);
  if (!hasWebGL()) { failed.value = 'This browser cannot draw 3D (no WebGPU or WebGL).'; status.value = ''; emit('failed', failed.value); return; }
  try {
    const s = await createStage(host.value, { onFrame: () => { refs?.tick(); sketches?.tick(); }, onLost: (m) => { failed.value = m; emit('failed', m); } });
    stage.value = s;
    s.setHeadLook(props.headLook);
    s.setPreviewLight(lightDir(props.previewLight));
    brushTool = createBrush(s);
    if (props.guide) s.addGuide(props.guide.object);
    let bytes = null, note = '';
    try {
      const res = await fetch('/models/spec.vrm');
      const type = res.headers.get('content-type') || '';
      if (res.ok && !type.includes('text/html')) bytes = await res.arrayBuffer();
      if (bytes && bytes.byteLength < 1000) bytes = null;
    } catch { /* no Spec */ }
    if (!bytes) note = 'Spec isn\'t in this build: drawing on the clay head. File › Import head brings in Spec or any VRM.';
    const loaded = await setHead(bytes);
    // the head sits in the middle of the space between the side panels (their widths are the frame's CSS variables)
    const fit = () => {
      overlay?.setSize(host.value.clientWidth, host.value.clientHeight);
      const css = getComputedStyle(host.value);
      const l = parseFloat(css.getPropertyValue('--hs-left')) || 0, r = parseFloat(css.getPropertyValue('--hs-right')) || 0;
      s.setShift((r - l) / 2);
    };
    fit();
    ro = new ResizeObserver(fit);
    ro.observe(host.value);
    status.value = '';
    emit('ready', { backend: s.backend, lines: overlay.kind, title: loaded.title, version: loaded.version, head, clay: s.isClay, note: loaded.note || note });
  } catch (e) {
    failed.value = String(e?.message || e);
    status.value = '';
    emit('failed', failed.value);
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  ro?.disconnect();
  view?.dispose();
  sketches?.dispose();
  overlay?.dispose();
  refs?.dispose();
  stage.value?.dispose();
});
</script>

<template>
  <section id="viewport" :class="['stage', 'hs-stage', { drawing: tool === 'draw' || tool === 'sketch', sculpting: tool === 'sculpt' }]" aria-label="Viewport">
    <slot />
    <div ref="host" class="stage-canvas" @pointerdown.capture="onDownCapture" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp" @dblclick="onDouble" @contextmenu.prevent></div>
    <div v-if="status" class="stage-message caption" role="status">{{ status }}</div>
    <!-- seen only when the start takes long, as the very first one does (studio.css) -->
    <div v-if="status" class="stage-message late" role="status"><i class="hs-spin" aria-hidden="true"></i>Getting ready. This takes a few seconds the first time.</div>
    <div v-if="failed" class="stage-message warn" role="alert">{{ failed }}</div>
  </section>
</template>
