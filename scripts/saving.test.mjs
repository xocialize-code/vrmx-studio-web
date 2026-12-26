// What a save that ends later does to the project that is open by then (src/studio/saving.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { nameOnceSaved } from '../src/studio/saving.js';

const save = { of: 'A', called: 'One', name: 'Two' };

test('the project is called what it was saved as', () => {
  assert.equal(nameOnceSaved(save, { id: 'A', name: 'One' }), 'Two');
  assert.equal(nameOnceSaved({ ...save, name: 'One' }, { id: 'A', name: 'One' }), 'One');
});
test('a name given while it was written stays', () => {
  assert.equal(nameOnceSaved(save, { id: 'A', name: 'Three' }), 'Three');
});
test('another project that is open by then stays what it is, also when it has the same name', () => {
  assert.equal(nameOnceSaved(save, { id: 'B', name: 'One' }), null);
});
