// The open character: a .vrmxa bundle (VRMX-A) and its edit document, for the Avatar Editor's File menu and its handle.
// Ported from VRMXA Avatar Studio's character store (app/src/character/store.js: newCharacter, openCharacter,
// saveCharacter, setEdit, setEdits, undo, redo), cut down to phase 1: New (a copy of Spec), Open, Save (with the
// thumbnail and the body's measurements), Export VRM, the edit document changed with undo and redo, the eyes from
// bundled presets, each eye its own (plan §4), and the hair worn, fitted and recoloured (step 6). The mouth, the skin
// layers, the closet's other items and the database are carried as they are.
//
// It runs in a browser and in plain Node (the tests): Spec's bytes come from the caller (`spec()`), and sql.js from
// vrmx-core's own loader unless the page sets one (sqljs.js).
//
//   const store = createCharacterStore({ spec: async () => bytes });
//   await store.newCharacter({ name });             → { id, name }
//   await store.openCharacter(bytes, 'mira.vrmxa');  → { ok, error? }
//   await store.saveCharacter();                    → { bytes, fileName, size, sha256, problems }
//   store.setEdit('body.height', 0.4);               one step on the undo list (a drag of one control is one step)
//   store.setEdits([[path, value], …], 'Body: Tall'); several as one step
//   store.undo(); store.redo();                      → the step's label, or null
//   await store.setEyePreset('left', 'preset-2');    a preset on one eye ('both' for both; null: Spec's own eye)
//   store.setEyeSettings('left', { colour: [r, g, b], overlay, highlight });   one eye's settings
//   await store.wearHair(bytes, { source });          a hair item (.vrmxw) worn: added to the closet, worn (plan §5)
//   await store.takeOffHair();                       no hair
//   await store.hairClearance();                    how much of the worn hair is inside the head; pushHairOut() fixes it
//   await store.shownModel();                        what the stage loads: Spec with the hair (and pinned items) merged
//   store.editState('angry', { mouth: 'scowl' }, { band: 'high' });   an expression state's keys (VRMX-A §6.4), one step
//   store.setStateDoc('love', null);                 a state back to its fallback (nothing written for it)
//   store.state                                      what the screens show (reactive)
import { reactive, markRaw } from 'vue';
import { readBundle, writeBundle, checkBundle, createBundle, setDocument, setEntry, touchBundle, standardBase, sha256, RefusedError } from '@vrmxa-core/index.js';
import { refreshBakedEyes } from '@vrmxa-core/layers/index.js';
import { baseEyes, presetState, withPresetState, readEyes, withSideSettings, presetDefaults, presetFrom, presetProblem, picturesNamed, SIDES, stateEyesFile, stateEyesStart, intoStateFolder } from '../eyes/eyes.js';
import { newEdits, readEdits, editsForSave, editsHash, editsChangeLook, changedPaths, bakeAvatar, setEdit as setDocEdit, setEdits as setDocEdits, editLabel, faceInfo } from '@vrmxa-core/edit/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { parents } from '@vrmxa-core/math.js';
import { fitWorn, skinThroughWorn, wornApart, specContext, specContextFor, specModelFor, itemGeometry, fitMerged } from '@vrmxa-core/fit/index.js';
import { recipeOfItem, remadeOver, outfitBody } from '@vrmxa-core/outfit/index.js';
import * as closetOps from '@vrmxa-core/closet/index.js';
import { newCharacterMeta, writeShownPermissions, exportVrm as exportVrmOf, copyBundle, vrmLeavesOut } from '@vrmxa-core/character/index.js';
import { drawThumbnail } from '@vrmxa-core/character/thumbnail.js';
import { measureEdits } from '@vrmxa-core/edit/measure.js';
import { STATES, statesOf, setState, stateEyesOf, stateMouthOf, stateMouthPath, stateMouthState, stateLook, mouthPartOf, STATE_VERSION } from '@vrmxa-core/states/index.js';

/**
 * A state's document as the store keeps it (VRMX-A §6.4): without `format`, `version` and `state` (setState writes
 * them), and without empty parts (an empty band, an empty face). → the document, or null when nothing is left (the
 * state is its fallback, and nothing is written for it).
 */
export function normalizeState(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const d = cloneState(doc);
  delete d.format; delete d.version; delete d.state;
  const emptyObj = (v) => v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length;
  if (d.face) { for (const k of ['expressions', 'morphs']) if (emptyObj(d.face[k])) delete d.face[k]; if (emptyObj(d.face)) delete d.face; }
  if (d.voice && emptyObj(d.voice)) delete d.voice;
  if (d.bands) {
    for (const k of Object.keys(d.bands)) { if (d.bands[k]?.voice && emptyObj(d.bands[k].voice)) delete d.bands[k].voice; if (emptyObj(d.bands[k])) delete d.bands[k]; }
    if (emptyObj(d.bands)) delete d.bands;
  }
  return Object.keys(d).length ? d : null;
}

/**
 * A deep copy of a state's document that keeps its own eyes documents (`eyes: { file, document }`) as they are: they are
 * never changed in place, and the stage flattens each once, keyed by the document itself, so a face or voice edit
 * mustn't make them new.
 */
export function cloneState(d) {
  if (!d || typeof d !== 'object') return d;
  /** @type {any[]} */
  const docs = [];
  const mark = '\u0000eyes-document:';
  const text = JSON.stringify(d, (k, v) => (k === 'document' && v && typeof v === 'object' ? `${mark}${docs.push(v) - 1}` : v));
  return JSON.parse(text, (k, v) => (k === 'document' && typeof v === 'string' && v.startsWith(mark) ? docs[Number(v.slice(mark.length))] : v));
}

/**
 * A state's document as written, with its own eyes documents (`eyes: { file, document }`, kept inline beside the bundle)
 * named by their file alone, and those documents by path. → { doc, docs }
 */
export function splitStateDocs(d) {
  if (!d) return { doc: null, docs: {} };
  const doc = JSON.parse(JSON.stringify(d));
  /** @type {Record<string, any>} */
  const docs = {};
  for (const part of [doc, ...Object.values(doc.bands || {})]) {
    for (const key of ['eyes', 'mouth']) {
      const e = part?.[key];
      if (e && typeof e === 'object' && typeof e.file === 'string') { if (e.document) docs[e.file] = e.document; part[key] = { file: e.file }; }
    }
  }
  return { doc, docs };
}
export const splitStateEyes = splitStateDocs;

/**
 * A state's document as read, with the eyes and mouth documents it names from the bundle put inline
 * (`eyes: { file, document }`, `mouth: { file, document }`; D43, D44).
 */
export function withStateDocs(bundle, d) {
  if (!d) return d;
  const docs = { eyes: stateEyesOf(bundle, d), mouth: stateMouthOf(bundle, d) };
  const out = JSON.parse(JSON.stringify(d));
  for (const part of [out, ...Object.values(out.bands || {})]) {
    for (const key of /** @type {const} */ (['eyes', 'mouth'])) {
      const e = part?.[key];
      if (e && typeof e === 'object' && typeof e.file === 'string' && docs[key][e.file]) part[key] = { file: e.file, document: docs[key][e.file] };
    }
  }
  return out;
}
export const withStateEyes = withStateDocs;

/** A state's own mouth document's path (§6.4, D44): mouth.json, or mouth-<band>.json for a band. */
export const stateMouthFile = (state, band) => stateMouthPath(state, band ? `mouth-${band}.json` : 'mouth.json');

/** Who a new character's VRM names as its author, and the bundle's generator (VRMX-A §4.1). */
export const AUTHOR = 'VRMX Studio';
/** A closet item's `source` while it is as the wardrobe made it: a ready-made garment, or one of the person's own from their Library. */
export const WARDROBE = 'the wardrobe', LIBRARY = 'your Library';
export const GENERATOR = 'VRMX Studio for the web 0.1';

/** The reasons a file was refused, from the checker's problems (as the old studio wrote them, CHR-9). */
export function refusalText(problems) {
  const errors = (problems || []).filter((p) => p.severity === 'error');
  return errors.slice(0, 3).map((p) => `${p.where ? `${p.where}: ` : ''}${p.message}`).join(' · ') + (errors.length > 3 ? ` (and ${errors.length - 3} more)` : '');
}

/** What the edits change from Spec, by part: { face: 3, body: 2, hair: true } (hair: the drawn hair has strands). */
export function editsSummary(edits) {
  const paths = changedPaths(readEdits(newEdits()).edits, edits || {});
  const count = (p) => paths.filter((x) => x === p || x.startsWith(`${p}.`)).length;
  return { face: count('face'), body: count('body'), hair: !!edits?.hairDesign?.groups?.length };
}

/** Whether a closet entry's item carries the hair designer's document (it opens there as a project). */
const DESIGNER_DOCUMENT = 'x-xocialize.hair-editor';
function hasDesignerDocument(e) {
  return /VRMXA Hair Editor|Hair Designer/i.test(e?.origin?.tool || '') || !!e?.extensions?.[DESIGNER_DOCUMENT];
}

/**
 * What the stage shows of a closet: the hair piece and every worn item (clothes, shoes, hats, accessories), merged as a
 * save merges them (vrmx-core mergeWorn); Spec-fitted garments are fitted to the edited body by fitShown.
 */
export function shownEntries(closet) {
  const items = Array.isArray(closet?.items) ? closet.items : [];
  const worn = new Set(Array.isArray(closet?.worn?.items) ? closet.worn.items : []);
  return items.filter((e) => e.id === closet?.hair || worn.has(e.id));
}

/** Whether edits change the body the clothes are fitted to (its shape or its bones): with none, Spec-fit moves nothing. */
export function editsReshape(edits) {
  const some = (o) => !!o && Object.values(o).some((v) => (v && typeof v === 'object' ? some(v) : Number(v) !== 0 && v != null));
  return some(edits?.body) || some(edits?.face?.bones);
}

/** A file name for a character: its own when it has one, else from its name. */
export function fileNameFor(name, fileName) {
  if (fileName && /\.vrmxa$/i.test(fileName)) return fileName;
  return `${(name || 'Untitled').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Untitled'}.vrmxa`;
}

const blank = () => ({
  open: false,
  /** the character's id and its file's (VRMX-A §4.1) */
  id: null, fileId: null,
  name: '', fileName: null,
  /** the manifest's revision; 0 for a new character never saved (Save then draws its avatar.vrm) */
  revision: 0,
  /** the base it was made on, and whether it is the Spec this app carries */
  base: /** @type {null | { name: string, sha256: string, known: boolean }} */ (null),
  /** what the closet wears: the hair and the number of items */
  worn: { hair: null, items: 0 },
  /** the hair worn, as the Hair panel shows it, and the closet's hair pieces (the one worn among them) */
  hair: /** @type {null | { id: string, name: string, thumbnail: string | null, designer: boolean, source: string | null, adjust: any, model?: string, accessories?: string[], recolourOf?: string | null }} */ (null),
  hairs: /** @type {{ id: string, name: string, worn: boolean }[]} */ ([]),
  /** the closet's other items (not hair, nor a hair's accessories), worn or spare, as the Clothes panel lists them */
  clothes: /** @type {{ id: string, name: string, type: string, slot: string, worn: boolean, thumbnail: string | null, source: string | null, model: string | null }[]} */ ([]),
  // the closet's saved outfits (VRMX-A §7.4): what each holds besides the hair and what goes with it, and whether it
  // is what is worn now (`worn`: the one last saved or put on; `changed`: and something has been put on or taken off since)
  outfits: /** @type {{ id: string, name: string, items: string[], names: string[], missing: number, worn: boolean, changed: boolean }[]} */ ([]),
  /** how far worn shoes raise the figure, metres (vrmx-core wornPieces' lift) */
  lift: 0,
  /** what the stage shows of the closet, as a key: when it changes the stage loads the model again */
  shownKey: '',
  /** why the closet can't be changed here, if it can't */
  closetLock: /** @type {string | null} */ (null),
  /** sections the file has, by name (eyes, closet, animations …) */
  sections: [],
  database: false,
  /** the edit document as read: its edits, the keys not applied, and why it was refused if it was */
  edits: {}, ignored: [], refusal: null,
  /** the edit document differs from the one opened or last saved (by identity: an edit undone is not a change) */
  dirty: false,
  /** the eyes: readEyes' view of the eyes document (which preset each eye shows, and its settings), and why they can't
   * be changed here, if they can't */
  eyes: /** @type {any} */ ({ kind: 'spec', left: null, right: null, states: [] }),
  eyesLock: /** @type {string | null} */ (null),
  /** the expression states (VRMX-A §6.4) as edited: { [state]: document } for those that differ from their fallback,
   * and why they can't be changed here, if they can't */
  states: /** @type {Record<string, any>} */ ({}),
  statesLock: /** @type {string | null} */ (null),
  /** the undo and redo lists' labels, the next step last */
  history: { undo: /** @type {string[]} */ ([]), redo: /** @type {string[]} */ ([]) },
  notice: '', error: '', busy: '',
  // what the last wear of several items left off (wearItems): [{ id, name, by: { id, name } | null }], kept while it holds
  left: /** @type {{ id: string, name: string, by: { id: string, name: string } | null }[]} */ ([]),
  /** the body's measurements (vrmx-core measureEdits: the `vrm-body-measurements` document), Spec's beside them, and
   * whether a measuring is under way */
  measurements: /** @type {any} */ (null), specMeasurements: /** @type {any} */ (null), measuring: false,
  /** the last export */
  lastExport: /** @type {null | { fileName: string, size: number, notes: string[], leavesOut: string[] }} */ (null),
  /** the last save */
  lastSave: /** @type {null | { fileName: string, size: number, sha256: string, problems: { severity: string, code: string, message: string, where?: string }[] }} */ (null),
  /** counts each character shown, so the stage knows to load it again */
  opened: 0,
});

/** How long changes with the same key join into one undo step (one drag of a slider). */
export const COALESCE_MS = 1000;
/** How many steps the undo list keeps. */
export const UNDO_LIMIT = 200;

/**
 * @param {{ spec: () => Promise<Uint8Array>, download?: (bytes: Uint8Array, name: string, type?: string) => void, now?: () => number, presets?: any, thumbnail?: ((avatarVrm: Uint8Array) => Promise<Uint8Array | null>) | null }} io
 *   spec: Spec's bytes (the browser fetches models/spec.vrm; the tests read the specification's copy);
 *   download: hands a saved file to the person, skipped when absent: (bytes, fileName, type) → nothing (the browser's
 *   download, which never says how it ended), or what became of it, awaited: { saved: true, name? } (kept, under the
 *   name the person chose), { cancelled: true } or { failed: why } (the character stays as it was, not saved);
 *   now: the clock the undo list joins drags by (the tests give their own);
 *   presets: the eye presets (eyes/presets.js createPresetLibrary), none when absent;
 *   thumbnail: draws the saved character's picture (the stage's, in the browser): async (avatarVrm bytes) → PNG bytes,
 *   or null to have vrmx-core draw it (character/thumbnail.js, plain JavaScript: in Node, and when the stage can't)
 */
export function createCharacterStore({ spec, download = null, now = Date.now, presets = null, thumbnail = null } = {}) {
  const state = reactive({
    ...blank(),
    /** the face shapes Spec offers for the resting face: [{ key, group, label }] */
    morphs: [],
    /** every mouth and teeth shape Spec has, the speech shapes too (bound), for a mouth state: [{ key, group, label, bound }] */
    mouthShapes: [],
  });
  // history entries hold the edit document and the eyes document (documents are never changed in place, so an entry is
  // the documents themselves); step 6 adds the closet's state beside them. The pictures the eyes name stay out of the
  // bundle until Save (eyesPictures), so a preset chosen and undone leaves the file as it was.
  // The closet is changed in the bundle itself by vrmx-core's operations (each all or nothing), so an entry keeps the
  // closet's snapshot (closetSnapshot: its documents and files, shared bytes) and undo puts it back (restoreCloset).
  /** @typedef {{ label: string, key: string | null, at: number, doc: any, eyes: any, closet: any, states: any }} Step */
  /** @type {{ bundle: any, doc: any, savedDoc: any, skippedEdits: string | null, eyesDoc: any, savedEyesDoc: any, eyesPictures: Map<string, Uint8Array>, base: any, spec: Uint8Array | null, specSha: string | null, undo: Step[], redo: Step[], closet: any, savedCloset: any, addedHere: Set<string>, makesAgain: (entry: any) => boolean, statesDoc: Record<string, any>, savedStates: Record<string, any>, specJson: any, shownLift: number, fitParsed: any, specCtx: any, specModel: any, fitCache: Map<any, any> | null }} */
  const raw = { bundle: null, doc: null, savedDoc: null, savedName: '', spec: null, specSha: null, undo: [], redo: [], skippedEdits: null, eyesDoc: null, savedEyesDoc: null, eyesPictures: new Map(), base: null, closet: null, savedCloset: null, addedHere: new Set(), makesAgain: (e) => e.source === WARDROBE, statesDoc: {}, savedStates: {}, specJson: null, shownLift: 0, fitParsed: null, specCtx: null, specModel: null, fitCache: null };
  /** the presets loaded so far (readEyes reads each layer's own strength from them) */
  let loadedPresets = [];

  async function specBytes() {
    if (!raw.spec) {
      const bytes = await spec();
      raw.spec = markRaw(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      raw.specSha = await sha256(raw.spec);
      raw.specJson = markRaw(parseGlb(raw.spec).json);
      const info = faceInfo(raw.specJson).morphs;
      state.morphs = info.filter((m) => !m.bound).map(({ key, group, label }) => ({ key, group, label }));
      state.mouthShapes = info.filter((m) => m.group === 'MTH' || m.group === 'HA').map(({ key, group, label, bound }) => ({ key, group, label, bound: !!bound }));
    }
    return raw.spec;
  }

  function takeDoc(doc) {
    raw.doc = doc;
    const r = readEdits(doc);
    state.edits = r.edits;
    state.ignored = r.ignored;
    // an edit document vrmx-core skipped (newer than it reads) is kept in the file as it is; nothing may replace it
    state.refusal = r.refused || raw.skippedEdits;
    showDirty();
    remeasureSoon();
  }
  function showDirty() {
    state.dirty = state.revision === 0 || raw.doc !== raw.savedDoc || raw.eyesDoc !== raw.savedEyesDoc || raw.closet !== raw.savedCloset || raw.statesDoc !== raw.savedStates || state.name !== raw.savedName;
  }
  /** The expression states as now edited (documents never changed in place). */
  function takeStates(states) {
    raw.statesDoc = states;
    state.states = states;
    showDirty();
  }
  /** The closet as it now stands in the bundle (after a closet operation, an undo, an open). */
  function takeCloset(snap) {
    raw.closet = snap;
    describe(raw.bundle);
    showDirty();
  }
  function takeEyes(eyes) {
    raw.eyesDoc = eyes;
    state.eyes = readEyes(eyes, loadedPresets);
    showDirty();
  }
  /** The base's eye targets and art (from Spec), measured once. */
  async function base() {
    if (!raw.base) raw.base = baseEyes(await specBytes());
    return raw.base;
  }

  function resetHistory() {
    raw.undo = [];
    raw.redo = [];
    raw.leftOff = new Map(); // what a wear left off, by item: kept for the character's session, said while it is so
    showHistory();
  }
  // clothes, of a closet's entries: what outfits hold (VRMX-A §7.3, D47). The rule is vrmx-core's: not a hair, and
  // not what goes with one (VRMX-W §11 withHair)
  const isClothes = closetOps.inOutfits;
  function showHistory() {
    state.history = { undo: raw.undo.map((e) => e.label), redo: raw.redo.map((e) => e.label) };
  }

  function describe(b) {
    const closet = b.docs.closet;
    state.worn = { hair: closet?.hair ?? null, items: closet?.worn?.items?.length ?? 0 };
    const items = Array.isArray(closet?.items) ? closet.items : [];
    const e = items.find((x) => x.id === closet?.hair) || null;
    const wornIds = new Set(closet?.worn?.items || []);
    const root = e?.origin?.recolourOf || e?.id; // a recolour wears the accessories of the hair it was made from
    const withIt = e ? items.filter((x) => (x.origin?.withHair === root || x.origin?.withHair === e.id) && wornIds.has(x.id)).map((x) => x.name) : [];
    state.hair = e ? { id: e.id, model: e.model, name: e.name, thumbnail: e.thumbnail || null, designer: hasDesignerDocument(e), source: e.source ?? null, adjust: e.fitting?.adjust || null, accessories: withIt, recolourOf: e.origin?.recolourOf ?? null } : null;
    state.hairs = items.filter((x) => x.slot === 'hair').map((x) => ({ id: x.id, name: x.name, worn: x.id === closet?.hair }));
    // what a wear left off is said while it is so: the item still a spare, and what took its place still worn. Read
    // from the closet each time, so Undo and Redo, and wearing something else, say what is true then
    const left = [...(raw.leftOff?.values() || [])].filter((l) => items.some((x) => x.id === l.id) && !wornIds.has(l.id) && (!l.by || wornIds.has(l.by.id)));
    if (left.length || state.left.length) state.left = left;
    state.clothes = items.filter(isClothes).map((x) => ({ id: x.id, name: x.name, type: x.type, slot: x.slot, worn: wornIds.has(x.id), thumbnail: x.thumbnail || null, source: x.source ?? null, model: x.model || null, origin: x.origin || null,
      // asMade: nobody changed it since the wardrobe made it; kept: an outfit has it
      asMade: asMade(x), kept: (closet?.outfits || []).some((o) => (o.items || []).includes(x.id)) }));
    // a saved outfit is clothes: the hair and what goes with a hair are not part of one. Whether the look still
    // matches the outfit worn is vrmx-core's to say (the clothes and their states)
    const clothesIds = (ids) => (ids || []).filter((id) => isClothes(items.find((x) => x.id === id))).sort();
    const status = closetOps.outfitStatus(closet);
    state.outfits = (Array.isArray(closet?.outfits) ? closet.outfits : []).map((o) => {
      const own = clothesIds(o.items), on = closet?.worn?.outfit === o.id;
      return { id: o.id, name: o.name, items: own, names: own.map((id) => items.find((x) => x.id === id)?.name || id), missing: (o.items || []).filter((id) => !items.some((x) => x.id === id)).length, worn: on, changed: on && status.outfit === o.id && status.changed };
    });
    state.shownKey = JSON.stringify(shownEntries(closet).map((x) => [x.id, x.model]));
    state.sections = Object.entries(b.docs).filter(([, v]) => v != null).map(([k]) => k).sort();
    state.database = !!b.manifest.database;
  }

  /** A new character from Spec. body: the body sliders it starts with (a published figure's values), as part of how it begins: nothing to undo. */
  async function newCharacter({ name = 'Untitled', body = null } = {}) {
    state.error = '';
    state.busy = 'Making a new character…';
    try {
      const s = await specBytes();
      const doc = { ...newEdits({ madeOn: raw.specSha }), body: { ...(body || {}) } };
      // a new character starts with nothing allowed until the person chooses it (as the old studio's did, LIC-3)
      const avatar = bakeAvatar(s, doc, { meta: newCharacterMeta({ name, authors: [AUTHOR] }), metaMode: 'replace' }).bytes;
      raw.bundle = markRaw(createBundle({ avatar, base: standardBase('human'), generator: GENERATOR }));
      Object.assign(state, blank(), { specMeasurements: state.specMeasurements,
        open: true, id: raw.bundle.manifest.id, fileId: raw.bundle.manifest.fileId, name, revision: 0,
        base: { name: 'Spec', sha256: raw.specSha, known: true },
        dirty: true, notice: 'A new character, made from Spec. Nothing is saved yet.', opened: state.opened + 1,
      });
      raw.closet = raw.savedCloset = closetOps.closetSnapshot(raw.bundle);
      raw.addedHere = new Set();
      state.closetLock = null;
      describe(raw.bundle);
      raw.savedDoc = null;
      raw.savedName = state.name;
      raw.skippedEdits = null;
      raw.savedEyesDoc = null;
      raw.eyesPictures = new Map();
      state.eyesLock = null;
      takeEyes(null);
      raw.savedStates = {};
      state.statesLock = null;
      takeStates(raw.savedStates);
      takeDoc(doc);
      resetHistory();
      return { id: state.id, name };
    } finally {
      state.busy = '';
    }
  }

  async function openCharacter(bytes, fileName = 'character.vrmxa') {
    state.error = '';
    state.busy = `Opening ${fileName}…`;
    try {
      const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      let bundle;
      try {
        bundle = await readBundle(u8);
      } catch (e) {
        const why = e instanceof RefusedError ? refusalText(e.problems) : e?.message || String(e);
        state.error = `${fileName} was not opened: ${why}`;
        return { ok: false, error: state.error };
      }
      await specBytes();
      raw.bundle = markRaw(bundle);
      const baseSha = bundle.manifest.base?.sha256;
      Object.assign(state, blank(), { specMeasurements: state.specMeasurements,
        open: true, id: bundle.manifest.id, fileId: bundle.manifest.fileId, name: bundle.manifest.title || 'Untitled', fileName,
        revision: bundle.manifest.revision,
        base: { name: bundle.manifest.base?.name || 'Spec', sha256: baseSha, known: baseSha === raw.specSha },
        opened: state.opened + 1,
      });
      raw.closet = raw.savedCloset = closetOps.closetSnapshot(bundle);
      raw.addedHere = new Set();
      const skippedCloset = (bundle.skipped || []).find((x) => x.section === 'closet' || x.section === 'animations');
      state.closetLock = skippedCloset ? `${skippedCloset.reason}; what it wears stays in the file as it is` : null;
      describe(bundle);
      const doc = bundle.docs.edits || newEdits({ madeOn: raw.specSha });
      const skipped = (bundle.skipped || []).find((x) => x.section === 'edits' || x.section === 'appearance');
      raw.skippedEdits = skipped ? `${skipped.reason}; the character opens without its edits, which stay in the file as they are` : null;
      raw.savedDoc = doc;
      raw.savedName = state.name;
      // the eyes: a document vrmx-core skipped (newer than it reads, or in a newer appearance section) stays as it is
      const skippedEyes = (bundle.skipped || []).find((x) => x.section === 'eyes' || x.section === 'appearance');
      raw.savedEyesDoc = bundle.docs.eyes || null;
      raw.eyesPictures = new Map();
      state.eyesLock = skippedEyes ? `${skippedEyes.reason}; its eyes stay in the file as they are`
        : (raw.savedEyesDoc && presetProblem(raw.savedEyesDoc)) ? `presets can't go on its eyes: ${presetProblem(raw.savedEyesDoc)}` : null;
      takeEyes(raw.savedEyesDoc);
      // the expression states: kept as the file has them; one newer than vrmx-core reads locks them all, saved back as
      // they are
      const files = statesOf(bundle);
      const newer = Object.entries(files).find(([, d]) => Number.isInteger(d?.version) && d.version > STATE_VERSION);
      const skippedLook = (bundle.skipped || []).find((x) => x.section === 'appearance');
      state.statesLock = skippedLook ? `${skippedLook.reason}; its expression states stay in the file as they are`
        : newer ? `the ${newer[0]} state is version ${newer[1].version}, newer than this app reads; the states stay in the file as they are` : null;
      raw.savedStates = Object.fromEntries(Object.entries(files).map(([k, d]) => [k, normalizeState(withStateDocs(bundle, d))]).filter(([, d]) => d));
      takeStates(raw.savedStates);
      takeDoc(doc);
      resetHistory();
      const notes = [];
      if (!state.base.known) notes.push(`It was made on another base (${(baseSha || '').slice(0, 12)}…); its edits are shown on the Spec this app carries.`);
      if (state.refusal) notes.push(state.refusal);
      if (state.ignored.length) notes.push(`Not applied, kept as they are: ${state.ignored.join(', ')}.`);
      if (bundle.upgradedFrom) notes.push(`Brought forward from bundle version ${bundle.upgradedFrom}.`);
      state.notice = notes.join(' ') || `Opened ${fileName}.`;
      return { ok: true, id: state.id, name: state.name };
    } finally {
      state.busy = '';
    }
  }

  // ---- the look written into a bundle (Save, Export VRM) -------------------------------------------------------------
  // Unsaved edits and eyes live beside the bundle (raw.doc, raw.eyesDoc, raw.eyesPictures) until Save: this writes them
  // into `b` (the bundle itself on Save, a copy for an export) and draws avatar.vrm again when the look changed.
  // → { lookChanged, eyesChanged }
  async function writeLook(b) {
    // corrections kept the pre-0.31 way move into the clips' fields (VRMX-A §8.4) before writing, as the old studio did
    await (await import('@vrmxa-core/anim/index.js')).migrateCorrections(b);
    const s = await specBytes();
    // The edit document is written only when it was edited here (or is new): editsForSave stamps this editor's name
    // in it, so writing an unedited one back changes its hash, which avatar.of and measurements.of record, and the
    // file would come back with avatar.vrm drawn again and its measurements stale for nothing.
    const editsDirty = state.revision === 0 || raw.doc !== raw.savedDoc;
    if (!state.refusal && editsDirty && (b.docs.edits || editsChangeLook(state.edits) || state.revision === 0)) {
      setDocument(b, 'edits', editsForSave(raw.doc, { editor: GENERATOR, madeOn: raw.specSha }));
    }
    // the eyes, when changed here: the pictures they name go in, the finished textures are made again, and those the
    // old document named that nothing names now come out (avatar.of has no hash for the eyes, so the store tells)
    const eyesChanged = !state.eyesLock && raw.eyesDoc !== raw.savedEyesDoc;
    if (eyesChanged) {
      const before = picturesNamed(b.docs.eyes);
      if (raw.eyesDoc) {
        for (const p of picturesNamed(raw.eyesDoc)) {
          if (b.entries.has(p)) continue;
          const bytes = raw.eyesPictures.get(p);
          if (!bytes) throw new Error(`the eyes name a picture this file doesn't have: ${p}`);
          setEntry(b, p, bytes);
        }
        setDocument(b, 'eyes', raw.eyesDoc);
        await refreshBakedEyes(b);
      } else setDocument(b, 'eyes', null);
      const used = new Set(['eyes', 'mouth', 'skin'].flatMap((r) => [...picturesNamed(b.docs[r])]));
      for (const p of before) if (!used.has(p)) setEntry(b, p, null);
    }
    // the expression states changed here: each one written, or taken out when it is back to its fallback. avatar.of has
    // no hash for them (their faces are in avatar.vrm), so the store tells that avatar.vrm must be drawn again
    let statesChanged = false;
    if (!state.statesLock && raw.statesDoc !== raw.savedStates) {
      for (const st of STATES) {
        const now = raw.statesDoc[st] ?? null, was = raw.savedStates[st] ?? null;
        if (JSON.stringify(now) === JSON.stringify(was)) continue;
        // a state's own eyes documents go in when they changed here, with the pictures they name that the file hasn't
        const { doc: written, docs } = splitStateDocs(now), { docs: wasDocs } = splitStateDocs(was);
        /** @type {Record<string, any>} */
        const files = {};
        for (const [path, ed] of Object.entries(docs)) {
          if (JSON.stringify(ed) === JSON.stringify(wasDocs[path])) continue;
          files[path] = ed;
          for (const p of picturesNamed(ed)) {
            if (b.entries.has(p) || files[p]) continue;
            const bytes = raw.eyesPictures.get(p);
            if (!bytes) throw new Error(`the ${st} state's eyes name a picture this file doesn't have: ${p}`);
            files[p] = bytes;
          }
        }
        await setState(b, st, written, { files });
        statesChanged = true;
      }
    }
    const renamed = state.name !== raw.savedName;
    if (renamed) b.manifest.title = state.name;
    const lookChanged = state.revision === 0 || renamed || eyesChanged || statesChanged || !(await closetOps.avatarIsCurrent(b));
    if (lookChanged) await closetOps.redrawAvatar(b, { spec: s, meta: { name: state.name } });
    return { lookChanged, eyesChanged, statesChanged };
  }

  // ---- the body's measurements (VRMX-A §6, FITTING.md §4) --------------------------------------------------------------
  // Spec with the body's edits, measured by vrmx-core (about 0.2 s), again a moment after the body changes. On Save they
  // go into the file when it has none or they are of another base or edit document; `of.edits` names the edit document
  // as the bundle stores it. Not for a locked edit document or another base: measureEdits measures Spec.
  let measureTimer = null, measureRun = 0, measuredDoc = null, measuredKey = null;
  const canMeasure = () => state.open && !state.refusal && state.base?.known !== false;
  const bodyKey = () => JSON.stringify(state.edits?.body || {});
  function remeasureSoon(delay = 600) {
    if (!canMeasure() || (bodyKey() === measuredKey && state.measurements)) return;
    clearTimeout(measureTimer);
    measureTimer = setTimeout(() => { measureNow().catch(() => {}); }, delay);
  }
  /** Measure the body now (the newest run wins). → the measurements document, or null */
  async function measureNow() {
    clearTimeout(measureTimer);
    if (!canMeasure()) return null;
    const run = ++measureRun;
    const doc = raw.doc, key = bodyKey();
    state.measuring = true;
    try {
      const s = await specBytes();
      if (!state.specMeasurements) state.specMeasurements = markRaw(await measureEdits(s, null));
      const m = await measureEdits(s, doc);
      if (run !== measureRun) return state.measurements;
      state.measurements = markRaw(m);
      measuredDoc = doc;
      measuredKey = key;
      return m;
    } finally {
      if (run === measureRun) state.measuring = false;
    }
  }
  // the measurements for a Save: those taken of this body, else taken now; with `of` naming what the file stores
  async function measurementsFor(b) {
    if (!canMeasure()) return null;
    const m = measuredDoc === raw.doc && measuredKey === bodyKey() && state.measurements ? state.measurements : await measureNow();
    if (!m) return null;
    return { ...m, of: { base: raw.specSha, edits: b.docs.edits ? await editsHash(b.docs.edits) : null } };
  }

  /**
   * Save the character as a .vrmxa: the edit document, avatar.vrm drawn again when the look changed (a new character,
   * or one whose avatar.vrm no longer matches its edits and closet) with its thumbnail, the measurements when the file's
   * are missing or of another body, the permissions as shown, a new revision; then vrmx-core's checker on the bytes
   * written. → { bytes, fileName, size, sha256, problems }
   */
  async function saveCharacter({ download: give = true, hand = download } = {}) {
    if (!state.open) throw new Error('no character is open');
    state.error = '';
    state.busy = 'Saving…';
    const b = raw.bundle;
    const start = { bundle: copyBundle(b), doc: raw.doc, eyes: raw.eyesDoc, states: raw.statesDoc, closet: raw.closet, name: state.name };
    try {
      const { bytes, problems, lookChanged, eyesChanged } = await written(b);
      let fileName = fileNameFor(state.name, state.fileName);
      const kept = give && hand ? answerOf(await hand(bytes, fileName)) : null;
      if (kept && !kept.saved) {
        putBack(b, start);
        if (kept.failed) throw new Error(kept.failed);
        state.notice = '';
        return { cancelled: true };
      }
      if (kept?.name) fileName = kept.name;
      const result = {
        bytes, fileName, size: bytes.length, sha256: await sha256(bytes), redrawn: lookChanged, problems,
      };
      // what was saved is what it was when Save began: a change made while the person chose a place is still unsaved
      raw.savedDoc = start.doc;
      raw.savedName = start.name;
      raw.savedStates = start.states;
      // Save may change what the closet's snapshot holds (corrections moved into the clips' fields): the closet as
      // saved is the bundle's now, and the steps before keep theirs
      if (raw.closet === start.closet) raw.closet = raw.savedCloset = closetOps.closetSnapshot(b);
      else raw.savedCloset = start.closet;
      if (eyesChanged) { raw.savedEyesDoc = b.docs.eyes || null; if (raw.eyesDoc === start.eyes) takeEyes(raw.savedEyesDoc); }
      Object.assign(state, { revision: b.manifest.revision, fileName, notice: `Saved ${fileName} (revision ${b.manifest.revision}).` });
      showDirty();
      state.lastSave = { fileName, size: result.size, sha256: result.sha256, problems: result.problems };
      return result;
    } catch (e) {
      putBack(b, start);
      state.error = `Not saved: ${e?.message || e}`;
      throw e;
    } finally {
      state.busy = '';
    }
  }

  /**
   * The character's file as Save would write it now. Nothing of the character changes: it isn't saved, and keeps its revision and its undo list.
   * → { id, bytes, fileName, problems (vrmx-core's findings), avatar (the avatar.vrm in it), picture (its thumbnail, a PNG, or null) }
   */
  async function fileNow() {
    if (!state.open) throw new Error('no character is open');
    const b = copyBundle(raw.bundle), { bytes, problems } = await written(b);
    return { id: b.manifest.id, bytes, fileName: fileNameFor(state.name, state.fileName), problems, picture: b.entries.get(b.manifest.thumbnail || 'thumbnail.png') ?? null, avatar: b.entries.get(b.manifest.avatar?.file || 'avatar.vrm') };
  }

  // a bundle's look, picture, measurements and permissions written, and the bundle with them. → { bytes, problems, lookChanged, eyesChanged }
  async function written(b) {
    const { lookChanged, eyesChanged } = await writeLook(b);
    // the thumbnail, when the look changed or the file has none (VRMX-A §3.3): the stage's picture where it shows the
    // saved look, else vrmx-core's own drawing of avatar.vrm; a picture that can't be made never stops the Save
    if (lookChanged || !b.entries.has(b.manifest.thumbnail || 'thumbnail.png')) {
      const avatar = b.entries.get(b.manifest.avatar?.file || 'avatar.vrm');
      let pic = null;
      try { pic = (thumbnail && (await thumbnail(avatar))) || drawThumbnail(avatar, { size: 512 }); } catch { pic = null; }
      if (!pic) { try { pic = drawThumbnail(avatar, { size: 512 }); } catch { pic = null; } }
      if (pic) { setEntry(b, 'thumbnail.png', pic); b.manifest.thumbnail = 'thumbnail.png'; }
    }
    // the measurements, when the file's are missing or not of this base and edit document
    const had = b.docs.measurements;
    const editsSha = b.docs.edits ? await editsHash(b.docs.edits) : null;
    if (canMeasure() && !(had?.of?.base === raw.specSha && (had.of.edits ?? null) === editsSha)) {
      const m = await measurementsFor(b);
      if (m) setDocument(b, 'measurements', m);
    }
    // permissions never chosen and taken over from Spec are written as shown: nothing allowed (VRMX-A §5.3)
    writeShownPermissions(b);
    // `revision` counts saves, from 1 (VRMX-A §4): a character never saved is at none yet (createBundle starts at 1)
    if (state.revision === 0) b.manifest.revision = 0;
    touchBundle(b, { now: new Date(now()).toISOString() });
    const bytes = await writeBundle(b);
    return { bytes, problems: (await checkBundle(bytes)).map(({ severity, code, message, where }) => ({ severity, code, message, where })), lookChanged, eyesChanged };
  }

  // what a download said became of the file; null when it said nothing (a browser's download)
  const answerOf = (a) => (a && typeof a === 'object' && (a.saved || a.cancelled || a.failed) ? a : null);

  // A Save that was not kept: the bundle as it was before (its documents, pictures, avatar.vrm and revision), so the
  // next Save does all of it again; a closet changed meanwhile is put on it, as an undo puts one back.
  function putBack(b, { bundle: was, closet }) {
    if (raw.bundle !== b) return;
    Object.assign(b, { manifest: was.manifest, entries: was.entries, docs: was.docs, database: was.database });
    if (raw.closet !== closet) closetOps.restoreCloset(b, raw.closet);
  }

  /**
   * Export a plain VRM 1.0 of the character as it is now, saved or not (VRMX-A §2 rule 8): its look written into a copy
   * of the bundle and drawn (vrmx-core exportVrm, checked by its model checker). Nothing of the character changes: not
   * its revision, its undo list or whether it is saved. forSharing leaves out the worn pieces that may not be passed on.
   * → { bytes, fileName, size, notes (vrmx-core's: permissions, pieces left out), leavesOut (what a VRM can't carry) }
   */
  async function exportVrm({ forSharing = false, download: give = true } = {}) {
    if (!state.open) throw new Error('no character is open');
    state.error = '';
    state.busy = 'Exporting a VRM…';
    try {
      const work = copyBundle(raw.bundle);
      await writeLook(work);
      const r = await exportVrmOf(work, { spec: await specBytes(), forSharing });
      let fileName = fileNameFor(state.name, state.fileName).replace(/\.vrmxa$/i, '.vrm');
      const leavesOut = vrmLeavesOut(work);
      const notes = [...r.notes, ...r.leftOut.map((x) => `Left out: ${x.name} (${x.why}).`)];
      const kept = give && download ? answerOf(await download(r.bytes, fileName, 'model/gltf-binary')) : null;
      if (kept?.failed) throw new Error(kept.failed);
      if (kept && !kept.saved) { state.notice = ''; return { cancelled: true }; }
      if (kept?.name) fileName = kept.name;
      state.lastExport = { fileName, size: r.bytes.length, notes, leavesOut };
      state.notice = `Exported ${fileName}.${notes.length ? ` ${notes.join(' ')}` : ''}`;
      return { bytes: r.bytes, fileName, size: r.bytes.length, notes, leavesOut };
    } catch (e) {
      state.error = `Not exported: ${e?.message || e}`;
      throw e;
    } finally {
      state.busy = '';
    }
  }

  // ---- editing, undo and redo (the old studio's CHR-11) -------------------------------------------------------------
  function canEdit() {
    if (!state.open) throw new Error('no character is open');
    if (state.refusal) throw new Error(`its edits can't be changed: ${state.refusal}`);
  }

  // a step on the undo list, before the change; changes with the same key within COALESCE_MS join the last step
  let one = null; // the step that several changes are joined in (asOne): { label, step }
  function record(label, key) {
    if (one?.step) return; // it holds how everything was before the first of them
    const t = now();
    const last = raw.undo[raw.undo.length - 1];
    if (!one && last && key && last.key === key && t - last.at < COALESCE_MS && !raw.redo.length) { last.at = t; return; }
    const step = { label: one?.label ?? label, key: one ? null : key, at: t, doc: raw.doc, eyes: raw.eyesDoc, closet: raw.closet, states: raw.statesDoc, name: state.name };
    raw.undo.push(step);
    if (one) one.step = step;
    if (raw.undo.length > UNDO_LIMIT) raw.undo.shift();
    raw.redo = [];
    showHistory();
  }

  function take(doc, label, key, eyes = raw.eyesDoc, states = raw.statesDoc) {
    if (JSON.stringify(doc) === JSON.stringify(raw.doc) && JSON.stringify(eyes) === JSON.stringify(raw.eyesDoc) && JSON.stringify(states) === JSON.stringify(raw.statesDoc)) return false;
    record(label, key);
    if (states !== raw.statesDoc) takeStates(states);
    if (eyes !== raw.eyesDoc) takeEyes(eyes);
    if (doc !== raw.doc) takeDoc(doc);
    return true;
  }

  /**
   * Change one edit: a path in the edit document (`body.height`, `face.shapes.noseSize`, `face.colors.skin`,
   * `face.headShape`, `face.morphs.EYE_Joy`); null puts it back to Spec's own. Stored clamped to its range. One step on
   * the undo list; changes of the same path within a second join it (one drag), unless `coalesce` gives another key
   * (false: never join). → whether the document changed. Throws on a path or value that is not an edit.
   */
  function setEdit(path, value, { label, coalesce } = {}) {
    canEdit();
    const p = Array.isArray(path) ? path.join('.') : path;
    const doc = setDocEdit(raw.doc, p, value);
    return take(doc, label || editLabel(p), coalesce === undefined ? p : coalesce || null);
  }

  /** Several edits as one step (a starting figure, a reset): [[path, value], …]. → whether the document changed. */
  function setEdits(changes, label = 'Edits') {
    canEdit();
    return take(setDocEdits(raw.doc, changes), label, null);
  }

  /** What the character is called: in her file, in a VRM made of her, and as the name of a file not saved yet. One undo step. → whether it changed */
  function rename(name) {
    if (!state.open) throw new Error('no character is open');
    const called = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!called) throw new Error('a character needs a name');
    if (called === state.name) return false;
    record(`Name her ${called}`, null);
    state.name = called;
    showDirty();
    return true;
  }

  /**
   * Everything that `run` changes, as one step on the undo list. The page is kept from changing anything meanwhile (its `busy`). What was changed before `run` throws stays, as that step.
   * label: the step's name, or what gives it once all is done. → what `run` gives
   * @param {string | (() => string)} label @param {() => Promise<any>} run
   */
  async function asOne(label, run) {
    if (one) throw new Error('something is being changed already');
    const mine = one = { label: typeof label === 'string' ? label : '', step: /** @type {any} */ (null) };
    try { return await run(); } finally {
      one = null;
      if (mine.step && typeof label !== 'string') { mine.step.label = label(); showHistory(); }
    }
  }
  /** Whether the last change rests: a slider still being drawn joins its changes into one step. */
  const settled = () => { const last = raw.undo[raw.undo.length - 1]; return !last?.key || now() - last.at >= COALESCE_MS; };
  /** How the character is now, to be asked later whether it still is (`stillIs`). */
  const asItIs = () => [raw.bundle, raw.doc, raw.eyesDoc, raw.statesDoc, raw.closet, state.name];
  const stillIs = (was) => asItIs().every((x, i) => x === was[i]);
  let marked = null, marks = 0;
  /** Who is open and how the character is now, as a word that is another one after every change. → { id, mark }, or null when none is open */
  const marking = () => { if (!state.open) return null; if (!marked || !stillIs(marked)) { marked = asItIs(); marks++; } return { id: raw.bundle.manifest.id, mark: String(marks) }; };

  // the documents and the closet as a step had them
  function goTo(e) {
    if (e.closet !== raw.closet) { closetOps.restoreCloset(raw.bundle, e.closet); takeCloset(e.closet); }
    state.name = e.name;
    takeEyes(e.eyes);
    takeStates(e.states);
    takeDoc(e.doc);
  }

  /** Take the last step back. → its label, or null when there is none. */
  function undo() {
    const e = raw.undo.pop();
    if (!e) return null;
    raw.redo.push({ label: e.label, key: null, at: 0, doc: raw.doc, eyes: raw.eyesDoc, closet: raw.closet, states: raw.statesDoc, name: state.name });
    goTo(e);
    showHistory();
    return e.label;
  }

  /** Do the last step taken back again. → its label, or null. */
  function redo() {
    const e = raw.redo.pop();
    if (!e) return null;
    raw.undo.push({ label: e.label, key: null, at: 0, doc: raw.doc, eyes: raw.eyesDoc, closet: raw.closet, states: raw.statesDoc, name: state.name });
    goTo(e);
    showHistory();
    return e.label;
  }

  // ---- the eyes (plan §4) ----------------------------------------------------------------------------------------
  function canEditEyes() {
    if (!state.open) throw new Error('no character is open');
    if (state.eyesLock) throw new Error(`its eyes can't be changed here: ${state.eyesLock}`);
  }
  const sidesOf = (side) => (side === 'both' ? SIDES : SIDES.includes(side) ? [side] : (() => { throw new Error(`an eye is left, right or both, not ${side}`); })());
  const presetName = (id) => presets?.list.find((p) => p.id === id)?.name || loadedPresets.find((p) => p.id === id)?.name || id;
  /**
   * What each eye is to show: the preset `id` on `sides`, and on the other one what it has. That is read from the document itself where it isn't a bundled one: a design of the person's own may have been
   * painted on since, or isn't in this app.
   * @param {any} doc
   * @param {string[]} sides
   * @param {string | null} id
   */
  async function eyeChoice(doc, sides, id) {
    const now = readEyes(doc, loadedPresets);
    const choice = {};
    for (const s of SIDES) {
      const kept = !sides.includes(s), pick = kept ? now[s]?.preset ?? null : id;
      if (pick == null) { choice[s] = null; continue; }
      if (kept && !presets.isBundled(pick)) { choice[s] = { preset: presetFrom(doc, s, eyePicture), colour: now[s].colour, overlay: 1, highlight: 1 }; continue; }
      const p = await presets.load(pick);
      if (!loadedPresets.includes(p)) loadedPresets = [...loadedPresets.filter((x) => x.id !== p.id), p];
      choice[s] = { preset: p, ...(kept ? { colour: now[s].colour, overlay: now[s].overlay ?? 1, highlight: now[s].highlight ?? 1 } : presetDefaults(p)) };
    }
    return choice;
  }
  const eyePicture = (path) => raw.eyesPictures.get(path) || raw.bundle?.entries.get(path) || null;

  /**
   * Put a preset on an eye ('left', 'right' or 'both'), a bundled one or a design of the person's own (`presets.add`), or Spec's own eye (null). The eye takes the preset's
   * colour and its overlays at full strength; the other eye keeps what it has. The edit document's iris and eye-white
   * tints go back to white in the same step (with layered eyes the colour is the preset's, plan §4). One undo step.
   * @param {string} side
   * @param {string | null} id
   * @param {{ also?: [string, any][], label?: string | null }} [opts]
   * → whether anything changed
   */
  async function setEyePreset(side, id, { also = [], label = null } = {}) {
    canEditEyes();
    if (id != null && !presets) throw new Error('no eye presets in this build');
    const choice = await eyeChoice(raw.eyesDoc, sidesOf(side), id);
    const b = await base();
    const made = await presetState(choice, b);
    for (const [path, bytes] of made?.pictures || []) raw.eyesPictures.set(path, bytes);
    canEditEyes(); // a file opened meanwhile
    const eyes = withPresetState(raw.eyesDoc, made, b);
    // the tints the layered colour replaces
    let doc = raw.doc;
    if (made && !state.refusal) for (const role of ['irisL', 'irisR', 'eyeWhite']) if (doc?.face?.colors?.[role]) doc = setDocEdit(doc, `face.colors.${role}`, null);
    // edits that go with it in the same step (the Eyes panel's reset puts the iris size back too)
    if (also.length) { if (state.refusal) throw new Error(`its edits can't be changed: ${state.refusal}`); doc = setDocEdits(doc, also); }
    const who = side === 'both' ? 'Eyes' : side === 'left' ? 'Left eye' : 'Right eye';
    return take(doc, label || `${who}: ${id == null ? 'Spec' : presetName(id)}`, null, eyes);
  }

  /**
   * Change an eye's settings ('left', 'right' or 'both'): { colour: [r, g, b], overlay: 0 … 1, highlight: 0 … 1 }. One
   * undo step; the same setting changed again within a second joins it (one drag). → whether anything changed
   */
  function setEyeSettings(side, changes, { label, coalesce } = {}) {
    canEditEyes();
    let eyes = raw.eyesDoc;
    if (!eyes) throw new Error('the eyes are Spec\'s own: choose a preset first');
    for (const s of sidesOf(side)) eyes = withSideSettings(eyes, s, changes, loadedPresets);
    const what = Object.keys(changes)[0];
    const name = { colour: 'iris colour', overlay: 'shading strength', highlight: 'highlight strength' }[what] || what;
    const who = side === 'both' ? 'Eyes' : side === 'left' ? 'Left eye' : 'Right eye';
    return take(raw.doc, label || `${who}: ${name}`, coalesce === undefined ? `eyes.${side}.${Object.keys(changes).join(',')}` : coalesce || null, eyes);
  }

  // ---- the expression states (VRMX-A §6.4; the plan's step 3) ------------------------------------------------------
  // Each state's document beside the bundle until Save, as the eyes are: only the states that differ from their
  // fallback are kept, and Save writes those changed here (vrmx-core setState) and takes out those set back.
  function canEditStates() {
    if (!state.open) throw new Error('no character is open');
    if (state.statesLock) throw new Error(`its expression states can't be changed here: ${state.statesLock}`);
  }
  const stateWord = (name) => name.charAt(0).toUpperCase() + name.slice(1);
  function checkState(name) { if (!STATES.includes(name)) throw new Error(`"${name}" is not one of the seven expression states (${STATES.join(', ')})`); }

  /**
   * Replace a state's whole document (null: back to its fallback). One undo step; the same key within a second joins
   * it. → whether anything changed
   * @param {string} name
   * @param {any} doc
   * @param {{ label?: string, coalesce?: string | false | null }} [opts]
   */
  function setStateDoc(name, doc, { label, coalesce } = {}) {
    canEditStates();
    checkState(name);
    const d = normalizeState(doc);
    const ordered = withStateDoc(name, d);
    return take(raw.doc, label || `${stateWord(name)}: ${d ? 'changed' : 'back to its fallback'}`, coalesce === undefined ? null : coalesce || null, raw.eyesDoc, ordered);
  }

  // the states with one state's (normalized) document put in, or taken out (null), in §6.4's order
  function withStateDoc(name, d) {
    const states = { ...raw.statesDoc };
    if (d) states[name] = d; else delete states[name];
    return Object.fromEntries(STATES.filter((x) => x in states).map((x) => [x, states[x]]));
  }

  /**
   * Change some of a state's keys (`face`, `eyes`, `mouth`, `blush`, `voice`, `slot`), its own or a band's ('low',
   * 'high'): a value sets the key, `undefined` takes it out (the state's own: the fallback's; a band's: the state's
   * own), and `null`, in a band only, removes the part within the band. One undo step; the same keys changed again
   * within a second join it (one drag). → whether anything changed
   * @param {string} name
   * @param {Record<string, any>} changes
   * @param {{ band?: string | null, label?: string, coalesce?: string | false | null }} [opts]
   */
  function editState(name, changes, { band = null, label, coalesce } = {}) {
    canEditStates();
    checkState(name);
    if (band != null && band !== 'low' && band !== 'high') throw new Error(`a band is low or high, not ${band}`);
    const d = cloneState(raw.statesDoc[name] || {});
    const target = band ? ((d.bands ||= {})[band] ||= {}) : d;
    for (const [k, v] of Object.entries(changes || {})) {
      if (!['face', 'eyes', 'mouth', 'blush', 'voice', 'slot'].includes(k)) throw new Error(`a state has no key "${k}"`);
      if (v === undefined) delete target[k];
      else if (v === null && !band) throw new Error(`null removes a part within a band only; take ${k} out with undefined`);
      else target[k] = JSON.parse(JSON.stringify(v));
    }
    const keys = Object.keys(changes || {}).join(',');
    const what = `${stateWord(name)}${band ? ` (${band} band)` : ''}: ${keys.split(",").join(", ")}`;
    return setStateDoc(name, d, { label: label || what, coalesce: coalesce === undefined ? `state.${name}.${band || ''}.${keys}` : coalesce });
  }

  // ---- a state's own eyes (VRMX-A §6.4, D43): the Eyes panel's tools, given a state to edit ------------------------
  // A state's eyes document is kept inside its state's document beside the bundle (`eyes: { file, document }`), so undo,
  // redo, dirty and Save treat it with the rest of the state. Save writes it to the state's folder (vrmx-core setState
  // flattens and bakes it there), with its pictures; one the state names unchanged stays in the file byte for byte.
  /**
   * @param {string} name
   * @param {string | null | undefined} band
   */
  function stateEyesRef(name, band) {
    const d = raw.statesDoc[name];
    const e = band ? d?.bands?.[band]?.eyes : d?.eyes;
    return e && typeof e === 'object' && typeof e.file === 'string' ? e : null;
  }
  /**
   * @param {string} name
   * @param {string | null | undefined} band
   */
  function canEditStateEyes(name, band) {
    canEditStates();
    checkState(name);
    if (name === 'default') throw new Error('the default state shows the character\'s own eyes: edit them with no state picked');
    if (band != null && band !== 'low' && band !== 'high') throw new Error(`a band is low or high, not ${band}`);
    canEditEyes();
    const ref = stateEyesRef(name, band);
    if (ref && !ref.document) throw new Error(`its eyes document (${ref.file}) isn't in the file`);
  }
  const bandWord = (band) => (band ? ` (${band} band)` : '');

  /**
   * The Eyes panel's view of a state's own eyes (or its band's): readEyes' answer on its eyes document, and the file;
   * null when the state shows the character's eyes (or eyes it names by name or kind).
   * @param {string} name
   * @param {string | null} [band]
   */
  function stateEyes(name, band = null) {
    const ref = stateEyesRef(name, band);
    if (!ref?.document) return null;
    return { file: ref.file, ...readEyes(ref.document, loadedPresets) };
  }

  // a state's eyes document put in (null: its eyes taken out, back to what it names otherwise), its pictures moved into
  // the state's folder; one undo step
  function takeStateEyes(name, band, doc, label, coalesce = null) {
    let moved = null;
    if (doc) {
      moved = intoStateFolder(doc, name, eyePicture);
      for (const [p, bytes] of moved.pictures) raw.eyesPictures.set(p, bytes);
    }
    const d = cloneState(raw.statesDoc[name] || {});
    const target = band ? ((d.bands ||= {})[band] ||= {}) : d;
    if (moved) target.eyes = { file: stateEyesFile(name, band), document: moved.doc };
    else delete target.eyes;
    return setStateDoc(name, d, { label, coalesce });
  }

  /**
   * A preset on one eye of a state ('left', 'right' or 'both'; null: Spec's own), as setEyePreset does for the
   * character. The state's eyes start as a copy of the character's, so an eye it doesn't change shows as the
   * character's; the character's edit document (its tints) is never changed. One undo step. → whether anything changed
   * @param {string} name
   * @param {string} side
   * @param {string | null} id
   * @param {{ band?: string | null }} [opts]
   */
  async function setStateEyePreset(name, side, id, { band = null } = {}) {
    canEditStateEyes(name, band);
    if (id != null && !presets) throw new Error('no eye presets in this build');
    const sides = sidesOf(side);
    const b = await base();
    const cur = stateEyesRef(name, band)?.document || stateEyesStart(raw.eyesDoc, b);
    const choice = await eyeChoice(cur, sides, id);
    const made = await presetState(choice, b);
    for (const [path, bytes] of made?.pictures || []) raw.eyesPictures.set(path, bytes);
    canEditStateEyes(name, band); // a file opened meanwhile
    const next = withPresetState(cur, made, b);
    const shows = next && (next.states[0].layers?.length || next.states[0].baked);
    const who = side === 'both' ? 'eyes' : side === 'left' ? 'left eye' : 'right eye';
    return takeStateEyes(name, band, shows ? next : null, `${stateWord(name)}${bandWord(band)}: ${who}: ${id == null ? 'Spec' : presetName(id)}`);
  }

  /**
   * One eye's settings in a state's own eyes ({ colour, overlay, highlight }), as setEyeSettings does for the character.
   * One undo step; the same setting within a second joins it. → whether anything changed
   * @param {string} name
   * @param {string} side
   * @param {Record<string, any>} changes
   * @param {{ band?: string | null, coalesce?: string | false | null }} [opts]
   */
  function setStateEyeSettings(name, side, changes, { band = null, coalesce } = {}) {
    canEditStateEyes(name, band);
    const ref = stateEyesRef(name, band);
    if (!ref?.document) throw new Error(`${stateWord(name)}${bandWord(band)} shows the character's eyes: choose a preset for it first`);
    let doc = ref.document;
    for (const s of sidesOf(side)) doc = withSideSettings(doc, s, changes, loadedPresets);
    const what = Object.keys(changes)[0];
    const label = `${stateWord(name)}${bandWord(band)}: ${{ colour: 'iris colour', overlay: 'shading strength', highlight: 'highlight strength' }[what] || what}`;
    return takeStateEyes(name, band, doc, label, coalesce === undefined ? `state.${name}.${band || ''}.eyes.${side}.${Object.keys(changes).join(',')}` : coalesce || null);
  }

  /**
   * A state's own eyes taken out (its band's): it shows the eyes its table asks for again. One undo step.
   * @param {string} name
   * @param {{ band?: string | null }} [opts]
   */
  function resetStateEyes(name, { band = null } = {}) {
    canEditStateEyes(name, band);
    return takeStateEyes(name, band, null, `${stateWord(name)}${bandWord(band)}: eyes as the character's`);
  }

  // A state's own mouth (§6.4, D44) is kept the same way: a mouth document inside its state's document beside the
  // bundle (`mouth: { file, document }`), `default` then the state's mouth, which the Mouth panel makes from the base's
  // mouth and teeth shapes. Save writes it to the state's folder; one unchanged stays byte for byte.
  /**
   * @param {string} name
   * @param {string | null | undefined} band
   */
  function stateMouthRef(name, band) {
    const d = raw.statesDoc[name];
    const m = band ? d?.bands?.[band]?.mouth : d?.mouth;
    return m && typeof m === 'object' && typeof m.file === 'string' ? m : null;
  }
  /**
   * @param {string} name
   * @param {string | null | undefined} band
   */
  function canEditStateMouth(name, band) {
    canEditStates();
    checkState(name);
    if (name === 'default') throw new Error('the default state shows the character\'s own mouth: edit it with no state picked');
    if (band != null && band !== 'low' && band !== 'high') throw new Error(`a band is low or high, not ${band}`);
    const ref = stateMouthRef(name, band);
    if (ref && !ref.document) throw new Error(`its mouth document (${ref.file}) isn't in the file`);
  }

  /**
   * The Mouth panel's view of a state's own mouth (or its band's): the shapes it holds, and whether it also has a
   * sculpted shape or pictures (made elsewhere: kept, not edited here). null when it has none of its own.
   * @param {string} name
   * @param {string | null} [band]
   */
  function stateMouth(name, band = null) {
    const ref = stateMouthRef(name, band);
    if (!ref?.document) return null;
    const m = stateMouthState(ref.document) || {};
    return { file: ref.file, morphs: { ...(m.morphs || {}) }, sculpted: !!m.offsets, painted: !!(m.layers?.length || m.baked) };
  }

  /**
   * What a state's mouth (or its band's) shows now, as shapes, for the Mouth panel to start from: its own mouth, the
   * mouth state it names when that is made of shapes, else the mouth part of its face (what the face shows of the
   * mouth until a mouth state takes it, D42d). → { morphs, from: 'own' | 'mouth' | 'face', name? }
   * @param {string} name
   * @param {string | null} [band]
   */
  function stateMouthStart(name, band = null) {
    const own = stateMouth(name, band);
    if (own) return { morphs: own.morphs, from: 'own' };
    const look = stateLook(name, band === 'low' ? 0.2 : band === 'high' ? 0.9 : 0.6, { doc: raw.statesDoc[name] || null });
    const m = look.mouth;
    if (typeof m === 'string') {
      const ms = (raw.bundle?.docs?.mouth?.states || []).find((/** @type {any} */ x) => x.name === m);
      if (ms && !ms.offsets) return { morphs: { ...(ms.morphs || {}) }, from: 'mouth', name: m };
    } else if (m && typeof m === 'object' && m.document) {
      const ms = stateMouthState(m.document);
      if (ms) return { morphs: { ...(ms.morphs || {}) }, from: 'own' };
    }
    return { morphs: raw.specJson ? mouthPartOf(look.face, raw.specJson) : {}, from: 'face' };
  }

  /**
   * A state's own mouth (or its band's) as these shapes (shape → weight, 0 to 1; 0 takes one out), in its mouth
   * document: made on the first change, starting from `stateMouthStart`, and a sculpted shape or pictures it already
   * has are kept. One undo step; the same shape changed again within a second joins it (one drag). → whether it changed
   * @param {string} name
   * @param {Record<string, number>} morphs
   * @param {{ band?: string | null, coalesce?: string | false | null }} [opts]
   */
  function setStateMouth(name, morphs, { band = null, coalesce } = {}) {
    canEditStateMouth(name, band);
    const ref = stateMouthRef(name, band);
    const cur = ref?.document ? stateMouthState(ref.document) : null;
    /** @type {Record<string, number>} */
    const clean = {};
    for (const [k, v] of Object.entries(morphs || {})) if (Number.isFinite(v) && v > 0.004) clean[k] = Math.round(Math.min(1, v) * 100) / 100;
    const st = { ...(cur ? JSON.parse(JSON.stringify(cur)) : {}), name: cur?.name || name };
    if (Object.keys(clean).length) st.morphs = clean; else delete st.morphs;
    const { states: _s, ...rest } = ref?.document || {};
    const doc = { ...rest, format: 'vrmxa-mouth', version: 1, states: [{ name: 'default' }, st] };
    const d = cloneState(raw.statesDoc[name] || {});
    const target = band ? ((d.bands ||= {})[band] ||= {}) : d;
    target.mouth = { file: ref?.file || stateMouthFile(name, band), document: doc };
    return setStateDoc(name, d, { label: `${stateWord(name)}${bandWord(band)}: mouth`, coalesce: coalesce === undefined ? `state.${name}.${band || ''}.mouth` : coalesce || null });
  }

  /**
   * Take a state's own mouth out (or its band's): the state then shows its face's mouth (a band, the state's own).
   * @param {string} name
   * @param {{ band?: string | null }} [opts]
   */
  function resetStateMouth(name, { band = null } = {}) {
    canEditStateMouth(name, band);
    if (!stateMouthRef(name, band)) return false;
    const d = cloneState(raw.statesDoc[name] || {});
    const target = band ? d.bands?.[band] : d;
    if (target) delete target.mouth;
    return setStateDoc(name, d, { label: `${stateWord(name)}${bandWord(band)}: mouth back to its face's` });
  }

  // ---- the hair (plan §5) --------------------------------------------------------------------------------------
  function canChangeCloset() {
    if (!state.open) throw new Error('no character is open');
    if (state.closetLock) throw new Error(`what it wears can't be changed here: ${state.closetLock}`);
  }
  // one closet change as one undo step: the operations run on the bundle (each all or nothing; one that throws leaves
  // it as it was), and the step keeps the closet as it was before. Nothing is redrawn: Save draws avatar.vrm.
  async function closetStep(label, run) {
    canChangeCloset();
    const before = raw.closet;
    const b = raw.bundle;
    let result;
    try { result = await run(b); } catch (e) {
      // operations after the first may have changed the bundle: put it back whole
      closetOps.restoreCloset(b, before);
      throw e;
    }
    const after = closetOps.closetSnapshot(b);
    if (JSON.stringify(after.closet) === JSON.stringify(before?.closet) && after.files.size === before?.files.size && [...after.files].every(([p, v]) => before.files.get(p) === v)) return { changed: false, result };
    raw.closet = before; // record() keeps the step's closet as it was
    record(label, null);
    takeCloset(after);
    return { changed: true, result };
  }
  // a hair piece this session added and nothing else uses goes when it is replaced or taken off; one the file brought
  // stays in the closet as a spare (the closet never loses what the person had)
  async function dropIfOurs(b, id) {
    if (id == null || !raw.addedHere.has(id)) return;
    const c = closetOps.closetOf(b);
    if (c.hair === id || c.worn.items.includes(id) || (c.outfits || []).some((o) => (o.items || []).includes(id))) return;
    // a recolour's source goes with it, when this session brought that too and nothing else needs it
    const base = c.items.find((e) => e.id === id)?.origin?.recolourOf;
    await closetOps.removeItem(b, id);
    if (base && base !== id && !closetOps.closetOf(b).items.some((e) => e.origin?.recolourOf === base && e.id !== id)) await dropIfOurs(b, base);
  }
  // a hair and its recolours are one hair (origin.recolourOf): the id they share
  const rootOf = (b, id) => (id ? closetOps.closetOf(b).items.find((e) => e.id === id)?.origin?.recolourOf || id : null);

  /**
   * Where a file's item is worn (its manifest's slot); throws in words if it isn't one that can be worn.
   * @param {Uint8Array} bytes
   * @param {string | null} [source]
   */
  async function slotOf(bytes, source = null) { return (await readWearable(bytes, await specBytes(), source)).manifest.slot; }
  /**
   * Wear a hair item (a .vrmxw's bytes): added to the closet (or, already there, the same item worn again; a newer
   * revision of it replaces it), then worn as the hair (CLOSET §5.7). The hair it replaces goes when this session
   * brought it, and stays a spare when the file did. One undo step. → { id, changed }
   */
  /**
   * With `accessories` (the hair designer's head accessories, an item whose origin.withHair names this hair, VRMX-W §11
   * W36), those are added or updated and worn with it, in the same step. With `fitFrom` (a hair in the closet), the new
   * hair takes that hair's fit (`fitting.adjust`), in the same step: the hair a bundled preset's copy came back from the
   * hair designer for (Edit in Hair Designer makes a preset's hair a new item).
   * @param {Uint8Array} bytes
   * @param {{ source?: string | null, label?: string | null, accessories?: Uint8Array | null, fitFrom?: string | null }} [opts]
   */
  async function wearHair(bytes, { source = null, label = null, accessories = null, fitFrom = null } = {}) {
    canChangeCloset();
    const s = await specBytes();
    const item = await readWearable(bytes, s, source);
    const m = item.manifest;
    if (m.slot !== 'hair') throw new Error(`"${m.name}" is a ${m.slot} item, not a hair piece`);
    let acc = null;
    if (accessories) {
      acc = await readWearable(accessories, s, `${source || 'The'} accessories`);
      if (acc.manifest.origin?.withHair !== m.id) throw new Error(`"${acc.manifest.name}" was not made with "${m.name}"`);
    }
    const { changed } = await closetStep(label || `Hair: ${m.name}`, async (b) => {
      const was = closetOps.closetOf(b).hair;
      await addOrUpdate(b, item, source, async () => { if (closetOps.closetOf(b).hair === m.id) await closetOps.changeHair(b, null); });
      if (acc) await addOrUpdate(b, acc, source, async () => { if (closetOps.closetOf(b).worn.items.includes(acc.manifest.id)) await closetOps.takeOff(b, acc.manifest.id); });
      const carried = fitFrom && fitFrom !== m.id ? closetOps.closetOf(b).items.find((e) => e.id === fitFrom)?.fitting?.adjust || null : null;
      await closetOps.changeHair(b, m.id);
      await swapLinked(b, was, m.id);
      if (carried) {
        const cc = closetOps.closetOf(b);
        const e = cc.items.find((x) => x.id === m.id);
        await closetOps.setFitting(b, e.id, withAdjust(e.fitting, carried));
        for (const a of accessoriesWith(cc, e.id)) await closetOps.setFitting(b, a.id, withAdjust(a.fitting, movesOf(carried)));
      }
      if (was !== m.id) await dropIfOurs(b, was);
    });
    return { id: m.id, changed };
  }
  async function readWearable(bytes, s, source) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const { readItem } = await import('@vrmxa-core/vrmxw.js');
    try { return Object.assign(await readItem(u8, { spec: s }), { bytes: u8 }); } catch (e) {
      const why = e instanceof RefusedError ? refusalText(e.problems) : e?.message || String(e);
      throw new Error(`${source || 'That file'} is not an item this app can wear: ${why}`);
    }
  }
  // an item into the closet: added (and marked as this session's), or a newer revision of one there replacing it
  // (`loosen` first takes it off where vrmx-core won't update what is worn); the same or an older one is left alone
  async function addOrUpdate(b, item, source, loosen) {
    const m = item.manifest;
    if (!closetOps.closetOf(b).items.some((e) => e.id === m.id)) { await closetOps.addItem(b, item.bytes, { source, spec: await specBytes() }); raw.addedHere.add(m.id); return; }
    if ((await closetOps.itemOf(b, m.id)).manifest.revision < (m.revision ?? 1)) { await loosen(); await closetOps.updateItem(b, item.bytes, { source }); }
  }
  // Clothes that can be made again with a click: the wardrobe's ready-made ones (wardrobe/catalog.js) and those made from
  // the person's own projects (wardrobe/yours.js). Their closet entry's `source` says so, as long as nobody changed them:
  // an edit, or a placing, makes one the person's own. One that comes off leaves the closet, else it fills with every shirt
  // somebody tried; one in a saved outfit stays, and so does one that can't be made again here (raw.makesAgain).
  const asMade = (e) => e?.source === WARDROBE || e?.source === LIBRARY;
  async function sweepReadyMade(b, ids) {
    for (const id of new Set(ids)) {
      const c = closetOps.closetOf(b), e = c.items.find((x) => x.id === id);
      if (!e || !asMade(e) || c.worn.items.includes(id) || (c.outfits || []).some((o) => (o.items || []).includes(id)) || !raw.makesAgain(e)) continue;
      await closetOps.removeItem(b, id);
    }
  }
  // which project an item was made from stays with it when it is made again only because of what is worn with it
  async function keepsMark(b, it) {
    const mark = closetOps.closetOf(b).items.find((e) => e.id === it.manifest.id)?.origin?.library;
    if (!mark || it.manifest.origin?.library) return it;
    const { writeItem } = await import('@vrmxa-core/vrmxw.js');
    it.manifest.origin = { ...it.manifest.origin, library: mark };
    return Object.assign(it, { bytes: await writeItem(it) });
  }
  // the next revisions of closet items that nobody changed: they lie otherwise with what is about to be worn with them
  async function hungAgain(b, items) {
    for (const it of items) {
      const id = it.manifest.id, e = closetOps.closetOf(b).items.find((x) => x.id === id);
      if (!e) continue;
      const on = closetOps.closetOf(b).worn.items.includes(id);
      await addOrUpdate(b, await keepsMark(b, it), e.source ?? null, async () => { if (on) await closetOps.takeOff(b, id); });
      if (on && !closetOps.closetOf(b).worn.items.includes(id)) await closetOps.putOn(b, id);
    }
  }
  const readAll = async (list, source = null) => { const s = await specBytes(), out = []; for (const bytes of list) out.push(await readWearable(bytes, s, source)); return out; };
  const wornClothes = (b) => { const c = closetOps.closetOf(b); return c.worn.items.filter((id) => isClothes(c.items.find((e) => e.id === id))); };
  // the accessories linked to a hair (VRMX-W §11 withHair) go with it: the old hair's taken off (and dropped when this
  // session brought them), the new hair's put on
  async function swapLinked(b, was, now) {
    // (a recolour of a hair is that hair: its accessories stay worn)
    const linked = (id) => (id ? closetOps.closetOf(b).items.filter((e) => e.origin?.withHair && (e.origin.withHair === id || e.origin.withHair === rootOf(b, id))).map((e) => e.id) : []);
    if (was && was !== now && rootOf(b, was) !== rootOf(b, now)) {
      for (const id of linked(was)) {
        if (closetOps.closetOf(b).worn.items.includes(id)) await closetOps.takeOff(b, id);
        await dropIfOurs(b, id);
      }
    }
    for (const id of linked(now)) if (!closetOps.closetOf(b).worn.items.includes(id)) await closetOps.putOn(b, id);
  }

  /** Wear one of the closet's own hair pieces again (by id). One undo step. → whether anything changed */
  /** With `carryFit`, the worn hair's fit goes to it (a recolour's Reset: the same hair, where it sat). */
  async function wearClosetHair(id, { carryFit = false } = {}) {
    canChangeCloset();
    const e = closetOps.closetOf(raw.bundle).items.find((x) => x.id === id && x.slot === 'hair');
    if (!e) throw new Error(`there is no hair piece ${id} in this character's closet`);
    return (await closetStep(`Hair: ${e.name}`, async (b) => {
      const was = closetOps.closetOf(b).hair;
      const fit = carryFit && was ? closetOps.closetOf(b).items.find((x) => x.id === was)?.fitting : null;
      if (carryFit && was !== id) await closetOps.setFitting(b, id, fit || null);
      await closetOps.changeHair(b, id);
      await swapLinked(b, was, id);
      if (was !== id) await dropIfOurs(b, was);
    })).changed;
  }

  /** No hair. One undo step. → whether anything changed */
  async function takeOffHair() {
    canChangeCloset();
    return (await closetStep('Take off the hair', async (b) => {
      const was = closetOps.closetOf(b).hair;
      await closetOps.changeHair(b, null);
      await swapLinked(b, was, null);
      await dropIfOurs(b, was);
    })).changed;
  }

  /**
   * The worn hair in one colour (`hex`, #rrggbb), as a new item (hair/recolour.js), worn in its place: one undo step.
   * A recolour starts from the hair it was made from (origin.recolourOf) while that is in the closet, so colours never
   * pile up; the recolour it replaces goes. `thumbnail(glb)` draws the new item's picture. → { id, changed }
   */
  async function recolourHair(hex, { thumbnail } = {}) {
    canChangeCloset();
    const c = closetOps.closetOf(raw.bundle);
    const cur = c.items.find((e) => e.id === c.hair);
    if (!cur) throw new Error('no hair is worn');
    const baseId = cur.origin?.recolourOf && c.items.some((e) => e.id === cur.origin.recolourOf) ? cur.origin.recolourOf : cur.id;
    const s = await specBytes();
    const { recolourItem } = await import('../hair/recolour.js');
    const made = await recolourItem(closetOps.copyOut(raw.bundle, baseId), hex, { spec: s, baseId, thumbnail, newId: () => crypto.randomUUID() });
    const { changed } = await closetStep(`Hair colour: ${hex.toLowerCase()}`, async (b) => {
      const was = closetOps.closetOf(b).hair;
      await closetOps.addItem(b, made.bytes, { source: cur.source ?? null, spec: s });
      raw.addedHere.add(made.id);
      // the fit is the character's, kept per item: the recolour sits where the hair did
      if (cur.fitting) await closetOps.setFitting(b, made.id, cur.fitting);
      await closetOps.changeHair(b, made.id);
      await swapLinked(b, was, made.id);
      if (was !== baseId) await dropIfOurs(b, was);
    });
    return { id: made.id, changed };
  }

  // ---- the hair's fit (VRMX-A §7.5 `adjust`; plan §5: the gizmo's Move, Size and Turn) -----------------------------
  // the head accessories worn with the hair (W36 origin.withHair, by the hair's id or the one it was recoloured from)
  function accessoriesWith(c, hairId) {
    const root = c.items.find((e) => e.id === hairId)?.origin?.recolourOf || hairId;
    return c.items.filter((e) => (e.origin?.withHair === root || e.origin?.withHair === hairId) && c.worn.items.includes(e.id));
  }
  // an accessory takes the hair's moves only: it has its own centre, so the hair's size and turn would part them
  const MOVES = ['up', 'forward', 'right'];
  const movesOf = (adjust) => {
    const m = Object.fromEntries(MOVES.filter((k) => Number.isFinite(adjust?.[k]) && adjust[k] !== 0).map((k) => [k, adjust[k]]));
    return Object.keys(m).length ? m : null;
  };
  const withAdjust = (fitting, adjust) => {
    const next = { ...(fitting || {}) };
    if (adjust && Object.keys(adjust).length) next.adjust = adjust; else delete next.adjust;
    return Object.keys(next).length ? next : null;
  };

  /**
   * The worn hair's fit (`adjust`: loose, size, up, forward, right, tilt, turn, lean; null for none), as one undo step.
   * Its head accessories take its moves (up, forward, right) in the same step, so they stay where they sit on it.
   * Stored clamped by vrmx-core (cleanFitting). → whether it changed
   */
  async function setHairFit(adjust, { label = 'Hair fit' } = {}) {
    canChangeCloset();
    const c = closetOps.closetOf(raw.bundle);
    if (!c.hair) throw new Error('no hair is worn');
    return (await closetStep(label, async (b) => {
      const cc = closetOps.closetOf(b);
      const e = cc.items.find((x) => x.id === cc.hair);
      await closetOps.setFitting(b, e.id, withAdjust(e.fitting, adjust));
      for (const a of accessoriesWith(cc, e.id)) await closetOps.setFitting(b, a.id, withAdjust(a.fitting, movesOf(adjust)));
    })).changed;
  }

  // ---- the clearance check (plan §5, decision 10) ----------------------------------------------------------------
  // the character drawn with the worn hair only, its fit not yet written (as vrmx-core's bake makes it: the edits, then
  // the head follow; the fit comes after), read for measuring and held to the hair on Spec as made (hair/clearance.js);
  // kept while the edits and the hair stay the same
  let clearanceCache = null;
  async function clearanceModelNow() {
    const c = closetOps.closetOf(raw.bundle);
    const e = c.items.find((x) => x.id === c.hair);
    const bytes = e?.file ? raw.bundle.entries.get(e.file) : null;
    const same = clearanceCache && clearanceCache.hair === c.hair && clearanceCache.bytes === bytes && clearanceCache.doc === raw.doc;
    if (same) return clearanceCache.model;
    const w = await closetOps.wornPieces(raw.bundle, { closet: { ...c, worn: { ...c.worn, items: [] } }, adjust: false });
    const { clearanceModel, withBaseline } = await import('../hair/clearance.js');
    const hair = { model: w.hair.model, humanBones: w.hair.humanBones, id: w.hair.id, adjust: null };
    const s = await specBytes();
    // the baseline: the same hair on Spec as made (no edits), kept while the hair stays the same
    const base = clearanceCache?.hair === c.hair && clearanceCache.bytes === bytes ? clearanceCache.base : clearanceModel(bakeAvatar(s, null, { hair }).bytes);
    const model = withBaseline(clearanceModel(bakeAvatar(s, raw.doc, { hair }).bytes), base);
    clearanceCache = { hair: c.hair, bytes, doc: raw.doc, base, model };
    return model;
  }

  /**
   * How much of the worn hair is inside the head with its fit (`adjust`, the worn one by default), on the character as
   * it is drawn. → null without hair or without a head to measure; else { measured, inside, deepest (metres), points
   * (Float32Array, xyz in model space, of those inside) } (hair/clearance.js measureClearance)
   */
  async function hairClearance(adjust = undefined) {
    if (!raw.bundle) return null;
    const c = closetOps.closetOf(raw.bundle);
    if (!c.hair) return null;
    const model = await clearanceModelNow();
    if (!model) return null;
    const { measureClearance } = await import('../hair/clearance.js');
    const fit = adjust === undefined ? c.items.find((x) => x.id === c.hair)?.fitting?.adjust || null : adjust;
    return measureClearance(model, fit);
  }

  /**
   * Push the worn hair out of the head, as one undo step ("Hair fit: Push it out"): the fit with the least change that
   * leaves nothing more than 1 mm inside (hair/clearance.js pushOut). → null without hair or a head to measure; else
   * { changed, lever ('move', 'size', 'loose' or 'turn'; null when nothing helped), cleared, before, after
   * (hairClearance's) }
   */
  async function pushHairOut() {
    canChangeCloset();
    const c = closetOps.closetOf(raw.bundle);
    if (!c.hair) throw new Error('no hair is worn');
    const model = await clearanceModelNow();
    if (!model) return null;
    const { pushOut } = await import('../hair/clearance.js');
    const r = pushOut(model, c.items.find((x) => x.id === c.hair)?.fitting?.adjust || null);
    const changed = r.lever ? await setHairFit(r.adjust, { label: 'Hair fit: Push it out' }) : false;
    return { changed, lever: r.lever, cleared: r.cleared, before: r.before, after: r.after };
  }

  /** What the stage shows with the hair's fit at `adjust` (a drag in progress): shownAdjusts with the hair's and its accessories' replaced. */
  function adjustsWithHairFit(adjust) {
    const out = { ...shownAdjusts() };
    if (!raw.bundle) return out;
    const c = closetOps.closetOf(raw.bundle);
    if (!c.hair) return out;
    if (adjust) out[c.hair] = adjust; else delete out[c.hair];
    for (const a of accessoriesWith(c, c.hair)) { const m = movesOf(adjust); if (m) out[a.id] = m; else delete out[a.id]; }
    return out;
  }

  /** The colour (#rrggbb) of a hair in the closet (the worn hair by default), or null. @param {string | null} [id] */
  async function hairColour(id = null) {
    if (!raw.bundle) return null;
    const c = closetOps.closetOf(raw.bundle);
    const at = id || c.hair;
    if (!at || !c.items.some((e) => e.id === at)) return null;
    const { hairColour: colourOf } = await import('../hair/recolour.js');
    return colourOf(closetOps.copyOut(raw.bundle, at));
  }

  /**
   * The worn hair for the hair designer's "Edit": its item's bytes, and the manifest ({ id, revision, created }) of the
   * accessories worn with it, so the designer's next items are the same ones at their next revisions. → null without hair
   */
  async function wornHairForDesigner() {
    if (!raw.bundle) return null;
    const c = closetOps.closetOf(raw.bundle);
    if (!c.hair) return null;
    const root = c.items.find((e) => e.id === c.hair)?.origin?.recolourOf || c.hair;
    const accId = c.items.find((e) => (e.origin?.withHair === root || e.origin?.withHair === c.hair) && c.worn.items.includes(e.id))?.id;
    const am = accId ? (await closetOps.itemOf(raw.bundle, accId)).manifest : null;
    return { bytes: closetOps.copyOut(raw.bundle, c.hair), accessories: am ? { id: am.id, revision: am.revision ?? 1, created: am.created } : null };
  }

  /**
   * What the stage loads: Spec with the hair piece and the worn items pinned to the head merged (vrmx-core mergeWorn,
   * shownEntries), their fine-tuning left out (the stage applies it live). A worn item whose own bones are not the
   * ones its recipe builds (made before a chain's plan changed) is merged with its recipe's bones, as a save merges
   * it (vrmx-core wornPieces with Spec given, FITTING.md §5.8): the garments it builds on Spec for that are kept in
   * the cache fitShown uses. → bytes (Spec's own when nothing is shown)
   */
  async function shownModel() {
    const s = await specBytes();
    if (!raw.bundle) return s;
    const closet = closetOps.closetOf(raw.bundle);
    raw.shownLift = 0;
    state.lift = 0;
    if (!shownEntries(closet).length) return s;
    const w = await closetOps.wornPieces(raw.bundle, { closet: { ...closet, worn: { ...closet.worn, items: closet.worn.items.filter((id) => shownEntries(closet).some((e) => e.id === id)) } }, adjust: false, spec: s, cache: (raw.fitCache ||= new Map()) });
    raw.shownLift = w.lift || 0;
    state.lift = raw.shownLift;
    return closetOps.mergeWorn(s, w);
  }
  /**
   * What the stage presses the hair under (VRMX-A §5.2, D53), as a save does: every worn item, with what it says of that
   * (vrmx-core pressOf). Which of them close over the head is seen from their shape.
   */
  async function shownPress() {
    const b = raw.bundle, out = [];
    if (b && closetOps.closetOf(b).hair) for (const id of closetOps.closetOf(b).worn.items) out.push(closetOps.pressOf(id, (await closetOps.itemOf(b, id)).manifest));
    return out;
  }
  /** How far worn shoes raise the figure, metres, for what shownModel last gave. */
  function shownLift() { return raw.shownLift || 0; }
  /**
   * Spec-fit for what the stage shows (vrmx-core fitWorn, as a save fits): each Spec-fitted garment fitted to the
   * edited body, in Spec's bind space, for the stage's specFit; a garment that keeps its outfit recipe is built again
   * from it on the body instead (an adaptive recipe, FITTING.md §5.8). What lies over other clothes (an apron, a tie,
   * a belt, a tail) is built over the worn items under it where they are not the ones it was made over (rule 7), on
   * a body left as Spec's too: there only those are fitted, the rest shown as written. null when nothing is to be
   * fitted: nothing worn is Spec-fitted or keeps a recipe, or the edits leave the body as Spec's (Spec-fit then
   * moves nothing) and everything is worn over what it was made over. bytes: shownModel's. → { accessors, items, ms } | null
   */
  async function fitShown(bytes) {
    const b = raw.bundle;
    if (!b || !bytes) return null;
    if (!closetOps.closetOf(b).worn.items.length) return null;
    const items = await wornList(b);
    // (a backpack or a belt without a source is laid against her own body and over her clothes, VRMX-W W58)
    const reshaped = editsReshape(state.edits), laid = items.some((it) => closetOps.settles(it.manifest, it.fitting));
    if (!reshaped && !wornApart(items).length && !(laid && items.some((it) => it.manifest.kind !== 'pin'))) return null;
    if (!laid && !items.some((it) => closetOps.methodFor(it.manifest, it.fitting) === 'spec-fit' || it.recipe)) return null;
    const { fit, ms } = await fittedNow(bytes, items, { reshaped, moved: !reshaped });
    return markRaw({ accessors: fit.accessors, items: fit.items, ms });
  }
  // the worn items as vrmx-core's fitting asks for them
  async function wornList(b) {
    const closet = closetOps.closetOf(b), items = [];
    for (const id of closet.worn.items) {
      const e = closet.items.find((x) => x.id === id);
      const item = await closetOps.itemOf(b, id);
      // (every worn item's recipe is read: it says what is worn under what, vrmx-core wornPlan)
      items.push({ id, manifest: item.manifest, fitting: e?.fitting || null, recipe: await recipeOfItem(item) });
    }
    return items;
  }
  // moved: only what moves on a body left as Spec's is fitted; otherwise all of it, as a measure needs it
  async function fittedNow(bytes, items, { reshaped, moved }) {
    if (raw.fitParsed?.bytes !== bytes) raw.fitParsed = markRaw({ bytes, ...parseGlb(bytes) });
    // (Spec's model as vrmx-core parses it once for these bytes: the one shownModel's pieces were prepared with, so
    // the garments built on Spec are built once for both)
    if (!raw.specModel) raw.specModel = markRaw(specModelFor(await specBytes()));
    if (!raw.specCtx) raw.specCtx = markRaw(specContext(raw.specModel));
    raw.fitCache ||= new Map();
    const e = state.edits;
    const t0 = performance.now();
    // (on a body left as Spec's the fitted shapes are in Spec's space as they are: no lift to take out again)
    const r = fitWorn(raw.fitParsed.json, raw.fitParsed.bin, items, { body: e.body, bones: e.face?.bones, lift: reshaped ? shownLift() : 0 }, { spec: raw.specCtx, specModel: raw.specModel, cache: raw.fitCache, moved });
    return { fit: r, ms: Math.round(performance.now() - t0) };
  }

  /**
   * How much of the skin that her clothes cover comes out through them, on her body as it is (vrmx-core skinThroughWorn, FITTING.md §8).
   * → null when nothing she wears is fitted to her, else { covered, through (points of the skin), share, of: the names of the clothes it comes through }
   */
  async function skinShowing() {
    const b = raw.bundle;
    if (!b || !closetOps.closetOf(b).worn.items.length) return null;
    const bytes = await shownModel(), items = await wornList(b), { fit } = await fittedNow(bytes, items, { reshaped: editsReshape(state.edits), moved: false });
    const r = skinThroughWorn(fit);
    if (!r) return null;
    const of = r.through ? fit.items.filter((x) => x.fitted && skinThroughWorn({ ...fit, items: [x] })?.through).map((x) => items.find((i) => i.id === x.id)?.manifest.name).filter(Boolean) : [];
    return { covered: r.covered, through: r.through, share: r.share, of };
  }

  /**
   * The clothes worn beside those that are being edited in another module, as plain shapes for its stage (stage/rest.js):
   * without: the ids left out; body: the body values its figure has there ({}: Spec's), which they are fitted to.
   * → [{ id, name, type, slot, over: worn over a top (VRMX-W W59), piece: 'mesh/primitive' of Spec's body, whose skeleton the joints count, position, normal | null,
   *      index, joint, weight (4 a point) }], in Spec's bind space
   * @param {{ without?: string[], body?: Record<string, number> }} [o]
   */
  async function restShapes({ without = [], body = {} } = {}) {
    if (!raw.bundle) return [];
    const spec = await specBytes(), w = await closetOps.wornPieces(raw.bundle, { spec }), left = w.items.filter((x) => !without.includes(x.id) && isClothes(x.entry));
    if (!left.length) return [];
    const { json, bin } = parseGlb(closetOps.mergeWorn(spec, w)), items = [];
    for (const x of w.items) items.push({ id: x.id, manifest: x.item.manifest, fitting: x.entry?.fitting || null, recipe: x.recipe === undefined ? await recipeOfItem(x.item) : x.recipe, order: x.order });
    const adjusts = Object.fromEntries(w.items.filter((x) => x.specFit && x.entry?.fitting?.adjust).map((x) => [x.id, x.entry.fitting.adjust]));
    const fitted = fitMerged(json, bin, items, { body, lift: 0 }, { spec: specContextFor(spec), specModel: specModelFor(spec), adjusts }).bin;
    // a joint of the body's own skin for every node: an item's own bones hang from one of those
    raw.specBody ||= markRaw(outfitBody(spec));
    const { mesh, primitive, skinIndex } = raw.specBody, up = parents(json.nodes), jointOf = new Map(json.skins[skinIndex].joints.map((n, j) => [n, j]));
    const joint = (node) => { for (let n = node; n != null; n = up.get(n)) if (jointOf.has(n)) return jointOf.get(n); return 0; };
    return left.flatMap(({ id, item: { manifest: m } }) => {
      const g = itemGeometry(json, fitted, id);
      return g ? [{ id, name: m.name, type: m.type, slot: m.slot, over: (m.slot === 'tops' || m.slot === 'bottoms') && m.layer > 0, piece: `${mesh}/${primitive}`, position: g.pos, normal: g.normals, index: Uint32Array.from(g.tris), joint: Uint16Array.from(g.nodes, joint), weight: g.weights }] : [];
    });
  }

  /**
   * Wear items (.vrmxw bytes, from the Item Designer or a file), as one undo step: each added to the closet (or, there
   * already, updated by a newer revision) and put on, displacing what shares its slot. `drop`: items this source made
   * before that it no longer wears (a garment since taken out of its outfit): taken off, and gone when this session
   * brought them. → { ids (every item given), removed (worn before, taken off to make room), left (of the items given,
   * those not worn at the end, each with the item whose putting on took its place: later in the list takes the earlier
   * off; they stay in the closet as spares) }
   * `off`: worn items that come off for these, though the format would allow both: they go as anything taken off does.
   * `readyMade`: they come from the wardrobe (`source` says which part of it), the chosen garment first and then those worn with it that it changed.
   * `follow`: ids of items nobody changed, made again only because they hang with one that was: a ready-made one stays ready-made.
   * `replace`: they are an outfit, and take the place of all the clothes worn; the hair stays. 'new': only if it is an outfit
   * that isn't on her yet, so of several garments none of which she wears: one that she wears is brought up to date instead.
   * @param {Uint8Array[]} list
   * @param {{ source?: string | null, off?: string[], drop?: string[], label?: string | null, readyMade?: boolean, follow?: string[], replace?: boolean | 'new' }} [o]
   */
  async function wearItems(list, { source = null, off = [], drop = [], label = null, readyMade = false, follow = [], replace = false } = {}) {
    canChangeCloset();
    const items = await readAll(list, source);
    for (const it of items) if (it.manifest.slot === 'hair') throw new Error(`"${it.manifest.name}" is a hair piece: wear it in the Hair panel`);
    const ids = items.map((it) => it.manifest.id);
    const removed = new Set();
    const tookOff = new Map(); // an item taken off → the item whose putting on did it
    let left = [];
    const { changed } = await closetStep(label || (items.length === 1 ? `Wear ${items[0].manifest.name}` : `Wear ${items.length} items`), async (b) => {
      const before = wornClothes(b);
      if (replace === true || (replace === 'new' && ids.length > 1 && !before.some((id) => ids.includes(id)))) {
        for (const id of before) if (!ids.includes(id)) { await closetOps.takeOff(b, id); removed.add(id); }
      }
      for (const id of off) if (!ids.includes(id) && closetOps.closetOf(b).worn.items.includes(id)) { await closetOps.takeOff(b, id); removed.add(id); }
      for (const id of drop) {
        if (ids.includes(id)) continue;
        if (closetOps.closetOf(b).worn.items.includes(id)) await closetOps.takeOff(b, id);
        await dropIfOurs(b, id);
      }
      for (const it of items) {
        const id = it.manifest.id;
        // (one the person changed stays theirs, also when the cloth of a new garment moves it)
        const same = readyMade || follow.includes(id);
        await addOrUpdate(b, same ? await keepsMark(b, it) : it, same && closetOps.closetOf(b).items.find((e) => e.id === id)?.source || source, async () => { if (closetOps.closetOf(b).worn.items.includes(id)) await closetOps.takeOff(b, id); });
        if (!closetOps.closetOf(b).worn.items.includes(id)) for (const r of (await closetOps.putOn(b, id)).removed || []) { removed.add(r); tookOff.set(r, id); }
      }
      // read from how it ended: every item given that is not on
      const c = closetOps.closetOf(b);
      const named = (id) => ({ id, name: c.items.find((e) => e.id === id)?.name || id });
      left = ids.filter((id, i) => ids.indexOf(id) === i && !c.worn.items.includes(id)).map((id) => ({ ...named(id), by: tookOff.has(id) ? named(tookOff.get(id)) : null }));
      for (const id of ids) removed.delete(id);
      await sweepReadyMade(b, [...before, ...ids]);
    });
    raw.leftOff ||= new Map();
    for (const l of left) raw.leftOff.set(l.id, l);
    describe(raw.bundle);
    return { ids, removed: [...removed], left, changed };
  }
  /** Take a worn item off: it stays in the closet as a spare, unless it is one of the wardrobe's, unchanged. */
  async function takeOffItem(id) {
    const e = closetOps.closetOf(raw.bundle).items.find((x) => x.id === id);
    if (!e) throw new Error('that item is not in the closet');
    return (await closetStep(`Take off ${e.name}`, async (b) => { await closetOps.takeOff(b, id); await sweepReadyMade(b, [id]); })).changed;
  }
  /**
   * Put a spare from the closet on, displacing what shares its slot. again: the next revision of it, and of what is worn,
   * where they lie otherwise with each other (.vrmxw bytes). → { removed }
   * off: worn items that come off for it.
   * @param {string} id @param {{ again?: Uint8Array[], off?: string[] }} [o]
   */
  async function putOnItem(id, { again = [], off = [] } = {}) {
    canChangeCloset();
    const e = closetOps.closetOf(raw.bundle).items.find((x) => x.id === id);
    if (!e) throw new Error('that item is not in the closet');
    const next = await readAll(again);
    let removed = [];
    await closetStep(`Wear ${e.name}`, async (b) => { const before = wornClothes(b); for (const x of off) await closetOps.takeOff(b, x); removed = [...off, ...((await closetOps.putOn(b, id)).removed || [])]; await hungAgain(b, next); await sweepReadyMade(b, before); });
    return { removed };
  }
  /** What would be worn besides the hair with a closet item put on: itself, and what doesn't have to come off for it. → ids */
  function wornWith(id) {
    const off = closetOps.displacedBy(closetOps.closetOf(raw.bundle), id);
    return [...wornClothes(raw.bundle).filter((x) => x !== id && !off.includes(x)), id];
  }
  /** Wear just these of the closet's clothes, as an outfit; the hair stays. One undo step. @param {string[]} ids @param {{ again?: Uint8Array[], label?: string | null }} [o] */
  async function wearOnly(ids, { again = [], label = null } = {}) {
    canChangeCloset();
    const next = await readAll(again);
    return (await closetStep(label || `Wear ${ids.length} items`, async (b) => {
      const before = wornClothes(b);
      for (const id of before) if (!ids.includes(id)) await closetOps.takeOff(b, id);
      await hungAgain(b, next);
      for (const id of ids) if (!closetOps.closetOf(b).worn.items.includes(id)) await closetOps.putOn(b, id);
      await sweepReadyMade(b, before);
    })).changed;
  }
  /** Take a spare out of this character's closet. One undo step. */
  async function removeSpare(id) {
    const c = closetOps.closetOf(raw.bundle), e = c.items.find((x) => x.id === id);
    if (!e) throw new Error('that item is not in the closet');
    if (c.worn.items.includes(id)) throw new Error(`${e.name} is worn: take it off first`);
    const o = (c.outfits || []).find((x) => (x.items || []).includes(id));
    if (o) throw new Error(`${e.name} is part of the outfit ${o.name}`);
    return (await closetStep(`Remove ${e.name}`, (b) => closetOps.removeItem(b, id))).changed;
  }
  /** Says which of the clothes that are as they were made (their closet entry given) can be made again here. @param {(entry: any) => boolean} fn */
  function setMakesAgain(fn) { raw.makesAgain = fn; }

  // ---- placing an item on Spec (clothes/place.js: Move, Turn, Size and Shape, written into the item) ------------
  // Each change is the item's next revision (vrmx-core's updateItem): it goes with the item everywhere, unlike the
  // character's fine-tuning. The character's fine-tuning of it, if any, stays.
  function placeable(id) {
    const e = closetOps.closetOf(raw.bundle).items.find((x) => x.id === id);
    if (!e) throw new Error('that item is not in the closet');
    if (e.slot === 'hair') throw new Error(`"${e.name}" is the hair: fit it in the Hair panel`);
    return e;
  }
  /** Where a closet item sits on Spec, and whether it is a pair (clothes/place.js placeInfo). */
  async function placeInfoOf(id) {
    if (!raw.bundle) throw new Error('no character is open');
    placeable(id);
    const { placeInfo } = await import('../clothes/place.js');
    return placeInfo(closetOps.copyOut(raw.bundle, id));
  }
  /**
   * Change a closet item where it sits on Spec, as one undo step (`label`, else "Place <name>"): `change` is
   * { place: { move: [x, y, z] m, turn: [x, y, z] °, size } } or { shape: { grid, offsets | points } }; `eachSide`
   * changes each half of a pair about its own middle, mirrored (on by default for a pair). The item becomes its next
   * revision. → { changed, revision, travel (metres), lift, info }
   * @param {string} id @param {any} change @param {{ eachSide?: boolean, label?: string | null }} [o]
   */
  async function changeItemPlace(id, change, { eachSide = undefined, label = null } = {}) {
    canChangeCloset();
    const e = placeable(id);
    const { changeItem } = await import('../clothes/place.js');
    const s = await specBytes();
    const r = await changeItem(closetOps.copyOut(raw.bundle, id), change, { eachSide, spec: s });
    if (!r.bytes) return { changed: false, revision: r.item.manifest.revision ?? 1, travel: 0, lift: r.lift, info: r.info };
    const pl = change?.place || {};
    const kind = [Array.isArray(pl.move) && pl.move.some((v) => +v) && 'move', Array.isArray(pl.turn) && pl.turn.some((v) => +v) && 'turn', pl.size != null && +pl.size !== 1 && 'size', change?.shape && 'shape'].filter(Boolean).join(', ') || 'place';
    const { changed } = await closetStep(label || `Place ${e.name}: ${kind}`, (b) => placedStep(b, e, r, s));
    return { changed, revision: r.item.manifest.revision, travel: r.travel, lift: r.lift, info: r.info, remade: r.remade || [] };
  }
  // a placed item into the closet, and with a garment made from a recipe, the closet's garments built over it made
  // again over it as placed (vrmx-core remadeOver, VRMX-W W48d): one step
  async function placedStep(b, e, r, s) {
    await closetOps.updateItem(b, r.bytes, { source: asMade(e) ? `${e.source}, placed` : e.source ?? null, spec: s });
    r.remade = [];
    if (!r.was) return;
    for (const other of closetOps.closetOf(b).items) {
      if (other.id === e.id || other.slot === 'hair') continue;
      const again = await remadeOver(s, closetOps.copyOut(b, other.id), r.was, r.recipe);
      if (!again) continue;
      await closetOps.updateItem(b, again.bytes, { source: other.source ?? null, spec: s });
      r.remade.push(other.id);
    }
  }
  /**
   * Take a garment's placement away (one made from a recipe: it is made again as its values build it, VRMX-W W48d), as
   * one undo step. → { changed, revision, info, remade } | null for an item with no recipe
   */
  async function clearItemPlace(id) {
    canChangeCloset();
    const e = placeable(id);
    const s = await specBytes();
    const { clearPlacement } = await import('../clothes/place.js');
    const r = await clearPlacement(closetOps.copyOut(raw.bundle, id), { spec: s });
    if (!r) return null;
    if (!r.bytes) return { changed: false, revision: r.item.manifest.revision ?? 1, info: r.info, remade: [] };
    const { changed } = await closetStep(`Clear the placement of ${e.name}`, (b) => placedStep(b, e, r, s));
    return { changed, revision: r.item.manifest.revision, info: r.info, remade: r.remade || [] };
  }
  /**
   * What the closet's clothes are as items: each one's revision, and the extensions it holds, by which the module that
   * made it is known (the shell's `edits.holds`). In the closet's order, which an item keeps when it is updated.
   * → [{ id, revision, holds: [extension names], worn }]
   */
  async function clothesAsItems() {
    if (!raw.bundle) return [];
    const b = raw.bundle, { items, worn } = closetOps.closetOf(b), out = [];
    for (const e of items.filter(isClothes)) {
      const m = (await closetOps.itemOf(b, e.id)).manifest;
      out.push({ id: e.id, revision: m.revision ?? 1, holds: Object.keys(m.extensions || {}), worn: worn.items.includes(e.id) });
    }
    return out;
  }
  /** A closet item's file as it stands (.vrmxw bytes), placed changes and all. */
  function itemBytes(id) {
    if (!raw.bundle) throw new Error('no character is open');
    return closetOps.copyOut(raw.bundle, id);
  }

  // ---- the closet's saved outfits (VRMX-A §7.4; vrmx-core's closet operations) -------------------------------
  const outfitOf = (id) => closetOps.closetOf(raw.bundle).outfits.find((o) => o.id === id) || null;
  /**
   * Save what is worn besides the hair as an outfit: a new one named `name`, or over one (`over`, its id: it then
   * holds what is worn now, and takes `name` when one is given). The hair and what goes with it are not part of an
   * outfit. One undo step. → { id }
   */
  async function saveOutfit(name, { over = null } = {}) {
    canChangeCloset();
    const was = over != null ? outfitOf(over) : null;
    if (over != null && !was) throw new Error('that outfit is not in the closet');
    const called = String(name || '').trim() || was?.name || '';
    if (!called) throw new Error('an outfit needs a name');
    if (!was && closetOps.closetOf(raw.bundle).outfits.some((o) => o.name === called)) throw new Error(`there is already an outfit called "${called}"`);
    let id = over;
    await closetStep(was ? `Update the outfit ${was.name}` : `Save the outfit ${called}`, async (b) => {
      const c = closetOps.closetOf(b);
      if (!c.worn.items.some((x) => isClothes(c.items.find((e) => e.id === x)))) throw new Error('nothing is worn besides the hair: there is nothing to save as an outfit');
      // (vrmx-core saves the clothes worn, and records it as the outfit worn)
      ({ id } = await closetOps.saveOutfit(b, called, was ? { over } : {}));
    });
    return { id };
  }
  /**
   * Put a saved outfit on: the clothes worn are replaced by its items; the hair and what goes with it stay as they
   * are. One undo step. again: the next revision of its items that lie otherwise with each other now. → { removed, added } (item ids)
   * @param {string} id @param {{ again?: Uint8Array[] }} [opts]
   */
  async function applyOutfit(id, { again = [] } = {}) {
    const o = outfitOf(id);
    if (!o) throw new Error('that outfit is not in the closet');
    let r = { removed: [], added: [] };
    // (vrmx-core's rule: what goes with the hair is the hair's, not an outfit's. It stays on, and an older outfit's
    // own is not put on)
    canChangeCloset();
    const next = await readAll(again);
    await closetStep(`Wear the outfit ${o.name}`, async (b) => { const before = wornClothes(b); await hungAgain(b, next); r = await closetOps.applyOutfit(b, id, { spec: await specBytes() }); await sweepReadyMade(b, before); });
    return { removed: r.removed || [], added: r.added || [] };
  }
  /** Rename a saved outfit. One undo step. */
  async function renameOutfit(id, name) {
    const o = outfitOf(id);
    if (!o) throw new Error('that outfit is not in the closet');
    const called = String(name || '').trim();
    if (!called) throw new Error('an outfit needs a name');
    if (closetOps.closetOf(raw.bundle).outfits.some((x) => x.id !== id && x.name === called)) throw new Error(`there is already an outfit called "${called}"`);
    return (await closetStep(`Rename the outfit ${o.name}`, (b) => closetOps.renameOutfit(b, id, called))).changed;
  }
  /** Delete a saved outfit; what is worn and the closet's items stay. One undo step. */
  async function deleteOutfit(id) {
    const o = outfitOf(id);
    if (!o) throw new Error('that outfit is not in the closet');
    return (await closetStep(`Delete the outfit ${o.name}`, (b) => closetOps.deleteOutfit(b, id))).changed;
  }

  /** The fine-tuning of what is shown, for the stage's live fit: { itemId: adjust }. */
  function shownAdjusts() {
    const closet = raw.bundle?.docs?.closet;
    return Object.fromEntries(shownEntries(closet).filter((e) => e.fitting?.adjust).map((e) => [e.id, e.fitting.adjust]));
  }

  return {
    state,
    newCharacter, openCharacter, saveCharacter, exportVrm, measureNow,
    setEdit, setEdits, undo, redo,
    asOne, settled, asItIs, stillIs, marking, fileNow, skinShowing,
    setEyePreset, setEyeSettings,
    editState, setStateDoc, setStateEyePreset, setStateEyeSettings, resetStateEyes, stateEyes,
    stateMouth, stateMouthStart, setStateMouth, resetStateMouth,
    /** The expression states as they stand ({ [state]: document }), and the mouth document (the states name its states). */
    statesDoc: () => raw.statesDoc,
    mouthDoc: () => raw.bundle?.docs?.mouth || null,
    /** The base's eye targets ({ [target]: { material } }), for a state's own eye art when the eyes are Spec's own. */
    baseEyeTargets: async () => (await base()).targets,
    slotOf, wearHair, wearClosetHair, takeOffHair, recolourHair, hairColour, setHairFit, adjustsWithHairFit, hairClearance, pushHairOut, wornHairForDesigner, shownModel, shownAdjusts, shownPress, shownLift, fitShown, restShapes, wearItems, takeOffItem, putOnItem, wornWith, wearOnly, removeSpare, setMakesAgain, placeInfoOf, changeItemPlace, clearItemPlace, itemBytes, clothesAsItems, rename, saveOutfit, applyOutfit, renameOutfit, deleteOutfit,
    /** A closet entry's thumbnail (PNG bytes), by its path in the bundle. */
    closetPicture: (path) => (path ? raw.bundle?.entries.get(path) || null : null),
    /** The eyes document as it stands, and a picture it names (PNG bytes), from this session's or the file's. */
    eyesDoc: () => raw.eyesDoc,
    eyePicture,
    presets,
    /** Spec's bytes (loaded once) and their sha256. */
    specBytes, specSha: () => raw.specSha,
    /** The bundle as it stands (for the stage, the tests and the handle). */
    bundle: () => raw.bundle,
    /** The edit document as it stands. */
    doc: () => raw.doc,
    /** The edit document's hash, as avatar.of records it (VRMX-A §4.2). */
    docHash: async () => (raw.bundle?.docs?.edits ? editsHash(raw.bundle.docs.edits) : null),
  };
}
