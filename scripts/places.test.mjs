// The selector's entries: which modules share one, and which is lit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { placeAt, placesOf } from '../src/places.js';

const row = (id, place) => ({ id, name: id, title: id, icon: 'box', ...(place ? { place } : {}) });
const modules = [row('hair'), row('avatar'), row('item', 'clothes'), row('notes'), row('knit', 'clothes')];

test('modules that make clothes stand behind one entry, the others have their own', () => {
  const p = placesOf(modules);
  assert.deepEqual(p.map((x) => [x.id, x.module, x.of]), [['hair', 'hair', ['hair']], ['avatar', 'avatar', ['avatar']], ['clothes', 'avatar', ['item', 'knit']], ['notes', 'notes', ['notes']]]);
});

test('without the module an entry leads to, its modules have their own', () => {
  assert.deepEqual(placesOf([row('item', 'clothes'), row('knit', 'clothes')]).map((x) => x.id), ['item', 'knit']);
  assert.deepEqual(placesOf([row('avatar'), row('item', 'attic')]).map((x) => x.id), ['avatar', 'item']);
});

test('the lit entry: the module in front, or what it says it shows', () => {
  const p = placesOf(modules);
  assert.equal(placeAt(p, 'hair'), 'hair');
  assert.equal(placeAt(p, 'knit'), 'clothes');
  assert.equal(placeAt(p, 'avatar'), 'avatar');
  assert.equal(placeAt(p, 'avatar', 'clothes'), 'clothes');
  assert.equal(placeAt(p, 'hair', 'clothes'), 'hair');   // only a module the entry leads to has a say
  assert.equal(placeAt(p, 'nowhere'), null);
});
