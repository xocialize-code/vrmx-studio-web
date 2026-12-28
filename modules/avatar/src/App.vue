<script setup lang="ts">
// The Avatar Editor's frame (docs/avatar/DESIGN.md §1–§5): the hair designer's regions at its sizes, so switching modules
// never moves the frame (the top row with the menus and the module selector, the options row, the rail, the stage, the
// dock's edge, the dock and the status bar), drawn with the hair designer's frame stylesheet. Phase 1 steps 3 and 4: the
// stage with the character and its appear animation; the Body, Face, Skin and Eyes panels with undo and redo; the
// Character panel, New / Open / Save; and the handle. The Hair panel is added to the rail when it is built (step 6):
// none is drawn before.
import { computed, inject, markRaw, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch, type Component } from 'vue';
import MenuBar from '@/components/MenuBar.vue';
import Icon from '@/components/Icon.vue';
import BodyPanel from './panels/BodyPanel.vue';
import FacePanel from './panels/FacePanel.vue';
import SkinPanel from './panels/SkinPanel.vue';
import MouthPanel from './panels/MouthPanel.vue';
import EyesPanel from './panels/EyesPanel.vue';
import HairPanel from './panels/HairPanel.vue';
import ClothesPanel from './panels/ClothesPanel.vue';
import WardrobeShelf from './panels/WardrobeShelf.vue';
import StatesPanel from './panels/StatesPanel.vue';
import { fromBase64, toBase64 } from '@/base64.js';
import { askToKeep } from './host.js';
import { stateShow, restBlush, createStateEyes, stateKeyOf, DEFAULT_INTENSITY, STATES, STATE_NAMES, bandOf } from './states/show.js';
import { stateKind } from '@vrmxa-core/layers/documents.js';
import { browserPresets, thumbOf } from './eyes/presets-browser.js';
import { hostDesign, hostDesigns, designId } from './eyes/host-eyes.js';
import { sameLook } from './eyes/eyes.js';
import { createEyeShow } from './eyes/show.js';
import { createCharacterStore, editsSummary } from './character/store.js';
import * as lookTable from './character/look.js';
import { LOOK_PANELS, panelPaths } from './character/look.js';
import { createStage } from '@/stage/stage.js';
import { napOf } from '@/stage/nap.js';
import { pause } from '@/stage/covered.js';
import * as sentOn from '@/people.js';
import { useAgent } from './useAgent';
import { VIEWS, VIEW_NAMES, expressionMenu, revealLook, stateValue, stateOfValue } from '@/stage/views.js';
import { installHandle } from './handle.js';
import { HAIR_PRESETS, readHairPreset } from './hair/presets-browser.js';
import { cutOf } from './wardrobe/browser.js';
import { createClothes } from './wardrobe/clothes.js';
import { createPictures, figureInWorker } from './wardrobe/pictures.js';
import { closetThumbs } from './wardrobe/thumbs.js';

const MODULE_ID = 'avatar';
const shell = inject<{ switcher: Component; modules?: { id: string; title: string; icon: string; takes?: string[]; use?: string; wardrobe?: () => Promise<any>; edits?: { holds: string; verb: string; make: string; about: string } }[]; active?: { value: string }; hosted?: { value: string[] }; open?: (id: string) => void; provide?: (id: string, h: object) => () => void; handle?: (id: string) => Promise<any> } | null>('vrmx-studio-shell', null);
// inside the shell, the keys are this module's only while it is in front
const inFront = () => !shell?.active || shell.active.value === MODULE_ID;

// ---- the character -------------------------------------------------------------------------------------------------
async function fetchSpec() {
  const res = await fetch(`${import.meta.env.BASE_URL}models/spec.vrm`);
  if (!res.ok) throw new Error(`Spec (models/spec.vrm) is not in this build (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}
function offerDownload(bytes: Uint8Array, name: string, type = 'application/zip') {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
// the saved character's picture: the stage's, when the stage shows the character as its avatar.vrm is (Spec with its
// edits, the eyes, and everything it wears: the hair and what is pinned to the head); else vrmx-core draws it from
// avatar.vrm (the store's fallback). Not the stage's for a character on another base (shown on Spec), a locked edit
// document (not applied) or skin layers (not on the stage yet).
async function stageThumbnail() {
  const s = stage.value, b = store.bundle();
  if (!s || !b) return null;
  if (ch.refusal || ch.base?.known === false || (b.docs.skin as any)?.layers?.length) return null;
  return s.thumbnail({ size: 512 });
}
// the host (VRMX Studio on the Mac; docs/avatar/HOST.md): `saveFile` puts a file where the person chooses and says what
// became of it, so a cancelled save is not taken for a save. With none, the browser's download, which never says.
// `clothes` and `clothesFiles` give the projects of the person's Library that hold clothes, for the wardrobe (wardrobe/library.js);
// `readyClothes`, `makeReady` and `editClothes` the finished things a designer of the host's own makes (wardrobe/models.js);
// `eyes`, `eyeFiles` and `editEyes` the person's own eye designs (eyes/host-eyes.js).
const host = reactive<{
  saveFile: null | ((file: { name: string; base64: string; type: string }) => any);
  clothes: null | (() => any);
  clothesFiles: null | ((of: { format: string; id: string }) => any);
  readyClothes: null | (() => any);
  makeReady: null | ((of: { id: string; cut: string }) => any);
  editClothes: null | ((of: { format?: string; id?: string; ready?: string; cut?: string }) => any);
  eyes: null | (() => any);
  eyeFiles: null | ((of: { id: string }) => any);
  editEyes: null | ((of: { id: string }) => any);
}>({ saveFile: null, clothes: null, clothesFiles: null, readyClothes: null, makeReady: null, editClothes: null, eyes: null, eyeFiles: null, editEyes: null });
function setHost(parts: Partial<typeof host>) {
  const before = { ...host };
  for (const k of Object.keys(parts) as (keyof typeof host)[]) if (k in host) (host as any)[k] = parts[k] ?? null;
  if (parts.clothes || parts.readyClothes) void clothesSeen();
  if (parts.eyes) void eyesSeen();
  return () => Object.assign(host, before);
}
async function handOver(bytes: Uint8Array, name: string, type = 'application/zip') {
  return host.saveFile ? askToKeep(host.saveFile, { name, base64: toBase64(bytes), type }) : offerDownload(bytes, name, type);
}
const store = createCharacterStore({ spec: fetchSpec, download: handOver, presets: browserPresets(), thumbnail: stageThumbnail });
const ch = store.state;

// ---- the stage -----------------------------------------------------------------------------------------------------
const stageHost = ref<HTMLElement | null>(null);
const stage = shallowRef<any>(null);
const ui = reactive({ view: 'front', expression: stateValue('default'), expressions: [] as string[], loading: 'Loading Spec…', failed: '', backend: '',
  /** the expression state the States panel shows and edits, its intensity, and what the controls edit (the state or a band) */
  statePick: 'happy', intensity: DEFAULT_INTENSITY, stateBand: 'state', editFor: '',
  /** how long the last Spec-fit of the worn clothes took, ms (null: nothing to fit) */
  fitMs: null as number | null });
const darkLook = () => document.documentElement.classList.contains('dark');
const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const look = () => revealLook({ dark: darkLook(), wire: cssVar('--c-reveal-wire'), band: cssVar('--c-reveal-band') });

// the character on the stage: Spec with its hair and worn items merged and its edits live, built up from the floor; worn
// shoes lift it, and Spec-fitted garments are fitted to the edited body (refit).
// The model is loaded again only when what it shows of the closet changed (store.state.shownKey); otherwise the edits
// are applied to it and it builds up again.
let loadedKey: string | null = null;
let loadToken = 0;
async function showCharacter({ appear = true } = {}) {
  const s = stage.value;
  if (!s?.model) return;
  if (ch.shownKey !== loadedKey) return loadShown();
  s.applyEdits(ch.edits);
  s.applyFitting(store.shownAdjusts());
  refitSoon(0);
  showEyes();
  showMood();
  if (appear) await s.appear();
}
// Spec-fit on the stage (store.fitShown, as a save fits): again when the edits change, after a pause, since a fit takes
// a few hundred ms; a fit for a model or edits since replaced is dropped
let loadedBytes: Uint8Array | null = null;
let refitTimer: any = null, refitRun = 0;
function refitSoon(wait = 350) {
  clearTimeout(refitTimer);
  refitTimer = setTimeout(refit, wait);
}
async function refit() {
  const s = stage.value, bytes = loadedBytes;
  if (!s?.model || !bytes) return;
  const run = ++refitRun;
  try {
    const r = await store.fitShown(bytes);
    if (run !== refitRun || bytes !== loadedBytes) return;
    s.specFit(r?.accessors || null);
    ui.fitMs = r ? r.ms : null;
  } catch (e: any) {
    console.error('[avatar] fit', e);
    ch.notice = `The clothes couldn't be fitted to this body: ${e?.message || e}`;
  }
}
// the model for what the closet shows, loaded with its build-up; an older load that finishes after a newer one is dropped
let shownOpened = -1; // which of the characters opened so far is on the stage (ch.opened)
async function loadShown() {
  const s = stage.value;
  if (!s) return;
  const token = ++loadToken;
  const key = ch.shownKey;
  const hairId = ch.hair?.id || null;
  // a recolour swaps the model in place, without the build-up, and so does every change of clothes in the Clothes panel
  const quiet = quietLoad || atWork.value || (panel.value === 'clothes' && ch.opened === shownOpened);
  quietLoad = false;
  shownOpened = ch.opened;
  try {
    const bytes = await store.shownModel(), press = await store.shownPress();
    if (token !== loadToken) return;
    loadedKey = key;
    loadedBytes = null; // until it stands on the stage: a fit that ended before was put onto the clothes still shown
    const shown = await s.load(bytes, { reveal: !quiet, keepShown: quiet, edits: ch.edits, adjusts: store.shownAdjusts(), press, lift: store.shownLift() });
    if (token === loadToken) loadedBytes = bytes;
    refitSoon(0);
    if (!shown || token !== loadToken) return;
    shownHairId = hairId;
    showEyes();
    showMood();
    ui.expressions = s.expressions;
    await shown.ready;
  } catch (e: any) {
    loadedKey = null;
    ch.error = `The stage couldn't show it: ${e?.message || e}`;
    console.error('[avatar]', e);
  }
}
let showing: Promise<any> = Promise.resolve();
watch(() => ch.shownKey, () => { if (stage.value?.model && ch.shownKey !== loadedKey) showing = loadShown(); });
/** Everything of the store on the stage, now: the model of what she wears, the edits, the fit of her clothes, her eyes. */
async function showAll() {
  const s = stage.value;
  if (!s) return;
  await showing;
  if (ch.shownKey !== loadedKey) await loadShown();
  s.applyEdits(ch.edits);
  s.applyFitting(store.shownAdjusts());
  clearTimeout(refitTimer);
  await refit();
  showEyes();
  showMood();
}

// the first character (a new one from Spec) is in place: what opens or makes a character waits for it, or it would be
// replaced by that first New when it lands
let markReady: () => void = () => {};
const ready = new Promise<void>((res) => { markReady = res; });

async function startStage() {
  try {
    const s = await createStage(stageHost.value as HTMLElement, { look, onLost: (m: string) => (ui.failed = m) });
    stage.value = markRaw(s);
    ui.backend = s.backend;
    const spec = await store.specBytes();
    // a new character from Spec while Spec's materials compile; the load makes its build-up before it shows anything,
    // so the figure never flashes whole first
    // (one that starts in Clothes is Spec-F: the ready-made clothes are for a figure, and Spec is an android)
    const made = store.newCharacter({ name: 'Untitled', body: place() === 'clothes' ? lookTable.BODY_PRESETS.find((p) => p.id === 'spec-f')?.values : null });
    const shown = await s.load(spec, { reveal: true });
    await made;
    loadedKey = ch.shownKey;
    shownOpened = ch.opened;
    markReady();
    s.applyEdits(ch.edits);
    showEyes();
    showMood();
    ui.expressions = s.expressions;
    ui.loading = '';
    await shown?.ready;
  } catch (e: any) {
    markReady();
    ui.loading = '';
    ui.failed = `The stage could not start: ${e?.message || e}`;
    console.error('[avatar]', e);
  }
}

// every change of the edits (a slider, a preset, undo, redo) is shown on the stage at once, at most once a frame; no
// appear animation for an edit (with the window covered no frame comes, and pause() goes on without one)
let applyQueued = false;
watch(() => ch.edits, () => {
  if (applyQueued || !stage.value?.model) return;
  applyQueued = true;
  void pause().then(() => { applyQueued = false; stage.value?.applyEdits(ch.edits); });
  refitSoon();
});

// the eyes' default state on the stage: each eye texture flattened again only when its layers or fills change
const eyeShow = createEyeShow((path: string) => store.eyePicture(path));
let eyesQueued = false;
function showEyes() {
  if (!stage.value?.model) return;
  try { stage.value.showTextures(eyeShow(store.eyesDoc())); } catch (e: any) { ch.error = `The eyes couldn't be shown: ${e?.message || e}`; }
}
watch(() => ch.eyes, () => {
  if (eyesQueued) return;
  eyesQueued = true;
  void pause().then(() => { eyesQueued = false; showEyes(); });
});

function setView(v: string) { ui.view = stage.value?.setView(v) ?? v; }
/** The Expression menu: an expression state (`state:<name>`, shown at the panel's intensity) or a VRM shape to check. */
function setExpression(name: string) {
  ui.expression = name;
  const st = stateOfValue(name);
  if (st) {
    ui.statePick = st;
    // the state the panels edit follows the state shown; Default shows the character, which they then edit
    if (ui.editFor) ui.editFor = st === 'default' ? '' : st;
    stage.value?.setExpression('neutral'); showMood(); return;
  }
  stage.value?.showState(null);
  moodShown.value = null;
  stage.value?.setExpression(name);
}
const expressions = computed(() => expressionMenu(ui.expressions));

// ---- the state the panels edit (VRMX-A §6.4, D43) ------------------------------------------------------------------
// With a state picked in Edit for, the Eyes panel's tools make that state's own eyes (or its band's, as the States
// panel's band says), saved into the state's folder; with none, the character's. The stage shows the state, at an
// intensity where what is edited shows (eyes show above 0.5, or within a band).
const EDIT_FOR = STATES.filter((s: string) => s !== 'default');
const editBand = computed(() => (ui.stateBand === 'low' || ui.stateBand === 'high' ? ui.stateBand : null) as 'low' | 'high' | null);
function showEditable() {
  const b = ui.stateBand;
  if (b === 'low' && bandOf(ui.intensity) !== 'low') ui.intensity = 0.3;
  else if (b === 'high' && bandOf(ui.intensity) !== 'high') ui.intensity = 0.9;
  else if (b === 'state' && (ui.intensity <= 0.5 || bandOf(ui.intensity))) ui.intensity = DEFAULT_INTENSITY;
}
function setEditFor(name: string | null) {
  const n = name && EDIT_FOR.includes(name) ? name : '';
  ui.editFor = n;
  setExpression(stateValue(n || 'default'));
  if (n) { ui.editFor = n; showEditable(); }
  return n || null;
}
watch(() => ui.stateBand, () => { if (ui.editFor) showEditable(); });
const editForName = computed(() => (ui.editFor ? `${STATE_NAMES[ui.editFor as keyof typeof STATE_NAMES]}${editBand.value ? ` (${editBand.value} band)` : ''}` : ''));

// ---- the expression state on the stage (VRMX-A §6.4; expression states plan step 3) --------------------------------
// The state picked in the Expression menu or the States panel, at the panel's intensity: its face as an expression of
// the stage's own, its eye state's textures, the mouth state's shapes and its blush (src/states/show.js), worked out
// again when the state, its document, the intensity, the eyes or the model change.
const stateEyes = createStateEyes((path: string) => store.eyePicture(path));
let baseTargets: Record<string, any> = {};
store.baseEyeTargets().then((t: any) => { baseTargets = t || {}; }).catch(() => {});
const moodShown = shallowRef<any>(null);
const shownStateName = computed(() => stateOfValue(ui.expression));
function showMood() {
  const s = stage.value;
  if (!s?.model) return;
  const name = shownStateName.value;
  if (!name || !s.json) { s.showState(null); moodShown.value = null; return; }
  try {
    const r = stateShow(name, ui.intensity, { doc: store.statesDoc()[name] || null, json: s.json, eyesDoc: store.eyesDoc(), mouthDoc: store.mouthDoc(), rest: restBlush(ch.edits) });
    const t = r.eyes ? stateEyes(store.eyesDoc(), r.eyes, baseTargets) : { pictures: {}, hide: [] };
    s.showState({ binds: r.binds, parts: r.parts, weight: r.look.intensity, pictures: t.pictures, hide: t.hide, blush: r.blush });
    moodShown.value = markRaw({ state: name, intensity: r.look.intensity, mouth: r.mouth, eyes: r.eyes, missing: r.missing, blush: r.blush, voice: r.look.voice, slot: r.look.slot });
  } catch (e: any) {
    ch.error = `The ${name} state couldn't be shown: ${e?.message || e}`;
  }
}
let moodQueued = false;
watch(() => [ui.expression, ui.intensity, ch.states, ch.eyes], () => {
  if (moodQueued) return;
  moodQueued = true;
  void pause().then(() => { moodQueued = false; showMood(); });
});
// the panel's lists: the eye states (name and kind) and mouth states the character has
const eyeStates = computed(() => { void ch.eyes; return ((store.eyesDoc() as any)?.states || []).map((x: any) => ({ name: x.name, kind: stateKind(x) })); });
// the eyes the picked state (or the band the controls edit) shows from a preset, when the editor made them
const mouthStates = computed(() => { void ch.opened; void ch.revision; return ((store.mouthDoc() as any)?.states || []).map((x: any) => ({ name: x.name, shapes: !x.offsets && !!x.morphs })); });
const statesAct = {
  pick: (name: string) => setExpression(stateValue(name)),
  intensity: (k: number) => { ui.intensity = Math.max(0, Math.min(1, k)); },
  band: (b: string) => { ui.stateBand = b; },
  edit: (name: string, changes: Record<string, any>, o: { band?: string | null } = {}) => { try { store.editState(name, changes, o); } catch (e: any) { failed(e); } },
  reset: (name: string) => { try { store.setStateDoc(name, null, { label: `${name.charAt(0).toUpperCase() + name.slice(1)}: back to its fallback` }); } catch (e: any) { failed(e); } },
  editEyes: (name: string) => { setEditFor(name); showPanel('eyes'); },
  editMouth: (name: string) => { setEditFor(name); showPanel('mouth'); },
};

// ---- files ---------------------------------------------------------------------------------------------------------
const fileInput = ref<HTMLInputElement | null>(null);
// work that a New or an Open would lose: a saved character changed since, or a new one edited (the handle never asks)
const unsaved = () => ch.open && ch.dirty && (ch.revision > 0 || ch.history.undo.length > 0);
const goOn = (what: string) => !unsaved() || confirm(`${ch.name} has changes that are not saved. ${what} anyway?`);
// a reload or a closed tab would lose them too: the browser asks first (its own wording; the work isn't kept between visits)
function onBeforeUnload(e: BeforeUnloadEvent) { if (unsaved()) { e.preventDefault(); e.returnValue = ''; } }
window.addEventListener('beforeunload', onBeforeUnload);
/** The name typed in the Character panel. An empty one leaves her as she was. */
function rename(field: HTMLInputElement) { if (field.value.trim()) store.rename(field.value); field.value = ch.name; }
async function newCharacter() {
  await ready;
  if (!goOn('Make a new character')) return;
  await store.newCharacter({ name: 'Untitled' });
  await showCharacter();
}
function chooseFile() { if (goOn('Open another character')) fileInput.value?.click(); }
async function openBytes(bytes: Uint8Array, name: string) {
  await ready;
  const r = await store.openCharacter(bytes, name);
  if (r.ok) await showCharacter();
  return r;
}
async function onFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (f) await openBytes(new Uint8Array(await f.arrayBuffer()), f.name);
}
function onDrop(e: DragEvent) {
  const f = [...(e.dataTransfer?.files || [])].find((x) => /\.vrmxa$/i.test(x.name));
  if (f && goOn(`Open ${f.name}`)) f.arrayBuffer().then((b) => openBytes(new Uint8Array(b), f.name));
}
async function save() {
  await ready;
  if (!ch.open || ch.busy) return null;
  try { return await store.saveCharacter(); } catch { return null; }
}
// a plain VRM of the character as it is now (VRMX-A §2 rule 8): nothing of the character changes
async function exportVrm() {
  await ready;
  if (!ch.open || ch.busy) return null;
  try { return await store.exportVrm(); } catch { return null; }
}

// ---- editing: every panel's change goes through these, as the handle's commands do (DESIGN §8) ------------------
function failed(e: any) { ch.error = e?.message || String(e); return false; }
function setEdit(path: string, value: any, opts?: { label?: string; coalesce?: string | false }) {
  try { ch.error = ''; return store.setEdit(path, value, opts); } catch (e) { return failed(e); }
}
function setEdits(changes: [string, any][], label?: string) {
  try { ch.error = ''; return store.setEdits(changes, label); } catch (e) { return failed(e); }
}
const act = { edit: setEdit, editMany: setEdits };
// the eyes: a preset loads its pictures the first time it is chosen
const eyeBusy = ref('');
// the person's own eye designs, which a host keeps: listed whenever the panel comes up, and each read again when it is chosen
const designs = ref<{ id: string; name: string; icon: string }[]>([]);
async function eyesSeen() {
  if (!host.eyes || panel.value !== 'eyes' || !inFront()) return;
  try { designs.value = hostDesigns(await host.eyes()); } catch (e) { console.error('[avatar] the host’s eye designs', e); }
}
const eyePicks = computed(() => [...(store.presets?.list || []), ...designs.value]);
const handedIcons = reactive<Record<string, string>>({}); // of a design that was handed over, for as long as the page is there: it may not be in the Library
const eyeThumb = (id: string) => designs.value.find((d) => d.id === id)?.icon || handedIcons[id] || thumbOf(id);
async function readDesign(id: string | null) {
  const d = designs.value.find((x) => x.id === id);
  if (d && host.eyeFiles) await store.presets!.add(hostDesign(d, await host.eyeFiles({ id: d.id.slice(designId('').length) }), fromBase64));
}
const editEyes = computed(() => (host.editEyes ? (id: string) => { void host.editEyes!({ id: id.slice(designId('').length) }); } : null));
// what the host's Eye Designer hands over with Use on Avatar: a design as it is there now, saved or not, on both eyes of the open character, one undo step → { ok, name } or { ok: false, message }
type HostEyes = { id: string; name: string; preset?: string; icon?: string; template: any; files: Record<string, string> };
async function wearHostEyes(eyes: HostEyes) {
  await turn();
  try {
    const made = await bringEyes(eyes);
    if (!ch.open) { await store.newCharacter(); await showCharacter(); }
    if (ui.editFor) setEditFor('');
    await store.setEyePreset('both', made);
    showPanel('eyes');
    return { ok: true, name: ch.name };
  } catch (e: any) { return { ok: false, message: e?.message || String(e) }; }
}
// such a design among the presets here, for her to wear → its id
async function bringEyes({ id, name, preset, icon, template, files }: HostEyes): Promise<string> {
  // a ready-made design that is one of the presets here is worn as that, if it hasn't been painted on since
  const design = await store.presets!.add(hostDesign({ id: designId(id), name }, { template, files }, fromBase64)), same = preset && store.presets!.isBundled(preset) ? await store.presets!.load(preset) : null;
  const made = same && sameLook(same, design) ? same : design;
  if (icon) handedIcons[designId(id)] = `data:image/png;base64,${icon}`;
  return made.id;
}
// something finished from another place of the app (docs/AGENTS.md, "What others hand to it"): eyes, or something to wear
async function take({ kind, id, name, preset, icon, data, url }: { kind: string; id?: string; name: string; preset?: string; icon?: string; data?: any; url?: string }) {
  if (kind === 'eyes') return { ...(await wearHostEyes({ id: id ?? name, name, preset, icon, ...data })), place: 'avatar' };
  if (kind !== 'worn') return { ok: false, message: 'The Avatar Editor takes clothes, hair and eyes.' };
  try {
    const of = url ? { file: toBase64(new Uint8Array(await (await fetch(url)).arrayBuffer())), name } : { id };
    return { ...(await wearHostClothes(of)), place: place() };
  } catch (e: any) { return { ok: false, message: e?.message || String(e) }; }
}
async function eyePreset(side: string, id: string | null) {
  ch.error = '';
  eyeBusy.value = id ? 'Loading the preset…' : '';
  try { await readDesign(id); return await store.setEyePreset(side, id); } catch (e) { return failed(e); } finally { eyeBusy.value = ''; }
}
function eyeSettings(side: string, changes: Record<string, any>) {
  try { ch.error = ''; return store.setEyeSettings(side, changes); } catch (e) { return failed(e); }
}
const eyeAct = { preset: eyePreset, settings: eyeSettings, edit: setEdit };
// the Eyes panel with a state to edit: the state's own eyes, or the character's to start from
async function stateEyePreset(side: string, id: string | null) {
  ch.error = '';
  eyeBusy.value = id ? 'Loading the preset…' : '';
  try { await readDesign(id); return await store.setStateEyePreset(ui.editFor, side, id, { band: editBand.value }); } catch (e) { return failed(e); } finally { eyeBusy.value = ''; }
}
function stateEyeSettings(side: string, changes: Record<string, any>) {
  try { ch.error = ''; return store.setStateEyeSettings(ui.editFor, side, changes, { band: editBand.value }); } catch (e) { return failed(e); }
}
const stateEyeAct = {
  preset: stateEyePreset, settings: stateEyeSettings, edit: setEdit,
  reset: () => { try { ch.error = ''; store.resetStateEyes(ui.editFor, { band: editBand.value }); } catch (e) { failed(e); } },
};
const stateEyesView = computed(() => { void ch.states; void ch.eyes; return ui.editFor ? store.stateEyes(ui.editFor, editBand.value) : null; });
const eyesContext = computed(() => (ui.editFor ? { name: editForName.value, own: !!stateEyesView.value, file: stateEyesView.value?.file || null } : null));
// the Face and Skin panels with a state to edit: its face and its blush strength (its own, or what it inherits), each
// change written into the state's document (or its band's), one undo step a drag
const stateEdit = (changes: Record<string, any>, key: string, label?: string) => {
  try { ch.error = ''; return store.editState(ui.editFor, changes, { band: editBand.value, label, coalesce: `state.${ui.editFor}.${editBand.value || ''}.${key}` }); } catch (e) { return failed(e); }
};
const stateLabel = (what: string) => `${editForName.value}: ${what}`;
const faceContext = computed(() => {
  if (!ui.editFor) return null;
  const f = stateKeyOf(ch.states, ui.editFor, editBand.value, 'face');
  return { name: editForName.value, own: f.own, face: f.value };
});
const skinContext = computed(() => {
  if (!ui.editFor) return null;
  const b = stateKeyOf(ch.states, ui.editFor, editBand.value, 'blush');
  return { name: editForName.value, own: b.own, blush: Number.isFinite(b.value) ? b.value : null };
});
const faceAct = computed(() => (ui.editFor ? { ...act, stateFace: (face: any, key: string) => stateEdit({ face }, `face.${key}`, stateLabel(face === undefined ? 'face back to its fallback' : 'face')) } : act));
const skinAct = computed(() => (ui.editFor ? { ...act, stateBlush: (v: number | undefined) => stateEdit({ blush: v }, 'blush', stateLabel(v === undefined ? "blush as the character's" : 'blush')) } : act));
const stateLocked = computed(() => !ch.open || !!ch.busy || !!ch.statesLock);
// the Mouth panel with a state to edit: its own mouth (a mouth document in its folder, D44), starting from what it shows
const mouthContext = computed(() => {
  void ch.states; void ch.opened; void ch.mouthShapes;
  if (!ui.editFor) return null;
  const own = store.stateMouth(ui.editFor, editBand.value);
  const start = store.stateMouthStart(ui.editFor, editBand.value);
  return { name: editForName.value, own: !!own, morphs: start.morphs, from: start.from, fromName: start.name, file: own?.file || null, sculpted: !!own?.sculpted, painted: !!own?.painted };
});
const mouthAct = computed(() => (ui.editFor ? {
  ...act,
  stateMouth: (morphs: Record<string, number>, key: string) => { try { ch.error = ''; return store.setStateMouth(ui.editFor, morphs, { band: editBand.value, coalesce: `state.${ui.editFor}.${editBand.value || ''}.mouth.${key}` }); } catch (e) { return failed(e); } },
  resetMouth: () => { try { ch.error = ''; return store.resetStateMouth(ui.editFor, { band: editBand.value }); } catch (e) { return failed(e); } },
} : act));
// the hair: each change through vrmx-core's closet, one undo step; the stage loads the model again when it lands
const hairBusy = ref('');
async function hairStep(busy: string, run: () => Promise<any>) {
  ch.error = '';
  hairBusy.value = busy;
  try { return await run(); } catch (e) { return failed(e); } finally { hairBusy.value = ''; }
}
// the hair designer (the shell's other module, plan §5): its hair worn here, and the worn hair edited there
const designer = computed(() => !!shell?.handle);
async function fromDesigner() {
  const h = await shell?.handle?.('hair');
  if (!h) throw new Error('the hair designer isn\'t ready');
  const r = await h.itemsForAvatar();
  if (r.needsAuthor) { shell?.open?.('hair'); h.askAuthor(); return false; }
  if (!r.ok) throw new Error(r.message);
  return store.wearHair(r.hair, { source: 'the hair designer', accessories: r.accessories });
}
// the hair designer's working project as a preview here (its icon, name and lock count), read when the Hair panel shows
const designerIcon = ref<{ url: string; name: string; locks: number } | null>(null);
let iconRead = 0;
async function readDesignerIcon() {
  if (!designer.value || panel.value !== 'hair' || !inFront()) return;
  const n = ++iconRead;
  const r = await (await shell?.handle?.('hair'))?.projectIcon?.().catch(() => null);
  if (n !== iconRead) return; // a newer read is under way
  if (designerIcon.value) URL.revokeObjectURL(designerIcon.value.url);
  designerIcon.value = r?.png ? { url: URL.createObjectURL(new Blob([r.png as BlobPart], { type: 'image/png' })), name: r.name, locks: r.locks } : null;
}
async function editInDesigner() {
  const worn = await store.wornHairForDesigner();
  if (!worn) return false;
  const h = await shell?.handle?.('hair');
  if (!h) throw new Error('the hair designer isn\'t ready');
  // a bundled preset is shared by every character: what the designer makes from it is a new item, naming the preset
  const preset = HAIR_PRESETS.find((p) => p.item === ch.hair?.id);
  const source = preset ? `the ${preset.name} preset (VRMX Studio)` : null;
  const r = await h.openFromAvatar(worn.bytes, preset ? { asNew: true, source } : { accessories: worn.accessories });
  if (r.cancelled) return false;
  if (!r.ok) throw new Error(r.message);
  // what comes back from a preset is a new item: it takes this hair's fit (a hair of the person's own comes back as a
  // newer revision of itself, which keeps its fit in the closet)
  sentToDesigner = preset && source ? { source, from: ch.hair!.id } : null;
  shell?.open?.('hair');
  return true;
}
// the preset sent to the hair designer by Edit in Hair Designer, while its copy there is the designer's project
let sentToDesigner: { source: string; from: string } | null = null;
// what the hair designer's Use on Avatar calls: the items worn by the open character, one undo step → { ok, message }
async function wearHairItems({ hair, accessories = null, source = 'the hair designer' }: { hair: Uint8Array; accessories?: Uint8Array | null; source?: string }) {
  await turn();
  try {
    if (!ch.open) { await store.newCharacter(); await showCharacter(); }
    // the designer's project is still the preset sent there, and that preset is still worn: the fit goes over
    const sent = sentToDesigner;
    const project = sent ? (await shell?.handle?.('hair'))?.state?.()?.item : null;
    const fitFrom = sent && project?.source === sent.source && ch.hair?.id === sent.from ? sent.from : null;
    await store.wearHair(hair, { source, accessories, fitFrom });
    if (fitFrom) sentToDesigner = null;
    showPanel('hair');
    return { ok: true };
  } catch (e: any) { return { ok: false, message: e?.message || String(e) }; }
}
// what the Item Designer's Use on Avatar calls (and that of a module added to the shell): its garments as items, worn by the open character as one undo step;
// `drop` the items it made before from garments since taken out of the outfit; `outfit`: they are all of an outfit, so that several
// she wears none of yet take the place of all her clothes → { ok, message, ids, removed, left }
// (left: of the items given, those the wearing rules left off, each with what took its place; the Clothes panel says so)
async function wearOutfitItems({ items, drop = [], follow = [], source = 'the Item Designer', label = null, outfit = false }: { items: Uint8Array[]; drop?: string[]; follow?: string[]; source?: string; label?: string | null; outfit?: boolean }) {
  await turn();
  try {
    if (!ch.open) { await store.newCharacter(); await showCharacter(); }
    const names = new Map(ch.clothes.map((c: any) => [c.id, c.name]));
    const r = await store.wearItems(items, { source, drop, follow, replace: outfit ? 'new' : false, label: label ? label : source === 'the Item Designer' ? 'Wear the Item Designer\'s outfit' : `Wear the outfit from ${source}` });
    showPanel('clothes');
    return { ok: true, ids: r.ids, removed: r.removed, cameOff: r.removed.map((id: string) => names.get(id) || 'a garment'), left: r.left };
  } catch (e: any) { return { ok: false, message: e?.message || String(e) }; }
}
// the host's own designer: Use on Avatar there puts on what it made, a project of the Library or a ready-made one; or a file
// somebody opened with the host, { file: base64, name }, hair too → { ok, name } or { ok: false, message }
async function wearHostClothes(of: { id?: string; ready?: string; cut?: string; file?: string; name?: string }) {
  await turn();
  try {
    if (!ch.open) { await store.newCharacter(); await showCharacter(); }
    if (of.file) {
      const bytes = fromBase64(of.file), source = of.name || 'the file', hair = (await store.slotOf(bytes, source)) === 'hair';
      const r: any = hair ? await store.wearHair(bytes, { source }) : await store.wearItems([bytes], { source });
      if (!hair) chosenItem.value = r.ids[0];
      showPanel(hair ? 'hair' : 'clothes');
      return { ok: true, name: (hair ? ch.hair?.name : ch.clothes.find((c) => c.id === r.ids[0])?.name) || '' };
    }
    const r: any = await clothes.wearHost(of);
    showPanel('clothes');
    return { ok: true, name: ch.clothes.find((c) => c.id === r.id)?.name || '' };
  } catch (e: any) { return { ok: false, message: e?.message || String(e) }; }
}
// ---- the modules that make clothes ---------------------------------------------------------------------------------
// A module of the shell with an `edits` row makes garments, and what it makes holds what it needs to open them again (an
// extension of the item, `edits.holds`). The Clothes panel's Edit sends it every garment of its making that is worn, so
// that they are seen over each other there, with the one to edit; its Done brings them back (wearOutfitItems, above).
const makers = (shell?.modules || []).filter((m) => m.edits).map((m) => ({ id: m.id, title: m.title, icon: m.icon, ...m.edits! }));
async function editItem(id: string) {
  if ((madeIn.value as any)[id]?.opens) { if (placing.value) endPlace(); return clothes.editModel(id); }
  const all = await store.clothesAsItems(), it = all.find((c: any) => c.id === id);
  const m = it && makers.find((x) => it.holds.includes(x.holds));
  if (!m) throw new Error('This item can’t be edited: it doesn’t hold what it was made from');
  if (!it.worn) throw new Error('Put it on first, then edit it');
  if (placing.value) endPlace();
  const h = await shell!.handle!(m.id);
  if (!h?.editFromAvatar) throw new Error(`The ${m.title} isn’t ready. Try again.`);
  const items = all.filter((c: any) => c.worn && c.holds.includes(m.holds)).map((c: any) => ({ id: c.id, bytes: store.itemBytes(c.id) }));
  // (the rest of what she wears is shown in gray there)
  const r = await h.editFromAvatar({ id, items, rest: (o: { body?: Record<string, number> } = {}) => store.restShapes({ ...o, without: items.map((x: any) => x.id) }) });
  if (r?.cancelled) return false;
  if (!r?.ok) throw new Error(r?.message || `The ${m.title} couldn’t open it.`);
  shell!.open!(m.id);
  return true;
}
/** The revision each of the closet's clothes is at: what a module writes over one has to be above it. */
async function itemRevisions() { await ready; return Object.fromEntries((await store.clothesAsItems()).map((c: any) => [c.id, c.revision])); }
// the Clothes panel's Wear the Item Designer's Outfit: asks the Item Designer for its items (it may ask for the author)
async function outfitFromDesigner() {
  const h = await shell?.handle?.('item');
  if (!h?.itemsForAvatar) throw new Error('the Item Designer isn\'t ready');
  const r = await h.itemsForAvatar({ above: await itemRevisions() });
  if (r.needsAuthor) { shell?.open?.('item'); h.askAuthor?.(); return false; }
  if (!r.ok) throw new Error(r.message);
  const w = await store.wearItems(r.items, { source: 'the Item Designer', drop: r.drop || [], replace: 'new', label: 'Wear the Item Designer\'s outfit' });
  h.worn?.(w.ids);
  return w;
}
// ---- the wardrobe (wardrobe/catalog.js, WardrobeShelf.vue) ---------------------------------------------------------
// The clothes on cards beside the stage: ready-made ones, the person's own from the Library and this character's closet, and
// outfits (wardrobe/clothes.js). The lists are read when the Clothes panel is first shown; the Library again whenever
// somebody comes back to it, since a project may have been saved meanwhile.
const clothesBusy = ref('');
const clothesPictures = createPictures({ figure: figureInWorker, busy: () => !!clothesBusy.value || !!ch.busy });
const clothes = createClothes({ store, modules: shell?.modules as any || [], makers, host: () => host, author: () => { try { return localStorage.getItem('vrmxa-hair-editor:author'); } catch { return null; } }, pictures: clothesPictures });
const { madeIn, ofCard, own: ownClothes, wornCards, outfits: allTheOutfits, chosen: chosenItem, making, wardrobe, choices: garmentChoices, changing: garmentChanging } = clothes;
const closetPictures = closetThumbs(() => ch.clothes, store.closetPicture);
async function clothesSeen() { if (panel.value === 'clothes' && inFront()) await clothes.open(); }
const onWindowFocus = () => { void clothesSeen(); void eyesSeen(); };
window.addEventListener('focus', onWindowFocus);
onBeforeUnmount(() => window.removeEventListener('focus', onWindowFocus));
async function clothesStep(busy: string, run: () => Promise<any>) {
  ch.error = '';
  clothesBusy.value = busy;
  try { return await run(); } catch (e) { return failed(e); } finally { clothesBusy.value = ''; }
}
// placing a worn item on Spec (clothes/place.js; vrmxa-studio's importer gizmo): Move, Turn and Size on the stage, and
// Shape (a lattice's points), or nudged by numbers. Each drag's end, or nudge, is written into the item as its next
// revision (one undo step) and the model loads again in place; the gizmo stays on the item until Done or Esc.
type Placing = { id: string; name: string; mode: string; eachSide: boolean; pair: boolean; grid: number[]; picked: number[] | null; revision: number; lift: number | null };
const placing = ref<Placing | null>(null);
async function startPlace(id: string, mode = 'translate', o: { eachSide?: boolean; grid?: number[] } = {}) {
  const s = stage.value;
  if (!s) return false;
  const p = placing.value;
  if (p?.id === id && s.placing) {
    if (o.eachSide !== undefined && o.eachSide !== p.eachSide) { s.syncPlace({ eachSide: o.eachSide }); p.eachSide = o.eachSide; }
    if (o.grid) { s.syncPlace({ grid: o.grid }); p.grid = o.grid; }
    s.setPlaceMode(mode);
    placing.value = { ...p, mode, picked: mode === 'shape' ? p.picked : null };
    return true;
  }
  const info = await store.placeInfoOf(id);
  const eachSide = o.eachSide ?? info.pair;
  const grid = o.grid || [3, 3, 3];
  const ok = s.startPlace({
    item: id, info, mode, eachSide, grid,
    onCommit: (change: any) => { if (placing.value) placeChange(placing.value.id, change, { eachSide: placing.value.eachSide }); },
    onPick: (at: number[]) => { if (placing.value) placing.value = { ...placing.value, picked: at }; },
    onEnd: () => { placing.value = null; },
  });
  if (ok) placing.value = { id, name: info.name, mode, eachSide, pair: info.pair, grid, picked: null, revision: info.revision, lift: info.lift, placed: info.recipe ? info.recipe.placed : null };
  else ch.error = `${info.name} can't be placed on the stage: its meshes weren't found.`;
  return ok;
}
async function placeChange(id: string, change: any, o: { eachSide?: boolean; label?: string } = {}) {
  ch.error = '';
  quietLoad = true;
  try {
    const r = await store.changeItemPlace(id, change, o);
    if (!r.changed) { quietLoad = false; stage.value?.previewPlace(null); }
    if (placing.value?.id === id) {
      placing.value = { ...placing.value, revision: r.revision, lift: r.lift, placed: r.info?.recipe ? r.info.recipe.placed : null };
      stage.value?.syncPlace({ info: r.info });
    }
    return r;
  } catch (e) {
    quietLoad = false;
    stage.value?.previewPlace(null);
    failed(e);
    return null;
  }
}
function endPlace() { stage.value?.endPlace(); }
function placeEachSide(on: boolean) {
  const p = placing.value;
  if (!p) return;
  placing.value = { ...p, eachSide: on };
  stage.value?.syncPlace({ eachSide: on });
}
function exportItem(id: string, { download = true } = {}) {
  const e = ch.clothes.find((c: any) => c.id === id);
  if (!e) throw new Error('that item is not in the closet');
  const bytes = store.itemBytes(id);
  const fileName = `${e.name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'item'}.vrmxw`;
  if (download) void Promise.resolve(handOver(bytes, fileName)).then((r: any) => { if (r?.failed) failed(new Error(`The item wasn't exported: ${r.failed}`)); });
  return { bytes, fileName };
}
// the item placed changed elsewhere (undo, redo): the gizmo goes where it is now; taken off, the placing ends
watch(() => { const p = placing.value; const c = p ? ch.clothes.find((x: any) => x.id === p.id) : null; return p ? `${c?.worn}:${c?.model}` : ''; }, async (key, was) => {
  const p = placing.value;
  if (!p || key === was) return;
  const c = ch.clothes.find((x: any) => x.id === p.id);
  if (!c?.worn) { endPlace(); return; }
  try {
    const info = await store.placeInfoOf(p.id);
    if (placing.value?.id !== p.id) return;
    placing.value = { ...placing.value, revision: info.revision, lift: info.lift, placed: info.recipe ? info.recipe.placed : null };
    stage.value?.syncPlace({ info });
  } catch { endPlace(); }
});
const clothesAct = {
  choose: (id: string) => { chosenItem.value = id; },
  wear: (key: string) => { const of = cutOf(wardrobe.value?.cards || [], key); return clothesStep(of?.cut.module ? `Sewing: ${of.card.name}…` : `Making: ${of?.card.name || key}…`, () => clothes.wearCut(key)); },
  wearOwn: (key: string) => { const g = ownClothes.value.list.find((x: any) => x.key === key); return clothesStep(g?.item ? 'Putting it on…' : `Making: ${g?.name || 'it'}…`, () => clothes.wearOwn(key)); },
  wearOutfit: (key: string) => clothesStep('Putting the outfit on…', () => clothes.wearOutfit(key)),
  removeOwn: (id: string) => clothesStep('Removing it…', () => store.removeSpare(id)),
  seen: (list: any[]) => clothes.seen(list),
  edit: (id: string) => clothesStep('Opening it…', () => editItem(id)),
  // (one asked for while another is being made waits its turn; the last one ends the wait)
  change: async (id: string, set: any) => {
    const name = ch.clothes.find((c: any) => c.id === id)?.name || 'it';
    ch.error = '';
    clothesBusy.value = `Changing: ${name}…`;
    try { return await clothes.changeGarment(id, set); } catch (e) { return failed(e); } finally { if (!garmentChanging.value) clothesBusy.value = ''; }
  },
  make: (module: string) => shell?.open?.(module),
  place: (id: string | null, mode = 'translate') => (id ? startPlace(id, mode) : endPlace()),
  placeEachSide,
  nudge: (change: any) => { const p = placing.value; return p ? clothesStep('Placing it…', () => placeChange(p.id, change, { eachSide: p.eachSide })) : null; },
  exportItem: (id: string) => { try { ch.error = ''; return exportItem(id); } catch (e) { return failed(e); } },
  clearPlace: (id: string) => clothesStep('Clearing the placement…', () => store.clearItemPlace(id)),
  wearFile: (bytes: Uint8Array, name: string) => clothesStep(`Putting on ${name}…`, async () => { const r = await store.wearItems([bytes], { source: name }); chosenItem.value = r.ids[0]; return r; }),
  takeOff: (id: string) => clothesStep('Taking it off…', () => store.takeOffItem(id)),
  saveOutfit: (name: string, over: string | null = null) => clothesStep('Saving the outfit…', () => store.saveOutfit(name, { over })),
  renameOutfit: (id: string, name: string) => clothesStep('Renaming the outfit…', () => store.renameOutfit(id, name)),
  deleteOutfit: (id: string) => clothesStep('Deleting the outfit…', () => store.deleteOutfit(id)),
};
async function wearPreset(id: string) {
  const p = HAIR_PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`no hair preset "${id}"`);
  return store.wearHair(await readHairPreset(id), { source: 'the presets' });
}
// the hair's colour (plan §5: one colour for the whole hair). The worn hair's colour is read when the hair changes; a
// pick tints the stage at once, and when the picking rests the hair is made again in that colour (a new item, one undo
// step, hair/recolour.js), loaded quietly in place of the tinted one. Picks made meanwhile wait for it and the last goes.
const colours = new Map<string, string | null>();
const hairColour = ref<string | null>(null); // the worn hair's own colour
const pickedColour = ref<string | null>(null); // a colour chosen and not made yet
let shownHairId: string | null = null; // the hair in the model on the stage
let quietLoad = false;
async function colourOf(id: string | null) {
  if (!id) return null;
  if (!colours.has(id)) colours.set(id, await store.hairColour(id).catch(() => null));
  return colours.get(id) ?? null;
}
watch(() => ch.hair?.id, async (id) => {
  const c = await colourOf(id || null);
  if ((ch.hair?.id || null) === (id || null)) hairColour.value = c;
}, { immediate: true });
// the new hair's picture, drawn by the hair designer's stage as its own exports' are (inside the studio's shell)
async function hairPicture(glb: Uint8Array) {
  if (!shell?.handle) return null;
  const h = await shell.handle('hair');
  return (await h?.thumbnail?.(glb)) || null;
}
async function recolourNow(hex: string) {
  quietLoad = true;
  try {
    const r = await store.recolourHair(hex, { thumbnail: hairPicture });
    if (!r?.changed) quietLoad = false;
    if (r?.id) colours.set(r.id, hex.toLowerCase());
    return r;
  } catch (e) { quietLoad = false; throw e; }
}
const RECOLOURING = 'Changing the hair colour…';
let colourTimer = 0;
let pendingColour: string | null = null;
let recolouring = false;
async function pickColour(hex: string) {
  pickedColour.value = hex;
  const from = await colourOf(shownHairId);
  if (from && pickedColour.value === hex) stage.value?.tintHair(from, hex);
  clearTimeout(colourTimer);
  colourTimer = window.setTimeout(() => recolourSoon(hex), 700);
}
async function recolourSoon(hex: string) {
  pendingColour = hex;
  if (recolouring) return;
  recolouring = true;
  try {
    while (pendingColour) {
      const next = pendingColour;
      pendingColour = null;
      if (next.toLowerCase() === hairColour.value?.toLowerCase() && !ch.hair?.recolourOf) continue;
      await hairStep(RECOLOURING, () => recolourNow(next));
    }
  } finally {
    recolouring = false;
    pickedColour.value = null;
  }
}
// the hair the worn one was recoloured from, worn again (one undo step)
async function resetColour() {
  clearTimeout(colourTimer);
  pendingColour = null;
  pickedColour.value = null;
  stage.value?.tintHair();
  const base = ch.hair?.recolourOf;
  if (!base || !ch.hairs.some((h: any) => h.id === base)) return false;
  quietLoad = true;
  const r = await hairStep('Putting the hair\'s own colour back…', () => store.wearClosetHair(base, { carryFit: true }));
  if (!r) quietLoad = false;
  return r;
}
// the hair's fit (plan §5): the gizmo on the stage (Move, Size, Turn) and the panel's sliders over the worn hair's
// `fitting.adjust`. A drag or a slider shows live (the stage's applyFitting, the accessories taking its moves); its end
// is one undo step (store.setHairFit). Esc ends the fit.
const fitMode = ref<string | null>(null);
const showFit = (adjust: Record<string, number> | null) => stage.value?.applyFitting(store.adjustsWithHairFit(adjust));
async function commitFit(adjust: Record<string, number> | null, label = 'Hair fit') {
  try { ch.error = ''; await store.setHairFit(adjust && Object.keys(adjust).length ? adjust : null, { label }); } catch (e) { failed(e); showFit(ch.hair?.adjust || null); }
}
function startFit(mode: string) {
  const s = stage.value;
  if (!s || !ch.hair) return false;
  if (fitMode.value) { s.setFitMode(mode); fitMode.value = mode; return true; }
  const ok = s.startFit({
    item: ch.hair.id, adjust: ch.hair.adjust || {}, mode,
    onChange: (a: Record<string, number>) => showFit(a),
    onCommit: (a: Record<string, number>) => commitFit(a, fitMode.value === 'rotate' ? 'Hair fit: turn' : fitMode.value === 'scale' ? 'Hair fit: size' : 'Hair fit: move'),
    onEnd: () => { fitMode.value = null; },
  });
  if (ok) fitMode.value = mode;
  else ch.error = 'The hair can\'t be fitted on the stage: its head or its marks weren\'t found.';
  return ok;
}
function endFit() { stage.value?.endFit(); }
// the fit changed (a commit, undo, redo): the stage shows it, and the gizmo goes with it
watch(() => JSON.stringify(ch.hair?.adjust || null), () => {
  stage.value?.applyFitting(store.shownAdjusts());
  stage.value?.syncFit(ch.hair?.adjust || {});
});
watch(() => ch.hair?.id, (id) => { if (fitMode.value && stage.value?.fitting?.item !== id) endFit(); });
function fitDraft(key: string, value: number) {
  const a = { ...(ch.hair?.adjust || {}), [key]: value };
  return a;
}
// the clearance check (plan §5, decision 10): while the Hair panel is open, the worn hair is measured against the head
// after each fit, hair or edit change (store.hairClearance), and the panel offers Push It Out (one undo step) and Show
// Where (marks on the stage) when some of it is inside
const clearance = ref<{ inside: number; deepest: number } | null>(null);
const showingWhere = ref(false);
let clearanceTimer: ReturnType<typeof setTimeout> | undefined;
let clearanceRun = 0;
let clearancePoints: Float32Array | null = null;
function hideWhere() { showingWhere.value = false; stage.value?.showMarks(null); }
async function checkClearance() {
  const run = ++clearanceRun;
  if (panel.value !== 'hair' || !ch.open || !ch.hair) { clearance.value = null; clearancePoints = null; hideWhere(); return; }
  try {
    const r = await store.hairClearance();
    if (run !== clearanceRun) return;
    clearance.value = r ? { inside: r.inside, deepest: r.deepest } : null;
    clearancePoints = r?.inside ? r.points : null;
    if (showingWhere.value) { if (clearancePoints) stage.value?.showMarks(clearancePoints); else hideWhere(); }
  } catch {
    if (run === clearanceRun) { clearance.value = null; clearancePoints = null; }
  }
}
function checkClearanceSoon() { clearTimeout(clearanceTimer); clearanceTimer = setTimeout(checkClearance, 400); }
const PUSHED: Record<string, string> = { move: 'moved out', size: 'made a little larger', loose: 'loosened', ease: 'with less of its fit', turn: 'with less of its turn' };
async function pushOut() {
  const r = await store.pushHairOut();
  if (!r) return false;
  const mm = (v: number) => `${(v * 1000).toFixed(1)} mm`;
  ch.notice = r.cleared && r.changed ? `The hair is out of the head: ${PUSHED[r.lever as string] || 'fitted again'}.`
    : r.changed ? `Most of the hair is out (${PUSHED[r.lever as string] || 'fitted again'}); ${r.after.inside} points are still inside, up to ${mm(r.after.deepest)}. Show Where marks them.`
      : `No change to the fit brings it out: ${r.before.inside} points stay inside, up to ${mm(r.before.deepest)}. Show Where marks them; the hair designer can move them.`;
  checkClearanceSoon();
  return r.changed;
}
function showWhere() {
  if (showingWhere.value || !clearancePoints) return hideWhere();
  showingWhere.value = !!stage.value?.showMarks(clearancePoints);
  return showingWhere.value;
}
const hairAct = {
  colour: (hex: string) => pickColour(hex),
  pushOut: () => hairStep('Pushing the hair out of the head…', pushOut),
  showWhere: () => showWhere(),
  fit: (mode: string | null) => (mode ? startFit(mode) : endFit()),
  fitPreview: (key: string, value: number) => { const a = fitDraft(key, value); showFit(a); stage.value?.syncFit(a); },
  fitCommit: (key: string, value: number, label: string) => commitFit(fitDraft(key, value), `Hair fit: ${label}`),
  fitReset: () => commitFit(null, 'Hair fit: reset'),
  resetColour: () => resetColour(),
  preset: (id: string) => hairStep('Putting on the hair…', () => wearPreset(id)),
  fromDesigner: () => hairStep('Bringing the hair designer\'s hair…', fromDesigner),
  editInDesigner: () => hairStep('Opening the hair in the hair designer…', editInDesigner),
  wearFile: (bytes: Uint8Array, name: string) => hairStep(`Putting on ${name}…`, () => store.wearHair(bytes, { source: name })),
  wearCloset: (id: string) => hairStep('Changing the hair…', () => store.wearClosetHair(id)),
  takeOff: () => hairStep('Taking the hair off…', () => store.takeOffHair()),
};
function undo() { return atWork.value ? null : store.undo(); }
function redo() { return atWork.value ? null : store.redo(); }
/** Put a panel's own edits back to Spec's (never another panel's). */
function resetPanel(id: string) {
  const p = LOOK_PANELS.find((x) => x.id === id);
  if (!p) return false;
  // the eyes: Spec's own on both, and the iris size, as one step
  if (id === 'eyes') {
    const also = panelPaths('eyes').map((path: string) => [path, null] as [string, any]);
    return store.setEyePreset('both', null, { also, label: 'Reset eyes to Spec' }).catch(failed);
  }
  return setEdits(panelPaths(id, ch.morphs).map((path: string) => [path, null] as [string, any]), `Reset ${p.name.toLowerCase()} to Spec`);
}
// ---- for an AI agent, through whoever shows the page (docs/AGENTS.md) ----------------------------------------------
const { agent, atWork, turn } = useAgent({
  store, clothes, stage, ready, show: showAll, showMood, eyesOf: (eyes) => stateEyes(store.eyesDoc(), eyes, baseTargets),
  now: () => ({ unsaved: !!unsaved(), busy: ch.busy || clothesBusy.value || hairBusy.value || eyeBusy.value, at: placing.value ? `placing ${placing.value.name} on her` : fitMode.value ? 'fitting the hair' : null }),
  begin: async ({ name, body }) => { await store.newCharacter({ name, body }); await showCharacter(); }, openFile: openBytes, sent: sentOn.all,
  // whether there is a file of her as well isn't known here, so she counts as not saved
  openSent: async (id) => { const b = await sentOn.fileOf(id); if (!b) return { ok: false, error: 'her copy isn’t there any more' }; const r = await openBytes(b, `${(await sentOn.all()).find((p: any) => p.id === id)?.name ?? 'Untitled'}.vrmxa`); if (r.ok) ch.dirty = true; return r; },
  designs: async () => { if (host.eyes) designs.value = hostDesigns(await host.eyes()); return [...designs.value.map((d) => ({ id: d.id, name: d.name, own: true })), ...(store.presets?.list || []).map((d: any) => ({ id: d.id, name: d.name, own: false }))]; }, readDesign,
  bringEyes: async (eyes) => { const id = await bringEyes(eyes); if (ui.editFor) setEditFor(''); return id; },
  hairs: () => [...ch.hairs.map((h: any) => ({ closet: h.id, name: h.name })), ...HAIR_PRESETS.filter((x) => !ch.hairs.some((h: any) => h.id === x.item)).map((x) => ({ id: x.id, name: x.name }))], wearPreset, recolor: recolourNow, resetPanel,
});
const canEdit = computed(() => ch.open && !ch.refusal && !ch.busy);
const panelEdited = (id: string) => {
  if (id === 'eyes' && ch.eyes.kind !== 'spec' && !ch.eyesLock) return true;
  const paths = panelPaths(id, ch.morphs);
  return paths.some((path: string) => (path === 'face.headShape' ? (ch.edits as any)?.face?.headShape !== 'spec' : lookTable.valueOf(ch.edits, path, undefined) !== undefined));
};

// ---- the rail's panels ---------------------------------------------------------------------------------------------
const PANELS = [...LOOK_PANELS,
  { id: 'clothes', name: 'Clothes', icon: 'shirt', view: 'front', title: 'Clothes: what is worn besides the hair, each to edit or take off, and new ones' },
  { id: 'states', name: 'States', icon: 'smile', view: 'face', title: 'States: the seven expression states, each shown on the stage and set for this character' },
  { id: 'character', name: 'Character', icon: 'id-card', view: null, title: 'Character: the file, its name and what it holds' }];
const panel = ref('body');
watch(() => [panel.value, shell?.active?.value], () => { void clothesSeen(); void eyesSeen(); });
// the placing ends with the Clothes panel
watch(panel, (p) => { if (p !== 'clothes' && placing.value) endPlace(); });
watch(() => [panel.value, shell?.active?.value], () => { void readDesignerIcon(); }, { immediate: true });
// the fit is the Hair panel's: another panel ends it
watch(() => panel.value, (id) => { if (id !== 'hair') endFit(); });
watch(() => [panel.value, ch.open, ch.hair?.id, ch.hair?.model, JSON.stringify(ch.hair?.adjust || null), ch.edits], checkClearanceSoon);
// a model loaded again drops its marks with it
watch(() => ch.shownKey, () => { showingWhere.value = false; });
const panelName = computed(() => PANELS.find((p) => p.id === panel.value)?.name || '');
/** Show a panel; each look panel opens with its own view, which holds until another panel is picked (DESIGN §3). */
function showPanel(id: string) {
  const p = PANELS.find((x) => x.id === id);
  if (!p) return false;
  panel.value = id;
  if (p.view) setView(p.view);
  // the States panel shows the state it edits
  if (id === 'states' && !shownStateName.value) setExpression(stateValue(ui.statePick));
  else if (id === 'states' && shownStateName.value) ui.statePick = shownStateName.value;
  return true;
}
// The selector's Avatar and Clothes are both this module (src/places.js): Clothes is its Clothes panel, Avatar any other,
// the one last open.
let otherPanel = panel.value;
watch(panel, (p) => { if (p !== 'clothes') otherPanel = p; });
const place = () => (panel.value === 'clothes' ? 'clothes' : 'avatar');
function showPlace(id: string) { if (id !== place()) showPanel(id === 'clothes' ? 'clothes' : otherPanel); }
const undoLabel = computed(() => ch.history.undo[ch.history.undo.length - 1] || '');
const redoLabel = computed(() => ch.history.redo[ch.history.redo.length - 1] || '');

// ---- to other places of the studio (docs/AGENTS.md, "What others hand to it"): the character as Save would write it, to a module that takes one
const takers = (shell?.modules ?? []).filter((m: any) => m.id !== MODULE_ID && m.takes?.includes('character')).map((m: any) => ({ ...m, use: m.use ?? `Use in ${m.title}` }));
/** The character for another module. Nothing of the character changes, and it needn't be saved. */
async function personFile() {
  if (!store.settled()) await new Promise((done) => setTimeout(done, 1200));   // a slider that is still moving
  const { mark } = store.marking()!, f = await store.fileNow();
  return { id: f.id, mark, name: f.fileName, bytes: f.bytes, picture: f.picture ? new Blob([f.picture], { type: 'image/png' }) : null };
}
async function useIn(m: any) {
  if (!ch.open || ch.busy) return; ch.error = ''; ch.busy = `Sending ${ch.name} to ${m.title}…`;
  try {
    const f = await personFile(), to = await shell!.handle!(m.id), r = to?.take ? await to.take({ kind: 'character', ...f }) : { ok: false, message: `${m.title} couldn’t be opened.` };
    if (!r?.ok) throw new Error(r?.message || `${m.title} didn’t take the character.`); shell!.open!(m.id);
  } catch (e: any) { ch.error = e?.message || String(e); showPanel('character'); } finally { ch.busy = ''; }   // that panel says it
}

const menus = computed(() => [
  { id: 'avFile', label: 'File', items: [
    { id: 'av-new', label: 'New Character', action: newCharacter },
    { id: 'av-open', label: 'Open…', key: '⌘O', action: chooseFile },
    { sep: true },
    { id: 'av-save', label: 'Save', key: '⌘S', action: save, disabled: !ch.open || !!ch.busy },
    { sep: true },
    { id: 'av-export-vrm', label: 'Export VRM…', key: '⇧⌘E', action: exportVrm, disabled: !ch.open || !!ch.busy },
    ...(takers.length ? [{ sep: true }, ...takers.map((m: any) => ({ id: `av-use-${m.id}`, label: m.use, action: () => useIn(m), disabled: !ch.open || !!ch.busy }))] : []),
  ] },
  { id: 'avEdit', label: 'Edit', items: [
    { id: 'av-undo', label: undoLabel.value ? `Undo ${undoLabel.value}` : 'Undo', key: '⌘Z', action: undo, disabled: !undoLabel.value || atWork.value },
    { id: 'av-redo', label: redoLabel.value ? `Redo ${redoLabel.value}` : 'Redo', key: '⇧⌘Z', action: redo, disabled: !redoLabel.value || atWork.value },
    { sep: true },
    ...LOOK_PANELS.map((p) => ({ id: `av-reset-${p.id}`, label: `Reset ${p.name} to Spec`, action: () => resetPanel(p.id), disabled: !canEdit.value || !panelEdited(p.id) })),
  ] },
  { id: 'avView', label: 'View', items: [
    ...VIEWS.map((v, i) => ({ id: `av-view-${v}`, label: VIEW_NAMES[v as keyof typeof VIEW_NAMES], key: String(i + 1), checked: ui.view === v, action: () => setView(v) })),
    { sep: true },
    { id: 'av-reframe', label: 'Reset the View', action: () => stage.value?.reframe() },
    { id: 'av-appear', label: 'Play the Appear Animation', action: () => stage.value?.appear() },
  ] },
]);

// a host with a menu bar of its own shows them there (docs/avatar/HOST.md), and says so with the part `avatar-top`: the top row is left out then
const menuData = computed(() => menus.value.map((m) => ({ id: m.id, label: m.label, items: m.items.map((it: any) => (it.sep ? { sep: true } : { id: it.id, label: it.label, key: it.key ?? null, disabled: !!it.disabled, checked: it.checked ?? null })) })));
function runMenu(id: string) { for (const m of menus.value) for (const it of m.items as any[]) if (it.id === id) { if (!it.disabled) it.action(); return !it.disabled; } return false; }
const topHosted = computed(() => (shell?.hosted?.value ?? []).includes('avatar-top'));

// ---- the dock ------------------------------------------------------------------------------------------------------
const DOCK_KEY = 'vrmx-avatar-dock';
const dock = ref(Math.min(480, Math.max(240, Number(localStorage.getItem(DOCK_KEY)) || 300)));
function dragEdge(e: PointerEvent) {
  const x0 = e.clientX, w0 = dock.value;
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  const move = (m: PointerEvent) => { dock.value = Math.min(480, Math.max(240, w0 - (m.clientX - x0))); };
  const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); localStorage.setItem(DOCK_KEY, String(dock.value)); };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
}

const kb = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} KB`);
const savedState = computed(() => {
  if (!ch.open) return '';
  if (ch.busy) return ch.busy;
  if (ch.dirty) return ch.revision === 0 ? 'Not saved yet' : 'Changed since saved';
  return `Saved · revision ${ch.revision}`;
});
const findings = computed(() => ch.lastSave?.problems || []);
const editsText = computed(() => {
  const e = editsSummary(ch.edits);
  const parts = [];
  if (e.face) parts.push(`face (${e.face})`);
  if (e.body) parts.push(`body (${e.body})`);
  if (e.hair) parts.push('drawn hair');
  return parts.join(', ') || 'none: as Spec';
});
const backendName = computed(() => ({ webgpu: 'WebGPU', webgl: 'WebGL', 'webgl-fallback': 'WebGL (fallback)' } as Record<string, string>)[ui.backend] || ui.backend);

// ---- keys ----------------------------------------------------------------------------------------------------------
function onKey(e: KeyboardEvent) {
  if (!inFront() || e.defaultPrevented) return;
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  if (mod && !e.shiftKey && !e.altKey && k === 's') { e.preventDefault(); save(); return; }
  if (mod && !e.shiftKey && !e.altKey && k === 'o') { e.preventDefault(); chooseFile(); return; }
  if (mod && e.shiftKey && !e.altKey && k === 'e') { e.preventDefault(); exportVrm(); return; }
  // a text field keeps its own undo; a slider's or a colour's does not have one
  const typing = (e.target as HTMLElement)?.closest?.('textarea, select, input:not([type=range]):not([type=color]):not([type=checkbox]):not([type=radio])');
  if (mod && !e.altKey && k === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (mod && !e.shiftKey && !e.altKey && k === 'y' && !typing) { e.preventDefault(); redo(); return; }
  if (e.key === 'Escape' && fitMode.value) { e.preventDefault(); endFit(); return; }
  if (e.key === 'Escape' && placing.value) { e.preventDefault(); endPlace(); return; }
  if (mod || e.altKey || (e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
  const n = ['1', '2', '3'].indexOf(e.key);
  if (n >= 0) { e.preventDefault(); setView(VIEWS[n]); }
}

// what a host shows and asks about: the character's name, and whether closing would lose work
const hostState = computed(() => ({ module: MODULE_ID, name: ch.name, fileName: ch.fileName, unsaved: !!unsaved(), busy: ch.busy || null }));
/** Save for a host that asks (closing the app): what became of it, in plain values (the bytes stay here). */
async function saveForHost() {
  const r: any = await save();
  if (!r) return { failed: ch.error || (ch.busy ? `the editor is busy: ${ch.busy}` : 'no character is open') };
  return r.cancelled ? { cancelled: true } : { saved: true, name: r.fileName };
}
function onHostMenus(fn: (m: any) => void) { return watch(() => JSON.stringify(menuData.value), (text) => fn(JSON.parse(text)), { flush: 'post' }); }
function onHostState(fn: (s: any) => void) { return watch(() => JSON.stringify(hostState.value), (text) => fn(JSON.parse(text)), { flush: 'sync' }); }

onMounted(() => {
  installHandle({
    host: { state: () => hostState.value, onState: onHostState, menus: () => JSON.parse(JSON.stringify(menuData.value)), onMenus: onHostMenus, runMenu, save: saveForHost, refresh: onWindowFocus, setHost, parts: () => Object.keys(host).filter((k) => (host as any)[k]) },
    store,
    look: lookTable,
    panel: () => panel.value,
    ready,
    stage: () => stage.value,
    commands: {
      newCharacter: async (o: { name?: string } = {}) => { await ready; const r = await store.newCharacter(o); await showCharacter(); return r; },
      open: (bytes: Uint8Array, name = 'character.vrmxa') => openBytes(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), name),
      save: async (o: { download?: boolean } = {}) => { await ready; return store.saveCharacter(o); },
      exportVrm: async (o: { download?: boolean; forSharing?: boolean } = {}) => { await ready; return store.exportVrm(o); },
      measure: async () => { await ready; return store.measureNow(); },
      vrmLoads: async (bytes: Uint8Array) => (await import('./checks/plainVrm.js')).vrmLoads(bytes),
      thumbnail: async () => { await ready; return stage.value?.thumbnail({ size: 512 }) ?? null; },
      setView, setExpression,
      setEdit: async (path: string, value: any, o?: { label?: string; coalesce?: string | false }) => { await ready; return store.setEdit(path, value, o); },
      setEdits: async (changes: [string, any][], label?: string) => { await ready; return store.setEdits(changes, label); },
      undo: async () => { await ready; return store.undo(); },
      redo: async () => { await ready; return store.redo(); },
      bodyPreset: async (id: string) => {
        await ready;
        const p = lookTable.BODY_PRESETS.find((x) => x.id === id);
        if (!p) throw new Error(`no starting figure "${id}"; known: ${lookTable.BODY_PRESETS.map((x) => x.id).join(', ')}`);
        return store.setEdits(lookTable.presetChanges(p), `Body: ${p.name}`);
      },
      resetPanel: async (id: string) => { await ready; return resetPanel(id); },
      rename: async (name: string) => { await ready; return store.rename(name); },
      eyePreset: async (side: string, id: string | null) => { await ready; return store.setEyePreset(side, id); },
      eyeSettings: async (side: string, changes: Record<string, any>) => { await ready; return store.setEyeSettings(side, changes); },
      wearHair: async (bytes: Uint8Array, source: string | null = null) => { await ready; return store.wearHair(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), { source }); },
      wearClosetHair: async (id: string) => { await ready; return store.wearClosetHair(id); },
      hairPreset: async (id: string) => { await ready; return wearPreset(id); },
      hairFromDesigner: async () => { await ready; return fromDesigner(); },
      editHairInDesigner: async () => { await ready; return editInDesigner(); },
      takeOffHair: async () => { await ready; return store.takeOffHair(); },
      wearItems: async (items: Uint8Array[], o: { source?: string | null; drop?: string[] } = {}) => { await ready; return store.wearItems(items.map((b) => (b instanceof Uint8Array ? b : new Uint8Array(b))), o); },
      takeOffItem: async (id: string) => { await ready; return store.takeOffItem(id); },
      placeInfo: async (id: string) => { await ready; return store.placeInfoOf(id); },
      placeItem: async (id: string, place: any, o: { eachSide?: boolean; label?: string } = {}) => { await ready; return placeChange(id, { place }, o); },
      shapeItem: async (id: string, shape: any, o: { eachSide?: boolean; label?: string } = {}) => { await ready; return placeChange(id, { shape }, o); },
      clearPlace: async (id: string) => { await ready; return store.clearItemPlace(id); },
      startPlace: async (id: string, mode = 'translate', o: { eachSide?: boolean; grid?: number[] } = {}) => { await ready; return startPlace(id, mode, o); },
      pickPlacePoint: (at: number[] | null) => { const ok = stage.value?.pickPlacePoint(at) || false; if (placing.value) placing.value = { ...placing.value, picked: ok ? at : null }; return ok; },
      endPlace: () => endPlace(),
      itemFile: async (id: string) => { await ready; return store.itemBytes(id); },
      exportItem: async (id: string, o: { download?: boolean } = {}) => { await ready; return exportItem(id, o); },
      putOnItem: async (id: string) => { await ready; return store.putOnItem(id); },
      saveOutfit: async (name: string, o: { over?: string | null } = {}) => { await ready; return store.saveOutfit(name, o); },
      applyOutfit: async (id: string) => { await ready; return store.applyOutfit(id); },
      renameOutfit: async (id: string, name: string) => { await ready; return store.renameOutfit(id, name); },
      deleteOutfit: async (id: string) => { await ready; return store.deleteOutfit(id); },
      outfitFromDesigner: async () => { await ready; return outfitFromDesigner(); },
      editItem: async (id: string) => { await ready; return editItem(id); },
      wardrobe: async () => (await clothes.open()).cards.map((c: any) => ({ id: c.id, name: c.name, place: c.place, chosen: c.chosen, cuts: c.cuts.map((k: any) => ({ key: k.key, name: k.name })), worn: wornCards.value[c.id] || null })),
      wearCut: async (key: string) => { await ready; return clothes.wearCut(key); },
      chooseGarment: (id: string) => { chosenItem.value = id; },
      garmentChoices: () => (garmentChoices.value ? JSON.parse(JSON.stringify(garmentChoices.value)) : null),
      changeGarment: async (id: string, set: any) => { await ready; const r = await clothes.changeGarment(id, set); return { changed: r.changed, ids: r.ids }; },
      ownClothes: async () => { await clothes.open(); return ownClothes.value.list.map((g: any) => ({ key: g.key, name: g.name, place: g.place, type: g.type, word: g.word, sub: g.sub, item: g.item, worn: g.worn, picture: !!clothes.pictureOf(g, closetPictures.value) })); },
      wearOwn: async (key: string) => { await ready; return clothes.wearOwn(key); },
      outfits: async () => { await clothes.open(); const plain = (o: any) => ({ key: o.key, name: o.name, sub: o.sub, names: [...o.names], worn: o.worn, changed: o.changed, picture: !!clothes.pictureOf(o) }); return { own: allTheOutfits.value.own.map(plain), ready: allTheOutfits.value.ready.map(plain) }; },
      wearOutfit: async (key: string) => { await ready; return clothes.wearOutfit(key); },
      removeSpare: async (id: string) => { await ready; return store.removeSpare(id); },
      refit: async () => { await ready; clearTimeout(refitTimer); await refit(); return ui.fitMs; },
      hairColour: async () => { await ready; return store.hairColour(); },
      recolourHair: async (hex: string) => { await ready; return recolourNow(hex); },
      setHairFit: async (adjust: Record<string, number> | null) => { await ready; return store.setHairFit(adjust); },
      startHairFit: async (mode = 'translate') => { await ready; return startFit(mode); },
      endHairFit: () => endFit(),
      hairClearance: async () => { await ready; return store.hairClearance(); },
      pushHairOut: async () => { await ready; return pushOut(); },
      showWhere: async () => { await ready; await checkClearance(); return showWhere(); },
      showPanel,
      showState: async (name: string | null, intensity?: number) => {
        await ready;
        if (Number.isFinite(intensity)) ui.intensity = Math.max(0, Math.min(1, intensity as number));
        setExpression(stateValue(name || 'default'));
        showMood();
        return moodShown.value;
      },
      editState: async (name: string, changes: Record<string, any>, o: { band?: string | null; label?: string } = {}) => { await ready; return store.editState(name, changes, o); },
      setStateDoc: async (name: string, doc: any) => { await ready; return store.setStateDoc(name, doc); },
      editFor: async (name: string | null) => { await ready; return setEditFor(name); },
      stateEyePreset: async (name: string, side: string, id: string | null, o: { band?: string | null } = {}) => { await ready; return store.setStateEyePreset(name, side, id, o); },
      stateEyeSettings: async (name: string, side: string, changes: Record<string, any>, o: { band?: string | null } = {}) => { await ready; return store.setStateEyeSettings(name, side, changes, o); },
      resetStateEyes: async (name: string, o: { band?: string | null } = {}) => { await ready; return store.resetStateEyes(name, o); },
      stateMouth: async (name: string, morphs: Record<string, number>, o: { band?: string | null } = {}) => { await ready; return store.setStateMouth(name, morphs, o); },
      resetStateMouth: async (name: string, o: { band?: string | null } = {}) => { await ready; return store.resetStateMouth(name, o); },
      blink: () => stage.value?.blink(),
      appear: (o = {}) => stage.value?.appear(o),
    },
  });
  window.addEventListener('keydown', onKey);
  takeBack = shell?.provide?.(MODULE_ID, { agent, wearHairItems, wearOutfitItems, wearHostClothes, take, person: () => store.marking(), personFile, itemRevisions, place, showPlace,
    nap: napOf(() => stage.value, () => ({ unsaved: !!unsaved(), steps: !!ch.history.undo.length || !!ch.history.redo.length, busy: !!(ch.busy || clothesBusy.value || hairBusy.value || eyeBusy.value || placing.value || fitMode.value) })) }) || null;
  startStage();
});
let takeBack: (() => void) | null = null;
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload);
  takeBack?.();
  window.removeEventListener('keydown', onKey);
  stage.value?.dispose();
});
</script>

<template>
  <div class="app hs av" :style="{ '--dock': `${dock}px` }" @dragover.prevent @drop.prevent="onDrop">
    <input ref="fileInput" type="file" aria-label="Open a character" accept=".vrmxa,application/zip" hidden @change="onFile" />
    <main :class="['hs-main', { 'av-with-shelf': panel === 'clothes', 'left-out-top': topHosted }]">
      <header v-if="!topHosted" class="hs-top">
        <MenuBar :menus="menus" />
        <div v-if="shell" class="hs-modules"><component :is="shell.switcher" /></div>
        <div v-else class="hs-title"><span>Avatar Editor</span></div>
      </header>

      <div class="hs-options" role="toolbar" aria-label="What the stage shows">
        <span class="hs-opt-title"><Icon :name="panel === 'clothes' ? 'shirt' : 'user-round'" />{{ panel === 'clothes' ? 'Clothes' : 'Avatar' }}</span>
        <div id="av-views" class="hs-seg2" role="group" aria-label="View">
          <button v-for="(v, i) in VIEWS" :id="`av-view-${v}-btn`" :key="v" type="button" :class="{ on: ui.view === v }" :title="`${VIEW_NAMES[v as keyof typeof VIEW_NAMES]} (${i + 1})`" @click="setView(v)">{{ VIEW_NAMES[v as keyof typeof VIEW_NAMES] }}</button>
        </div>
        <span class="hs-label">Edit for</span>
        <span class="hs-select" style="width: 112px"><select id="av-edit-for" :value="ui.editFor" aria-label="Edit for: the character, or an expression state" title="What the Face, Skin, Mouth and Eyes panels edit: the character, or one expression state, saved into its folder" @change="setEditFor(($event.target as HTMLSelectElement).value)"><option value="">Character</option><option v-for="n in EDIT_FOR" :key="n" :value="n">{{ STATE_NAMES[n as keyof typeof STATE_NAMES] }}</option></select><Icon name="chevron-down" class="chev" /></span>
        <span class="hs-label">Expression</span>
        <span class="hs-select" style="width: 132px"><select id="av-expression" :value="ui.expression" aria-label="Expression" :disabled="!ui.expressions.length" @change="setExpression(($event.target as HTMLSelectElement).value)"><option v-for="x in expressions" :key="x.value" :value="x.value">{{ x.label }}</option></select><Icon name="chevron-down" class="chev" /></span>
        <button id="av-blink" type="button" class="hs-btn" :disabled="!ui.expressions.includes('blink')" title="Blink once" @click="stage?.blink()"><Icon name="eye" />Blink</button>
        <button id="av-appear-btn" type="button" class="hs-btn" :disabled="!stage?.model" title="Play the appear animation again" @click="stage?.appear()"><Icon name="sparkles" />Appear</button>
        <button v-for="m in takers" :id="`av-use-${m.id}-btn`" :key="m.id" type="button" class="hs-btn" :disabled="!ch.open || !!ch.busy" :title="`This character in ${m.title}, as she is now. It needn’t be saved`" @click="useIn(m)"><Icon :name="m.icon" />{{ m.use }}</button>
      </div>

      <nav class="hs-rail" aria-label="Panels">
        <template v-for="p in PANELS" :key="p.id">
          <div v-if="p.id === 'character'" class="av-rail-sep" role="separator"></div>
          <button :id="`av-panel-${p.id}`" type="button" :class="['hs-slot', { on: panel === p.id }]" :title="p.title" :aria-label="p.name" :aria-pressed="panel === p.id" @click="showPanel(p.id)"><Icon :name="p.icon" /></button>
        </template>
      </nav>

      <WardrobeShelf v-if="panel === 'clothes'" :cards="wardrobe?.cards || null" :worn="wornCards" :own="(ownClothes.list as any)" :outfits="allTheOutfits" :failed="clothes.library.state.failed" :picture-of="(x: any) => clothes.pictureOf(x, closetPictures)" :chosen="chosenItem" :makers="makers" :making="making" :busy="clothesBusy" :disabled="!ch.open || !!ch.closetLock || !!ch.busy || !!clothesBusy" :act="clothesAct" />

      <section class="hs-stage av-stage" aria-label="Stage">
        <div ref="stageHost" class="stage-canvas"></div>
        <div class="av-view-name">{{ VIEW_NAMES[ui.view as keyof typeof VIEW_NAMES] }}</div>
        <div v-if="ui.loading" class="stage-message">{{ ui.loading }}</div>
        <div v-else-if="ui.failed" class="stage-message warn">{{ ui.failed }}</div>
      </section>

      <div class="hs-edge" role="separator" aria-orientation="vertical" aria-label="Dock width" @pointerdown="dragEdge"></div>

      <aside class="hs-dock av-dock" :aria-label="panelName">
        <div class="hs-panel hs-right">
          <div class="hs-tabs av-dock-head">
            <button type="button" class="on">{{ panelName }}</button>
            <button v-if="panel !== 'character' && panel !== 'states' && panel !== 'clothes' && !(ui.editFor && ['eyes', 'face', 'skin', 'mouth'].includes(panel))" id="av-reset-panel" type="button" class="av-reset" :disabled="!canEdit || !panelEdited(panel)" :title="`Put the ${panelName.toLowerCase()} back to Spec's (one undo step)`" @click="resetPanel(panel)"><Icon name="rotate-ccw" />Reset</button>
          </div>
          <div class="hs-panel-body">
            <p v-if="ch.refusal && panel !== 'character'" class="hs-note av-refused" role="alert">This character's edits can't be changed here: {{ ch.refusal }}</p>
            <p v-if="ui.editFor && (panel === 'body' || panel === 'hair')" class="hs-note av-state-note">{{ panel === 'body' ? 'The body' : 'The hair' }} is the character's, in every state. Edit for reaches the Face, Skin, Mouth and Eyes panels.</p>
            <BodyPanel v-if="panel === 'body'" :edits="ch.edits" :disabled="!canEdit" :act="act" :measurements="ch.measurements" :specMeasurements="ch.specMeasurements" :measuring="ch.measuring" :canMeasure="ch.open && !ch.refusal && ch.base?.known !== false" />
            <FacePanel v-else-if="panel === 'face'" :edits="ch.edits" :morphs="ch.morphs" :expressions="ui.expressions" :context="faceContext" :disabled="ui.editFor ? stateLocked : !canEdit" :act="faceAct" />
            <MouthPanel v-else-if="panel === 'mouth'" :edits="ch.edits" :morphs="ch.morphs" :mouth-shapes="ch.mouthShapes" :context="mouthContext" :disabled="ui.editFor ? stateLocked : !canEdit" :act="mouthAct" />
            <SkinPanel v-else-if="panel === 'skin'" :edits="ch.edits" :context="skinContext" :disabled="ui.editFor ? stateLocked : !canEdit" :act="skinAct" />
            <HairPanel v-else-if="panel === 'hair'" :hair="ch.hair" :hairs="ch.hairs" :lock="ch.closetLock" :picture="store.closetPicture" :busy="hairBusy" :disabled="!ch.open || !!ch.busy || !!hairBusy" :designer="designer" :designer-icon="designerIcon" :colour="pickedColour || hairColour" :recolouring="hairBusy === RECOLOURING" :fit-mode="fitMode" :clearance="clearance" :showing-where="showingWhere" :act="hairAct" />
            <ClothesPanel v-else-if="panel === 'clothes'" :clothes="ch.clothes" :outfits="allTheOutfits" :own="(ownClothes as any)" :made-in="madeIn" :makers="makers" :of-card="ofCard" :chosen="chosenItem" :choices="garmentChoices" :changing="garmentChanging" :lock="ch.closetLock" :thumbs="closetPictures" :left="ch.left" :disabled="!ch.open || !!ch.busy || !!clothesBusy" :lift="ch.lift" :fit-ms="ui.fitMs" :placing="placing" :act="clothesAct" />
            <StatesPanel v-else-if="panel === 'states'" :states="ch.states" :pick="shownStateName || ui.statePick" :intensity="ui.intensity" :band="ui.stateBand" :expressions="ui.expressions" :morphs="ch.morphs" :eye-states="eyeStates" :mouth-states="mouthStates" :shown="moodShown" :lock="ch.statesLock" :disabled="!ch.open || !!ch.busy" :act="statesAct" />
            <EyesPanel v-else-if="panel === 'eyes'" :eyes="ui.editFor ? (stateEyesView || ch.eyes) : ch.eyes" :lock="ch.eyesLock || (ui.editFor ? ch.statesLock : null)" :presets="eyePicks" :thumb="eyeThumb" :edit-design="editEyes" :edits="ch.edits" :busy="eyeBusy" :disabled="!canEdit" :context="eyesContext" :act="ui.editFor ? stateEyeAct : eyeAct" />
            <template v-else>
            <section class="hs-section">
              <h2 id="av-name" :class="{ 'sr-only': ch.open }">{{ ch.open ? ch.name : 'No character' }}</h2>
              <input v-if="ch.open" id="av-rename" class="hs-field av-rename" :value="ch.name" aria-label="Her name" title="What she is called: in her file, and as its name when it is saved first" maxlength="60" spellcheck="false" :disabled="!!ch.busy" @change="rename(($event.target as HTMLInputElement))" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()" />
              <dl class="hs-kv">
                <dt>File</dt><dd id="av-file">{{ ch.fileName || 'Not saved yet' }}</dd>
                <dt>Revision</dt><dd id="av-revision">{{ ch.revision || '—' }}</dd>
                <dt>Made on</dt><dd id="av-base">{{ ch.base ? (ch.base.known ? 'Spec' : `another base (${(ch.base.sha256 || '').slice(0, 8)}…)`) : '—' }}</dd>
                <dt>Edits</dt><dd id="av-edits">{{ editsText }}</dd>
                <dt>Sections</dt><dd>{{ ch.sections.length ? ch.sections.join(', ') : 'none' }}</dd>
                <dt>Database</dt><dd>{{ ch.database ? 'character.sqlite' : 'none' }}</dd>
              </dl>
              <div class="hs-row">
                <button id="av-new-btn" type="button" class="hs-btn grow" :disabled="!!ch.busy" @click="newCharacter"><Icon name="plus" />New</button>
                <button id="av-open-btn" type="button" class="hs-btn grow" :disabled="!!ch.busy" @click="chooseFile"><Icon name="folder-open" />Open…</button>
                <button id="av-save-btn" type="button" class="hs-btn grow primary" :disabled="!ch.open || !!ch.busy" @click="save"><Icon name="save" />Save</button>
              </div>
              <p v-if="ch.error" class="hs-note av-msg" role="alert">{{ ch.error }}</p>
              <p v-else-if="ch.notice" class="caption av-msg">{{ ch.notice }}</p>
            </section>
            <section v-if="ch.lastSave" class="hs-section">
              <h3>Last save</h3>
              <dl class="hs-kv">
                <dt>File</dt><dd>{{ ch.lastSave.fileName }}</dd>
                <dt>Size</dt><dd>{{ kb(ch.lastSave.size) }}</dd>
                <dt>Check</dt><dd id="av-check">{{ findings.length ? `${findings.length} finding${findings.length === 1 ? '' : 's'}` : 'no findings' }}</dd>
              </dl>
              <ul v-if="findings.length" class="av-findings">
                <li v-for="(p, i) in findings" :key="i" :class="p.severity"><b>{{ p.severity }}</b> {{ p.message }}</li>
              </ul>
            </section>
            </template>
          </div>
        </div>
      </aside>

      <footer class="hs-status">
        <span id="av-saved">{{ savedState }}</span>
        <span v-if="undoLabel" id="av-undo-label" title="⌘Z">Undo: {{ undoLabel }}</span>
        <span v-if="backendName">{{ backendName }}</span>
        <span class="msg" :class="{ warn: !!ch.error }">{{ ch.error || '' }}</span>
      </footer>
    </main>
  </div>
</template>
