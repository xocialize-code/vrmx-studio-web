<script setup lang="ts">
// The Item Designer's frame: the hair designer's regions at its sizes, as the Avatar Editor's (docs/avatar/DESIGN.md §1),
// so switching modules never moves the frame. vrmx-studio Docs/plans/OUTFIT-PLAN.md step 3 slice 4, the shell: Spec on
// the Avatar Editor's stage wearing the outfit, built live by vrmx-core's builders; the Outfit, Tailor, Look and Export
// panels; undo and redo; the outfit file; and the handle (window.__itemDesigner). The rail shows only built panels.
import { computed, inject, markRaw, onBeforeUnmount, onMounted, reactive, ref, shallowReactive, shallowRef, watch, type Component } from 'vue';
import MenuBar from '@/components/MenuBar.vue';
import Icon from '@/components/Icon.vue';
import { createStage } from '@/stage/stage.js';
import { napOf } from '@/stage/nap.js';
import { createRest } from '@/stage/rest.js';
import { VIEWS, VIEW_NAMES, revealLook } from '@/stage/views.js';
import { LICENCES } from '@/licences.js';
import { outfitBody, itemTypeOf, picturesIn, buildValues, PRESET_IDS, FAMILY_NAMES } from '@vrmxa-core/outfit/index.js';
import { createOutfit, OUTFIT_FILE_SUFFIX } from './outfit/doc.js';
import { createOutfitPreview } from './outfit/preview.js';
import * as spring from './outfit/springs.js';
import { MOTIONS, MOTION_NAMES, MOTION_HELP, MOTION_BLEND, MOTION_STEP, createStepper, poseAt, mixPose, applyPose, ease } from './outfit/motion.js';
import { toonMaterial } from './outfit/material.js';
import { exportItems } from './outfit/export.js';
import { changesOf, openVisit } from './outfit/visit.js';
import * as tailor from './outfit/tailor.js';
import { installHandle } from './handle.js';
import { readingQuestion, readReply, openReply } from './outfit/reading.js';
import { fromBase64, toBase64 } from '@/base64.js';
import { nameOnceSaved } from '@/saving.js';
import { newProjectId, projectFiles, readProjectFiles, outfitText } from './outfit/project.js';
import { pictureFromFile, keptPicture } from './outfit/pictures.js';
import { createWork, isSheetName } from './outfit/work.js';
import { createTouch } from './outfit/touch.js';
import { catalogRows, runCatalog } from './outfit/catalog.js';
import OutfitPanel from './panels/OutfitPanel.vue';
import TailorPanel from './panels/TailorPanel.vue';
import LookPanel from './panels/LookPanel.vue';
import ExportPanel from './panels/ExportPanel.vue';

const MODULE_ID = 'item';
const shell = inject<{ switcher: Component; visitBar?: Component; active?: { value: string }; hosted?: { value: string[] }; open?: (id: string) => void; go?: (id: string) => void; provide?: (id: string, h: object) => () => void; handle?: (id: string) => Promise<any> } | null>('vrmx-studio-shell', null);
const inFront = () => !shell?.active || shell.active.value === MODULE_ID;

// ---- the outfit ----------------------------------------------------------------------------------------------------
const outfit = createOutfit();
const os = outfit.state;
const KEEP_KEY = 'vrmx-item-designer:kept';
const AUTHOR_KEY = 'vrmxa-hair-editor:author'; // the name the hair designer's export remembers: one author on this computer
// the outfit is kept on this computer as it changes, with whether it was saved to a file since, and comes back so on the
// next visit (a kept outfit with unsaved changes still asks before New or Open replaces it)
// the project a host keeps it as (src/outfit/project.js): its id, and when it was first kept
const project = reactive({ id: newProjectId(), created: null as string | null });
function freshProject() { project.id = newProjectId(); project.created = null; }
function restoreKept() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEEP_KEY) || 'null');
    if (!kept?.outfit) return false;
    outfit.commands.restore(kept);
    if (typeof kept.project?.id === 'string') { project.id = kept.project.id; project.created = kept.project.created || null; }
    return true;
  } catch (e) { console.info('[item] the kept outfit could not be opened:', (e as Error)?.message || e); }
  return false;
}
if (!restoreKept()) outfit.commands.newOutfit();
// (an outfit with pictures can outgrow what a browser keeps for a site: the status line says when it isn't kept)
const keepFails = ref(false);
// (while a character's garment is edited for the Clothes panel, what was put aside for it stays the one that is kept)
const visit = shallowRef<Visit | null>(null);
/** Whether something would be lost: of the outfit that is open, or of the one put aside and what is being edited now. */
const unsaved = computed(() => (visit.value ? visit.value.aside.dirty || visitChanged.value : os.dirty && !!os.garments.length));
function keepNow() {
  try {
    localStorage.setItem(KEEP_KEY, JSON.stringify({ ...outfit.commands.kept(), project: { ...project } }));
    keepFails.value = false;
  } catch (e) {
    if (!keepFails.value) console.info('[item] the outfit could not be kept on this computer:', (e as Error)?.message || e);
    keepFails.value = true;
  }
}
// (with large pictures it is megabytes, and not written while a slider or a picture is still moving: half a second after)
let keepLater: ReturnType<typeof setTimeout> | null = null;
const flushKeep = () => { if (!keepLater) return; clearTimeout(keepLater); keepLater = null; if (!visit.value) keepNow(); };
function keepSoon() {
  if (visit.value) return;
  if (!workState.touching && Object.values(os.pictures as Record<string, string>).reduce((n, b) => n + b.length, 0) < 300_000) { keepNow(); return; }
  if (keepLater) clearTimeout(keepLater);
  keepLater = setTimeout(flushKeep, 500);
}
watch(() => [os.name, os.garments, os.dirty, os.items, os.worn, os.pictures, project.id], keepSoon, { deep: true });
const selected = computed(() => os.garments.find((g: any) => g.id === os.selected) || null);
const findings = (id: string) => { try { return outfit.findings(id); } catch { return []; } };
// the garments as plain objects (not Vue's proxies) for vrmx-core, which copies and keeps them
const plainGarments = () => os.garments.map((g: any) => ({ id: g.id, recipe: JSON.parse(JSON.stringify(g.recipe)) }));

// what is worked on the selected garment's cloth by hand: which of its pictures is chosen, whether one is being dragged,
// and what went wrong or was done last, said in the Look panel under the section it is about
const workState = reactive({ picked: -1, where: '', error: '', note: '', busy: false, touching: false });

// ---- the stage -----------------------------------------------------------------------------------------------------
const stageHost = ref<HTMLElement | null>(null);
const stage = shallowRef<any>(null);
const preview = shallowRef<any>(null);
let body: any = null;
let specBytes: Uint8Array | null = null;
const ui = reactive({ view: 'front', motion: 'still', loading: 'Loading Spec…', failed: '', backend: '', buildMs: 0, hidden: 0, panel: 'outfit' });
const darkLook = () => document.documentElement.classList.contains('dark');
const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const look = () => revealLook({ dark: darkLook(), wire: cssVar('--c-reveal-wire'), band: cssVar('--c-reveal-band') });

async function fetchSpec() {
  const res = await fetch(`${import.meta.env.BASE_URL}models/spec.vrm`);
  if (!res.ok) throw new Error(`Spec (models/spec.vrm) is not in this build (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}
let markReady: () => void = () => {};
const ready = new Promise<void>((res) => { markReady = res; });

function show() {
  if (!preview.value) return;
  try {
    const r = preview.value.update(plainGarments());
    if (r.rebuilt.length) ui.buildMs = r.ms;
    ui.hidden = preview.value.hidden;
    ui.failed = '';
  } catch (e: any) {
    ui.failed = `The outfit couldn't be built: ${e?.message || e}`;
    console.error('[item]', e);
  }
}
// every change of the outfit is shown at once, at most once a frame
let showQueued = false;
watch(() => [os.garments, os.pictures], () => {
  if (showQueued || !preview.value) return;
  showQueued = true;
  requestAnimationFrame(() => { showQueued = false; show(); });
}, { deep: true });

// ---- motion --------------------------------------------------------------------------------------------------------
// What the body on the stage is doing (src/outfit/motion.js), so a garment is seen moving. The motion's clock counts
// the engine's steps, not frames: each frame buys whole steps, the body is posed for the last of them before the
// model's own update, and after it the swinging garments' own bones take every step with the pose of that step's own
// moment, as a game steps them. A change is eased in from the pose it starts from; Still stops posing once it is
// reached.
const motion = { name: 'still', n: Math.ceil(MOTION_BLEND / MOTION_STEP), from: [] as any[], done: true };
const stepper = createStepper();
let frameSteps = 0;
const poseOf = (n: number) => mixPose(motion.from, poseAt(motion.name, n * MOTION_STEP), ease((n * MOTION_STEP) / MOTION_BLEND));
function beforeStep(dt: number, vrm: any) {
  frameSteps = stepper.steps(dt);
  if (motion.done || !vrm?.humanoid || !frameSteps) return;
  motion.n += frameSteps;
  applyPose(vrm.humanoid, poseOf(motion.n));
}
function afterStep(_dt: number, vrm: any) {
  gray?.place();
  const posed = !motion.done && !!vrm?.humanoid;
  for (let k = frameSteps - 1; k >= 0; k--) {
    // (a frame of one step: the model's own update has the bones in that step's pose already)
    if (posed && frameSteps > 1) { applyPose(vrm.humanoid, poseOf(motion.n - k)); vrm.humanoid.update(); }
    preview.value?.step(MOTION_STEP);
  }
  if (posed && motion.name === 'still' && motion.n * MOTION_STEP >= MOTION_BLEND) motion.done = true;
}
function setMotion(name: string) {
  if (!MOTIONS.includes(name)) throw new Error(`no motion "${name}"; the motions: ${MOTIONS.join(', ')}`);
  if (name === motion.name) return;
  motion.from = poseOf(motion.n);
  motion.name = name; motion.n = 0; motion.done = false;
  ui.motion = name;
}
// the body standing still at once, the chains at rest: before a picture is taken of a garment
function standStill() {
  const vrm = stage.value?.model as any;
  if (!(motion.name === 'still' && motion.done)) {
    motion.name = 'still'; motion.n = Math.ceil(MOTION_BLEND / MOTION_STEP); motion.from = []; motion.done = true;
    stepper.reset();
    ui.motion = 'still';
  }
  // (always, the body already standing still too: cloth and the body's own springs go on settling for up to half a
  // second after the pose has come to rest)
  if (!vrm?.humanoid) return;
  applyPose(vrm.humanoid, poseAt('still'));
  vrm.update(0);
  // (the body's own springs too: Spec's chest hangs on two, a top hangs on them, and a walk leaves them swinging)
  vrm.scene.updateMatrixWorld(true);
  vrm.springBoneManager?.reset();
  preview.value?.reset();
}

async function startStage() {
  try {
    const s = await createStage(stageHost.value as HTMLElement, { look, beforeStep, afterStep, onLost: (m: string) => (ui.failed = m) });
    stage.value = markRaw(s);
    ui.backend = s.backend;
    specBytes = await fetchSpec();
    body = outfitBody(specBytes);
    const shown = await s.load(specBytes, { reveal: true });
    preview.value = markRaw(createOutfitPreview({
      model: s.model, body, material: (c: any, t: any) => toonMaterial(c, s.mtoonMaterial, t), pictures: () => outfit.tiles(),
      spring, rough: () => workState.touching,
    }));
    touch = createTouch({ stage: s, preview: () => preview.value, now: touched, ids: () => os.garments.map((g: any) => g.id) });
    show();
    ui.loading = '';
    markReady();
    await shown?.ready;
  } catch (e: any) {
    markReady();
    ui.loading = '';
    ui.failed = `The stage could not start: ${e?.message || e}`;
    console.error('[item]', e);
  }
}

// ---- files ---------------------------------------------------------------------------------------------------------
function offerDownload(bytes: Uint8Array, name: string, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
/** A file for the person to keep: through the host, which says what became of it, or as a download. → { saved, name }, { cancelled } or { failed } */
async function keepFile(bytes: Uint8Array, name: string, type: string): Promise<{ saved?: boolean; name?: string; cancelled?: boolean; failed?: string }> {
  if (!host.saveFile) { offerDownload(bytes, name, type); return { saved: true, name }; }
  try { return (await host.saveFile({ name, base64: toBase64(bytes), type })) || { failed: 'the app gave no answer' }; } catch (e: any) { return { failed: e?.message || String(e) }; }
}
const fileInput = ref<HTMLInputElement | null>(null);
const notice = ref('');
const error = ref('');
// what a picture's reading set aside or did not understand (openReading), until another outfit takes its place
const fromPicture = ref<null | { aside: { name: string; said: string; with: string[] }[]; notes: string[] }>(null);
function chooseFile() { fileInput.value?.click(); }
async function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (f) await openGiven(f);
}
// An outfit file a person gives (File › Open Outfit File…, or one dropped on the designer). Why it wasn't opened is
// said in the Export panel, so that panel comes to the front when there is something to say.
async function openGiven(f: File) {
  const opened = await openText(await f.text(), f.name);
  if (!opened && error.value) showPanel('export');
  return opened;
}
// where unsaved work is: on the web, only in this browser; with a host that keeps projects, not yet in its Library
const unsavedWhere = () => (host.save ? 'not saved in the Library' : 'only kept on this computer, not in a file');
async function openText(text: string, name = 'outfit') {
  if (unsaved.value && !(await askHost(`Open another outfit? This one has changes ${unsavedWhere()}.`))) return false;
  leaveVisit();
  try { outfit.commands.open(text); freshProject(); fromPicture.value = null; error.value = ''; notice.value = `Opened ${name}.`; return true; }
  catch (e: any) { error.value = e?.message || String(e); return false; }
}
function saveFile({ download = true } = {}) {
  const file = outfit.commands.toFile(), mark = os.changes;
  if (download) {
    const slug = os.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'outfit';
    notice.value = '';
    void keepFile(new TextEncoder().encode(outfitText(file)), `${slug}${OUTFIT_FILE_SUFFIX}`, 'application/json').then((r) => {
      // a file is where the web keeps an outfit; a host that keeps projects keeps them in its Library, not in a download
      if (r.saved) { notice.value = 'Saved the outfit file.'; error.value = ''; if (!host.save) outfit.commands.markSaved(mark); }
      else if (r.failed) { error.value = `The outfit file wasn’t saved: ${r.failed.replace(/\.$/, '')}.`; showPanel('export'); }
    });
  } else { notice.value = ''; if (!host.save) outfit.commands.markSaved(); }
  return file;
}
async function newOutfit() {
  if (unsaved.value && !(await askHost(`Start a new outfit? This one has changes ${unsavedWhere()}.`))) return;
  startOutfit();
}
function startOutfit(o: { name?: string; presets?: string[] } = {}) {
  leaveVisit();
  const ids = outfit.commands.newOutfit({ ...(o.name ? { name: o.name } : {}), ...(o.presets ? { presets: o.presets } : {}) });
  freshProject(); fromPicture.value = null;
  return ids;
}

// ---- the host (VRMX Studio on the Mac; docs/item/HOST.md) ---------------------------------------------------------------
// What the page can't do itself: keep projects (Save, Save As…), write several items at once, ask. Each part may be
// async; the page awaits it. With none, the page works as on the web.
const host = reactive<{
  save: null | ((o: { asNew: boolean }) => any); exportItems: null | ((items: { name: string; base64: string }[]) => any); confirm: null | ((text: string) => any);
  saveFile: null | ((file: { name: string; base64: string; type: string }) => any); paint: null | ((sheet: { module: string; id: string; title: string; paint: string; guide: string }) => any);
}>({ save: null, exportItems: null, confirm: null, saveFile: null, paint: null });
function setHost(parts: Partial<typeof host>) {
  const before = { ...host };
  for (const k of Object.keys(parts) as (keyof typeof host)[]) if (k in host) (host as any)[k] = parts[k] ?? null;
  return () => Object.assign(host, before);
}
const hostedParts = computed(() => shell?.hosted?.value || []);
const menusHosted = computed(() => hostedParts.value.includes('item-top'));
// the host shows her beside its own picture editor, so there is room for the stage alone
const onlyStage = computed(() => hostedParts.value.includes('all-but-stage'));
watch(onlyStage, (only) => { if (!only) stage.value?.lookClose(null); });
async function askHost(text: string) {
  if (host.confirm) { try { return !!(await host.confirm(text)); } catch { return false; } }
  return confirm(text);
}
/** Save (and Save As…): into the host's Library through its `save`; on the web, the outfit file. */
async function saveProject(asNew = false) {
  if (visit.value) { visitState.error = finishFirst.value; return { failed: finishFirst.value }; } // what is open is not the outfit
  if (!host.save) { saveFile(); return { saved: true, file: true }; }
  let answer: any;
  try { answer = await host.save({ asNew }); } catch (e: any) { answer = { failed: e?.message || String(e) }; }
  if (answer?.saved) { notice.value = `Saved “${answer.name || os.name}” in the Library.`; error.value = ''; }
  else if (!answer?.cancelled) error.value = `The outfit wasn't saved: ${answer?.failed || 'the Library gave no answer'}.`;
  return answer || { failed: 'no answer' };
}
// the snapshot a save writes, and what the open project becomes once the host says it is kept
// (of, called: the project it was made from and its name then; by the time it is kept, another may be open)
let pendingSave: { mark: number; of: string; called: string; id: string; name: string; created: string } | null = null;
function projectSnapshot({ name = null as string | null, asNew = false } = {}) {
  const id = asNew ? newProjectId() : project.id, aside = visit.value?.aside; // (the outfit, wherever it is)
  const file = { ...(aside?.file ?? outfit.commands.toFile()), name: (name && String(name).trim()) || (aside ?? os).name };
  const { files, record } = projectFiles({ project: { id, created: asNew ? null : project.created }, file });
  pendingSave = { mark: os.changes, of: project.id, called: (aside ?? os).name, id, name: file.name, created: record.created };
  return { id, name: file.name, mark: os.changes, files };
}
function markProjectSaved(mark: number) {
  if (pendingSave && pendingSave.mark === mark) {
    const save = pendingSave, aside = visit.value?.aside, name = nameOnceSaved(save, { id: project.id, name: (aside ?? os).name });
    pendingSave = null;
    if (name == null) return; // another outfit is open by now
    project.id = save.id;
    project.created = save.created;
    if (aside) { aside.name = name; if (mark >= aside.changes) aside.dirty = false; visit.value = { ...visit.value! }; keepNow(); return; }
    if (os.name !== name) os.name = name;
  }
  outfit.commands.markSaved(mark);
}
/** Opens a project the host kept ({ path: base64 }) in place of the open outfit, without asking (the host asks). */
function openProjectFiles(files: Record<string, string>, { copy = false } = {}) {
  try {
    const { record, file } = readProjectFiles(files);
    leaveVisit();
    outfit.commands.open(file);
    if (copy) { freshProject(); os.dirty = true; } else { project.id = record.id; project.created = record.created || null; }
    fromPicture.value = null;
    error.value = ''; notice.value = '';
    return { ok: true, id: project.id, name: os.name };
  } catch (e: any) {
    return { ok: false, message: e?.message || String(e) };
  }
}
/**
 * Opens what a picture reader's reply gives (src/outfit/reading.js) as a new outfit in place of the open one, without
 * asking (the host asks): changed work under a new project, which nothing keeps yet. What the reading set aside or
 * did not understand is said in the Outfit panel. → { ok, id, name, garments, aside, notes, triggers, findings } or
 * { ok: false, message, … } with the open outfit untouched.
 */
function openReading(reply: any, o: { name?: string } = {}) {
  leaveVisit();
  const r: any = openReply(outfit, reply, o);
  if (!r.ok) return r;
  freshProject();
  fromPicture.value = r.aside.length || r.notes.length ? { aside: r.aside, notes: r.notes } : null;
  error.value = ''; notice.value = '';
  showPanel('outfit');
  return { ...r, id: project.id, name: os.name };
}

// ---- pictures ------------------------------------------------------------------------------------------------------
// Each garment's picture for closet lists: its meshes (and its lining) as the stage draws them on Spec, the body and the
// other garments left out, from the front (hats and shoes from a little above, a tail from its side), on a clear background (the stage's pictureOf). The item keeps it as its
// thumbnail (VRMX-W §8). { garmentId: PNG bytes }; a garment the stage can't picture now is left out.
async function garmentPictures(ids: string[] | null = null, size = 256) {
  standStill(); // a picture is of the garment at rest, whatever motion was playing
  show(); // the stage as the outfit stands, so each picture is of what is exported
  const s = stage.value, p = preview.value, out: Record<string, Uint8Array> = {};
  if (!s?.pictureOf || !p) return out;
  for (const g of os.garments) {
    if (ids && !ids.includes(g.id)) continue;
    // a hat's brim and shoes read from a little above; a tail from its side (from the front the body is in its way)
    const family = g.recipe.family, pitch = ['headwear', 'footwear'].includes(family) ? 25 : 0;
    const png = await s.pictureOf([...p.meshes(g.id), ...p.linings(g.id)], { size, pitch, ...(family === 'tail' ? { from: 'left' as const } : {}) });
    if (png) out[g.id] = png;
  }
  return out;
}

// ---- a picture as a pattern ---------------------------------------------------------------------------------------
// What a person gives (a file chosen or dropped) or a session passes (bytes, base64, pixels) → the picture as the
// outfit keeps it (src/outfit/pictures.js), named as the garment's pattern.
async function takePicture(source: any, max?: number) {
  if (source && typeof source === 'object' && 'width' in source && 'data' in source) return keptPicture(source, max);
  if (typeof source === 'string') source = fromBase64(source.replace(/^data:[^,]*,/, ''));
  return pictureFromFile(source, max);
}
async function setPicture(id: string, source: any, o: { scale?: number } = {}) {
  const picture = await takePicture(source);
  outfit.commands.setPattern(id, { picture, ...(o.scale != null ? { scale: o.scale } : {}) }, { coalesce: false });
  return picture.id;
}
// a picture a person gives (the Look panel's chooser, or a file dropped anywhere on the designer): what goes wrong is
// said beside the picture, in the Look panel
const pictureError = ref('');
async function choosePicture(id: string, file: Blob) {
  try { await setPicture(id, file); pictureError.value = ''; return true; }
  catch (e: any) { pictureError.value = `The picture wasn’t taken: ${e?.message || e}.`; return false; }
}
watch(() => os.selected, () => { pictureError.value = ''; Object.assign(workState, { picked: -1, where: '', error: '', note: '' }); });
const pictureTools = { url: (id: string) => outfit.pictureUrl(id), choose: choosePicture };

// ---- pictures put on the cloth, and its paint -----------------------------------------------------------------------
const work = createWork({ outfit, built: (id: string) => { show(); return preview.value?.built(id) ?? null; }, take: takePicture });
async function working(where: string, fn: () => any, what: string) {
  if (workState.busy) return null;
  Object.assign(workState, { busy: true, where, error: '', note: '' });
  try { return await fn(); }
  catch (e: any) { workState.error = `${what}: ${e?.message || e}.`; return null; } finally { workState.busy = false; }
}
const pickPlaced = (i: number) => { workState.picked = i; };
const workTools = shallowReactive({
  state: workState,
  pick: pickPlaced,
  add: async (f: Blob) => { const i = await working('placed', () => work.addPicture(selected.value!.id, f), 'The picture wasn’t put on'); if (i != null) pickPlaced(i); },
  change: (i: number, o: Record<string, any>, p: object = {}) => {
    // (what needs no file is done at once: a slider sends many)
    if (o.source) return working('placed', () => work.changePicture(selected.value!.id, i, o, p), 'The picture wasn’t changed');
    workState.error = ''; workState.where = 'placed';
    return work.changePicture(selected.value!.id, i, o, p).catch((e: any) => { workState.error = `The picture wasn’t moved: ${e?.message || e}.`; });
  },
  saveSheet: () => working('paint', async () => {
    const { name, png } = work.saveSheet(selected.value!.id), kept = await keepFile(png, name, 'image/png');
    if (kept.failed) throw new Error(kept.failed.replace(/\.$/, ''));
    if (kept.saved) workState.note = `Saved ${kept.name || name}. Paint on it, then open it here again.`;
  }, 'The sheet wasn’t saved'),
  // the host's own picture editor, where there is one: she wears what is painted there as it is painted
  paint: null as null | (() => any),
  openSheet: (f: Blob) => working('paint', async () => {
    const parts = await work.openSheet(selected.value!.id, f);
    workState.note = parts.length ? 'The paint is on the cloth.' : 'The sheet is empty, so the paint is off.';
  }, 'The sheet wasn’t opened'),
});
async function paintDetails(id = selected.value?.id ?? null) {
  if (!host.paint) throw new Error('there is no picture editor here: save the sheet and paint it elsewhere');
  if (!id) throw new Error('choose a garment first');
  const { paint, guide, ...sheet } = work.startPainting(id), answer = await host.paint({ module: MODULE_ID, ...sheet, paint: toBase64(paint), guide: toBase64(guide) });
  if (!answer?.painting) throw new Error(String(answer?.failed || 'the picture editor gave no answer').replace(/\.$/, ''));
  return { id: sheet.id };
}
watch(() => !!host.paint, (can) => { workTools.paint = can ? () => working('paint', () => paintDetails(), 'The sheet wasn’t opened') : null; }, { immediate: true });
// a picture that was undone or removed is no longer the chosen one
watch(() => selected.value?.recipe.look?.placed?.length ?? 0, (n) => { if (workState.picked >= n) workState.picked = n - 1; });
// what a press on the stage may take hold of: the selected garment's pictures, while the Look panel shows them
let touch: ReturnType<typeof createTouch> | null = null;
function touched() {
  const g = selected.value;
  if (!g || ui.panel !== 'look' || !inFront() || onlyStage.value) return null; // (beside a host's picture editor she is only turned)
  return {
    id: g.id, placed: JSON.parse(JSON.stringify(g.recipe.look?.placed || [])),
    tall: (image: string) => { const l = outfit.tiles()[image]?.levels[0]; return l ? l.h / l.w : 1; },
    pick: pickPlaced,
    move: (i: number, spot: any, name: string) => { workState.touching = true; act.setPlaced(g.id, i, { spot }, { coalesce: name }); },
    done: () => { if (!workState.touching) return; workState.touching = false; show(); keepSoon(); },
  };
}
// A file dropped anywhere on the designer, as the other designers take one: a picture is the selected garment's
// pattern (put on one place of it when it is dropped on the Look panel's Pictures, its paint when it is a sheet saved
// here), an outfit file is opened. Anything else is left alone (and never replaces the page with the file).
async function onDropAnywhere(e: DragEvent) {
  const files = [...(e.dataTransfer?.files || [])];
  const picture = files.find((f) => f.type.startsWith('image/'));
  const outfitFile = files.find((f) => /\.json$/i.test(f.name));
  if (picture && selected.value && isSheetName(picture.name)) { showPanel('look'); await workTools.openSheet(picture); }
  else if (picture && selected.value && (e.target as HTMLElement)?.closest?.('[data-drop=placed]')) await workTools.add(picture);
  else if (picture && selected.value) { showPanel('look'); await choosePicture(selected.value.id, picture); }
  else if (outfitFile) await openGiven(outfitFile);
  else if (files.length) { showPanel('look'); pictureError.value = picture ? 'Select a garment first: the picture becomes its pattern.' : 'The picture wasn’t taken: what was dropped is not a picture file.'; }
}

// ---- export --------------------------------------------------------------------------------------------------------
const noAuthor = 'an item needs its author: set it in the Export panel (export.author)';
const exportForm = reactive({ author: (typeof localStorage !== 'undefined' && localStorage.getItem(AUTHOR_KEY)) || '', licence: LICENCES[0].url });
watch(() => exportForm.author, (v) => { try { localStorage.setItem(AUTHOR_KEY, v.trim()); } catch { /* private mode */ } });
const exportState = reactive({ busy: '', error: '', results: [] as any[] });
async function runExport({ ids = null as string[] | null, download = true, meta = null as any } = {}) {
  await ready;
  if (!specBytes) throw new Error('Spec is not loaded');
  const m = meta || { authors: [exportForm.author.trim()], licenseUrl: exportForm.licence };
  exportState.busy = 'Writing the items…'; exportState.error = '';
  try {
    const out = await exportItems(specBytes, plainGarments(), { meta: m, body, ids, thumbnails: await garmentPictures(ids), pictures: outfit.pictures() });
    exportState.results = out;
    if (download && host.exportItems) {
      // the host writes them all at once (one folder chosen, not a panel for each)
      const kept = await host.exportItems(out.map((r) => ({ name: r.fileName, base64: toBase64(r.bytes) })));
      notice.value = kept?.saved ? `Wrote ${kept.saved} item${kept.saved === 1 ? '' : 's'}${kept.folder ? ` to ${kept.folder}` : ''}.` : '';
      if (kept?.failed) exportState.error = kept.failed;
    } else if (download) for (const r of out) offerDownload(r.bytes, r.fileName, 'application/zip');
    return out.map(({ id, name, fileName, bytes, findings: f }) => ({ id, name, fileName, bytes, findings: f }));
  } catch (e: any) {
    exportState.error = e?.message || String(e);
    throw e;
  } finally { exportState.busy = ''; }
}
// ---- the Avatar Editor ---------------------------------------------------------------------------------------------
// Its Clothes panel and File › Use on Avatar wear the outfit's garments as items. Each garment keeps the identity of the
// item it was made into (os.items: id, revision, created), so wearing again after a change gives the same items a newer
// revision; `drop` names the items last worn there (os.worn) whose garments have since been taken out.
// `above`: { item id: revision } as the character has them, which may have been placed or edited there since: a changed
// garment is a revision above both, else the character would keep the one it has.
let forAvatar: { key: string; result: any } | null = null;
async function itemsForAvatar({ above = {} }: { above?: Record<string, number> } = {}) {
  await ready;
  if (visit.value) return { ok: false, message: finishFirst.value };
  const spec = specBytes;
  if (!spec) return { ok: false, message: 'Spec is not loaded' };
  if (!os.garments.length) return { ok: false, message: 'The outfit has no garments' };
  const author = exportForm.author.trim();
  if (!author) return { ok: false, needsAuthor: true, message: 'Who made this outfit? An item names its authors: set it in the Item Designer\'s Export panel.' };
  const garments = plainGarments();
  const key = JSON.stringify([garments.map((g: any) => g.recipe), author, exportForm.licence]);
  const ids = () => garments.map((g: any) => os.items[g.id]?.id).filter(Boolean);
  if (forAvatar?.key === key && garments.every((g: any) => os.items[g.id])) return { ...forAvatar.result, drop: os.worn.filter((id: string) => !ids().includes(id)) };
  const refs = Object.fromEntries(garments.filter((g: any) => os.items[g.id]).map((g: any) => [g.id, { ...os.items[g.id], revision: Math.max(os.items[g.id]?.revision ?? 0, above[os.items[g.id]?.id ?? ''] ?? 0) + 1 }]));
  const out = await exportItems(spec, garments, { meta: { authors: [author], licenseUrl: exportForm.licence }, body, refs, thumbnails: await garmentPictures(), pictures: outfit.pictures() });
  const made = Object.fromEntries(out.map((r) => [r.id, { id: r.item.manifest.id, revision: r.item.manifest.revision ?? 1, created: String(r.item.manifest.created || '') }]));
  // garments taken out of the outfit lose their entries; their items are dropped from the character below
  const live = new Set(garments.map((g: any) => g.id));
  for (const gid of Object.keys(os.items)) if (!live.has(gid)) made[gid] = null as any;
  outfit.commands.setItems(made, os.worn);
  const itemIds = out.map((r) => r.item.manifest.id);
  const result = { ok: true, items: out.map((r) => r.bytes), ids: itemIds, names: out.map((r) => r.name) };
  forAvatar = { key, result };
  return { ...result, drop: os.worn.filter((id: string) => !itemIds.includes(id)) };
}
/** What the Avatar Editor wore last (its ids), kept in the outfit file so a later wear takes off what is gone. */
function wornOnAvatar(ids: string[]) { outfit.commands.setItems({}, ids); }
const avatarBusy = ref(false);
async function useOnAvatar() {
  if (!shell?.handle) return;
  avatarBusy.value = true; error.value = '';
  try {
    const avatar = await shell.handle('avatar');
    const r: any = await itemsForAvatar({ above: await avatar?.itemRevisions?.() });
    if (r.needsAuthor) { showPanel('export'); error.value = r.message; return; }
    if (!r.ok) { error.value = r.message; return; }
    if (!avatar?.wearOutfitItems) { error.value = 'The Avatar Editor isn\'t ready'; return; }
    const w = await avatar.wearOutfitItems({ items: r.items, drop: r.drop, source: 'the Item Designer', outfit: true });
    if (!w?.ok) { error.value = w?.message || 'The Avatar Editor couldn\'t wear it'; return; }
    wornOnAvatar(w.ids);
    shell.open?.('avatar');
    return { ok: true, ids: w.ids, removed: w.removed, left: w.left || [] };
  } catch (e: any) { error.value = e?.message || String(e); } finally { avatarBusy.value = false; }
}
// ---- a garment the character wears, edited here and put back -----------------------------------------------------------
// The Clothes panel's Edit (src/outfit/visit.js): every garment the character wears that was made here is opened, the
// chosen one selected, and the outfit that was open is put aside, its undo steps with it. Done makes what was changed
// into the next revision of the same items, with the maker and the licence they had, and the character puts them on;
// Cancel leaves her clothes alone. Either way the outfit comes back, with the same change where it has the same garment.
type Kept = { id: string; revision: number; created: string; name: string; recipe: any; was: string; meta: any; type?: string; slot?: string };
type Visit = { name: string; note: string; slots: string[]; of: Record<string, Kept>; changes: number; aside: { file: any; name: string; dirty: boolean; changes: number; back: () => void } };
const visitState = reactive({ busy: '', error: '' });
const finishFirst = computed(() => (visit.value ? `Finish editing ${visit.value.name} first: Done puts the change on the character, Cancel drops it` : ''));
const visitChanges = () => (visit.value ? changesOf(visit.value, plainGarments()) : null);
const visitChanged = computed(() => { const c = visit.value && os.changes !== visit.value.changes ? visitChanges() : null; return !!c && c.ids.length + c.drop.length > 0; });
/** The outfit that was put aside is open again, and nothing of the visit is kept. */
function leaveVisit(changed: any[] = []) {
  const v = visit.value;
  if (!v) return;
  v.aside.back();
  visit.value = null; visitState.error = '';
  showRest();
  if (changed.length) outfit.commands.takeOver(changed);
  keepNow();
}
// what else she wears, in gray beside the garment that is edited; on Spec's own body, as everything is here
let gray: ReturnType<typeof createRest> | null = null;
const rest = reactive({ names: [] as string[], shown: true });
async function showRest(shapes?: (o: object) => Promise<any[]>) {
  const v = visit.value;
  rest.names = []; gray?.clear();
  if (!v || !shapes || !stage.value) return;
  try {
    const list = await shapes({ body: {} });
    if (visit.value !== v) return; // done or cancelled meanwhile
    gray ||= createRest(() => stage.value?.model);
    gray.visible = rest.shown;
    gray.show(list, v.slots);
    rest.names = list.map((x) => x.name);
  } catch (e) { console.error('[item] the rest of the outfit', e); } // (the garment can be edited without it)
}
function setRestShown(on: boolean) { rest.shown = on; if (gray) gray.visible = on; }
async function editFromAvatar({ items, id, rest: shapes }: { items: { id: string; bytes: Uint8Array }[]; id: string; rest?: (o: object) => Promise<any[]> }) {
  await ready;
  if (!specBytes) return { ok: false, message: 'Spec is not loaded' };
  try {
    const { file, kept, at } = await openVisit(items, id);
    if (visit.value) {
      // still at it, and she wears what she wore: on with it
      const open = visit.value.of, same = Object.values(open);
      if (same.length === kept.length && kept.every((k) => same.some((x) => x.id === k.id && x.revision === k.revision))) {
        const gid = Object.keys(open).find((g) => open[g].id === id && os.garments.some((x: any) => x.id === g));
        if (gid) { act.select(gid); return { ok: true }; }
      }
      if (visitChanged.value && !(await askHost(`The change to ${visit.value.name} isn’t finished. Drop it?`))) return { ok: false, cancelled: true };
      leaveVisit();
    }
    const author = exportForm.author.trim();
    keepNow();
    let ids: string[];
    // (the kept outfit must stay the one put aside: `visit` is set before another is opened)
    const v: Visit = { name: kept[at].name, note: '', slots: [kept[at].slot || itemTypeOf(kept[at].recipe.family, kept[at].recipe.style, buildValues(kept[at].recipe)).slot], of: {}, changes: 0, aside: outfit.commands.setAside() };
    visit.value = v;
    try { ids = outfit.commands.open(file); } catch (e) { leaveVisit(); throw e; }
    const { meta } = kept[at], free = /^allowModification/.test(meta?.modification || '');
    visit.value = { ...v, of: Object.fromEntries(ids.map((g, i) => [g, kept[i]])), changes: os.changes, note: !free && meta?.authors?.length && !meta.authors.includes(author) ? `Made by ${meta.authors.join(', ')}, who hasn’t said others may change it` : '' };
    act.select(ids[at]);
    fromPicture.value = null; error.value = ''; notice.value = ''; visitState.error = '';
    ui.panel = 'tailor';
    showRest(shapes);
    return { ok: true };
  } catch (e: any) { return { ok: false, message: e?.message || String(e) }; }
}
async function finishVisit() {
  const v = visit.value;
  if (!v || visitState.busy) return { ok: false };
  visitState.error = '';
  const c = visitChanges()!, author = exportForm.author.trim();
  if (!c.ids.length && !c.drop.length) { leaveVisit(); shell?.go?.('clothes'); return { ok: true, ids: [] }; }
  if (c.fresh.length && !author) { showPanel('export'); visitState.error = 'A new garment names who made it: add your name'; return { ok: false }; }
  visitState.busy = 'Putting it on…';
  try {
    const avatar = await shell!.handle!('avatar');
    if (!avatar?.wearOutfitItems) throw new Error('The Avatar Editor isn’t ready');
    const garments = plainGarments(), above = (await avatar.itemRevisions?.()) || {}, mine = c.ids.filter((g: string) => v.of[g]);
    const refs = Object.fromEntries(mine.map((g: string) => [g, { id: v.of[g].id, created: v.of[g].created, revision: Math.max(v.of[g].revision, above[v.of[g].id] ?? 0) + 1 }]));
    const keep = Object.fromEntries(mine.map((g: string) => { const { meta, type, slot } = v.of[g]; return [g, { meta, ...(type ? { type } : {}), ...(slot ? { slot } : {}) }]; }));
    const out = c.ids.length ? await exportItems(specBytes!, garments, { meta: { authors: [author], licenseUrl: exportForm.licence }, body, ids: c.ids, refs, keep, thumbnails: await garmentPictures(c.ids), pictures: outfit.pictures() }) : [];
    const w = await avatar.wearOutfitItems({ items: out.map((r) => r.bytes), drop: c.drop, source: 'the Item Designer', label: `Edit ${v.name}` });
    if (!w?.ok) throw new Error(w?.message || 'The Avatar Editor couldn’t put it on');
    const recipes = Object.fromEntries(garments.map((g: any) => [g.id, g.recipe])), held = outfit.pictures();
    const changed = mine.map((g: string) => { const { id, revision, created } = refs[g]; return { id, was: v.of[g].recipe, recipe: recipes[g], ref: { id, revision, created }, pictures: Object.fromEntries(picturesIn(recipes[g].look).filter((p: any) => held[p.id]).map((p: any) => [p.id, toBase64(held[p.id])])) }; });
    leaveVisit(changed);
    shell?.go?.('clothes');
    return { ok: true, ids: w.ids, removed: w.removed, left: w.left || [] };
  } catch (e: any) { visitState.error = e?.message || String(e); return { ok: false }; } finally { visitState.busy = ''; }
}
async function cancelVisit() {
  if (!visit.value || visitState.busy) return;
  if (visitChanged.value && !(await askHost(`Drop the change to ${visit.value.name}?`))) return;
  leaveVisit();
  shell?.go?.('clothes');
}
let takeBack: (() => void) | null = null;

const exportAct = {
  exportSelected: () => selected.value && runExport({ ids: [selected.value.id] }).catch(() => {}),
  exportAll: () => runExport().catch(() => {}),
  chooseFile, saveFile: () => saveFile(),
};

// ---- the panels ----------------------------------------------------------------------------------------------------
const PANELS = [
  { id: 'outfit', name: 'Outfit', icon: 'shirt', title: 'Outfit: the garments' },
  { id: 'tailor', name: 'Tailor', icon: 'scissors', title: 'Tailor: the selected garment\'s shape' },
  { id: 'look', name: 'Look', icon: 'palette', title: 'Look: the selected garment\'s colour' },
  { id: 'export', name: 'Export', icon: 'download', title: 'Export: the items, and the outfit file' },
];
const panelName = computed(() => PANELS.find((p) => p.id === ui.panel)?.name || '');
function showPanel(id: string) {
  if (!PANELS.some((p) => p.id === id)) throw new Error(`no panel "${id}"; the panels: ${PANELS.map((p) => p.id).join(', ')}`);
  ui.panel = id;
}
function setView(v: string) {
  if (!VIEWS.includes(v)) throw new Error(`no view "${v}"; the views: ${VIEWS.join(', ')}`);
  ui.view = v;
  stage.value?.setView(v);
}
const act = outfit.commands;

// ---- menus, keys and the dock ------------------------------------------------------------------------------------------
// (what is about the outfit waits while a garment of the character is edited)
const waits = computed(() => (visit.value ? { disabled: true, why: finishFirst.value } : {}));
const menus = computed(() => [
  { id: 'itFile', label: 'File', items: [
    { id: 'it-new', label: 'New Outfit', action: newOutfit, ...waits.value },
    ...(host.save ? [
      { id: 'it-open', label: 'Open Outfit File…', action: chooseFile, ...waits.value },
      { sep: true },
      { id: 'it-save', label: 'Save', key: '⌘S', action: () => saveProject(false), ...waits.value },
      { id: 'it-save-as', label: 'Save As…', key: '⇧⌘S', action: () => saveProject(true), ...waits.value },
      { id: 'it-save-file', label: 'Save Outfit File…', action: () => saveFile(), ...waits.value },
    ] : [
      { id: 'it-open', label: 'Open Outfit…', key: '⌘O', action: chooseFile, ...waits.value },
      { id: 'it-save', label: 'Save Outfit', key: '⌘S', action: () => saveFile(), ...waits.value },
    ]),
    { sep: true },
    { id: 'it-export-sel', label: 'Export Selected Item…', action: exportAct.exportSelected, disabled: !selected.value || !exportForm.author.trim(),
      why: !exportForm.author.trim() ? noAuthor : !selected.value ? 'no garment is selected' : null, ...waits.value },
    { id: 'it-export-all', label: 'Export All Items…', key: '⇧⌘E', action: exportAct.exportAll, disabled: !os.garments.length || !exportForm.author.trim(),
      why: !exportForm.author.trim() ? noAuthor : !os.garments.length ? 'the outfit has no garments' : null, ...waits.value },
    ...(shell?.handle ? [
      { sep: true },
      { id: 'it-use-avatar', label: 'Use on Avatar', action: () => useOnAvatar(), disabled: !os.garments.length || !exportForm.author.trim() || avatarBusy.value,
        why: !exportForm.author.trim() ? noAuthor : !os.garments.length ? 'the outfit has no garments' : avatarBusy.value ? 'already wearing it' : null, ...waits.value },
    ] : []),
  ] },
  { id: 'itEdit', label: 'Edit', items: [
    { id: 'it-undo', label: os.undoLabel ? `Undo ${os.undoLabel}` : 'Undo', key: '⌘Z', action: act.undo, disabled: !os.undoLabel },
    { id: 'it-redo', label: os.redoLabel ? `Redo ${os.redoLabel}` : 'Redo', key: '⇧⌘Z', action: act.redo, disabled: !os.redoLabel },
    { sep: true },
    { id: 'it-remove', label: 'Take Off the Selected Garment', action: () => selected.value && act.remove(selected.value.id), disabled: !selected.value },
  ] },
  { id: 'itView', label: 'View', items: [
    ...VIEWS.map((v: string, i: number) => ({ id: `it-view-${v}`, label: (VIEW_NAMES as any)[v], key: String(i + 1), checked: ui.view === v, action: () => setView(v) })),
    { sep: true },
    { id: 'it-reframe', label: 'Reset the View', action: () => stage.value?.reframe() },
    { sep: true },
    ...MOTIONS.map((m: string) => ({ id: `it-motion-${m}`, label: (MOTION_NAMES as any)[m], checked: ui.motion === m, action: () => setMotion(m) })),
  ] },
]);

function onKey(e: KeyboardEvent) {
  if (!inFront() || e.defaultPrevented) return;
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  if (mod && !e.shiftKey && !e.altKey && k === 's') { e.preventDefault(); saveProject(false); return; }
  if (mod && e.shiftKey && !e.altKey && k === 's' && host.save) { e.preventDefault(); saveProject(true); return; }
  if (mod && !e.shiftKey && !e.altKey && k === 'o' && !host.save) { e.preventDefault(); runMenu('it-open'); return; }
  if (mod && e.shiftKey && !e.altKey && k === 'e') { e.preventDefault(); if (!visit.value) exportAct.exportAll(); return; }
  const typing = (e.target as HTMLElement)?.closest?.('textarea, select, input:not([type=range]):not([type=color]):not([type=checkbox]):not([type=radio])');
  if (mod && !e.altKey && k === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) act.redo(); else act.undo(); return; }
  if (mod && !e.shiftKey && !e.altKey && k === 'y' && !typing) { e.preventDefault(); act.redo(); return; }
  if (mod || e.altKey || (e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
  const n = ['1', '2', '3'].indexOf(e.key);
  if (n >= 0 && VIEWS[n]) { e.preventDefault(); setView(VIEWS[n]); }
}

const DOCK_KEY = 'vrmx-item-dock';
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
const backendName = computed(() => ({ webgpu: 'WebGPU', webgl: 'WebGL', 'webgl-fallback': 'WebGL (fallback)' } as Record<string, string>)[ui.backend] || ui.backend);
const savedState = computed(() => (host.save
  ? (os.dirty ? 'Not saved in the Library' : 'Saved in the Library')
  : (os.dirty ? (keepFails.value ? 'Not saved to a file, and too large to keep on this computer: save it' : 'Kept on this computer; not saved to a file') : 'Saved')));

// ---- what a host reads: the state, the menus and the commands, as data (docs/item/HOST.md) -----------------------------
const hostState = computed(() => ({
  module: MODULE_ID, name: (visit.value?.aside ?? os).name, project: { id: project.id, name: (visit.value?.aside ?? os).name }, unsaved: (visit.value?.aside ?? os).dirty,
  editing: visit.value ? { name: visit.value.name, changed: visitChanged.value, rest: [...rest.names] } : null,
  garments: os.garments.length,
  selected: selected.value ? { id: selected.value.id, name: outfit.labelOf(selected.value), family: selected.value.recipe.family } : null,
  undo: os.undoLabel || null, redo: os.redoLabel || null, panel: ui.panel, view: ui.view, motion: ui.motion,
  busy: exportState.busy || null, ready: !ui.loading, hosted: [...hostedParts.value],
}));
const menuData = computed(() => menus.value.map((m: any) => ({
  id: m.id, label: m.label,
  items: m.items.map((it: any) => (it.sep ? { sep: true } : { id: it.id, label: it.label, key: it.key || null, disabled: !!it.disabled, checked: it.checked ?? null, ...(it.disabled && it.why ? { why: it.why } : {}) })),
})));
const catalogCtx = () => ({
  outfit, menus: menuData.value, view: ui.view, views: [...VIEWS], viewNames: VIEW_NAMES, panel: ui.panel, panels: PANELS.map((p) => p.id),
  motion: ui.motion, motions: [...MOTIONS], motionNames: MOTION_NAMES, motionHelp: MOTION_HELP,
  busy: exportState.busy, exportForm, licences: LICENCES.map((l: any) => l.url),
  act: { setView, setMotion, showPanel, runMenu: (id: string) => runMenu(id), newOutfit: startOutfit, setPicture, addPicture: work.addPicture, changePicture: work.changePicture, saveSheet: () => { showPanel('look'); return workTools.saveSheet(); }, paintDetails: host.paint ? () => paintDetails() : null, openSheet: async (id: string, b64: string) => work.openSheet(id, fromBase64(String(b64).replace(/^data:[^,]*,/, ''))) },
});
const catalog = computed(() => catalogRows(catalogCtx()));
function runMenu(id: string) {
  for (const m of menus.value) for (const it of m.items as any[]) {
    if (it.id !== id) continue;
    if (it.disabled) return { ran: false, why: 'disabled' };
    it.action();
    return { ran: true };
  }
  return { ran: false, why: `no menu item "${id}"` };
}
// fn(value) whenever the value's JSON changes, at most once a frame; → a function that stops it
function listen(source: () => unknown, fn: (v: any) => void) {
  let last = JSON.stringify(source()), queued = false;
  return watch(() => JSON.stringify(source()), (now) => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const text = JSON.stringify(source());
      if (text === last) return;
      last = text;
      fn(JSON.parse(text));
    });
  });
}
const hostActions: Record<string, (...a: any[]) => any> = {
  // what is painted in the host's own picture editor, with every change: a sheet it was given (host part `paint`), as base64
  paintSheet: async (id: string, base64: string) => { await ready; try { return await work.paintSheet(id, fromBase64(base64)); } catch (e: any) { return { failed: e?.message || String(e) }; } },
  // and she is seen from near while it is painted: the sheet's garment, from the front or the back
  lookAtSheet: async (id: string, side = 'front') => {
    await ready;
    const g = work.garmentOf(id), box = g && preview.value?.boxOf(g);
    if (box) stage.value?.lookClose({ box, side: side === 'back' ? 'back' : 'front' });
    return { ok: !!box };
  },
  runMenu,
  runCommand: (id: string, params: any) => runCatalog(id, params, catalogCtx()),
  saveProject: (asNew = false) => saveProject(!!asNew),
  projectSnapshot,
  markSaved: markProjectSaved,
  openProjectFiles,
  newOutfit: (o: any = {}) => startOutfit(o),
  // a picture's reading (the Mac app's Gaea Item Creator): the question, what a reply gives, and that as a new outfit
  readingQuestion,
  reading: (reply: any, o: any = {}) => readReply(reply, o),
  openReading: async (reply: any, o: any = {}) => { await ready; return openReading(reply, o); },
};

onMounted(() => {
  const wait = <T extends (...a: any[]) => any>(fn: T) => async (...a: Parameters<T>) => { await ready; return fn(...a); };
  installHandle({
    outfit,
    tailor,
    ready,
    panel: () => ui.panel,
    stage: () => stage.value,
    preview: () => preview.value,
    commands: {
      ...Object.fromEntries(Object.entries(outfit.commands).filter(([k]) => !['open', 'toFile', 'markSaved', 'kept', 'restore'].includes(k)).map(([k, fn]) => [k, wait(fn as any)])),
      open: wait((file: any) => { const text = typeof file === 'string' ? file : JSON.stringify(file); outfit.commands.open(text); return outfit.commands.toFile(); }),
      save: wait((o: { download?: boolean } = {}) => saveFile({ download: o.download ?? false })),
      exportItems: (o: { ids?: string[]; download?: boolean; meta?: any } = {}) => runExport({ ids: o.ids ?? null, download: o.download ?? false, meta: o.meta ?? null }),
      itemsForAvatar: () => itemsForAvatar(),
      pictures: wait((o: { ids?: string[]; size?: number } = {}) => garmentPictures(o.ids ?? null, o.size ?? 256)),
      setPicture: wait((id: string, source: any, o: { scale?: number } = {}) => setPicture(id, source, o)),
      addPicture: wait(work.addPicture), changePicture: wait(work.changePicture), picturesOn: wait(work.picturesOn), saveSheet: wait(work.saveSheet), openSheet: wait(work.openSheet),
      useOnAvatar: () => useOnAvatar(),
      editing: () => hostState.value.editing,
      finishEditing: () => finishVisit(),
      cancelEditing: () => cancelVisit(),
      setView: wait(setView),
      setMotion: wait(setMotion),
      motion: () => ({ name: motion.name, steps: motion.n, t: +(motion.n * MOTION_STEP).toFixed(4) }),
      showPanel,
      presets: () => [...PRESET_IDS],
      families: () => [...FAMILY_NAMES],
    },
    host: {
      state: () => hostState.value,
      onState: (fn: (s: any) => void) => listen(() => hostState.value, fn),
      menus: () => menuData.value,
      onMenus: (fn: (m: any) => void) => listen(() => menuData.value, fn),
      catalog: () => catalog.value,
      onCatalog: (fn: (c: any) => void) => listen(() => catalog.value, fn),
      actions: Object.keys(hostActions),
      do: async (name: string, ...args: any[]) => {
        const fn = hostActions[name];
        if (!fn) throw new Error(`no action "${name}"; the actions: ${Object.keys(hostActions).join(', ')}`);
        return fn(...args);
      },
      setHost,
      host: () => ({ parts: Object.keys(host).filter((k) => (host as any)[k]) }),
    },
  });
  window.addEventListener('keydown', onKey);
  window.addEventListener('pagehide', flushKeep);
  startStage();
  takeBack = shell?.provide?.(MODULE_ID, {
    itemsForAvatar, editFromAvatar, askAuthor: () => { showPanel('export'); error.value = noAuthor; }, worn: wornOnAvatar,
    // for a host with a picture reader, with the designer in front or not (docs/item/HOST.md, "A reading")
    readingQuestion, reading: hostActions.reading, openReading: hostActions.openReading,
    nap: napOf(() => stage.value, () => ({ unsaved: unsaved.value, steps: !!os.undoLabel || !!os.redoLabel, busy: !!(visit.value || workState.busy || exportState.busy || ui.loading) })),
  }) || null;
});
onBeforeUnmount(() => {
  takeBack?.();
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('pagehide', flushKeep); flushKeep();
  touch?.dispose();
  preview.value?.dispose();
  gray?.dispose();
  stage.value?.dispose();
});
</script>

<template>
  <div class="app hs av it" :style="{ '--dock': `${dock}px` }" @dragover.prevent @drop.prevent="onDropAnywhere">
    <main :class="['hs-main', { 'left-out-top': menusHosted, 'only-stage': onlyStage }]">
      <header v-if="!menusHosted" class="hs-top">
        <MenuBar :menus="menus" />
        <div v-if="shell" class="hs-modules"><component :is="shell.switcher" /></div>
        <div v-else class="hs-title"><span>Item Designer</span></div>
        <input ref="fileInput" type="file" aria-label="Open an outfit" accept=".json,application/json" hidden @change="onFile" />
      </header>

      <div class="hs-options" role="toolbar" aria-label="What the stage shows">
        <span class="hs-opt-title"><Icon name="shirt" />Item</span>
        <div id="it-views" class="hs-seg2" role="group" aria-label="View">
          <button v-for="(v, i) in VIEWS" :id="`it-view-${v}-btn`" :key="v" type="button" :class="{ on: ui.view === v }" :title="`${(VIEW_NAMES as any)[v]} (${i + 1})`" @click="setView(v)">{{ (VIEW_NAMES as any)[v] }}</button>
        </div>
        <div id="it-motions" class="hs-seg2" role="group" aria-label="Motion">
          <button v-for="m in MOTIONS" :id="`it-motion-${m}-btn`" :key="m" type="button" :class="{ on: ui.motion === m }" :title="`${(MOTION_NAMES as any)[m]}: ${(MOTION_HELP as any)[m]}`" :aria-pressed="ui.motion === m" @click="setMotion(m)">{{ (MOTION_NAMES as any)[m] }}</button>
        </div>
        <button id="it-undo-btn" type="button" class="hs-btn" :disabled="!os.undoLabel" :title="os.undoLabel ? `Undo ${os.undoLabel} (⌘Z)` : 'Undo (⌘Z)'" @click="act.undo()"><Icon name="undo-2" /></button>
        <button id="it-redo-btn" type="button" class="hs-btn" :disabled="!os.redoLabel" :title="os.redoLabel ? `Redo ${os.redoLabel} (⇧⌘Z)` : 'Redo (⇧⌘Z)'" @click="act.redo()"><Icon name="redo-2" /></button>
        <span class="grow"></span>
        <button v-if="shell?.handle && !visit" id="it-wear-btn" type="button" class="hs-btn primary" :disabled="!os.garments.length || avatarBusy" title="The character wears this outfit, and you are back in Clothes (File › Use on Avatar)" @click="useOnAvatar"><Icon name="user-round" />Use on Avatar</button>
      </div>

      <nav class="hs-rail" aria-label="Panels">
        <button v-for="p in PANELS" :id="`it-panel-${p.id}`" :key="p.id" type="button" :class="['hs-slot', { on: ui.panel === p.id }]" :title="p.title" :aria-label="p.name" :aria-pressed="ui.panel === p.id" @click="showPanel(p.id)"><Icon :name="p.icon" /></button>
      </nav>

      <section class="hs-stage av-stage" aria-label="Stage">
        <div ref="stageHost" class="stage-canvas"></div>
        <div class="av-view-name">{{ (VIEW_NAMES as any)[ui.view] }}</div>
        <component :is="shell.visitBar" v-if="visit && shell?.visitBar" what="Shape of" :name="visit.name" :note="visit.note" :busy="visitState.busy" :error="visitState.error" :changed="visitChanged" :rest="rest.names" :rest-shown="rest.shown" @rest="setRestShown" @done="finishVisit" @cancel="cancelVisit" />
        <div v-if="ui.loading" class="stage-message">{{ ui.loading }}</div>
        <div v-else-if="ui.failed" class="stage-message warn">{{ ui.failed }}</div>
      </section>

      <div class="hs-edge" role="separator" aria-orientation="vertical" aria-label="Dock width" @pointerdown="dragEdge"></div>

      <aside class="hs-dock av-dock it-dock" :aria-label="panelName">
        <div class="hs-panel hs-right">
          <div class="hs-tabs av-dock-head"><button type="button" class="on">{{ panelName }}</button></div>
          <div class="hs-panel-body">
            <OutfitPanel v-if="ui.panel === 'outfit'" :state="os" :worn-now="!!visit" :label-of="outfit.labelOf" :findings="findings" :from-picture="fromPicture" :act="act" />
            <TailorPanel v-else-if="ui.panel === 'tailor'" :garment="selected" :label="selected ? outfit.labelOf(selected) : ''" :findings="selected ? findings(selected.id) : []" :lies="selected ? outfit.liesOf(selected.id) : null" :act="act" />
            <LookPanel v-else-if="ui.panel === 'look'" :garment="selected" :act="act" :picture="pictureTools" :picture-error="pictureError" :held="os.pictures" :work="workTools" />
            <ExportPanel v-else :form="exportForm" :licences="LICENCES" :results="exportState.results" :busy="exportState.busy" :error="exportState.error || error" :has-selected="!!selected" :has-any="!!os.garments.length" :act="exportAct" />
            <p v-if="notice && ui.panel === 'export'" class="caption it-notice">{{ notice }}</p>
          </div>
        </div>
      </aside>

      <footer class="hs-status">
        <span id="it-saved">{{ visit ? `${visit.aside.name} is put aside until you are done` : savedState }}</span>
        <span id="it-count">{{ os.garments.length }} garment{{ os.garments.length === 1 ? '' : 's' }}</span>
        <span v-if="os.undoLabel" id="it-undo-label" title="⌘Z">Undo: {{ os.undoLabel }}</span>
        <span v-if="ui.buildMs" id="it-build">built in {{ ui.buildMs }} ms</span>
        <span v-if="backendName">{{ backendName }}</span>
        <span class="msg" :class="{ warn: !!ui.failed }">{{ ui.failed || '' }}</span>
      </footer>
    </main>
  </div>
</template>
