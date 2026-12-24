// Modules that live outside this repository, built into the shell after its own (docs/MORE-MODULES.md).
//
//   VRMX_STUDIO_MODULES   their folders, separated by ':' (none when it isn't set, as on the web)
//
// Such a folder has a studio-module.json at its top:
//
//   { "id": "notes", "name": "Notes", "title": "Notes", "icon": "file-text",
//     "entry": "src/module.ts", "alias": { "@notes": "src" } }
//
// A module that makes clothes adds two fields, and stands behind the selector's Clothes entry instead of having its own:
//
//   "place": "clothes",
//   "edits": { "holds": "x-example.notes", "verb": "Edit Notes", "make": "From Notes", "about": "What for, in one line." }
//
// and a third, if it has ready-made clothes for the wardrobe there: "wardrobe": "src/wardrobe.js", a file of its folder.
//
// id, name, title and icon (and those two) are a row of src/modules.ts; entry's default export is the module's root component, as in
// modules/*/src/module.ts; alias (optional) are the names its own files use for its folders. The packages its files name
// (vue, the icons, fflate …) are this repository's, so it needs no node_modules of its own, and there is one copy of each.
import fs from 'node:fs';
import path from 'node:path';
import { PLACES } from '../src/places.js';

const LIST = 'virtual:vrmx-studio/more-modules';
const OWN = ['hair', 'avatar', 'item'], EDITS = ['holds', 'verb', 'make', 'about'];

/** Reads the folders' studio-module.json files. → [{ id, name, title, icon, place?, edits?, folder, entry, wardrobe?, alias }], or throws saying what is wrong */
export function readModules(list, { own = OWN } = {}) {
  const taken = new Set(own), out = [];
  for (const given of String(list || '').split(':').map((x) => x.trim()).filter(Boolean)) {
    const file = path.join(path.resolve(given), 'studio-module.json');
    let m;
    try { m = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`VRMX_STUDIO_MODULES: ${file} can't be read (${e.message})`); }
    for (const k of ['id', 'name', 'title', 'icon', 'entry']) if (typeof m[k] !== 'string' || !m[k]) throw new Error(`${file} names no ${k}`);
    if (!/^[a-z][a-z0-9-]*$/.test(m.id)) throw new Error(`${file}: "${m.id}" isn't an id (small letters, digits and -)`);
    if (taken.has(m.id)) throw new Error(`${file}: there is a module "${m.id}" already`);
    taken.add(m.id);
    if (m.place !== undefined && !Object.hasOwn(PLACES, m.place)) throw new Error(`${file}: there is no place "${m.place}"; there is: ${Object.keys(PLACES).join(', ')}`);
    if (m.edits !== undefined) for (const k of EDITS) if (typeof m.edits?.[k] !== 'string' || !m.edits[k]) throw new Error(`${file}: edits names no ${k}`);
    const folder = fs.realpathSync(path.dirname(file)), inside = (p) => {
      const at = path.resolve(folder, p);
      if (!at.startsWith(folder + path.sep) || !fs.existsSync(at)) throw new Error(`${file}: there is no "${p}" in its folder`);
      return at;
    };
    const alias = Object.fromEntries(Object.entries(m.alias || {}).map(([k, p]) => [k, inside(p)]));
    out.push({ id: m.id, name: m.name, title: m.title, icon: m.icon, ...(m.place ? { place: m.place } : {}), ...(m.edits ? { edits: Object.fromEntries(EDITS.map((k) => [k, m.edits[k]])) } : {}), folder, entry: inside(m.entry), ...(m.wardrobe !== undefined ? { wardrobe: inside(String(m.wardrobe)) } : {}), alias });
  }
  return out;
}

/** For vite.config.ts: the plugin, and what resolve.alias and server.fs.allow need. root: this repository's folder. */
export function moreModules({ root, list = process.env.VRMX_STUDIO_MODULES }) {
  const modules = readModules(list), rows = modules.map(({ id, name, title, icon, place, edits }) => ({ id, name, title, icon, ...(place ? { place } : {}), ...(edits ? { edits } : {}) }));
  const theirs = (file) => { const f = String(file).replace(/^\0+/, '').split('?')[0]; return modules.some((m) => f.startsWith(m.folder + path.sep)); };
  return {
    modules,
    alias: Object.assign({}, ...modules.map((m) => m.alias)),
    allow: modules.map((m) => m.folder),
    plugin: {
      name: 'vrmx-studio-web:more-modules',
      enforce: 'pre',
      resolveId(id, importer, opts) {
        if (id === LIST) return `\0${LIST}`;
        // (their aliases are resolved by now: what is left without a path is a package)
        if (importer && theirs(importer) && /^[@a-z]/i.test(id) && !path.isAbsolute(id)) return this.resolve(id, path.join(root, 'package.json'), { ...opts, skipSelf: true });
        return null;
      },
      load(id) {
        if (id !== `\0${LIST}`) return null;
        return `export default [\n${modules.map((m, i) => `  { ...${JSON.stringify(rows[i])}, load: () => import(${JSON.stringify(m.entry)})${m.wardrobe ? `, wardrobe: () => import(${JSON.stringify(m.wardrobe)})` : ''} },\n`).join('')}];\n`;
      },
      // for a host that lists the modules before the page is up (VRMX Studio on the Mac)
      generateBundle() { if (rows.length) this.emitFile({ type: 'asset', fileName: 'more-modules.json', source: `${JSON.stringify(rows, null, 1)}\n` }); },
    },
  };
}
