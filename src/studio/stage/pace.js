// One clock for every stage of the page. While something moves it ticks with the display. When nothing has moved for a second it
// ticks 20 times a second, which is enough to notice that something did: asking the display for a frame costs the page, the app and
// the graphics process about 5 % of a processor core, whether anything is drawn or not. A touch, a key or the page coming back wakes it at once.
// The same file is in vrmx-studio's web/src, for the app's own stage.

const REST = 50, AWAKE = 1000;

/** @param {any} page the window, or a stand-in for tests */
export function createPace(page = globalThis) {
  /** @type {Set<(now: number) => any>} */
  const jobs = new Set();
  let frame = 0, timer = 0, awake = 0, inside = false;
  const time = () => page.performance.now();
  // a page nobody sees asks for a frame and gets none until it is seen again, as it always was
  const next = () => {
    if (!jobs.size || frame || timer) return;
    if (page.document.hidden || time() < awake) frame = page.requestAnimationFrame(tick); else timer = page.setTimeout(tick, REST);
  };
  const stop = () => { if (frame) page.cancelAnimationFrame(frame); if (timer) page.clearTimeout(timer); frame = timer = 0; };
  function tick() {
    frame = timer = 0; inside = true;
    // the display's own time is that of the frame before, which would run backwards after a tick by the timer
    const now = time(); let moves = false;
    for (const job of [...jobs]) { try { if (job(now)) moves = true; } catch (e) { page.console.error(e); } }
    inside = false; if (moves) awake = now + AWAKE;
    next();
  }
  /** Ticks with the display from now on, for a second at least. */
  function wake() { awake = time() + AWAKE; if (timer && !inside) { stop(); next(); } }
  const how = { capture: true, passive: true };
  for (const e of ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown', 'keyup', 'resize', 'focus']) page.addEventListener?.(e, wake, how);
  page.document.addEventListener?.('visibilitychange', () => { stop(); wake(); next(); });
  return {
    /** `job(now)` with every tick, in the order they came; it answers whether something moved. → a function that ends it */
    each(/** @type {(now: number) => any} */ job) { jobs.add(job); wake(); next(); return () => { jobs.delete(job); if (!jobs.size) stop(); }; },
    wake,
    /** Whether it ticks slowly, since nothing moves. */
    get rests() { return !!timer; },
  };
}

/** @type {ReturnType<typeof createPace> | null} */ let shared = null;
/** The page's. */
export const pace = { each: (/** @type {(now: number) => any} */ job) => (shared ??= createPace()).each(job), wake: () => shared?.wake(), get rests() { return !!shared?.rests; } };

/**
 * This renderer begins a frame when its stage says so (`renderer.updateFrame()` before each picture). Else three's WebGPU renderer keeps a
 * clock of its own, which asks the display for a frame 60 times a second for as long as the page lives, and a picture made between two of
 * its ticks shows the light and the camera of the one before.
 */
export function ownFrames(/** @type {any} */ renderer) {
  if (!renderer?.isWebGPURenderer || !renderer.updateFrame) return;
  renderer.frameAutoUpdate = false;
  // r188 has no public call to stop it, and starts it again with every picture; without this it ticks on and does nothing
  const clock = renderer._animation;
  if (clock?.stop && clock.start) { clock.stop(); clock.start = () => {}; }
}
