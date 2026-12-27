<script setup lang="ts">
// VRMXA Hair Editor 2.0 (web): the editor's one screen in a dark modelling-studio frame.
//   menu bar (File, Edit, Curves, Meshes, Guides, Reference, Preview, Settings, Help) · glass outliner on the left
//   (Locks, Meshes, Guides, Ref) · the viewport full-bleed behind, with the workspace strip, view icons, the view cube,
//   the tool strip with its keys, the hints, the three mesh brushes and the budget readout · attribute panel on the right
//   (Main, Display, Materials) · status bar.
// The editing is 1.0's (editor.js and src/core, unchanged). New in 2.0 here: a generated hair opened as a guide
// (H2-32) and shaped with brushes, reference pictures (H2-1), drawing onto the generated hair, and the mesh budget
// readout (H2-22).
import { ref, reactive, computed, shallowRef, watch, onMounted, onBeforeUnmount, nextTick, inject, type Component } from 'vue';
import Slider from '@/components/Slider.vue';
import Segmented from '@/components/Segmented.vue';
import Toggle from '@/components/Toggle.vue';
import ColourRow from '@/components/ColourRow.vue';
import Icon from '@/components/Icon.vue';
import { SCENE_SUN, previewLightOf } from '@/stage/framing.js';
import { pace } from '@/stage/pace.js';
import { napOf } from '@/stage/nap.js';
import MenuBar from '@/components/MenuBar.vue';
import type { Menu } from '@/components/MenuBar.vue';
import ViewCube from './components/ViewCube.vue';
import { curtainRows } from './tables/curtain.js';
import { alongRows, alongUi } from './tables/along.js';
import { bonesRows } from './tables/bones.js';
import { helpRows } from './tables/help.js';
import FormRows from './components/FormRows.vue';
import { getMesh, meshWhy, lockWhy } from './core/meshItem.js';
import { LIBRARY, KINDS, ACCESSORY_LIMITS, getAccessory } from './core/accessory.js';
import { accessoryItem, accessoryGlb, headOnly } from './core/accessoryItem.js';
import { lockFrame } from './core/accessoryFollow.js';
import { sampleCurves } from './core/wall.js';
import { getMesh as meshOf } from './core/meshItem.js';
import Walkthrough from '@/components/Walkthrough.vue';
import RadialMenu from './components/RadialMenu.vue';
import { WALKTHROUGH, HELP_TOPICS } from './help/topics.js';
import { sliceAt, ringInside, radiusFor } from './help/radial.js';
import { layout, DOCK_LIMITS, dragSize, clampTo, folds, setFold } from './folds.js';
import Viewport from './viewport/Viewport.vue';
import { PROFILES, LIFT_LIMITS } from './core/tube.js';
import { withOwnProfile, withoutOwnProfile, ownProfileNameProblem } from './core/profiles.js';
import { ownProfiles, saveOwnProfiles } from './ownProfiles.js';
import { tubesOn, tubesOfGroup, tipsOf } from './core/tips.js';
import { cutReach, suggestCut, CUT_SLOPE } from './core/straightCut.js';
import { pointsAround, curvedEdges, stepOf, segmentsOf, SEG_LIMITS } from './core/segments.js';
import { wavesOf } from './core/waves.js';
import { lengthsOf, LENGTH_DEFAULTS, LENGTH_LIMITS } from './core/length.js';
import { LOOK_DEFAULTS, OUTLINE_DEFAULTS, SHADE_DEFAULTS, STRAND_DEFAULTS, LINE_LIMITS, LINE_TAPER, groupLine } from './core/look.js';
import { springValues } from './core/springs.js';
import { SPLIT_DEFAULTS } from './core/ribbon.js';
import { SPRING_DEFAULTS } from '@hair-locks';
import { rootHexOf, shadeHexOf } from './core/rig.js';
import { PROPORTIONAL_DEFAULTS, PROPORTIONAL_LIMITS, FALLOFF_NAMES } from './core/proportional.js';
import { generateSample } from './samples/generate.js';
import { convertDocument } from './core/convert.js';
import { eyeCheck, clearEyes } from './core/eyes.js';
import { headSurface } from './core/scalp.js';
import { ROOT_BRUSH, ROOT_LIMITS, areaSize, rootsOutside } from './core/roots.js';
import { LICENCES } from '@/licences.js';
import { hairItem, hairGlb, documentFromItem } from './core/export.js';
import { useAgent } from './useAgent';
import { createLiveBuild } from './core/liveBuild.js';
import { serializeDocument, getCurve, getWall, getGroup, getGuide, GROUP_COLORS, tubeOfCurve, ribbonOfCurve, curveTaken, newDocument, addGroup, fillDefaults, addCurve, addTube, parseDocument, LAYERS, layerOf, loopProblem } from './core/document.js';
import { chainsFromGlb, strandsFromGlb, addChainsToDocument } from './core/fromGenerated.js';
import * as THREE from 'three';
import { curlWay, createEditor } from './editor.js';
import { loadGenerated, describeGlb, fitToScalp, warpGuide, unwarpGuide, peelWarp } from './viewport/generated.js';
import { SIDES } from './viewport/references.js';
import { SKETCH, SKETCH_SIDES, makeStroke, readSketches } from './core/sketch.js';
import { SPEC_HEAD_BONE } from './viewport/stage.js';
import { fitAroundHead, placeOnSpec, betterPlacing, SPEC_HAIR } from './core/fitAround.js';
import { writeProject, readProject, projectFiles, projectFromFiles, licenceOf, withLicence, newId, stamp, folderName, iconOf } from './core/project.js';
import { createProjectStore } from './projectStore.js';
import { createPresetStore } from './presetStore.js';
import { BUILT_IN_ELEMENTS, builtInElement } from './core/presets.js';
import { parseElement, extractElement } from './core/element.js';
import { parseGlb, readAccessor } from '@vrmxa-core/glb.js';
import { APP_NAME, CREDIT_TEXT, CREDIT_URL } from './credit.js';
import { fromBase64 } from '@/base64.js';
import { nameOnceSaved } from '@/saving.js';
import { createHost, filesToText, filesFromText } from './host.js';
import { createHostApi } from './hostApi.js';
// Inside VRMX Studio for the web, the shell's module selector takes the title's place (the shell's src/shell.ts); built on
// its own, the editor shows its title as before.
const shell = inject<{ switcher: Component; active?: { value: string }; open?: (id: string) => void; provide?: (id: string, h: object) => () => void; handle?: (id: string) => Promise<any> } | null>('vrmx-studio-shell', null);
// A host's own controls in place of the page's (vrmx-studio HAIR-DESIGNER-MAC-PLAN §4): ?hosted=top,options,rail,dock,status
// leaves those parts out (`switcher` is the shell's selector; the shell keeps that list), and the viewport keeps the
// rest. The handle's setHosted changes it without a reload.
const HOSTED_PARTS = ['switcher', 'top', 'options', 'rail', 'outliner', 'display', 'dock', 'status'];
const hostedFrom = (parts: any) => (Array.isArray(parts) ? parts : String(parts || '').split(',')).map((x: string) => String(x).trim()).filter((x: string) => HOSTED_PARTS.includes(x));
const hostedParts = (shell as any)?.hosted ?? ref<string[]>(hostedFrom(typeof location !== 'undefined' ? new URLSearchParams(location.search).get('hosted') : ''));
const leftOut = (part: string) => hostedParts.value.includes(part);
// inside VRMX Studio's shell, the keys are this module's only while it is in front (the others stay mounted, hidden)
const inFront = () => !shell?.active || shell.active.value === 'hair';

// A visit opened by a link (?guide=, ?preset=, ?locks=1 …) shows that state and keeps nothing: the hairstyle kept in
// this browser, like the project (projectStore), is read but not written, so a test link never replaces the work here.
// (the shell's ?module= only says which module is in front: a visit by it keeps and restores the project as any other)
const linkVisit = typeof location !== 'undefined' && [...new URLSearchParams(location.search).keys()].some((k) => k !== 'renderer' && k !== 'module' && k !== 'hosted');
const ed: any = createEditor({ autosave: !linkVisit });
// a first visit (nothing kept from before) starts with the usual groups, empty and ready to draw into: the fringe, the
// mirrored side fringe and sides, the back, an under-layer (PRD H2-5) and accents
const STARTER = [
  { name: 'Fringe', color: '#7a5b2e' },
  { name: 'Side Fringe', color: '#6b4a3a', sym: true },
  { name: 'Sides', color: '#6b4a3a', sym: true },
  { name: 'Back', color: '#4d3a30' },
  { name: 'Under-layer', color: '#3f2f27' },
  { name: 'Accents', color: '#7a5b2e' },
];
function isBlank(d: any) { return d.curves.length === 0 && d.walls.length === 0 && d.groups.length <= 1 && !(d.crowns || []).length && !(d.tubes || []).length && !(d.meshes || []).length && !(d.accessories || []).length; }
if (isBlank(ed.document)) {
  const d = newDocument();
  d.groups[0].name = STARTER[0].name; d.groups[0].color = STARTER[0].color;
  for (const g of STARTER.slice(1)) { const x = addGroup(d, { name: g.name, color: g.color }); if (g.sym) x.sym = true; }
  ed.open(serializeDocument(fillDefaults(d)));
}
// the outliner's row tints: one label colour per row, as modelling tools colour their outliners (the hair colour itself is
// the group's colour, shown by its swatch and set in Materials)
const LABELS = ['#c0475f', '#8e5cc9', '#c9a24a', '#4fae6e', '#3fa3a3', '#4f74c9', '#8a8792'];
const labelOf = (i: number) => LABELS[i % LABELS.length];
const tool = ref('select');
const showWalls = ref(true);
const keepOut = ref(true); // keep drawn curves outside the body (B1)
// the root brush (H2-28): its size, Rub out, painting both sides at once, and the area shown whatever the tool
const rootBrush = reactive({ radius: ROOT_BRUSH.radius as number, erase: false, mirror: true, shown: false });
const mode = ref('walls');
const converted = ref<any[] | null>(null);
const view = ref<any>(null);
const docInput = ref<HTMLInputElement | null>(null);
const guideInput = ref<HTMLInputElement | null>(null);
const headInput = ref<HTMLInputElement | null>(null);
const refInput = ref<HTMLInputElement | null>(null);
const refSide = ref('front');
const leftTab = ref('locks');
const rightTab = ref('main');
// Materials: root and shade colours shown when asked for, or when some group has one of its own (B6); the document
// changes in place, so these read its revision
const rootShade = ref<boolean | null>(null);
const rootShadeShown = computed(() => { void ed.ui.revision; return rootShade.value ?? doc.value.groups.some((g: any) => g.root || g.shade); });
// the line's weight by group (H2-27): shown when asked for, or when a group has one of its own
const lineWeights = ref<boolean | null>(null);
const lineWeightsShown = computed(() => { void ed.ui.revision; return lineWeights.value ?? doc.value.groups.some((g: any) => groupLine(g) < 1); });
const rootOf = (g: any) => { void ed.ui.revision; return rootHexOf(g); };
const shadeOfGroup = (g: any) => { void ed.ui.revision; return shadeHexOf(g); };
const workspace = ref('locks');
const surface = ref('head');
const surfaces = [{ value: 'head', label: 'Head' }, { value: 'guide', label: 'Head + generated hair' }, { value: 'plane', label: '2D plane facing the view' }];
const openGroups = reactive<Record<string, boolean>>({});
const dialog = ref<string | null>(null); // 'about' | 'keys' | 'export' | 'new'
const info = reactive<any>({ backend: null, title: null, version: null, failed: '', clay: false, note: '', head: null });
const busy = ref(false);
const accent = '#63c7ff';
// the renderer: the engine's choice (WebGPU where the page has it, else WebGL), or one forced by ?renderer= (reloads)
const backendNames: Record<string, string> = { webgpu: 'WebGPU', webgl: 'WebGL', 'webgl-fallback': 'WebGL 2 (after a lost GPU)' };
const backends = [{ value: 'auto', label: 'Auto' }, { value: 'webgpu', label: 'WebGPU' }, { value: 'webgl', label: 'WebGL' }];
const backendChoice = (() => { const v = new URLSearchParams(location.search).get('renderer'); return v === 'webgpu' || v === 'webgl' ? v : 'auto'; })();
function setBackend(v: string) { const q = new URLSearchParams(location.search); if (v === 'auto') q.delete('renderer'); else q.set('renderer', v); location.search = q.toString(); }
const leftTabs = [['locks', 'Locks'], ['meshes', 'Meshes'], ['guides', 'Guides'], ['ref', 'Ref']];
const rightTabs = [['main', 'Main'], ['display', 'Display'], ['materials', 'Materials'], ['help', 'Help']];
// a pick or a change of workspace brings the properties forward, but never takes a reader out of Help (H2-30)
const toTab = (t: string) => { if (rightTab.value !== 'help') rightTab.value = t; };
const looks = [{ value: 'ghost', label: 'See-through' }, { value: 'solid', label: 'Solid' }, { value: 'wire', label: 'Wires' }];

// ---- the generated hair (H2-32) ----
const guide = shallowRef<any>(null);
const guideRev = ref(0); // its look or shape changed
const guideSelected = ref(false);
const sculpt = reactive({ kind: 'move', radius: 0.02, strength: 0.5, holdRoots: true });
// proportional editing (B13): a move drags the anchors near it; O switches it on and off
const proportional = reactive<any>({ ...PROPORTIONAL_DEFAULTS });
const falloffs = Object.entries(FALLOFF_NAMES).map(([value, label]) => ({ value, label }));
const moving = ref(false); // a move with proportional editing under way: its reach shown round the pointer
// what the brushes shape (B5): the generated hair in its workspace, else the locks' anchors
const sculptTarget = computed(() => (workspace.value === 'generated' ? 'guide' : 'locks'));
const sculptProps = computed(() => ({ ...sculpt, target: sculptTarget.value }));
const meshUndo: any[] = [];
const meshRedo: any[] = [];
const meshUndoN = ref(0);
async function openGuide(bytes: Uint8Array, name: string) {
  busy.value = true;
  try {
    const g = await loadGenerated(bytes, name);
    if (guide.value) { view.value?.stage?.removeGuide(guide.value.object); guide.value.dispose(); }
    meshUndo.length = 0; meshRedo.length = 0; meshUndoN.value = 0; lastWarp = null;
    guide.value = g;
    project.licences = withLicence(project.licences, licenceOf(g.info, name));
    place3.t = [0, 0, 0]; place3.r = [0, 0, 0]; place3.s = [1, 1, 1]; place3.u = 1; place3.fit = null; place3.fitted = '';
    guideRev.value++;
    guideSelected.value = true;
    ed.clearSelection();
    ed.sel.group = null;
    leftTab.value = 'meshes';
    workspace.value = 'generated';
    toTab('main');
    ed.ui.message = '';
  } catch (e: any) { ed.ui.message = `That file couldn't be opened as a hair: ${e?.message || e}`; } finally { busy.value = false; }
}
async function openExampleGuide() {
  const res = await fetch('/samples/hair-mesh.glb');
  if (!res.ok) { ed.ui.message = 'The example generated hair is missing from this build'; return; }
  await openGuide(new Uint8Array(await res.arrayBuffer()), 'hair-mesh.glb (example)');
}
function guideLook(o: any) { guide.value?.setLook(o); guideRev.value++; }
// the head's look: clay (a matte grey bust, as sculpting tools show a head) or its own textures in the engine's MToon
const headLook = ref(((v) => (v === 'textured' || v === 'clay' ? v : 'bust'))(localStorage.getItem('vrmxa-hair-editor:head-look')));
function setHeadLook(v: string) { headLook.value = v; try { localStorage.setItem('vrmxa-hair-editor:head-look', v); } catch { /* private mode */ } }
// the key light (B25): following the view as it always has, or staying put, turned round the character and raised, the
// engine's scene sun by default; a view setting, kept on this machine, never in the hairstyle
const LIGHT_KEY = 'vrmxa-hair-editor:preview-light';
const previewLight = reactive(previewLightOf(((v) => { try { return JSON.parse(v || 'null'); } catch { return null; } })(localStorage.getItem(LIGHT_KEY))));
let lightForVisit = false; // set by the address: not saved
function setPreviewLight(o: any) {
  Object.assign(previewLight, previewLightOf({ ...previewLight, ...o }));
  if (!lightForVisit) try { localStorage.setItem(LIGHT_KEY, JSON.stringify(previewLight)); } catch { /* private mode */ }
}
// the average colour of the generated hair's texture: its locks are made in it
function hairColourOf(g: any) {
  try {
    const img = g.picture;
    if (!img) return '#6b4a3a';
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const x = c.getContext('2d')!; x.drawImage(img, 0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data;
    let r = 0, gg = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
    if (!n) return '#6b4a3a';
    const h = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
    return `#${h(r)}${h(gg)}${h(b)}`;
  } catch { return '#6b4a3a'; }
}
// PRD H2-33: each spring chain of the generated hair becomes a profile lock (its centre line from the chain's joints, its
// width from the vertices those joints move), in Fringe, Sides and Back groups marked "(generated)"; one undo step.
// As strands (gap plan B17, the default): a lock per strand of nearby cards in each chain, each with its own chain
const asStrands = ref(true);
function locksFromGuide() {
  const g = guide.value;
  if (!g) { ed.ui.message = 'Open a generated hair first'; return; }
  try {
    const bytes = g.edited ? g.exportGlb() : g.bytes;
    const res: any = asStrands.value ? strandsFromGlb(bytes) : chainsFromGlb(bytes);
    // the locks land where the hair is shown: from the file's head, through its placement, into this head's space
    const hw = view.value?.headWorld();
    const K = new THREE.Matrix4();
    if (hw) {
      const placed = g.object.matrixAutoUpdate ? new THREE.Matrix4() : g.object.matrix.clone();
      K.copy(new THREE.Matrix4().fromArray(hw.matrix).invert()).multiply(placed).multiply(new THREE.Matrix4().fromArray(res.headWorld));
    }
    const grow = Math.cbrt(Math.abs(K.determinant())) || 1;
    const v = new THREE.Vector3();
    const chains = res.chains.map((c: any) => ({ ...c, points: c.points.map((p: number[]) => v.set(p[0], p[1], p[2]).applyMatrix4(K).toArray()), radii: c.radii.map((r: number) => r * grow) }));
    const r = parseDocument(ed.saveText());
    if (!r.ok) throw new Error('the hairstyle open now could not be read');
    const d = r.document;
    const n = addChainsToDocument(d, chains, { addGroup, addCurve, addTube }, { color: hairColourOf(g) });
    ed.openAsNew(serializeDocument(d), 'Locks from the generated hair');
    const by = (p: string) => chains.filter((c: any) => c.place === p).length;
    const how = res.strand ? ` as strands (cards within ${Math.round(res.strand * 1000)} mm put together; ${res.joints} joints)` : '';
    ed.ui.message = `${n.locks} locks made from the generated hair's ${new Set(chains.map((c: any) => c.from)).size} spring chains${how}: ${by('fringe')} fringe, ${by('sides')} sides, ${by('back')} back`;
    guideLook({ opacity: 0.25 });
    guideSelected.value = false;
    leftTab.value = 'locks'; workspace.value = 'locks';
  } catch (e: any) { ed.ui.message = `No locks: ${e?.message || e}`; }
}
// Fit to scalp: the generated hair pushed out of the head where it sits inside it (or touches it), and, with Snug, drawn
// in where it floats just above; one undo step (with the brushes' strokes); the exported GLB keeps its rig
const scalp = reactive({ margin: 0.002, snug: 0, reach: 0.03, result: '' });
async function fitScalp() {
  const g = guide.value;
  if (!g) { ed.ui.message = 'Open a generated hair first'; return; }
  busy.value = true;
  await new Promise((r) => setTimeout(r, 30)); // let "Working…" show: measuring the head takes a moment
  try {
    const field = view.value?.headField();
    if (!field) throw new Error('no head on the stage');
    const r = fitToScalp(g, field, { margin: scalp.margin, snug: scalp.snug, reach: scalp.reach });
    for (const rec of r.records) onStroke(rec);
    const total = g.vertCount;
    const left = r.tooDeep ? ` ${fmt(r.tooDeep)} more lie over ${Math.round(scalp.reach * 1000)} mm under the surface (in the open, behind a shoulder or an arm, or not fitted yet: try Fit to head first) and were left.` : '';
    scalp.result = r.pushed || r.snugged
      ? `Fitted to the scalp: ${fmt(r.pushed)} of ${fmt(total)} vertices pushed out of the head (up to ${(r.deepest * 1000).toFixed(1)} mm)${r.snugged ? `, ${fmt(r.snugged)} drawn in` : ''}.${left} Undo takes it back.`
      : `Already clear of the head: nothing moved.${left}`;
    ed.ui.message = scalp.result;
  } catch (e: any) { ed.ui.message = `Fit to scalp: ${e?.message || e}`; } finally { busy.value = false; }
}

// ---- the eye check: hair inside the eye sockets (core/eyes.js) ----
/** Check the eyes from seven angles round the head and select the locks in them; `move`: and move them clear. */
async function checkEyes(move = false) {
  const v = view.value;
  const eyes = v?.stage?.eyeParts();
  if (!eyes) { ed.ui.message = 'The eye check needs a head with eye whites (Spec, or a VRoid model): none were found on this head'; return; }
  busy.value = true;
  await new Promise((r) => setTimeout(r, 30)); // let "Working…" show: converting and looking from seven angles takes a moment
  try {
    const head = v.head, doc = ed.document;
    const convert = (d: any) => convertDocument(d, { head });
    const names = (locks: any[]) => { const n = locks.map((l: any) => l.name); return n.length > 4 ? `${n.slice(0, 4).join(', ')} and ${n.length - 4} more` : n.join(', '); };
    const seen = (l: any) => (l.eyes.length === 2 ? 'both eyes' : `the ${l.eyes[0]} eye`);
    const select = (locks: any[]) => ed.selectLocks({ curves: locks.filter((l: any) => l.kind === 'curve').flatMap((l: any) => l.curves), walls: locks.filter((l: any) => l.kind === 'wall').map((l: any) => l.id) });
    if (!move) {
      const r: any = eyeCheck(doc, convert(doc), eyes);
      if (r.clear) { ed.ui.message = `No hair in the eyes: checked from ${r.views.length} angles, ${r.views[0].angle}° to ${r.views[r.views.length - 1].angle}° round the head.`; return; }
      const movable = r.locks.filter((l: any) => l.movable), fixed = r.locks.filter((l: any) => !l.movable);
      if (movable.length) select(movable);
      const one = r.locks[0];
      ed.ui.message = `Hair in the eyes: ${names(r.locks)} (${r.locks.length === 1 ? `${seen(one)}, from ${one.angles.length} of ${r.views.length} angles, ${(one.gap * 1000).toFixed(1)} mm from the eye` : `seen from up to ${Math.max(...r.locks.map((l: any) => l.angles.length))} of ${r.views.length} angles`}).`
        + (movable.length ? ` ${movable.length === 1 ? 'It is' : 'They are'} selected: Move Hair Clear of the Eyes moves ${movable.length === 1 ? 'it' : 'them'} out to the side at eye height.` : '')
        + (fixed.length ? ` ${names(fixed)} can't be moved this way: edit ${fixed.length === 1 ? 'it' : 'them'} by hand.` : '');
      return;
    }
    const sf = v.scalpField(), surf = sf ? headSurface(sf) : null;
    // a moved anchor stays 2 mm off the head: at an eye the head's surface is the eye white, so a lock moved back can't sink into it
    const keepOut = surf ? (p: number[]) => {
      const c = surf.centre, d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], L = Math.hypot(d[0], d[1], d[2]);
      if (L < 1e-9) return p;
      const u = d.map((x) => x / L), rad = surf.radius(u);
      return rad && L < rad + 0.002 ? u.map((x, k) => c[k] + x * (rad + 0.002)) : p;
    } : undefined;
    const r: any = clearEyes(doc, { eyes, convert, keepOut });
    if (r.before.clear) { ed.ui.message = 'No hair in the eyes: nothing to move.'; return; }
    const n = ed.moveClearOfEyes(r.moves);
    const moved = r.locks.map((l: any) => `${l.name} ${Math.round(l.out * 1000)} mm out and ${l.way < 0 ? 'back' : 'forward'}`).join(', ');
    if (r.cleared) {
      ed.ui.message = `Moved clear of the eyes, checked from ${r.after.views.length} angles: ${moved} (${n} anchors at eye height, tapering above and below). Undo takes it back.`;
    } else {
      select(r.after.locks.filter((l: any) => l.movable));
      ed.ui.message = (n ? `Moved ${moved}, ` : '') + `but hair is still in the eyes: ${names(r.after.locks)}${n ? ' (selected)' : ''}.`
        + (r.unmovable.length ? ` ${names(r.unmovable)} can't be moved this way.` : '') + ' Edit it by hand' + (n ? ', or undo the move.' : '.');
    }
  } catch (e: any) { ed.ui.message = `Eye check: ${e?.message || e}`; } finally { busy.value = false; }
}

async function presetFromExample() {
  dialog.value = null;
  if (!guide.value || !/example/.test(guide.value.name)) await openExampleGuide();
  locksFromGuide();
}
// where the generated hair sits (Display › Transform): moved, turned about Spec's head bone, sized
// t: moved (m), r: turned (degrees), s: width/height/depth, u: overall size, all about the head bone (pivot), after the
// fit (a matrix from Fit to head, or null)
const place3 = reactive<any>({ t: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1], u: 1, fit: null, fitted: '' });
const placeMode = ref('move');
function pivotNow() { return view.value?.headWorld()?.position || [0, 1.3716, -0.0247]; }
const placement = computed(() => ({ t: [...place3.t], r: [...place3.r], s: place3.s.map((v: number) => v * place3.u), pivot: pivotNow(), fit: place3.fit }));
function applyPlace() { guide.value?.setPlacement(placement.value); }
function setPlace(k: 't' | 'r' | 's' | 'u', i: number, v: number) {
  if (k === 'u') place3.u = v; else place3[k][i] = v;
  applyPlace();
}
function onPlace(pl: any) { place3.t = pl.move; place3.r = pl.turn; place3.s = pl.size; place3.u = 1; applyPlace(); }
// Fit to head's reshaping (the lengths kept) is made under the fit's placement, so Reset and a second Fit to head take
// it out before changing the placement: whole if nothing has changed the hair since, else only its own move, keeping
// the later edits (Fit to scalp, the brushes). Undone already (Undo hair change), there is nothing to take out.
let lastWarp: any = null;
function dropWarp() {
  const w = lastWarp; lastWarp = null;
  const g = guide.value;
  if (!w || !g) return false;
  const at = meshUndo.indexOf(w.records[0]);
  meshRedo.length = 0; // a redo made under the fit's placement would land wrongly without it
  if (at >= 0) {
    const later = meshUndo.slice(at + w.records.length);
    if (later.length || !unwarpGuide(g, w)) peelWarp(g, w, later);
    meshUndo.splice(at, w.records.length);
  }
  meshUndoN.value = meshUndo.length; guideRev.value++;
  return at >= 0;
}
function resetPlace() { dropWarp(); place3.t = [0, 0, 0]; place3.r = [0, 0, 0]; place3.s = [1, 1, 1]; place3.u = 1; place3.fit = null; place3.fitted = ''; guide.value?.setPlacement(null); }
// Spec's head (the body generated hair is made for), measured in its head bone's space over the region the viewport
// measures any head in (above the neck, within 20 cm of the bone's axis), from spec.vrm: its box, and its head bone
const SPEC_HEAD_BOX = { min: [-0.1088, -0.0199, -0.1097], max: [0.1088, 0.2064, 0.1137] };
const SPEC_HEAD = { t: [0, 1.3715633, -0.0247110], q: [0.0054043, 0, 0, 0.9999855] };
// Fit to head, in two steps (three for a hair made off the body):
// 0. a hair that isn't where HairDeck puts one on Spec (a TRELLIS.2 mesh, centred on the origin and a metre tall) is
//    first moved and sized, one size, to where HairDeck puts one, by its top and the band below it (core/fitAround.js
//    placeOnSpec; run 3's gap 4), lined up by its crown, or by the front of its fringe where the crown's fit fails (a
//    high ponytail, whose top is the tie: betterPlacing);
// 1. moved from Spec's head bone to this head's, its box's middle onto this head's, and sized per axis by how this head's
//    box compares with Spec's (a no-op on Spec itself, the body HairDeck is given);
// 2. fitted around the head (gap plan A1): the hair's own inner shell over the scalp is measured and a move and a size
//    (one, or width, height and depth) found that put it on the head's surface plus a gap (core/fitAround.js).
// The handles and sliders then work from there; Fit to scalp tidies what is still inside.
const fitOpts = reactive({ axes: true, gap: 0.003, lengths: true });
async function fitToHead() {
  const g = guide.value, hw = view.value?.headWorld(), box = view.value?.head?.box;
  if (!g || !hw || !box) { ed.ui.message = 'Open a generated hair, with a head on the stage, to fit it'; return; }
  const ext = (b: any, k: number) => b.max[k] - b.min[k], mid = (b: any, k: number) => (b.max[k] + b.min[k]) / 2;
  const k = [0, 1, 2].map((i) => ext(box, i) / ext(SPEC_HEAD_BOX, i));
  const Hspec = new THREE.Matrix4().compose(new THREE.Vector3(...SPEC_HEAD.t), new THREE.Quaternion(...SPEC_HEAD.q).normalize(), new THREE.Vector3(1, 1, 1));
  const base = new THREE.Matrix4().fromArray(hw.matrix)
    .multiply(new THREE.Matrix4().makeTranslation(mid(box, 0), mid(box, 1), mid(box, 2)))
    .multiply(new THREE.Matrix4().makeScale(k[0], k[1], k[2]))
    .multiply(new THREE.Matrix4().makeTranslation(-mid(SPEC_HEAD_BOX, 0), -mid(SPEC_HEAD_BOX, 1), -mid(SPEC_HEAD_BOX, 2)))
    .multiply(Hspec.invert());
  dropWarp();
  // the hair's own points, under no placement: is it where HairDeck puts a hair on Spec?
  g.object.updateMatrixWorld(true);
  const own: number[] = [], ov = new THREE.Vector3(), toOwn = g.object.matrixWorld.clone().invert(), rel = new THREE.Matrix4();
  for (const m of g.meshes) {
    const pos = m.geometry.attributes.position, step = pos.count > 60000 ? 2 : 1;
    rel.multiplyMatrices(toOwn, m.matrixWorld);
    for (let i = 0; i < pos.count; i += step) { ov.fromBufferAttribute(pos, i).applyMatrix4(rel); own.push(ov.x, ov.y, ov.z); }
  }
  let onSpec = placeOnSpec(own);
  const unplaced = base.clone();
  const placeBy = (p: any) => {
    base.copy(unplaced);
    if (p) base.multiply(new THREE.Matrix4().fromArray(p.matrix));
    place3.fit = base.toArray();
    applyPlace();
  };
  place3.t = [0, 0, 0]; place3.r = [0, 0, 0]; place3.s = [1, 1, 1]; place3.u = 1;
  placeBy(onSpec);
  const pc = (v: number) => `${Math.round(v * 100)} %`;
  const placedBy = () => {
    if (!onSpec) return '';
    const off = onSpec.was.top - SPEC_HAIR.top;
    const by = onSpec.anchor === 'front' ? ' by the front of its fringe (lined up by its crown, the fit stopped at a limit: the top of a high ponytail or bun is the tie)' : '';
    return `It wasn't on the head (its top ${Math.abs(Math.round(off * 1000))} mm ${off < 0 ? 'below' : 'above'} where a generated hair's is), so it was first moved there${by} and sized to ${pc(onSpec.scale)}. `;
  };
  let placed = placedBy();
  busy.value = true;
  await new Promise((r) => setTimeout(r, 30)); // let "Working…" show: measuring the head takes a moment
  try {
    const field = view.value?.headField();
    if (!field) throw new Error('no head on the stage');
    const fitHere = () => {
      g.object.updateMatrixWorld(true);
      const pts: number[] = [], v = new THREE.Vector3();
      for (const m of g.meshes) {
        const pos = m.geometry.attributes.position;
        const step = pos.count > 60000 ? 2 : 1;
        for (let i = 0; i < pos.count; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); pts.push(v.x, v.y, v.z); }
      }
      return fitAroundHead(pts, field, { axes: fitOpts.axes, gap: fitOpts.gap });
    };
    let f = fitHere();
    // placed off the body: also try lining it up by the front of its fringe, and keep that only if the crown's fit failed
    const front = onSpec && placeOnSpec(own, { anchor: 'front' });
    if (front) {
      placeBy(front);
      const ff = fitHere();
      if (betterPlacing(f, ff) === 'front') { onSpec = front; f = ff; placed = placedBy(); } else placeBy(onSpec);
    }
    if (!f) {
      place3.fitted = `${placed}Moved onto this head (width ${pc(k[0])}, height ${pc(k[1])}, depth ${pc(k[2])} of Spec's). It covers too little of the scalp to fit around it.`;
    } else if (f.kept) {
      place3.fitted = `${placed}Moved onto this head. It already sat around it better than a fit would (${pc(f.before.inside)} of the scalp inside, up to ${Math.round(f.before.deepest * 1000)} mm), so it was left at its size. Fit to scalp tidies the rest.`;
    } else {
      const fit = new THREE.Matrix4().fromArray(f.matrix).multiply(base).toArray();
      const put = () => { place3.fit = fit; applyPlace(); };
      let kept = '';
      if (fitOpts.lengths) {
        // the lengths kept: the scalp takes the fit, each card's free length moves with its root (one undo step)
        const w = warpGuide(g, field, f.matrix, put);
        for (const rec of w.records) onStroke(rec);
        lastWarp = w;
        kept = ` The lengths kept their shape (${fmt(w.free)} of ${fmt(g.vertCount)} vertices only moved with their roots); Undo hair change gives the plain fit.`;
      } else put();
      const mm = (x: number) => `${Math.round(x * 1000)} mm`;
      const size = fitOpts.axes ? `width ${pc(f.size[0])}, height ${pc(f.size[1])}, depth ${pc(f.size[2])}` : `size ${pc(f.size[0])}`;
      place3.fitted = `${placed}Fitted around the head: ${size}, moved ${f.move.map(mm).join(' / ')} (x / y / z). Inside the head before: ${pc(f.before.inside)} of the scalp (up to ${mm(f.before.deepest)}); after: ${pc(f.after.inside)} (up to ${mm(f.after.deepest)}).${kept} Fit to scalp tidies the rest.`;
    }
  } catch (e: any) { place3.fitted = `Fit to head: ${e?.message || e}`; } finally { busy.value = false; }
  ed.ui.message = place3.fitted;
}
function closeGuide() {
  cardsPicked.value = 0;
  if (!guide.value) return;
  view.value?.stage?.removeGuide(guide.value.object);
  guide.value.dispose();
  guide.value = null; guideSelected.value = false; surface.value = 'head';
  if (tool.value === 'sculpt' && (sculpt.kind === 'cards' || workspace.value === 'generated')) tool.value = 'select';
}
// ---- the generated hair's cards (gap plan B15): pick them with Select Cards, then delete or shorten them ----
const cardsPicked = ref(0);
const cardKeep = ref(0.7);
function deleteCards() {
  const g = guide.value;
  if (!g || !cardsPicked.value) return;
  const n = cardsPicked.value;
  const recs = g.deleteCards();
  if (!recs) { ed.ui.message = 'That would delete every card: keep at least one'; return; }
  for (const rec of recs) onStroke(rec);
  cardsPicked.value = 0;
  ed.ui.message = `Deleted ${n} card${n === 1 ? '' : 's'} of the generated hair. Undo hair change brings ${n === 1 ? 'it' : 'them'} back.`;
}
function shortenCards() {
  const g = guide.value;
  if (!g || !cardsPicked.value) return;
  const r = g.shortenCards(cardKeep.value);
  if (!r) { ed.ui.message = 'These cards can\'t be shortened: their rows can\'t be read'; return; }
  for (const rec of r.records) onStroke(rec);
  g.relightCards();
  ed.ui.message = `Shortened to ${Math.round(cardKeep.value * 100)} % of their length${r.skipped ? ` (${r.skipped} could not be)` : ''}.`;
}
function onStroke(rec: any) { meshUndo.push(rec); meshRedo.length = 0; meshUndoN.value = meshUndo.length; guideRev.value++; }
function undoStroke() { const r = meshUndo.pop(); if (!r) return; meshRedo.push(view.value.restoreStroke(r)); meshUndoN.value = meshUndo.length; guideRev.value++; }
function redoStroke() { const r = meshRedo.pop(); if (!r) return; meshUndo.push(view.value.restoreStroke(r)); meshUndoN.value = meshUndo.length; guideRev.value++; }
function exportGuide() {
  if (!guide.value) return;
  // where it is shown, fit and all: the file then fits the head without the editor
  const placed = guide.value.placed;
  const bytes = guide.value.exportGlb({ bake: true, walls: false });
  const hidden = guide.value.triCount - describeGlb(bytes).tris;
  download(bytes, `${fileName(guide.value.name.replace(/\.(glb|vrm).*$/i, ''))}-${placed ? 'fitted' : 'edited'}.glb`, 'model/gltf-binary');
  ed.ui.message = (placed ? 'Exported with its fit baked in: the file sits where it is shown here.' : 'Exported with its brush and scalp edits.')
    + (hidden > 0 ? ` ${fmt(hidden)} triangles hidden inside its cards were left out.` : '');
}
const guideInfo = computed<any>(() => { guideRev.value; return guide.value ? guide.value.info : null; });

// ---- reference pictures (H2-1) ----
const refsRev = ref(0);
const refs = computed<any>(() => { refsRev.value; return view.value?.references?.settings || null; });
const hasRefs = computed(() => !!refs.value && SIDES.some((s: string) => refs.value[s]?.url));
const refOwnView = ref(true);
const refFiles: Record<string, { bytes: Uint8Array, type: string, name: string }> = {}; // the pictures' own bytes, for the project
function pickReference(side: string) { refSide.value = side; openFile('reference'); }
async function setReference(side: string, file: File | null) {
  const r = view.value?.references;
  if (!r) return;
  if (!file) { await r.set(side, ''); delete refFiles[side]; refsRev.value++; return; }
  const url = URL.createObjectURL(file);
  try { await r.set(side, url, file.name); refFiles[side] = { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type, name: file.name }; } catch { ed.ui.message = 'That picture couldn\'t be read'; }
  refsRev.value++;
  leftTab.value = 'ref';
}
const dragOver = ref<string | null>(null);
function onDrop(side: string, e: DragEvent) { dragOver.value = null; const f = e.dataTransfer?.files?.[0]; if (f && f.type.startsWith('image/')) setReference(side, f); }
async function onDropAnywhere(e: DragEvent) {
  const f = e.dataTransfer?.files?.[0];
  if (!f) return;
  if (f.type.startsWith('image/')) { await setReference(SIDES.includes(cam.side) ? cam.side : 'front', f); return; }
  if (/\.(glb|vrm)$/i.test(f.name)) { await openGuide(new Uint8Array(await f.arrayBuffer()), f.name); return; }
  if (/\.vrmxw$/i.test(f.name)) {
    const r = await documentFromItem(new Uint8Array(await f.arrayBuffer()));
    if (r.ok) ed.open(serializeDocument(r.document)); else ed.ui.message = r.message;
    return;
  }
  if (/\.json$/i.test(f.name)) { ed.open(await f.text()); return; }
  if (/\.zip$/i.test(f.name)) { await openProjectBytes(new Uint8Array(await f.arrayBuffer())); return; }
  ed.ui.message = `${f.name}: drop a hair project (.zip), a .glb or .vrm hair, a hairstyle (.json or .vrmxw) or a picture`;
}
function refUpdate(side: string, o: any) { view.value?.references?.update(side, o); refsRev.value++; }
function setOwnView(v: boolean) { refOwnView.value = v; if (view.value?.references) view.value.references.onlyOwnView = v; }

// ---- sketches (H2-31, core/sketch.js) ----
// Strokes drawn with the Sketch tool to plan the hairstyle over the pictures: the project's, not the hairstyle's, so they
// undo apart from it (⌘Z while sketching) and never reach the item. Each change replaces `strokes`, which the viewport
// watches.
const sketch = reactive({ strokes: [] as any[], colour: SKETCH.colours[0] as string, width: SKETCH.width as number, mode: 'pen', ownView: true, shown: true });
const sketchUndo: any[][] = [], sketchRedo: any[][] = [];
const sketchRev = ref(0);
let eraseFrom: any[] | null = null;
function setStrokes(next: any[], { record = true } = {}) {
  if (record) { sketchUndo.push(sketch.strokes); if (sketchUndo.length > 200) sketchUndo.shift(); sketchRedo.length = 0; }
  sketch.strokes = next; sketchRev.value++;
}
function onSketch(ev: any) {
  if (ev.type === 'add') {
    const k = makeStroke(ev.points, { side: ev.side, colour: sketch.colour, width: sketch.width });
    if (k) setStrokes([...sketch.strokes, k]);
  } else if (ev.type === 'begin') eraseFrom = sketch.strokes;
  else if (ev.type === 'erase') { const gone = new Set(ev.ids); sketch.strokes = sketch.strokes.filter((x: any) => !gone.has(x.id)); sketchRev.value++; }
  else if (ev.type === 'end') {
    if (eraseFrom && eraseFrom.length !== sketch.strokes.length) { sketchUndo.push(eraseFrom); sketchRedo.length = 0; ed.ui.message = `Rubbed out ${plural(eraseFrom.length - sketch.strokes.length, 'stroke')}`; }
    eraseFrom = null;
  }
}
function undoSketch() { const prev = sketchUndo.pop(); if (!prev) return false; sketchRedo.push(sketch.strokes); sketch.strokes = prev; sketchRev.value++; return true; }
function redoSketch() { const next = sketchRedo.pop(); if (!next) return false; sketchUndo.push(sketch.strokes); sketch.strokes = next; sketchRev.value++; return true; }
/** The strokes seen from the view as it is. */
const sketchesSeen = () => sketch.strokes.filter((x: any) => view.value?.sketchShows(x));
function clearSketches(all = false) {
  const gone = new Set((all ? sketch.strokes : sketchesSeen()).map((x: any) => x.id));
  if (!gone.size) { ed.ui.message = all ? 'There are no sketches' : 'No sketches are seen from here'; return; }
  setStrokes(sketch.strokes.filter((x: any) => !gone.has(x.id)));
  ed.ui.message = `Cleared ${gone.size === 1 ? 'a sketch' : `${gone.size} sketches`} (⌘Z with the Sketch tool brings ${gone.size === 1 ? 'it' : 'them'} back)`;
}
/** Each sketch seen from here traced onto the head as a lock, in one step, then Select; the sketches stay, to compare. */
function traceSketches() {
  if (!sketch.shown) { ed.ui.message = 'The sketches are hidden: tick Show (or Reference › Show Sketches) to trace them'; return; }
  const seen = sketchesSeen();
  if (!seen.length) { ed.ui.message = sketch.strokes.length ? 'No sketches are seen from here: turn to the side they were drawn from' : 'Sketch some lines first (K), then trace them into locks'; return; }
  const lists = view.value?.traceSketches(seen) || [];
  const made = ed.addStrokes(lists.map((l: any) => l.anchors), { view: (SKETCH_SIDES as any)[seen[0].side] });
  if (!made.length) return;
  // on to Select, to shape the new locks; there ⌘Z takes the trace back (under the Sketch tool it takes back strokes)
  tool.value = 'select';
  ed.ui.message = `Traced ${made.length === 1 ? 'a sketch into a lock' : `${made.length} sketches into locks`}: the sketches stay, to compare (Reference › Show Sketches hides them)`;
}

// ---- files ----
// the host (src/host.js): the browser, unless VRMX Studio on the Mac has replaced a part through the handle's setHost
const host = createHost();
// a host that keeps projects itself (the Mac app's Library): File offers Save, Save As… and the ZIP beside them
const hostSaves = ref(false);
function download(bytes: BlobPart, name: string, type: string) { host.download(bytes, name, type); }
// a file of a kind, opened by the host: the browser clicks the kind's file input, whose change handler takes it on
const fileKinds: Record<string, { accept: string; input: () => HTMLInputElement | null; take: (f: File) => any }> = {
  doc: { accept: '.zip,application/zip,.json,application/json,.vrmxw,.glb,.vrm', input: () => docInput.value, take: (f) => openDocFile(f) },
  guide: { accept: '.glb,.vrm,model/gltf-binary', input: () => guideInput.value, take: async (f) => openGuide(new Uint8Array(await f.arrayBuffer()), f.name) },
  head: { accept: '.vrm,.glb', input: () => headInput.value, take: (f) => openHeadFile(f) },
  reference: { accept: 'image/*', input: () => refInput.value, take: (f) => setReference(refSide.value, f) },
};
function openFile(kind: string) {
  const k = fileKinds[kind];
  if (!k) throw new Error(`no file kind ${kind}: ${Object.keys(fileKinds).join(', ')}`);
  return host.openFile(kind, { accept: k.accept, input: k.input(), take: (f: File | null) => (f ? k.take(f) : undefined) });
}
/** A file input's change: its file goes on as the host's would. */
function fromInput(kind: string, e: Event) { const t = e.target as HTMLInputElement; const f = t.files?.[0] || null; t.value = ''; if (f) return fileKinds[kind].take(f); }
const fileName = (s: string) => (s.trim() || 'hair').replace(/[^\w.-]+/g, '-').toLowerCase();
async function newFrom(kind: string) {
  if (kind === 'blockout') ed.blockOut(view.value?.fitCrown());
  else if (kind === 'sample') ed.openAsNew((await import('./samples/sample-hair.json?raw')).default, 'Open the sample hair');
  else ed.clearAll();
  dialog.value = null;
  leftTab.value = 'locks';
  workspace.value = 'locks';
}
function saveHairstyle() { download(ed.saveText(), 'hair.vrmxa-hair.json', 'application/json'); }

// ---- the Preset Library's elements and your own presets (gap plan B14, PRD H2-16) ----
// Elements are added to the hairstyle open now (core/element.js); the built-in ones are ours (core/presets.js). Your own,
// hairstyles and elements, are kept in this browser (presetStore.js) with their pictures and the licence records of the
// project they came from. Pictures of the built-in ones are drawn by the stage the first time the library opens, one at
// a time behind the dialog, and kept for the visit.
const presetStore = createPresetStore();
const custom = shallowRef<any[]>([]);
const thumbs = reactive<Record<string, string>>({}); // 'b:<id>' built-in, 'c:<id>' yours, 'h:sample' → picture URL
const presetForm = reactive({ name: '', from: 'front', busy: false, note: '' });
const pictureFroms = [{ value: 'front', label: 'Front' }, { value: 'back', label: 'Back' }, { value: 'left', label: 'Side' }];
let sampleText = '';
async function sampleDoc() {
  sampleText ||= (await import('./samples/sample-hair.json?raw')).default;
  return parseDocument(sampleText).document;
}
const pngUrl = (png: Uint8Array) => URL.createObjectURL(new Blob([png as BlobPart], { type: 'image/png' }));
/** A document's picture as the stage draws an item's (B14: from the front, back or side), or null. */
async function pictureOf(d: any, from: string): Promise<Uint8Array | null> {
  try { return (await view.value?.thumbnail(hairGlb(d).glb, { size: 160, from })) || null; } catch { return null; }
}
let drawingThumbs = false;
async function drawBuiltInThumbs() {
  if (drawingThumbs || !view.value) return;
  drawingThumbs = true;
  try {
    const s = await sampleDoc();
    const todo: [string, () => any, string][] = [['h:sample', () => s, 'front'], ...BUILT_IN_ELEMENTS.map((p) => [`b:${p.id}`, () => builtInElement(p.id, s), p.view] as [string, () => any, string])];
    for (const [key, make, from] of todo) {
      if (dialog.value !== 'new') break; // closed: the rest next time
      if (thumbs[key]) continue;
      const png = await pictureOf(make(), from);
      if (png) thumbs[key] = pngUrl(png);
    }
  } finally { drawingThumbs = false; }
}
async function refreshCustom() {
  custom.value = await presetStore.list();
  for (const r of custom.value) if (r.thumbnail && !thumbs[`c:${r.id}`]) thumbs[`c:${r.id}`] = pngUrl(r.thumbnail);
}
watch(dialog, (d) => { if (d === 'new') { presetForm.note = ''; refreshCustom(); drawBuiltInThumbs(); } });
const customHairstyles = computed(() => custom.value.filter((r) => r.kind === 'hairstyle'));
const customElements = computed(() => custom.value.filter((r) => r.kind === 'element'));
/** What Save as Element would keep, or why there is nothing to keep. */
const elementPick = computed(() => {
  if (dialog.value !== 'new') return { ok: false, why: '', name: '' }; // worked out only while the library is open
  void ed.ui.revision; void ed.sel.curves.length; void ed.sel.walls.length; void ed.sel.group;
  const s = ed.elementSelection();
  if (!s) return { ok: false, why: 'Select a group, or locks in one, to save it as an element' };
  const r: any = extractElement(ed.document, s); // (not ed.selectionElement: that finishes a curve being drawn)
  if (r.error) return { ok: false, why: r.error.charAt(0).toUpperCase() + r.error.slice(1) };
  const n = r.element.curves.length, g = r.element.groups.map((x: any) => x.name).join(', ');
  return { ok: true, why: s.curves ? `${n} selected curve${n === 1 ? '' : 's'} of ${g}` : `The group ${g} (${n} curve${n === 1 ? '' : 's'})`, name: s.curves ? '' : r.element.groups[0].name };
});
function takeLicences(list: any[]) { for (const l of list || []) project.licences = withLicence(project.licences, l); }
function afterPreset() { dialog.value = null; leftTab.value = 'locks'; workspace.value = 'locks'; }
async function addBuiltIn(id: string) {
  const p = BUILT_IN_ELEMENTS.find((x) => x.id === id)!;
  if (ed.addElement(builtInElement(id, await sampleDoc()), p.name)) afterPreset();
}
function useCustom(r: any) {
  if (r.kind === 'hairstyle') { if (!ed.openAsNew(r.text, `Open ${r.name}`)) return; }
  else {
    const e = parseElement(r.text);
    if (e.error) { ed.ui.message = `${r.name}: ${e.error}`; return; }
    if (!ed.addElement(e.element, r.name)) return;
  }
  takeLicences(r.licences); // hair traced from a generated hair keeps its records wherever it goes
  afterPreset();
}
async function saveCustom(kind: 'element' | 'hairstyle') {
  if (presetForm.busy) return;
  let d: any;
  if (kind === 'element') { const r = ed.selectionElement(); if (r.error) { presetForm.note = r.error; return; } d = r.element; }
  else d = parseDocument(ed.saveText()).document;
  const name = presetForm.name.trim() || (kind === 'element' ? elementPick.value.name || d.groups[0]?.name : '') || (kind === 'element' ? 'My element' : 'My hairstyle');
  presetForm.busy = true;
  try {
    const thumbnail = await pictureOf(d, presetForm.from);
    const rec = { id: newId(), kind, name, text: serializeDocument(d), thumbnail, licences: project.licences, created: stamp() };
    if (!(await presetStore.put(rec))) { presetForm.note = 'This browser wouldn’t keep it (storage blocked or full)'; return; }
    presetForm.note = `Saved “${name}” to your ${kind === 'element' ? 'elements' : 'hairstyles'}`;
    presetForm.name = '';
    await refreshCustom();
  } finally { presetForm.busy = false; }
}
async function deleteCustom(r: any) {
  if (!(await host.confirm(`Delete your preset “${r.name}” from this browser? This can’t be undone.`))) return;
  if (!(await presetStore.remove(r.id))) { presetForm.note = 'This browser wouldn’t delete it'; return; }
  if (thumbs[`c:${r.id}`]) { URL.revokeObjectURL(thumbs[`c:${r.id}`]); delete thumbs[`c:${r.id}`]; }
  await refreshCustom();
}

// ---- the hair project (gap plan A2): everything above in the Library's layout, saved as one ZIP and kept in the
// browser between visits (projectStore) ----
const project = reactive<any>({ id: newId(), created: stamp(), licences: [] as any[], item: null });
const lastItem = shallowRef<Uint8Array | null>(null);
const lastThumb = shallowRef<Uint8Array | null>(null); // the last item's picture, also Output/thumbnail.png
// the working project's icon (the operator's notes, 2026-12-06): the hair alone, drawn from the front as an item's picture
// is (never the viewport, which may hold reference pictures), made when the hairstyle rests and kept with the project as
// icon.png with the fingerprint of the hairstyle it shows. The Avatar Editor's Hair panel shows it as a preview.
const projectIcon = shallowRef<{ png: Uint8Array, of: string } | null>(null);
let iconTimer: any = 0;
let iconDrawing: Promise<void> | null = null;
/** Draw the icon now unless it shows the hairstyle as it is: none while the hairstyle has no locks. */
function drawIcon(): Promise<void> {
  iconDrawing ??= (async () => {
    try {
      const text = ed.saveText();
      const of = iconOf(text);
      if (projectIcon.value?.of === of) return;
      if (!ed.document.curves.length) { if (projectIcon.value) { projectIcon.value = null; autosaveSoon(); } return; }
      const png = await pictureOf(ed.document, 'front');
      if (png) { projectIcon.value = { png, of }; autosaveSoon(); }
    } finally { iconDrawing = null; }
  })();
  return iconDrawing;
}
function iconSoon() {
  clearTimeout(iconTimer);
  iconTimer = setTimeout(() => { void drawIcon(); }, 2500);
}
watch(() => ed.ui.revision, () => { if (autosaving) iconSoon(); });
let editedCache: { rev: number, bytes: Uint8Array | null } | null = null;
function projectParts() {
  const g = guide.value;
  let generated = null;
  if (g) {
    if (editedCache?.rev !== guideRev.value) editedCache = { rev: guideRev.value, bytes: g.edited ? g.exportGlb() : null };
    const live = lastWarp && meshUndo.includes(lastWarp.records[0]);
    generated = {
      bytes: g.bytes, name: g.name, edited: editedCache.bytes, look: { ...g.look },
      placement: g.placed ? { t: [...place3.t], r: [...place3.r], s: [...place3.s], u: place3.u, fit: place3.fit, matrix: g.object.matrix.toArray(), fitted: place3.fitted || undefined } : null,
      warp: live ? lastWarp.records.map((r: any, k: number) => { const a = lastWarp.after[k], d = new Float32Array(a.length); for (let i = 0; i < a.length; i++) d[i] = a[i] - r.before[i]; return { mesh: g.meshes.indexOf(r.mesh), delta: d }; }) : [],
    };
  }
  const settings = view.value?.references?.settings || {};
  const references: any = {};
  for (const side of SIDES) if (refFiles[side] && settings[side]?.url) references[side] = { ...refFiles[side], ...settings[side], name: refFiles[side].name };
  return {
    id: project.id, name: exportForm.name.trim() || 'Hair', created: project.created, modified: stamp(),
    document: ed.saveText(), generated, licences: project.licences, references, onlyOwnView: refOwnView.value,
    sketches: sketch.strokes, sketchOwnView: sketch.ownView,
    output: lastItem.value ? { bytes: lastItem.value, thumbnail: lastThumb.value } : null,
    item: project.item,
    icon: projectIcon.value,
  };
}
/** The project as a ZIP download: Save on the web (where it counts as saved), Save Project as ZIP… with a host. */
async function saveZip() {
  const mark = await settled();
  const p = projectParts();
  download(writeProject(p), `${folderName(p.name)}.zip`, 'application/zip');
  if (!hostSaves.value && mark === changes.value) setUnsaved(false);
  ed.ui.message = `Saved the hair project as ${folderName(p.name)}.zip: unzipped into Library/Hair it is the same folder the Mac app keeps.`;
}
/** Save (Save As… with `asNew`): where the host keeps projects (the Mac app's Library), else the ZIP. → what happened */
async function saveProject(asNew = false) {
  if (!hostSaves.value) { await saveZip(); return { saved: true, zip: true }; }
  const r: any = await host.save({ asNew: !!asNew });
  if (r.saved) ed.ui.message = `Saved ${r.name || exportForm.name} in the Library`;
  else if (r.failed) ed.ui.message = `The hair project wasn't saved: ${r.failed}`;
  return r;
}
// ---- unsaved (vrmx-studio HAIR-DESIGNER-MAC-PLAN step 8): the project has changes not yet kept where the person keeps
// projects (the Mac app's Library; on the web, a ZIP). Counted from the same watch as the autosave, never while a
// project is being opened or restored; kept on this machine, so a reload of unsaved work still says so. A host shows
// it (the window's dot) and asks before closing.
const UNSAVED_KEY = 'vrmxa-hair-editor:unsaved';
const changes = ref(0);
const unsavedStored = (() => { try { return localStorage.getItem(UNSAVED_KEY); } catch { return null; } })();
const unsaved = ref(unsavedStored === '1');
const unsavedUnknown = unsavedStored == null;
// the change count when a copy of a ready-made hairstyle was opened: until somebody changes it there is nothing in it to lose
const openedAt = ref(-1);
let opening = 0;
function setUnsaved(v: boolean) {
  unsaved.value = v;
  try { localStorage.setItem(UNSAVED_KEY, v ? '1' : '0'); } catch { /* private mode */ }
}
function changedNow() { if (autosaving && !opening) { changes.value++; if (!unsaved.value) setUnsaved(true); } }
/** Run an opening step without its changes counting: the watch's last calls come a tick after it ends. */
async function quietly<T>(fn: () => Promise<T>): Promise<T> {
  opening++;
  try { return await fn(); } finally { await nextTick(); opening--; }
}
/**
 * Saved as it was at `mark` (what `settled` or `projectSnapshot` gave): unsaved again if anything changed since. After
 * a snapshot, the open project takes the name, id and item its files were kept with, if it is still the one they were
 * made from; a name given meanwhile stays.
 */
async function markSaved(mark?: number) {
  const current = mark == null || mark === changes.value;
  const kept = pendingSave && pendingSave.mark === mark ? pendingSave : null;
  pendingSave = null;
  if (kept) {
    const name = nameOnceSaved(kept, { id: project.id, name: exportForm.name });
    if (name == null) return; // another project is open by now
    await quietly(async () => {
      project.id = kept.id; project.created = kept.created; project.item = kept.item;
      exportForm.name = name;
    });
    autosaveSoon();
  }
  if (current) setUnsaved(false);
}
/** Wait for the watch to count what just changed, and for the icon to show the hairstyle as it is. → the change count */
async function settled() {
  await nextTick();
  clearTimeout(iconTimer);
  for (let i = 0; i < 3; i++) {
    await drawIcon();
    if (!ed.document.curves.length || projectIcon.value?.of === iconOf(ed.saveText())) break;
  }
  return changes.value;
}
/**
 * The project as files, for a host that keeps it (`save`): { id, name, mark, files: { path: base64 } }. `name` renames
 * it; `asNew` makes it a new project (Save As…), with a new id, whose item will be a new item (the old one's reference
 * goes; where it started from stays). Pass `mark` back to `markSaved` once the files are kept.
 */
// what a snapshot renamed or made new, put on the open project only once the host says its files are kept, so a save
// that fails or is cancelled leaves the project as it was
// (of, called: the project it was made from and its name then)
let pendingSave: { mark: number, of: string, called: string, id: string, name: string, created: string, item: any } | null = null;
async function projectSnapshot(o: { name?: string, asNew?: boolean } = {}) {
  const mark = await settled();
  const parts: any = projectParts();
  if (o?.name?.trim()) parts.name = o.name.trim();
  if (o?.asNew) {
    parts.id = newId(); parts.created = stamp();
    if (parts.item) parts.item = { ...parts.item, hair: null, accessories: null };
  }
  const { manifest, files } = projectFiles(parts);
  pendingSave = { mark, of: project.id, called: exportForm.name, id: manifest.id, name: manifest.name, created: manifest.created, item: parts.item };
  return { id: manifest.id, name: manifest.name, mark, files: filesToText(files) };
}
/**
 * Open a project a host read from its folder ({ path: base64 }), replacing the open one without asking (the host
 * asks). `copy`: a new project made from it (a built-in one), with a new id and not yet saved. → { ok, id, name } or
 * { ok: false, message }
 */
async function openProjectFiles(text: Record<string, string>, o: { copy?: boolean } = {}) {
  let r: any;
  try { r = projectFromFiles(filesFromText(text)); } catch (e: any) { r = { ok: false, message: `That project couldn't be read: ${e?.message || e}` }; }
  if (!r.ok) { ed.ui.message = r.message; return { ok: false, message: r.message }; }
  await restored; // a host's open right after launch: the stored project's restore must not land on top of it
  busy.value = true;
  try {
    await quietly(async () => {
      await applyProject(r.project);
      if (o?.copy) {
        project.id = newId(); project.created = stamp();
        if (project.item) project.item = { ...project.item, hair: null, accessories: null };
      }
    });
  } finally { busy.value = false; }
  setUnsaved(!!o?.copy);
  openedAt.value = o?.copy ? changes.value : -1;
  ed.ui.message = o?.copy ? `Opened a copy of ${r.project.name}: save it to keep it in your Library` : `Opened ${r.project.name}`;
  autosaveSoon();
  return { ok: true, id: project.id, name: exportForm.name };
}
/**
 * A generated hair from a host (VRMX Studio's Gaea Item Creator) as a new project, replacing the open one without
 * asking (the host asks): a new id, the hair kept as Design/generated.glb with its licence record, the picture it was
 * made from as the front reference when one is given, and not yet saved. → { ok, id, name } or { ok: false, message }
 */
async function openGenerated(glb: string, o: { file?: string, name?: string, reference?: { base64: string, type: string, name?: string } } = {}) {
  let bytes: Uint8Array;
  try { bytes = fromBase64(glb); } catch { return { ok: false, message: 'The generated hair didn\'t come as base64' }; }
  await restored; // as openProjectFiles: right after launch the restore would replace the hair just opened
  busy.value = true;
  try {
    await quietly(async () => {
      await clearParts();
      await openGuide(bytes, o?.file || 'generated.glb');
      if (o?.reference?.base64) await setReferenceBytes('front', o.reference.base64, o.reference.type, o.reference.name || 'front.png');
      if (o?.name?.trim()) exportForm.name = o.name.trim();
    });
  } finally { busy.value = false; }
  if (!guide.value) return { ok: false, message: ed.ui.message || 'That file couldn\'t be opened as a hair' };
  setUnsaved(true);
  ed.ui.message = `Opened ${o?.file || 'the generated hair'}: Fit to Head next, then save it to keep it in your Library`;
  autosaveSoon();
  return { ok: true, id: project.id, name: exportForm.name };
}
// put a project's parts back: the generated hair with its edits, placement and Fit to head's reshaping, the pictures,
// the last item; the document too unless `keepDocument` (a reload, where localStorage's copy is the newer one)
async function applyProject(p: any, { keepDocument = false } = {}) {
  project.id = p.id || newId(); project.created = p.created || stamp(); project.licences = [...(p.licences || [])]; project.item = p.item || null;
  exportForm.name = p.name || 'Hair';
  if (!keepDocument && p.document) ed.open(p.document);
  if (p.generated?.bytes) {
    await openGuide(p.generated.bytes, p.generated.name || 'generated.glb');
    const g = guide.value;
    if (g) {
      const orig = g.meshes.map((m: any) => m.geometry.attributes.position.array.slice());
      if (p.generated.edited) {
        const e = parseGlb(p.generated.edited);
        for (const m of g.meshes) {
          const src = m.userData.source; if (!src) continue;
          const prim = e.json.meshes?.[src.mesh]?.primitives?.[src.primitive]; if (!prim) continue;
          for (const [att, name] of [['position', 'POSITION'], ['normal', 'NORMAL']]) {
            const a = m.geometry.attributes[att], ai = prim.attributes[name];
            if (!a || ai == null) continue;
            const r = readAccessor(e.json, e.bin, ai), d = r.data ?? r;
            if (d.length === a.array.length) { a.array.set(d); a.needsUpdate = true; }
          }
          // cards deleted (B15): the saved file's shorter index
          if (prim.indices != null && m.geometry.index) {
            const r = readAccessor(e.json, e.bin, prim.indices), d = r.data ?? r;
            if (d.length && d.length < m.geometry.index.count) m.geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(d), 1));
          }
          m.geometry.computeBoundingSphere();
        }
        g.edited = true;
      }
      // Fit to head's reshaping, as one undo step again, so As it was made and a second fit still take it out
      const warp = (p.generated.warp || []).filter((w: any) => g.meshes[w.mesh]?.geometry.attributes.position.array.length === w.delta.length);
      if (warp.length) {
        const records: any[] = [], after: any[] = [];
        let wasEdited = false;
        for (const w of warp) {
          const m = g.meshes[w.mesh], cur = m.geometry.attributes.position.array, before = new Float32Array(cur.length);
          // cur − delta is the hair before the fit to within a float's rounding: where it is that close to the hair as
          // made, it is the hair as made, so taking the reshaping out gives the file's own positions back exactly
          for (let i = 0; i < cur.length; i++) { const v = cur[i] - w.delta[i], o = orig[w.mesh][i]; if (Math.abs(v - o) <= 1e-6) before[i] = o; else { before[i] = v; wasEdited = true; } }
          records.push({ mesh: m, before, kind: 'fit' }); after.push(cur.slice());
        }
        meshUndo.push(...records); meshUndoN.value = meshUndo.length;
        lastWarp = { records, free: 0, after, wasEdited };
      }
      const pl = p.generated.placement;
      if (pl) { place3.t = [...pl.t]; place3.r = [...pl.r]; place3.s = [...pl.s]; place3.u = pl.u ?? 1; place3.fit = pl.fit || null; place3.fitted = pl.fitted || ''; applyPlace(); }
      if (p.generated.look) guideLook(p.generated.look);
      guideRev.value++;
    }
  } else closeGuide();
  const r = view.value?.references;
  for (const side of SIDES) {
    const ref = p.references?.[side];
    if (!r) break;
    if (!ref) { if (r.settings[side]?.url) await r.set(side, ''); delete refFiles[side]; continue; }
    try {
      await r.set(side, URL.createObjectURL(new Blob([ref.bytes], { type: ref.type })), ref.name);
      r.update(side, { opacity: ref.opacity ?? 0.6, scale: ref.scale ?? 1, lift: ref.lift ?? 0, visible: ref.visible !== false });
      refFiles[side] = { bytes: ref.bytes, type: ref.type, name: ref.name };
    } catch { ed.ui.message = `The ${side} picture couldn't be read`; }
  }
  setOwnView(p.onlyOwnView !== false);
  refsRev.value++;
  sketch.strokes = readSketches(p.sketches); sketch.ownView = p.sketchOwnView !== false; sketchUndo.length = 0; sketchRedo.length = 0; sketchRev.value++;
  lastItem.value = p.output?.bytes || null; lastThumb.value = p.output?.thumbnail || null;
  projectIcon.value = p.icon || null;
  iconSoon();
}
async function openProjectBytes(bytes: Uint8Array) {
  const r: any = readProject(bytes);
  if (!r.ok) { ed.ui.message = r.message; return; }
  busy.value = true;
  try { await quietly(() => applyProject(r.project)); ed.ui.message = `Opened the hair project ${r.project.name}`; } finally { busy.value = false; }
  setUnsaved(hostSaves.value); // as it is in the file; with a host that keeps projects, not yet where it keeps them
  autosaveSoon();
}
async function newProject() {
  if (unsaved.value && !(await host.confirm('Start a new hair project? The open hairstyle, generated hair, pictures and item are cleared here (save the project first to keep them).'))) return;
  await clearProject();
}
// an empty project has nothing to lose: it starts saved
async function clearProject() {
  await quietly(clearParts);
  setUnsaved(false);
}
async function clearParts() {
  closeGuide();
  for (const side of SIDES) await setReference(side, null);
  sketch.strokes = []; sketchUndo.length = 0; sketchRedo.length = 0; sketchRev.value++;
  lastItem.value = null; lastThumb.value = null; projectIcon.value = null;
  project.id = newId(); project.created = stamp(); project.licences = []; project.item = null;
  exportForm.name = 'Hair';
  ed.clearAll();
  leftTab.value = 'locks'; workspace.value = 'locks';
  autosaveSoon();
}
// kept between visits: written a moment after anything changes. A visit opened by a link (?guide=, ?fit=1 …) shows
// that state and leaves the stored project alone, so test links never replace the work kept here.
const store = createProjectStore();
let autosaving = false, autosaveTimer: any = 0;
function autosaveSoon() {
  if (!autosaving) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => { try { store.write(projectFiles(projectParts()).files); } catch { /* the next change tries again */ } }, 1200);
}
// settled once the stored project is back (or left alone), so the Avatar Editor's preview reads the project, not an empty start
let restoredDone: () => void = () => {};
const restored = new Promise<void>((r) => { restoredDone = r; });
async function restoreProject() {
  try {
    if (linkVisit) { setUnsaved(false); return; } // a link: leave the stored project alone
    const files = await store.read();
    if (files.size) {
      const r = projectFromFiles(files);
      // the browser's kept copy is the newer document; with none (none yet, or too big for it), the project's
      if (r.ok) { busy.value = true; try { await applyProject(r.project, { keepDocument: ed.startedFromStorage }); } finally { busy.value = false; } }
      // kept before the page counted changes: nobody can say it was saved, so it isn't
      if (r.ok && unsavedUnknown) setUnsaved(true);
    } else setUnsaved(false); // nothing kept: nothing unsaved
    // the watch's calls for what the restore changed come a tick later: not changes
    opening++;
    autosaving = true;
    nextTick(() => { opening--; });
  } finally { restoredDone(); }
}
function flushAutosave() { if (autosaving && autosaveTimer) { clearTimeout(autosaveTimer); autosaveTimer = 0; try { store.write(projectFiles(projectParts()).files); } catch { /* */ } } }
async function openDocFile(f: File) {
  if (/\.zip$/i.test(f.name)) await openProjectBytes(new Uint8Array(await f.arrayBuffer()));
  else if (/\.vrmxw$/i.test(f.name)) {
    const r = await documentFromItem(new Uint8Array(await f.arrayBuffer()));
    const it: any = (r as any).item;
    if (r.ok) { ed.open(serializeDocument(r.document)); takeLicences((r as any).licences); project.item = { hair: manifestRef(it), accessories: null, meta: it.meta }; exportForm.name = it.name || exportForm.name; } else ed.ui.message = r.message;
  } else if (/\.(glb|vrm)$/i.test(f.name)) {
    await openGuide(new Uint8Array(await f.arrayBuffer()), f.name);
  } else ed.open(await f.text());
}
const headBytes = shallowRef<Uint8Array | null>(null);
async function openHeadFile(f: File) {
  busy.value = true;
  try {
    const b = new Uint8Array(await f.arrayBuffer());
    await view.value.setHead(b);
    headBytes.value = info.clay ? null : b;
  } catch (err: any) { ed.ui.message = `That head couldn't be opened: ${err?.message || err}`; } finally { busy.value = false; }
}
// ---- Try on (1.0's, back in 2.0): the hair rigged as it is exported, worn on the head, its springs swinging while the
// head sways or the body plays a clip
const tryOn = reactive({ on: false, busy: false, motion: 'sway', joints: 0, springs: 0, look: '', colliders: 0, show: false, head: false });
// spring colliders (H2-12): fitted to the body and written into the hair (Try on and the exported item); on unless turned off
const useColliders = ref(localStorage.getItem('vrmxa-hair-editor:colliders') !== 'off');
function setColliders(v: boolean) { useColliders.value = v; try { localStorage.setItem('vrmxa-hair-editor:colliders', v ? 'on' : 'off'); } catch { /* private mode */ } if (tryOn.on) { endTryOn(); startTryOn(); } }
const motions = [{ value: 'still', label: 'Still' }, { value: 'sway', label: 'Sway' }, { value: 'idle', label: 'Idle' }, { value: 'dance', label: 'Dance' }];
let specCache: Uint8Array | null = null;
async function bodyForTryOn() {
  if (headBytes.value) return headBytes.value;
  if (info.clay) return bodyForExport();
  if (!specCache) { const res = await fetch('/models/spec.vrm'); if (res.ok) specCache = new Uint8Array(await res.arrayBuffer()); }
  return specCache || bodyForExport();
}
// the lattice (H2-21): a cage round the selected locks, dragged in the view with Select or Move; Done or Esc ends it
function startLattice() {
  if (ed.startLattice() && tool.value !== 'select' && tool.value !== 'move') tool.value = 'select';
}
// a hair sheet (H2-21's blank cage): a sheet of locks hung where the view looks, with a flat cage on it to shape it
function newSheet() {
  if (ed.newSheet(view.value?.scalpField(), view.value?.curtainBody()) && tool.value !== 'select' && tool.value !== 'move') tool.value = 'select';
}
function setLatticeCount(k: number, v: string) {
  const counts = [...ed.ui.lattice.counts];
  counts[k] = Number(v);
  ed.setLatticeOptions({ counts });
}
async function startTryOn() {
  if (tryOn.busy) return;
  ed.endLattice();
  tryOn.busy = true;
  try {
    if (ed.ui.drawing) ed.finishDrawing();
    const { glb, hair, colliders } = hairGlb(ed.document, { body: await bodyForTryOn(), colliders: useColliders.value, headBox: view.value?.head?.box || undefined });
    const r = await view.value.tryOn(glb, { follow: colliders.map((c: any) => ({ name: c.name, role: c.role })) });
    tryOn.colliders = r.colliders || 0;
    if (tryOn.show) view.value.showColliders(true);
    tryOn.on = true;
    tryOn.joints = r.joints;
    tryOn.springs = hair?.rig?.springs?.length ?? r.springs ?? 0;
    tryOn.look = headLook.value;
    if (headLook.value === 'bust') headLook.value = 'textured'; // the whole body moves: shown whole, in its own materials
    tryOn.motion = (await view.value.playMotion(tryOn.motion)) || tryOn.motion;
    if (tool.value === 'place' || tool.value === 'sculpt') tool.value = 'select';
    ed.ui.message = `Trying on: ${tryOn.springs} spring chains, ${tryOn.joints} joints, ${tryOn.colliders ? `${tryOn.colliders} colliders on the head, eyes, neck, shoulders and arms` : 'no colliders'}`;
  } catch (e: any) {
    ed.ui.message = /no hair to export/.test(String(e?.message)) ? 'Nothing to try on yet: make some locks first (wall two curves, add a profile, or make locks from a generated hair)' : `Try on: ${e?.message || e}`;
  } finally { tryOn.busy = false; }
}
function endTryOn() {
  view.value?.endTryOn();
  tryOn.on = false;
  tryOn.head = false;
  if (tryOn.look) headLook.value = tryOn.look;
  ed.ui.message = '';
}
// the hair's spring settings (B8) on the springs swinging in Try On as they change: a slider, an undo, a file opened
const springsNow = computed(() => { ed.ui.revision; return springValues(ed.document); });
watch(() => [tryOn.on, springsNow.value], () => { if (tryOn.on) view.value?.setSprings(springsNow.value); });
function openSprings() { rightTab.value = 'materials'; nextTick(() => document.getElementById('springs')?.scrollIntoView({ block: 'nearest' })); }
// the item's look in Mesh mode (B21): the item itself, as Try On and the export make it (no colliders: they don't show),
// rebuilt as the document changes and shown on the head in place of the flat colours; the last one stays until the next
// is ready. Off, or with nothing to build, Mesh mode draws each group in its one colour as before.
const itemLook = ref(localStorage.getItem('vrmxa-hair-editor:item-look') !== 'off');
function setItemLook(v: boolean) { itemLook.value = v; try { localStorage.setItem('vrmxa-hair-editor:item-look', v ? 'on' : 'off'); } catch { /* private mode */ } }
const lookState = reactive({ shown: false, ms: 0, error: '' });
const liveLook = createLiveBuild({
  build: async () => {
    // a curve still being drawn may have one anchor: left out, as the autosave does
    const d = ed.ui.drawing ? { ...ed.document, curves: ed.document.curves.filter((c: any) => c.anchors.length >= 2) } : ed.document;
    const body = await bodyForTryOn(), t0 = performance.now();
    try {
      const opts: any = { body, colliders: false, headBox: view.value?.head?.box || undefined };
      const { glb } = hairGlb(d, opts);
      lookState.ms = Math.round(performance.now() - t0);
      return glb;
    } catch (e: any) { if (/no hair to export/.test(String(e?.message))) return null; throw e; }
  },
  show: async (glb: Uint8Array, current: () => boolean) => { if (await view.value?.showLook(glb, { keep: current })) { lookState.shown = true; lookState.error = ''; } },
  clear: (e?: any) => { view.value?.endLook(); lookState.shown = false; lookState.error = e ? String(e?.message || e) : ''; },
});
const lookWanted = computed(() => itemLook.value && mode.value === 'mesh' && !tryOn.on && !!info.head);
watch([() => ed.ui.revision, lookWanted, () => info.head], () => { if (lookWanted.value) liveLook.poke(); else liveLook.stop(); }, { immediate: true });
async function setMotion(m: string) { tryOn.motion = m; try { tryOn.motion = (await view.value?.playMotion(m)) || m; } catch (e: any) { ed.ui.message = String(e?.message || e); } }
function toggleTryOn() { if (tryOn.on) endTryOn(); else startTryOn(); }

async function useClay() { await view.value?.setHead(null); headBytes.value = null; }
// where the item's head bone is: from the VRM on the stage, else Spec's place (the clay head is built there)
function bodyForExport() {
  if (headBytes.value) return headBytes.value;
  return { nodes: [{ name: 'J_Bip_C_Head', translation: SPEC_HEAD_BONE }], extensions: { VRMC_vrm: { humanoid: { humanBones: { head: { node: 0 } } } } } };
}
const AUTHOR_KEY = 'vrmxa-hair-editor:author';
const exportForm = reactive({ name: 'Hair', author: (typeof localStorage !== 'undefined' && localStorage.getItem(AUTHOR_KEY)) || '', licence: LICENCES[0].url });
const exportError = ref('');
// the export dialog makes the hair item, or the accessories' own item (H2-14): it leaves the hair item kept as it was
const exportKind = ref<'hair' | 'accessories' | 'avatar'>('hair');
function openExport(kind: 'hair' | 'accessories' | 'avatar') {
  exportKind.value = kind; exportError.value = '';
  if (kind === 'accessories' && (!exportForm.name || exportForm.name === 'Hair')) exportForm.name = 'Hair accessories';
  if (kind === 'hair' && exportForm.name === 'Hair accessories') exportForm.name = 'Hair';
  dialog.value = 'export';
}
async function doExportAccessories() {
  exportError.value = '';
  if (!exportForm.author.trim()) { exportError.value = 'Who made these? An item names its authors.'; return; }
  busy.value = true;
  try {
    const body = await bodyForTryOn();
    // its picture for closet lists: the accessories worn on the head at rest, from the front, as the hair item's
    let thumbnail: Uint8Array | null = null;
    try { thumbnail = await view.value?.thumbnail(accessoryGlb(ed.document, { body }), { size: 256 }) || null; } catch { thumbnail = null; }
    const { bytes } = await accessoryItem(ed.document, { body, name: exportForm.name.trim() || 'Hair accessories', meta: { authors: [exportForm.author.trim()], licenseUrl: exportForm.licence }, thumbnail });
    if (!thumbnail) ed.ui.message = 'Exported without a picture: the stage couldn\'t draw one';
    try { localStorage.setItem(AUTHOR_KEY, exportForm.author.trim()); } catch { /* private mode */ }
    download(bytes, `${fileName(exportForm.name)}.vrmxw`, 'application/zip');
    dialog.value = null;
  } catch (e: any) { exportError.value = String(e?.message || e); } finally { busy.value = false; }
}
async function doExport() {
  if (exportKind.value === 'accessories') return doExportAccessories();
  if (exportKind.value === 'avatar') return useOnAvatar();
  exportError.value = '';
  if (!exportForm.author.trim()) { exportError.value = 'Who made this hair? An item names its authors.'; return; }
  busy.value = true;
  try {
    if (ed.ui.drawing) ed.finishDrawing();
    const body = await bodyForTryOn(), headBox = view.value?.head?.box || undefined;
    // the item's picture for closet lists: the hair worn at rest, from the front (a failure leaves the item without one)
    let thumbnail: Uint8Array | null = null;
    try { thumbnail = await view.value?.thumbnail(hairGlb(ed.document, { body, colliders: useColliders.value, headBox }).glb, { size: 256 }) || null; } catch { thumbnail = null; }
    const { bytes } = await hairItem(ed.document, { body, name: exportForm.name.trim() || 'Hair', meta: { authors: [exportForm.author.trim()], licenseUrl: exportForm.licence }, colliders: useColliders.value, headBox, thumbnail, licences: project.licences });
    try { localStorage.setItem(AUTHOR_KEY, exportForm.author.trim()); } catch { /* private mode */ }
    download(bytes, `${fileName(exportForm.name)}.vrmxw`, 'application/zip');
    lastItem.value = bytes; lastThumb.value = thumbnail;
    if (!thumbnail) ed.ui.message = 'Exported without a picture: the stage couldn\'t draw one';
    dialog.value = null;
  } catch (e: any) { exportError.value = String(e?.message || e); } finally { busy.value = false; }
}

// ---- the Avatar's round trip (VRMX Studio for the web, Avatar plan §5): the hair as items for a character, worn there
// by Use on Avatar or the Avatar's own "From the hair designer"; and a character's hair opened here by its "Edit in Hair
// Designer". The items keep their ids from one trip to the next (project.item), so the character's closet updates the
// same item at its next revision. The head accessories go as their own item, linked to the hair (VRMX-W §11 withHair).
const manifestRef = (m: any) => (m?.id ? { id: m.id, revision: m.revision ?? 1, created: m.created } : null);
let forAvatar: { rev: number, name: string, result: any } | null = null;
async function itemsForAvatar(by = '') {
  if (ed.ui.drawing) ed.finishDrawing();
  const name = exportForm.name.trim() || 'Hair';
  if (forAvatar && forAvatar.rev === ed.ui.revision && forAvatar.name === name) return forAvatar.result;
  const said = exportForm.author.trim() || (project.item?.meta?.authors?.length ? '' : by.trim()), authors = said ? [said] : project.item?.meta?.authors;
  if (!authors?.length) return { ok: false, needsAuthor: true, message: 'Who made this hair? An item names its authors: set it in the hair designer.' };
  const meta = { authors, licenseUrl: exportForm.licence };
  const body = await bodyForTryOn(), headBox = view.value?.head?.box || undefined;
  let thumbnail: Uint8Array | null = null;
  try { thumbnail = await view.value?.thumbnail(hairGlb(ed.document, { body, colliders: useColliders.value, headBox }).glb, { size: 256 }) || null; } catch { thumbnail = null; }
  const { bytes, item } = await hairItem(ed.document, { body, name, meta, colliders: useColliders.value, headBox, thumbnail, previous: project.item?.hair || null, licences: project.licences, source: project.item?.source || null });
  let accessories: Uint8Array | null = null, acc: any = null;
  if (headAccessories.value) {
    let at: Uint8Array | null = null;
    try { at = await view.value?.thumbnail(accessoryGlb(ed.document, { body }), { size: 256 }) || null; } catch { at = null; }
    ({ bytes: accessories, item: acc } = await accessoryItem(ed.document, { body, name: `${name} accessories`, meta, thumbnail: at, withHair: item.manifest.id, previous: project.item?.accessories || null }));
  }
  project.item = { hair: manifestRef(item.manifest), accessories: manifestRef(acc?.manifest), meta, source: project.item?.source || null };
  lastItem.value = bytes; lastThumb.value = thumbnail;
  autosaveSoon();
  const result = { ok: true, hair: bytes, accessories, name, id: item.manifest.id };
  forAvatar = { rev: ed.ui.revision, name, result };
  return result;
}
// File › Use on Avatar: the items worn by the Avatar Editor's character, which comes to the front
async function useOnAvatar() {
  exportError.value = '';
  if (!shell?.handle) return;
  busy.value = true;
  try {
    const r = await itemsForAvatar();
    if (r.needsAuthor) { if (dialog.value === 'export') exportError.value = r.message; else openExport('avatar'); return; }
    if (exportForm.author.trim()) try { localStorage.setItem(AUTHOR_KEY, exportForm.author.trim()); } catch { /* private mode */ }
    const avatar = await shell.handle('avatar');
    if (!avatar?.wearHairItems) { ed.ui.message = 'The Avatar Editor isn\'t ready'; return; }
    const w = await avatar.wearHairItems({ hair: r.hair, accessories: r.accessories, source: 'the hair designer' });
    if (!w?.ok) { exportError.value = ed.ui.message = w?.message || 'The Avatar Editor couldn\'t wear it'; return; }
    dialog.value = null;
    shell.open?.('avatar');
  } catch (e: any) { exportError.value = String(e?.message || e); ed.ui.message = String(e?.message || e); } finally { busy.value = false; }
}
// a character's hair, to edit here: replaces the open project after asking, unless it is this very item already.
// `asNew` (a bundled preset, whose id every character shares): what is made here is a new item of the person's own,
// its origin naming `source`, the preset it started from
async function openFromAvatar(bytes: Uint8Array, { accessories = null, asNew = false, source = null }: { accessories?: any, asNew?: boolean, source?: string | null } = {}) {
  const r: any = await documentFromItem(bytes);
  if (!r.ok) return { ok: false, message: r.message };
  const here = project.item?.hair;
  if (!asNew && here?.id === r.item.id && (here.revision ?? 1) >= (r.item.revision ?? 1)) return { ok: true, same: true };
  if (asNew && project.item?.source === source && !here && ed.document.curves.length) return { ok: true, same: true };
  const empty = !ed.document.curves.length && !(ed.document.accessories || []).length && !guide.value;
  if (!empty && !(await host.confirm(`Open “${r.item.name}” from the Avatar Editor? The open hair project is cleared here (save it first to keep it).`))) return { ok: false, cancelled: true };
  await clearProject();
  ed.open(serializeDocument(r.document));
  takeLicences(r.licences);
  exportForm.name = r.item.name || 'Hair';
  if (asNew) project.item = { hair: null, accessories: null, meta: null, source };
  else {
    // who made it and its licence stay the item's unless changed here
    if (r.item.meta?.authors?.length) exportForm.author = r.item.meta.authors.join(', ');
    if (LICENCES.some((l) => l.url === r.item.meta?.licenseUrl)) exportForm.licence = r.item.meta.licenseUrl;
    project.item = { hair: manifestRef(r.item), accessories: manifestRef(accessories), meta: r.item.meta, source: null };
  }
  forAvatar = null;
  autosaveSoon();
  return { ok: true };
}

// ---- tools ----
const tools = [
  { value: 'select', icon: 'mouse-pointer-2', key: 'V', name: 'Select', title: 'Select and drag anchors, curves and walls (V)' },
  { value: 'move', icon: 'move', key: 'G', name: 'Move', title: 'Move the selected anchors with the gizmo (G)' },
  { value: 'draw', icon: 'pen-tool', key: 'D', name: 'Draw', title: 'Draw curves on the head (D)' },
  { value: 'sketch', icon: 'pencil', key: 'K', name: 'Sketch', title: 'Sketch lines over the pictures to plan the hairstyle, then trace them into locks (K)' },
  { value: 'guide', icon: 'ruler', key: 'U', name: 'Guide', title: 'Drag a line across curves: a loop goes along it (U)' },
  { value: 'scissors', icon: 'scissors', key: 'X', name: 'Scissors', title: 'Draw a line on a wall to cut it in two along it (X)' },
  { value: 'twist', icon: 'rotate-cw', key: 'T', name: 'Twist', title: 'Paint twist along the selected profile lock (T)' },
  { value: 'roots', icon: 'paintbrush', key: 'R', name: 'Paint Roots', title: 'Paint where hair may root on the head; Ctrl/⌘ rubs out (R)' },
  { value: 'sculpt', icon: 'brush', key: 'B', name: 'Brush', title: 'Shape the locks, or the generated hair in its workspace, with the move, smooth and inflate brushes (B)' },
  { value: 'place', icon: 'move-3d', key: 'P', name: 'Place', title: 'Move, turn and resize the generated hair with handles to fit the head (P)' },
];
const toolNames: Record<string, string> = Object.fromEntries(tools.map((t) => [t.value, t.name]));
const toolIcon = computed(() => tools.find((t) => t.value === tool.value)?.icon || 'mouse-pointer-2');
// The tool rail (the design pass, 2026-12-05), as VRMX Studio's: a slot per group of tools showing the one in use or
// last used, with a corner mark when it has more; a click takes up the tool shown, a hold or a right-click opens the
// group's flyout. Every tool keeps its key, and stays a plain button too (tool-*, out of sight).
type RailTool = (typeof tools)[number];
type RailGroup = { id: string; name: string; members: RailTool[] };
const railGroups: RailGroup[] = [
  { id: 'select', name: 'Select and move', members: ['select', 'move'] },
  { id: 'draw', name: 'Draw and sketch', members: ['draw', 'sketch'] },
  { id: 'line', name: 'Loop guide and scissors', members: ['guide', 'scissors'] },
  { id: 'brush', name: 'Brushes', members: ['sculpt', 'twist', 'roots'] },
  { id: 'place', name: 'Place', members: ['place'] },
].map((g) => ({ ...g, members: g.members.map((v) => tools.find((t) => t.value === v)!) }));
const railLast = reactive<Record<string, string>>({});
watch(tool, (t) => { const g = railGroups.find((x) => x.members.some((m) => m.value === t)); if (g) railLast[g.id] = t; });
const shownOf = (g: RailGroup) => g.members.find((m) => m.value === tool.value) || g.members.find((m) => m.value === railLast[g.id]) || g.members[0];
const flyout = ref<string | null>(null);
let holdTimer = 0, held = false;
function holdStart(g: RailGroup) { held = false; clearTimeout(holdTimer); if (g.members.length > 1) holdTimer = window.setTimeout(() => { held = true; flyout.value = g.id; }, 350); }
function holdEnd() { clearTimeout(holdTimer); }
function slotClick(g: RailGroup) { if (held) { held = false; return; } flyout.value = null; pickTool(shownOf(g).value); }
const closeFlyout = (e: PointerEvent) => { if (!(e.target as Element)?.closest?.('.hs-slot-wrap')) { flyout.value = null; held = false; } };
const placeModes = [{ value: 'move', label: 'Move' }, { value: 'turn', label: 'Turn' }, { value: 'size', label: 'Size' }];
// the contextual task bar at the foot of the viewport, as VRMX Studio's: what is selected and what can be done with it
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const taskBar = computed(() => {
  const c = ed.sel.curves.length, w = ed.sel.walls.length, a = ed.sel.anchors.length;
  if (c || w || a) return [c && plural(c, 'curve'), w && plural(w, 'wall'), a && plural(a, 'anchor')].filter(Boolean).join(' · ');
  return ed.sel.group ? getGroup(doc.value, ed.sel.group)?.name || '' : '';
});
// the dock's width and the outliner's height, dragged at their edges and remembered (folds.js)
function dockDrag(e: PointerEvent) { dragSize(e, 'x', layout.dock, (v: number) => (layout.dock = clampTo(v, DOCK_LIMITS.width, 300))); }
function outlinerDrag(e: PointerEvent) { dragSize(e, 'y', layout.outliner, (v: number) => (layout.outliner = clampTo(v, DOCK_LIMITS.outliner, 240))); }
const hints: Record<string, string> = {
  select: 'Click to select · Shift adds · Drag an anchor to move it over the head · J welds anchors · C shows the mesh',
  draw: 'Click on the head to place anchors · Start on a green crown anchor to root a lock at the parting · Start on a lock\'s tip to carry it on (Shift: a new lock from it) · Enter or double-click finishes · Drag to draw freehand',
  move: 'Drag the gizmo to move the selected anchors',
  guide: 'Drag a line across two or more curves: a loop will go exactly along it',
  scissors: 'Draw along a wall, from its root towards its tip: it is cut in two along your line',
  sketch: 'Drag to sketch on the side you look from · Shift or the eraser rubs out whole strokes · Each side\'s sketches show from that side · ⌘Z undoes a stroke · Trace turns the sketches seen into locks',
  twist: 'Paint along the selected profile lock: clockwise · Ctrl/⌘ anticlockwise · Alt erases · Shift smooths',
  roots: 'Paint on the head where hair may root · Ctrl/⌘ rubs out · the green dots are the root area · Draw shows it too · Curves › Select Locks Rooted Outside finds locks that start off it',
  sculpt: 'Brush over the generated hair · Alt with Inflate pulls in · [ and ] size · ⌘Z undoes a stroke',
  sculptLocks: 'Brush over the locks (the selected ones only, if any are) · Ctrl/⌘ with Inflate pulls in · Shift with Inflate smooths · [ and ] size · ⌘Z undoes a stroke',
  cards: 'Click a card of the generated hair to pick it · Shift adds or lets go · Delete deletes the picked cards · Esc lets go',
  place: 'Drag the handles to move, turn or resize the generated hair · 1 move · 2 turn · 3 size · Fit to head sizes it to this head',
};
const brushes = [
  { kind: 'move', label: 'Move Brush', icon: 'move' },
  { kind: 'smooth', label: 'Smooth Brush', icon: 'waves' },
  { kind: 'inflate', label: 'Inflate Brush', icon: 'eclipse' },
  { kind: 'cards', label: 'Select Cards', icon: 'mouse-pointer-2' }, // not a brush: picks cards to delete or shorten (B15)
];
function useBrush(kind: string) {
  if (sculptTarget.value === 'locks') {
    if (kind === 'cards') { ed.ui.message = 'Select Cards picks cards of the generated hair: open one, in the Generated hair workspace'; return; }
    if (!ed.document.curves.length) { ed.ui.message = 'Draw some locks first, or make them from a generated hair, then brush them'; return; }
  } else if (!guide.value) { ed.ui.message = 'Open a generated hair first (File › Open Example Generated Hair)'; return; }
  sculpt.kind = kind; tool.value = 'sculpt';
}
function pickTool(t: string) {
  if (t === 'sculpt') useBrush(sculpt.kind);
  else if (t === 'place' && !guide.value) ed.ui.message = 'Open a generated hair first (File › Open Example Hair), then place it';
  else tool.value = t;
}

// ---- profile locks, flat locks: as in 1.0 ----
const presets = Object.keys(PROFILES).map((k) => ({ value: k, label: k }));
const places = [{ value: 0, label: 'Start' }, { value: 1, label: 'Middle' }, { value: 2, label: 'End' }];
const place = ref(0);
// profiles of your own (H2-18): the one shown saved under a name, in this browser; listed under the built-in presets
const profileName = ref('');
const profileNameWhy = computed(() => ownProfileNameProblem(profileName.value.trim()));
const shownProfileOwn = computed(() => { void ed.ui.revision; const P = tube.value?.profs?.[place.value]; if (!P) return ''; const s = JSON.stringify(P); return Object.entries(ownProfiles.value).find(([, q]) => JSON.stringify(q) === s)?.[0] || ''; });
function saveProfile() {
  const u = tube.value, name = profileName.value.trim();
  if (!u) return;
  const r = withOwnProfile(ownProfiles.value, name, u.profs[place.value]);
  if (r.error) { ed.ui.message = `Can't save the profile: ${r.error}`; return; }
  const kept = saveOwnProfiles(r.own);
  ed.ui.message = kept ? `${r.replaced ? 'Replaced' : 'Saved'} your profile “${name}” (the ${places[place.value].label.toLowerCase()} one), in this browser` : `Saved “${name}” for this visit: the browser wouldn't keep it`;
  profileName.value = '';
}
async function deleteProfile() {
  const n = shownProfileOwn.value;
  if (!n || !(await host.confirm(`Delete your profile “${n}” from this browser? Locks that use it keep their shape.`))) return;
  saveOwnProfiles(withoutOwnProfile(ownProfiles.value, n));
  ed.ui.message = `Deleted your profile “${n}”`;
}
const brush = reactive({ strength: 0.5, radius: 60, amount: 0.35 });
const deg = (v: number) => `${Math.round(v)}°`;
const tips = [{ value: 'point', label: 'Point', title: 'Every column meets in one vertex at the tip' }, { value: 'gradual', label: 'Gradual', title: 'Columns merge one per loop towards the tip' }, { value: 'open', label: 'Open', title: 'The tip is left as wide as its curves end' }];
const mm = (v: number) => `${(v * 1000).toFixed(1)} mm`;
const pct = (v: number) => `${Math.round(v * 100)} %`;
// a flat lock's split tips (B9): Off, or 2–6 points
const splitCounts = [{ value: '0', label: 'Off', title: 'One tip' }, ...[2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n), title: `${n} points` }))];
function setSplitCount(ribbonId: string, n: number) {
  if (n >= 2) ed.setSplit(ribbonId, { n }, `Split tip: ${n} points`);
  else ed.setSplit(ribbonId, false, 'No split tip');
}
// the shadow line's reach is MToon's shading shift turned round: more reach, more shade (B23)
const shadeReach = (look: any) => -(look?.shadeShift ?? SHADE_DEFAULTS.shadeShift);
const signedPct = (v: number) => `${v > 0.005 ? '+' : ''}${Math.round(v * 100)} %`;
const turnsOf = (c: any) => Math.abs(c.d.reduce((s: number, v: number) => s + v, 0));
// H2-20: the braid, three strands plaited along the curve (braid.js)
const BRAID_TITLE = 'Three strands plaited along the curve, each passing over and under in turn, a stitch half as long as the plait is wide, gathered at a tie into a loose tuft. One undo step';
/** The plait's width (m, twice its radius at the root), live: the radius at the middle and tip keep their share of it. */
function setBraidWidth(v: number) {
  const u = tube.value;
  if (!u || !(u.r[0] > 0)) return;
  const k = v / (2 * u.r[0]);
  ed.setProps('tube', u.id, { r: u.r.map((x: number) => Math.min(x * k, 0.06)) });
}
// B11: the drill ringlet, and a curl set for the whole lock or place by place (PRD H2-6, H2-7)
const DRILL_TITLE = 'A flat ribbon twisted about the curve so it wraps like a drill: wide at the root, narrowing to the tip, eight turns (Twist › Turns at full weight changes them). One undo step';
const curlSet = ref('whole');
const curlSets = [{ value: 'whole', label: 'Whole lock' }, { value: 'places', label: 'Per place' }];
const curlPlaces = ['Start', 'A third', 'Two thirds', 'Tip'];
const curlEven = (v: number[]) => v.every((x) => Math.abs(x) === Math.abs(v[0]));
function setTwistSmooth(on: boolean) {
  const t = tube.value;
  if (!t?.twist) return;
  const tw = { ...t.twist };
  if (on) tw.smooth = true; else delete tw.smooth;
  ed.setProps('tube', t.id, { twist: tw }, on ? 'Smooth wraps' : 'No smooth wraps');
}

const live = () => { ed.ui.revision; return ed.document; };
const doc = computed<any>(() => live());
const groups = computed<any[]>(() => { const d = live(); return d.groups.map((g: any) => ({
  ...g,
  curves: d.curves.filter((c: any) => c.group === g.id && (c.id !== ed.ui.drawing || c.id === ed.ui.extending)), // a new curve shows once drawn; one carried on stays listed
  walls: d.walls.filter((w: any) => w.group === g.id),
  meshes: (d.meshes || []).filter((k: any) => k.group === g.id), // locks turned into meshes (H2-29)
})); });
// locks turned into meshes (H2-29): the selected ones, and why a selected lock can't become one
const meshSel = computed<any>(() => { const d = live(); if (ed.sel.curves.length || !ed.sel.meshes.length) return null; const ks = ed.sel.meshes.map((id: string) => getMesh(d, id)).filter(Boolean); return ks.length ? { list: ks, ids: ks.map((k: any) => k.id), verts: ks.reduce((n: number, k: any) => n + k.pos.length, 0), why: ks.map((k: any) => lockWhy(d, k.id)).find(Boolean) || '' } : null; });
// the selected accessory (H2-14), when only one is selected
const accSel = computed<any>(() => { const d = live(); return ed.sel.accessories.length === 1 && !ed.sel.curves.length ? getAccessory(d, ed.sel.accessories[0]) : null; });
const accessories = computed<any[]>(() => { void ed.ui.revision; return doc.value.accessories || []; });
// which accessories follow a lock (H2-14: they go out in the hair item) and how many follow the head (the accessory item)
const onLocks = computed<Set<string>>(() => { void ed.ui.revision; const d = doc.value; if (!(d.accessories || []).some((a: any) => a.on)) return new Set(); const sm = sampleCurves(d); return new Set((d.accessories || []).filter((a: any) => lockFrame(d, a, sm)).map((a: any) => a.id)); });
const headAccessories = computed(() => accessories.value.filter((a: any) => !onLocks.value.has(a.id)).length);
// the group of the lock the selected accessory follows, for its panel, or ''
const accLock = computed(() => { const a = accSel.value; if (!a || !onLocks.value.has(a.id)) return ''; const d = live(); const g = getCurve(d, a.on.ref)?.group ?? meshOf(d, a.on.ref)?.group; return (getGroup(d, g)?.name || 'a lock') + (a.on.flip ? ' (its mirrored side)' : ''); });
// a paired copy on a lock of its own (a group that isn't mirrored): that lock's group, or ''
const accPairLock = computed(() => { const d = live(), a = accSel.value; if (!accLock.value || !a?.mirror || !a.on?.pair) return ''; const r = a.on.pair.ref, g = getCurve(d, r)?.group ?? meshOf(d, r)?.group; return getGroup(d, g)?.name || 'a lock'; });
const placingName = computed(() => LIBRARY.find((e) => e.id === ed.ui.placing)?.name || '');
function startPlacing(id: string) { ed.ui.placing = ed.ui.placing === id ? null : id; if (ed.ui.placing && tool.value !== 'select' && tool.value !== 'move') tool.value = 'select'; }
const kindOf = (k: string): any => (KINDS as Record<string, any>)[k];
const meshWhyNow = computed(() => { const d = live(); return curve.value ? meshWhy(d, curve.value.id) : ''; });
const meshable = computed(() => { const d = live(); return ed.sel.curves.filter((id: string) => !meshWhy(d, id)); });
const curve = computed<any>(() => { const d = live(); const c = ed.sel.curves.length === 1 ? getCurve(d, ed.sel.curves[0]) : null; return c && { ...c }; });
const tube = computed<any>(() => { const d = live(); const u = curve.value ? tubeOfCurve(d, curve.value.id) : null; return u && structuredClone(u); });
const curveWalled = computed(() => { const d = live(); return !!curve.value && curveTaken(d, curve.value.id); });
// why the selected curve can't be closed into a loop (H2-9); an open loop can always be opened
const loopWhy = computed(() => { const d = live(); return !curve.value || curve.value.closed ? '' : loopProblem(d, curve.value.id) || ''; });
// several curves selected (B19): their profile locks' tips set together
const many = computed<any>(() => {
  const d = live(), ids = ed.sel.curves;
  if (ids.length < 2) return null;
  const tubes = tubesOn(d, ids), flat = ids.filter((id: string) => ribbonOfCurve(d, id)).length;
  const firstRibbon = ids.map((id: string) => ribbonOfCurve(d, id)).find(Boolean) || null;
  return { ids: [...ids], count: ids.length, tips: tipsOf(tubes), segs: segmentsOf(d, tubes), waves: wavesOf(tubes), lengths: lengthsOf(d, ids), firstTube: tubes[0] || null, firstRibbon, flat, other: ids.length - tubes.length - flat };
});
// Length on many locks: how much longer while the slider is held (back to 0 once let go), and where along each lock it starts
const lengthBy = ref(0), lengthFrom = ref(LENGTH_DEFAULTS.from);
const signedMm = (v: number) => `${v > 0 ? '+' : ''}${mm(v)}`;
const cm = (v: number) => `${+(v * 100).toFixed(1)} cm`;
function lengthMany(by: number, release = false) {
  const m = many.value;
  if (!m) return;
  lengthBy.value = by;
  if (release) nextTick(() => (lengthBy.value = 0)); // a tick later, so the slider sees it change even after a typed length
  ed.lengthenLocks(m.ids, by, { from: lengthFrom.value }, release || null);
}
const manyTip = computed(() => { const t = many.value?.tips; return !t?.count ? '' : t.pointed === t.count ? 'point' : t.pointed === 0 ? 'open' : ''; });
const spread = (s: any) => (s && s.max - s.min > 0.005 ? ' (mixed)' : '');
// a lock's mesh budget (H2-22, core/segments.js): its points round and loop length, and its group's loop length
const tubeSeg = computed<any>(() => { const u = tube.value; if (!u || u.braid) return null; const d = live(); return { split: u.seg?.split ?? 1, around: pointsAround(u), curved: curvedEdges(u), step: stepOf(d, u), groupStep: stepOf(d, { group: u.group }), own: u.seg?.step != null }; });
const manyGroupStep = computed(() => { const t = many.value?.firstTube; return t ? stepOf(live(), { group: t.group }) : 0.0094; });
const ribbon = computed<any>(() => { const d = live(); const r = curve.value ? ribbonOfCurve(d, curve.value.id) : null; return r && structuredClone(r); });
const ribAt = computed<any>(() => {
  const r = ribbon.value, c = curve.value;
  if (!r || !c) return null;
  const a = ed.sel.anchors.find((x: string) => c.anchors.includes(x)) || c.anchors[Math.floor(c.anchors.length / 2)];
  const v = r.k[a] || { w: ed.ui.lockWidth / 2, r: 0 };
  return { anchor: a, width: v.w * 2, rot: v.r ?? 0, some: ed.sel.anchors.some((x: string) => c.anchors.includes(x)) };
});
const ribTargets = () => { const c = curve.value; const picked = ed.sel.anchors.filter((x: string) => c.anchors.includes(x)); return picked.length ? picked : null; };
const zipN = computed(() => { live(); return ed.sel.anchors.length === 1 ? ed.zipCounts() : { up: 0, down: 0 }; });
const setTube = (k: string, i: number, v: number) => { const u = tube.value; if (!u) return; const arr = [...u[k]]; arr[i] = v; ed.setProps('tube', u.id, { [k]: arr }); };
const wall = computed<any>(() => { const d = live(); const w = ed.sel.walls.length === 1 ? getWall(d, ed.sel.walls[0]) : null; return w && { ...w }; });
const group = computed<any>(() => { const d = live(); const g = ed.sel.group ? getGroup(d, ed.sel.group) : null; return g && { ...g }; });
const conv = computed<any>(() => group.value?.conv || null);
const groupTips = computed<any>(() => {
  if (!group.value) return null;
  const t = tipsOf(tubesOfGroup(live(), group.value.id));
  // its locks differ from the group's Tips when some were set on their own, or in a document from before B19
  return { ...t, differ: t.pointed !== (group.value.conv?.tip === 'open' ? 0 : t.count) };
});
// the selected group's straight cut (core/straightCut.js) and how far it goes; null where there is nothing to cut (a crown, a scalp cover alone)
const groupCut = computed<any>(() => {
  const d = live(), g = group.value;
  if (!g || (d.crowns || []).some((k: any) => k.group === g.id)) return null;
  const samples = sampleCurves(d), reach = cutReach(d, g, samples);
  return reach.count ? { cut: g.cut || null, reach, start: suggestCut(d, g.id, samples) } : null;
});
const guideLine = computed<any>(() => { const d = live(); const g = ed.sel.guides.length === 1 ? getGuide(d, ed.sel.guides[0]) : null; return g && { ...g }; });
const guidesAll = computed<any[]>(() => live().guides || []);
const crownsAll = computed<any[]>(() => live().crowns || []);
// the selected group's scalp cover (gap plan B4), if it is one
const scalpCover = computed<any>(() => { const g = group.value; const k = g && (live().scalps || []).find((x: any) => x.group === g.id); return k ? { ...k } : null; });
// its hairline being shaped point by point (H2-28): the handles in the view, mirrored in a mirrored group
const scalpOutline = computed<any>(() => (scalpCover.value?.line ? { id: scalpCover.value.id, mirror: !!group.value?.sym } : null));
// the root area (H2-28): how much of the head it covers, and the locks rooted off it
const rootInfo = computed(() => { void ed.ui.revision; const a = doc.value.rootArea; const n = areaSize(a); return { cells: n, pct: a ? Math.round((n / (a.rows * a.cols)) * 100) : 0, outside: n ? rootsOutside(doc.value).length : 0 }; });
async function makeCurtain() {
  busy.value = true;
  await new Promise((r) => setTimeout(r, 30)); // measuring the head takes a moment
  try { ed.makeCurtain(view.value?.scalpField(), view.value?.curtainBody()); } finally { busy.value = false; }
}
async function addScalpCover() {
  busy.value = true;
  await new Promise((r) => setTimeout(r, 30)); // let "Working…" show: measuring the head takes a moment
  try { ed.addScalp(view.value?.scalpField()); } finally { busy.value = false; }
}
async function remeasureScalp(id: string) {
  busy.value = true;
  await new Promise((r) => setTimeout(r, 30));
  try { ed.remeasureScalp(id, view.value?.scalpField()); } finally { busy.value = false; }
}
const selCount = computed(() => ed.sel.curves.length + ed.sel.walls.length + ed.sel.anchors.length + ed.sel.guides.length + ed.sel.meshes.length + ed.sel.accessories.length + (ed.sel.group ? 1 : 0) + (guideSelected.value ? 1 : 0));
const showGuidePanel = computed(() => guideSelected.value && !!guide.value && !curve.value && !many.value && !meshSel.value && !wall.value && !group.value && !guideLine.value && !ed.sel.anchors.length); // selected locks come first (B10)
const nothingSelected = computed(() => !accSel.value && !curve.value && !many.value && !meshSel.value && !wall.value && !group.value && !guideLine.value && !ed.sel.anchors.length && !showGuidePanel.value);
function toggleGroup(id: string) { openGroups[id] = !openGroups[id]; hover.value = null; } // its rows go: nothing stays lit
// the row a pick in the viewport asks the outliner to bring into view, counted so the same row can be asked again
const reveal = ref<{ id: string; n: number }>({ id: '', n: 0 });
// the outliner row under the pointer, lit in the viewport (B16)
const hover = ref<{ kind: string; id: string } | null>(null);
const hoverOn = (kind: string, id: string) => { hover.value = { kind, id }; };
// a lock picked in the viewport: its group opened in the outliner and its row brought into view
function onPicked(s: { kind: string; id: string } | null) {
  guideSelected.value = false;
  if (!s) return;
  toTab('main');
  const d = ed.document;
  const groupId = s.kind === 'group' ? s.id : s.kind === 'curve' ? getCurve(d, s.id)?.group : getWall(d, s.id)?.group;
  if (!groupId) return;
  leftTab.value = 'locks';
  if (s.kind !== 'group') openGroups[groupId] = true;
  reveal.value = { id: s.kind === 'group' ? `group-${s.id}` : `row-${s.id}`, n: reveal.value.n + 1 }; // a host's outliner brings it into view too
  nextTick(() => document.getElementById(s.kind === 'group' ? `group-${s.id}` : `row-${s.id}`)?.scrollIntoView({ block: 'nearest' }));
}
// layers (H2-15): the one new curves are drawn into, a group's curves by layer, and moving a curve to another layer
const layerName = (id: string) => LAYERS.find((l: any) => l.id === id)?.name || 'Mid';
const layerColor = (id: string) => LAYERS.find((l: any) => l.id === id)?.color || '#5fbf7a';
const activeLayer = computed({ get: () => ed.ui.layer || 'mid', set: (v: string) => { ed.ui.layer = v; } });
const byLayer = (curves: any[], id: string) => curves.filter((c) => layerOf(c) === id);
function pickLayer(g: any, id: string, e: MouseEvent) {
  ed.ui.layer = id;
  guideSelected.value = false;
  const ids = byLayer(g.curves, id).map((c: any) => c.id);
  if (!ids.length) { if (!e.shiftKey) ed.clearSelection(); return; }
  if (!e.shiftKey) ed.clearSelection();
  for (const c of ids) ed.select('curve', c, { add: true });
}
function setLayer(id: string) {
  const ids = [...ed.sel.curves];
  if (!ids.length) { ed.ui.layer = id; return; }
  for (const c of ids) ed.setProps('curve', c, { layer: id });
  ed.commitProps(`Move to ${layerName(id)}`);
  ed.ui.layer = id;
}
function selectGroup(id: string) { guideSelected.value = false; ed.selectGroup(id); toTab('main'); }
function selectItem(kind: string, id: string, e: MouseEvent) { guideSelected.value = false; ed.select(kind, id, { add: e.shiftKey }); }
function selectGuide() { ed.clearSelection(); ed.sel.group = null; guideSelected.value = true; toTab('main'); }
function toggleSym(g: any) { ed.setProps('group', g.id, { sym: !g.sym }, g.sym ? 'Mirror off' : 'Mirror on'); }

// ---- the budget readout (H2-22) ----
const fps = ref(60);
const totals = computed(() => {
  guideRev.value;
  const c = converted.value;
  let verts = 0, tris = 0;
  if (c) for (const g of c) { verts += g.vertices; tris += g.tris; }
  if (guide.value && guide.value.look.visible) { verts += guide.value.vertCount; tris += guide.value.triCount; }
  return { verts, tris };
});
const selectedBudget = computed<any>(() => {
  guideRev.value;
  if (guideSelected.value && guide.value) return { verts: guide.value.vertCount, tris: guide.value.triCount };
  const c = converted.value;
  if (c && ed.sel.group) { const g = c.find((x: any) => x.group === ed.sel.group); if (g) return { verts: g.vertices, tris: g.tris }; }
  return null;
});
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const convTotals = computed<any[] | null>(() => {
  const c = converted.value;
  if (!c) return null;
  const sum = (k: string) => c.reduce((s: number, g: any) => s + g[k], 0);
  return [['Locks', sum('locks')], ...(sum('tubes') ? [['Profile locks', sum('tubes')]] : []), ['Quads', sum('quads')], ['Triangles', sum('tris')], ['Vertices', sum('vertices')]];
});
const docCounts = computed<any[]>(() => { const d = live(); return [['Groups', d.groups.length], ['Curves', d.curves.length], ['Walls', d.walls.length], ['Anchors', Object.keys(d.anchors).length]]; });

// ---- the camera, for the view cube and the brush ring ----
const cam = reactive({ yaw: 0, pitch: 0, side: 'front' });
const cursor = reactive({ x: -100, y: -100, px: 0, reach: 0 });
let endWatch = () => {};
function watchCamera() {
  const s = view.value?.stage;
  if (!s) return;
  const d = s.camera.position.clone().sub(s.controls.target);
  const L = d.length() || 1;
  cam.yaw = Math.atan2(d.x, d.z);
  cam.pitch = Math.asin(Math.max(-1, Math.min(1, d.y / L)));
  const ax = [['left', d.x], ['right', -d.x], ['top', d.y], ['bottom', -d.y], ['front', d.z], ['back', -d.z]] as [string, number][];
  cam.side = ax.sort((a, b) => b[1] - a[1])[0][0];
  fps.value = s.fps;
  const h = s.renderer.domElement.clientHeight || 1;
  cursor.px = (sculpt.radius / (2 * L * Math.tan((s.camera.fov * Math.PI) / 360))) * h;
  cursor.reach = (proportional.radius / (2 * L * Math.tan((s.camera.fov * Math.PI) / 360))) * h;
}
function onCursor(p: { x: number; y: number }) { cursor.x = p.x; cursor.y = p.y; }
function viewFrom(side: string) { view.value?.viewFrom(side); }

// ---- workspace ----
const workspaces = [{ value: 'locks', label: 'Locks' }, { value: 'generated', label: 'Generated hair' }, { value: 'references', label: 'References' }];
const workspaceLabel = computed(() => workspaces.find((w) => w.value === workspace.value)?.label || '');
function setWorkspace(w: string) {
  workspace.value = w;
  if (w === 'locks') { leftTab.value = 'locks'; if (sculpt.kind === 'cards') { sculpt.kind = 'move'; if (tool.value === 'sculpt') tool.value = 'select'; } } // the brushes go on to the locks (B5)
  else if (w === 'generated') { leftTab.value = 'meshes'; if (guide.value) selectGuide(); }
  else { leftTab.value = 'ref'; toTab('display'); }
}
function onWorkspace(e: Event) { setWorkspace((e.target as HTMLSelectElement).value); }
const drawAs = computed({ get: () => (ed.ui.lock ? 'flat' : 'curve'), set: (v: string) => { ed.ui.lock = v === 'flat'; } });

// ---- undo, keys ----
// the generated hair's changes (brush strokes, Fit to scalp) undo first while it's what you're working on
const onHair = () => (tool.value === 'sculpt' && sculptTarget.value === 'guide') || (guideSelected.value && !!guide.value);
function undo() { if (tool.value === 'sketch' && undoSketch()) return; if (onHair() && meshUndo.length) undoStroke(); else ed.undo(); }
function redo() { if (tool.value === 'sketch' && redoSketch()) return; if (onHair() && meshRedo.length) redoStroke(); else ed.redo(); }
function onKey(e: KeyboardEvent) {
  if (!inFront()) return;
  const t = e.target as HTMLElement;
  if (t?.closest?.('input, textarea, select')) return;
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (mod && k === 'y') { e.preventDefault(); redo(); return; }
  if (mod && k === 's') { e.preventDefault(); saveProject(e.shiftKey && hostSaves.value); return; }
  if (mod) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && tool.value === 'sculpt' && sculpt.kind === 'cards' && cardsPicked.value) { e.preventDefault(); deleteCards(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); ed.deleteSelected(); }
  else if (k === 'v') pickTool('select');
  else if (k === 'd') pickTool('draw');
  else if (k === 'k') pickTool('sketch');
  else if (k === 'r') pickTool('roots');
  else if (k === 'g') pickTool('move');
  else if (k === 'w') ed.wallSelected();
  else if (k === 'j') ed.weldSelected();
  else if (k === 'u') pickTool('guide');
  else if (k === 'x') pickTool('scissors');
  else if (k === 't') pickTool('twist');
  else if (k === 'b') useBrush(sculpt.kind);
  else if (k === 'p') pickTool('place');
  else if (k === 'o') proportional.on = !proportional.on;
  else if (k === 'y') toggleTryOn();
  else if (tool.value === 'place' && (k === '1' || k === '2' || k === '3')) placeMode.value = ({ 1: 'move', 2: 'turn', 3: 'size' } as any)[k];
  else if (k === 'c') mode.value = mode.value === 'mesh' ? 'walls' : 'mesh';
  else if (k === 'f') viewFrom('front');
  else if (e.key === '[') sculpt.radius = Math.max(0.003, sculpt.radius / 1.15);
  else if (e.key === ']') sculpt.radius = Math.min(0.08, sculpt.radius * 1.15);
  else if (e.key === 'Escape' && tool.value !== 'draw') { guide.value?.clearCards(); cardsPicked.value = 0; ed.clearSelection(); ed.sel.group = null; guideSelected.value = false; dialog.value = null; }
}

// ---- menus ----
const menus = computed<Menu[]>(() => {
  ed.ui.revision; meshUndoN.value; guideRev.value; refsRev.value; sketchRev.value;
  const g = guide.value;
  const sel = ed.sel;
  const flip = () => (mode.value = mode.value === 'mesh' ? 'walls' : 'mesh');
  const onGuide = () => (surface.value = surface.value === 'guide' ? 'head' : 'guide');
  return [
    { id: 'file', label: 'File', items: [
      { label: 'New Project…', action: newProject },
      { label: 'New Hairstyle…', action: () => (dialog.value = 'new') },
      { label: 'Open…', action: () => openFile('doc') },
      ...(hostSaves.value
        ? [{ label: 'Save', id: 'save-menu', key: '⌘S', action: () => saveProject() },
           { label: 'Save As…', id: 'save-as-menu', key: '⇧⌘S', action: () => saveProject(true) },
           { label: 'Save Project as ZIP…', id: 'save-zip-menu', action: saveZip }]
        : [{ label: 'Save Project (ZIP)', id: 'save-menu', key: '⌘S', action: () => saveProject() }]),
      { label: 'Save Hairstyle Only (JSON)', action: saveHairstyle },
      { sep: true },
      { label: 'Export Hair Item…', action: () => openExport('hair') },
      { label: 'Export Accessories Item…', id: 'export-accessories-menu', disabled: !headAccessories.value, action: () => openExport('accessories') },
      ...(shell?.handle ? [{ label: 'Use on Avatar', id: 'use-on-avatar', disabled: busy.value, action: useOnAvatar }] : []),
      { sep: true },
      { label: 'Open Generated Hair…', action: () => openFile('guide') },
      { label: 'Open Example Hair', id: 'open-example-hair', action: openExampleGuide },
      { label: 'Export Edited Hair (GLB)', disabled: !g, action: exportGuide },
      { sep: true },
      { label: 'Import Head (VRM)…', action: () => openFile('head') },
      { label: 'Use Clay Head', disabled: info.clay, action: useClay },
    ] },
    { id: 'edit', label: 'Edit', items: [
      { id: 'undo-menu', label: meshUndo.length && onHair() ? 'Undo Hair Change' : ed.ui.undoName ? `Undo ${ed.ui.undoName}` : 'Undo', key: '⌘Z', disabled: !(ed.ui.undoName || (onHair() && meshUndo.length)), action: undo },
      { id: 'redo-menu', label: ed.ui.redoName ? `Redo ${ed.ui.redoName}` : 'Redo', key: '⇧⌘Z', disabled: !(ed.ui.redoName || (onHair() && meshRedo.length)), action: redo },
      { label: 'Delete', key: '⌫', disabled: !sel.curves.length && !sel.walls.length && !sel.anchors.length && !sel.guides.length && !sel.meshes.length && !sel.accessories.length, action: () => ed.deleteSelected() },
      { sep: true },
      { label: 'Select None', key: 'Esc', action: () => { ed.clearSelection(); guideSelected.value = false; } },
    ] },
    { id: 'curves', label: 'Curves', items: [
      { label: 'Wall Between Selected', key: 'W', disabled: sel.curves.length < 2, action: () => ed.wallSelected() },
      { label: 'Weld Anchors', key: 'J', disabled: sel.anchors.length < 2, action: () => ed.weldSelected() },
      { label: 'Cut Curve at Anchor', disabled: sel.anchors.length !== 1, action: () => ed.splitAtAnchor() },
      { label: 'Split Wall', disabled: sel.walls.length !== 1, action: () => ed.splitSelectedWall(view.value?.head) },
      { sep: true },
      { label: 'Add Profile', disabled: !curve.value || curveWalled.value || !!tube.value || !!ribbon.value, action: () => ed.addProfile() },
      { label: 'Make Flat Lock', disabled: !curve.value || curveWalled.value || !!tube.value || !!ribbon.value, action: () => ed.makeFlatLock() },
      { label: 'Make Curtain', id: 'make-curtain-menu', disabled: sel.anchors.length < 2 && !curve.value, action: makeCurtain },
      { label: 'New Hair Sheet', id: 'new-sheet-menu', action: newSheet },
      { label: 'Lattice Around Selection', id: 'lattice-menu', disabled: !sel.curves.length && !sel.walls.length, action: startLattice },
      { label: 'Make Editable Mesh', id: 'make-mesh-menu', disabled: !meshable.value.length, action: () => ed.makeMeshes(meshable.value) },
      { label: 'Back to the Lock', id: 'back-to-lock-menu', disabled: !meshSel.value || !!meshSel.value.why, action: () => ed.backToLocks(meshSel.value.ids) },
      { sep: true },
      { label: 'Paint Roots', key: 'R', action: () => pickTool('roots') },
      { label: 'Select Locks Rooted Outside', id: 'roots-outside-menu', disabled: !rootInfo.value.cells, action: () => ed.selectRootsOutside() },
      { label: 'Root Area from the Hairline', action: () => ed.rootsFromHairline(view.value?.head?.center) },
      { label: 'Show Root Area', checked: rootBrush.shown, action: () => (rootBrush.shown = !rootBrush.shown) },
      { label: 'Clear Root Area', disabled: !doc.value.rootArea, action: () => ed.clearRoots() },
      { sep: true },
      { label: 'Draw Flat Locks', checked: !!ed.ui.lock, action: () => (ed.ui.lock = !ed.ui.lock) },
      { sep: true },
      ...LAYERS.map((l: any) => ({ label: `Draw into ${l.name}`, checked: activeLayer.value === l.id, action: () => setLayer(l.id) })),
      { sep: true },
      { label: 'Convert to Mesh', key: 'C', checked: mode.value === 'mesh', action: flip },
    ] },
    { id: 'meshes', label: 'Meshes', items: [
      { label: 'Show Converted Mesh', key: 'C', checked: mode.value === 'mesh', action: flip },
      { label: 'Show Walls', checked: showWalls.value, action: () => (showWalls.value = !showWalls.value) },
      { sep: true },
      { label: 'Generated Hair Visible', checked: !!g?.look.visible, disabled: !g, action: () => guideLook({ visible: !g.look.visible }) },
      { label: 'See-through', checked: g?.look.mode === 'ghost', disabled: !g, action: () => guideLook({ mode: 'ghost' }) },
      { label: 'Solid', checked: g?.look.mode === 'solid', disabled: !g, action: () => guideLook({ mode: 'solid' }) },
      { label: 'Wires', checked: g?.look.mode === 'wire', disabled: !g, action: () => guideLook({ mode: 'wire' }) },
      { label: 'Draw onto Generated Hair', checked: surface.value === 'guide', disabled: !g, action: onGuide },
      { label: 'Keep Curves Outside the Body', checked: keepOut.value, action: () => (keepOut.value = !keepOut.value) },
      { label: 'Check Hair in the Eyes', id: 'check-eyes', action: () => checkEyes(false) },
      { label: 'Move Hair Clear of the Eyes', id: 'clear-eyes', action: () => checkEyes(true) },
      { label: 'Make Locks from Its Spring Chains', disabled: !g, action: locksFromGuide },
      { label: 'Fit Generated Hair to Head', disabled: !g, action: fitToHead },
      { label: 'Fit Generated Hair to Scalp', disabled: !g, action: fitScalp },
      { label: 'Move and Resize Generated Hair', key: 'P', disabled: !g, action: () => pickTool('place') },
      { sep: true },
      { label: 'Close Generated Hair', disabled: !g, action: closeGuide },
    ] },
    { id: 'guides', label: 'Guides', items: [
      { label: 'Loop Guide Tool', key: 'U', action: () => (tool.value = 'guide') },
      { label: 'Add Crown', action: () => ed.addCrown(view.value?.fitCrown()) },
      { label: 'Add Scalp Cover', id: 'add-scalp-menu', action: addScalpCover },
      { label: 'New Group', action: () => ed.newGroup() },
      { label: 'Mirror Selected Group', checked: !!group.value?.sym, disabled: !group.value, action: () => toggleSym(group.value) },
    ] },
    { id: 'reference', label: 'Reference', items: [
      ...SIDES.map((s: string) => ({ label: `Load ${s[0].toUpperCase()}${s.slice(1)} Picture…`, action: () => pickReference(s) })),
      { sep: true },
      { label: 'Show Each Only in Its Own View', checked: refOwnView.value, action: () => setOwnView(!refOwnView.value) },
      { label: 'Clear Pictures', disabled: !hasRefs.value, action: () => { for (const s of SIDES) setReference(s, null); } },
      { sep: true },
      { label: 'Sketch', key: 'K', id: 'sketch-menu', action: () => pickTool('sketch') },
      { label: 'Show Sketches', checked: sketch.shown, action: () => (sketch.shown = !sketch.shown) },
      { label: 'Trace Sketches Seen into Locks', disabled: !sketch.strokes.length, action: traceSketches },
      { label: 'Clear All Sketches', disabled: !sketch.strokes.length, action: () => clearSketches(true) },
    ] },
    { id: 'preview', label: 'Preview', items: [
      { label: 'Front View', key: 'F', action: () => viewFrom('front') },
      { label: 'Back View', action: () => viewFrom('back') },
      { label: 'Left View', action: () => viewFrom('left') },
      { label: 'Right View', action: () => viewFrom('right') },
      { label: 'Top View', action: () => viewFrom('top') },
      { sep: true },
      { id: 'try-on-menu', label: tryOn.on ? 'Stop Trying On' : 'Try On (Spring Bones)', key: 'Y', action: toggleTryOn },
      { label: 'Spring Colliders', checked: useColliders.value, action: () => setColliders(!useColliders.value) },
      { label: 'Show Colliders', checked: tryOn.show, disabled: !tryOn.on || !useColliders.value, action: () => { tryOn.show = !tryOn.show; view.value?.showColliders(tryOn.show); } },
    ] },
    { id: 'settings', label: 'Settings', items: [
      { label: 'Show Walls', checked: showWalls.value, action: () => (showWalls.value = !showWalls.value) },
      { label: 'Draw onto Generated Hair', checked: surface.value === 'guide', disabled: !g, action: onGuide },
      { label: 'Keep Curves Outside the Body', checked: keepOut.value, action: () => (keepOut.value = !keepOut.value) },
      { label: 'Draw Flat Locks', checked: !!ed.ui.lock, action: () => (ed.ui.lock = !ed.ui.lock) },
      { label: 'Reference Pictures Only in Their Own View', checked: refOwnView.value, action: () => setOwnView(!refOwnView.value) },
    ] },
    { id: 'debug', label: 'Debug', items: [
      { label: 'Copy Hairstyle as JSON', action: () => copyText(ed.saveText(), 'The hairstyle is on the clipboard') },
      { label: 'Copy Conversion Report', action: () => copyText(JSON.stringify(commands.convert(), null, 2), 'The conversion report is on the clipboard') },
      { label: 'Remake the Sample on This Head', action: async () => { const text = await generateSample(view.value); if (text) ed.openAsNew(text, 'Remake the sample'); } },
      { sep: true },
      { label: 'Reset View', action: () => viewFrom('front') },
    ] },
    { id: 'help', label: 'Help', items: [
      { label: 'Help', id: 'help-menu', action: () => { rightTab.value = 'help'; helpFocus.value++; nextTick(() => document.getElementById('help-search')?.focus()); } },
      { label: 'Walkthrough', id: 'walkthrough-menu', action: () => startWalk() },
      { sep: true },
      { label: 'Keyboard Shortcuts', action: () => (dialog.value = 'keys') },
      { label: 'About', action: () => (dialog.value = 'about') },
    ] },
  ];
});

// ---- probe commands, as in 1.0 ----
const commands = {
  generateSample: () => generateSample(view.value),
  newDocument: (kind = 'empty') => newFrom(kind),
  convert: () => convertDocument(ed.document, { head: view.value?.head }).map((g: any) => ({ group: g.group, quads: g.quads, tris: g.tris, vertices: g.pos.length })),
  openExampleGuide,
  saveProject: () => writeProject(projectParts()),
  openProject: (bytes: Uint8Array) => openProjectBytes(bytes),
  projectFiles: () => projectFiles(projectParts()),
  /** The eye check's own result (core/eyes.js), with its options; null without eye whites on the head. */
  eyeCheck: (o = {}) => { const eyes = view.value?.stage?.eyeParts(); return eyes ? eyeCheck(ed.document, convertDocument(ed.document, { head: view.value?.head }), eyes, o) : null; },
  checkEyes,
};
async function copyText(text: string, done: string) {
  try { await navigator.clipboard.writeText(text); ed.ui.message = done; } catch { ed.ui.message = 'The clipboard isn\'t available here'; }
}
let takeBack: (() => void) | null = null;
// for an AI agent, through whoever shows the page (docs/AGENTS.md)
const agent = useAgent({
  ed, view, ready: restored, sample: sampleDoc, body: bodyForTryOn, items: itemsForAvatar, colliders: () => useColliders.value, name: () => exportForm.name.trim() || 'Hair', licence: () => exportForm.licence, licences: () => project.licences,
  state: () => ({ name: exportForm.name.trim() || 'Hair', unsaved: unsaved.value && changes.value !== openedAt.value, busy: busy.value, asks: !!dialog.value, wearing: tryOn.on || tryOn.busy, generated: !!guide.value }),
  begin: async (kind, name) => { await clearProject(); if (kind !== 'empty') await newFrom(kind); exportForm.name = name; await nextTick(); openedAt.value = changes.value; },
});
async function onReady(r: any) {
  Object.assign(info, r); if (r.note) ed.ui.message = r.note; refsRev.value++; await restoreProject(); openFromAddress();
  // offered once the kept project is back, so the Avatar never takes an empty hairstyle by mistake
  takeBack = shell?.provide?.('hair', { agent, itemsForAvatar, openFromAvatar, askAuthor: () => openExport('avatar'), thumbnail: async (glb: Uint8Array) => (await view.value?.thumbnail(glb, { size: 256 })) || null, state: () => ({ curves: ed.document.curves.length, name: exportForm.name, item: project.item }), projectIcon: async () => { await Promise.race([restored, new Promise((r) => setTimeout(r, 15000))]); clearTimeout(iconTimer); await drawIcon(); return projectIcon.value ? { png: projectIcon.value.png, name: exportForm.name.trim() || 'Hair', locks: ed.document.curves.length } : null; },
    nap: napOf(() => view.value?.stage, () => ({ unsaved: unsaved.value, steps: !!(ed.ui.undoName || ed.ui.redoName || meshUndo.length), busy: busy.value || tryOn.on || tryOn.busy || presetForm.busy })) }) || null;
}
// Links that open the editor in a given state, for showing a step in a browser that can't click (Craft Anything's panel)
// or sharing it: ?example=1 (the example generated hair) · ?guide=PATH (a generated hair from this site, in place of the
// example) · ?locks=1 (its spring chains as locks) · ?fit=1 (fitted to the
// head) · ?look=bust|clay|textured · ?mode=mesh · ?tool=place|sculpt|draw… · ?tab=main|display|materials ·
// ?head=clay · ?guidelook=ghost|solid|wire · ?left=locks|meshes|guides|ref · ?preset=blockout|sample|empty · ?view=front|back|left|right|top · ?expand=1 (open every
// group in the outliner) · ?layer=bottom|mid|top|accent. Read once.
let linked = false;
async function openFromAddress() {
  if (linked) return;
  linked = true;
  const q = new URLSearchParams(location.search);
  if (![...q.keys()].some((k) => k !== 'renderer')) return;
  const preset = q.get('preset');
  if (preset && ['blockout', 'sample', 'empty'].includes(preset)) await newFrom(preset);
  if (q.get('head') === 'clay') await useClay();
  const from = q.get('guide') ? new URL(q.get('guide')!, location.href) : null;
  if (from && from.origin === location.origin) {
    const res = await fetch(from);
    if (res.ok) await openGuide(new Uint8Array(await res.arrayBuffer()), decodeURIComponent(from.pathname.split('/').pop() || 'hair.glb'));
    else ed.ui.message = `No generated hair at ${from.pathname}`;
  } else if (q.get('example') === '1' || q.get('locks') === '1' || q.get('fit') === '1') await openExampleGuide();
  const gl = q.get('guidelook');
  if (guide.value && gl && ['ghost', 'solid', 'wire'].includes(gl)) guideLook({ mode: gl });
  if (q.get('fit') === '1') await fitToHead(); // fitted around the head first, then tidied by Fit to scalp
  if (q.get('scalp') === '1' || q.get('scalp') === 'snug') { if (q.get('scalp') === 'snug') scalp.snug = 0.5; await fitScalp(); }
  if (q.get('locks') === '1') locksFromGuide();
  const look = q.get('look');
  if (look && ['bust', 'clay', 'textured'].includes(look)) headLook.value = look; // for this visit only
  const light = q.get('light'); // 'view', 'sun', or 'turn,height' in degrees: for this visit only
  if (light) {
    const [turn, height] = light.split(',').map(Number);
    lightForVisit = true;
    if (light === 'view') previewLight.fixed = false;
    else if (light === 'sun') Object.assign(previewLight, { fixed: true, ...SCENE_SUN });
    else if (Number.isFinite(turn)) Object.assign(previewLight, previewLightOf({ fixed: true, turn, height: Number.isFinite(height) ? height : SCENE_SUN.height }));
  }
  if (q.get('mode') === 'mesh') mode.value = 'mesh';
  const t = q.get('tool');
  if (t && tools.some((x) => x.value === t)) pickTool(t);
  const tab = q.get('tab');
  if (tab && rightTabs.some((x) => x[0] === tab)) rightTab.value = tab;
  const left = q.get('left');
  if (left && leftTabs.some((x) => x[0] === left)) leftTab.value = left;
  if (q.get('expand') === '1') for (const g of ed.document.groups) openGroups[g.id] = true;
  const layer = q.get('layer');
  if (layer && LAYERS.some((l: any) => l.id === layer)) ed.ui.layer = layer;
  if (q.get('colliders') === 'show') tryOn.show = true;
  if (q.get('tryon') === '1') { const m = q.get('motion'); if (m && motions.some((x) => x.value === m)) tryOn.motion = m; await startTryOn(); }
  const side = q.get('view');
  if (side) setTimeout(() => viewFrom(side), 50);
}
function onFailed(m: string) { info.failed = m; }

// ---- learning the tool (H2-30): the walkthrough, a tool's settings at the pointer, the radial menus ----
const WALK_KEY = 'vrmx-hair-walkthrough';
// `hosted`: a host listens for the steps (onWalk) and this step's control isn't on the page (the host draws it with its
// own controls), so the host draws the card and the page doesn't
const walk = reactive<{ steps: any[] | null; at: number; offer: boolean; hosted: boolean }>({ steps: null, at: 0, offer: false, hosted: false });
let walkHost = false;
const onPage = (id: string) => { const r = document.getElementById(id)?.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0; };
function goStep(i: number) {
  const st = walk.steps?.[i];
  if (!st) return;
  if (st.tab && leftTabs.some((x) => x[0] === st.tab)) { leftTab.value = st.tab; layout.outlinerFolded = false; }
  if (st.show === 'outliner') layout.outlinerFolded = false;
  walk.at = i;
  walk.hosted = walkHost && !!st.show && !onPage(st.show);
}
function walkData() {
  const st = walk.steps?.[walk.at];
  if (!walk.steps || !st) return null;
  return { at: walk.at, count: walk.steps.length, title: st.title, text: st.text, show: st.show || null, tab: st.tab || null, hosted: walk.hosted };
}
let walkWatch: (() => void) | null = null;
function startWalk() { walk.offer = false; walk.steps = WALKTHROUGH; goStep(0); }
function showControl(id: string, title: string, tab?: string) {
  const st = { title, text: 'Here.', show: id, tab };
  walk.steps = [st]; goStep(0);
}
function endWalk(done: boolean) {
  const many = (walk.steps?.length || 0) > 1;
  walk.steps = null;
  walk.hosted = false;
  if (many) try { localStorage.setItem(WALK_KEY, done ? 'done' : 'ended'); } catch { /* private mode */ }
}
function notNow() { walk.offer = false; try { localStorage.setItem(WALK_KEY, 'not-now'); } catch { /* private mode */ } }
// offered once, never started by itself: not when the address opens a state (a test or a shared link), nor when
// a browser is driven by automation
function offerWalk() {
  let seen: string | null = 'x';
  try { seen = localStorage.getItem(WALK_KEY); } catch { /* private mode: never offered */ }
  walk.offer = !seen && location.search.length <= 1 && !navigator.webdriver;
}

const toolKeys: Record<string, string> = Object.fromEntries(tools.map((t) => [t.key.toLowerCase(), t.value]));
const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
const optsBar = ref<HTMLElement | null>(null);
const atPointer = ref<{ x: number; y: number } | null>(null);
let heldKey = '', heldTimer = 0, keptOpen = false;
const inField = (e: Event) => !!(e.target as HTMLElement)?.closest?.('input, textarea, select');
function showAtPointer() {
  atPointer.value = { x: pointer.x + 14, y: pointer.y + 14 };
  nextTick(() => { // kept inside the window: to the pointer's left, or above it, when there is no room
    const el = optsBar.value, a = atPointer.value;
    if (!el || !a) return;
    const W = window.innerWidth, H = window.innerHeight, w = el.offsetWidth, h = el.offsetHeight;
    atPointer.value = { x: a.x + w > W - 8 ? Math.max(8, pointer.x - 14 - w) : a.x, y: a.y + h > H - 8 ? Math.max(8, pointer.y - 14 - h) : a.y };
  });
}
function closeAtPointer() { atPointer.value = null; keptOpen = false; }
// a kept-open bar closes when the pointer leaves it, but not while one of its menus is open (a select's list is drawn
// outside the page, and the bar going back to its row under it would lose the choice); a click elsewhere closes it then
function leaveOptions() {
  if (!keptOpen) return;
  const f = document.activeElement as HTMLElement | null;
  if (f?.tagName === 'SELECT' && optsBar.value?.contains(f)) return;
  closeAtPointer();
}
function overOptions() {
  const r = optsBar.value?.getBoundingClientRect();
  return !!r && pointer.x >= r.left && pointer.x <= r.right && pointer.y >= r.top && pointer.y <= r.bottom;
}

type RadialItem = { value: string; name: string; icon: string; key?: string; on?: boolean };
const radial = ref<{ id: string; label: string; x: number; y: number; hot: number; items: RadialItem[]; pick: (i: number) => void } | null>(null);
// round the ring: Top above, Bottom below, Right and Front on the right, Back and Left on the left
const VIEW_ITEMS: RadialItem[] = [
  { value: 'top', name: 'Top', icon: 'circle-dot' }, { value: 'right', name: 'Right', icon: 'chevron-right' },
  { value: 'front', name: 'Front', icon: 'scan-face', key: 'F' }, { value: 'bottom', name: 'Bottom', icon: 'arrow-down-to-line' },
  { value: 'back', name: 'Back', icon: 'user-round' }, { value: 'left', name: 'Left', icon: 'chevron-left' },
];
function openRadial(kind: 'tools' | 'views') {
  closeAtPointer();
  const [x, y] = ringInside(pointer.x, pointer.y, window.innerWidth, window.innerHeight, radiusFor(kind === 'tools' ? tools.length : VIEW_ITEMS.length));
  if (kind === 'tools') {
    const items = tools.map((t) => ({ value: t.value, name: t.name, icon: t.icon, key: t.key, on: tool.value === t.value }));
    radial.value = { id: 'radial-tools', label: 'Tools', x, y, hot: -1, items, pick: (i) => pickTool(items[i].value) };
  } else {
    radial.value = { id: 'radial-views', label: 'Views', x, y, hot: -1, items: VIEW_ITEMS, pick: (i) => viewFrom(VIEW_ITEMS[i].value) };
  }
}
function pickRadial(i: number) { const r = radial.value; radial.value = null; if (r && i >= 0) r.pick(i); }
function onPointerTrack(e: PointerEvent) {
  pointer.x = e.clientX; pointer.y = e.clientY;
  const r = radial.value;
  if (r) r.hot = sliceAt(e.clientX - r.x, e.clientY - r.y, r.items.length);
}
// before every other key handler (the menus', the viewport's, onKey): the walkthrough's Esc, the held key's repeats,
// and the radial menus' keys are taken here and go no further
function onKeyCapture(e: KeyboardEvent) {
  if (!inFront()) return;
  const k = e.key.toLowerCase(), take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.key === 'Escape' && radial.value) { radial.value = null; take(); return; }
  if (e.key === 'Escape' && walk.steps) { endWalk(false); take(); return; }
  if (e.key === 'Escape' && atPointer.value) { closeAtPointer(); take(); return; }
  if (heldKey && k === heldKey && e.repeat) { take(); return; }
  // while a ring is open or a key is held, other plain keys go nowhere: a second key would leave the ring or the
  // settings open with nothing to close them
  if ((radial.value || heldKey) && k !== heldKey && !e.metaKey && !e.ctrlKey && !['shift', 'alt', 'meta', 'control'].includes(k)) { take(); return; }
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || inField(e) || dialog.value) return;
  if (k === 'q' || k === 'e') { heldKey = k; clearTimeout(heldTimer); openRadial(k === 'q' ? 'tools' : 'views'); take(); return; }
  if (toolKeys[k] && !e.shiftKey) { heldKey = k; clearTimeout(heldTimer); if (keptOpen) closeAtPointer(); heldTimer = window.setTimeout(showAtPointer, 300); }
}
// no field guard here: a key let go while a slider has focus must still close what its hold opened
function onKeyUp(e: KeyboardEvent) {
  if (!inFront()) return;
  if (e.key.toLowerCase() !== heldKey) return;
  heldKey = ''; clearTimeout(heldTimer);
  if (radial.value) { pickRadial(radial.value.hot); return; }
  if (atPointer.value) { if (overOptions()) keptOpen = true; else closeAtPointer(); }
}
function onBlurAll() { heldKey = ''; clearTimeout(heldTimer); radial.value = null; closeAtPointer(); }
function onPointerDownAnywhere(e: PointerEvent) {
  if (radial.value && !(e.target as HTMLElement)?.closest?.('.hs-radial')) radial.value = null;
  if (atPointer.value && !optsBar.value?.contains(e.target as Node) && !(e.target as HTMLElement)?.closest?.('.hs-dropdown, select')) closeAtPointer();
}

// ---- the host's way in (src/hostApi.js; vrmx-studio HAIR-DESIGNER-MAC-PLAN §5): what the panels show, as one small
// snapshot, and the actions the page's own buttons and keys run, by name. A native toolbar or panel reads `state()`,
// hears `onState`, and calls `do(name, …)`; it never sets the page's state any other way.
// a setting's keys that the host sent (never undefined: a key left undefined is left alone)
// The menus as data for a host's menu bar (HOST.md): each item's id is its own, or its menu's and its label's, so a
// host can run it by id however the labels change (Undo's name) and wherever conditional items come and go
// The outliner as data, for a host that draws it itself (vrmx-studio HAIR-DESIGNER-MAC-PLAN step 7): what each tab
// lists, with the ids the actions below take. Sent on a signal of its own, and only once a host listens.
// ---- the Attributes panel as data (the Mac plan's step 7b): one table per tab, drawn by the page (FormRows) and by a host
// that shows the tab with its own controls (docs/hair/HOST.md). A row is what it shows; a control's row carries `set(v)`,
// a button `press()`, which a host reaches by id (setField, pressField). Sliders give `unit` too, so a host can show the
// value while a drag runs ahead of the page: 'pct' (0…1 as %), 'spct' (signed), 'mm' (metres as mm), 'deg', 'x' (a
// factor); without one, the number with `digits` places (2 unless given) and its `suffix`.
const lightTexts = {
  fixed: "Held still as you turn the view, as a scene's sun is, so the shade and the shadow line fall where the game puts them: the side away from the light is in shade. Scene sun is the engine's sample scenes': 45° up, to the character's left.",
  view: 'Lit from up and to the right of the view, so whatever you look at is lit while you draw.',
};
const displaySections = computed<any[]>(() => {
  refsRev.value; guideRev.value; // the pictures and the generated hair hand back the same objects as they change
  const g = guide.value, r = refs.value;
  const view3d: any[] = [
    { kind: 'heading', level: 2, text: '3D View' },
    { kind: 'toggle', id: 'show-walls', label: 'Walls', aria: 'Show walls', value: showWalls.value, set: (v: boolean) => { showWalls.value = !!v; } },
    { kind: 'toggle', id: 'display-converted-mesh', label: 'Converted mesh', value: mode.value === 'mesh', set: (v: boolean) => { mode.value = v ? 'mesh' : 'walls'; } },
    { kind: 'toggle', id: 'item-look', label: "Item's look", aria: "The item's look in Mesh mode", value: itemLook.value, set: (v: boolean) => setItemLook(!!v) },
    { kind: 'caption', text: lookState.error ? `The item's look couldn't be made: ${lookState.error}` : "Mesh mode drawn in the item's own material, as Try On and the game show it: colours, root and shade, highlight and rim, kept up as you change them. Off, each group in one flat colour." },
    { kind: 'heading', level: 3, text: 'Light', gap: 16 },
    { kind: 'segmented', id: 'preview-light', label: 'Light', value: previewLight.fixed ? 'fixed' : 'view', options: [{ value: 'view', label: 'Follows the view' }, { value: 'fixed', label: 'Stays put' }], set: (v: string) => setPreviewLight({ fixed: v === 'fixed' }) },
    ...(previewLight.fixed ? [
      { kind: 'slider', id: 'light-turn', mt: true, label: 'Turn', value: previewLight.turn, min: -180, max: 180, step: 1, centred: true, reset: SCENE_SUN.turn, display: deg(previewLight.turn), unit: 'deg', help: 'Round the character from in front: towards its left, or past 90° behind it', set: (v: number) => setPreviewLight({ turn: v }) },
      { kind: 'slider', id: 'light-height', label: 'Height', value: previewLight.height, min: 0, max: 90, step: 1, reset: SCENE_SUN.height, display: deg(previewLight.height), unit: 'deg', help: 'Up from level', set: (v: number) => setPreviewLight({ height: v }) },
      { kind: 'buttons', items: [{ id: 'light-sun', label: 'Scene sun', icon: 'sun', disabled: previewLight.turn === SCENE_SUN.turn && previewLight.height === SCENE_SUN.height, press: () => setPreviewLight({ ...SCENE_SUN }) }] },
    ] : []),
    { kind: 'caption', gap: 6, text: previewLight.fixed ? lightTexts.fixed : lightTexts.view },
    { kind: 'heading', level: 3, text: 'Head', gap: 16 },
    { kind: 'kv', items: [
      { k: 'Head', v: info.clay ? 'Clay head' : info.title ? `${info.title}${info.version ? ` (VRM ${info.version})` : ''}` : '—' },
      { k: 'Renderer', v: `${backendNames[info.backend] || info.backend || '—'} · VRMX engine` },
    ] },
    { kind: 'buttons', items: [
      { id: 'import-head', label: 'Import head…', icon: 'user-round', press: () => openFile('head') },
      { id: 'clay-head', label: 'Clay head', disabled: !!info.clay, press: () => useClay() },
    ] },
    { kind: 'segmented', id: 'head-look', mt: true, label: 'Head look', value: headLook.value, options: [{ value: 'bust', label: 'Bust' }, { value: 'clay', label: 'Clay' }, { value: 'textured', label: 'Textured' }], set: (v: string) => setHeadLook(v) },
    { kind: 'caption', gap: 6, text: 'Bust trims the body below the neck. Clay or Textured shows it whole, to draw long hair onto the shoulders and back.' },
    { kind: 'segmented', id: 'backend', mt: true, label: 'Renderer', value: backendChoice, options: backends, set: (v: string) => setBackend(v) },
    ...(info.clay ? [{ kind: 'note', tone: 'info', text: "Spec isn't in this build, so the clay head stands in (its head bone is where Spec's is). Import Spec's VRM to draw on it." }] : []),
  ];
  const generated: any[] = g ? [
    { kind: 'heading', level: 3, text: 'Generated hair' },
    { kind: 'segmented', id: 'display-guide-look', label: 'Guide look', value: g.look.mode, options: looks, set: (v: string) => guideLook({ mode: v }) },
    ...(g.look.mode !== 'solid' ? [{ kind: 'slider', id: 'guide-opacity-2', mt: true, label: 'Guide opacity', value: g.look.opacity, min: 0.05, max: 1, step: 0.05, display: pct(g.look.opacity), unit: 'pct', set: (v: number) => guideLook({ opacity: v }) }] : []),
    { kind: 'toggle', id: 'display-guide-visible', label: 'Visible', value: !!g.look.visible, set: (v: boolean) => guideLook({ visible: !!v }) },
  ] : [];
  const axes = ['X', 'Y', 'Z'];
  const transform: any[] = [
    { kind: 'heading', level: 2, text: 'Transform' },
    { kind: 'caption', text: 'Move and resize the generated hair to fit the head. Locks made from it land where it is shown, and Export Edited Hair writes it where it is shown.' },
    ...(g ? [
      { kind: 'buttons', items: [
        { id: 'fit-to-head', label: 'Fit to head', icon: 'scan-face', primary: true, press: () => fitToHead() },
        { id: 'place-tool', label: 'Handles (P)', icon: 'move-3d', on: tool.value === 'place', press: () => pickTool('place') },
      ] },
      { kind: 'segmented', id: 'place-mode', mt: true, label: 'Handles', value: placeMode.value, options: [{ value: 'move', label: 'Move' }, { value: 'turn', label: 'Turn' }, { value: 'size', label: 'Size' }], set: (v: string) => { placeMode.value = v; } },
      ...(place3.fitted ? [{ kind: 'caption', gap: 6, text: place3.fitted }] : []),
    ] : []),
    { kind: 'heading', level: 3, text: 'Translation', gap: 12 },
    ...(g ? axes.map((ax, i) => ({ kind: 'slider', id: `guide-move-${ax.toLowerCase()}`, label: ax, value: place3.t[i], min: -0.15, max: 0.15, step: 0.001, centred: true, reset: 0, display: mm(place3.t[i]), unit: 'mm', set: (v: number) => setPlace('t', i, v) })) : []),
    { kind: 'heading', level: 3, text: 'Rotation' },
    ...(g ? axes.map((ax, i) => ({ kind: 'slider', id: `guide-turn-${ax.toLowerCase()}`, label: ax, value: place3.r[i], min: -180, max: 180, step: 1, centred: true, reset: 0, display: deg(place3.r[i]), unit: 'deg', set: (v: number) => setPlace('r', i, v) })) : []),
    { kind: 'heading', level: 3, text: 'Scale' },
    ...(g ? [
      { kind: 'slider', id: 'guide-scale', label: 'Size', value: place3.u, min: 0.3, max: 2, step: 0.01, reset: 1, display: `${place3.u.toFixed(2)}×`, unit: 'x', set: (v: number) => setPlace('u', 0, v) },
      ...['Width', 'Height', 'Depth'].map((ax, i) => ({ kind: 'slider', id: `guide-size-${ax.toLowerCase()}`, label: ax, value: place3.s[i], min: 0.5, max: 1.6, step: 0.01, reset: 1, display: `${place3.s[i].toFixed(2)}×`, unit: 'x', set: (v: number) => setPlace('s', i, v) })),
      { kind: 'buttons', gap: 6, items: [{ id: 'reset-place', label: 'Back to where it was made', icon: 'rotate-ccw', press: () => resetPlace() }] },
    ] : [{ kind: 'caption', text: 'Open a generated hair to place it.' }]),
  ];
  const shown = SIDES.filter((sd: string) => r?.[sd]?.url);
  const pictures: any[] = [
    { kind: 'heading', level: 3, text: 'Reference pictures' },
    { kind: 'toggle', id: 'display-ref-own-view', label: 'Each only in its own view', value: refOwnView.value, set: (v: boolean) => setOwnView(!!v) },
    ...shown.flatMap((sd: string) => [
      { kind: 'subhead', text: sd, detail: r[sd].name },
      { kind: 'slider', id: `ref-${sd}-opacity`, label: 'Opacity', value: r[sd].opacity, min: 0.05, max: 1, step: 0.05, display: pct(r[sd].opacity), unit: 'pct', set: (v: number) => refUpdate(sd, { opacity: v }) },
      { kind: 'slider', id: `ref-${sd}-scale`, label: 'Size', value: r[sd].scale, min: 0.3, max: 3, step: 0.05, reset: 1, display: `${r[sd].scale.toFixed(2)}×`, unit: 'x', set: (v: number) => refUpdate(sd, { scale: v }) },
      { kind: 'slider', id: `ref-${sd}-lift`, label: 'Height', value: r[sd].lift, min: -0.3, max: 0.3, step: 0.005, centred: true, reset: 0, display: mm(r[sd].lift), unit: 'mm', set: (v: number) => refUpdate(sd, { lift: v }) },
    ]),
    ...(shown.length ? [] : [{ kind: 'caption', gap: 6, text: "No pictures yet: drop them in the outliner's Ref tab or use the Reference menu." }]),
  ];
  return [
    { id: 'view', rows: view3d },
    ...(g ? [{ id: 'generated', rows: generated }] : []),
    { id: 'transform', rows: transform },
    { id: 'pictures', rows: pictures },
  ];
});
// Materials (step 7c): the colours, the toon look, the springs. Its sliders make their undo step when the drag ends
// (`release`); a colour row's value is a CSS hex colour, set as the picker moves and kept with Keep colours, and its
// `reset()` is pressed by the id `<id>-reset`, as the page's own Reset button is.
const materialSections = computed<any[]>(() => {
  void ed.ui.revision; guideRev.value;
  const d = doc.value, look = d.look, g = guide.value;
  const colours: any[] = [
    { kind: 'heading', level: 2, text: 'Materials' },
    { kind: 'caption', text: "Each group's colour is the colour its locks are drawn and written in, at their tips." },
    { kind: 'toggle', id: 'colour-more', label: 'Root and shade colours', gap: 4, help: 'A root colour and a shade colour per group; without them the root is the colour a little darker, and the shade the colour darker and cooler', value: rootShadeShown.value, set: (v: boolean) => { rootShade.value = !!v; } },
    ...d.groups.flatMap((gr: any) => [
      { kind: 'colour', id: `colour-${gr.id}`, label: gr.name, value: gr.color, set: (v: string) => ed.setProps('group', gr.id, { color: v }), reset: () => ed.setProps('group', gr.id, { color: GROUP_COLORS[0] }, 'Colour') },
      ...(rootShadeShown.value ? [
        { kind: 'colour', id: `colour-root-${gr.id}`, label: 'Root', indent: true, value: rootOf(gr), changed: !!gr.root, caption: gr.root ? 'Its own' : 'From the colour', set: (v: string) => ed.setGroupColour(gr.id, 'root', v), reset: () => ed.setGroupColour(gr.id, 'root', null, 'Root colour from the colour') },
        { kind: 'colour', id: `colour-shade-${gr.id}`, label: 'Shade', indent: true, value: shadeOfGroup(gr), changed: !!gr.shade, caption: gr.shade ? 'Its own, darker towards the root as the colour is' : 'From the colour', set: (v: string) => ed.setGroupColour(gr.id, 'shade', v), reset: () => ed.setGroupColour(gr.id, 'shade', null, 'Shade from the colour') },
      ] : []),
    ]),
    ...(rootShadeShown.value ? [{ kind: 'caption', gap: 4, text: 'The shade is the colour on the side away from the light. Root and shade show in Try On and the exported item; Mesh mode draws each group in its one colour.' }] : []),
    { kind: 'buttons', gap: 6, items: [{ id: 'group-colour-done', label: 'Keep colours', icon: 'check', press: () => ed.commitProps('Colour') }] },
  ];
  const lookRows: any[] = [
    { kind: 'heading', level: 3, text: 'Toon look' },
    { kind: 'caption', text: "Light the item's toon material adds on top of the colour, so dark hair still shows its shape: a band of shine round the upper part, moving with the view, and a rim along the outline, each as bright as the group's colour taken towards white. Try On, Mesh mode (with Item's look on) and the exported item show them." },
    { kind: 'toggle', id: 'look-on', label: 'In the item', aria: 'Highlight and rim in the item', help: 'Off, the item is written without them, as a hairstyle saved before they existed', value: !!look, set: (v: boolean) => ed.setLook(v ? {} : false, v ? 'Highlight and rim' : 'No highlight or rim') },
  ];
  if (look) {
    const shine = look.shine ?? LOOK_DEFAULTS.shine, rim = look.rim ?? LOOK_DEFAULTS.rim, reach = shadeReach(look), edge = look.shadeToony ?? SHADE_DEFAULTS.shadeToony;
    lookRows.push(
      { kind: 'slider', id: 'look-shine', mt: true, label: 'Highlight', value: shine, min: 0, max: 1, step: 0.01, reset: LOOK_DEFAULTS.shine, display: pct(shine), unit: 'pct', help: 'How bright the band of shine is', set: (v: number) => ed.setLook({ shine: v }), release: () => ed.commitProps('Highlight') },
      { kind: 'slider', id: 'look-rim', mt: true, label: 'Rim light', value: rim, min: 0, max: 1, step: 0.01, reset: LOOK_DEFAULTS.rim, display: pct(rim), unit: 'pct', help: 'How bright the light along the outline is', set: (v: number) => ed.setLook({ rim: v }), release: () => ed.commitProps('Rim light') },
      { kind: 'label', text: 'Shadow line', gap: 10, help: 'Where the shade starts and how hard its edge is, as MToon draws it in the item' },
      { kind: 'slider', id: 'look-shade-reach', mt: true, label: 'Shade reach', value: reach, min: -0.5, max: 0.5, step: 0.01, centred: true, reset: -SHADE_DEFAULTS.shadeShift, display: signedPct(reach), unit: 'spct', help: 'How far round the shade comes towards the light: more reach, more of the hair in shade', set: (v: number) => ed.setLook({ shadeShift: -v, shadeToony: doc.value.look.shadeToony ?? SHADE_DEFAULTS.shadeToony }), release: () => ed.commitProps('Shade reach') },
      { kind: 'slider', id: 'look-shade-edge', mt: true, label: 'Shadow edge', value: edge, min: 0.5, max: 0.98, step: 0.01, reset: SHADE_DEFAULTS.shadeToony, display: pct(edge), unit: 'pct', help: 'How hard the line between light and shade is: higher is harder', set: (v: number) => ed.setLook({ shadeToony: v, shadeShift: doc.value.look.shadeShift ?? SHADE_DEFAULTS.shadeShift }), release: () => ed.commitProps('Shadow edge') },
      { kind: 'caption', text: "The shade falls where the hair faces away from the light. Spec's body has a reach of +5 % and an edge of 95 %. Near-black hair shows no shadow line unless its group has a shade colour of its own (Root and shade colours)." },
      { kind: 'toggle', id: 'look-outline', label: 'Outline', aria: 'Outline in the item', gap: 10, help: 'A dark line where the hair turns away: round its silhouette, and over the face or other hair where a profile lock or strand lies in front', value: (look.outline || 0) > 0, set: (v: boolean) => ed.setLook(v ? { outline: OUTLINE_DEFAULTS.outline, outlineTone: doc.value.look.outlineTone ?? OUTLINE_DEFAULTS.outlineTone } : { outline: 0 }, v ? 'Outline' : 'No outline') },
    );
    if ((look.outline || 0) > 0) {
      const tone = look.outlineTone ?? OUTLINE_DEFAULTS.outlineTone, tip = look.outlineTip ?? 1;
      lookRows.push(
        { kind: 'slider', id: 'look-outline-width', mt: true, label: 'Line width', value: Math.round(look.outline * 10000) / 10, min: 0.2, max: 3, step: 0.1, reset: OUTLINE_DEFAULTS.outline * 1000, display: `${(look.outline * 1000).toFixed(1)} mm`, digits: 1, suffix: ' mm', help: "How wide the line is, in millimetres on the character (Spec's own is 0.8 mm)", set: (v: number) => ed.setLook({ outline: v / 1000 }), release: () => ed.commitProps('Outline width') },
        { kind: 'slider', id: 'look-outline-tone', mt: true, label: 'Line colour', value: tone, min: 0, max: 0.5, step: 0.01, reset: OUTLINE_DEFAULTS.outlineTone, display: pct(tone), unit: 'pct', help: "How much of the hair's own colour the line keeps: 0 % is black", set: (v: number) => ed.setLook({ outlineTone: v }), release: () => ed.commitProps('Outline colour') },
        { kind: 'slider', id: 'look-outline-tip', mt: true, label: 'Line at tips', value: tip, min: 0.1, max: 1, step: 0.05, reset: 1, display: pct(tip), unit: 'pct', help: `How wide the line is at each lock's tip, against its root: it thins from 30 % of the way along. ${Math.round(LINE_TAPER.tip * 100)} % gives an inked look`, set: (v: number) => ed.setLook({ outlineTip: v }), release: () => ed.commitProps('Line at tips') },
        { kind: 'toggle', id: 'look-line-weights', label: 'Line weight by group', gap: 8, help: "A lighter line for whole groups, such as a fringe or accents lying over the face and other hair, so the outer layers' line reads as the silhouette", value: lineWeightsShown.value, set: (v: boolean) => { lineWeights.value = !!v; } },
        ...(lineWeightsShown.value ? d.groups.map((gr: any) => ({ kind: 'slider', id: `line-${gr.id}`, mt: true, label: gr.name, value: groupLine(gr), min: LINE_LIMITS[0], max: LINE_LIMITS[1], step: 0.05, reset: 1, display: pct(groupLine(gr)), unit: 'pct', help: "This group's line, as a share of the line width", set: (v: number) => ed.setProps('group', gr.id, { line: v < 1 ? v : undefined }), release: () => ed.commitProps('Line weight') })) : []),
        { kind: 'toggle', id: 'look-edge-lines', label: 'Edge lines', aria: 'Line the edges of open sheets', gap: 8, help: "Line the free edges of walls and flat locks too, such as a fringe's tips seen from the front: a thin hem along each edge for the outline to draw round", value: look.edgeLines === true, set: (v: boolean) => ed.setLook({ edgeLines: !!v }, v ? 'Edge lines' : 'No edge lines') },
        { kind: 'caption', text: "Profile locks and strands get the line all round; walls, flat locks and the crown, open sheets, only where they curve away from you, unless Edge lines is on, which lines the free edges of walls and flat locks too (six triangles an edge; not the crown, whose rim counts as a root). The line can't tell the silhouette from one lock over another as the view turns: thinning it at the tips and for the groups that lie in front stands in for that. Edge lines sit at the tips, so they thin too." },
      );
    }
    lookRows.push({ kind: 'toggle', id: 'look-strands', label: 'Strand lines', aria: 'Strand lines in the item', gap: 10, help: "Darker lines along each lock, in the item's colour texture, so the hair reads as strands and not as smooth shells; the studio's hair colour keeps them", value: (look.strandLines || 0) > 0, set: (v: boolean) => ed.setLook(v ? { strandLines: STRAND_DEFAULTS.strandLines, strandDepth: doc.value.look.strandDepth ?? STRAND_DEFAULTS.strandDepth } : { strandLines: 0 }, v ? 'Strand lines' : 'No strand lines') });
    if ((look.strandLines || 0) > 0) {
      const depth = look.strandDepth ?? STRAND_DEFAULTS.strandDepth;
      lookRows.push(
        { kind: 'slider', id: 'look-strand-lines', mt: true, label: 'Lines', value: look.strandLines, min: 1, max: 12, step: 1, reset: STRAND_DEFAULTS.strandLines, display: `${look.strandLines}`, digits: 0, help: 'How many lines across each lock: a wide lock\'s lines are further apart than a thin one\'s', set: (v: number) => ed.setLook({ strandLines: Math.round(v) }), release: () => ed.commitProps('Strand lines') },
        { kind: 'slider', id: 'look-strand-depth', mt: true, label: 'Darkness', value: depth, min: 0.05, max: 0.6, step: 0.01, reset: STRAND_DEFAULTS.strandDepth, display: pct(depth), unit: 'pct', help: "How much darker the darkest line is than the hair's colour", set: (v: number) => ed.setLook({ strandDepth: v }), release: () => ed.commitProps('Strand line darkness') },
        { kind: 'caption', text: 'In the texture, so Try On, Mesh mode with the item\'s look, and the exported item all show them. The crown and the scalp cover stay plain.' },
      );
    }
  }
  const s = springsNow.value;
  const springs: any[] = [
    { kind: 'heading', level: 3, text: 'Springs' },
    { kind: 'slider', id: 'springs-stiffness', mt: true, label: 'Stiffness', value: s.stiffness, min: 0.1, max: 2, step: 0.05, reset: SPRING_DEFAULTS.stiffness, display: s.stiffness.toFixed(2), digits: 2, help: 'How strongly each lock springs back to its drawn shape: higher swings less and settles sooner', set: (v: number) => ed.setSprings({ stiffness: v }), release: () => ed.commitProps('Spring stiffness') },
    { kind: 'slider', id: 'springs-gravity', mt: true, label: 'Gravity', value: s.gravityPower, min: 0, max: 1, step: 0.05, reset: SPRING_DEFAULTS.gravityPower, display: s.gravityPower.toFixed(2), digits: 2, help: 'How much the hair hangs down: above 0 it sags from the drawn shape once worn', set: (v: number) => ed.setSprings({ gravityPower: v }), release: () => ed.commitProps('Spring gravity') },
    { kind: 'slider', id: 'springs-drag', mt: true, label: 'Drag', value: s.dragForce, min: 0.05, max: 1, step: 0.05, reset: SPRING_DEFAULTS.dragForce, display: s.dragForce.toFixed(2), digits: 2, help: 'How much the air holds each lock back: higher trails further behind the head and settles without bouncing; lower keeps up with a slow move but whips past a quick one and bounces', set: (v: number) => ed.setSprings({ dragForce: v }), release: () => ed.commitProps('Spring drag') },
    { kind: 'caption', text: `Written into every spring of the item, so the game swings the hair as Try On does: try them with Sway, Shake or Turn head. Gravity above 0 pulls the worn hair down from the shape you drew (the views here show it as drawn), so lift long locks a little to make up for it.${d.springs ? '' : ' Not set: the item carries the defaults.'}` },
    ...(d.springs ? [{ kind: 'buttons', gap: 8, items: [{ id: 'springs-reset', label: 'Defaults', icon: 'rotate-ccw', press: () => ed.setSprings(false, 'Default springs') }] }] : []),
  ];
  const info = guideInfo.value;
  const generated: any[] = g ? [
    { kind: 'heading', level: 3, text: 'Generated hair' },
    { kind: 'kv', items: [{ k: 'Material', v: info?.materials.join(', ') || '—' }, { k: 'Kind', v: info?.mtoon ? 'MToon (shown by its texture)' : 'PBR' }] },
    { kind: 'toggle', id: 'materials-guide-tint', label: 'Tint as a guide', value: !!g.look.tint, set: (v: boolean) => guideLook({ tint: !!v }) },
  ] : [];
  return [
    { id: 'colours', rows: colours },
    { id: 'look', rows: lookRows },
    { id: 'springs', anchor: 'springs', rows: springs },
    ...(g ? [{ id: 'generated', rows: generated }] : []),
  ];
});
// Main (step 7d): what is selected, so its rows change with the selection. Each context is one section, as the page's
// panel had one; the message and the converted totals follow it. Folds (`fold`) hold rows of their own and keep the
// open state the page remembers (folds.js); `select`, `field` (a text box, with buttons beside it), `graph` (Along the
// lock) and `profile` (the profile editor) are Main's own kinds.
function pickProfileValue(v: string) {
  const u = tube.value;
  if (!u || !v) return;
  if (v.startsWith('own:')) { const n = v.slice(4), P = (ownProfiles.value as any)[n]; if (P) ed.setProfilePoints(u.id, P, n, null); }
  else ed.setProfilePreset(u.id, v, null);
}
const btn = (id: string, label: string, press: () => any, o: any = {}) => ({ id, label, press, ...o });
const groupOptions = () => doc.value.groups.map((g: any) => ({ value: g.id, label: g.name }));
function guideMainRows(): any[] {
  const g = guide.value, info = guideInfo.value;
  return [
    { kind: 'heading', level: 2, text: g.name },
    { kind: 'para', text: 'A generated hair, shown as a guide to draw over. It is never written into the hair item.' },
    { kind: 'fold', key: 'guide-look', title: 'Look', rows: [
      { kind: 'segmented', id: 'guide-look', label: 'Look', value: g.look.mode, options: looks, set: (v: string) => guideLook({ mode: v }) },
      ...(g.look.mode !== 'solid' ? [{ kind: 'slider', id: 'guide-opacity', mt: true, label: 'Opacity', value: g.look.opacity, min: 0.05, max: 1, step: 0.05, display: pct(g.look.opacity), unit: 'pct', set: (v: number) => guideLook({ opacity: v }) }] : []),
      { kind: 'toggle', id: 'guide-visible', label: 'Visible', value: !!g.look.visible, set: (v: boolean) => guideLook({ visible: !!v }) },
      { kind: 'toggle', id: 'guide-draw-onto', label: 'Draw onto it', value: surface.value === 'guide', set: (v: boolean) => { surface.value = v ? 'guide' : 'head'; } },
    ] },
    { kind: 'fold', key: 'guide-fit', title: 'Fit', rows: [
      { kind: 'buttons', gap: 0, items: [btn('main-fit-head', 'Fit to head', () => fitToHead(), { icon: 'scan-face', primary: true }), btn('main-place-tool', 'Move and resize (P)', () => pickTool('place'), { icon: 'move-3d', on: tool.value === 'place' })] },
      { kind: 'segmented', id: 'fit-axes', mt: true, label: 'Fit sizes by', value: fitOpts.axes ? 'axes' : 'one', options: [{ value: 'axes', label: 'Width, height, depth' }, { value: 'one', label: 'One size' }], set: (v: string) => { fitOpts.axes = v === 'axes'; } },
      { kind: 'toggle', id: 'fit-lengths', gap: 6, label: 'Keep the lengths', help: "The scalp takes the fit; each lock's length below it moves with its root instead of growing with the size", value: !!fitOpts.lengths, set: (v: boolean) => { fitOpts.lengths = !!v; } },
      { kind: 'slider', id: 'fit-gap', mt: true, label: 'Gap from the head', value: fitOpts.gap, min: 0, max: 0.015, step: 0.0005, reset: 0.003, display: mm(fitOpts.gap), unit: 'mm', set: (v: number) => { fitOpts.gap = v; } },
      ...(place3.fitted ? [{ kind: 'caption', gap: 6, text: place3.fitted }] : []),
      { kind: 'slider', id: 'guide-size-main', mt: true, label: 'Size', value: place3.u, min: 0.3, max: 2, step: 0.01, reset: 1, display: `${place3.u.toFixed(2)}×`, unit: 'x', set: (v: number) => setPlace('u', 0, v) },
      ...['Width', 'Height', 'Depth'].map((ax, i) => ({ kind: 'slider', id: `guide-main-${ax.toLowerCase()}`, label: ax, value: place3.s[i], min: 0.5, max: 1.6, step: 0.01, reset: 1, display: `${place3.s[i].toFixed(2)}×`, unit: 'x', set: (v: number) => setPlace('s', i, v) })),
      ...['Left–right', 'Up–down', 'Back–front'].map((ax, i) => ({ kind: 'slider', id: `guide-main-move-${i}`, label: ax, value: place3.t[i], min: -0.15, max: 0.15, step: 0.001, centred: true, reset: 0, display: mm(place3.t[i]), unit: 'mm', set: (v: number) => setPlace('t', i, v) })),
      { kind: 'buttons', items: [btn('main-reset-place', 'As it was made', () => resetPlace(), { icon: 'rotate-ccw' }), { text: 'Turning is in Display › Transform.' }] },
    ] },
    { kind: 'fold', key: 'guide-scalp', title: 'Fit to scalp', rows: [
      { kind: 'caption', text: 'Pushes the hair out where it sits inside the head (or touches it); Snug also draws in hair floating just above. Undo takes it back.' },
      { kind: 'slider', id: 'scalp-margin', mt: true, label: 'Gap', value: scalp.margin, min: 0, max: 0.01, step: 0.0005, reset: 0.002, display: mm(scalp.margin), unit: 'mm', set: (v: number) => { scalp.margin = v; } },
      { kind: 'slider', id: 'scalp-snug', label: 'Snug', value: scalp.snug, min: 0, max: 1, step: 0.05, reset: 0, display: pct(scalp.snug), unit: 'pct', set: (v: number) => { scalp.snug = v; } },
      { kind: 'buttons', gap: 6, items: [btn('fit-scalp', 'Fit to scalp', () => fitScalp(), { icon: 'scan-face', primary: true, disabled: busy.value })] },
      ...(scalp.result ? [{ kind: 'caption', gap: 6, text: scalp.result }] : []),
    ] },
    { kind: 'fold', key: 'guide-locks', title: 'As locks', rows: [
      { kind: 'caption', text: `Its ${info.springs} spring chains become profile locks you can edit. As strands, each chain's cards that lie close together make one lock, as wide as those cards, with its own spring chain; one per chain follows the chain's bones and is as wide as all the hair they move.` },
      { kind: 'buttons', gap: 6, items: [btn('locks-as-strands', 'Strands', () => { asStrands.value = true; }, { on: asStrands.value }), btn('locks-per-chain', 'One per chain', () => { asStrands.value = false; }, { on: !asStrands.value })] },
      { kind: 'buttons', gap: 8, items: [btn('locks-from-chains', 'Make locks from its spring chains', () => locksFromGuide(), { icon: 'spline', primary: true, disabled: !info.springs })] },
    ] },
    { kind: 'fold', key: 'guide-brushes-fold', title: 'Brushes', rows: [
      { kind: 'buttons', items: [btn('guide-brushes', 'Shape it with the brushes (B)', () => useBrush(sculpt.kind === 'cards' ? 'move' : sculpt.kind), { icon: 'brush', on: tool.value === 'sculpt' && sculpt.kind !== 'cards', help: 'Move, Smooth and Inflate; their size and strength are in the options bar' })] },
    ] },
    { kind: 'fold', key: 'guide-cards', title: 'Cards', rows: [
      { kind: 'caption', text: `Pick cards with Select Cards (click, Shift adds), then delete them or shorten them along their own line. ${cardsPicked.value ? `${cardsPicked.value} of ${g.cardCount} picked.` : `${g.cardCount} cards.`} Locks made from its chains leave out a chain whose cards are all deleted; a shortened card's lock keeps its length.` },
      { kind: 'buttons', gap: 6, items: [btn('select-cards', 'Select Cards', () => useBrush('cards'), { icon: 'mouse-pointer-2', on: tool.value === 'sculpt' && sculpt.kind === 'cards' })] },
      { kind: 'slider', id: 'card-keep', mt: true, label: 'Keep', value: cardKeep.value, min: 0.1, max: 0.95, step: 0.05, reset: 0.7, display: pct(cardKeep.value), unit: 'pct', set: (v: number) => { cardKeep.value = v; } },
      { kind: 'buttons', items: [btn('shorten-cards', 'Shorten', () => shortenCards(), { icon: 'scissors', disabled: !cardsPicked.value }), btn('delete-cards', 'Delete cards', () => deleteCards(), { icon: 'trash-2', disabled: !cardsPicked.value })] },
      { kind: 'buttons', items: [btn('main-undo-hair', 'Undo hair change', () => undoStroke(), { icon: 'undo-2', disabled: !meshUndoN.value }), btn('export-guide', 'Export GLB', () => exportGuide(), { icon: 'download', primary: true })] },
    ] },
    { kind: 'fold', key: 'guide-holds', title: 'What it holds', rows: [
      { kind: 'kv', items: [
        { k: 'Meshes', v: String(info.meshes) }, { k: 'Vertices', v: fmt(info.verts) }, { k: 'Triangles', v: fmt(info.tris) }, { k: 'Bones', v: String(info.joints) },
        { k: 'Spring chains', v: `${info.springs}${info.springs ? ` (${info.chainMin}–${info.chainMax} joints)` : ''}` }, { k: 'Colliders', v: String(info.colliders) },
        { k: 'Material', v: info.mtoon ? 'MToon' : info.materials[0] || '—' }, { k: 'Made by', v: info.generator || '—' },
      ] },
      ...(info.licence || info.copyright ? [{ kind: 'licence', title: 'Licence record', text: `${info.attribution || info.copyright}${info.licence ? ` · ${info.licence}` : ''}`, detail: info.notice || '', foot: 'Kept unchanged in the exported GLB.' }] : []),
    ] },
  ];
}
function accessoryMainRows(): any[] {
  const a = accSel.value, k = kindOf(a.kind);
  return [
    { kind: 'heading', level: 2, text: a.name },
    accLock.value
      ? { kind: 'caption', id: 'acc-follows', text: `${k.label} · on a lock of ${accLock.value}: it swings with the lock, and goes out with the hair (File › Export Hair Item…)${accPairLock.value ? `. Its copy follows the lock of ${accPairLock.value} nearest it` : ''}` }
      : { kind: 'caption', id: 'acc-follows', text: `${k.label} · on the head: it goes out as an accessory item of its own (File › Export Accessories Item…)` },
    { kind: 'field', id: 'acc-name', label: 'Name', value: a.name, maxlength: ACCESSORY_LIMITS.name, set: (v: string) => ed.setAccessory(a.id, { name: String(v ?? '').trim() || a.name }, 'Rename accessory') },
    { kind: 'colour', id: 'acc-colour', label: 'Colour', value: a.colour, set: (v: string) => ed.setAccessory(a.id, { colour: v }), reset: () => ed.setAccessory(a.id, { colour: LIBRARY.find((e: any) => e.kind === a.kind)?.colour || a.colour }, 'Accessory colour') },
    { kind: 'slider', id: 'acc-size', mt: true, label: 'Size', value: a.size, min: ACCESSORY_LIMITS.size[0], max: ACCESSORY_LIMITS.size[1], step: 0.001, display: mm(a.size), unit: 'mm', set: (v: number) => ed.setAccessory(a.id, { size: v }), release: () => ed.commitAccessory('Accessory size') },
    { kind: 'slider', id: 'acc-detail', mt: true, label: k.detail, value: a.detail, min: k.range[0], max: k.range[1], step: k.step, display: k.whole ? String(a.detail) : `${Math.round(a.detail * 100)} %`, ...(k.whole ? { digits: 0 } : { unit: 'pct' }), set: (v: number) => ed.setAccessory(a.id, { detail: v }), release: () => ed.commitAccessory(k.detail) },
    { kind: 'slider', id: 'acc-spin', mt: true, label: 'Spin', value: a.spin, min: ACCESSORY_LIMITS.spin[0], max: ACCESSORY_LIMITS.spin[1], step: 1, reset: 0, display: deg(a.spin), unit: 'deg', help: 'Turned about its own middle, on the hair', set: (v: number) => ed.setAccessory(a.id, { spin: v }), release: () => ed.commitAccessory('Spin accessory') },
    { kind: 'slider', id: 'acc-tilt', mt: true, label: 'Tilt', value: a.tilt, min: ACCESSORY_LIMITS.tilt[0], max: ACCESSORY_LIMITS.tilt[1], step: 1, reset: 0, display: deg(a.tilt), unit: 'deg', help: 'Tipped forward or back off the hair', set: (v: number) => ed.setAccessory(a.id, { tilt: v }), release: () => ed.commitAccessory('Tilt accessory') },
    { kind: 'slider', id: 'acc-lift', mt: true, label: 'Lift', value: a.lift, min: ACCESSORY_LIMITS.lift[0], max: ACCESSORY_LIMITS.lift[1], step: 0.001, reset: 0, display: mm(a.lift), unit: 'mm', help: 'Out from the hair it sits on (less: into it)', set: (v: number) => ed.setAccessory(a.id, { lift: v }), release: () => ed.commitAccessory('Lift accessory') },
    { kind: 'toggle', id: 'acc-follow', gap: 8, label: 'Follow the lock', help: 'On: it keeps to the lock under it, while you edit and when it swings. Off: it stays with the head', value: !!accLock.value, set: (v: boolean) => ed.setAccessory(a.id, { follow: !!v }, v ? 'Follow the lock' : 'Follow the head') },
    { kind: 'toggle', id: 'acc-mirror', gap: 8, label: 'Pair across the head', help: 'A copy on the other side of the head, for pairs. On a lock, the copy follows the mirrored lock when its group is mirrored, else the lock nearest the copy, as the accessory follows its own', value: !!a.mirror, set: (v: boolean) => ed.setAccessory(a.id, { mirror: !!v }, v ? 'Pair accessory' : 'Single accessory') },
    { kind: 'caption', gap: 8, text: 'Drag it with Select to slide it over the hair; let go on a lock and it follows that lock.' },
    { kind: 'buttons', items: [...(accLock.value ? [] : [btn('acc-export', 'Export accessories', () => openExport('accessories'), { icon: 'download' })]), btn('acc-delete', 'Delete', () => ed.deleteSelected(), { icon: 'trash-2', fit: true })] },
  ];
}
function meshMainRows(): any[] {
  const m = meshSel.value, one = m.list.length === 1;
  return [
    { kind: 'heading', level: 2, text: one ? m.list[0].name : `${m.list.length} meshes selected` },
    { kind: 'caption', text: `${fmt(m.verts)} vertices · ${one ? `made from a ${m.list[0].from === 'tube' ? 'profile' : 'flat'} lock` : 'locks made into meshes'}` },
    { kind: 'caption', gap: 8, text: 'Shape it with the Brush (B): Move, Smooth and Inflate act on its vertices; its root row stays on the head. It goes into the item as it is shaped.' },
    ...bonesRows(ed, m.ids, 'mesh', tryOn.on),
    { kind: 'select', id: 'mesh-group', label: 'Group', value: m.list[0].group, options: groupOptions(), set: (v: string) => ed.moveToGroup(v) },
    { kind: 'buttons', items: [btn('back-to-lock', 'Back to the lock', () => ed.backToLocks(m.ids), { icon: 'undo-2', disabled: !!m.why, help: m.why || 'Put the lock back as it was before it was made into a mesh: the brushing done on the mesh is lost (Undo brings it back)' }), btn('mesh-delete', 'Delete', () => ed.deleteSelected(), { icon: 'trash-2', fit: true })] },
    ...(m.why ? [{ kind: 'caption', text: `${m.why}.` }] : []),
  ];
}
function manyMainRows(): any[] {
  const m = many.value, t = m.tips, rows: any[] = [
    { kind: 'heading', level: 2, text: `${m.count} curves selected` },
    { kind: 'caption', text: [t.count && `${t.count} profile lock${t.count === 1 ? '' : 's'}`, m.flat && `${m.flat} flat`, m.other && `${m.other} other`].filter(Boolean).join(' · ') },
  ];
  if (t.count) {
    rows.push({ kind: 'fold', key: 'many-tips', title: 'Tips', rows: [
      { kind: 'segmented', id: 'many-tip', label: 'Tips', value: manyTip.value, options: [{ value: 'point', label: 'Point', title: 'Narrow each tip to a point' }, { value: 'open', label: 'Open', title: 'Cut each tip off, closed' }], set: (v: string) => ed.setLockTips(m.ids, { collapse: v === 'point' }, v === 'point' ? 'Tips to a point' : 'Open tips') },
      ...(!manyTip.value ? [{ kind: 'caption', gap: 4, text: `${t.pointed} of ${t.count} narrow to a point.` }] : []),
      ...(t.pointed ? [{ kind: 'slider', id: 'many-tip-len', mt: true, label: `Tip length${spread(t.tipLen)}`, value: t.tipLen.mean, min: 0.02, max: 0.8, step: 0.01, reset: 0.25, display: pct(t.tipLen.mean), unit: 'pct', set: (v: number) => ed.setLockTips(m.ids, { tipLen: v }), release: () => ed.commitProps('Tip length') }] : []),
      { kind: 'slider', id: 'many-root-width', mt: true, label: `Root width${spread(t.rootWidth)}`, value: Math.min(1, t.rootWidth.mean), min: 0.05, max: 1, step: 0.01, reset: 1, display: pct(t.rootWidth.mean), unit: 'pct', help: "Each lock's width at the root, as a share of its width in the middle: lower for strands that part neatly at the crown", set: (v: number) => ed.setLockTips(m.ids, { rootWidth: v }), release: () => ed.commitProps('Root width') },
      { kind: 'slider', id: 'many-tip-width', mt: true, label: `Tip width${spread(t.tipWidth)}`, value: Math.min(1, t.tipWidth.mean), min: 0.05, max: 1, step: 0.01, reset: 1, display: pct(t.tipWidth.mean), unit: 'pct', help: "Each lock's width at the tip, as a share of its width in the middle: 100 % for a blunt cut", set: (v: number) => ed.setLockTips(m.ids, { tipWidth: v }), release: () => ed.commitProps('Tip width') },
      { kind: 'caption', text: "The widths are shares of each lock's own width in the middle, so wide and narrow locks keep their sizes. For a blunt cut: Open, and the tip width at 100 %." },
      { kind: 'toggle', id: 'many-flat', gap: 8, label: `Lie flat on the head${t.flat && t.flat < t.count ? ` (${t.flat} of ${t.count})` : ''}`, aria: 'Lie flat on the head', help: "Each lock's profile faces out from the head's centre, its wide side along the head, all the way down, and its root is closed; off, it starts as V1's do, which stands it up on top of the head", value: t.flat === t.count, set: (v: boolean) => ed.setLockTips(m.ids, { flat: !!v }, v ? 'Lie flat on the head' : 'Frames as drawn') },
    ] });
    rows.push(...alongRows(ed, m.ids, m.firstTube, { count: t.count + m.flat }));
    if (m.flat) rows.push({ kind: 'caption', text: `The ${m.flat} flat lock${m.flat === 1 ? ' takes' : 's take'} width and twist; a flat strip has no depth.` });
    const s = m.segs;
    if (s.count) rows.push({ kind: 'fold', key: 'many-mesh', title: 'Mesh', rows: [
      ...(s.curved ? [{ kind: 'slider', id: 'many-split', label: `Split curved edges${spread(s.split)}`, value: Math.round(s.split.mean), min: SEG_LIMITS.split[0], max: SEG_LIMITS.split[1], step: 1, reset: 1, display: `×${Math.round(s.split.mean)} · ${s.around.min === s.around.max ? s.around.min : `${s.around.min}–${s.around.max}`} points round`, digits: 0, help: "Each curved edge of each lock's profile cut into this many; edges between corners stay straight", set: (v: number) => ed.setLockSegments(m.ids, { split: v }), release: () => ed.commitProps('Split curved edges') }] : []),
      { kind: 'slider', id: 'many-step', label: `Loop length${s.step.max - s.step.min > 1e-5 ? ' (mixed)' : s.own ? '' : " (group's)"}`, value: s.step.mean, min: SEG_LIMITS.step[0], max: SEG_LIMITS.step[1], step: 0.0005, reset: manyGroupStep.value, display: mm(s.step.mean), unit: 'mm', help: "How far apart each lock's loops are; Reset gives back their group's", set: (v: number) => ed.setLockSegments(m.ids, { step: v }), release: () => ed.commitProps('Loop length') },
      ...(s.count < t.count ? [{ kind: 'caption', text: 'Braids make their own strands and are left as they are.' }] : []),
    ] });
    const w = m.waves;
    rows.push({ kind: 'fold', key: 'many-waves', title: 'Waves', rows: w.waved ? [
      ...(w.waved < w.count ? [{ kind: 'caption', text: `${w.waved} of ${w.count} wave.` }] : []),
      { kind: 'slider', id: 'many-wave-amp', label: `Depth${spread(w.amp)}`, value: w.amp.mean, min: 0, max: 0.06, step: 0.0005, display: mm(w.amp.mean), unit: 'mm', set: (v: number) => ed.setLockWaves(m.ids, { amp: v }), release: () => ed.commitProps('Wave depth') },
      { kind: 'slider', id: 'many-wave-freq', label: `Waves${spread(w.freq)}`, value: w.freq.mean, min: 0.5, max: 12, step: 0.5, reset: 3, display: `${+w.freq.mean.toFixed(1)}`, digits: 1, set: (v: number) => ed.setLockWaves(m.ids, { freq: v }), release: () => ed.commitProps('Waves') },
      { kind: 'slider', id: 'many-wave-rot', label: `Plane${spread(w.rot)}`, value: w.rot.mean, min: -180, max: 180, step: 5, centred: true, reset: 0, display: deg(w.rot.mean), unit: 'deg', help: 'The plane each lock waves in, turned about its line: 0° in and out from the head, 90° side to side', set: (v: number) => ed.setLockWaves(m.ids, { rot: v }), release: () => ed.commitProps('Wave plane') },
      { kind: 'slider', id: 'many-wave-pure', label: `Regular${spread(w.pure)}`, value: w.pure.mean, min: 0, max: 1, step: 0.01, reset: 1, display: pct(w.pure.mean), unit: 'pct', set: (v: number) => ed.setLockWaves(m.ids, { pure: v }), release: () => ed.commitProps('Wave regularity') },
      { kind: 'caption', text: 'Each lock keeps a seed of its own, so they wave out of step with one another.' },
      ...(w.waved < w.count ? [{ kind: 'buttons', gap: 8, items: [btn('many-wave-add-rest', `Add waves to the other ${w.count - w.waved}`, () => ed.addLockWaves(m.ids, w.first), { icon: 'wind', help: "Waves like the first of them that waves, in the outliner's order, each with a seed of its own" })] }] : []),
      { kind: 'buttons', gap: 8, items: [btn('many-wave-remove', 'Remove waves', () => ed.removeLockWaves(m.ids), { icon: 'trash-2' })] },
    ] : [{ kind: 'buttons', items: [btn('many-wave-add', `Add waves to ${w.count} locks`, () => ed.addLockWaves(m.ids), { icon: 'wind' })] }] });
  } else {
    rows.push({ kind: 'caption', gap: 8, text: 'None of them is a profile lock; wall locks take their tips from their group.' });
  }
  if (!t.count && m.flat) rows.push(...alongRows(ed, m.ids, m.firstRibbon, { count: m.flat, flat: true }));
  const L = m.lengths;
  if (L) rows.push({ kind: 'fold', key: 'many-length', title: 'Length', rows: [
    { kind: 'caption', text: `${L.max - L.min < 0.0005 ? cm(L.mean) : `${cm(L.min)} to ${cm(L.max)}`}${L.count > 1 ? `, ${cm(L.mean)} on average` : ''}` },
    { kind: 'slider', id: 'many-length-by', mt: true, label: 'Longer by', value: lengthBy.value, min: LENGTH_LIMITS.by[0], max: LENGTH_LIMITS.by[1], step: 0.005, centred: true, reset: 0, display: signedMm(lengthBy.value), unit: 'smm', help: 'Every selected lock longer (right) or shorter (left) by the same amount: its root and the part before From stay put, the rest stretches along its own line and the tip carries on straight. Type a length in mm; one undo step', set: (v: number) => lengthMany(v), release: (v: number) => lengthMany(v, true) },
    { kind: 'slider', id: 'many-length-from', mt: true, label: 'From', value: lengthFrom.value, min: LENGTH_LIMITS.from[0], max: LENGTH_LIMITS.from[1], step: 0.05, reset: LENGTH_DEFAULTS.from, display: pct(lengthFrom.value), unit: 'pct', help: 'Where along each lock the change starts, as a share of its length: the part before it stays as it is', set: (v: number) => { lengthFrom.value = v; } },
  ] });
  rows.push(...bonesRows(ed, m.ids, 'many', tryOn.on));
  if (t.count || m.flat) rows.push({ kind: 'buttons', gap: 8, items: [btn('many-make-mesh', `Editable meshes${meshable.value.length ? ` (${meshable.value.length})` : ''}`, () => ed.makeMeshes(meshable.value), { icon: 'box', disabled: !meshable.value.length, help: meshable.value.length ? 'Turn the selected profile and flat locks into meshes to shape with the brushes; each keeps its lock to go back to' : 'None of them can be made into a mesh' })] });
  rows.push({ kind: 'select', id: 'many-group', label: 'Group', value: '', placeholder: 'Move to a group…', options: groupOptions(), set: (v: string) => ed.moveToGroup(v) });
  rows.push({ kind: 'buttons', items: [btn('many-delete', 'Delete', () => ed.deleteSelected(), { icon: 'trash-2' })] });
  return rows;
}
function tubeRows(u: any): any[] {
  const pl = place.value, plName = places[pl].label.toLowerCase(), seg = tubeSeg.value, rows: any[] = [];
  rows.push({ kind: 'fold', key: 'profile', title: `Profile · ${u.name}`, rows: [
    { kind: 'select', id: 'profile-preset', aria: 'Profile preset', value: '', placeholder: 'Preset for all three…',
      options: [...presets.map((p) => ({ value: p.value, label: p.label, group: 'Built in' })), ...Object.keys(ownProfiles.value).map((n) => ({ value: `own:${n}`, label: n, group: 'Your own' }))], set: (v: string) => pickProfileValue(v) },
    { kind: 'segmented', id: 'profile-place', mt: true, label: 'Profile', value: String(pl), options: places.map((p) => ({ value: String(p.value), label: p.label })), set: (v: string) => { place.value = Number(v) || 0; } },
    // the profile editor: `set({ op: 'move', j, xy })` while a point is dragged and `release()` when let go;
    // `set({ op: 'insert', j })` (a point on edge j) and `set({ op: 'remove', j })` are a step each
    { kind: 'profile', id: 'profile-editor', mt: true, points: u.profs[pl], ghost: pl > 0 ? u.profs[pl - 1] : null,
      set: (v: any) => { if (v?.op === 'move') ed.moveProfilePoint(u.id, pl, +v.j, v.xy); else if (v?.op === 'insert') ed.insertProfilePoint(u.id, +v.j); else if (v?.op === 'remove') ed.removeProfilePoint(u.id, +v.j); },
      release: () => ed.commitProps('Move profile point') },
    { kind: 'buttons', items: [...(pl > 0 ? [btn('profile-same', `Same as ${places[pl - 1].label.toLowerCase()}`, () => ed.copyProfile(u.id, pl - 1, pl), { icon: 'copy', fit: true })] : []), { text: `${u.profs[0].length} points · click an edge to add · double-click to remove` }] },
    { kind: 'field', id: 'profile-save-name', value: profileName.value, live: true, maxlength: 40, placeholder: 'Profile name', aria: 'A name for the profile shown', set: (v: string) => { profileName.value = String(v ?? ''); }, enter: () => { if (!profileNameWhy.value) saveProfile(); },
      items: [btn('profile-save', 'Save Profile', () => saveProfile(), { disabled: !!profileNameWhy.value, help: profileNameWhy.value || `Keep the ${plName} profile as “${profileName.value.trim()}”, in this browser, for any lock` }),
        btn('profile-delete', 'Delete', () => deleteProfile(), { disabled: !shownProfileOwn.value, help: shownProfileOwn.value ? `Delete your profile “${shownProfileOwn.value}” from this browser` : 'Show one of your own profiles to delete it' })] },
    { kind: 'toggle', id: 'tube-card', label: 'Hair card (one flat strip)', aria: 'Hair card', help: "A hair card: one flat strip as wide as the profile, lying along the head, with no ends: two vertices a row instead of the profile's, for characters that must cost little. The profile is kept for when it's off", value: !!u.card, set: (v: boolean) => ed.setProps('tube', u.id, { card: v || undefined }, v ? 'Hair card' : 'Profile, not a card') },
    { kind: 'slider', id: 'tube-lift', label: 'Offset from the curve', value: u.lift ?? 0, min: LIFT_LIMITS[0], max: LIFT_LIMITS[1], step: 0.05, centred: true, reset: 0, display: `${Math.round((u.lift ?? 0) * 100)} %`, unit: 'pct', help: "The profile moved out from its curve (+) or in towards the head (−), a share of the lock's depth", set: (v: number) => ed.setProps('tube', u.id, { lift: Math.abs(v) < 1e-9 ? undefined : v }), release: () => ed.commitProps('Profile offset') },
    { kind: 'slider', id: 'tube-radius', mt: true, label: `Radius, ${plName}`, value: u.r[pl], min: 0.001, max: 0.06, step: 0.0005, display: mm(u.r[pl]), unit: 'mm', set: (v: number) => setTube('r', pl, v), release: () => ed.commitProps('Profile radius') },
    { kind: 'slider', id: 'tube-rot', label: `Rotation, ${plName}`, value: u.rot[pl], min: -180, max: 180, step: 1, centred: true, reset: 0, display: deg(u.rot[pl]), unit: 'deg', set: (v: number) => setTube('rot', pl, v), release: () => ed.commitProps('Profile rotation') },
    { kind: 'toggle', id: 'tube-flat', label: 'Lie flat on the head', help: "The profile faces out from the head's centre, its wide side along the head, all the way down, and its root is closed; off, it starts as V1's do, which stands it up on top of the head", value: u.face === 'head', set: (v: boolean) => ed.setLockTips([u.curve], { flat: !!v }, v ? 'Lie flat on the head' : 'Frames as drawn') },
    { kind: 'toggle', id: 'tube-collapse', label: 'Narrow the tip to a point', aria: 'Narrow the tip', value: !!u.collapse, set: (v: boolean) => ed.setProps('tube', u.id, { collapse: !!v }, v ? 'Tip to a point' : 'Open tip') },
    ...(u.collapse ? [{ kind: 'slider', id: 'tube-tip', label: 'Tip length', value: u.tipLen, min: 0.02, max: 0.8, step: 0.01, reset: 0.25, display: pct(u.tipLen), unit: 'pct', set: (v: number) => ed.setProps('tube', u.id, { tipLen: v }), release: () => ed.commitProps('Tip length') }] : []),
  ] });
  rows.push(...alongRows(ed, [u.curve], u));
  if (seg) rows.push({ kind: 'fold', key: 'mesh', title: 'Mesh', rows: [
    seg.curved
      ? { kind: 'slider', id: 'tube-split', label: 'Split curved edges', value: seg.split, min: SEG_LIMITS.split[0], max: SEG_LIMITS.split[1], step: 1, reset: 1, display: `×${seg.split} · ${seg.around} points round`, digits: 0, help: 'Each curved edge of the profile cut into this many, along a curve through its points, so a round lock comes out rounder; edges between corners stay straight. Fewer points: remove them in the profile', set: (v: number) => ed.setLockSegments([u.curve], { split: v }), release: () => ed.commitProps('Split curved edges') }
      : { kind: 'caption', text: `${seg.around} points round. The profile turns sharply at every point, so there are no curved edges to split.` },
    { kind: 'slider', id: 'tube-step', label: `Loop length${seg.own ? '' : " (group's)"}`, value: seg.step, min: SEG_LIMITS.step[0], max: SEG_LIMITS.step[1], step: 0.0005, reset: seg.groupStep, display: mm(seg.step), unit: 'mm', help: "How far apart this lock's loops are (closer on bends, as the group's): shorter is smoother along it and heavier. Reset gives back the group's", set: (v: number) => ed.setLockSegments([u.curve], { step: v }), release: () => ed.commitProps('Loop length') },
  ] });
  rows.push({ kind: 'buttons', gap: 10, items: [btn('tube-drill', 'Make drill ringlet', () => ed.makeDrill(), { icon: 'rotate-cw', help: `${DRILL_TITLE}. Replaces this lock's profile, radius, rotation, twist, curls, waves and graphs along it` })] });
  const b = u.braid;
  rows.push({ kind: 'fold', key: 'braid', title: 'Braid', rows: b ? [
    { kind: 'caption', text: "Three strands plaited along the curve, which runs down its middle. The radius above is half its width and narrows it the same way; the profile is each strand's." },
    { kind: 'slider', id: 'braid-width', label: 'Width', value: 2 * u.r[0], min: 0.004, max: 0.1, step: 0.0005, display: mm(2 * u.r[0]), unit: 'mm', set: (v: number) => setBraidWidth(v), release: () => ed.commitProps('Braid width') },
    { kind: 'slider', id: 'braid-tight', label: 'Tightness', help: 'How close the crossings are: at 1 a stitch is half as long as the plait is wide; higher packs them closer', value: b.tight, min: 0.25, max: 4, step: 0.05, reset: 1, display: b.tight.toFixed(2), digits: 2, set: (v: number) => ed.setBraid(u.id, { tight: v }), release: () => ed.setBraid(u.id, {}, 'Braid tightness') },
    { kind: 'slider', id: 'braid-depth', label: 'Depth', help: "How far the strands go in and out where they cross, in strand widths: lower lies flatter, but much below the strand's own depth they pass through each other", value: b.depth, min: 0.3, max: 2, step: 0.05, reset: 0.8, display: b.depth.toFixed(2), digits: 2, set: (v: number) => ed.setBraid(u.id, { depth: v }), release: () => ed.setBraid(u.id, {}, 'Braid depth') },
    { kind: 'slider', id: 'braid-tail', label: 'Tuft', help: 'The share of the lock after the tie, where the strands come loose and narrow to points; 0 plaits to the tip', value: b.tail, min: 0, max: 0.4, step: 0.01, reset: 0.1, display: pct(b.tail), unit: 'pct', set: (v: number) => ed.setBraid(u.id, { tail: v }), release: () => ed.setBraid(u.id, {}, 'Braid tuft') },
    { kind: 'buttons', items: [btn('braid-remove', 'Remove braid', () => ed.removeBraid(u.id), { icon: 'trash-2' })] },
  ] : [{ kind: 'buttons', items: [btn('tube-braid', 'Make braid', () => ed.makeBraid(), { icon: 'merge', help: `${BRAID_TITLE}. Replaces this lock's profile, radius, rotation, twist, curls, waves and graphs along it` })] }] });
  const c = u.curl;
  rows.push({ kind: 'fold', key: 'curls', title: 'Curls', rows: c ? [
    { kind: 'segmented', id: 'curl-set', label: 'Curl settings for', value: curlSet.value, options: curlSets, set: (v: string) => { curlSet.value = v || 'whole'; } },
    ...(curlSet.value === 'whole' ? [
      { kind: 'slider', id: 'curl-radius', mt: true, label: curlEven(c.r) ? 'Coil radius' : 'Coil radius at the root', value: c.r[0], min: 0.001, max: 0.06, step: 0.0005, display: mm(c.r[0]), unit: 'mm', set: (v: number) => ed.setCurl(u.id, { radius: v }), release: () => ed.commitProps('Coil radius') },
      { kind: 'slider', id: 'curl-turns', label: 'Turns', value: turnsOf(c), min: 0.5, max: 24, step: 0.5, reset: 6, display: `${+turnsOf(c).toFixed(2)}`, digits: 1, set: (v: number) => ed.setCurl(u.id, { turns: v }), release: () => ed.commitProps('Curl turns') },
      ...(!curlEven(c.r) || !curlEven(c.d) ? [{ kind: 'caption', text: 'Set per place: these scale every place together.' }] : []),
    ] : [
      { kind: 'caption', gap: 8, text: 'Coil radius at each place; between them it changes smoothly.' },
      ...curlPlaces.map((p, k) => ({ kind: 'slider', id: `curl-r-${k}`, label: p, value: c.r[k], min: 0, max: 0.06, step: 0.0005, display: mm(c.r[k]), unit: 'mm', set: (v: number) => ed.setCurlAt(u.id, k, { radius: v }), release: () => ed.commitProps(`Coil radius, ${p.toLowerCase()}`) })),
      { kind: 'caption', gap: 8, text: `Turns a quarter of the lock at each place (total ${+turnsOf(c).toFixed(2)}).` },
      ...curlPlaces.map((p, k) => ({ kind: 'slider', id: `curl-d-${k}`, label: p, value: Math.abs(c.d[k]), min: 0, max: 8, step: 0.05, display: `${+Math.abs(c.d[k]).toFixed(2)}`, digits: 2, set: (v: number) => ed.setCurlAt(u.id, k, { rate: v }), release: () => ed.commitProps(`Curl turns, ${p.toLowerCase()}`) })),
    ]),
    { kind: 'slider', id: 'curl-phase', label: 'Start angle', value: c.phase, min: -180, max: 180, step: 5, centred: true, reset: 0, display: deg(c.phase), unit: 'deg', set: (v: number) => ed.setCurl(u.id, { phase: v }), release: () => ed.commitProps('Curl start') },
    { kind: 'toggle', id: 'curl-way', label: 'Wind the other way', value: curlWay(c) < 0, set: (v: boolean) => { ed.setCurl(u.id, { way: v ? -1 : 1 }); ed.commitProps('Curl direction'); } },
    { kind: 'toggle', id: 'curl-flat', label: 'Lie flat round the coil', help: "The profile lies flat round the coil, its width along it and its depth out from the coil's middle, as a ribbon wound round a rod. Off, it is carried along the line, and a flat profile turns every way round the coil and stands out like a frill", value: !!c.flat, set: (v: boolean) => { ed.setCurl(u.id, { flat: !!v }); ed.commitProps(v ? 'Curl lies flat' : 'Curl not flat'); } },
    { kind: 'toggle', id: 'curl-follow', label: 'Profile turns with the coil', help: c.flat ? 'Lying flat, the profile already turns with the coil' : 'The profile turns as the coil winds', value: !!c.follow, disabled: !!c.flat, set: (v: boolean) => { ed.setCurl(u.id, { follow: !!v }); ed.commitProps('Curl follow'); } },
    { kind: 'buttons', gap: 8, items: [btn('curl-remove', 'Remove curls', () => ed.removeCurl(u.id), { icon: 'trash-2' })] },
  ] : [{ kind: 'buttons', items: [btn('curl-add', 'Add curls', () => ed.addCurlTo(u.id), { icon: 'rotate-cw' })] }] });
  const w = u.wave;
  rows.push({ kind: 'fold', key: 'waves', title: 'Waves', rows: w ? [
    { kind: 'slider', id: 'wave-amp', label: 'Depth', value: w.amp, min: 0, max: 0.06, step: 0.0005, display: mm(w.amp), unit: 'mm', set: (v: number) => ed.setWave(u.id, { amp: v }), release: () => ed.commitProps('Wave depth') },
    { kind: 'slider', id: 'wave-freq', label: 'Waves', value: w.freq, min: 0.5, max: 12, step: 0.5, reset: 3, display: `${w.freq}`, digits: 1, set: (v: number) => ed.setWave(u.id, { freq: v }), release: () => ed.commitProps('Waves') },
    { kind: 'slider', id: 'wave-rot', label: 'Plane', value: w.rot, min: -180, max: 180, step: 5, centred: true, reset: 0, display: deg(w.rot), unit: 'deg', set: (v: number) => ed.setWave(u.id, { rot: v }), release: () => ed.commitProps('Wave plane') },
    { kind: 'slider', id: 'wave-pure', label: 'Regular', value: w.pure, min: 0, max: 1, step: 0.01, reset: 1, display: pct(w.pure), unit: 'pct', set: (v: number) => ed.setWave(u.id, { pure: v }), release: () => ed.commitProps('Wave regularity') },
    { kind: 'buttons', gap: 8, items: [btn('wave-remove', 'Remove waves', () => ed.removeWave(u.id), { icon: 'trash-2' })] },
  ] : [{ kind: 'buttons', items: [btn('wave-add', 'Add waves', () => ed.addWaveTo(u.id), { icon: 'wind' })] }] });
  const tw = u.twist;
  rows.push({ kind: 'fold', key: 'twist', title: 'Twist', rows: tw ? [
    { kind: 'slider', id: 'twist-deg', label: 'Angle at full weight', value: tw.deg, min: 0, max: 720, step: 5, reset: 180, display: deg(tw.deg), unit: 'deg', set: (v: number) => ed.setProps('tube', u.id, { twist: { ...tube.value.twist, deg: v } }), release: () => ed.commitProps('Twist angle') },
    { kind: 'slider', id: 'twist-turns', label: 'Turns at full weight', value: Math.abs(tw.deg) / 360, min: 0, max: 12, step: 0.25, display: `${+(Math.abs(tw.deg) / 360).toFixed(2)}`, digits: 2, set: (v: number) => ed.setTwistTurns(u.id, v), release: () => ed.commitProps('Twist turns') },
    { kind: 'toggle', id: 'twist-smooth', label: 'Smooth wraps', help: 'More loops where the twist turns fast, so no loop turns over 30° from the one before: smooth wraps on a drill, at the cost of more triangles', value: !!tw.smooth, set: (v: boolean) => setTwistSmooth(!!v) },
    { kind: 'buttons', items: [btn('twist-brush', 'Paint twist (T)', () => { tool.value = 'twist'; }, { icon: 'rotate-cw', on: tool.value === 'twist' }), btn('twist-remove', 'Remove', () => ed.removeTwist(u.id), { icon: 'trash-2' })] },
  ] : [{ kind: 'buttons', items: [btn('twist-add', 'Add twist', () => { ed.addTwistTo(u.id); tool.value = 'twist'; }, { icon: 'rotate-cw' })] }] });
  return rows;
}
function ribbonRows(r: any, at: any): any[] {
  return [
    { kind: 'heading', level: 3, gap: 18, text: `Flat lock · ${r.name}` },
    { kind: 'caption', text: at.some ? 'At the selected anchors' : 'At every anchor (select anchors to set them one by one)' },
    { kind: 'slider', id: 'flat-width', mt: true, label: 'Width', value: at.width, min: 0, max: 0.08, step: 0.0005, display: mm(at.width), unit: 'mm', set: (v: number) => ed.setRibbonAt(r.id, ribTargets(), { width: v }), release: () => ed.commitProps('Flat lock width') },
    { kind: 'slider', id: 'flat-rot', label: 'Rotation', value: at.rot, min: -180, max: 180, step: 1, centred: true, reset: 0, display: deg(at.rot), unit: 'deg', set: (v: number) => ed.setRibbonAt(r.id, ribTargets(), { rot: v }), release: () => ed.commitProps('Flat lock rotation') },
    { kind: 'slider', id: 'flat-smooth', label: 'Smoothing', value: r.smooth, min: 0, max: 1, step: 0.01, reset: 0.4, display: pct(r.smooth), unit: 'pct', set: (v: number) => ed.setProps('ribbon', r.id, { smooth: v }), release: () => ed.commitProps('Flat lock smoothing') },
    ...(!r.split ? [{ kind: 'slider', id: 'flat-tip', label: 'Tip', value: r.tip, min: 0, max: 0.8, step: 0.01, reset: 0.25, display: pct(r.tip), unit: 'pct', set: (v: number) => ed.setProps('ribbon', r.id, { tip: v }), release: () => ed.commitProps('Flat lock tip') }] : []),
    { kind: 'caption', gap: 12, text: 'Split tip' },
    { kind: 'segmented', id: 'flat-split', label: 'Split tip', value: String(r.split?.n || 0), options: splitCounts, set: (v: string) => setSplitCount(r.id, Number(v || 0)) },
    ...(r.split ? [
      { kind: 'slider', id: 'flat-split-len', mt: true, label: 'Split depth', value: r.split.len, min: 0.05, max: 0.6, step: 0.01, reset: SPLIT_DEFAULTS.len, display: pct(r.split.len), unit: 'pct', help: 'How far up the lock the points start, as a share of its length', set: (v: number) => ed.setSplit(r.id, { len: v }), release: () => ed.commitProps('Split depth') },
      { kind: 'slider', id: 'flat-split-spread', label: 'Spread', value: r.split.spread, min: 0, max: 1, step: 0.01, reset: SPLIT_DEFAULTS.spread, display: pct(r.split.spread), unit: 'pct', help: "How far the points fan out: 0 keeps them within the lock's width", set: (v: number) => ed.setSplit(r.id, { spread: v }), release: () => ed.commitProps('Split spread') },
      { kind: 'caption', text: `The lock divides into ${r.split.n} points, each narrowing to its own tip; they take the place of the Tip setting. Curves and a wall gives one pointed tip again.` },
    ] : []),
    ...alongRows(ed, [r.curve], r, { flat: true }),
    { kind: 'buttons', items: [btn('flat-convert', 'Curves and a wall', () => ed.convertFlatLock(r.id), { icon: 'check', primary: true }), btn('flat-plain', 'Plain', () => ed.plainCurve(r.id), { icon: 'pencil', fit: true })] },
  ];
}
function curveMainRows(): any[] {
  const c = curve.value, u = tube.value, r = ribbon.value, walled = curveWalled.value;
  const rows: any[] = [
    { kind: 'heading', level: 2, text: c.name },
    { kind: 'caption', text: `${c.anchors.length} anchors` },
    { kind: 'slider', id: 'curve-round', mt: true, label: 'Roundness', value: c.round, min: 0, max: 1, step: 0.01, reset: 0.6, display: pct(c.round), unit: 'pct', set: (v: number) => ed.setProps('curve', c.id, { round: v }), release: () => ed.commitProps('Roundness') },
    { kind: 'slider', id: 'curve-fair', label: 'Smoothing', value: c.fair, min: 0, max: 1, step: 0.01, reset: 0.5, display: pct(c.fair), unit: 'pct', set: (v: number) => ed.setProps('curve', c.id, { fair: v }), release: () => ed.commitProps('Smoothing') },
    { kind: 'toggle', id: 'curve-closed', label: 'Close the loop', help: loopWhy.value || "Join the last anchor back to the first: a profile lock on it goes round with no seam and no ends, such as a bun's ring. It stays on the head, without a spring chain", value: !!c.closed, disabled: !!loopWhy.value, set: (v: boolean) => ed.setCurveClosed(c.id, !!v) },
    ...(c.closed && u && (u.curl || u.wave?.amp) ? [{ kind: 'caption', text: "A loop doesn't curl or wave: its curls and waves come back when it's opened." }] : []),
    { kind: 'caption', gap: 12, text: 'Layer' },
    { kind: 'segmented', id: 'curve-layer', label: 'Layer', value: layerOf(c), options: LAYERS.map((l: any) => ({ value: l.id, label: l.name })), set: (v: string) => setLayer(v) },
    { kind: 'select', id: 'curve-group', label: 'Group', value: c.group, options: groupOptions(), set: (v: string) => ed.moveToGroup(v) },
    ...bonesRows(ed, [c.id], 'curve', tryOn.on),
  ];
  if (u) rows.push(...tubeRows(u));
  else if (r && ribAt.value) rows.push(...ribbonRows(r, ribAt.value));
  else if (!walled) rows.push({ kind: 'buttons', items: [btn('add-profile', 'Add profile', () => ed.addProfile(), { icon: 'shapes', help: 'Make a lock of this one curve by sweeping a profile along it' }), btn('make-flat', 'Flat lock', () => ed.makeFlatLock(), { icon: 'layers', help: 'Make a flat strip along this curve' })] });
  if (!walled && !u && !r) {
    rows.push({ kind: 'buttons', items: [btn('add-drill', 'Drill ringlet', () => ed.makeDrill(), { icon: 'rotate-cw', help: DRILL_TITLE }), btn('add-braid', 'Braid', () => ed.makeBraid(), { icon: 'merge', help: BRAID_TITLE })] });
    if (c.anchors.length >= 2) rows.push(...curtainRows(ed.ui.curtain, c.anchors.length, makeCurtain));
  }
  if (u || r) {
    rows.push({ kind: 'buttons', items: [btn('make-mesh', 'Editable mesh', () => ed.makeMeshes([c.id]), { icon: 'box', disabled: !!meshWhyNow.value, help: meshWhyNow.value || 'Turn this lock into a mesh to shape vertex by vertex with the brushes; the lock is kept inside it to go back to' })] });
    if (meshWhyNow.value) rows.push({ kind: 'caption', id: 'make-mesh-why', text: `Editable mesh: ${meshWhyNow.value}.` });
  }
  rows.push({ kind: 'buttons', items: [btn('delete', 'Delete', () => ed.deleteSelected(), { icon: 'trash-2' })] });
  return rows;
}
function wallMainRows(): any[] {
  const w = wall.value;
  return [
    { kind: 'heading', level: 2, text: w.name },
    { kind: 'caption', text: `${getCurve(doc.value, w.a)?.name} to ${getCurve(doc.value, w.b)?.name}` },
    { kind: 'slider', id: 'wall-bulge', mt: true, label: 'Bulge', value: w.bulge, min: -1, max: 1, step: 0.01, centred: true, reset: 0.15, display: w.bulge.toFixed(2), digits: 2, set: (v: number) => ed.setProps('wall', w.id, { bulge: v }), release: () => ed.commitProps('Bulge') },
    { kind: 'slider', id: 'wall-segs', label: 'Segments', value: w.segs, min: 1, max: 8, step: 1, reset: 1, display: String(w.segs), digits: 0, set: (v: number) => ed.setProps('wall', w.id, { segs: Math.round(v) }), release: () => ed.commitProps('Segments') },
    { kind: 'toggle', id: 'wall-flip', label: 'Bulge inward', value: !!w.flip, set: (v: boolean) => ed.setProps('wall', w.id, { flip: !!v }, 'Flip') },
    { kind: 'buttons', items: [btn('split-wall', 'Split', () => ed.splitSelectedWall(view.value?.head), { icon: 'split' }), btn('wall-delete', 'Delete', () => ed.deleteSelected(), { icon: 'trash-2' })] },
  ];
}
function groupMainRows(): any[] {
  const g = group.value, cv = conv.value, sc = scalpCover.value, gt = groupTips.value;
  const rows: any[] = [
    { kind: 'heading', level: 2, text: g.name },
    { kind: 'heading', level: 3, text: 'Conversion' },
    { kind: 'slider', id: 'conv-step', label: 'Loop step', value: cv.step, min: 0.002, max: 0.03, step: 0.0005, reset: 0.0094, display: mm(cv.step), unit: 'mm', set: (v: number) => ed.setConv(g.id, { step: v }), release: () => ed.commitProps('Loop step') },
    { kind: 'slider', id: 'conv-dev', label: 'Closer on bends', value: cv.dev, min: 0, max: 1, step: 0.01, reset: 0.3, display: pct(cv.dev), unit: 'pct', set: (v: number) => ed.setConv(g.id, { dev: v }), release: () => ed.commitProps('Closer on bends') },
    { kind: 'slider', id: 'conv-volume', label: 'Volume', value: cv.volume || 0, min: 0, max: 0.03, step: 0.0005, reset: 0, display: mm(cv.volume || 0), unit: 'mm', set: (v: number) => ed.setConv(g.id, { volume: v }), release: () => ed.commitProps('Volume') },
    { kind: 'slider', id: 'conv-orient', label: 'Loops across the lock', value: cv.loopOrient, min: 0, max: 1, step: 0.01, reset: 0.8, display: pct(cv.loopOrient), unit: 'pct', set: (v: number) => ed.setConv(g.id, { loopOrient: v }), release: () => ed.commitProps('Loop orientation') },
    { kind: 'slider', id: 'conv-clump', label: 'Curves per spring chain', value: cv.clump || 0, min: 0, max: 8, step: 1, reset: 0, display: cv.clump ? String(cv.clump) : 'One chain', digits: 0, help: 'A wide lock in one line of curves gets a chain per this many curves, so it moves in clumps (in Try On and the item)', set: (v: number) => ed.setConv(g.id, { clump: Math.round(v) }), release: () => ed.commitProps('Curves per chain') },
    { kind: 'toggle', id: 'group-sym', label: 'Mirror across the head', value: !!g.sym, set: (v: boolean) => ed.setProps('group', g.id, { sym: !!v }, v ? 'Mirror on' : 'Mirror off') },
    ...(g.sym ? [{ kind: 'buttons', gap: 6, items: [btn('bake-mirror', 'Make the mirror real', () => ed.bakeMirror(g.id), { icon: 'copy' })] }] : []),
  ];
  if (sc) {
    rows.push(
      { kind: 'heading', level: 3, text: 'Scalp cover' },
      { kind: 'caption', text: 'Under the locks, so no scalp shows between them. The hairline is in degrees down from the top of the head.' },
      { kind: 'slider', id: 'scalp-gap', mt: true, label: 'Gap from the head', value: sc.gap, min: 0, max: 0.01, step: 0.0005, reset: 0.002, display: mm(sc.gap), unit: 'mm', set: (v: number) => ed.setProps('scalp', sc.id, { gap: v }), release: () => ed.commitProps('Scalp gap') },
    );
    if (sc.line) rows.push(
      { kind: 'caption', gap: 6, text: `The hairline is an outline of ${sc.line.length} points: drag them on the head with Select${g.sym ? ' (each moves its mirror too)' : ''}.` },
      { kind: 'buttons', gap: 6, items: [btn('scalp-plain', 'Back to the sliders', () => ed.plainScalpOutline(sc.id), { icon: 'sliders-horizontal', help: 'The hairline from the three sliders again, as it was' })] },
    );
    else rows.push(
      { kind: 'slider', id: 'scalp-front', label: 'Hairline in front', value: sc.front, min: 20, max: 90, step: 1, reset: 50, display: deg(sc.front), unit: 'deg', set: (v: number) => ed.setProps('scalp', sc.id, { front: v }), release: () => ed.commitProps('Scalp hairline') },
      { kind: 'slider', id: 'scalp-side', label: 'Hairline at the sides', value: sc.side, min: 40, max: 120, step: 1, reset: 85, display: deg(sc.side), unit: 'deg', set: (v: number) => ed.setProps('scalp', sc.id, { side: v }), release: () => ed.commitProps('Scalp hairline') },
      { kind: 'slider', id: 'scalp-back', label: 'Hairline behind', value: sc.back, min: 60, max: 140, step: 1, reset: 105, display: deg(sc.back), unit: 'deg', set: (v: number) => ed.setProps('scalp', sc.id, { back: v }), release: () => ed.commitProps('Scalp hairline') },
      { kind: 'buttons', gap: 6, items: [btn('scalp-shape', 'Shape the outline point by point', () => { ed.shapeScalpOutline(sc.id); pickTool('select'); }, { icon: 'spline', help: "Turn the hairline into points to drag on the head, for a widow's peak, a side parting or an uneven nape" })] },
    );
    rows.push(
      { kind: 'buttons', gap: 6, items: [btn('scalp-roots', 'Root area from this hairline', () => ed.rootsFromHairline(), { icon: 'paintbrush', help: 'The root area (where hair may root) becomes the scalp above this hairline' })] },
      { kind: 'buttons', gap: 6, items: [btn('scalp-measure', 'Measure the head again', () => remeasureScalp(sc.id), { icon: 'scan-face', help: 'After changing the head' })] },
      { kind: 'buttons', gap: 6, items: [btn('scalp-remove', 'Remove the cover', () => ed.removeScalp(sc.id), { icon: 'trash-2' })] },
    );
  }
  rows.push(
    { kind: 'heading', level: 3, text: 'Tips' },
    { kind: 'segmented', id: 'conv-tip', label: 'Tips', value: cv.tip, options: tips, set: (v: string) => { if (v) ed.setGroupTips(g.id, v); } },
  );
  if (gt?.count) rows.push({ kind: 'caption', gap: 4, text: `Sets its ${gt.count} profile lock${gt.count === 1 ? '' : 's'} too: Open cuts them off, Point and Gradual narrow them to a point, each keeping its own tip length.${gt.differ ? ` Now ${gt.pointed} of ${gt.count} narrow to a point.` : ''}` });
  if (gt?.differ) rows.push({ kind: 'buttons', gap: 6, items: [btn('group-apply-tips', `Apply ${tips.find((x) => x.value === cv.tip)?.label || cv.tip} to its ${gt.count} profile lock${gt.count === 1 ? '' : 's'}`, () => ed.setGroupTips(g.id, cv.tip), { icon: 'check' })] });
  if (gt?.count) rows.push({ kind: 'buttons', gap: 6, items: [btn('group-select-locks', 'Select its locks', () => ed.selectGroupLocks(g.id), { icon: 'mouse-pointer-2', help: 'Select every curve of this group, to set their tips and widths together' })] });
  rows.push(...groupCutRows(g));
  rows.push({ kind: 'caption', gap: 12, text: 'Colour is in Materials.' });
  return rows;
}
function groupCutRows(g: any): any[] {
  const c = groupCut.value;
  if (!c) return [];
  const { cut, reach, start } = c;
  const rows: any[] = [
    { kind: 'heading', level: 3, text: 'Straight hem' },
    { kind: 'toggle', id: 'cut-on', label: 'Cut the ends straight', help: 'Every lock of the group ends on one line, as scissors would leave it, and its end is closed. The locks themselves stay whole: change or remove the cut at any time', value: !!cut, set: (v: boolean) => ed.setCut(g.id, v ? {} : false, v ? 'Straight hem' : 'Remove straight hem') },
  ];
  if (!cut) return rows;
  const step = 0.001, low = Math.floor(Math.min(reach.low, cut.y) / step) * step, high = Math.ceil(Math.max(reach.high, cut.y) / step) * step;
  const one = groupTips.value?.count === reach.count ? 'lock' : 'curve'; // a walled lock is several curves
  const many = (n: number) => `${n} ${one}${n === 1 ? '' : 's'}`;
  rows.push(
    { kind: 'slider', id: 'cut-y', mt: true, label: 'Height', value: cut.y, min: low, max: high, step: 0.0005, reset: start?.y ?? cut.y, display: mm(cut.y), unit: 'mm', help: 'How high the line is at the middle of the head: 0 is the base of the skull, below it is negative', set: (v: number) => ed.setCut(g.id, { y: v }), release: () => ed.commitProps('Hem height') },
    { kind: 'slider', id: 'cut-back', label: 'Higher at the back', value: cut.back, min: -CUT_SLOPE, max: CUT_SLOPE, step: 1, centred: true, reset: 0, display: deg(cut.back), unit: 'deg', set: (v: number) => ed.setCut(g.id, { back: v }), release: () => ed.commitProps('Hem slope') },
    { kind: 'slider', id: 'cut-side', label: g.sym ? 'Higher at the sides' : 'Higher at the left', value: cut.side, min: -CUT_SLOPE, max: CUT_SLOPE, step: 1, centred: true, reset: 0, display: deg(cut.side), unit: 'deg', help: g.sym ? 'Both sides rise from the middle alike; below 0 the middle is the highest' : 'The character’s left; below 0 their right is higher', set: (v: number) => ed.setCut(g.id, { side: v }), release: () => ed.commitProps('Hem slope') },
    { kind: 'caption', gap: 4, text: `Cuts ${reach.reached} of its ${many(reach.count)}${reach.reached + reach.gone < reach.count ? '; the others end above the line' : ''}.${reach.gone ? ` ${many(reach.gone)} start${reach.gone === 1 ? 's' : ''} under the line, so nothing of ${reach.gone === 1 ? 'it' : 'them'} is left.` : ''}` },
    ...(mode.value === 'mesh' ? [] : [{ kind: 'caption', gap: 4, text: 'Shown cut in Mesh mode, in Try On and in the item. Here the locks stay whole, to go on shaping them.' }]),
  );
  return rows;
}
function guideLineMainRows(): any[] {
  const u = guideLine.value;
  return [
    { kind: 'heading', level: 2, text: u.name },
    { kind: 'caption', text: `Across ${u.hits.length} curves` },
    { kind: 'slider', id: 'guide-density', mt: true, label: 'Loop density', value: u.density, min: 0.25, max: 4, step: 0.05, reset: 1, display: `${u.density.toFixed(2)}×`, unit: 'x', set: (v: number) => ed.setProps('guide', u.id, { density: v }), release: () => ed.commitProps('Loop density') },
    { kind: 'slider', id: 'guide-radius', label: 'Radius', value: u.radius, min: 0, max: 20, step: 0.5, reset: 4, display: `${u.radius} loops`, digits: 1, suffix: ' loops', set: (v: number) => ed.setProps('guide', u.id, { radius: v }), release: () => ed.commitProps('Guide radius') },
    { kind: 'slider', id: 'guide-blend', label: 'Fade', value: u.blend, min: 0, max: 1, step: 0.01, reset: 1, display: pct(u.blend), unit: 'pct', set: (v: number) => ed.setProps('guide', u.id, { blend: v }), release: () => ed.commitProps('Guide fade') },
  ];
}
function anchorsMainRows(): any[] {
  const n = ed.sel.anchors.length;
  return [
    { kind: 'heading', level: 2, text: `${n} anchor${n === 1 ? '' : 's'}` },
    { kind: 'para', text: `Drag to move${n >= 2 ? ', or weld them into one (J)' : ''}${n === 2 ? '. In Flat lock drawing, a new lock branches from between them' : ''}.` },
    { kind: 'buttons', items: [
      ...(n >= 2 ? [btn('weld', 'Weld', () => ed.weldSelected(), { icon: 'merge' })] : []),
      ...(n === 1 ? [btn('cut', 'Cut curve here', () => ed.splitAtAnchor(), { icon: 'scissors' })] : []),
      ...(zipN.value.up >= 2 ? [btn('zip-up', `Zip ${zipN.value.up} above`, () => ed.zip('up'), { icon: 'merge' })] : []),
      ...(zipN.value.down >= 2 ? [btn('zip-down', `Zip ${zipN.value.down} below`, () => ed.zip('down'), { icon: 'merge' })] : []),
    ] },
    ...(n >= 2 ? curtainRows(ed.ui.curtain, n, makeCurtain) : []),
  ];
}
// a fold row's id, its open state (folds.js, remembered on this computer) and its setter, at any depth
function withFolds(rows: any[]): any[] {
  return rows.map((r) => (r.kind === 'fold' ? { ...r, id: `fold-${r.key}`, open: folds[r.key] !== false, set: (v: boolean) => setFold(r.key, !!v), rows: withFolds(r.rows) } : r));
}
const mainSections = computed<any[]>(() => foldedSections(mainContexts()));
function foldedSections(secs: any[]) { return secs.map((sec) => ({ ...sec, rows: withFolds(sec.rows) })); }
function mainContexts(): any[] {
  void ed.ui.revision; guideRev.value; void alongUi.channel; void alongUi.saveName; void profileName.value;
  let ctx: { id: string; anchor?: string; rows: any[] } | null = null;
  if (nothingSelected.value) ctx = { id: 'nothing', rows: [
    { kind: 'heading', level: 2, text: 'No lock selected' },
    { kind: 'para', text: 'Select a lock in the viewport or outliner to edit its properties.' },
    { kind: 'para', text: 'To begin a hairstyle, choose Draw from the toolbar, add one from the preset library, or open an example generated hair to trace over.' },
    { kind: 'heading', level: 3, gap: 18, text: 'This hairstyle' },
    { kind: 'kv', items: docCounts.value.map((r: any[]) => ({ k: r[0], v: String(r[1]) })) },
    ...(ed.ui.message ? [{ kind: 'note', gap: 12, text: ed.ui.message }] : []),
  ] };
  else if (showGuidePanel.value) ctx = { id: 'guide', rows: guideMainRows() };
  else if (accSel.value) ctx = { id: 'accessory', anchor: 'accessory-panel', rows: accessoryMainRows() };
  else if (meshSel.value) ctx = { id: 'mesh', anchor: 'mesh-panel', rows: meshMainRows() };
  else if (many.value) ctx = { id: 'many', rows: manyMainRows() };
  else if (curve.value) ctx = { id: 'curve', rows: curveMainRows() };
  else if (wall.value) ctx = { id: 'wall', rows: wallMainRows() };
  else if (group.value && conv.value) ctx = { id: 'group', rows: groupMainRows() };
  else if (guideLine.value) ctx = { id: 'guide-line', rows: guideLineMainRows() };
  else if (ed.sel.anchors.length) ctx = { id: 'anchors', rows: anchorsMainRows() };
  return [
    ...(ctx ? [ctx] : []),
    ...(ed.ui.message && !nothingSelected.value ? [{ id: 'message', rows: [{ kind: 'note', text: ed.ui.message }] }] : []),
    ...(convTotals.value ? [{ id: 'converted', rows: [{ kind: 'heading', level: 3, text: 'Converted' }, { kind: 'kv', id: 'converted', items: convTotals.value.map((r: any[]) => ({ k: r[0], v: String(r[1]) })) }] }] : []),
  ];
}
// the Help tab (tables/help.js): what is searched for, the topic opened, and a count that goes up when Help › Help asks
// for the search box, so a host drawing the tab can give its own box the focus
const helpQuery = ref('');
const helpOpen = ref<string | null>(null);
const helpFocus = ref(0);
const helpSections = computed<any[]>(() => [{ id: 'help', rows: helpRows(HELP_TOPICS, {
  query: helpQuery.value, open: helpOpen.value, focus: helpFocus.value, tools,
  setQuery: (q: string) => { helpQuery.value = q; }, setOpen: (id: string | null) => { helpOpen.value = id; },
  show: (t: any) => showControl(t.show, t.title, t.tab), use: (t: string) => pickTool(t), walkthrough: () => startWalk(),
}) }]);
// the tabs a host shows with its own controls, by name, and their tables
const ATTRIBUTE_TABLES: Record<string, () => any[]> = { main: () => mainSections.value, display: () => displaySections.value, materials: () => materialSections.value, help: () => helpSections.value };
const hostedTabs = computed(() => rightTabs.map((t) => t[0]).filter((t) => leftOut(t) && ATTRIBUTE_TABLES[t]));
// the page never shows an empty tab: with the tab in front hosted, it keeps showing its own last one, and the state tells
// the host which is in front (tabs.right)
const lastOwnTab = ref('main');
watch(rightTab, (t) => { if (!hostedTabs.value.includes(t)) lastOwnTab.value = t; }, { immediate: true });
// (its own last one, else the first it still shows: it starts on Main, which a host may draw)
const pageRightTab = computed(() => {
  const hosted = hostedTabs.value;
  if (!hosted.includes(rightTab.value)) return rightTab.value;
  return hosted.includes(lastOwnTab.value) ? rightTabs.map((t) => t[0]).find((t) => !hosted.includes(t)) || lastOwnTab.value : lastOwnTab.value;
});
function attributesData() { return Object.fromEntries(Object.entries(ATTRIBUTE_TABLES).map(([tab, f]) => [tab, { sections: f() }])); }
function rowIn(rows: any[], id: string): any {
  for (const row of rows) {
    if (row.id === id) return row;
    if ((row.kind === 'buttons' || row.kind === 'field') && row.items) { const b = row.items.find((x: any) => x.id === id); if (b) return { ...b, kind: 'button' }; }
    if (row.kind === 'colour' && id === `${row.id}-reset`) return { kind: 'button', id, press: row.reset };
    if (row.kind === 'fold' || row.kind === 'topic') { const r = rowIn(row.rows, id); if (r) return r; }
  }
  return null;
}
function fieldRow(tab: string, id: string) {
  for (const sec of ATTRIBUTE_TABLES[tab]?.() || []) { const r = rowIn(sec.rows, id); if (r) return r; }
  return null;
}
// `done`: the drag that set it has ended, so a slider that keeps its change as an undo step then (Materials) does
async function setField(tab: string, id: string, value: any, done = false) {
  const row = fieldRow(tab, id);
  if (!row || typeof row.set !== 'function') return { ran: false, why: row ? 'not a control' : 'no such row' };
  await row.set(value);
  if (done) await row.release?.(value);
  return { ran: true };
}
async function pressField(tab: string, id: string) {
  const row = fieldRow(tab, id);
  if (!row || row.kind !== 'button') return { ran: false, why: row ? 'not a button' : 'no such row' };
  if (row.disabled) return { ran: false, why: 'disabled' };
  await row.press();
  return { ran: true };
}
let attributesWatch: (() => void) | null = null;
function outlineData() {
  const g = guide.value;
  const d = live();
  return {
    tab: leftTab.value,
    activeLayer: activeLayer.value,
    groups: groups.value.map((gr: any, gi: number) => ({
      id: gr.id, rowId: `group-${gr.id}`, name: gr.name, colour: gr.color, label: labelOf(gi), sym: !!gr.sym, open: !!openGroups[gr.id],
      on: ed.sel.group === gr.id, count: gr.curves.length + gr.meshes.length,
      layers: LAYERS.map((l: any) => ({
        id: l.id, name: l.name, colour: l.color, count: byLayer(gr.curves, l.id).length,
        curves: byLayer(gr.curves, l.id).map((c: any) => {
          const kind = tubeOfCurve(d, c.id) ? 'profile' : ribbonOfCurve(d, c.id) ? 'flat' : 'curve';
          return { id: c.id, rowId: `row-${c.id}`, name: c.name, kind, cap: kind === 'curve' ? String(c.anchors.length) : kind, on: ed.sel.curves.includes(c.id) };
        }),
      })),
      walls: gr.walls.map((w: any) => ({ id: w.id, rowId: `row-${w.id}`, name: w.name, on: ed.sel.walls.includes(w.id) })),
      meshes: gr.meshes.map((k: any) => ({ id: k.id, rowId: `row-${k.id}`, name: k.name, on: ed.sel.meshes.includes(k.id) })),
    })),
    accessories: accessories.value.map((a: any) => ({ id: a.id, name: a.name, colour: a.colour, cap: (a.mirror ? 'pair' : kindOf(a.kind).label.toLowerCase()) + (onLocks.value.has(a.id) ? ' · lock' : ''), on: ed.sel.accessories.includes(a.id) })),
    library: LIBRARY.map((e: any) => ({ id: e.id, name: e.name, colour: e.colour })),
    placing: ed.ui.placing || null, placingName: placingName.value,
    noCurves: !doc.value.curves.length,
    generated: g ? { name: g.name, visible: !!g.look.visible, on: guideSelected.value, springs: guideInfo.value?.springs ?? 0, joints: guideInfo.value?.joints ?? 0, verts: g.vertCount, tris: g.triCount, edited: !!g.edited, placing: tool.value === 'place' } : null,
    converted: (converted.value || []).map((c: any) => ({ group: c.group, name: getGroup(doc.value, c.group)?.name || c.group, label: labelOf(doc.value.groups.findIndex((x: any) => x.id === c.group)), quads: c.quads })),
    guides: guidesAll.value.map((u: any) => ({ id: u.id, rowId: `row-${u.id}`, name: u.name, hits: u.hits.length, on: ed.sel.guides.includes(u.id) })),
    crowns: crownsAll.value.length,
    refs: (refsRev.value, Object.fromEntries(SIDES.map((sd: string) => [sd, { has: !!refs.value?.[sd]?.url, name: refs.value?.[sd]?.name || '', key: refs.value?.[sd]?.url || '' }]))), // refs hands back the same object, so its revision is read here
    refOwnView: refOwnView.value,
    reveal: { ...reveal.value },
  };
}
// a reference picture as a small JPEG data URL, for a host's Ref tab (its own URL is the page's alone)
async function referenceThumb(side: string, size = 240) {
  const url = refs.value?.[side]?.url;
  if (!url) return null;
  const img = new Image();
  img.src = url;
  await img.decode();
  const k = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}
// a picture a host was given (dropped on its Ref tab), as base64
async function setReferenceBytes(side: string, base64: string, type: string, name: string) {
  if (!SIDES.includes(side) || !type?.startsWith('image/')) return false;
  await setReference(side, new File([fromBase64(base64)], name || `${side}.png`, { type }));
  return true;
}
let outlineWatch: (() => void) | null = null;
const menuSlug = (s: string) => s.toLowerCase().replace(/…/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const menuItemId = (m: Menu, it: any) => it.id || `${m.id}.${menuSlug(it.label || '')}`;
const menusData = () => menus.value.map((m) => ({
  id: m.id, label: m.label,
  items: m.items.map((it: any) => (it.sep ? { sep: true } : { id: menuItemId(m, it), label: it.label, key: it.key || null, disabled: !!it.disabled, checked: typeof it.checked === 'boolean' ? it.checked : null })),
}));
/** Runs a menu item by id, as a click on it would; never one that is disabled now. */
function runMenu(id: string) {
  for (const m of menus.value) for (const it of m.items as any[]) {
    if (it.sep || menuItemId(m, it) !== id) continue;
    if (it.disabled) return { ran: false, why: 'disabled' };
    it.action?.();
    return { ran: true };
  }
  return { ran: false, why: `no menu item ${id}` };
}
const assign = (target: any, changes: any) => { for (const k of Object.keys(changes || {})) if (k in target && changes[k] !== undefined) target[k] = changes[k]; };
const hostApi = createHostApi({
  snapshot: () => ({
    module: 'hair',
    tool: tool.value,
    placeMode: placeMode.value,
    rail: Object.fromEntries(railGroups.map((g) => [g.id, shownOf(g).value])),
    sculpt: { ...sculpt, target: sculptTarget.value },
    proportional: { ...proportional },
    rootBrush: { ...rootBrush },
    brush: { ...brush },
    sketch: { mode: sketch.mode, colour: sketch.colour, width: sketch.width, shown: sketch.shown, ownView: sketch.ownView, strokes: sketch.strokes.length },
    display: { mode: mode.value, showWalls: showWalls.value, keepOut: keepOut.value, layer: activeLayer.value, surface: surface.value },
    rootArea: { ...rootInfo.value, painted: !!doc.value.rootArea },
    twistLock: tube.value?.twist ? tube.value.name || 'the lock' : null,
    workspace: workspace.value,
    tabs: { left: leftTab.value, right: rightTab.value },
    tryOn: { on: tryOn.on, busy: tryOn.busy, motion: tryOn.motion },
    selection: {
      curves: ed.sel.curves.length, walls: ed.sel.walls.length, anchors: ed.sel.anchors.length, meshes: ed.sel.meshes.length,
      accessories: ed.sel.accessories.length, guides: ed.sel.guides.length, group: ed.sel.group || null, generatedHair: guideSelected.value,
    },
    generatedHair: !!guide.value,
    undo: ed.ui.undoName || null,
    redo: ed.ui.redoName || null,
    revision: ed.ui.revision,
    message: ed.ui.message || '',
    dialog: dialog.value,
    busy: busy.value,
    hosted: [...hostedParts.value],
    // the project: which one, and whether it has changes not yet saved (the window's dot)
    project: { id: project.id, name: exportForm.name.trim() || 'Hair' },
    unsaved: unsaved.value,
    touched: unsaved.value && changes.value !== openedAt.value,
  }),
  actions: {
    pickTool, useBrush,
    // the walkthrough's card, when the host draws it: Back and Next, and End or Done
    walkGo: (i: number) => goStep(Number(i)),
    walkEnd: (done: boolean) => { if (walk.steps) endWalk(!!done); },
    setPlaceMode: (m: string) => { if (placeModes.some((x) => x.value === m)) placeMode.value = m; },
    setSculpt: (c: any) => assign(sculpt, c),
    setProportional: (c: any) => assign(proportional, c),
    setRootBrush: (c: any) => assign(rootBrush, c),
    setBrush: (c: any) => assign(brush, c),
    setSketch: (c: any) => { const { strokes: _, ...rest } = c || {}; assign(sketch, rest); }, // the strokes are the sketches, not a setting
    setDisplay: (c: any) => {
      if (c?.mode === 'walls' || c?.mode === 'mesh') mode.value = c.mode;
      if (typeof c?.showWalls === 'boolean') showWalls.value = c.showWalls;
      if (typeof c?.keepOut === 'boolean') keepOut.value = c.keepOut;
      if (c?.layer && LAYERS.some((l: any) => l.id === c.layer)) activeLayer.value = c.layer;
      if (surfaces.some((f) => f.value === c?.surface) && (c.surface !== 'guide' || guide.value)) surface.value = c.surface;
    },
    setWorkspace: (w: string) => { if (workspaces.some((x) => x.value === w)) workspace.value = w; },
    setTabs: (c: any) => { if (c?.left) leftTab.value = c.left; if (c?.right) rightTab.value = c.right; },
    viewFrom, toggleTryOn, undo, redo,
    newProject, saveProject: (asNew = false) => saveProject(!!asNew), saveZip, openFile,
    // the project in and out as files, for a host that keeps projects (host.save)
    projectSnapshot, openProjectFiles, openGenerated, markSaved: (mark?: number) => markSaved(mark == null ? undefined : Number(mark)),
    exportItem: (kind: 'hair' | 'accessories' | 'avatar' = 'hair') => openExport(kind),
    showDialog: (d: string | null) => { dialog.value = d; },
    startWalk,
    // the tool options' buttons
    rootsFromHairline: () => ed.rootsFromHairline(view.value?.head?.center),
    selectRootsOutside: () => ed.selectRootsOutside(),
    clearRoots: () => ed.clearRoots(),
    traceSketches, clearSketches: () => clearSketches(),
    fitToHead, resetPlace,
    runMenu,
    // the outliner's rows and buttons (outlineData)
    selectItem: (kind: string, id: string, add = false) => { guideSelected.value = false; ed.select(kind, id, { add: !!add }); },
    selectGroup, selectGuide,
    pickLayer: (groupId: string, layerId: string, add = false) => { const g = groups.value.find((x: any) => x.id === groupId); if (g) pickLayer(g, layerId, { shiftKey: !!add } as MouseEvent); },
    toggleGroup,
    toggleMirror: (groupId: string) => { const g = groups.value.find((x: any) => x.id === groupId); if (g) toggleSym(g); },
    hover: (kind: string | null, id?: string) => { hover.value = kind && id ? { kind, id } : null; },
    startPlacing,
    setGeneratedVisible: (v: boolean) => { if (guide.value) guideLook({ visible: !!v }); },
    pickReference, clearReference: (side: string) => setReference(side, null), setReferenceBytes, referenceThumb,
    setOwnView: (v: boolean) => setOwnView(!!v),
    newGroup: () => ed.newGroup(), addCrown: () => ed.addCrown(view.value?.fitCrown()), addScalpCover, openExampleGuide,
    // the Attributes tabs a host draws from their tables: a control's row by id, as a click on it would
    setField, pressField,
  },
  menus: menusData,
  outline: outlineData,
  attributes: attributesData,
  walk: walkData,
  layout: {
    tools: tools.map(({ value, icon, key, name, title }) => ({ value, icon, key, name, title })),
    railGroups: railGroups.map((g) => ({ id: g.id, name: g.name, members: g.members.map((m) => m.value) })),
    placeModes, workspaces,
    hostedParts: HOSTED_PARTS,
    // what the tool options offer, as the page's own options bar offers it; lengths in metres, as the state keeps them
    options: {
      surfaces, falloffs,
      layers: LAYERS.map(({ id, name, color }: any) => ({ id, name, color })),
      brushes: brushes.map(({ kind, label }) => ({ kind, label })),
      sketch: { colours: [...SKETCH.colours], widths: [...SKETCH.widths] },
      ranges: {
        proportionalRadius: { min: PROPORTIONAL_LIMITS.radius[0], max: PROPORTIONAL_LIMITS.radius[1], step: 0.001, reset: PROPORTIONAL_DEFAULTS.radius },
        rootBrush: { min: ROOT_LIMITS.brush[0], max: ROOT_LIMITS.brush[1], step: 0.001, reset: ROOT_BRUSH.radius },
        sculptRadius: { min: 0.003, max: 0.08, step: 0.001 },
        sculptStrength: { min: 0.05, max: 1, step: 0.05 },
        brushStrength: { min: 0.05, max: 1, step: 0.05 },
        brushRadius: { min: 10, max: 300, step: 5 },
      },
    },
  },
});
watch(() => JSON.stringify(hostApi.state()), () => hostApi.notify());
watch(() => JSON.stringify(menusData()), () => hostApi.notifyMenus());

onMounted(() => {
  window.addEventListener('keydown', onKeyCapture, true);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointermove', onPointerTrack, { passive: true });
  window.addEventListener('pointerdown', onPointerDownAnywhere, true);
  window.addEventListener('blur', onBlurAll);
  offerWalk();
  window.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', closeFlyout, true);
  watch(() => [ed.ui.revision, guideRev.value, refsRev.value, refOwnView.value, sketchRev.value, sketch.ownView, exportForm.name, lastItem.value, JSON.stringify(place3)], () => { autosaveSoon(); changedNow(); });
  window.addEventListener('pagehide', flushAutosave);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAutosave(); });
  endWatch = pace.each(watchCamera);
  (window as any).__hairEditor = {
    info, editor: ed, tool, view: () => view.value, guide: () => guide.value, commands,
    // the host's way in (vrmx-studio HAIR-DESIGNER-MAC-PLAN §5)
    state: hostApi.state, onState: hostApi.onState, do: hostApi.do, actions: hostApi.actions, layout: hostApi.layout,
    menus: hostApi.menus, onMenus: hostApi.onMenus,
    // the outliner: watched only once a host listens, so the web page doesn't build it on every change
    outline: hostApi.outline,
    onOutline: (fn: (o: any) => void) => {
      outlineWatch ??= watch(() => JSON.stringify(outlineData()), () => hostApi.notifyOutline());
      return hostApi.onOutline(fn);
    },
    // the Attributes tabs as tables (display so far), watched the same way
    attributes: hostApi.attributes,
    onAttributes: (fn: (a: any) => void) => {
      attributesWatch ??= watch(() => JSON.stringify(attributesData()), () => hostApi.notifyAttributes());
      return hostApi.onAttributes(fn);
    },
    // the walkthrough's steps: a host that listens draws the card for a step whose control it draws itself
    walk: hostApi.walk,
    onWalk: (fn: (w: any) => void) => {
      walkHost = true;
      walkWatch ??= watch(() => JSON.stringify(walkData()), () => hostApi.notifyWalk());
      return hostApi.onWalk(fn);
    },
    setHost: (parts: any) => {
      const back = host.set(parts);
      hostSaves.value = host.saves;
      return () => { back(); hostSaves.value = host.saves; };
    },
    host: () => ({ name: host.name, replaced: host.replaced() }),
    setHosted: (parts: string[]) => { hostedParts.value = hostedFrom(parts); },
  };
});
onBeforeUnmount(() => { takeBack?.(); window.removeEventListener('keydown', onKeyCapture, true); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('pointermove', onPointerTrack); window.removeEventListener('pointerdown', onPointerDownAnywhere, true); window.removeEventListener('blur', onBlurAll); clearTimeout(heldTimer); window.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', closeFlyout, true); endWatch(); });
</script>

<template>
  <div class="app hs" :style="{ '--dock': `${layout.dock}px` }" @dragover.prevent @drop.prevent="onDropAnywhere">
    <main :class="['hs-main', ...hostedParts.map((p: string) => `left-out-${p}`)]">
    <header v-show="!leftOut('top')" class="hs-top">
      <MenuBar :menus="menus" />
      <div v-if="shell" class="hs-modules"><component :is="shell.switcher" /></div>
      <div v-else class="hs-title"><img src="/favicon.svg" alt="" width="18" height="18" /><span>{{ APP_NAME }}</span><span class="ver">2.0</span></div>
      <div class="hs-top-right">
        <button id="keys" type="button" class="hs-icon-link" title="Keyboard shortcuts" aria-label="Keyboard shortcuts" @click="dialog = 'keys'"><Icon name="keyboard" /></button>
        <button id="about" type="button" class="hs-icon-link" title="About" aria-label="About" @click="dialog = 'about'"><Icon name="info" /></button>
      </div>
      <input ref="docInput" type="file" aria-label="Open a hair project, hairstyle, hair item or generated hair" accept=".zip,application/zip,.json,application/json,.vrmxw,.glb,.vrm" hidden @change="fromInput('doc', $event)" />
      <input ref="guideInput" type="file" aria-label="Open a generated hair" accept=".glb,.vrm,model/gltf-binary" hidden @change="fromInput('guide', $event)" />
      <input ref="headInput" type="file" aria-label="Import a head" accept=".vrm,.glb" hidden @change="fromInput('head', $event)" />
      <input ref="refInput" type="file" aria-label="Load a reference picture" accept="image/*" hidden @change="fromInput('reference', $event)" />
    </header>

    <div v-show="!leftOut('options') || atPointer" id="tool-options" ref="optsBar" :class="['hs-options', { 'at-pointer': atPointer }]" role="toolbar" aria-label="Tool options" :style="atPointer ? { left: `${atPointer.x}px`, top: `${atPointer.y}px` } : undefined" @pointerleave="leaveOptions">
      <span class="hs-opt-title"><Icon :name="toolIcon" />{{ toolNames[tool] }}</span>
      <template v-if="tool === 'select' || tool === 'move'">
        <label id="proportional" class="hs-check" title="Moving anchors drags the anchors near them, less the farther they are (O)"><input id="proportional-on" type="checkbox" :checked="proportional.on" @change="proportional.on = ($event.target as HTMLInputElement).checked" />Proportional editing <span class="key">O</span></label>
        <template v-if="proportional.on">
          <Slider id="proportional-radius" class="bar" name="Reach" :value="proportional.radius * 1000" :min="PROPORTIONAL_LIMITS.radius[0] * 1000" :max="PROPORTIONAL_LIMITS.radius[1] * 1000" :step="1" :reset-to="PROPORTIONAL_DEFAULTS.radius * 1000" :display="`${Math.round(proportional.radius * 1000)} mm`" title="How far from the moving anchors others are dragged" @update:value="(v: number) => (proportional.radius = v / 1000)" />
          <span class="hs-select" style="width: 104px"><select id="proportional-falloff" :value="proportional.falloff" aria-label="Falloff" title="How the pull fades towards the reach's edge" @change="proportional.falloff = ($event.target as HTMLSelectElement).value"><option v-for="f in falloffs" :key="f.value" :value="f.value">{{ f.label }}</option></select><Icon name="chevron-down" class="chev" /></span>
          <label class="hs-check" title="Measured along the locks, so only the anchors on the same lock (and locks joined to it) follow; off, straight through space, so nearby locks follow too"><input id="proportional-along" type="checkbox" :checked="proportional.along" @change="proportional.along = ($event.target as HTMLInputElement).checked" />Along the locks</label>
          <label class="hs-check" title="Each lock's first anchor stays where it is, unless it's one of those moved"><input id="proportional-roots" type="checkbox" :checked="proportional.holdRoots" @change="proportional.holdRoots = ($event.target as HTMLInputElement).checked" />Hold the roots</label>
        </template>
      </template>
      <template v-else-if="tool === 'draw'">
        <span class="hs-label">Draw on</span>
        <span class="hs-select" style="width: 168px"><select id="drawSurface" v-model="surface" aria-label="Draw on"><option v-for="f in surfaces" :key="f.value" :value="f.value" :disabled="f.value === 'guide' && !guide">{{ f.label }}</option></select><Icon name="chevron-down" class="chev" /></span>
        <span class="hs-label">Layer</span>
        <span class="hs-select hs-layer-select" style="width: 100px" :style="{ '--lc': layerColor(activeLayer) }"><select id="viewportDrawLayer" v-model="activeLayer" aria-label="Layer new curves are drawn into"><option v-for="l in LAYERS" :key="l.id" :value="l.id">{{ l.name }}</option></select><Icon name="chevron-down" class="chev" /></span>
        <label class="hs-check" title="Keep curves outside the body: where the way between two drawn points cuts through it, the curve goes over it on the side you look from; a curtain's curves go over the shoulders"><input id="keepOut" type="checkbox" :checked="keepOut" aria-label="Keep curves outside the body" @change="keepOut = ($event.target as HTMLInputElement).checked" />Keep outside the body</label>
      </template>
      <template v-else-if="tool === 'roots'">
        <div id="roots-mode" class="hs-seg2" role="group" aria-label="Root brush">
          <button id="roots-paint" type="button" :class="{ on: !rootBrush.erase }" title="Paint where hair may root" @click="rootBrush.erase = false"><Icon name="paintbrush" />Paint</button>
          <button id="roots-erase" type="button" :class="{ on: rootBrush.erase }" title="Rub out (Ctrl/⌘ with Paint does too)" @click="rootBrush.erase = true"><Icon name="x" />Rub out</button>
        </div>
        <Slider id="roots-size" class="bar" name="Size" :value="rootBrush.radius" :min="ROOT_LIMITS.brush[0]" :max="ROOT_LIMITS.brush[1]" :step="0.001" :reset-to="ROOT_BRUSH.radius" :display="mm(rootBrush.radius)" @update:value="(v: number) => (rootBrush.radius = v)" />
        <label class="hs-check" title="Paint both sides of the head at once, mirrored across its middle"><input id="roots-mirror" type="checkbox" :checked="rootBrush.mirror" @change="rootBrush.mirror = ($event.target as HTMLInputElement).checked" />Both sides</label>
        <button id="roots-hairline" type="button" class="hs-btn" title="Start from the scalp above the hairline (the scalp cover's, or the usual one)" @click="ed.rootsFromHairline(view?.head?.center)"><Icon name="scan-face" />From the hairline</button>
        <button id="roots-outside" type="button" class="hs-btn" :disabled="!rootInfo.cells" title="Select the locks whose roots lie off the root area" @click="ed.selectRootsOutside()"><Icon name="mouse-pointer-2" />Rooted outside{{ rootInfo.outside ? ` (${rootInfo.outside})` : '' }}</button>
        <button id="roots-clear" type="button" class="hs-btn" :disabled="!doc.rootArea" title="Clear the root area: everywhere may root again" aria-label="Clear the root area" @click="ed.clearRoots()"><Icon name="trash-2" /></button>
        <span class="hs-opt-note">{{ rootInfo.cells ? `${rootInfo.pct}% of the head` : 'Nothing painted: everywhere may root' }}</span>
      </template>
      <template v-else-if="tool === 'sketch'">
        <div id="sketch-mode" class="hs-seg2" role="group" aria-label="Sketch with">
          <button id="sketch-pen" type="button" :class="{ on: sketch.mode === 'pen' }" title="Drag to sketch a line" @click="sketch.mode = 'pen'"><Icon name="pencil" />Pen</button>
          <button id="sketch-eraser" type="button" :class="{ on: sketch.mode === 'erase' }" title="Drag over strokes to rub them out (Shift with the pen does too)" @click="sketch.mode = 'erase'"><Icon name="pencil-off" />Eraser</button>
        </div>
        <span class="hs-sketch-colours" role="radiogroup" aria-label="Colour">
          <button v-for="c in SKETCH.colours" :key="c" type="button" role="radio" :aria-checked="sketch.colour === c" :aria-label="`Colour ${c}`" :class="['hs-sketch-colour', { on: sketch.colour === c }]" :style="{ '--sc': c }" @click="sketch.colour = c; sketch.mode = 'pen'"></button>
        </span>
        <div id="sketch-width" class="hs-seg2" role="group" aria-label="Line width">
          <button v-for="w in SKETCH.widths" :key="w" type="button" :class="{ on: sketch.width === w }" :title="`${w} px lines`" @click="sketch.width = w; sketch.mode = 'pen'">{{ w }} px</button>
        </div>
        <label class="hs-check" title="Each side's sketches show only while the view looks from that side, as the pictures do"><input id="sketch-own" type="checkbox" :checked="sketch.ownView" @change="sketch.ownView = ($event.target as HTMLInputElement).checked" />Own view only</label>
        <label class="hs-check" title="Show the sketches (they never go into the item)"><input id="sketch-shown" type="checkbox" :checked="sketch.shown" @change="sketch.shown = ($event.target as HTMLInputElement).checked" />Show</label>
        <button id="sketch-trace" type="button" class="hs-btn" :disabled="!sketch.strokes.length" title="Turn each sketch seen from here into a lock on the head, in one step; the sketches stay" @click="traceSketches"><Icon name="spline" />Trace into locks</button>
        <button id="sketch-clear" type="button" class="hs-btn" :disabled="!sketch.strokes.length" title="Clear the sketches seen from here (⌘Z brings them back)" aria-label="Clear the sketches seen from here" @click="clearSketches()"><Icon name="trash-2" /></button>
        <span class="hs-opt-note">{{ plural(sketch.strokes.length, 'stroke') }}</span>
      </template>
      <template v-else-if="tool === 'sculpt'">
        <div class="hs-seg2" role="group" aria-label="Brushes">
          <button v-for="b in brushes.filter((x) => sculptTarget === 'guide' || x.kind !== 'cards')" :id="`brush-${b.kind}`" :key="b.kind" type="button" :class="{ on: sculpt.kind === b.kind }" :title="b.kind === 'cards' ? 'Select Cards: pick cards of the generated hair to delete or shorten' : `${b.label}: shape the ${sculptTarget === 'guide' ? 'generated hair' : 'locks'}`" :aria-label="b.label" @click="useBrush(b.kind)"><Icon :name="b.icon" />{{ b.label.replace(' Brush', '') }}</button>
        </div>
        <template v-if="sculpt.kind !== 'cards'">
          <Slider :id="sculptTarget === 'locks' ? 'lock-brush-size' : 'brush-size'" class="bar" name="Size" :value="sculpt.radius" :min="0.003" :max="0.08" :step="0.001" :display="mm(sculpt.radius)" @update:value="(v: number) => (sculpt.radius = v)" />
          <Slider :id="sculptTarget === 'locks' ? 'lock-brush-strength' : 'brush-strength-mesh'" class="bar" name="Strength" :value="sculpt.strength" :min="0.05" :max="1" :step="0.05" :display="pct(sculpt.strength)" @update:value="(v: number) => (sculpt.strength = v)" />
          <label v-if="sculptTarget === 'locks'" class="hs-check" title="Each lock's first anchor stays where it is, so its root stays on the scalp"><input id="lock-brush-roots" type="checkbox" :checked="sculpt.holdRoots" @change="sculpt.holdRoots = ($event.target as HTMLInputElement).checked" />Hold the roots</label>
        </template>
        <span class="hs-opt-note">{{ sculptTarget === 'guide' ? 'On the generated hair' : ed.sel.curves.length + ed.sel.meshes.length ? `On the ${ed.sel.curves.length + ed.sel.meshes.length} selected lock${ed.sel.curves.length + ed.sel.meshes.length === 1 ? '' : 's'}` : 'On every lock under the brush' }}</span>
      </template>
      <template v-else-if="tool === 'twist'">
        <Slider id="brush-strength" class="bar" name="Weight" :value="brush.strength" :min="0.05" :max="1" :step="0.05" :display="pct(brush.strength)" @update:value="(v: number) => (brush.strength = v)" />
        <Slider id="brush-radius" class="bar" name="Size" :value="brush.radius" :min="10" :max="300" :step="5" :display="`${brush.radius} px`" @update:value="(v: number) => (brush.radius = v)" />
        <span class="hs-opt-note">{{ tube?.twist ? `Painting ${tube.name}'s twist` : 'Select a profile lock and Add twist' }}</span>
      </template>
      <template v-else-if="tool === 'place'">
        <div id="place-handles" class="hs-seg2" role="group" aria-label="Handles">
          <button v-for="(m, i) in placeModes" :key="m.value" type="button" :class="{ on: placeMode === m.value }" :title="`${m.label} handles (${i + 1})`" @click="placeMode = m.value">{{ m.label }}</button>
        </div>
        <button type="button" class="hs-btn" title="Move it onto this head and size it to its width, height and depth" @click="fitToHead"><Icon name="scan-face" />Fit to head</button>
        <button type="button" class="hs-btn" @click="resetPlace"><Icon name="rotate-ccw" />As it was made</button>
      </template>
      <span class="grow"></span>
      <span class="hs-opt-view">
      <span class="hs-select" style="width: 150px"><select id="viewportWorkspace" :value="workspace" aria-label="Workspace" title="Workspace" @change="onWorkspace"><option v-for="w in workspaces" :key="w.value" :value="w.value">{{ w.label }}</option></select><Icon name="chevron-down" class="chev" /></span>
      <div id="display-mode" class="hs-seg2" role="group" aria-label="Display">
        <button type="button" :class="{ on: mode === 'walls' }" title="Curves, anchors and walls, for editing" @click="mode = 'walls'">Walls</button>
        <button type="button" :class="{ on: mode === 'mesh' }" title="The converted hair (C)" @click="mode = 'mesh'">Mesh</button>
      </div>
      <button id="show-walls" type="button" :class="['hs-square', { on: showWalls }]" title="Show walls" aria-label="Show walls" :aria-pressed="showWalls" @click="showWalls = !showWalls"><Icon name="layers" /></button>
      <button id="try-on" type="button" :class="['hs-btn', { on: tryOn.on }]" :disabled="tryOn.busy" title="Try on: the hair worn, its spring bones swinging (Y)" @click="toggleTryOn"><Icon name="shirt" />Try on</button>
      </span>
    </div>

    <nav v-show="!leftOut('rail')" class="hs-rail" aria-label="Tools">
      <div v-for="g in railGroups" :key="g.id" class="hs-slot-wrap">
        <button :id="`slot-${g.id}`" type="button" :class="['hs-slot', { on: g.members.some((m: any) => m.value === tool), more: g.members.length > 1 }]"
          :title="`${shownOf(g).title}${g.members.length > 1 ? ' · hold or right-click for ' + g.members.filter((m: any) => m !== shownOf(g)).map((m: any) => m.name).join(', ') : ''}`" :aria-label="shownOf(g).name"
          @click="slotClick(g)" @contextmenu.prevent="flyout = g.members.length > 1 ? g.id : null" @pointerdown="holdStart(g)" @pointerup="holdEnd" @pointerleave="holdEnd"><Icon :name="shownOf(g).icon" /></button>
        <div v-if="flyout === g.id" class="hs-flyout" role="menu" :aria-label="g.name">
          <button v-for="m in g.members" :key="m.value" type="button" role="menuitemradio" :aria-checked="tool === m.value" @click="pickTool(m.value); flyout = null"><Icon :name="m.icon" /><span>{{ m.name }}</span><span class="key">{{ m.key }}</span></button>
        </div>
      </div>
      <!-- every tool as a plain button too, as VRMX Studio's rail keeps them: a hold isn't an accessibility action -->
      <div class="sr-only" role="toolbar" aria-label="Tools, one by one">
        <button v-for="t in tools" :id="`tool-${t.value}`" :key="t.value" type="button" tabindex="-1" :aria-pressed="tool === t.value" :aria-label="t.name" @click="pickTool(t.value)">{{ t.name }}</button>
      </div>
    </nav>

        <Viewport ref="view" :editor="ed" :tool="tool" :mode="mode" :show-walls="showWalls" :keep-out="keepOut" :accent="accent" :brush="brush" :sculpt="sculptProps" :surface="surface" :guide="guide" :head-look="headLook" :preview-light="previewLight" :head-handle="tryOn.on && tryOn.head" :placement="guide ? placement : null" :place-mode="placeMode" :proportional="proportional"
          :hover="hover || undefined" :sketch="sketch" :roots="rootBrush" :outline="scalpOutline || undefined" @picked="onPicked" @sketch="onSketch"
          @converted="(c: any) => (converted = c)" @ready="onReady" @failed="onFailed" @stroke="onStroke" @cursor="onCursor" @place="onPlace" @cards="(n: number) => (cardsPicked = n)" @moving="(v: boolean) => (moving = v)">
          <div class="hs-cube-dock">
            <ViewCube :yaw="cam.yaw" :pitch="cam.pitch" :active="cam.side" @view="viewFrom" />
          </div>
          <div class="hs-taskbar-dock">
            <div v-if="tryOn.on" class="hs-brushes hs-tryon" role="group" aria-label="Try on">
              <span class="hs-tryon-label"><Icon name="shirt" />Try on</span>
              <button v-for="m in motions" :id="`motion-${m.value}`" :key="m.value" type="button" :class="['hs-btn', { on: tryOn.motion === m.value }]" @click="setMotion(m.value)">{{ m.label }}</button>
              <button type="button" class="hs-btn" title="Start the springs again from the pose" aria-label="Reset springs" @click="view?.resetSprings()"><Icon name="rotate-ccw" /></button>
              <button id="try-on-shake" type="button" class="hs-btn" title="Shake the head once, side to side, to see the hair swing and settle" @click="view?.shake()"><Icon name="waves" />Shake</button>
              <button id="try-on-head" type="button" :class="['hs-btn', { on: tryOn.head }]" :aria-pressed="tryOn.head" title="Drag in the view to turn the head; let go and it turns back (Alt + drag still turns the view)" @click="tryOn.head = !tryOn.head"><Icon name="hand" />Turn head</button>
              <button id="try-on-springs" type="button" class="hs-btn" title="The hair's spring settings: stiffness, gravity and drag, written into the item" @click="openSprings"><Icon name="sliders-horizontal" />Springs</button>
              <button id="try-on-colliders" type="button" :class="['hs-btn', { on: useColliders }]" title="Spring colliders on the head, eyes, neck, shoulders and arms" @click="setColliders(!useColliders)"><Icon name="shield-check" />Colliders</button>
              <button type="button" :class="['hs-btn', { on: tryOn.show }]" :disabled="!useColliders" title="Show the colliders as wire shapes" @click="tryOn.show = !tryOn.show; view?.showColliders(tryOn.show)"><Icon name="eye" /></button>
              <button id="try-on-stop" type="button" class="hs-btn primary" @click="endTryOn"><Icon name="x" />Stop</button>
            </div>
            <div v-else-if="ed.ui.lattice" class="hs-brushes hs-tryon hs-lattice" role="group" aria-label="Lattice">
              <span class="hs-tryon-label"><Icon name="grid-2x2" />{{ ed.ui.lattice.sheet ? 'Hair sheet' : 'Lattice' }}</span>
              <span class="hs-task-count">{{ ed.ui.lattice.anchors }} anchors{{ ed.ui.lattice.picked.length ? ` · ${ed.ui.lattice.picked.length} picked` : '' }}</span>
              <label v-for="(ax, k) in (ed.ui.lattice.sheet ? ['Across', 'Down'] : ['Across', 'Down', 'Deep'])" :key="ax" class="hs-lattice-count" :title="`Points ${['left to right', 'top to bottom', 'front to back'][k]}: changing it puts the cage back at rest`">{{ ax }}
                <select :id="`lattice-count-${k}`" :value="ed.ui.lattice.counts[k]" :aria-label="`Lattice points ${ax.toLowerCase()}`" @change="setLatticeCount(k, ($event.target as HTMLSelectElement).value)"><option v-for="n in [2, 3, 4, 5, 6]" :key="n" :value="n">{{ n }}</option></select>
              </label>
              <span class="hs-setting" title="The locks' roots stay where they are"><span>Hold roots</span><Toggle id="lattice-roots" :model-value="ed.ui.lattice.holdRoots" label="Hold roots" @update:model-value="(v: boolean) => ed.setLatticeOptions({ holdRoots: v })" /></span>
              <button id="lattice-done" type="button" class="hs-btn primary" title="Done with the lattice: the bends stay (Esc)" @click="ed.endLattice()"><Icon name="check" />Done</button>
            </div>
            <div v-else-if="taskBar" class="hs-brushes hs-taskbar" role="group" aria-label="Selection">
              <span class="hs-task-count">{{ taskBar }}</span>
              <button v-if="ed.sel.curves.length >= 2" id="task-wall" type="button" class="hs-btn" title="Wall between the selected curves (W)" @click="ed.wallSelected()"><Icon name="layers" />Wall</button>
              <button v-if="ed.sel.curves.length || ed.sel.walls.length" id="task-lattice" type="button" class="hs-btn" title="A cage round the selected locks: drag its points to bend them together" @click="startLattice"><Icon name="grid-2x2" />Lattice</button>
              <button v-if="ed.sel.anchors.length >= 2" id="task-weld" type="button" class="hs-btn" title="Weld the selected anchors into one (J)" @click="ed.weldSelected()"><Icon name="merge" />Weld</button>
              <button v-if="group" id="task-mirror" type="button" :class="['hs-btn', { on: group.sym }]" :aria-pressed="!!group.sym" :title="group.sym ? 'Mirrored across the head: click to stop' : 'Mirror the group across the head'" @click="toggleSym(group)"><Icon name="flip-horizontal-2" />Mirror</button>
              <button v-if="ed.sel.curves.length || ed.sel.walls.length || ed.sel.anchors.length" id="task-delete" type="button" class="hs-btn" title="Delete the selection (⌫)" @click="ed.deleteSelected()"><Icon name="trash-2" />Delete</button>
              <button id="task-deselect" type="button" class="hs-btn" title="Select none (Esc)" aria-label="Select none" @click="ed.select('curve', null)"><Icon name="x" /></button>
            </div>
          </div>
        </Viewport>

      <div v-show="!leftOut('dock')" class="hs-edge" role="separator" aria-orientation="vertical" aria-label="Drag to resize the panels" @pointerdown="dockDrag"></div>
      <div v-show="!leftOut('dock')" class="hs-dock">
        <aside v-show="!leftOut('outliner')" :class="['hs-panel', 'hs-left', { folded: layout.outlinerFolded }]" :style="layout.outlinerFolded ? undefined : { height: `${layout.outliner}px` }" aria-label="Outliner">
        <div class="hs-tabhead">
          <div class="hs-tabs" role="tablist">
            <button v-for="t in leftTabs" :id="`outliner-${t[0]}`" :key="t[0]" type="button" role="tab" :aria-selected="leftTab === t[0]" :class="{ on: leftTab === t[0] }" @click="leftTab = t[0]; layout.outlinerFolded = false">{{ t[1] }}</button>
          </div>
          <button id="outliner-fold" type="button" :class="['hs-fold-btn', { folded: layout.outlinerFolded }]" :aria-expanded="!layout.outlinerFolded" :title="layout.outlinerFolded ? 'Show the outliner' : 'Fold the outliner away, to give the properties its room'" :aria-label="layout.outlinerFolded ? 'Show the outliner' : 'Fold the outliner away'" @click="layout.outlinerFolded = !layout.outlinerFolded"><Icon name="chevron-down" /></button>
        </div>
        <div v-show="!layout.outlinerFolded" class="hs-panel-body">
          <div v-show="leftTab === 'locks'" role="tabpanel" aria-labelledby="outliner-locks">
            <div id="outliner" class="hs-groups" @mouseleave="hover = null">
              <div v-for="(g, gi) in groups" :key="g.id" :class="['hs-group', { on: ed.sel.group === g.id }]" :style="{ '--g': labelOf(gi) }">
                <div class="hs-group-row">
                  <button type="button" :class="['hs-disclose', { open: openGroups[g.id] }]" :aria-label="`Show the locks in ${g.name}`" :aria-expanded="!!openGroups[g.id]" @click="toggleGroup(g.id)"><Icon name="chevron-right" /></button>
                  <button type="button" class="hs-eye" :aria-label="g.sym ? `Stop mirroring ${g.name}` : `Mirror ${g.name}`" :title="g.sym ? 'Mirrored across the head: click to stop' : 'Mirror across the head'" :style="{ opacity: g.sym ? 1 : 0.45 }" @click="toggleSym(g)"><Icon name="flip-horizontal-2" /></button>
                  <button :id="`group-${g.id}`" type="button" class="hs-group-name" @click="selectGroup(g.id)" @mouseenter="hoverOn('group', g.id)" @mouseleave="hover = null" @focus="hoverOn('group', g.id)" @blur="hover = null"><span>{{ g.name }}</span><i class="hs-swatch" :style="{ background: g.color }" :title="`Hair colour ${g.color}`"></i><span class="hs-count">{{ g.curves.length + g.meshes.length }}</span></button>
                </div>
                <div v-if="openGroups[g.id]" class="hs-items">
                  <template v-for="l in LAYERS" :key="l.id">
                    <button type="button" :class="['hs-layer', { active: activeLayer === l.id }]" :style="{ '--lc': l.color }" :title="`${l.name}: draw into this layer and select its curves (Shift adds)`" @click="pickLayer(g, l.id, $event)">
                      <i></i><span>{{ l.name }}</span><span class="hs-count">{{ byLayer(g.curves, l.id).length }}</span>
                    </button>
                    <button v-for="c in byLayer(g.curves, l.id)" :id="`row-${c.id}`" :key="c.id" type="button" :class="['hs-item', 'in-layer', { on: ed.sel.curves.includes(c.id) }]" :style="{ '--lc': l.color }" @click="selectItem('curve', c.id, $event)" @mouseenter="hoverOn('curve', c.id)" @mouseleave="hover = null" @focus="hoverOn('curve', c.id)" @blur="hover = null">
                      <Icon :name="tubeOfCurve(doc, c.id) ? 'shapes' : ribbonOfCurve(doc, c.id) ? 'layers' : 'spline'" /><span>{{ c.name }}</span>
                      <span class="cap">{{ tubeOfCurve(doc, c.id) ? 'profile' : ribbonOfCurve(doc, c.id) ? 'flat' : c.anchors.length }}</span>
                    </button>
                  </template>
                  <button v-for="w in g.walls" :id="`row-${w.id}`" :key="w.id" type="button" :class="['hs-item', { on: ed.sel.walls.includes(w.id) }]" @click="selectItem('wall', w.id, $event)" @mouseenter="hoverOn('wall', w.id)" @mouseleave="hover = null" @focus="hoverOn('wall', w.id)" @blur="hover = null">
                    <Icon name="layers" /><span>{{ w.name }}</span><span class="cap">wall</span>
                  </button>
                  <button v-for="k in g.meshes" :id="`row-${k.id}`" :key="k.id" type="button" :class="['hs-item', { on: ed.sel.meshes.includes(k.id) }]" @click="selectItem('mesh', k.id, $event)" @mouseenter="hoverOn('mesh', k.id)" @mouseleave="hover = null" @focus="hoverOn('mesh', k.id)" @blur="hover = null">
                    <Icon name="box" /><span>{{ k.name }}</span><span class="cap">mesh</span>
                  </button>
                  <div v-if="!g.curves.length && !g.walls.length && !g.meshes.length" class="hs-item empty">No locks yet: draw on the head (D)</div>
                </div>
              </div>
            </div>
            <div class="hs-outliner-actions">
              <button id="new-group" type="button" class="hs-btn grow" @click="ed.newGroup()"><Icon name="plus" />New group</button>
              <button id="add-crown" type="button" class="hs-btn grow" title="The crown around the parting, fitted on the head" @click="ed.addCrown(view?.fitCrown())"><Icon name="crown" />Crown</button>
              <button id="add-scalp" type="button" class="hs-btn grow" title="A cover over the scalp under the locks, so no scalp shows between them" @click="addScalpCover"><Icon name="layers" />Scalp</button>
            </div>
            <div id="accessories" class="hs-accessories">
              <div class="hs-acc-head"><Icon name="sparkles" /><span>Accessories</span><span class="cap">{{ accessories.length || '' }}</span></div>
              <button v-for="a in accessories" :id="`row-${a.id}`" :key="a.id" type="button" :class="['hs-item', { on: ed.sel.accessories.includes(a.id) }]" @click="ed.select('accessory', a.id, { add: $event.shiftKey })">
                <span class="swatch round" :style="{ background: a.colour }"></span><span>{{ a.name }}</span><span class="cap">{{ (a.mirror ? 'pair' : kindOf(a.kind).label.toLowerCase()) + (onLocks.has(a.id) ? ' · lock' : '') }}</span>
              </button>
              <div class="hs-acc-library" role="group" aria-label="Accessory library">
                <button v-for="e in LIBRARY" :id="`acc-lib-${e.id}`" :key="e.id" type="button" :class="['hs-acc-pick', { on: ed.ui.placing === e.id }]" :title="`Put a ${e.name.toLowerCase()} on the hair: click here, then on the hair`" @click="startPlacing(e.id)">
                  <span class="swatch round" :style="{ background: e.colour }"></span>{{ e.name }}
                </button>
              </div>
              <p v-if="placingName" id="acc-placing" class="caption">Click on the hair to put the {{ placingName.toLowerCase() }} there (Esc: not now).</p>
            </div>
            <p v-if="!doc.curves.length" class="caption" style="margin-top: 12px; line-height: 1.5">Draw curves on the head with Draw (D), or add a block-out or the sample hair from the preset library (File › New Hairstyle).</p>
            <p class="caption hs-drop-hint"><Icon name="upload" />Drop a generated hair, a hairstyle and its item, or a reference picture anywhere to open it.</p>
          </div>

          <div v-show="leftTab === 'meshes'" role="tabpanel" aria-labelledby="outliner-meshes">
            <div class="hs-groups">
              <div v-if="guide" :class="['hs-group', { on: guideSelected }]" style="--g: #63c7ff">
                <div class="hs-group-row">
                  <span class="hs-disclose open" aria-hidden="true"><Icon name="chevron-right" /></span>
                  <button type="button" class="hs-eye" :aria-label="guide.look.visible ? 'Hide the generated hair' : 'Show the generated hair'" @click="guideLook({ visible: !guide.look.visible })"><Icon :name="guide.look.visible ? 'eye' : 'eye-off'" /></button>
                  <button id="mesh-generated" type="button" class="hs-group-name" @click="selectGuide"><span>{{ guide.name }}</span><span class="hs-count">{{ guideInfo?.springs }}</span></button>
                </div>
                <div class="hs-items">
                  <div class="hs-item"><Icon name="box" /><span>{{ fmt(guide.vertCount) }} verts · {{ fmt(guide.triCount) }} tris</span></div>
                  <div class="hs-item"><Icon name="bone" /><span>{{ guideInfo?.springs }} spring chains, {{ guideInfo?.joints }} bones</span></div>
                  <div v-if="guide.edited" class="hs-item"><Icon name="brush" /><span>Shape edited (fit or brushes)</span></div>
                  <div class="hs-row" style="margin: 4px 0 2px">
                    <button type="button" class="hs-btn grow" title="Move it onto this head and size it to its width, height and depth" @click="fitToHead"><Icon name="scan-face" />Fit</button>
                    <button type="button" :class="['hs-btn', 'grow', { on: tool === 'place' }]" title="Move, turn and resize it with handles (P)" @click="pickTool('place')"><Icon name="move-3d" />Move / resize</button>
                  </div>
                </div>
              </div>
              <div v-for="c in converted || []" :key="c.group" class="hs-group" :style="{ '--g': labelOf(doc.groups.findIndex((x: any) => x.id === c.group)) }">
                <div class="hs-group-row">
                  <span class="hs-disclose"></span><span class="hs-eye"><Icon name="cuboid" /></span>
                  <button type="button" class="hs-group-name" @click="selectGroup(c.group)"><span>{{ getGroup(doc, c.group)?.name || c.group }}</span><span class="hs-count">{{ c.quads }}</span></button>
                </div>
              </div>
            </div>
            <div class="hs-outliner-actions">
              <button id="open-example" type="button" class="hs-btn grow" @click="openExampleGuide"><Icon name="sparkles" />Example hair</button>
              <button type="button" class="hs-btn grow" @click="openFile('guide')"><Icon name="folder-open" />Open GLB…</button>
            </div>
            <p class="caption" style="margin-top: 12px; line-height: 1.5">A generated hair opens as a see-through guide to draw over and shape with the brushes. The converted locks are listed here in Mesh mode (C).</p>
          </div>

          <div v-show="leftTab === 'guides'" role="tabpanel" aria-labelledby="outliner-guides">
            <div class="hs-groups">
              <div class="hs-group" style="--g: #5fe39a">
                <div class="hs-group-row"><span class="hs-disclose"></span><span class="hs-eye"><Icon name="ruler" /></span><span class="hs-group-name"><span>Loop guides</span><span class="hs-count">{{ guidesAll.length }}</span></span></div>
                <div class="hs-items">
                  <button v-for="u in guidesAll" :id="`row-${u.id}`" :key="u.id" type="button" :class="['hs-item', { on: ed.sel.guides.includes(u.id) }]" @click="selectItem('guide', u.id, $event)"><Icon name="ruler" /><span>{{ u.name }}</span><span class="cap">{{ u.hits.length }} curves</span></button>
                  <div v-if="!guidesAll.length" class="hs-item empty">Drag across curves with Guide (U)</div>
                </div>
              </div>
              <div class="hs-group" style="--g: #e5c15f">
                <div class="hs-group-row"><span class="hs-disclose"></span><span class="hs-eye"><Icon name="crown" /></span><span class="hs-group-name"><span>Crowns</span><span class="hs-count">{{ crownsAll.length }}</span></span></div>
              </div>
            </div>
          </div>

          <div v-show="leftTab === 'ref'" role="tabpanel" aria-labelledby="outliner-ref">
            <h2 class="hs-panel-h2">Reference Images</h2>
            <div class="hs-drops">
              <div v-for="s in SIDES" :key="s" :class="['hs-drop', { has: refs?.[s]?.url, over: dragOver === s }]" :style="refs?.[s]?.url ? { backgroundImage: `url(${refs[s].url})` } : {}"
                role="button" tabindex="0" :aria-label="`Reference picture, ${s}`" @click="pickReference(s)" @keydown.enter="pickReference(s)" @dragover.prevent="dragOver = s" @dragleave="dragOver = null" @drop.prevent.stop="onDrop(s, $event)">
                <b>{{ s.toUpperCase() }}</b>
                <span v-if="!refs?.[s]?.url">Drop image as reference</span>
                <button v-if="refs?.[s]?.url" type="button" class="x" :aria-label="`Remove the ${s} picture`" @click.stop="setReference(s, null)"><Icon name="x" /></button>
              </div>
            </div>
            <div class="hs-setting" style="margin-top: 10px"><span>Each only in its own view</span><Toggle :model-value="refOwnView" label="Each only in its own view" @update:model-value="setOwnView" /></div>
            <p class="caption" style="margin-top: 8px; line-height: 1.5">Pictures sit behind the head and are kept with the project. Opacity, size and height are on the Display tab.</p>
          </div>
        </div>
      </aside>

        <div v-show="!layout.outlinerFolded" class="hs-split" role="separator" aria-orientation="horizontal" aria-label="Drag to resize the outliner" @pointerdown="outlinerDrag"></div>
        <aside class="hs-panel hs-right" aria-label="Attributes">
        <div class="hs-tabs" role="tablist">
          <button v-for="t in rightTabs.filter((x) => !hostedTabs.includes(x[0]))" :id="`attribute-${t[0]}`" :key="t[0]" type="button" role="tab" :aria-selected="pageRightTab === t[0]" :class="{ on: pageRightTab === t[0] }" @click="rightTab = t[0]">{{ t[1] }}</button>
        </div>
        <div class="hs-panel-body" style="padding: 0 6px">
          <div v-if="!hostedTabs.includes('main')" v-show="pageRightTab === 'main'" role="tabpanel" aria-labelledby="attribute-main">
            <section v-for="sec in mainSections" :id="sec.anchor" :key="sec.id" class="hs-section"><FormRows :rows="sec.rows" /></section>
          </div>

          <div v-if="!hostedTabs.includes('display')" v-show="pageRightTab === 'display'" role="tabpanel" aria-labelledby="attribute-display">
            <section v-for="sec in displaySections" :key="sec.id" class="hs-section"><FormRows :rows="sec.rows" /></section>
          </div>

          <div v-if="!hostedTabs.includes('materials')" v-show="pageRightTab === 'materials'" role="tabpanel" aria-labelledby="attribute-materials">
            <section v-for="sec in materialSections" :id="sec.anchor" :key="sec.id" class="hs-section"><FormRows :rows="sec.rows" /></section>
          </div>
          <div v-if="!hostedTabs.includes('help')" v-show="pageRightTab === 'help'" role="tabpanel" aria-labelledby="attribute-help">
            <section v-for="sec in helpSections" :key="sec.id" class="hs-section hs-help"><FormRows :rows="sec.rows" /></section>
          </div>
        </div>
      </aside>
      </div>

      <footer v-show="!leftOut('status')" class="hs-status">
      <span>{{ toolNames[tool] }} · {{ selCount }} selected</span>
      <span class="where">{{ workspaceLabel }} / {{ mode === 'mesh' ? 'Mesh' : 'Walls' }}</span>
      <span class="budget" title="Mesh budget: the selection's, the whole hairstyle's, and the frame rate">{{ selectedBudget ? `${fmt(selectedBudget.verts)} / ${fmt(selectedBudget.tris)} selected · ` : '' }}{{ fmt(totals.verts) }} verts · {{ fmt(totals.tris) }} tris · {{ fps }} FPS</span>
      <span :class="['msg', { warn: !!ed.ui.message }]">{{ ed.ui.message || (busy ? 'Working…' : hints[tool === 'sculpt' && sculpt.kind === 'cards' ? 'cards' : tool === 'sculpt' && sculptTarget === 'locks' ? 'sculptLocks' : tool]) }}</span>
      </footer>
    </main>


    <div v-if="moving && proportional.on && (tool === 'select' || tool === 'move')" id="proportional-ring" class="hs-brush-ring" :style="{ left: `${cursor.x}px`, top: `${cursor.y}px`, width: `${cursor.reach * 2}px`, height: `${cursor.reach * 2}px` }"></div>
    <div v-if="tool === 'sculpt' && sculpt.kind !== 'cards' && (guide || sculptTarget === 'locks')" class="hs-brush-ring" :style="{ left: `${cursor.x}px`, top: `${cursor.y}px`, width: `${cursor.px * 2}px`, height: `${cursor.px * 2}px` }"></div>

    <div v-show="dialog === 'about'" class="hs-scrim" @click.self="dialog = null">
      <div class="hs-dialog" role="dialog" aria-label="About">
        <div class="dh"><Icon name="info" /><h2>{{ APP_NAME }} 2.0 (web, first port)</h2></div>
        <div class="body">
          <p id="about-credit"><a :href="CREDIT_URL" target="_blank" rel="noopener">{{ CREDIT_TEXT }}</a>.</p>
          <p>Adapted from Stylized HairMesh Creator V1 with the author's written permission, and released under the Apache License 2.0 with her agreement. Rigging by hair-locks. The 3D view is drawn with three.js and three-vrm.</p>
          <p>A generated hair keeps its source's licence record: a HairDeck hair carries Meta's DINOv3 terms and the “Built with DINOv3” notice.</p>
          <p v-if="!hostedParts.length" id="about-licences"><a href="./THIRD-PARTY-LICENCES.txt" target="_blank" rel="noopener">The licences of everything in this page</a></p>
        </div>
        <div class="df"><button id="about-close" type="button" class="hs-btn primary" @click="dialog = null">Close</button></div>
      </div>
    </div>
    <div v-show="dialog === 'keys'" class="hs-scrim" @click.self="dialog = null">
      <div class="hs-dialog" role="dialog" aria-label="Keyboard shortcuts">
        <div class="dh"><Icon name="keyboard" /><h2>Keyboard Shortcuts</h2></div>
        <div class="body hs-keys">
          <h3>Tools</h3>
          <kbd>V</kbd><span>Select</span><kbd>G</kbd><span>Move</span><kbd>D</kbd><span>Draw</span><kbd>K</kbd><span>Sketch</span><kbd>R</kbd><span>Paint roots (Ctrl/⌘ rubs out)</span><kbd>U</kbd><span>Loop guide</span><kbd>X</kbd><span>Scissors</span><kbd>T</kbd><span>Twist brush</span><kbd>B</kbd><span>Mesh brushes (generated hair)</span><kbd>P</kbd><span>Place the generated hair (1 move · 2 turn · 3 size)</span><kbd>[ ]</kbd><span>Brush size</span><kbd>O</kbd><span>Proportional editing: a move drags the anchors near it</span>
          <h3>Selection</h3>
          <kbd>Click</kbd><span>Select an anchor, curve or wall</span><kbd>Shift + click</kbd><span>Add to the selection</span><kbd>Esc</kbd><span>Select none</span>
          <h3>Curves</h3>
          <kbd>W</kbd><span>Wall between the selected curves</span><kbd>Layer</kbd><span>New curves go into the layer chosen in the options bar while drawing (Bottom, Mid, Top, Accent)</span><kbd>J</kbd><span>Weld the selected anchors</span><kbd>Enter / Esc</kbd><span>Finish the curve being drawn</span><kbd>Draw from a tip</kbd><span>Carry that lock on (⌫ takes back the last point); Shift: a new lock from it</span>
          <h3>Editing</h3>
          <kbd>⌘Z / ⇧⌘Z</kbd><span>Undo / redo</span><kbd>⌫</kbd><span>Delete</span><kbd>⌘S</kbd><span>Save</span>
          <h3>General and Viewport</h3>
          <kbd>C</kbd><span>Walls or mesh</span><kbd>Y</kbd><span>Try on (springs swinging)</span><kbd>F</kbd><span>Front view</span><kbd>Hold a tool's key</kbd><span>Its settings at the pointer; let go over them to keep them open</span><kbd>Hold Q</kbd><span>The tools in a ring; let go on one to pick it</span><kbd>Hold E</kbd><span>The views in a ring</span><kbd>Alt + drag</kbd><span>Orbit</span><kbd>Right drag</kbd><span>Pan</span><kbd>Wheel</kbd><span>Zoom</span>
        </div>
        <div class="df"><button type="button" class="hs-btn primary" @click="dialog = null">Close</button></div>
      </div>
    </div>
    <div v-show="dialog === 'new'" class="hs-scrim" @click.self="dialog = null">
      <div class="hs-dialog wide" role="dialog" aria-label="Preset Library">
        <div class="dh"><Icon name="library" /><h2>Preset Library</h2></div>
        <div class="body">
          <h3 class="hs-dh3">Hairstyles</h3>
          <p>Start a new hairstyle from one of these. The hairstyle open now is replaced; Undo brings it back.</p>
          <div style="display: flex; flex-direction: column; gap: 6px; margin-top: 10px">
            <button id="new-blockout" type="button" class="hs-btn primary" style="justify-content: flex-start" @click="newFrom('blockout')"><Icon name="layers" />Block out: Fringe, Sides and Back groups and the crown</button>
            <button id="new-sample" type="button" class="hs-btn" style="justify-content: flex-start" @click="newFrom('sample')"><img v-if="thumbs['h:sample']" class="hs-preset-mini" :src="thumbs['h:sample']" alt="" /><Icon v-else name="sparkles" />The sample hair</button>
            <button id="new-empty" type="button" class="hs-btn" style="justify-content: flex-start" @click="newFrom('empty')"><Icon name="file" />Empty</button>
            <button id="new-from-generated" type="button" class="hs-btn" style="justify-content: flex-start" @click="presetFromExample"><Icon name="spline" />From the example generated hair: a lock for each of its spring chains</button>
          </div>
          <div v-if="customHairstyles.length" class="hs-presets" style="margin-top: 10px">
            <div v-for="r in customHairstyles" :key="r.id" class="hs-preset">
              <button type="button" class="hs-preset-pick" :data-custom="r.id" :title="`Start a new hairstyle from your ${r.name}`" @click="useCustom(r)">
                <img v-if="thumbs[`c:${r.id}`]" :src="thumbs[`c:${r.id}`]" alt="" /><span v-else class="hs-preset-none"><Icon name="image" /></span>
                <span class="hs-preset-name">{{ r.name }}</span>
              </button>
              <button type="button" class="hs-preset-del" :aria-label="`Delete ${r.name}`" title="Delete from this browser" @click="deleteCustom(r)"><Icon name="trash-2" /></button>
            </div>
          </div>
          <h3 class="hs-dh3" style="margin-top: 16px">Elements</h3>
          <p>Add one to the hairstyle open now, as one step Undo takes back. It lands where it was made on the head, in this hairstyle's colour, and is selected so it can be moved or changed.</p>
          <div id="preset-elements" class="hs-presets" style="margin-top: 10px">
            <div v-for="p in BUILT_IN_ELEMENTS" :key="p.id" class="hs-preset">
              <button type="button" class="hs-preset-pick" :id="`preset-${p.id}`" :title="`${p.about}. Adds it to this hairstyle`" @click="addBuiltIn(p.id)">
                <img v-if="thumbs[`b:${p.id}`]" :src="thumbs[`b:${p.id}`]" alt="" /><span v-else class="hs-preset-none"><Icon name="image" /></span>
                <span class="hs-preset-name">{{ p.name }}</span>
              </button>
            </div>
            <div v-for="r in customElements" :key="r.id" class="hs-preset">
              <button type="button" class="hs-preset-pick" :data-custom="r.id" :title="`Your ${r.name}. Adds it to this hairstyle`" @click="useCustom(r)">
                <img v-if="thumbs[`c:${r.id}`]" :src="thumbs[`c:${r.id}`]" alt="" /><span v-else class="hs-preset-none"><Icon name="image" /></span>
                <span class="hs-preset-name">{{ r.name }}</span>
              </button>
              <button type="button" class="hs-preset-del" :aria-label="`Delete ${r.name}`" title="Delete from this browser" @click="deleteCustom(r)"><Icon name="trash-2" /></button>
            </div>
          </div>
          <h3 class="hs-dh3" style="margin-top: 16px">Save Your Own</h3>
          <p>Kept in this browser with a picture, under Hairstyles or Elements above. {{ elementPick.why }}.</p>
          <label class="hs-flabel" for="preset-name">Name</label>
          <input id="preset-name" v-model="presetForm.name" class="hs-field" :placeholder="elementPick.name || 'My hairstyle'" />
          <label class="hs-flabel">Picture from</label>
          <Segmented id="preset-from" :model-value="presetForm.from" :options="pictureFroms" block label="Picture from" @update:model-value="(v?: string) => (presetForm.from = v || 'front')" />
          <div style="display: flex; gap: 6px; margin-top: 10px">
            <button id="preset-save-element" type="button" class="hs-btn" :disabled="!elementPick.ok || presetForm.busy" :title="elementPick.why" @click="saveCustom('element')"><Icon name="plus" />Save Selection as Element</button>
            <button id="preset-save-hairstyle" type="button" class="hs-btn" :disabled="presetForm.busy" title="The whole hairstyle open now, its look and springs too" @click="saveCustom('hairstyle')"><Icon name="save" />Save Hairstyle</button>
          </div>
          <div v-if="presetForm.note" id="preset-note" class="hs-note info" style="margin-top: 10px">{{ presetForm.note }}</div>
        </div>
        <div class="df"><button id="new-cancel" type="button" class="hs-btn" @click="dialog = null">Close</button></div>
      </div>
    </div>
    <div v-show="dialog === 'export'" class="hs-scrim" @click.self="dialog = null">
      <div class="hs-dialog" role="dialog" aria-label="Export the hair item">
        <div class="dh"><Icon name="download" /><h2>{{ exportKind === 'accessories' ? 'Export the Accessories Item' : exportKind === 'avatar' ? 'Use on Avatar' : 'Export the Hair Item' }}</h2></div>
        <div class="body">
          <p v-if="exportKind === 'accessories'">A VRMXW accessory item of its own: the hairstyle's {{ headAccessories }} accessor{{ headAccessories === 1 ? 'y' : 'ies' }} on the head, pinned to it, placed for {{ info.clay ? 'Spec\'s head bone' : 'this head' }}. A character can wear it with any hair.<template v-if="onLocks.size"> The {{ onLocks.size }} on locks go out with the hair item, swinging with their locks.</template></p>
          <p v-else-if="exportKind === 'avatar'">The hair goes to the Avatar Editor's character as a hair item<template v-if="headAccessories">, with its {{ headAccessories }} head accessor{{ headAccessories === 1 ? 'y' : 'ies' }} as an item worn with it</template>. Who made it and its licence go with it.</p>
          <p v-else>A VRMXW hair item: the hair rigged with spring bones, placed for {{ info.clay ? 'Spec\'s head bone' : 'this head' }}, with this hairstyle inside so it opens here again.<template v-if="onLocks.size"> The {{ onLocks.size }} accessor{{ onLocks.size === 1 ? 'y' : 'ies' }} on locks go{{ onLocks.size === 1 ? 'es' : '' }} in with them.</template></p>
          <label class="hs-flabel" for="export-name">Name</label>
          <input id="export-name" v-model="exportForm.name" class="hs-field" />
          <label class="hs-flabel" for="export-author">Made by</label>
          <input id="export-author" v-model="exportForm.author" class="hs-field" placeholder="Your name or handle" />
          <label class="hs-flabel" for="export-licence">Licence</label>
          <select id="export-licence" v-model="exportForm.licence" class="hs-field"><option v-for="l in LICENCES" :key="l.url" :value="l.url">{{ l.name }}</option></select>
          <div v-if="exportKind !== 'accessories'" class="hs-setting" style="margin-top: 10px"><span>Spring colliders on the head, eyes, neck, shoulders and arms</span><Toggle :model-value="useColliders" label="Spring colliders" @update:model-value="setColliders" /></div>
          <div v-if="exportError" class="hs-note" style="margin-top: 10px">{{ exportError }}</div>
        </div>
        <div class="df">
          <button id="export-cancel" type="button" class="hs-btn" @click="dialog = null">Cancel</button>
          <button id="export-go" type="button" class="hs-btn primary" :disabled="busy" @click="doExport"><Icon :name="exportKind === 'avatar' ? 'user-round' : 'download'" />{{ exportKind === 'avatar' ? 'Use on Avatar' : 'Export' }}</button>
        </div>
      </div>
    </div>
    <Walkthrough v-if="walk.steps && !walk.hosted" :steps="walk.steps" :at="walk.at" @go="goStep" @close="endWalk" />
    <div v-if="walk.offer && !walk.steps" id="walk-offer" class="hs-walk-card hs-walk-offer" role="dialog" aria-label="The walkthrough">
      <div class="hs-walk-h"><strong>New here?</strong></div>
      <p>A short walkthrough points at the main controls, one at a time. Help › Walkthrough brings it back later.</p>
      <div class="hs-walk-acts"><span class="grow"></span><button id="walk-not-now" type="button" class="hs-btn" @click="notNow">Not now</button><button id="walk-start" type="button" class="hs-btn primary" @click="startWalk">Start</button></div>
    </div>
    <RadialMenu v-if="radial" :id="radial.id" :label="radial.label" :x="radial.x" :y="radial.y" :hot="radial.hot" :items="radial.items" @pick="pickRadial" />
  </div>
</template>
