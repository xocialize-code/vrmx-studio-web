// The open character: a .vrmxa bundle (VRMX-A) and its edit document, for the Avatar Editor's File menu and its handle.
// Ported from VRMXA Avatar Studio's character store (app/src/character/store.js: newCharacter, openCharacter,
// saveCharacter), cut down to phase 1 step 3: New (a copy of Spec), Open, Save. The closet, the eyes, the layers and the
// database are carried as they are; editing them comes in later steps (4: the edits and undo; 5: eyes; 6: hair; 7: the
// thumbnail and measurements on Save, Export VRM).
//
// It runs in a browser and in plain Node (the tests): Spec's bytes come from the caller (`spec()`), and sql.js from
// vrmx-core's own loader unless the page sets one (sqljs.js).
//
//   const store = createCharacterStore({ spec: async () => bytes });
//   await store.newCharacter({ name });             → { id, name }
//   await store.openCharacter(bytes, 'mira.vrmxa');  → { ok, error? }
//   await store.saveCharacter();                    → { bytes, fileName, size, sha256, problems }
//   store.state                                      what the screens show (reactive)
import { reactive, markRaw } from 'vue';
import { readBundle, writeBundle, checkBundle, createBundle, setDocument, touchBundle, standardBase, sha256, RefusedError } from '@vrmxa-core/index.js';
import { newEdits, readEdits, editsForSave, editsHash, editsChangeLook, changedPaths, bakeAvatar } from '@vrmxa-core/edit/index.js';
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
  dirty: false,
  notice: '', error: '', busy: '',
  /** the last save */
  lastSave: /** @type {null | { fileName: string, size: number, sha256: string, problems: { severity: string, code: string, message: string, where?: string }[] }} */ (null),
  /** counts each character shown, so the stage knows to load it again */
  opened: 0,
});

/**
 * @param {{ spec: () => Promise<Uint8Array>, download?: (bytes: Uint8Array, name: string) => void }} io
 *   spec: Spec's bytes (the browser fetches models/spec.vrm; the tests read the specification's copy);
 *   download: hands a saved file to the person (the browser's download), skipped when absent
 */
export function createCharacterStore({ spec, download = null } = {}) {
  const state = reactive(blank());
  const raw = { bundle: null, doc: null, spec: null, specSha: null };

  async function specBytes() {
    if (!raw.spec) {
      const bytes = await spec();
      raw.spec = markRaw(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      raw.specSha = await sha256(raw.spec);
    }
    return raw.spec;
  }

  function takeDoc(doc) {
    raw.doc = doc;
    const r = readEdits(doc);
    state.edits = r.edits;
    state.ignored = r.ignored;
    state.refusal = r.refused;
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
      takeDoc(doc);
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
      takeDoc(bundle.docs.edits || newEdits({ madeOn: raw.specSha }));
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

  return {
    state,
    newCharacter, openCharacter, saveCharacter,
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
