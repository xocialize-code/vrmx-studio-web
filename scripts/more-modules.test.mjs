// VRMX_STUDIO_MODULES: what is read from a folder, what is refused, and that the page can load the module it names.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { moreModules, readModules } from './more-modules.mjs';

const root = path.resolve(import.meta.dirname, '..');
const good = { id: 'notes', name: 'Notes', title: 'The Notes', icon: 'file-text', entry: 'src/module.ts', alias: { '@notes': 'src' } };
function folder(json) {
  const at = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'more-modules-')));
  fs.mkdirSync(path.join(at, 'src'));
  fs.writeFileSync(path.join(at, 'src/module.ts'), 'export default {};\n');
  if (json) fs.writeFileSync(path.join(at, 'studio-module.json'), typeof json === 'string' ? json : JSON.stringify(json));
  return at;
}

test('nothing asked for, nothing added', () => {
  const none = moreModules({ root, list: '' });
  assert.deepEqual([none.modules, none.alias, none.allow], [[], {}, []]);
  const list = none.plugin.resolveId('virtual:vrmx-studio/more-modules');
  assert.equal(none.plugin.load(list).replace(/\s/g, ''), 'exportdefault[];');
  none.plugin.generateBundle.call({ emitFile: () => assert.fail('no file without modules') });
});

test('a folder becomes a row, with its names and its entry', () => {
  const at = folder(good), more = moreModules({ root, list: ` ${at} :` }), said = [];
  assert.deepEqual(more.alias, { '@notes': path.join(at, 'src') });
  assert.deepEqual(more.allow, [at]);
  const text = more.plugin.load(more.plugin.resolveId('virtual:vrmx-studio/more-modules'));
  assert.ok(text.includes('"title":"The Notes"') && text.includes(`import(${JSON.stringify(path.join(at, 'src/module.ts'))})`));
  more.plugin.generateBundle.call({ emitFile: (f) => said.push(f) });
  assert.deepEqual(JSON.parse(said[0].source), [{ id: 'notes', name: 'Notes', title: 'The Notes', icon: 'file-text' }]);
});

test('a module that makes clothes says so', () => {
  const edits = { holds: 'x-example.notes', verb: 'Edit Notes', make: 'From Notes', about: 'Shirts with writing on them.' };
  const at = folder({ ...good, place: 'clothes', edits: { ...edits, more: 1 } }), more = moreModules({ root, list: at }), said = [];
  more.plugin.generateBundle.call({ emitFile: (f) => said.push(f) });
  assert.deepEqual(JSON.parse(said[0].source), [{ id: 'notes', name: 'Notes', title: 'The Notes', icon: 'file-text', place: 'clothes', edits }]);
});

test('what a module takes from the others is in its row, from its declaration for agents', () => {
  const at = folder(good), row = () => { const said = []; moreModules({ root, list: at }).plugin.generateBundle.call({ emitFile: (f) => said.push(f) }); return JSON.parse(said[0].source)[0]; };
  fs.mkdirSync(path.join(at, 'agent')); const says = (json) => fs.writeFileSync(path.join(at, 'agent/module.json'), json);
  says(JSON.stringify({ id: 'notes', takes: ['character', 'held'], use: 'Use in Notes' })); assert.deepEqual([row().takes, row().use], [['character', 'held'], 'Use in Notes']);
  says(JSON.stringify({ id: 'notes', takes: [] })); assert.ok(!('takes' in row())); says('{'); assert.throws(row, /agent\/module.json can't be read/);
});

test('a module with ready-made clothes names the file that lists them', () => {
  const at = folder({ ...good, place: 'clothes', wardrobe: 'src/wardrobe.js' }), said = [];
  assert.throws(() => readModules(at), /no "src\/wardrobe.js"/);
  fs.writeFileSync(path.join(at, 'src/wardrobe.js'), 'export default { cards: [], cuts: [], make() {} };\n');
  const more = moreModules({ root, list: at }), text = more.plugin.load(more.plugin.resolveId('virtual:vrmx-studio/more-modules'));
  assert.ok(text.includes(`wardrobe: () => import(${JSON.stringify(path.join(at, 'src/wardrobe.js'))})`));
  more.plugin.generateBundle.call({ emitFile: (f) => said.push(f) });
  assert.deepEqual(JSON.parse(said[0].source), [{ id: 'notes', name: 'Notes', title: 'The Notes', icon: 'file-text', place: 'clothes' }]);
});

test('a module brings files along, and a folder that is missing is only said', () => {
  const at = folder({ ...good, files: { 'notes-data': 'vendor/data' } }), said = [], warned = [];
  const build = () => { said.length = warned.length = 0; moreModules({ root, list: at }).plugin.generateBundle.call({ emitFile: (f) => said.push(f), warn: (w) => warned.push(w) }); return said.slice(1).map((f) => [f.fileName, String(f.source)]); };
  assert.deepEqual(build(), []); assert.match(warned[0], /"notes" is built without its files.*vendor\/data/);
  fs.mkdirSync(path.join(at, 'vendor/data/deep'), { recursive: true }); fs.mkdirSync(path.join(at, 'vendor/data/.git'));
  for (const [f, text] of [['b.bin', 'b'], ['deep/a.wasm', 'a'], ['.DS_Store', 'x'], ['.git/config', 'x']]) fs.writeFileSync(path.join(at, 'vendor/data', f), text);
  assert.deepEqual(build(), [['notes-data/b.bin', 'b'], ['notes-data/deep/a.wasm', 'a']]); assert.deepEqual(warned, []);
  // and the dev server has them, and nothing outside them
  const ways = {}; moreModules({ root, list: at }).plugin.configureServer({ middlewares: { use: (to, fn) => { ways[to] = fn; } } });
  let passed = 0; const ask = (urls) => { passed = 0; for (const url of urls) ways['/notes-data']({ url }, {}, () => { passed++; }); return passed; };
  assert.equal(ask(['/', '/none', '/deep', '/../../studio-module.json', '/%2e%2e/%2e%2e/studio-module.json']), 5);
  // no link leads out of the folder, or anywhere: it is named and left out
  fs.symlinkSync(path.join(at, 'studio-module.json'), path.join(at, 'vendor/data/out.json'));
  assert.deepEqual(build().map(([f]) => f), ['notes-data/b.bin', 'notes-data/deep/a.wasm']); assert.match(warned[0], /without out\.json .*links aren't followed/); assert.equal(ask(['/out.json']), 1);
});

test('without files, what is built is as it was before there were any', () => {
  const said = [], at = folder(good); moreModules({ root, list: at }).plugin.generateBundle.call({ emitFile: (f) => said.push(f), warn: (w) => assert.fail(w) });
  assert.deepEqual(said, [{ type: 'asset', fileName: 'more-modules.json', source: `${JSON.stringify([{ id: 'notes', name: 'Notes', title: 'The Notes', icon: 'file-text' }], null, 1)}\n` }]);
});

test('its packages are this repository\'s; its own files and everybody else\'s are left alone', () => {
  const at = folder(good), { plugin } = moreModules({ root, list: at }), asked = [];
  const ask = (id, importer) => plugin.resolveId.call({ resolve: (x, from) => { asked.push([x, from]); return x; } }, id, importer, {});
  const from = path.join(at, 'src/module.ts');
  ask('vue', from); ask('@vue/shared', `${from}?vue&type=script`); ask('./near.js', from); ask('/abs/file.js', from); ask('vue', path.join(root, 'src/Shell.vue'));
  assert.deepEqual(asked, [['vue', path.join(root, 'package.json')], ['@vue/shared', path.join(root, 'package.json')]]);
});

test('what is wrong is said', () => {
  const says = (json, why, list) => assert.throws(() => readModules(list ?? folder(json)), why);
  says(null, /can't be read/);
  says('{', /can't be read/);
  says({ ...good, title: '' }, /names no title/);
  says({ ...good, id: 'My Notes' }, /isn't an id/);
  // every module of the page's own, so that a new one can't be forgotten here
  const own = [...fs.readFileSync(path.join(root, 'src/modules.ts'), 'utf8').matchAll(/^ +\{ id: '([a-z-]+)', name:/gm)].map((m) => m[1]);
  assert.ok(own.length >= 4 && own.includes('scene')); for (const id of own) says({ ...good, id }, /already/);
  says({ ...good, entry: 'src/none.ts' }, /no "src\/none.ts"/);
  says({ ...good, entry: '../../etc/hosts' }, /in its folder/);
  says({ ...good, alias: { '@x': '..' } }, /in its folder/);
  says({ ...good, wardrobe: '../wardrobe.js' }, /in its folder/);
  says({ ...good, files: { data: '../data' } }, /isn't in its folder/);
  says({ ...good, files: { '../data': 'data' } }, /isn't a folder's name/);
  for (const there of ['assets', 'models', 'samples']) says({ ...good, files: { [there]: 'data' } }, /beside the page already/);
  for (const no of ['index.html', 'engine.json', 'more-modules.json', '/data', 'a/b', 'a\\b', '..', '']) says({ ...good, files: { [no]: 'data' } }, /isn't a folder's name/);
  const away = fs.mkdtempSync(path.join(os.tmpdir(), 'away-')), led = folder({ ...good, files: { data: 'data' } }); fs.symlinkSync(away, path.join(led, 'data'));
  assert.throws(() => readModules(led), /isn't in its folder/);
  const other = folder({ ...good, id: 'more-notes', files: { data: 'data' } }); assert.throws(() => readModules(`${folder({ ...good, files: { data: 'data' } })}:${other}`), /beside the page already/);
  says({ ...good, place: 'attic' }, /no place "attic"; there is: clothes/);
  says({ ...good, place: 'toString' }, /no place/);
  says({ ...good, edits: { holds: 'x-example.notes' } }, /edits names no verb/);
  const at = folder(good);
  says(null, /already/, `${at}:${at}`);
});
