// The eye presets: the bundled ones (src/assets/library/eyes at the repository's root, made by scripts/make-eye-preset.mjs): the
// list, and each preset loaded once when it is first chosen. How the files are read is given (`read`), so the same
// library runs in the browser (the build's URLs, presets-browser.js) and in Node (the files, in the tests).
import { preparePreset } from './eyes.js';

/**
 * @param {{ list: { id: string, name: string }[], read: (id: string, file: string) => Promise<Uint8Array> }} io
 * → { list (the bundled ones), load(id) → prepared preset, add({ id, name, template, files }) → one of somebody's own, ready to be loaded, isBundled(id), loaded() → those loaded so far }
 */
export function createPresetLibrary({ list, read }) {
  const cache = new Map();
  async function loadNow(id) {
    const entry = list.find((p) => p.id === id);
    if (!entry) throw new Error(`no eye preset "${id}"; known: ${list.map((p) => p.id).join(', ')}`);
    const template = JSON.parse(new TextDecoder().decode(await read(id, 'template.json')));
    const names = [...new Set([...template.textures.flatMap((t) => t.layers.map((l) => l.file)), ...template.finished.map((f) => f.file)])];
    const files = Object.fromEntries(await Promise.all(names.map(async (f) => [f, await read(id, f)])));
    return preparePreset({ id, name: entry.name, template, files });
  }
  return {
    list,
    load(id) {
      if (!cache.has(id)) cache.set(id, loadNow(id).catch((e) => { cache.delete(id); throw e; }));
      return cache.get(id);
    },
    isBundled: (id) => list.some((p) => p.id === id),
    /** A design of somebody's own. It takes the place of what was there under its id: it may have been painted on since. */
    async add({ id, name, template, files }) {
      if (list.some((p) => p.id === id)) throw new Error(`${id} is a bundled preset`);
      const made = await preparePreset({ id, name, template, files });
      cache.set(id, Promise.resolve(made));
      return made;
    },
    /** The presets loaded so far (readEyes and the strengths need their templates). */
    async loaded() { return Promise.all([...cache.values()]); },
  };
}
