// What a host hears of a designer's changes, in sight and behind another window (src/studio/listen.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { reactive, nextTick } from 'vue';
import { listen } from '../src/studio/listen.js';

/** A page whose frames come only when the test draws one. */
function fakePage(hidden = false) {
  const frames = [], left = new Set();
  return {
    MessageChannel,
    document: { hidden, addEventListener: (_, fn) => left.add(fn), removeEventListener: (_, fn) => left.delete(fn) },
    requestAnimationFrame: (fn) => frames.push(fn),
    draw() { for (const fn of frames.splice(0)) fn(); },
    cover() { this.document.hidden = true; for (const fn of [...left]) fn(); },
  };
}
const soon = async () => { await nextTick(); await new Promise((done) => setTimeout(done, 20)); };

test('in sight: once a frame, and only what is new', async () => {
  const page = fakePage(), at = reactive({ name: 'One' }), heard = [];
  listen(() => at, (v) => heard.push(v.name), page);
  at.name = 'Two'; await soon(); at.name = 'Three'; await soon();
  assert.deepEqual(heard, []); page.draw(); await soon(); assert.deepEqual(heard, ['Three']);
  at.name = 'Four'; await nextTick(); at.name = 'Three'; await soon(); page.draw(); await soon(); assert.deepEqual(heard, ['Three']);
});
test('behind another window, where no frame is drawn', async () => {
  const page = fakePage(true), at = reactive({ name: 'One' }), heard = [];
  listen(() => at, (v) => heard.push(v.name), page);
  at.name = 'Two'; await soon(); assert.deepEqual(heard, ['Two']);
  at.name = 'Three'; await soon(); assert.deepEqual(heard, ['Two', 'Three']);
});
test('covered while it waits for a frame', async () => {
  const page = fakePage(), at = reactive({ name: 'One' }), heard = [];
  listen(() => at, (v) => heard.push(v.name), page);
  at.name = 'Two'; await soon(); assert.deepEqual(heard, []);
  page.cover(); await soon(); assert.deepEqual(heard, ['Two']);
  page.draw(); await soon(); assert.deepEqual(heard, ['Two']);
});
test('stopped: nothing more, not even what was on its way', async () => {
  const page = fakePage(), at = reactive({ name: 'One' }), heard = [];
  const stop = listen(() => at, (v) => heard.push(v.name), page);
  at.name = 'Two'; await nextTick(); stop(); page.draw(); await soon(); at.name = 'Three'; await soon(); page.draw(); await soon();
  assert.deepEqual(heard, []);
});
