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
//   menus()          the menus as data (each item's id, label, key, enabled, checked), for a host's menu bar
//   onMenus(fn)      fn(menus) when they change, on a signal of their own, so the state stays small
//   outline()        the outliner as data (its tabs' groups, locks, accessories, generated hair, guides, pictures)
//   onOutline(fn)    fn(outline) when it changes, on a signal of its own
//   attributes()     the Attributes tabs a host can draw, as tables of rows (docs/hair/HOST.md)
//   onAttributes(fn) fn(attributes) when they change, on a signal of their own
//   walk()           the walkthrough's step (or Show me's one step), or null: what it says, which control it points at,
//                    and `hosted` when the page leaves the card to the host (its control isn't on the page)
//   onWalk(fn)       fn(walk) when it changes, on a signal of its own
//
// The page builds it from its own state (App.vue): `snapshot` reads, `actions` act, `notify()` says something may have
// changed (a watch on the snapshot calls it).

/**
 * A value's listeners, told at most once a frame and only when its JSON changed.
 * @param {() => any} read
 * @param {(fn: () => void) => void} schedule
 * @param {string} what  for the console, when a listener fails
 */
export function createSignal(read, schedule = defaultSchedule, what = 'state') {
  const listeners = new Set();
  let last = '';
  let pending = false;
  let sent = 0;

  function flush() {
    pending = false;
    if (!listeners.size) return;
    const text = JSON.stringify(read());
    if (text === last) return;
    last = text;
    sent++;
    for (const fn of [...listeners]) {
      try { fn(JSON.parse(text)); } catch (e) { console.error(`[hair] a ${what} listener failed:`, e); }
    }
  }

  return {
    current: () => JSON.parse(JSON.stringify(read())),
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** Something may have changed: the listeners hear the new value once, on the next frame. */
    notify() {
      if (pending || !listeners.size) return;
      pending = true;
      schedule(flush);
    },
    get sent() { return sent; },
  };
}

/**
 * @param {{ snapshot: () => any, actions: Record<string, Function>, layout?: any, menus?: () => any[], outline?: () => any, attributes?: () => any, walk?: () => any, schedule?: (fn: () => void) => void }} o
 */
export function createHostApi({ snapshot, actions, layout = {}, menus = () => [], outline = () => null, attributes = () => ({}), walk = () => null, schedule = defaultSchedule }) {
  const state = createSignal(snapshot, schedule, 'state');
  const menuSignal = createSignal(menus, schedule, 'menus');
  const outlineSignal = createSignal(outline, schedule, 'outline');
  const attributeSignal = createSignal(attributes, schedule, 'attributes');
  const walkSignal = createSignal(walk, schedule, 'walk');
  return {
    state: state.current,
    onState: state.on,
    /** Something may have changed: the listeners hear the new state once, on the next frame. */
    notify: state.notify,
    menus: menuSignal.current,
    onMenus: menuSignal.on,
    notifyMenus: menuSignal.notify,
    outline: outlineSignal.current,
    onOutline: outlineSignal.on,
    notifyOutline: outlineSignal.notify,
    attributes: attributeSignal.current,
    onAttributes: attributeSignal.on,
    notifyAttributes: attributeSignal.notify,
    walk: walkSignal.current,
    onWalk: walkSignal.on,
    notifyWalk: walkSignal.notify,
    async do(name, ...args) {
      const fn = actions[name];
      if (typeof fn !== 'function') throw new Error(`no action ${name}: the actions are ${Object.keys(actions).join(', ')}`);
      return await fn(...args);
    },
    actions: Object.keys(actions),
    layout,
    /** How many states have been sent: for tests and a session that wants to see the signal isn't too busy. */
    get sent() { return state.sent; },
    get menusSent() { return menuSignal.sent; },
    get outlineSent() { return outlineSignal.sent; },
    get attributesSent() { return attributeSignal.sent; },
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
