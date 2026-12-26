// Modules share through src/studio (`@/…`) and don't reach into one another's folders. What still does is listed here, so
// that it is seen when another one comes: then the file belongs in src/studio, or on this list with a reason.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const KNOWN = {
  'avatar → @hair/core/export.js': 'a hair made in the hair designer is made again in another color by that designer\'s own code',
  'avatar → @hair/core/recolour.js': 'the same',
  'item → @avatar/styles/avatar.css': 'the dock\'s rules (av-dock, av-look), which Garment Studio and the Animation Studio use as well',
  'item → @avatar/panels/Group.vue': 'a group that folds away, whose folds are kept under the Avatar Editor\'s name',
  'item → @avatar/wardrobe/views.js': 'how a garment is seen in its small picture, by the Avatar Editor\'s own catalogue',
};
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.(js|ts|vue|css)$/.test(e.name) ? [path.join(dir, e.name)] : []));
const names = fs.readdirSync(path.join(ROOT, 'modules'), { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(ROOT, 'modules', e.name, 'src'))).map((e) => e.name);

/** What the files of a folder take from modules: `of` is the folder's own module, which doesn't count. */
function reaches(dir, of) {
  const found = new Set();
  for (const f of files(dir)) for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
    const by = /^@([a-z-]+)\/(.*)$/.exec(m[1]), to = m[1].startsWith('.') ? path.relative(path.join(ROOT, 'modules'), path.resolve(path.dirname(f), m[1])).split(path.sep) : null;
    if (by && names.includes(by[1]) && by[1] !== of) found.add(`${of} → ${m[1]}`);
    if (to && names.includes(to[0]) && to[0] !== of) found.add(`${of} → @${to[0]}/${to.slice(1).join('/').replace(/^src\//, '')}`);
  }
  return [...found].sort();
}

test('modules take from the shared folder, not from one another', () => {
  assert.deepEqual(names.flatMap((m) => reaches(path.join(ROOT, 'modules', m, 'src'), m)).sort(), Object.keys(KNOWN).sort());
});
test('the shared folder takes nothing from a module', () => {
  assert.deepEqual(reaches(path.join(ROOT, 'src/studio'), 'studio'), []);
});
