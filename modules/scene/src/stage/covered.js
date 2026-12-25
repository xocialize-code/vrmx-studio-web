// The page behind another window. WebKit stops drawing it then, and `requestAnimationFrame` never comes. three.js waits for one between two objects when it compiles ahead
// (`yieldToMain`; it takes `scheduler.yield` where a browser has it, and WebKit doesn't), so a scene that an AI agent opens while its own window covers ours would wait for the person to
// look. This is that pause: a frame while the page is drawn, as before, and otherwise a message to itself, which isn't put off the way a hidden page's timers are.
// (The same as in VRMX Studio's stage and in the Animation Studio.)

/** Wait for a moment in which the page can do other things. `page` stands in for the browser in tests. */
export function pause(page = globalThis) {
  return new Promise((/** @type {(v?: any) => void} */ done) => {
    const soon = () => { const c = new page.MessageChannel(); c.port1.onmessage = () => { c.port1.close(); done(); }; c.port2.postMessage(0); };
    if (page.document.hidden) return soon();
    page.requestAnimationFrame(() => { page.document.removeEventListener('visibilitychange', left); done(); });
    // covered while it waits: the frame isn't coming any more
    const left = () => { if (!page.document.hidden) return; page.document.removeEventListener('visibilitychange', left); soon(); };
    page.document.addEventListener('visibilitychange', left);
  });
}

/** Give three.js the pause above, unless the browser has one of its own. */
export function goOnWhenCovered(/** @type {any} */ page = globalThis) {
  if (page.scheduler?.yield) return false;
  page.scheduler = Object.assign(page.scheduler ?? {}, { yield: () => pause(page) });
  return true;
}
