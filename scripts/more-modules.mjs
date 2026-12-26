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
// A module that needs files as they are, beside the page (a program it loads when it is wanted, a model), names their
// folders: "files": { "notes-data": "vendor/data" } puts the folder's files at notes-data/ next to index.html. What isn't
// there is left out, and the build says so. Only what really lies in the module's folder goes along: no link leads out of it.
//
// id, name, title and icon (and those two) are a row of src/modules.ts; entry's default export is the module's root component, as in
// modules/*/src/module.ts; alias (optional) are the names its own files use for its folders. The packages its files name
// (vue, the icons, fflate …) are this repository's, so it needs no node_modules of its own, and there is one copy of each.
import fs from 'node:fs';
import path from 'node:path';
import { PLACES } from '../src/places.js';

const LIST = 'virtual:vrmx-studio/more-modules';
const OWN = ['hair', 'avatar', 'item', 'scene'], EDITS = ['holds', 'verb', 'make', 'about'];
/** The folders the build has beside its page without any module; what public/ brings is added to them. */
const BESIDE = ['assets', 'models', 'samples'];

/** Reads the folders' studio-module.json files. → [{ id, name, title, icon, place?, takes?, edits?, folder, entry, wardrobe?, alias, files }], or throws saying what is wrong */
export function readModules(list, { own = OWN, beside = BESIDE } = {}) {
  const taken = new Set(own), places = new Set(beside), out = [];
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
    const files = Object.entries(m.files || {}).map(([to, from]) => {
      if (!/^[a-z][a-z0-9-]*$/.test(to)) throw new Error(`${file}: files names "${to}", which isn't a folder's name (small letters, digits and -)`);
      if (places.has(to)) throw new Error(`${file}: there is a folder "${to}" beside the page already`);
      places.add(to);
      const at = path.resolve(folder, String(from));
      if (!at.startsWith(folder + path.sep) || (fs.existsSync(at) && !within(folder, at))) throw new Error(`${file}: files names "${from}", which isn't in its folder`);
      return { to, from: at };
    });
    out.push({ id: m.id, name: m.name, title: m.title, icon: m.icon, ...(m.place ? { place: m.place } : {}), ...takesOf(folder, file), ...(m.edits ? { edits: Object.fromEntries(EDITS.map((k) => [k, m.edits[k]])) } : {}), folder, entry: inside(m.entry), ...(m.wardrobe !== undefined ? { wardrobe: inside(String(m.wardrobe)) } : {}), alias, files });
  }
  return out;
}

/** What the module takes from the others and what the button for that is called (docs/AGENTS.md), from the declaration it has for agents: it is the same for a person. → { takes, use? } or {} */
function takesOf(folder, file) {
  const at = path.join(folder, 'agent/module.json'); if (!fs.existsSync(at)) return {};
  let takes, use; try { ({ takes, use } = JSON.parse(fs.readFileSync(at, 'utf8'))); } catch (e) { throw new Error(`${file}: its agent/module.json can't be read (${e.message})`); }
  return Array.isArray(takes) && takes.length ? { takes: takes.map(String), ...(typeof use === 'string' && use ? { use } : {}) } : {};
}
/** Does a file or folder that is there lie in this folder, with every link followed? */
function within(folder, at) { return fs.realpathSync(at).startsWith(fs.realpathSync(folder) + path.sep); }
/** What is in a folder and the folders in it, as paths from it, hidden ones left out: files, and links, which aren't followed. */
function inside(folder) {
  const all = fs.readdirSync(folder, { recursive: true, withFileTypes: true }).map((e) => ({ e, p: path.relative(folder, path.join(e.parentPath, e.name)) })).filter(({ p }) => !p.split(path.sep).some((x) => x.startsWith('.')));
  const which = (is) => all.filter(({ e }) => is(e)).map(({ p }) => p).sort();
  return { files: which((e) => e.isFile()), links: which((e) => e.isSymbolicLink()) };
}
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg' };

/** For vite.config.ts: the plugin, and what resolve.alias and server.fs.allow need. root: this repository's folder. */
export function moreModules({ root, list = process.env.VRMX_STUDIO_MODULES }) {
  const shared = path.join(root, 'modules/hair/public'), modules = readModules(list, { beside: [...BESIDE, ...(fs.existsSync(shared) ? fs.readdirSync(shared) : [])] }), rows = modules.map(({ id, name, title, icon, place, takes, use, edits }) => ({ id, name, title, icon, ...(place ? { place } : {}), ...(takes ? { takes } : {}), ...(use ? { use } : {}), ...(edits ? { edits } : {}) }));
  const beside = modules.flatMap((m) => m.files.map((f) => ({ ...f, id: m.id })));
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
      generateBundle() {
        if (rows.length) this.emitFile({ type: 'asset', fileName: 'more-modules.json', source: `${JSON.stringify(rows, null, 1)}\n` });
        for (const f of beside) {
          if (!fs.existsSync(f.from)) { this.warn(`"${f.id}" is built without its files: there is no ${f.from}`); continue; }
          const { files, links } = inside(f.from);
          if (links.length) this.warn(`"${f.id}" is built without ${links.join(', ')} of its files: links aren't followed`);
          for (const p of files) this.emitFile({ type: 'asset', fileName: `${f.to}/${p.split(path.sep).join('/')}`, source: fs.readFileSync(path.join(f.from, p)) });
        }
      },
      configureServer(server) {
        for (const f of beside) server.middlewares.use(`/${f.to}`, (req, res, next) => {
          const p = path.join(f.from, decodeURIComponent(String(req.url).split('?')[0]));
          if (!p.startsWith(f.from + path.sep) || !fs.existsSync(p) || !within(f.from, p) || !fs.statSync(p).isFile()) return next();
          res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream'); fs.createReadStream(p).pipe(res);
        });
      },
    },
  };
}
