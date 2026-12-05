// A build kept up with a document as it changes (gap plan B21: the item's look in Mesh mode): `poke()` on each change asks
// for a build `delay` ms later, gathering the changes in between; one build at a time, and changes made while it runs
// ask for one more after it, so a slider dragged shows a look every build or so. A result is shown only if nothing stopped
// the builds meanwhile (`stop()`, which also clears what's shown); `show` gets a `current()` to ask again once it has done its own waiting (loading what was built).
// No three.js and no timers of its own beyond `setTimeout`, so it can be tested with fake timers.

/**
 * build(): the bytes (or anything) to show, or null for nothing to show; async or not.
 * show(result, current): shows it; current() → false once it's out of date.
 * clear(error?): shows nothing (stopped, nothing to build, or the build failed).
 */
export function createLiveBuild({ build, show, clear, delay = 120 }) {
  let gen = 0, timer = null, running = false, dirty = false, on = false;
  const schedule = () => { if (timer == null) timer = setTimeout(run, delay); };
  async function run() {
    timer = null;
    if (running) { dirty = true; return; }
    running = true; dirty = false;
    const g = gen, current = () => g === gen && on; // a newer build asked for still shows this one meanwhile
    try {
      const out = await build();
      if (g === gen && on) { if (out == null) clear(); else await show(out, current); }
    } catch (e) {
      if (g === gen && on) clear(e);
    } finally {
      running = false;
      if (dirty && on) schedule();
    }
  }
  return {
    /** The document changed (or the build was turned on): build again soon. */
    poke() { on = true; if (running) dirty = true; else schedule(); },
    /** No more builds; anything in flight is dropped and what's shown cleared (once: stopped again, nothing new was shown). */
    stop() { const was = on || timer != null; on = false; gen++; dirty = false; clearTimeout(timer); timer = null; if (was) clear(); },
    get on() { return on; },
    get busy() { return running; },
  };
}
