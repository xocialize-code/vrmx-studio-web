// The pictures of a person's own clothes and outfits. They are made one after another in the background, never while
// something is being put on, and kept in the browser (IndexedDB) by what they show, so that each is made once.
import { reactive, toRaw } from 'vue';

const MOST = 400; // pictures kept; beyond that all go, and those that are looked at are made again
/** Where they are kept: get(key) → bytes or undefined; put(key, bytes). Without IndexedDB nothing is kept. */
export function browserCache(name = 'vrmx-wardrobe-pictures') {
  let db = null;
  const asked = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const opened = () => (db ??= new Promise((res, rej) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('pictures'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const at = async (mode) => (await opened()).transaction('pictures', mode).objectStore('pictures');
  return {
    get: async (key) => { try { return await asked((await at('readonly')).get(key)); } catch { return undefined; } },
    put: async (key, bytes) => { try { if ((await asked((await at('readonly')).count())) >= MOST) await asked((await at('readwrite')).clear()); await asked((await at('readwrite')).put(bytes, key)); } catch { /* made again next time */ } },
  };
}

/** figure(spec's bytes, [.vrmxw bytes]) → a dressed figure's PNG; busy: () => whether she is being dressed just now */
export function createPictures({ figure, busy = () => false, cache = browserCache(), show = (png) => URL.createObjectURL(new Blob([png], { type: 'image/png' })) }) {
  const urls = reactive(/** @type {Record<string, string>} */ ({}));
  const done = new Set();
  let queue = [], running = null;
  const keep = (key, png) => { done.add(key); if (png) urls[key] = show(png); };
  async function run() {
    while (queue.length) {
      const job = queue.shift();
      for (const key of job.keys) if (!done.has(key)) { const png = await cache.get(key); if (png) keep(key, png); }
      if (job.keys.every((k) => done.has(k))) continue;
      while (busy()) await new Promise((r) => setTimeout(r, 150));
      try { const made = await job.make(); for (const key of job.keys) { if (!done.has(key) && made[key]) await cache.put(key, toRaw(made[key])); keep(key, made[key]); } } catch (e) { console.warn('[avatar] a picture', e); for (const key of job.keys) done.add(key); }
    }
  }
  return {
    urls, figure,
    /** The pictures wanted now, [{ keys, make: → { key: PNG or null } }]: what was still waiting and isn't wanted any more is dropped. */
    want(jobs) { queue = jobs.filter((j) => j.keys.some((k) => !done.has(k))); running ??= run().finally(() => { running = null; }); return running; },
  };
}

let worker = null, asked = 0;
const waiting = new Map();
/** Draws a dressed figure in a worker of its own (./figure.worker.js). */
export function figureInWorker(spec, items) {
  if (!worker) {
    worker = new Worker(new URL('./figure.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { const w = waiting.get(data.n); waiting.delete(data.n); if (data.error) w?.rej(new Error(data.error)); else w?.res(data.png); };
    worker.onerror = (e) => { for (const w of waiting.values()) w.rej(new Error(e.message || 'the drawing stopped')); waiting.clear(); worker = null; };
    worker.postMessage({ spec });
  }
  const n = ++asked;
  return new Promise((res, rej) => { waiting.set(n, { res, rej }); worker.postMessage({ n, items: items.map((b) => toRaw(b)) }); });
}
