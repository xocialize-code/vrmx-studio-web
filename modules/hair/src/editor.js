// The editor's state and actions: the document, the selection, the curve being drawn, undo, save and open.
// Plain functions over a reactive object, so the panels and the viewport read the same thing and the tests can drive it
// without a GPU.
import { reactive, shallowRef, triggerRef } from 'vue';
import { SPLIT_DEFAULTS } from './core/ribbon.js';
import { newDocument, newId, addCurve, addCurveFrom, appendAnchor, appendExisting, addWall, removeItems, moveAnchor, addGroup, getCurve, getWall, getGroup, getGuide, getCrown, getScalp, addScalp, parseDocument, serializeDocument, fillDefaults, weldAnchors, addGuide, splitCurve, splitWall, bakeMirror, addCrown, addTube, addTwist, getTube, tubeOfCurve, addCurl, addWave, blockOutDocument, addRibbon, getRibbon, ribbonOfCurve, followEnds, convertRibbon, addAnchor, curveEndingAt, validateDocument, loopProblem } from './core/document.js';
import { zipAt, zipParts } from './core/zip.js';
import { makeCurtain, CURTAIN_DEFAULTS } from './core/curtain.js';
import { makeSheet, SHEET } from './core/sheet.js';
import { LIBRARY, getAccessory, accessoryFrom, clampAccessory, frameOnSurface } from './core/accessory.js';
import { attachAccessory, detachAccessory, syncAccessories, rebaseAccessories } from './core/accessoryFollow.js';
import { headSurface, outlineOf } from './core/scalp.js';
import { newRootArea, paintArea, areaFromHairline, mirroredArea, rootsOutside, areaSize } from './core/roots.js';
import { sampleCurves } from './core/wall.js';
import { insertProfilePoint, removeProfilePoint, paintMask, profilesOf, MASK_N, makeDrill, DRILL_DEFAULTS, TWIST_MAX, isDrillTwist } from './core/tube.js';
import { polylineLength } from './core/curve.js';
import { wallMiddle, pointAt, shareAt } from './core/convert.js';
import { createHistory } from './core/history.js';
import { tubesOn, setTips, setGroupTips } from './core/tips.js';
import { suggestCut } from './core/straightCut.js';
import { setSegments } from './core/segments.js';
import { addWaves, setWaves, removeWaves } from './core/waves.js';
import { lengthPlan, lengthenMoves, LENGTH_DEFAULTS } from './core/length.js';
import { makeBraid, setBraid } from './core/braid.js';
import { setAlong } from './core/along.js';
import { LATTICE, fitLattice, restPoints, latticeCoords, latticePoint } from './core/lattice.js';
import { LOOK_DEFAULTS } from './core/look.js';
import { extractElement, insertElement } from './core/element.js';
import { setBones } from './core/bones.js';
import { makeMesh, backToLock, getMesh, setMeshVertices } from './core/meshItem.js';

export const AUTOSAVE_KEY = 'vrmxa-hair-editor:document';
const CURL_R_MAX = 0.06, CURL_D_MAX = 8; // the curl sliders' reach (document.js checks radii to 0.5 m, turns a quarter to 8)
/** Which way a curl winds: 1 or −1, from its first place that turns (a place may be 0). */
export const curlWay = (c) => Math.sign(c.d.find((v) => v !== 0) || 1);
const SAME_SPOT = 0.003; // metres
const REST = 5000; // ms: something held this long without moving isn't being dragged any more

export function createEditor({ storage = globalThis.localStorage, autosave = true, key = AUTOSAVE_KEY } = {}) {
  // key: where the document is kept between visits (the studio keeps one per character)
  const restored = restore(storage, key);
  const doc = shallowRef(restored || newDocument());
  const history = createHistory(doc.value);
  const sel = reactive({ curves: [], walls: [], anchors: [], guides: [], meshes: [], accessories: [], group: null });
  // lock: drawing makes flat locks (V1's Lock mode), lockWidth their width (m, both sides), view the camera's direction
  // in head space (the viewport keeps it), ribEnds the two anchors a flat lock being drawn starts between; placing: the
  // library entry a click in the view puts on the hair (H2-14), or null
  const ui = reactive({ drawing: null, extending: null, undoName: null, redoName: null, message: '', revision: 0, lock: false, lockWidth: 0.012, view: [0, 0, 1], ribEnds: null, layer: 'mid', curtain: { ...CURTAIN_DEFAULTS }, placing: null });

  let touched = -Infinity; // when the document changed last
  function changed() {
    touched = performance.now();
    checkLattice();
    triggerRef(doc);
    ui.revision++;
    ui.undoName = history.undoName;
    ui.redoName = history.redoName;
  }
  function save() {
    if (!autosave || !storage) return;
    // a curve still being drawn may have one anchor, which the validator refuses: it is left out of the saved copy
    const d = ui.drawing ? { ...doc.value, curves: doc.value.curves.filter((c) => c.anchors.length >= 2) } : doc.value;
    try { storage.setItem(key, serializeDocument(d)); } catch {
      // full (a hairstyle of many meshes, H2-29) or blocked: the older copy goes, so a reload can't bring it back; the
      // project kept in IndexedDB (App.vue) has the document, and the file save still works
      try { storage.removeItem(key); } catch { /* */ }
    }
  }
  /** Record the current document as one undo step. */
  function commit(name) {
    // accessories on locks (H2-14) settled where their locks now carry them, so a lock deleted leaves them as last seen
    if (doc.value.accessories?.some((a) => a.on)) syncAccessories(doc.value, sampleCurves(doc.value));
    if (history.commit(doc.value, name)) { save(); ui.message = ''; } // a step done: an old warning no longer applies
    changed();
  }
  function prune() {
    const d = doc.value;
    sel.curves = sel.curves.filter((id) => getCurve(d, id));
    sel.walls = sel.walls.filter((id) => getWall(d, id));
    sel.anchors = sel.anchors.filter((id) => d.anchors[id]);
    sel.guides = sel.guides.filter((id) => getGuide(d, id));
    sel.meshes = sel.meshes.filter((id) => getMesh(d, id));
    sel.accessories = sel.accessories.filter((id) => getAccessory(d, id));
    if (sel.group && !getGroup(d, sel.group)) sel.group = null;
    if (ui.drawing && !getCurve(d, ui.drawing)) { ui.drawing = null; stopExtending(); }
  }
  function clearSelection() { sel.curves = []; sel.walls = []; sel.anchors = []; sel.guides = []; sel.meshes = []; sel.accessories = []; }
  // a curve being carried on from its tip (B2): its id, how many anchors it had and its line before, or null
  // (ui.extending: its id, so the outliner keeps listing it while it grows)
  let extending = null;
  function startExtending(c) {
    extending = { id: c.id, n: c.anchors.length, before: sampleCurves(doc.value).get(c.id) };
    ui.extending = c.id;
    clearSelection();
    sel.curves = [c.id];
  }
  function stopExtending() { extending = null; ui.extending = null; }
  // a lock just drawn whose root lies outside the painted root area (H2-28): said, not refused
  function warnRoot(c) {
    const d = doc.value;
    if (c && rootsOutside(d).includes(c.id)) ui.message = `${c.name} roots outside the root area (Paint Roots shows it); Curves › Select Locks Rooted Outside finds such locks`;
  }

  // ---- the lattice (H2-21, core/lattice.js): a cage round the selected locks' anchors, kept out of the document ----
  // ui.lattice: { counts, ctrl, picked, holdRoots, anchors } for the viewport and its bar, or null. The session: the
  // box, every anchor in it with where it lies, those held, and where the cage last put each anchor; an anchor found
  // elsewhere (Undo, a delete, another tool) refits a rest cage round where they are now, which changes nothing.
  let lattice = null;
  function latticeHeld(d, ids, holdRoots) {
    const mine = new Set(ids), crown = new Set((d.crowns || []).flatMap((k) => [k.part, k.low]));
    const held = new Set();
    for (const c of d.curves) {
      if (crown.has(c.id)) c.anchors.forEach((a) => held.add(a)); // a crown's curves stay
      else if (!c.anchors.every((a) => mine.has(a))) c.anchors.forEach((a) => { if (mine.has(a)) held.add(a); }); // shared with a lock outside
      else if (holdRoots) held.add(c.anchors[0]);
    }
    return held;
  }
  // axes: a hair sheet's frame (core/sheet.js): the cage lies along it, one point deep, and keeps it when made again
  function fitLatticeHere(ids, counts, holdRoots, picked = [], axes = null) {
    const d = doc.value, live = ids.filter((id) => d.anchors[id]);
    if (!live.length) { lattice = null; ui.lattice = null; return false; }
    const lat = fitLattice(live.map((id) => d.anchors[id]), counts, axes);
    // each anchor moves by how far the cage moves its place from where the rest cage puts it, so at rest it is exactly
    // where it was (the blend itself gives it back only to rounding)
    const ctrl = restPoints(lat), uvw = new Map(live.map((id) => [id, latticeCoords(lat, d.anchors[id])]));
    lattice = { lat, ids: live, uvw, base: new Map(live.map((id) => [id, d.anchors[id].slice()])), rest: new Map(live.map((id) => [id, latticePoint(lat, ctrl, uvw.get(id))])), held: latticeHeld(d, live, holdRoots), wrote: new Map(live.map((id) => [id, d.anchors[id].slice()])) };
    ui.lattice = { counts: lat.counts.slice(), ctrl, picked: picked.filter((i) => i < ctrl.length), holdRoots, anchors: live.length, sheet: !!axes };
    return true;
  }
  function checkLattice() {
    if (!lattice) return;
    const d = doc.value;
    const stale = lattice.ids.some((id) => { const p = d.anchors[id], q = lattice.wrote.get(id); return !p || Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 1e-12; });
    if (stale) fitLatticeHere(lattice.ids, ui.lattice.counts, ui.lattice.holdRoots, ui.lattice.picked, lattice.lat.axes);
  }
  // Length on many locks (core/length.js): the plan taken at the start of a change, so a slider's live calls all start
  // from the same place; dropped on its undo step, or when its anchors were moved since by anything else
  let lengthing = null;
  function lengthingStill(key) {
    const L = lengthing, d = doc.value;
    if (!L || L.key !== key || L.doc !== d) return false;
    for (const [id, p] of L.set) { const q = d.anchors[id]; if (!q || q[0] !== p[0] || q[1] !== p[1] || q[2] !== p[2]) return false; }
    return true;
  }
  // What marks a place on a curve by a share of its length stays at that place when the curve is made longer: a guide's
  // crossings, moved back to where they crossed, and a profile lock's painted twist, its weights re-spread over the
  // longer lock by length with the new part unpainted. Shapes along the lock (along graphs, curl, wave, tip length)
  // stretch with it, as for a curve made longer by moving its anchors.
  const lengthOf = (P) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); return L; };
  function keepPlaces(id, before) {
    const after = sampleCurves(doc.value).get(id);
    if (!before || !after) return;
    for (const g of doc.value.guides || []) for (const h of g.hits) if (h.curve === id) h.t = shareAt(after, pointAt(before, h.t));
    const tube = tubeOfCurve(doc.value, id), mask = tube?.twist?.mask;
    if (mask?.length === MASK_N && isDrillTwist(tube.twist)) {
      // a drill's even twist (B11) carries on at the same turns a metre to the new tip, up to the twist cap
      const k = lengthOf(after) / (lengthOf(before) || 1);
      tube.twist.deg = Math.sign(tube.twist.deg || 1) * Math.min(Math.abs(tube.twist.deg) * k, TWIST_MAX);
    } else if (mask?.length === MASK_N) {
      const k = lengthOf(after) / (lengthOf(before) || 1);
      tube.twist.mask = Array.from({ length: MASK_N }, (_, i) => {
        const x = (i / (MASK_N - 1)) * k * (MASK_N - 1);
        if (x > MASK_N - 1 + 1e-9) return 0;
        const j = Math.min(MASK_N - 2, Math.floor(x));
        return Math.round((mask[j] + (mask[j + 1] - mask[j]) * (x - j)) * 1000) / 1000;
      });
    }
  }

  const api = {
    doc, sel, ui, history,
    get document() { return doc.value; },
    /** Whether the document it started with came from the browser's kept copy (autosave). */
    startedFromStorage: !!restored,
    /** The group new curves go into: the selected one, else the selected curve's, else the first. */
    targetGroup() {
      const d = doc.value;
      return sel.group || (sel.curves[0] && getCurve(d, sel.curves[0])?.group) || d.groups[0].id;
    },

    // ---- drawing ----
    /** A click on the head while drawing: the first starts a curve, each next one adds an anchor. With `anchor` (an
     *  existing anchor clicked), the curve uses that anchor: it starts from it, or runs into it (a fork, a shared tip).
     *  Started on a curve's tip, it carries that curve on instead (B2), unless `fork`. */
    drawPoint(p, { anchor = null, fork = false } = {}) {
      const d = doc.value;
      const cur = ui.drawing && getCurve(d, ui.drawing);
      if (anchor && d.anchors[anchor]) {
        const on = !cur && !fork && curveEndingAt(d, anchor);
        if (cur) appendExisting(d, cur.id, anchor);
        else if (on) { ui.drawing = on.id; startExtending(on); }
        else {
          stopExtending();
          const c = addCurveFrom(d, anchor, { group: api.targetGroup(), layer: ui.layer });
          ui.drawing = c.id;
          clearSelection();
          sel.curves = [c.id];
        }
        changed();
        return;
      }
      if (cur) {
        // a second click on the same spot (the two clicks of a double click that finishes the curve) adds nothing
        const last = d.anchors[cur.anchors[cur.anchors.length - 1]];
        if (Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) < SAME_SPOT) return;
        appendAnchor(d, ui.drawing, p);
      }
      else if (ui.lock && sel.anchors.length === 2 && sel.anchors.every((a) => d.anchors[a])) {
        // a flat lock from two selected anchors (V1's branch): its root halfway between them, the click its next point
        const [a, b] = sel.anchors;
        const mid = [0, 1, 2].map((q) => (d.anchors[a][q] + d.anchors[b][q]) / 2);
        stopExtending();
        const c = addCurve(d, [mid, p], { group: getCurve(d, d.curves.find((x) => x.anchors.includes(a))?.id)?.group || api.targetGroup(), layer: ui.layer });
        ui.drawing = c.id;
        ui.ribEnds = [a, b];
        clearSelection();
        sel.curves = [c.id];
      }
      else {
        // a curve of one anchor for now: it becomes a curve once a second anchor is placed (finishDrawing checks)
        stopExtending();
        const c = addCurve(d, [p], { group: api.targetGroup(), layer: ui.layer });
        ui.drawing = c.id;
        clearSelection();
        sel.curves = [c.id];
      }
      changed();
    },
    /** Esc, Enter or a double click: the curve being drawn is finished (one anchor alone is dropped). */
    finishDrawing() {
      const id = ui.drawing;
      ui.drawing = null;
      if (!id) return null;
      const c = getCurve(doc.value, id);
      const ends = ui.ribEnds;
      ui.ribEnds = null;
      const ext = extending?.id === id ? extending : null;
      stopExtending();
      if (ext && c) {
        // carried on from its tip: one step if anything was added, its flat lock or profile going on with it
        if (c.anchors.length === ext.n) { changed(); return null; }
        keepPlaces(c.id, ext.before);
        commit(`Extend ${c.name}`);
        return c;
      }
      if (!c || c.anchors.length < 2) { removeItems(doc.value, [id]); prune(); changed(); ui.message = 'A curve needs at least 2 points'; return null; }
      if (ui.lock) { const r = addRibbon(doc.value, c.id, { w: ui.lockWidth / 2, view: ui.view, ends }); commit(`Draw ${r?.name || c.name}`); warnRoot(c); return c; }
      commit(`Draw ${c.name}`);
      warnRoot(c);
      return c;
    },
    /** A freehand stroke, already fitted to anchors: one curve, one step. Begun on a curve's tip, it carries that curve
     *  on (B2), unless `fork`. */
    addStroke(points, { start = null, fork = false } = {}) {
      if (points.length < 2) return null;
      if (ui.drawing) api.finishDrawing();
      const d = doc.value;
      const on = start && !fork && curveEndingAt(d, start);
      if (on) {
        const before = sampleCurves(d).get(on.id);
        for (const p of points.slice(1)) appendAnchor(d, on.id, p);
        keepPlaces(on.id, before);
        clearSelection();
        sel.curves = [on.id];
        commit(`Extend ${on.name}`);
        return on;
      }
      // a stroke begun on an existing anchor starts from it (a fork)
      let c;
      if (start && d.anchors[start]) { c = addCurveFrom(d, start, { group: api.targetGroup(), layer: ui.layer }); for (const p of points.slice(1)) appendAnchor(d, c.id, p); }
      else c = addCurve(d, points, { group: api.targetGroup(), layer: ui.layer });
      clearSelection();
      sel.curves = [c.id];
      if (ui.lock) { const r = addRibbon(d, c.id, { w: ui.lockWidth / 2, view: ui.view }); commit(`Draw ${r?.name || c.name}`); warnRoot(c); return c; }
      commit(`Draw ${c.name}`);
      warnRoot(c);
      return c;
    },

    /** Sketches traced into locks (H2-31): each a list of anchors, made a curve (a flat lock while Draw makes flat
     *  locks, facing `view`), all in one step and selected. → the curves */
    addStrokes(lists, { view = null } = {}) {
      const ok = (lists || []).filter((pts) => pts?.length >= 2);
      if (!ok.length) return [];
      if (ui.drawing) api.finishDrawing();
      const d = doc.value, made = [];
      for (const pts of ok) {
        const c = addCurve(d, pts, { group: api.targetGroup(), layer: ui.layer });
        if (ui.lock) addRibbon(d, c.id, { w: ui.lockWidth / 2, view: view || ui.view });
        made.push(c);
      }
      clearSelection();
      sel.curves = made.map((c) => c.id);
      commit(made.length === 1 ? `Trace a sketch into ${made[0].name}` : `Trace ${made.length} sketches into locks`);
      return made;
    },

    // ---- selection ----
    select(kind, id, { add = false } = {}) {
      const key = { curve: 'curves', wall: 'walls', anchor: 'anchors', guide: 'guides', mesh: 'meshes', accessory: 'accessories' }[kind];
      if (!add) { clearSelection(); sel.group = null; sel[key] = id ? [id] : []; } // a new pick replaces a selected group too
      else if (id) sel[key] = sel[key].includes(id) ? sel[key].filter((x) => x !== id) : [...sel[key], id];
      if ((kind === 'curve' || kind === 'mesh' || kind === 'accessory') && id) sel.group = null;
    },
    selectGroup(id) { clearSelection(); sel.group = id; },
    clearSelection,
    /** The anchors a move acts on: the selected anchors, else every anchor of the selected curves. */
    movingAnchors() {
      if (sel.anchors.length) return [...sel.anchors];
      const d = doc.value;
      return [...new Set(sel.curves.flatMap((id) => getCurve(d, id)?.anchors || []))];
    },

    // ---- edits ----
    /** Move anchors live (no undo step until commitMove). */
    setAnchors(positions) {
      // a mesh item's vertices (H2-29: the brushes give them as m:<mesh>:<index>) go to the mesh
      for (const [id, p] of setMeshVertices(doc.value, positions)) moveAnchor(doc.value, id, p);
      followEnds(doc.value); // a flat lock started between two anchors keeps its root between them
      changed();
    },
    /**
     * A lattice round the selected locks (H2-21): their anchors in a cage of `counts` points (x, y, z; 2–6 each), the
     * roots held with `holdRoots`, as are a crown's curves and anchors shared with a lock outside the selection.
     * Dragging the cage's points (setLattice, then commitLattice) bends them; the cage is not saved. → true when made
     */
    startLattice({ counts = ui.lattice?.counts || LATTICE.counts, holdRoots = ui.lattice?.holdRoots ?? true } = {}) {
      const d = doc.value;
      const curves = [...new Set([...sel.curves, ...sel.walls.flatMap((id) => { const w = getWall(d, id); return w ? [w.a, w.b] : []; })])];
      const ids = [...new Set(curves.flatMap((id) => getCurve(d, id)?.anchors || []))];
      if (!ids.length) { ui.message = 'Select the locks to put a lattice round'; return false; }
      fitLatticeHere(ids, counts, holdRoots);
      ui.message = '';
      return true;
    },
    /** The cage's points dragged (live): the anchors follow, through `keep` (the viewport keeps them off the head). */
    setLattice(ctrl, keep = (moves) => moves) {
      if (!lattice) return;
      const d = doc.value, { lat, uvw, held, base, rest } = lattice;
      const moves = lattice.ids.filter((id) => !held.has(id) && d.anchors[id]).map((id) => {
        const q = latticePoint(lat, ctrl, uvw.get(id)), r = rest.get(id), b = base.get(id);
        return [id, [b[0] + (q[0] - r[0]), b[1] + (q[1] - r[1]), b[2] + (q[2] - r[2])]];
      });
      ui.lattice.ctrl = ctrl.map((p) => p.slice());
      const out = keep(moves);
      for (const [id, p] of out) moveAnchor(d, id, p);
      followEnds(d);
      for (const id of lattice.ids) if (d.anchors[id]) lattice.wrote.set(id, d.anchors[id].slice()); // a flat lock's ends move too
      changed();
    },
    /** One undo step for a drag of the cage. */
    commitLattice(n = 1) { if (lattice) commit(n === 1 ? 'Bend with Lattice' : `Bend with Lattice (${n} points)`); },
    /** Pick cage point `i` (with `add`, toggle it among the picked); null lets go of them all. */
    pickLattice(i, add = false) {
      if (!ui.lattice) return;
      const p = ui.lattice.picked;
      ui.lattice.picked = i == null ? [] : add ? (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]) : [i];
    },
    /** New counts, or roots held or not: the cage made again at rest round where the anchors are now. */
    setLatticeOptions({ counts, holdRoots } = {}) {
      if (!lattice) return;
      fitLatticeHere(lattice.ids, counts || ui.lattice.counts, holdRoots ?? ui.lattice.holdRoots, [], lattice.lat.axes);
    },
    /**
     * A hair sheet (H2-21's blank cage, core/sheet.js): a sheet of walled curves hung from roots on the head where the
     * view looks (`field`: the head measured on the stage; `body` keeps it off the body, as a curtain), one undo step,
     * with a cage one point deep on it (`across` × `down` points) to shape it. → the sheet, or null (ui.message says why)
     */
    newSheet(field, body = null, o = {}) {
      if (ui.drawing) api.finishDrawing();
      if (!field) { ui.message = 'The head couldn’t be measured for a sheet'; return null; }
      const d = structuredClone(doc.value);
      const r = makeSheet(d, headSurface(field), ui.view, o, body);
      if (!r) { ui.message = 'Couldn’t hang a sheet there'; return null; }
      const v = validateDocument(d);
      if (!v.ok) { ui.message = `Couldn’t make the sheet: ${v.errors[0]?.path} ${v.errors[0]?.message}`; return null; }
      doc.value = d;
      clearSelection();
      sel.group = r.group.id;
      commit(`New ${r.group.name}`);
      const counts = [o.across ?? SHEET.across, o.down ?? SHEET.down, 1];
      fitLatticeHere(r.anchors, counts, ui.lattice?.holdRoots ?? true, [], r.axes);
      ui.message = `${r.group.name}: ${r.curves.length} curves walled into one sheet, with a cage of ${counts[0]} × ${counts[1]} points on it. Drag its points to shape the sheet; Done leaves it as locks.`;
      return r;
    },
    // ---- hair accessories (H2-14, core/accessory.js) ----
    /**
     * Add the library's `entryId` at `pos` on a surface facing `normal` (head-bone space: where the click met the hair
     * or the head), one undo step, selected. `hair`: the click met the hair, so it follows the lock nearest it
     * (accessoryFollow.js); else it follows the head. → the accessory or null
     */
    addAccessory(entryId, pos, normal, hair = false) {
      const d = doc.value, entry = LIBRARY.find((e) => e.id === entryId);
      if (!entry) return null;
      if ((d.accessories || []).length >= 64) { ui.message = 'The hairstyle has as many accessories as it may (64)'; return null; }
      const a = accessoryFrom(entry, pos, normal, newId(d, 'x'));
      attachAccessory(d, a, sampleCurves(d), hair);
      (d.accessories ||= []).push(a);
      clearSelection(); sel.group = null; sel.accessories = [a.id];
      commit(`Add ${a.name}`);
      return a;
    },
    /**
     * Change an accessory's settings live (size, detail, spin, tilt, lift, colour, mirror, name); `name` makes it a step.
     * `follow`: true puts it on the lock nearest it (or leaves it on the head when none is near), false on the head where
     * it is now.
     */
    setAccessory(id, props, name = null) {
      const a = getAccessory(doc.value, id);
      if (!a) return;
      if ('follow' in props) {
        const samples = sampleCurves(doc.value);
        if (props.follow) { detachAccessory(doc.value, a, samples); attachAccessory(doc.value, a, samples, true); if (!a.on) ui.message = 'No lock near it: it stays on the head'; }
        else detachAccessory(doc.value, a, samples);
      }
      for (const [k, v] of Object.entries(props)) if (['size', 'detail', 'spin', 'tilt', 'lift', 'colour', 'name', 'mirror'].includes(k)) a[k] = v;
      if (!a.mirror) delete a.mirror;
      clampAccessory(a);
      if (name) commit(name); else changed();
    },
    /**
     * Slide an accessory to `pos` on a surface facing `normal`, live (commitMove-like: commitAccessory). While it slides
     * it is where the pointer is; commitAccessory puts it on the lock it ends on.
     */
    placeAccessory(id, pos, normal) {
      const a = getAccessory(doc.value, id);
      if (!a) return;
      a.pos = pos.slice(); a.rot = frameOnSurface(normal);
      delete a.on;
      changed();
    },
    /** One undo step for a slide; `id` and `hair` (it ended on the hair): it follows the lock nearest where it ended. */
    commitAccessory(name, { id = null, hair = false } = {}) {
      const a = id && getAccessory(doc.value, id);
      if (a) attachAccessory(doc.value, a, sampleCurves(doc.value), hair);
      commit(name);
    },
    /** Done with the lattice: the bends stay, the cage goes. */
    endLattice() { lattice = null; ui.lattice = null; },

    /** One undo step for a move: `n` anchors moved, `dragged` more with them by proportional editing (B13). */
    commitMove(n = api.movingAnchors().length, dragged = 0) {
      commit((n === 1 ? 'Move anchor' : `Move ${n} anchors`) + (dragged ? ` and ${dragged} near ${n === 1 ? 'it' : 'them'}` : ''));
    },
    /** A brush stroke on the locks (B5: setAnchors while it's brushed), as one undo step named for its brush. */
    commitBrush(kind) {
      commit({ move: 'Move Brush', smooth: 'Smooth Brush', inflate: 'Inflate Brush' }[kind] || 'Brush');
    },
    /** A wall between the two selected curves (or each neighbouring pair, in the order they were selected). */
    wallSelected() {
      const ids = sel.curves;
      if (ids.length < 2) { ui.message = 'Select two curves to put a wall between them'; return []; }
      const made = [];
      for (let i = 0; i < ids.length - 1; i++) { const w = addWall(doc.value, ids[i], ids[i + 1]); if (w) made.push(w); }
      if (!made.length) { ui.message = 'Those curves already have a wall'; return []; }
      commit(made.length === 1 ? `Add ${made[0].name}` : `Add ${made.length} walls`);
      return made;
    },
    /** Weld the selected anchors into one, at their middle (two curves sharing a root, a tip or a fork point). */
    weldSelected() {
      if (sel.anchors.length < 2) { ui.message = 'Select two or more anchors to weld them'; return null; }
      const n = sel.anchors.length;
      const keep = weldAnchors(doc.value, sel.anchors);
      clearSelection();
      prune();
      if (keep) sel.anchors = [keep];
      commit(`Weld ${n} anchors`);
      return keep;
    },
    /** A guide from hits [{ curve, t }] (the viewport finds where a line drawn across the curves crosses them). */
    addGuide(hits) {
      const g = addGuide(doc.value, hits);
      if (!g) { ui.message = 'Draw the guide across at least two curves'; return null; }
      clearSelection();
      sel.guides = [g.id];
      commit(`Add ${g.name}`);
      return g;
    },
    /** Cut the selected curve at its selected anchor (or the curve the selected anchor is an inner anchor of). */
    splitAtAnchor() {
      const d = doc.value, a = sel.anchors[0];
      if (!a) { ui.message = 'Select an anchor in the middle of a curve to cut it there'; return null; }
      const c = d.curves.find((x) => (sel.curves.length ? sel.curves.includes(x.id) : true) && x.anchors.indexOf(a) > 0 && x.anchors.indexOf(a) < x.anchors.length - 1);
      if (!c) { ui.message = 'That anchor is at the end of its curve'; return null; }
      const n = splitCurve(d, c.id, a);
      if (!n) { ui.message = 'A curve with walls can’t be cut: remove its walls first'; return null; }
      clearSelection();
      sel.curves = [c.id, n.id];
      commit(`Cut ${c.name}`);
      return n;
    },
    /** Split the selected wall along its middle with a new curve. */
    splitSelectedWall(head) {
      const w = sel.walls[0];
      if (!w) { ui.message = 'Select a wall to split it'; return null; }
      const mid = wallMiddle(doc.value, w, head ? { head } : {});
      const r = mid && splitWall(doc.value, w, mid);
      if (!r) { ui.message = 'That wall can’t be split'; return null; }
      clearSelection();
      sel.curves = [r.curve.id];
      commit(`Split ${getWall(doc.value, w)?.name || 'wall'}`);
      return r;
    },
    /** Cut a wall in two along a line drawn on it (the Scissors tool): the line becomes the curve between the halves. */
    cutWallAlong(wallId, points) {
      if (points.length < 2) { ui.message = 'Draw the cut along the wall, from one end towards the other'; return null; }
      const r = splitWall(doc.value, wallId, points);
      if (!r) return null;
      clearSelection();
      sel.curves = [r.curve.id];
      commit(`Cut ${getWall(doc.value, wallId)?.name || 'wall'}`);
      return r;
    },
    /** A crown from the template fitted on the head (the viewport fits it): a new group with its curves. */
    addCrown(placed) {
      if (!placed) { ui.message = 'The crown couldn’t be fitted on the head'; return null; }
      const r = addCrown(doc.value, placed);
      clearSelection();
      sel.group = r.group.id;
      commit(`Add ${r.crown.name}`);
      return r;
    },
    /** A scalp cover (gap plan B4) from the head measured on the stage (core/scalp.js scalpField): a new group "Scalp N". */
    addScalp(field) {
      if (!field) { ui.message = 'The head couldn’t be measured for a scalp cover'; return null; }
      const r = addScalp(doc.value, field);
      clearSelection();
      sel.group = r.group.id;
      commit(`Add ${r.scalp.name}`);
      ui.message = `${r.scalp.name}: a cover over the scalp under the locks, ${Math.round(r.scalp.gap * 1000)} mm above the head. Set its hairline in its group's panel.`;
      return r;
    },
    /** Measure the head again for a scalp cover (after changing the head). */
    remeasureScalp(id, field) {
      const k = getScalp(doc.value, id);
      if (!k || !field) { ui.message = 'The head couldn’t be measured'; return null; }
      k.field = field;
      commit(`Measure ${k.name} again`);
      return k;
    },
    /**
     * A curtain (gap plan B3, core/curtain.js) from the selected anchors, or the one selected curve's, with the settings
     * in ui.curtain, hung off the head measured on the stage (`field`, as core/scalp.js scalpField makes it), and kept
     * outside `body` ({ hits(a, b) }: the stage's posed body, B18) when one is given.
     */
    makeCurtain(field, body = null) {
      const d = doc.value;
      const input = sel.anchors.length >= 2 ? { anchors: sel.anchors.slice() } : sel.curves.length === 1 ? { curve: sel.curves[0] } : null;
      if (!input) { ui.message = 'Select two or more anchors, or one curve, to hang a curtain from'; return null; }
      if (!field) { ui.message = 'The head couldn’t be measured for a curtain'; return null; }
      const r = makeCurtain(d, input, ui.curtain, headSurface(field), body);
      if (!r) { ui.message = 'A curtain needs two to 64 roots'; return null; }
      clearSelection();
      sel.group = r.group.id;
      commit(`Make ${r.group.name}`);
      const over = r.slid ? ` ${r.slid === 1 ? 'One curve goes' : `${r.slid} curves go`} over the body${r.stuck ? `; ${r.stuck} found no way round it and go through` : ''}.` : r.stuck ? ` ${r.stuck === 1 ? 'One curve' : `${r.stuck} curves`} found no way round the body and go through it.` : '';
      ui.message = `${r.group.name}: ${r.curves.length} curves walled into one lock, tips open.${over} Move its anchors to shape it, or Undo and make it again with other settings.`;
      return r;
    },
    /** Shape a scalp cover's hairline point by point (H2-28): its three-number hairline as an outline. One step. */
    shapeScalpOutline(id) {
      const k = getScalp(doc.value, id);
      if (!k || k.line) return;
      k.line = outlineOf(k);
      commit(`Shape ${k.name}'s outline`);
    },
    /** One outline point moved (degrees from the top); its mirror too in a mirrored group. Live: commitProps names it. */
    setScalpOutlinePoint(id, i, deg, mirror = false) {
      const k = getScalp(doc.value, id);
      if (!k?.line) return;
      const line = k.line.slice();
      line[i] = deg;
      if (mirror) line[(line.length - i) % line.length] = deg;
      k.line = line;
      changed();
    },
    /** Back to the three-number hairline (front, side, back as they were). One step. */
    plainScalpOutline(id) {
      const k = getScalp(doc.value, id);
      if (!k?.line) return;
      delete k.line;
      commit(`${k.name}'s hairline from the sliders`);
    },

    // ---- the root area (H2-28, core/roots.js): where hair may root, painted on the head; a guide, kept in the document
    /** Paint (or rub out) the area round p (head space) on a head seen from `centre`; mirrored across the middle too
     *  when `mirror`. Live: commitRoots ends the stroke. → cells changed */
    paintRoots(p, radius, { on = true, centre = [0, 0.09, 0], mirror = false } = {}) {
      const d = doc.value;
      let area = d.rootArea || newRootArea(centre), n = 0;
      for (const q of mirror ? [p, [2 * area.centre[0] - p[0], p[1], p[2]]] : [p]) { const r = paintArea(area, q, radius, on); area = r.area; n += r.changed; }
      if (n) { d.rootArea = area; changed(); }
      return n;
    },
    /** A stroke of the root brush done: one step, if it changed anything. */
    commitRoots(on = true) { commit(on ? 'Paint Roots' : 'Rub Out Roots'); },
    /** The area above the hairline: the first scalp cover's, or the usual one. One step. */
    rootsFromHairline(centre = [0, 0.09, 0]) {
      const d = doc.value, k = (d.scalps || [])[0];
      const base = d.rootArea ? { ...d.rootArea, centre: d.rootArea.centre } : newRootArea(k?.field?.centre || centre);
      let area = areaFromHairline(base, k || undefined);
      if (d.groups.some((g) => g.sym)) area = mirroredArea(area);
      d.rootArea = area;
      commit('Root Area from the Hairline');
      ui.message = `The root area is now the scalp above ${k ? `${k.name}'s` : 'the usual'} hairline: paint with Paint Roots to add to it, Alt to rub out`;
    },
    /** Take the root area away (everywhere may root again). One step. */
    clearRoots() {
      if (!doc.value.rootArea) return;
      delete doc.value.rootArea;
      commit('Clear Root Area');
    },
    /** Select the locks rooted outside the root area. → their ids */
    selectRootsOutside() {
      const d = doc.value;
      if (!areaSize(d.rootArea)) { ui.message = 'No root area is painted yet: paint one with Paint Roots, or take it from the hairline'; return []; }
      const ids = rootsOutside(d);
      clearSelection();
      sel.curves = ids;
      changed();
      ui.message = ids.length ? `${ids.length} lock${ids.length === 1 ? '' : 's'} rooted outside the root area, selected: move ${ids.length === 1 ? 'its' : 'their'} roots onto it, or paint the area under them` : 'Every lock roots inside the root area';
      return ids;
    },

    /** Take a scalp cover away; its group stays, as an empty group does. */
    removeScalp(id) {
      const k = getScalp(doc.value, id);
      if (!k) return false;
      removeItems(doc.value, [id]);
      commit(`Remove ${k.name}`);
      return true;
    },
    // ---- flat locks and zip (phase 4b) ----
    /** The selected curve made a flat lock (Lock mode on an existing curve). */
    makeFlatLock() {
      const d = doc.value;
      if (sel.curves.length !== 1) { ui.message = 'Select one curve to make a flat lock of'; return null; }
      const r = addRibbon(d, sel.curves[0], { w: ui.lockWidth / 2, view: ui.view });
      if (!r) { ui.message = 'That curve is already a lock (walls, a profile or a flat lock)'; return null; }
      commit(`Add ${r.name}`);
      return r;
    },
    /** Width (m, both sides) and rotation (degrees) at anchors of a flat lock, live; all its anchors when none are given. */
    setRibbonAt(ribbonId, anchorIds, { width, rot } = {}) {
      const d = doc.value, r = getRibbon(d, ribbonId), c = r && getCurve(d, r.curve);
      if (!c) return;
      for (const a of anchorIds?.length ? anchorIds : c.anchors) {
        if (!c.anchors.includes(a)) continue;
        if (r.ends && a === c.anchors[0]) continue; // a branch's root width is the gap between its end anchors
        const v = r.k[a] || { w: ui.lockWidth / 2, r: 0 };
        r.k[a] = { w: width !== undefined ? Math.max(width / 2, 0) : v.w, r: rot !== undefined ? rot : v.r ?? 0 };
      }
      changed();
    },
    convertFlatLock(ribbonId) {
      const d = doc.value;
      const res = convertRibbon(d, ribbonId, sampleCurves(d));
      if (!res) return null;
      clearSelection();
      sel.walls = [res.wall.id];
      commit('Convert to curves and a wall');
      return res;
    },
    plainCurve(ribbonId) {
      const d = doc.value;
      d.ribbons = (d.ribbons || []).filter((r) => r.id !== ribbonId);
      commit('Plain curve');
    },
    /** How many curves would zip above and below the selected anchor. */
    zipCounts() {
      const d = doc.value;
      if (sel.anchors.length !== 1) return { up: 0, down: 0 };
      const parts = zipParts(d, sel.anchors[0], sampleCurves(d));
      return { up: parts.filter((p) => p.up).length, down: parts.filter((p) => !p.up).length };
    },
    /** Zip the curves through the selected anchor into one trunk, above ('up') or below ('down') it. */
    zip(side) {
      const d = doc.value;
      if (sel.anchors.length !== 1) { ui.message = 'Select the anchor the curves meet at'; return null; }
      const r = zipAt(d, sel.anchors[0], side, sampleCurves(d));
      if (!r) { ui.message = `Fewer than two curves run ${side === 'up' ? 'above' : 'below'} that anchor`; return null; }
      sel.curves = r.curves;
      commit(`Zip ${r.curves.length} curves`);
      return r;
    },

    // ---- profile locks and twist (phase 4a) ----
    /** A profile lock on the selected curve (one curve, without walls). */
    addProfile(profile = 'Quad') {
      const d = doc.value;
      if (sel.curves.length !== 1) { ui.message = 'Select one curve to sweep a profile along'; return null; }
      const id = sel.curves[0];
      if (tubeOfCurve(d, id)) { ui.message = 'That curve already has a profile'; return null; }
      const t = addTube(d, id, { profile, samples: sampleCurves(d) });
      if (!t) { ui.message = 'A curve with walls is already a lock: profiles go on a curve of their own'; return null; }
      commit(`Add ${t.name}`);
      return t;
    },
    /**
     * A drill ringlet (B11, tube.js makeDrill) on the selected curve: its profile lock made one, or one added (a curve
     * with walls or a flat lock can't). One undo step. → the tube or null, ui.message saying why
     */
    makeDrill({ turns = DRILL_DEFAULTS.turns } = {}) {
      const d = doc.value;
      if (sel.curves.length !== 1) { ui.message = 'Select one curve to make a drill ringlet of'; return null; }
      const id = sel.curves[0], line = sampleCurves(d).get(id);
      let t = tubeOfCurve(d, id);
      if (!t) {
        t = addTube(d, id, { profile: 'Quad', samples: sampleCurves(d) });
        if (!t) { ui.message = 'A curve with walls or a flat lock is already a lock: a drill goes on a curve of its own'; return null; }
      }
      makeDrill(t, polylineLength(line || []), { turns });
      commit('Make drill ringlet');
      return t;
    },
    /**
     * A braid (H2-20, braid.js) on the selected curve: its profile lock made a plait of three strands, or one added (a
     * curve with walls or a flat lock can't). One undo step. → the tube or null, ui.message saying why
     */
    makeBraid(props = {}) {
      const d = doc.value;
      if (sel.curves.length !== 1) { ui.message = 'Select one curve to make a braid of'; return null; }
      const id = sel.curves[0], line = sampleCurves(d).get(id);
      if (getCurve(d, id)?.closed) { ui.message = 'A braid needs ends: open the loop first'; return null; }
      let t = tubeOfCurve(d, id);
      if (!t) {
        t = addTube(d, id, { profile: 'Quad', samples: sampleCurves(d) });
        if (!t) { ui.message = 'A curve with walls or a flat lock is already a lock: a braid goes on a curve of its own'; return null; }
      }
      makeBraid(t, polylineLength(line || []), props);
      commit('Make braid');
      return t;
    },
    /** A braid's tightness, depth and tail, live; `name` makes it an undo step. → whether it changed */
    setBraid(tubeId, props, name = null) {
      const t = getTube(doc.value, tubeId);
      if (!t?.braid) return false;
      const did = setBraid(t.braid, props);
      if (name) commit(name); else if (did) changed();
      return did;
    },
    /** The plait taken off: the lock is one sweep again, with the strand's profile and the plait's width. */
    removeBraid(tubeId) {
      const t = getTube(doc.value, tubeId);
      if (!t?.braid) return false;
      delete t.braid;
      commit('Remove braid');
      return true;
    },
    /** A twist's full turns at full weight (B11: up to twelve), live; `name` makes it an undo step. */
    setTwistTurns(tubeId, turns, name = null) {
      const t = getTube(doc.value, tubeId);
      if (!t?.twist) return null;
      const deg = Math.min(Math.max(turns, 0), TWIST_MAX / 360) * 360;
      t.twist.deg = (Math.sign(t.twist.deg) || 1) * deg;
      if (name) commit(name); else changed();
      return t.twist.deg;
    },
    addTwistTo(tubeId) {
      const tw = addTwist(doc.value, tubeId);
      if (tw) commit('Add twist');
      return tw;
    },
    addCurlTo(tubeId) { const c = addCurl(doc.value, tubeId); if (c) commit('Add curls'); return c; },
    addWaveTo(tubeId) { const w = addWave(doc.value, tubeId); if (w) commit('Add waves'); return w; },
    removeCurl(tubeId) { const t = getTube(doc.value, tubeId); if (t?.curl) { t.curl = null; commit('Remove curls'); } },
    removeWave(tubeId) { const t = getTube(doc.value, tubeId); if (t?.wave) { t.wave = null; commit('Remove waves'); } },
    /**
     * Curl settings, live, for the whole lock: `radius` the coil's radius at the root and `turns` the turns over the
     * lock, the four places keeping their proportions (B11: equal places stay equal, exactly as before); `way` −1 winds
     * it the other way round; `flat` lays the profile flat round the coil (H2-8).
     */
    setCurl(tubeId, { radius, turns, way, phase, follow, flat } = {}) {
      const t = getTube(doc.value, tubeId);
      if (!t?.curl) return;
      const c = t.curl;
      if (radius !== undefined) {
        const r = Math.min(Math.max(radius, 0), CURL_R_MAX);
        // equal places stay equal; set ones scale with the root, or with the root at 0 only the root is set
        if (c.r.every((v) => v === c.r[0])) c.r = [r, r, r, r];
        else if (c.r[0] > 0) c.r = c.r.map((v) => Math.min(v * (r / c.r[0]), CURL_R_MAX));
        else c.r = [r, c.r[1], c.r[2], c.r[3]];
      }
      const sign = way ?? curlWay(c);
      if (turns !== undefined || way !== undefined) {
        const mag = c.d.map(Math.abs), sum = mag.reduce((s, v) => s + v, 0), want = turns ?? sum;
        if (mag.every((v) => v === mag[0]) || !(sum > 0)) { const q = Math.min(want / 4, CURL_D_MAX); c.d = [q, q, q, q].map((v) => sign * v); }
        else c.d = mag.map((v) => sign * Math.min(v * (want / sum), CURL_D_MAX));
      }
      if (phase !== undefined) c.phase = phase;
      if (follow !== undefined) c.follow = follow;
      if (flat !== undefined) c.flat = flat; // H2-8: lying flat round the coil
      changed();
    },
    /**
     * One place of a curl (B11, PRD H2-7): `k` 0 start, 1 a third, 2 two thirds, 3 the tip; `radius` the coil's radius
     * there, `rate` its turns a quarter of the lock there (wound the lock's way). Live; commitProps makes it a step.
     */
    setCurlAt(tubeId, k, { radius, rate } = {}) {
      const t = getTube(doc.value, tubeId);
      if (!t?.curl || !(k >= 0 && k <= 3)) return;
      const c = t.curl;
      if (radius !== undefined) { c.r = [...c.r]; c.r[k] = Math.min(Math.max(radius, 0), CURL_R_MAX); }
      if (rate !== undefined) { const sign = curlWay(c); c.d = [...c.d]; c.d[k] = sign * Math.min(Math.max(rate, 0), CURL_D_MAX); }
      changed();
    },
    setWave(tubeId, props) { const t = getTube(doc.value, tubeId); if (!t?.wave) return; Object.assign(t.wave, props); changed(); },
    removeTwist(tubeId) {
      const t = getTube(doc.value, tubeId);
      if (!t?.twist) return;
      t.twist = null;
      commit('Remove twist');
    },
    /** A preset for one of the profiles (k: 0 start, 1 middle, 2 end; null: all three); the others follow its count. */
    setProfilePreset(tubeId, name, k = null) {
      const t = getTube(doc.value, tubeId);
      if (!t) return;
      const fresh = profilesOf(name);
      if (k === null || fresh[0].length !== t.profs[0].length) t.profs = fresh; else t.profs[k] = fresh[k];
      commit(`Profile ${name}`);
    },
    /**
     * A profile of your own (H2-18) as a preset: `points` on all three profiles, or on profile k alone when its point
     * count matches the others'. One undo step, `Profile <name>`.
     */
    setProfilePoints(tubeId, points, name, k = null) {
      const t = getTube(doc.value, tubeId);
      if (!t || !Array.isArray(points) || points.length < 3) return;
      const copy = () => points.map(([x, y]) => [x, y]);
      if (k === null || points.length !== t.profs[0].length) t.profs = [copy(), copy(), copy()]; else t.profs[k] = copy();
      commit(`Profile ${name}`);
    },
    /** Move point j of profile k, live (commitProps on release). */
    moveProfilePoint(tubeId, k, j, xy) {
      const t = getTube(doc.value, tubeId);
      if (!t) return;
      t.profs[k][j] = [Math.round(xy[0] * 1000) / 1000, Math.round(xy[1] * 1000) / 1000];
      changed();
    },
    copyProfile(tubeId, from, to) {
      const t = getTube(doc.value, tubeId);
      if (!t) return;
      t.profs[to] = t.profs[from].map((q) => [...q]);
      commit('Copy profile');
    },
    insertProfilePoint(tubeId, j) {
      const t = getTube(doc.value, tubeId);
      if (!t || t.profs[0].length >= 32) return;
      t.profs = insertProfilePoint(t.profs, j);
      commit('Add profile point');
    },
    removeProfilePoint(tubeId, j) {
      const t = getTube(doc.value, tubeId);
      if (!t || t.profs[0].length <= 3) return;
      t.profs = removeProfilePoint(t.profs, j);
      commit('Remove profile point');
    },
    /** One dab of the twist brush, live: weightOf(i) is how much sample i of the mask is under the brush (0…1). */
    paintTwist(tubeId, weightOf, opts) {
      const t = getTube(doc.value, tubeId);
      if (!t) return;
      if (!t.twist) addTwist(doc.value, tubeId);
      t.twist.mask = paintMask(t.twist.mask, weightOf, opts);
      changed();
    },
    /** Bake a mirrored group into real curves in a new group. */
    bakeMirror(groupId) {
      const m = bakeMirror(doc.value, groupId);
      if (!m) return null;
      sel.group = m.id;
      commit(`Make ${m.name}`);
      return m;
    },
    /** A group's Tips for its wall and profile locks alike (B19), as one undo step. */
    setGroupTips(groupId, tip) {
      const r = setGroupTips(doc.value, groupId, tip);
      if (!r) return null;
      commit('Tips');
      return r;
    },
    /**
     * The tips of the profile locks on `curveIds` together (B19: collapse, tipLen, tipWidth; core/tips.js setTips),
     * live; `name` makes it an undo step (a slider's release), one for all of them.
     */
    /**
     * The bone controls of the locks on `curveIds` (H2-26, core/bones.js): `swing` ('free', 'stiff', 'fixed') and/or
     * `hold` (a share from the root, or null for hair-locks' own), on every curve of each lock; live, or one undo step
     * with `name`. → the curves written
     */
    /**
     * Turn the profile and flat locks on `curveIds` into editable meshes (H2-29, core/meshItem.js), one undo step; the
     * meshes made are selected. → { made: [mesh ids], refused: [[curveId, why]…] }
     */
    makeMeshes(curveIds) {
      const d = doc.value, made = [], refused = [], samples = sampleCurves(d); // each curve samples on its own anchors
      syncAccessories(d, samples); // accessories on these locks (H2-14) stay where they are, on the meshes
      for (const id of curveIds) {
        const r = makeMesh(d, id, { samples });
        if (r.error) refused.push([id, r.error]); else { made.push(r.id); rebaseAccessories(d, id, r.id, samples); }
      }
      if (made.length) {
        clearSelection(); sel.group = null; sel.meshes = made;
        prune();
        commit(made.length === 1 ? 'Make Editable Mesh' : `Make ${made.length} Editable Meshes`);
      }
      if (refused.length) ui.message = `${made.length ? `${made.length} made; ` : ''}${refused.length === 1 ? refused[0][1] : `${refused.length} not made: ${refused[0][1]}`}`;
      return { made, refused };
    },
    /** The meshes on `meshIds` back to the locks they came from (their brushing lost), one undo step; the curves selected. */
    backToLocks(meshIds) {
      // on a copy, checked: the kept lock may have come in with someone's item or element
      const d = structuredClone(doc.value), curves = [], refused = [], back = [];
      syncAccessories(d, sampleCurves(d));
      for (const id of meshIds) { const r = backToLock(d, id); if (r.error) refused.push(r.error); else { curves.push(r.curve); back.push([id, r.curve]); } }
      if (back.length) { const sm = sampleCurves(d); for (const [m, c] of back) rebaseAccessories(d, m, c, sm); } // the accessories on them (H2-14) go back with them
      if (curves.length) {
        const v = validateDocument(d);
        if (!v.ok) { ui.message = `Couldn’t go back to the lock: ${v.errors[0]?.path} ${v.errors[0]?.message}`; return []; }
        doc.value = d;
        clearSelection(); sel.group = null; sel.curves = curves;
        prune();
        commit(curves.length === 1 ? 'Back to the Lock' : `Back to ${curves.length} Locks`);
      }
      if (refused.length) ui.message = refused[0];
      return curves;
    },
    setLockBones(curveIds, props, name = null) {
      const out = setBones(doc.value, curveIds, props);
      if (name) commit(name); else changed();
      return out;
    },
    setLockTips(curveIds, props, name = null) {
      const n = setTips(tubesOn(doc.value, curveIds), props);
      if (name) commit(name); else changed();
      return n;
    },
    /**
     * The mesh budget of the profile locks on `curveIds` together (H2-22, core/segments.js): `split` (each curved profile
     * edge cut into 1–4) and/or `step` (the loop length, m; null for the group's); live, or one undo step with `name`.
     * → how many locks changed
     */
    setLockSegments(curveIds, props, name = null) {
      const n = setSegments(doc.value, tubesOn(doc.value, curveIds).filter((u) => !u.braid), props);
      if (name) commit(name); else changed();
      return n;
    },
    /**
     * Waves on the profile locks on `curveIds` that have none (core/waves.js addWaves: each Add Waves' own, with a seed of
     * its own), `props` over them; one undo step. → how many locks were given waves
     */
    addLockWaves(curveIds, props = {}) {
      const n = addWaves(tubesOn(doc.value, curveIds), props, doc.value.tubes || []);
      if (n) commit(n === 1 ? 'Add waves' : `Add waves to ${n} locks`);
      else ui.message = 'Those locks already wave (or none is a profile lock)';
      return n;
    },
    /** The waves of the profile locks on `curveIds` together (amp, freq, rot, pure), live; `name` makes it an undo step. */
    setLockWaves(curveIds, props, name = null) {
      const n = setWaves(tubesOn(doc.value, curveIds), props);
      if (name) commit(name); else changed();
      return n;
    },
    /** Take the waves off the profile locks on `curveIds`, as one undo step. → how many had them */
    removeLockWaves(curveIds) {
      const n = removeWaves(tubesOn(doc.value, curveIds));
      if (n) commit(n === 1 ? 'Remove waves' : `Remove waves from ${n} locks`);
      return n;
    },
    /**
     * A graph along the locks on `curveIds` (B10, core/along.js): `channel` width, depth or twist, `points` [[t, v]…] or
     * null to take it away; live, or one undo step with `name`. → how many locks changed
     */
    setLockAlong(curveIds, channel, points, name = null) {
      // profile locks, and flat locks for width and twist (H2-17: a flat strip has no depth)
      const ids = new Set(curveIds), flat = channel === 'depth' ? [] : (doc.value.ribbons || []).filter((r) => ids.has(r.curve));
      const n = setAlong([...tubesOn(doc.value, curveIds), ...flat], channel, points);
      if (name) commit(name); else changed();
      return n;
    },
    /**
     * The curves on `curveIds` made `by` metres longer (shorter when negative) together (core/length.js): each one's
     * part past `from` (a share, a third unless set) stretched along its own line, the tip carrying on straight. Live,
     * from where they were when the change started, so calls don't add up; `name` makes it one undo step (`true` names
     * it Lengthen or Shorten N locks). → how many locks changed
     */
    lengthenLocks(curveIds, by, { from = LENGTH_DEFAULTS.from } = {}, name = null) {
      const d = doc.value, key = `${[...curveIds].join(',')}|${from}`;
      if (!lengthingStill(key)) lengthing = { key, doc: d, plan: lengthPlan(d, curveIds, { from }), set: new Map() };
      const moves = lengthenMoves(lengthing.plan, by);
      for (const [id, p] of moves) moveAnchor(d, id, p);
      followEnds(d); // a flat lock started between two anchors keeps its root between them
      lengthing.set = moves;
      const n = lengthing.plan.length;
      if (name) {
        lengthing = null;
        if (!n) ui.message = 'None of those curves can change length (closed, or every anchor shared)';
        commit(name === true ? `${by < 0 ? 'Shorten' : 'Lengthen'} ${n === 1 ? 'lock' : `${n} locks`}` : name);
      } else changed();
      return n;
    },
    /** Select these locks (the eye check's): curves and walls. → how many */
    selectLocks({ curves = [], walls = [] } = {}) {
      const d = doc.value;
      clearSelection();
      sel.group = null;
      sel.curves = [...new Set(curves)].filter((id) => getCurve(d, id));
      sel.walls = [...new Set(walls)].filter((id) => getWall(d, id));
      return sel.curves.length + sel.walls.length;
    },
    /** The eye check's move clear (src/core/eyes.js clearEyes): its anchor moves as one undo step. → anchors moved */
    moveClearOfEyes(moves) {
      if (!moves?.length) return 0;
      api.setAnchors(moves);
      commit('Move Hair Clear of the Eyes');
      return moves.length;
    },
    /** Select every curve of a group, so its locks can be set together. */
    selectGroupLocks(groupId) {
      const ids = doc.value.curves.filter((c) => c.group === groupId).map((c) => c.id);
      clearSelection();
      sel.group = null;
      sel.curves = ids;
      return ids.length;
    },
    /**
     * The hairstyle's look (B12), live; `name` makes it an undo step. `props`: shine and rim (0…1), or `false` to take the
     * look away (the item then has no highlight or rim, as a document from before B12). → the look, or null
     */
    setLook(props, name = null) {
      const d = doc.value;
      if (props === false) delete d.look;
      else d.look = { ...LOOK_DEFAULTS, ...(d.look || {}), ...props };
      if (name) commit(name); else changed();
      return d.look || null;
    },
    /** The hair's spring settings (B8, core/springs.js), live; `name` makes it an undo step; false takes them all out. */
    setSprings(props, name = null) {
      const d = doc.value;
      if (props === false) delete d.springs;
      else d.springs = { ...(d.springs || {}), ...props };
      if (name) commit(name); else changed();
      return d.springs || null;
    },
    /**
     * A flat lock's split tips (B9): `{ n, len, spread }` (any of them, the rest kept or defaulted), or false to take
     * them away. Live, or one undo step when named.
     */
    setSplit(ribbonId, props, name = null) {
      const r = getRibbon(doc.value, ribbonId);
      if (!r) return null;
      if (props === false) delete r.split;
      else r.split = { ...SPLIT_DEFAULTS, ...(r.split || {}), ...props };
      if (name) commit(name); else changed();
      return r.split || null;
    },
    /**
     * What Save as Element keeps (B14): the selected locks (the curves, and a selected wall's two curves) with their
     * groups, else the selected group whole. → { groups, curves (null: all of them) } or null when nothing is selected
     */
    elementSelection() {
      const d = doc.value;
      const curves = new Set(sel.curves.filter((id) => getCurve(d, id)));
      for (const id of sel.walls) { const w = getWall(d, id); if (w) { curves.add(w.a); curves.add(w.b); } }
      const meshes = sel.meshes.filter((id) => getMesh(d, id));
      if (curves.size || meshes.length) return { groups: [...new Set([...[...curves].map((id) => getCurve(d, id).group), ...meshes.map((id) => getMesh(d, id).group)])], curves: [...curves, ...meshes] };
      return sel.group && getGroup(d, sel.group) ? { groups: [sel.group], curves: null } : null;
    },
    /** The selection as an element (core/element.js). → { element } or { error } */
    selectionElement() {
      if (ui.drawing) api.finishDrawing();
      const s = api.elementSelection();
      return s ? extractElement(doc.value, s) : { error: 'select a group, or locks in one, first' };
    },
    /**
     * Add an element (B14) to the hairstyle as one undo step, with fresh ids; what it added is selected. Nothing changes
     * if it can't go in (another head, past a limit). → { groups, curves } (the new ids) or null, ui.message saying why
     */
    addElement(el, name = 'Element') {
      if (ui.drawing) api.finishDrawing();
      const next = structuredClone(doc.value);
      const r = insertElement(next, el);
      if (r.error) { ui.message = `Couldn’t add ${name}: ${r.error}`; return null; }
      const v = validateDocument(next);
      if (!v.ok) { ui.message = `Couldn’t add ${name}: ${v.errors[0]?.path} ${v.errors[0]?.message}`; return null; }
      doc.value = next;
      clearSelection();
      sel.group = r.groups[0] || null;
      sel.curves = r.curves;
      sel.meshes = r.meshes;
      commit(`Add ${name}`);
      return r;
    },
    /**
     * A group's straight cut (core/straightCut.js): `props` any of y, back and side, or false to take it away; live, or
     * one undo step when named. One that has none starts where its long locks end (suggestCut). → the cut, or null
     */
    setCut(groupId, props, name = null) {
      const d = doc.value, g = getGroup(d, groupId);
      if (!g) return null;
      if (props === false) delete g.cut;
      else {
        const from = g.cut || suggestCut(d, groupId, sampleCurves(d));
        if (!from) return null;
        g.cut = { ...from, ...props };
      }
      if (name) commit(name); else changed();
      return g.cut || null;
    },
    /** Change a group's conversion settings live; `name` makes it an undo step. */
    setConv(groupId, props, name = null) {
      const g = getGroup(doc.value, groupId);
      if (!g) return;
      g.conv = { ...(g.conv || {}), ...props };
      if (name) commit(name); else changed();
    },
    deleteSelected() {
      // carrying a lock on (B2): Delete takes back the last anchor added, never the lock
      if (extending && ui.drawing === extending.id) {
        const d = doc.value, c = getCurve(d, extending.id);
        if (c && c.anchors.length > extending.n) {
          const a = c.anchors.pop();
          if (!d.curves.some((x) => x.anchors.includes(a))) delete d.anchors[a];
          changed();
        }
        return [];
      }
      const ids = [...sel.anchors, ...sel.curves, ...sel.walls, ...sel.guides, ...sel.meshes, ...sel.accessories];
      if (!ids.length) return [];
      const gone = removeItems(doc.value, ids);
      clearSelection();
      prune();
      commit(gone.length === 1 ? 'Delete' : `Delete ${ids.length} items`);
      return gone;
    },
    /** Change settings of a curve, wall or group live; `name` makes it an undo step (a slider's release). */
    /**
     * Closes a curve into a loop, or opens it again (H2-9): one undo step. A loop takes only a profile lock, which goes
     * round it with no seam and no ends; why a curve can't be one goes in the message.
     */
    setCurveClosed(curveId, on) {
      const d = doc.value, c = getCurve(d, curveId);
      if (!c || !!c.closed === !!on) return false;
      const why = on ? loopProblem(d, curveId) : null;
      if (why) { ui.message = why; return false; }
      c.closed = !!on;
      commit(on ? 'Close the Loop' : 'Open the Loop');
      return true;
    },
    setProps(kind, id, props, name = null) {
      const d = doc.value;
      const it = kind === 'curve' ? getCurve(d, id) : kind === 'wall' ? getWall(d, id) : kind === 'guide' ? getGuide(d, id) : kind === 'tube' ? getTube(d, id) : kind === 'ribbon' ? getRibbon(d, id) : kind === 'scalp' ? getScalp(d, id) : getGroup(d, id);
      if (!it) return;
      Object.assign(it, props);
      if (name) commit(name); else changed();
    },
    commitProps(name) { commit(name); },
    /**
     * A group's root or shade colour (B6): '#rrggbb', or null to take it away (worked out from the group's colour
     * again). Live, or one undo step when named.
     */
    setGroupColour(groupId, key, hex, name = null) {
      const g = getGroup(doc.value, groupId);
      if (!g || (key !== 'root' && key !== 'shade')) return;
      if (hex) g[key] = hex; else delete g[key];
      if (name) commit(name); else changed();
    },
    newGroup() {
      const g = addGroup(doc.value);
      sel.group = g.id;
      commit(`Add ${g.name}`);
      return g;
    },
    /** Move the selected curves (with their walls) into a group. */
    moveToGroup(groupId) {
      const d = doc.value;
      const curves = new Set(sel.curves);
      for (const c of d.curves) if (curves.has(c.id)) c.group = groupId;
      for (const w of d.walls) if (curves.has(w.a) || curves.has(w.b)) w.group = getCurve(d, w.a).group;
      for (const u of d.tubes || []) if (curves.has(u.curve)) u.group = groupId;
      for (const r of d.ribbons || []) if (curves.has(r.curve)) r.group = groupId;
      for (const k of d.meshes || []) if (sel.meshes.includes(k.id)) k.group = groupId;
      commit(`Move to ${getGroup(d, groupId)?.name}`);
    },

    // ---- undo ----
    undo() {
      if (ui.drawing) api.finishDrawing();
      const d = history.undo();
      if (!d) return false;
      doc.value = d;
      prune();
      save();
      changed();
      return true;
    },
    redo() {
      const d = history.redo();
      if (!d) return false;
      doc.value = d;
      prune();
      save();
      changed();
      return true;
    },

    // ---- files ----
    /** The text of the document as saved. */
    saveText() { if (ui.drawing) api.finishDrawing(); return serializeDocument(doc.value); },
    /** Open a document from text; the current one is replaced and the undo list starts over. → { ok, errors } */
    open(text) {
      const r = parseDocument(text);
      if (!r.ok) { ui.message = `Not a hair document: ${r.errors[0]?.path} ${r.errors[0]?.message}`.trim(); return r; }
      doc.value = r.document;
      ui.drawing = null; stopExtending(); lattice = null; ui.lattice = null;
      clearSelection();
      sel.group = null;
      history.reset(doc.value);
      save();
      changed();
      return r;
    },
    /** Start a new, empty document (an undo step, so it can be taken back). */
    /** A new document blocked out: Fringe, Sides and Back groups and the crown (`placed`, fitted by the viewport). */
    blockOut(placed) {
      doc.value = fillDefaults(blockOutDocument(placed));
      ui.drawing = null; stopExtending(); lattice = null; ui.lattice = null;
      clearSelection();
      sel.group = doc.value.groups[0].id;
      commit('Block out');
      if (!placed) ui.message = 'The crown couldn’t be fitted: add it with Crown';
    },
    /** A new document from a stored one (a sample): the undo list keeps the step. */
    openAsNew(text, name = 'Open sample') {
      const r = parseDocument(text);
      if (!r.ok) { ui.message = `Not a hair document: ${r.errors[0]?.path || ''} ${r.errors[0]?.message || ''}`.trim(); return false; }
      doc.value = r.document;
      ui.drawing = null; stopExtending(); lattice = null; ui.lattice = null;
      clearSelection();
      commit(name);
      return true;
    },
    /** Whether nothing is being dragged just now: the document is as the last step left it, or hasn't changed for a while. */
    settled: () => performance.now() - touched > REST || history.at(doc.value),
    /** The document changed as a whole, by somebody who worked on a copy of it (an agent), as one undo step. The selection stays, as far as it is still there. */
    replaceWith(next, name) {
      if (ui.drawing) api.finishDrawing();
      if (!history.at(doc.value)) commit('Edit'); // what was changed before it and never made a step
      doc.value = next;
      lattice = null; ui.lattice = null;
      prune();
      commit(name);
    },
    clearAll() {
      doc.value = fillDefaults(newDocument());
      ui.drawing = null; stopExtending(); lattice = null; ui.lattice = null;
      clearSelection();
      sel.group = null;
      commit('New document');
    },
  };
  changed();
  return api;
}

function restore(storage, key = AUTOSAVE_KEY) {
  try {
    const text = storage?.getItem(key);
    if (!text) return null;
    const r = parseDocument(text);
    return r.ok ? r.document : null;
  } catch { return null; }
}
