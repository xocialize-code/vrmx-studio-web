// What a host reads from the hair designer and how it drives it: one way in for native panels, menus and sessions
// alike (vrmx-studio Docs/plans/HAIR-DESIGNER-MAC-PLAN.md §5.1, §5.2, §6).
//
//   state()          a small JSON-safe snapshot of what the panels show: the tool and its settings, the selection,
//                    Undo's name, the document's revision. Never the document itself
//   onState(fn)      fn(state) after each change, at most once a frame, and only when the snapshot differs; returns a
//                    function that stops it
//   do(name, ...a)   an action, as the page's own buttons and keys run it (the same functions); returns its answer
//   actions          the actions' names
//   layout           what doesn't change: the tools, the rail's groups, the Place modes, the workspaces
//
// The page builds it from its own state (App.vue): `snapshot` reads, `actions` act, `notify()` says something may have
// changed (a watch on the snapshot calls it).

/**
 * @param {{ snapshot: () => any, actions: Record<string, Function>, layout?: any, schedule?: (fn: () => void) => void }} o
 */
export function createHostApi({ snapshot, actions, layout = {}, schedule = defaultSchedule }) {
  const listeners = new Set();
  let last = '';
  let pending = false;
  let sent = 0;

  function flush() {
    pending = false;
    if (!listeners.size) return;
    const s = snapshot();
    const text = JSON.stringify(s);
    if (text === last) return;
    last = text;
    sent++;
    for (const fn of [...listeners]) {
      try { fn(JSON.parse(text)); } catch (e) { console.error('[hair] a state listener failed:', e); }
    }
  }

  return {
    state: () => JSON.parse(JSON.stringify(snapshot())),
    onState(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** Something may have changed: the listeners hear the new state once, on the next frame. */
    notify() {
      if (pending || !listeners.size) return;
      pending = true;
      schedule(flush);
    },
    async do(name, ...args) {
      const fn = actions[name];
      if (typeof fn !== 'function') throw new Error(`no action ${name}: the actions are ${Object.keys(actions).join(', ')}`);
      return await fn(...args);
    },
    actions: Object.keys(actions),
    layout,
    /** How many states have been sent: for tests and a session that wants to see the signal isn't too busy. */
    get sent() { return sent; },
  };
}

function defaultSchedule(fn) {
  if (typeof requestAnimationFrame === 'function' && typeof document !== 'undefined' && document.visibilityState !== 'hidden') {
    // a hidden page draws no frames: fall back to a timer so a host still hears it
    let done = false;
    const run = () => { if (!done) { done = true; fn(); } };
    requestAnimationFrame(run);
    setTimeout(run, 100);
  } else setTimeout(fn, 16);
}
