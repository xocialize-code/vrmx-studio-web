// THIRD-PARTY-LICENCES.txt beside the page (scripts/notices.mjs): what comes in by a side door has to be in it too.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { filesOfPackages, notices } from './notices.mjs';

/** A stand-in for the engine: its notice maker says what it was given. */
function engine() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'notices-'))), src = path.join(dir, 'engine/packages/bundle/src');
  fs.mkdirSync(src, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(src, 'notices.js'), `export const NOTICES_FILE = 'THIRD-PARTY-LICENCES.txt';
    export const bundleNotices = (bundle, o) => ({ text: JSON.stringify({ title: o.title, parts: Object.keys(bundle), packages: o.packages }) });`);
  for (const f of ['node_modules/sql.js/dist/sql.wasm', 'src/own.png']) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), ''); }
  return dir;
}

test('the workers, which are built before the page, are in its list', async () => {
  const dir = engine(), { page, worker } = await notices({ engine: dir, root: dir }), written = [];
  worker.generateBundle({}, { 'sewing.js': { type: 'chunk' } });
  worker.generateBundle({}, { 'tracker.js': { type: 'chunk' } });
  page.generateBundle.call({ emitFile: (f) => written.push(f) }, {}, { 'index.js': { type: 'chunk' } });
  assert.equal(written.length, 1);
  assert.equal(written[0].fileName, 'THIRD-PARTY-LICENCES.txt');
  assert.deepEqual(JSON.parse(written[0].source), { title: 'VRMX Studio', parts: ['worker/sewing.js', 'worker/tracker.js', 'index.js'], packages: [] });
});

test('so is a package that only a file came from, and our own files are not', () => {
  const dir = engine();
  const bundle = { a: { type: 'asset', originalFileNames: ['node_modules/sql.js/dist/sql.wasm'] }, b: { type: 'asset', originalFileNames: ['src/own.png', 'node_modules/gone/x.wasm'] }, c: { type: 'chunk' } };
  assert.deepEqual(filesOfPackages(bundle, dir), [path.join(dir, 'node_modules/sql.js/dist/sql.wasm')]);
});

test('the page asks nobody else for anything: no address of another site in it', () => {
  for (const f of ['../index.html', '../modules/hair/index.html']) assert.doesNotMatch(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), /(href|src)="https?:/, f);
});
