import { watch } from 'vue';
import { pause } from './stage/covered.js';

/**
 * fn(value) whenever the value's JSON changes, at most once a frame, and a moment later while the page is behind another
 * window: no frame is drawn there, and a host would go on with the old name of a project until somebody looked.
 * → a function that stops it. `page` stands in for the browser in tests.
 */
export function listen(/** @type {() => any} */ source, /** @type {(value: any) => void} */ fn, /** @type {any} */ page = globalThis) {
  let last = JSON.stringify(source()), queued = false, over = false;
  const stop = watch(() => JSON.stringify(source()), () => {
    if (queued) return;
    queued = true;
    pause(page).then(() => {
      queued = false;
      const text = JSON.stringify(source());
      if (over || text === last) return;
      last = text;
      fn(JSON.parse(text));
    });
  });
  return () => { over = true; stop(); };
}
