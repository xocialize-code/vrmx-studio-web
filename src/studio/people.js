// The characters that were handed from the Avatar Editor to other places of the studio, so that they are there again tomorrow: the last five, in this browser (or this app).
// They are copies, one for each character: the person's own files stay where they are, and nothing here is ever written back to them.
//   all() → [{ id, name, when, picture: Blob | null }], the last one first
//   keep({ id, name, bytes, picture }) → the list; fileOf(id) → the .vrmxa's bytes, or null; forget(id) → the list
//   onChange(fn) hears of every change, whichever place made it; → a function that stops it
export const MOST = 5;
/** The published figures (VRMX-A §5.1), Spec first: they are there without having been handed over. */
export const FIGURES = Object.freeze([{ id: 'spec', name: 'Spec' }, { id: 'spec-f', name: 'Spec-F' }, { id: 'spec-m', name: 'Spec-M' }]);
export const isFigure = (id) => FIGURES.some((f) => f.id === id);
const NAME = 'vrmx-studio-people', STORE = 'people', LOOK = 'looks', heard = new Set();
const told = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
let opening = /** @type {Promise<IDBDatabase> | null} */ (null);
function open() {
  return (opening ??= new Promise((yes, no) => {
    const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }); r.result.createObjectStore(LOOK, { keyPath: 'id' }); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; yes(r.result); }; r.onerror = () => { opening = null; no(r.error); };
  }));
}
/** One transaction. The files lie apart from the list, so that a list is read without them. */
async function within(mode, fn) {
  const t = (await open()).transaction([STORE, LOOK], mode), done = new Promise((yes, no) => { t.oncomplete = () => yes(undefined); t.onabort = t.onerror = () => no(t.error ?? new Error('It couldn’t be kept.')); });
  const out = await fn(t.objectStore(LOOK), t.objectStore(STORE)); await done; return out;
}
const sorted = (l) => l.sort((a, b) => b.when - a.when);

export async function all() { try { return sorted(await within('readonly', (list) => told(list.getAll()))); } catch { return []; } }
export async function fileOf(id) { return (await within('readonly', (_l, files) => told(files.get(id))))?.bytes ?? null; }
export async function keep({ id, name, bytes, picture = null }) {
  await within('readwrite', async (list, files) => {
    const others = sorted(await told(list.getAll())).filter((p) => p.id !== id), when = Math.max(Date.now(), (others[0]?.when ?? 0) + 1);
    list.put({ id, name, when, picture }); files.put({ id, bytes }); for (const p of others.slice(MOST - 1)) { list.delete(p.id); files.delete(p.id); }
  });
  return tell();
}
export async function forget(id) { await within('readwrite', async (list, files) => { list.delete(id); files.delete(id); }); return tell(); }
export function onChange(fn) { heard.add(fn); return () => { heard.delete(fn); }; }
async function tell() { const l = await all(); for (const fn of [...heard]) fn(l); return l; }
