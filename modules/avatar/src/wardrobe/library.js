// The projects a host keeps for the modules that make clothes (VRMX Studio on the Mac: its Library's Clothing and Garments
// folders), read for the wardrobe: which garments each holds. Nothing is written, and nothing is moved. On the web there
// is no Library: the list is empty.
import { reactive } from 'vue';
import { short } from './yours.js';

/**
 * host: () => { clothes?, clothesFiles? }: `clothes()` → { projects: [{ format, id, name, modified, word? }] }, `clothesFiles({ format, id })` → { files: { path: base64 } } or { failed }
 * kinds: the modules' `yours` (docs/MORE-MODULES.md): [{ module, format, word, read }]
 * → { state: { projects: [{ key, module, word, format, id, name, modified, garments }], failed: [names] }, load(), files(project) }
 */
export function createLibrary({ host, kinds }) {
  const state = reactive({ projects: /** @type {any[]} */ ([]), failed: /** @type {string[]} */ ([]) });
  const known = new Map(); // a project's key, which changes with it → what was read
  const keyOf = (p) => `${p.format}/${p.id}/${p.modified}`;
  async function files(p) {
    const r = await host().clothesFiles({ format: p.format, id: p.id });
    if (!r?.files) throw new Error(r?.failed || `“${p.name}” could not be read from the Library.`);
    return r.files;
  }
  async function readAll() {
    const h = host();
    if (!h?.clothes || !h?.clothesFiles) return state;
    const listed = (await h.clothes())?.projects || [], list = [], failed = [], seen = new Set();
    for (const p of listed) {
      if (seen.has(`${p.format}/${p.id}`)) continue; // a folder somebody copied: the same project
      seen.add(`${p.format}/${p.id}`);
      const kind = kinds().find((k) => k.format === p.format);
      if (!kind) continue;
      const key = keyOf(p);
      if (!known.has(key)) {
        try {
          const r = await kind.read(await files(p));
          known.set(key, { name: r.name, garments: r.garments.map(({ made, ...g }) => ({ sub: null, item: null, ...g, print: short(made) })) });
        } catch (e) { console.warn(`[avatar] ${p.name}:`, e); known.set(key, { failed: true }); }
      }
      const r = known.get(key);
      if (r.failed) failed.push(p.name); else if (r.garments.length) list.push({ key, module: kind.module, word: p.word || kind.word, format: p.format, id: p.id, name: r.name || p.name, modified: p.modified, garments: r.garments });
    }
    list.sort((a, b) => (a.modified < b.modified ? 1 : a.modified > b.modified ? -1 : 0)); // the one worked on last comes first
    if (JSON.stringify(list.map((p) => p.key)) !== JSON.stringify(state.projects.map((p) => p.key))) state.projects = list;
    state.failed = failed;
    return state;
  }
  let now = null, more = false;
  /** Reads the list, and the projects that are new or changed. One reading at a time; asked for during one, it reads once more after it. */
  async function load() {
    if (now) { more = true; return now; }
    now = (async () => { try { do { more = false; await readAll(); } while (more); } finally { now = null; } return state; })();
    return now;
  }
  return { state, load, files };
}
