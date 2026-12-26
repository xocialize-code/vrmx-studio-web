// A stage nobody has looked at for a while lets go of its graphics (vrmx-studio, 3D-build-engine docs/optimization-plan.md, step 3): the
// renderer with its device, and with it every picture and shape on the graphics card. That is most of what a place of the studio holds.
//
// Nothing else goes. The work, its steps to undo, who stands there, what is chosen and where the camera is stay as they are, in the page's
// memory, and are drawn by a new renderer when somebody looks again. So there is nothing to put back, and nothing to forget.
//
// While it rests a stand-in is in the renderer's place, which knows the canvas and its size and draws nothing: a hidden stage can still be given
// something to show. Whoever wants a picture calls `wake()` first.
// The same file is in vrmx-studio's web/src, for the app's own stage.
import { Vector2 } from 'three';

/** In the place of a render host that was let go. @param {any} old */
export function standInFor(old) {
  const r = old.renderer, canvas = r.domElement, size = r.getSize(new Vector2()), ratio = r.getPixelRatio();
  const renderer = {
    isWebGPURenderer: true, domElement: canvas, info: { render: { calls: 0, frame: 0 } }, toneMapping: r.toneMapping, toneMappingExposure: r.toneMappingExposure, outputColorSpace: r.outputColorSpace,
    getSize: (/** @type {any} */ to) => to.copy(size), setSize: (/** @type {number} */ w, /** @type {number} */ h) => { size.set(w, h); }, getPixelRatio: () => ratio, setPixelRatio() {}, setClearColor() {}, initTexture() {}, render() {}, updateFrame() {},
  };
  return {
    naps: true, renderer, backend: old.backend, scene: old.scene, mtoonMaterial: old.mtoonMaterial, camera: old.camera, interpolate: old.interpolate, tree: null, lost: null, onLost: null, overlays: [], views: { reset() {} },
    resize: (/** @type {number} */ w, /** @type {number} */ h) => { size.set(w, h); }, render() {}, warmUp: async () => {}, dispose() {},
    attach(/** @type {any} */ tree) { this.tree = tree; this.scene.add(tree.root.object3d); }, detach() { if (this.tree) this.scene.remove(this.tree.root.object3d); this.tree = null; },
  };
}

/**
 * The scene of `was` goes on in `next`, with what others have hung into it (handles, a seat) and whoever holds on to it. What a new host has put
 * into its own moves over. Before a tree is attached.
 * @param {any} was @param {any} next
 */
export function keepScene(was, next) {
  if (was.scene === next.scene) return;
  for (const o of [...next.scene.children]) was.scene.add(o);
  next.scene = was.scene;
  next.scene.environment = null; // the light of the room around was painted by the old renderer, and went with it
}

/**
 * @param {object} o
 * @param {() => any} o.host the render host there is now
 * @param {(host: any) => void} o.set puts a host, or the stand-in, in its place
 * @param {(host: any) => any} o.back a new host is there: attach what is drawn, size it, compile. Until it is done nothing is drawn
 * @param {() => string} [o.may] why it can't rest just now, in a few words, or ''
 * @param {(e: any) => void} [o.failed] no renderer could be made. It rests on, and the next wake() tries again
 * @param {(o: any) => Promise<any>} o.make makes a render host: RenderHost.create
 */
export function createNap({ host, set, back, may = () => '', failed = () => {}, make }) {
  let naps = false, waking = /** @type {Promise<void> | null} */ (null), trouble = /** @type {{ at: number, e: any } | null} */ (null);
  const nap = {
    /** Whether there are no graphics just now. */
    get on() { return naps; },
    /** Why it can't let go just now, or ''. */
    why() { const h = host(); return waking ? 'it is just waking' : naps ? '' : h.lost ? 'its graphics were lost' : h.backend !== 'webgpu' ? 'it draws without WebGPU' : may(); },
    /** Lets go. → '' when it rests now, or why it doesn't */
    now() {
      const old = host(), why = nap.why();
      if (why || naps) return why;
      const tree = old.tree, stand = standInFor(old);
      naps = true; old.onLost = null; old.detach(); if (tree) stand.attach(tree);
      set(stand);
      old.dispose();
      return '';
    },
    /** Is there again when this is done. At once when it doesn't rest. */
    wake() {
      if (!naps) return Promise.resolve();
      if (trouble && performance.now() - trouble.at < 5000) return Promise.reject(trouble.e); // a stage that is looked at asks 20 times a second
      return (waking ??= (async () => {
        try {
          const was = host(), next = await make({ canvas: was.renderer.domElement, backend: 'webgpu' });
          const tree = was.tree; was.detach(); keepScene(was, next); if (tree) next.attach(tree);
          next.camera = was.camera; next.interpolate = was.interpolate; const size = was.renderer.getSize(new Vector2()); if (size.x && size.y) next.resize(size.x, size.y);
          // the room's light before anything is compiled for it: materials made for the old one would go on without
          if (tree) next.views.update(tree);
          set(next); await back(next); naps = false; trouble = null;
        } catch (e) { if (!trouble) failed(e); trouble = { at: performance.now(), e }; throw e; } finally { waking = null; }
      })());
    },
  };
  return nap;
}

/**
 * What a module offers the shell with its handle, so that it may rest (docs/MORE-MODULES.md, "A place at rest").
 * @param {() => any} stage its stage, or null as long as there is none
 * @param {() => { unsaved: boolean, steps: boolean, busy: boolean }} mind what somebody could miss: work that isn't saved, steps to undo, something under way
 */
export const napOf = (stage, mind) => ({
  mind, get on() { return !!stage()?.nap.on; },
  /** → '' when it rests now, or why not */ now: () => (stage() ? stage().nap.now() : 'it is not there yet'),
  wake: async () => { await stage()?.nap.wake(); },
});
