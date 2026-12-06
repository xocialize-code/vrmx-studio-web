// The open character: a .vrmxa bundle (VRMX-A) and its edit document, for the Avatar Editor's File menu and its handle.
// Ported from VRMXA Avatar Studio's character store (app/src/character/store.js: newCharacter, openCharacter,
// saveCharacter, setEdit, setEdits, undo, redo), cut down to phase 1 step 4: New (a copy of Spec), Open, Save, and the
// edit document changed with undo and redo. The closet, the eyes, the layers and the database are carried as they are;
// editing them comes in later steps (5: eyes; 6: hair; 7: the thumbnail and measurements on Save, Export VRM).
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
//   store.state                                      what the screens show (reactive)
import { reactive, markRaw } from 'vue';
import { readBundle, writeBundle, checkBundle, createBundle, setDocument, touchBundle, standardBase, sha256, RefusedError } from '@vrmxa-core/index.js';
import { newEdits, readEdits, editsForSave, editsHash, editsChangeLook, changedPaths, bakeAvatar, setEdit as setDocEdit, setEdits as setDocEdits, editLabel, faceInfo } from '@vrmxa-core/edit/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import * as closetOps from '@vrmxa-core/closet/index.js';
import { newCharacterMeta, writeShownPermissions } from '@vrmxa-core/character/index.js';

/** Who a new character's VRM names as its author, and the bundle's generator (VRMX-A §4.1). */
export const AUTHOR = 'VRMX Studio';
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
  /** what the closet wears: the hair and the number of items (shown on the stage from step 6) */
  worn: { hair: null, items: 0 },
  /** sections the file has, by name (eyes, closet, animations …) */
  sections: [],
  database: false,
  /** the edit document as read: its edits, the keys not applied, and why it was refused if it was */
  edits: {}, ignored: [], refusal: null,
  /** the edit document differs from the one opened or last saved (by identity: an edit undone is not a change) */
  dirty: false,
  /** the undo and redo lists' labels, the next step last */
  history: { undo: /** @type {string[]} */ ([]), redo: /** @type {string[]} */ ([]) },
  notice: '', error: '', busy: '',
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
 * @param {{ spec: () => Promise<Uint8Array>, download?: (bytes: Uint8Array, name: string) => void, now?: () => number }} io
 *   spec: Spec's bytes (the browser fetches models/spec.vrm; the tests read the specification's copy);
 *   download: hands a saved file to the person (the browser's download), skipped when absent;
 *   now: the clock the undo list joins drags by (the tests give their own)
 */
export function createCharacterStore({ spec, download = null, now = Date.now } = {}) {
  const state = reactive({ ...blank(), /** the face shapes Spec offers for the resting face: [{ key, group, label }] */ morphs: [] });
  // history entries hold the edit document (documents are never changed in place, so an entry is the document itself);
  // steps 5 and 6 add the eyes' and the closet's state beside it
  /** @type {{ bundle: any, doc: any, savedDoc: any, skippedEdits: string | null, spec: Uint8Array | null, specSha: string | null, undo: { label: string, key: string | null, at: number, doc: any }[], redo: { label: string, key: string | null, at: number, doc: any }[] }} */
  const raw = { bundle: null, doc: null, savedDoc: null, spec: null, specSha: null, undo: [], redo: [], skippedEdits: null };

  async function specBytes() {
    if (!raw.spec) {
      const bytes = await spec();
      raw.spec = markRaw(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      raw.specSha = await sha256(raw.spec);
      state.morphs = faceInfo(parseGlb(raw.spec).json).morphs.filter((m) => !m.bound).map(({ key, group, label }) => ({ key, group, label }));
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
    state.dirty = state.revision === 0 || raw.doc !== raw.savedDoc;
  }

  function resetHistory() {
    raw.undo = [];
    raw.redo = [];
    showHistory();
  }
  function showHistory() {
    state.history = { undo: raw.undo.map((e) => e.label), redo: raw.redo.map((e) => e.label) };
  }

  function describe(b) {
    const closet = b.docs.closet;
    state.worn = { hair: closet?.hair ?? null, items: closet?.worn?.items?.length ?? 0 };
    state.sections = Object.entries(b.docs).filter(([, v]) => v != null).map(([k]) => k).sort();
    state.database = !!b.manifest.database;
  }

  async function newCharacter({ name = 'Untitled' } = {}) {
    state.error = '';
    state.busy = 'Making a new character…';
    try {
      const s = await specBytes();
      const doc = newEdits({ madeOn: raw.specSha });
      // a new character starts with nothing allowed until the person chooses it (as the old studio's did, LIC-3)
      const avatar = bakeAvatar(s, doc, { meta: newCharacterMeta({ name, authors: [AUTHOR] }), metaMode: 'replace' }).bytes;
      raw.bundle = markRaw(createBundle({ avatar, base: standardBase('human'), generator: GENERATOR }));
      Object.assign(state, blank(), {
        open: true, id: raw.bundle.manifest.id, fileId: raw.bundle.manifest.fileId, name, revision: 0,
        base: { name: 'Spec', sha256: raw.specSha, known: true },
        dirty: true, notice: 'A new character, made from Spec. Nothing is saved yet.', opened: state.opened + 1,
      });
      describe(raw.bundle);
      raw.savedDoc = null;
      raw.skippedEdits = null;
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
      Object.assign(state, blank(), {
        open: true, id: bundle.manifest.id, fileId: bundle.manifest.fileId, name: bundle.manifest.title || 'Untitled', fileName,
        revision: bundle.manifest.revision,
        base: { name: bundle.manifest.base?.name || 'Spec', sha256: baseSha, known: baseSha === raw.specSha },
        opened: state.opened + 1,
      });
      describe(bundle);
      const doc = bundle.docs.edits || newEdits({ madeOn: raw.specSha });
      const skipped = (bundle.skipped || []).find((x) => x.section === 'edits' || x.section === 'appearance');
      raw.skippedEdits = skipped ? `${skipped.reason}; the character opens without its edits, which stay in the file as they are` : null;
      raw.savedDoc = doc;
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

  /**
   * Save the character as a .vrmxa: the edit document, avatar.vrm drawn again when the look changed (a new character,
   * or one whose avatar.vrm no longer matches its edits and closet), the permissions as shown, a new revision; then
   * vrmx-core's checker on the bytes written. → { bytes, fileName, size, sha256, problems }
   */
  async function saveCharacter({ download: give = true } = {}) {
    if (!state.open) throw new Error('no character is open');
    state.error = '';
    state.busy = 'Saving…';
    try {
      const b = raw.bundle;
      // corrections kept the pre-0.31 way move into the clips' fields (VRMX-A §8.4) before writing, as the old studio did
      await (await import('@vrmxa-core/anim/index.js')).migrateCorrections(b);
      const s = await specBytes();
      const refused = !!state.refusal;
      // The edit document is written only when it was edited here (or is new): editsForSave stamps this editor's name
      // in it, so writing an unedited one back changes its hash, which avatar.of and measurements.of record, and the
      // file would come back with avatar.vrm drawn again and its measurements stale for nothing.
      if (!refused && state.dirty && (b.docs.edits || editsChangeLook(state.edits) || state.revision === 0)) {
        setDocument(b, 'edits', editsForSave(raw.doc, { editor: GENERATOR, madeOn: raw.specSha }));
      }
      const lookChanged = state.revision === 0 || !(await closetOps.avatarIsCurrent(b));
      if (lookChanged) await closetOps.redrawAvatar(b, { spec: s, meta: { name: state.name } });
      // permissions never chosen and taken over from Spec are written as shown: nothing allowed (VRMX-A §5.3)
      writeShownPermissions(b);
      touchBundle(b);
      const bytes = await writeBundle(b);
      const problems = await checkBundle(bytes);
      const fileName = fileNameFor(state.name, state.fileName);
      const result = {
        bytes, fileName, size: bytes.length, sha256: await sha256(bytes), redrawn: lookChanged,
        problems: problems.map(({ severity, code, message, where }) => ({ severity, code, message, where })),
      };
      raw.savedDoc = raw.doc;
      Object.assign(state, { revision: b.manifest.revision, dirty: false, fileName, notice: `Saved ${fileName} (revision ${b.manifest.revision}).` });
      state.lastSave = { fileName, size: result.size, sha256: result.sha256, problems: result.problems };
      if (give && download) download(bytes, fileName);
      return result;
    } catch (e) {
      state.error = `Not saved: ${e?.message || e}`;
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
  function record(label, key) {
    const t = now();
    const last = raw.undo[raw.undo.length - 1];
    if (last && key && last.key === key && t - last.at < COALESCE_MS && !raw.redo.length) { last.at = t; return; }
    raw.undo.push({ label, key, at: t, doc: raw.doc });
    if (raw.undo.length > UNDO_LIMIT) raw.undo.shift();
    raw.redo = [];
    showHistory();
  }

  function take(doc, label, key) {
    if (JSON.stringify(doc) === JSON.stringify(raw.doc)) return false;
    record(label, key);
    takeDoc(doc);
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

  /** Take the last step back. → its label, or null when there is none. */
  function undo() {
    const e = raw.undo.pop();
    if (!e) return null;
    raw.redo.push({ label: e.label, key: null, at: 0, doc: raw.doc });
    takeDoc(e.doc);
    showHistory();
    return e.label;
  }

  /** Do the last step taken back again. → its label, or null. */
  function redo() {
    const e = raw.redo.pop();
    if (!e) return null;
    raw.undo.push({ label: e.label, key: null, at: 0, doc: raw.doc });
    takeDoc(e.doc);
    showHistory();
    return e.label;
  }

  return {
    state,
    newCharacter, openCharacter, saveCharacter,
    setEdit, setEdits, undo, redo,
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
