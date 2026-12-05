// The user's own presets (gap plan B14, PRD H2-16 "Custom"), kept in the browser: hairstyles and elements saved from
// the Preset Library, each with its picture. A database of its own, apart from the open project's (projectStore.js),
// which is rewritten to hold exactly the project's files and cleared by New Project.
//
// A record: { id, kind: 'hairstyle' | 'element', name, text (the document's text), thumbnail (PNG bytes or null),
// licences (the licence records of the project it was saved from: hair traced from a generated hair keeps them),
// created (ISO time) }. Blocked or full storage fails quietly: list() is then empty and put() says it didn't work.
const DB = 'vrmx-hair-presets', STORE = 'custom', VERSION = 1;

function open() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('no IndexedDB')); return; }
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
const done = (tx) => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });

export function createPresetStore() {
  let db = null;
  const ready = () => (db ? Promise.resolve(db) : open().then((d) => (db = d)));
  return {
    /** Every saved preset, oldest first; empty when there are none or storage is blocked. */
    async list() {
      try {
        const d = await ready(), st = d.transaction(STORE, 'readonly').objectStore(STORE);
        const all = await new Promise((res, rej) => { const q = st.getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
        return all.map((r) => ({ ...r, thumbnail: r.thumbnail ? new Uint8Array(r.thumbnail) : null })).sort((a, b) => String(a.created).localeCompare(String(b.created)));
      } catch { return []; }
    },
    /** Keep a preset (a plain record, as above). → whether it worked */
    async put(rec) {
      try {
        const d = await ready(), tx = d.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put({ ...rec, licences: JSON.parse(JSON.stringify(rec.licences || [])) });
        await done(tx);
        return true;
      } catch { return false; }
    },
    /** Forget a preset. → whether it worked */
    async remove(id) {
      try { const d = await ready(), tx = d.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(id); await done(tx); return true; } catch { return false; }
    },
  };
}
