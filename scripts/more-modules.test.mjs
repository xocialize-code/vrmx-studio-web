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

test('a module with ready-made clothes names the file that lists them', () => {
  const at = folder({ ...good, place: 'clothes', wardrobe: 'src/wardrobe.js' }), said = [];
  assert.throws(() => readModules(at), /no "src\/wardrobe.js"/);
  fs.writeFileSync(path.join(at, 'src/wardrobe.js'), 'export default { cards: [], cuts: [], make() {} };\n');
  const more = moreModules({ root, list: at }), text = more.plugin.load(more.plugin.resolveId('virtual:vrmx-studio/more-modules'));
  assert.ok(text.includes(`wardrobe: () => import(${JSON.stringify(path.join(at, 'src/wardrobe.js'))})`));
  more.plugin.generateBundle.call({ emitFile: (f) => said.push(f) });
  assert.deepEqual(JSON.parse(said[0].source), [{ id: 'notes', name: 'Notes', title: 'The Notes', icon: 'file-text', place: 'clothes' }]);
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
  says({ ...good, id: 'hair' }, /already/);
  says({ ...good, entry: 'src/none.ts' }, /no "src\/none.ts"/);
  says({ ...good, entry: '../../etc/hosts' }, /in its folder/);
  says({ ...good, alias: { '@x': '..' } }, /in its folder/);
  says({ ...good, wardrobe: '../wardrobe.js' }, /in its folder/);
  says({ ...good, place: 'attic' }, /no place "attic"; there is: clothes/);
  says({ ...good, place: 'toString' }, /no place/);
  says({ ...good, edits: { holds: 'x-example.notes' } }, /edits names no verb/);
  const at = folder(good);
  says(null, /already/, `${at}:${at}`);
});
