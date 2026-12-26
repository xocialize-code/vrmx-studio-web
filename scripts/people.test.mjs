// The last five characters that were handed over (src/studio/people.js), on a store of a few lines that keeps what is put into it.
import test from 'node:test';
import assert from 'node:assert/strict';

const stores = new Map(), later = (r, fn) => { queueMicrotask(() => { r.result = fn(); r.onsuccess?.(); }); return r; };
const store = (name) => { const m = stores.get(name); return { getAll: () => later({}, () => [...m.values()]), get: (id) => later({}, () => m.get(id)), put: (v) => later({}, () => m.set(v.id, structuredClone(v))), delete: (id) => later({}, () => m.delete(id)) }; };
globalThis.indexedDB = { open: () => { const r = { result: { createObjectStore: (n) => stores.set(n, new Map()), transaction: () => { const t = { objectStore: store }; setTimeout(() => t.oncomplete?.(), 5); return t; } } }; queueMicrotask(() => { if (!stores.size) r.onupgradeneeded(); r.onsuccess(); }); return r; } };
const { MOST, all, fileOf, forget, keep, onChange } = await import('../src/studio/people.js'), bytes = (n) => new Uint8Array([n]), names = (l) => l.map((p) => p.name).join(' ');

test('the last five are kept, the latest first, each once', async () => {
  const heard = [], stop = onChange((l) => heard.push(names(l))); assert.deepEqual(await all(), []);
  for (const n of [1, 2, 3, 4, 5]) await keep({ id: `p${n}`, name: `P${n}`, bytes: bytes(n) }); assert.equal(names(await all()), 'P5 P4 P3 P2 P1');
  assert.equal(names(await keep({ id: 'p2', name: 'Two', bytes: bytes(22) })), 'Two P5 P4 P3 P1'); assert.deepEqual(await fileOf('p2'), bytes(22));
  assert.equal(names(await keep({ id: 'p6', name: 'P6', bytes: bytes(6) })), 'P6 Two P5 P4 P3'); assert.equal((await all()).length, MOST); assert.equal(await fileOf('p1'), null);
  assert.ok(!('bytes' in (await all())[0])); stop(); assert.equal(names(await forget('p5')), 'P6 Two P4 P3'); assert.equal(await fileOf('p5'), null); assert.equal(heard.length, 7);
});

test('a store that can’t be opened means nobody is kept, and says so when somebody should be', async () => {
  const { all: none, keep: put } = await import('../src/studio/people.js?again'); globalThis.indexedDB = { open: () => { const r = { error: new Error('closed') }; queueMicrotask(() => r.onerror()); return r; } };
  assert.deepEqual(await none(), []); await assert.rejects(put({ id: 'x', name: 'X', bytes: bytes(1) }), /closed/);
});
