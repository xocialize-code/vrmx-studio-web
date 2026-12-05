// The open hair project kept in the browser between visits (gap plan A2): its files by path in IndexedDB, written
// as they change, so a reload brings back the generated hair, its edits and placement, the pictures and the last item.
// The hairstyle document has its own, quicker copy in localStorage (editor.js), which is the one a reload takes.
// Blocked or full storage fails quietly: Save Project still works.
const DB = 'vrmxa-hair-editor', STORE = 'project', VERSION = 1;

function open() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('no IndexedDB')); return; }
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
const done = (tx) => new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });

export function createProjectStore() {
  let db = null;
  const written = new Map(); // path → the bytes object last written (unchanged objects aren't written again)
  const ready = () => (db ? Promise.resolve(db) : open().then((d) => (db = d)));
  return {
    /** The stored files, path → Uint8Array; empty when there are none or storage is blocked. */
    async read() {
      try {
        const d = await ready(), tx = d.transaction(STORE, 'readonly'), st = tx.objectStore(STORE);
        const keys = await new Promise((res, rej) => { const q = st.getAllKeys(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
        const vals = await new Promise((res, rej) => { const q = st.getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
        const out = new Map(keys.map((k, i) => [String(k), new Uint8Array(vals[i])]));
        for (const [k, v] of out) written.set(k, v);
        return out;
      } catch { return new Map(); }
    },
    /** Make the store hold exactly `files` (path → Uint8Array), writing only what changed. → whether it worked */
    async write(files) {
      try {
        const d = await ready(), tx = d.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
        for (const k of [...written.keys()]) if (!files.has(k)) { st.delete(k); written.delete(k); }
        for (const [k, v] of files) if (written.get(k) !== v) { st.put(v, k); written.set(k, v); }
        await done(tx);
        return true;
      } catch { written.clear(); return false; }
    },
    async clear() {
      written.clear();
      try { const d = await ready(), tx = d.transaction(STORE, 'readwrite'); tx.objectStore(STORE).clear(); await done(tx); } catch { /* blocked */ }
    },
  };
}
