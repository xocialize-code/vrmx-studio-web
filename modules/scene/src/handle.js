// window.__scenes: the Scenes module's handle for a host (VRMX Studio on the Mac; docs/scene/HOST.md) and for sessions.
// Everything a panel does goes through these; set again on each page load.
//
//   ready              a promise: the view is there
//   state(), onState(fn)   what is open and how it is looked at, plain values, at most once a frame
//   menus(), onMenus(fn)   the menu bar as data, for a host with a menu bar of its own
//   actions, do(name, …args)   to look and walk: openUrl({ url, name, id, own }), openScene(id), openFile(file), close(), choose(id | null), use(id, verb), setState(id, state),
//                      goTo(id), putBack(), setView(id), setLook(look), picture({ width, height }) → base64 PNG, savePicture(), keep(), runMenu(id), refresh();
//                      to furnish: newScene(place), document(), addModel(id, at, settings), addFile(file, at), put(id, { x, y, z, turn }), duplicate, copy, paste, remove, rename,
//                      setSetting, addLight, setHour, setSound, addView, addEntrance, setName, undo, redo, save({ asNew }), exportFile(), setSnap, setPanel, answer
//   setHost(parts), host()     what the host does in place of the page: scenes, open, keep, models, model, author, save, export
//   about(id)          one thing: its name, size, author, states and what one can do with it
//   stage()            the view (src/stage/stage.js), with measure() and figures(), for measurements

/** @param {{ ready: Promise<void>, state: () => any, menus: () => any, listen: (get: () => any, fn: (v: any) => void) => () => void, actions: Record<string, Function>, setHost: (parts: any) => () => void, host: () => any, about: (id: string) => any, stage: () => any }} o */
export function installHandle({ ready, state, menus, listen, actions, setHost, host, about, stage }) {
  if (typeof window === 'undefined') return null;
  const handle = {
    ready,
    info: { module: 'scene', what: 'VRMX Studio for the web: Scenes. Opens a scene (VRMX-S, one .vrmxs file) with the VRMX Engine to look round in it, walk through it, furnish it, use its things and take pictures of it.', docs: 'docs/scene/HOST.md' },
    state, onState: (/** @type {any} */ fn) => listen(state, fn), menus, onMenus: (/** @type {any} */ fn) => listen(menus, fn),
    actions: Object.keys(actions),
    do: async (/** @type {string} */ name, /** @type {any[]} */ ...args) => { const fn = actions[name]; if (!fn) throw new Error(`no action "${name}"; the actions: ${Object.keys(actions).join(', ')}`); return fn(...args); },
    setHost, host, about, stage,
  };
  /** @type {any} */ (window).__scenes = handle;
  return handle;
}
