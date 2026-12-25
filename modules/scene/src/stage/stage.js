// The view of a scene: the VRMX Engine's render host with a camera that turns round the whole scene, or looks round from
// where one stands in it. It draws only when something changed (the camera, a door on its way, another look), and the
// shadows only when a thing moved: a room at rest costs nothing.
//
//   createSceneStage(element, { onPick, onUse, onView, onLost, onAgain (the card was lost: show the scene once more) }) →
//     { show(world) (null: nothing), setView(id, { atOnce }), view, goTo(id), select(id), setLook(look), look, changed(),
//       key(code, down), setActive(on), picture({ width, height }) → a PNG, measure(frames), figures(), backend, dispose() }
import { BufferGeometry, Color, Float32BufferAttribute, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RenderHost } from '@vrmxg/render';
import { untone } from '@/stage/tonemap.js';
import { eachSeen } from '../scene/world.js';
import { applyLook, lookKit, LOOKS } from './looks.js';
import { LookRound } from './lookRound.js';
import { handOver } from './pictures.js';
import { FOV, lensOf, poseOf, poseOfThing } from './views.js';

/** How long the camera takes from one view to the next, seconds. */
const FLIGHT = 0.7;
const ACCENT = 0x5b9dff;
const ease = (/** @type {number} */ t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
/** The renderer asked for in the address (`?renderer=webgpu|webgl`), else the engine's own choice. */
const asked = () => { const v = new URLSearchParams(globalThis.location?.search || '').get('renderer'); return v === 'webgpu' || v === 'webgl' ? v : 'auto'; };

/** @param {HTMLElement} host @param {{ onPick?: (id: string | null) => void, onUse?: (id: string) => void, onView?: (id: string | null) => void, onLost?: (message: string) => void, onAgain?: () => void, renderer?: any }} [o] */
export async function createSceneStage(host, { onPick = () => {}, onUse = () => {}, onView = () => {}, onLost = () => {}, onAgain = () => {}, renderer = asked() } = {}) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none' });
  host.appendChild(canvas);
  let rh = await RenderHost.create({ canvas, backend: renderer });
  const camera = new PerspectiveCamera(FOV.outside, 1, 0.05, 400), calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const shown = (/** @type {any} */ c) => { const color = new Color(c); return rh.renderer.isWebGPURenderer ? untone(color) : color; };
  const state = { world: /** @type {any} */ (null), view: /** @type {string | null} */ (null), own: false, lens: /** @type {any} */ (null), look: 'finished', chosen: /** @type {string | null} */ (null), flight: /** @type {any} */ (null), active: true, dirty: true, disposed: false };

  let kit = lookKit(shown);
  const tint = new MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, toneMapped: false });
  const frame = new LineBasicMaterial({ transparent: true, opacity: 0.9, toneMapped: false }); // round what is chosen
  /** The WebGPU renderer mixes in linear light, where the same share of blue looks far stronger, over a dark room above all. */
  const colour = () => { const linear = rh.renderer.isWebGPURenderer, dark = state.look === 'evening'; frame.color.copy(shown(ACCENT)); tint.color.set(ACCENT); tint.opacity = linear ? (dark ? 0.03 : 0.16) : (dark ? 0.14 : 0.24); };
  colour();
  function adopt(/** @type {any} */ h) {
    rh = h; rh.interpolate = false; rh.camera = camera; rh.renderer.setClearColor?.(0x000000, 0);
    rh.onLost = (/** @type {any} */ l) => recover(l);
  }
  adopt(rh);

  // ---- the camera ----------------------------------------------------------------------------------------------------
  const orbit = new OrbitControls(camera, canvas), round = new LookRound(camera, canvas, { onUse: () => taken() });
  Object.assign(orbit, { enableDamping: true, dampingFactor: 0.12, screenSpacePanning: true, zoomToCursor: true, minDistance: 0.3, maxPolarAngle: Math.PI * 0.53, enabled: false });
  orbit.addEventListener('start', () => taken());
  orbit.addEventListener('change', () => { state.dirty = true; });
  /** The person moved the camera: it isn't at one of the views any more. */
  function taken() { if (state.flight || state.own) return; state.own = true; onView(null); }
  const aspect = () => Math.max(0.2, (host.clientWidth || 1) / (host.clientHeight || 1));

  function arrive(/** @type {any} */ pose) {
    state.flight = null;
    camera.position.copy(pose.position); camera.quaternion.copy(pose.quaternion); camera.fov = pose.fov;
    if (pose.target) { orbit.target.copy(pose.target); orbit.enabled = true; orbit.update(); } else round.start();
    span(); state.dirty = true;
  }
  /** What is near enough and far enough to be drawn. */
  function span() {
    const size = state.world ? state.world.box.getSize(new Vector3()).length() : 10, off = orbit.enabled ? camera.position.distanceTo(orbit.target) : 0;
    camera.near = Math.max(0.04, off / 300); camera.far = Math.max(100, off + size * 4); camera.aspect = aspect(); camera.updateProjectionMatrix();
  }
  function fly(/** @type {any} */ pose, /** @type {boolean} */ atOnce) {
    if (!pose) return false;
    orbit.enabled = false; round.stop();
    if (atOnce || calm?.matches) arrive(pose);
    else state.flight = { t: 0, from: { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov }, to: pose };
    return true;
  }
  function setView(/** @type {string} */ id, { atOnce = false } = {}) {
    if (!state.world || !fly(poseOf(state.world, id, aspect()), atOnce)) return false;
    state.view = id; state.own = false; state.lens = id.startsWith('camera:') ? state.world.tree.find(id.slice(7)).props : null;
    onView(id); return true;
  }
  /** Close to a thing. */
  function goTo(/** @type {string} */ id) {
    const n = state.world?.thing(id); if (!n) return false;
    const box = state.world.boxOf(n); if (box.isEmpty()) return false;
    fly(poseOfThing(box, camera.position, camera.fov, aspect()), false); state.view = null; state.own = true; state.lens = null; onView(null);
    return true;
  }

  // ---- what is chosen ------------------------------------------------------------------------------------------------
  let marks = /** @type {any[]} */ ([]), lines = /** @type {any} */ (null);
  function select(/** @type {string | null} */ id) {
    for (const m of marks) m.removeFromParent();
    lines?.removeFromParent(); lines?.geometry.dispose(); lines = null;
    marks = []; state.chosen = null; state.dirty = true;
    const n = id ? state.world?.thing(id) : null; if (!n) return;
    state.chosen = n.id;
    const whole = state.world.boxOf(n).getSize(new Vector3()).length() > state.world.box.getSize(new Vector3()).length() * 0.6;
    if (!whole) eachSeen(n.model, (o) => { const m = new Mesh(o.geometry, tint); m.userData.aid = true; m.raycast = () => {}; m.renderOrder = 5; marks.push(m); o.add(m); }); // the walls themselves aren't painted blue
    outline(n);
  }
  /** The edges of the room it takes, as it is now: a chest's lid takes them along. */
  function outline(/** @type {any} */ n) {
    const { min: a, max: b } = state.world.boxOf(n), at = [], corner = (/** @type {number} */ i) => [i & 1 ? b.x : a.x, i & 2 ? b.y : a.y, i & 4 ? b.z : a.z];
    for (let i = 0; i < 8; i++) for (const k of [1, 2, 4]) if (!(i & k)) at.push(...corner(i), ...corner(i | k));
    lines?.removeFromParent(); lines?.geometry.dispose();
    lines = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)), frame);
    lines.userData.aid = true; lines.renderOrder = 6; lines.frustumCulled = false; rh.scene.add(lines);
  }

  const ray = new Raycaster(), seen = (/** @type {any} */ o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  /** The thing under a place on the canvas. Through a window one means what is behind it. */
  function pickAt(/** @type {number} */ x, /** @type {number} */ y) {
    if (!state.world) return null;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
    const hits = ray.intersectObject(state.world.tree.root.object3d, true).filter((h) => /** @type {any} */ (h.object).isMesh && seen(h.object));
    const clear = (/** @type {any} */ h) => [h.object.userData.own ?? h.object.material].flat()[h.face?.materialIndex ?? 0]?.transparent;
    const hit = hits.find((h) => !clear(h)) ?? hits[0];
    return hit ? state.world.thingAt(hit.object)?.id ?? null : null;
  }
  let down = /** @type {number[] | null} */ (null);
  const press = (/** @type {PointerEvent} */ e) => { down = e.button === 0 ? [e.clientX, e.clientY] : null; };
  const lift = (/** @type {PointerEvent} */ e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) onPick(pickAt(e.clientX, e.clientY)); down = null; };
  const twice = (/** @type {MouseEvent} */ e) => { const id = pickAt(e.clientX, e.clientY); if (id) onUse(id); };
  canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointerup', lift); canvas.addEventListener('dblclick', twice);

  // ---- drawing -------------------------------------------------------------------------------------------------------
  /** A thing moved, came or went: the shadows are drawn anew with the next picture. */
  function moved() { for (const v of rh.views.lights.values()) if (v.light.shadow) v.light.shadow.needsUpdate = true; state.dirty = true; }
  function draw() { rh.render(1, false); }
  let raf = 0, last = 0, frames = 0, once = false;
  function tick(/** @type {number} */ now) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    if (!state.active || !state.world || rh.lost) return;
    if (state.world.step(dt)) { moved(); if (state.chosen) outline(state.world.thing(state.chosen)); }
    const f = state.flight;
    if (f) {
      f.t = Math.min(1, f.t + dt / FLIGHT); const k = ease(f.t);
      camera.position.lerpVectors(f.from.position, f.to.position, k); camera.quaternion.copy(new Quaternion().slerpQuaternions(f.from.quaternion, f.to.quaternion, k)); camera.fov = f.from.fov + (f.to.fov - f.from.fov) * k;
      span(); state.dirty = true; if (f.t === 1) arrive(f.to);
    } else if (orbit.enabled) { if (orbit.update()) { span(); state.dirty = true; } } else if (round.update(dt)) state.dirty = true;
    // Every change is drawn twice: the WebGPU renderer reads a light's values once per frame of its own, so a picture made
    // soon after another can still show the old light, and nothing would draw the next one.
    if (state.dirty || once) { once = state.dirty; state.dirty = false; draw(); frames++; }
  }
  raf = requestAnimationFrame(tick);
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    rh.resize(w, h);
    // a view stays the view it is in a window of another shape, until the person moves
    if (state.world && state.view && !state.own && !state.flight) { const p = poseOf(state.world, state.view, aspect()); if (p) arrive(p); }
    else if (state.lens) camera.fov = lensOf(state.lens, aspect());
    span(); state.dirty = true;
  }
  const watch = new ResizeObserver(resize); watch.observe(host); resize();

  let recovering = false;
  /** The graphics card was lost (the engine says so): draw again on a new one, once. */
  async function recover(/** @type {any} */ lost) {
    if (recovering || state.disposed) return;
    recovering = true;
    console.warn(`[scene] the GPU was lost (${lost?.api}: ${lost?.reason ?? 'no reason'}: ${lost?.message}); drawing again`);
    try {
      const old = rh; select(null); state.flight = null; old.detach(); state.world = null;
      const next = await RenderHost.replace(old, { canvas, backends: [old.backend === 'webgl' ? 'webgl' : 'webgpu'] });
      if (state.disposed) { next.dispose(); return; }
      adopt(next); colour(); resize();
      onAgain();   // the pictures went with the card, and the page keeps no copies: the scene has to be read again
    } catch (e) { onLost(`The graphics card was lost and the scene couldn’t be drawn again (${/** @type {any} */ (e)?.message ?? e}). Reload the page and open it again.`); } finally { recovering = false; }
  }

  /** Every picture the scene's models use, once. */
  function pictures() {
    const all = new Set(); if (!state.world) return all;
    for (const n of state.world.things) n.model.traverse((/** @type {any} */ o) => { for (const m of [o.userData?.own ?? o.material].flat()) if (m) for (const v of Object.values(m)) if (v?.isTexture) all.add(v); });
    return all;
  }

  const api = {
    canvas, camera,
    get backend() { return rh.backend; }, /** the engine's render host, for tests */ get host() { return rh; }, get world() { return state.world; }, get view() { return state.view; }, get look() { return state.look; }, get frames() { return frames; }, get chosen() { return state.chosen; },
    /** Show a scene, or nothing. Resolves once it is on the screen. */
    async show(/** @type {any} */ world, { view = 'outside' } = {}) {
      select(null); state.flight = null; orbit.enabled = false; round.stop(); rh.detach(); rh.views.reset(); state.world = null; state.view = null;
      if (!world) { canvas.style.visibility = 'hidden'; return; }   // clearing it isn't enough: a renderer made anew after a lost card left the last picture
      // still shadows: `moved` says when they have to be drawn again
      for (const n of world.tree.all()) if (/Light$/.test(n.type)) n.props = { ...n.props, shadowUpdate: 'once' };
      rh.attach(world.tree); state.world = world;
      if (state.look !== 'finished') applyLook(world, state.look, kit);
      setView(view, { atOnce: true }); resize();
      handOver(rh.renderer, pictures());
      await rh.warmUp(rh.scene, { camera });
      if (state.world === world) { moved(); draw(); frames++; canvas.style.visibility = ''; }
    },
    setView, goTo, select, pickAt, resize,
    /** Something in the scene was changed: a lamp was lit. */
    changed() { if (state.chosen) select(state.chosen); moved(); },
    setLook(/** @type {string} */ look) { if (!LOOKS.includes(look)) return false; state.look = look; colour(); if (state.world) { select(null); applyLook(state.world, look, kit); } moved(); return true; },
    key: (/** @type {string} */ code, /** @type {boolean} */ on) => state.active && round.key(code, on),
    release: () => round.release(),
    get inside() { return !!state.world && !orbit.enabled && !state.flight?.to.target; },
    /** Whether the page is the one in front: nothing is drawn while it isn't. */
    setActive(/** @type {boolean} */ on) { state.active = on; if (on) { last = performance.now(); resize(); } else round.release(); },

    /** What is on the screen as a PNG of this many pixels, without the marks of what is chosen. */
    async picture({ width = 1920, height = 0 } = {}) {
      if (!state.world) throw new Error('No scene is open.');
      if (state.flight) arrive(state.flight.to);
      // what was just changed has to be on the screen first (above); a page behind another window draws nothing
      for (let i = 0; i < 12 && (state.dirty || once); i++) await new Promise((done) => setTimeout(done, 20));
      const w = Math.round(Math.min(4096, Math.max(64, width))), h = Math.round(Math.min(4096, height || w / aspect())), chosen = state.chosen, dpr = rh.renderer.getPixelRatio(), had = camera.fov;
      const sheet = document.createElement('canvas'); sheet.width = w; sheet.height = h;
      select(null);
      try {
        rh.renderer.setPixelRatio(1); rh.resize(w, h); camera.aspect = w / h; if (state.lens) camera.fov = lensOf(state.lens, w / h); camera.updateProjectionMatrix(); draw();
        const g = /** @type {CanvasRenderingContext2D} */ (sheet.getContext('2d')); g.drawImage(canvas, 0, 0, w, h);   // at once: the canvas keeps its picture only until the page draws again
      } finally { rh.renderer.setPixelRatio(dpr); camera.fov = had; resize(); if (chosen) select(chosen); }
      const blob = /** @type {Blob | null} */ (await new Promise((done) => sheet.toBlob(done, 'image/png'))); if (!blob) throw new Error('The view gave no picture.');
      return blob;
    },

    /** How long a picture takes, graphics card included: { still, moving } in ms (the middle one of `count`), moving with the shadows drawn anew. */
    async measure(count = 60) {
      if (!state.world) return null;
      const time = async (/** @type {boolean} */ shadows) => { const all = []; for (let i = 0; i < count; i++) { if (shadows) moved(); const t = performance.now(); draw(); await rh.finish(); all.push(performance.now() - t); } all.sort((a, b) => a - b); return { middle: +all[count >> 1].toFixed(2), worst: +all[Math.floor(count * 0.95)].toFixed(2) }; };
      return { still: await time(false), moving: await time(true), size: rh.drawingBufferSize(), backend: rh.backend };
    },
    /** What the scene costs: drawing steps, triangles drawn, and its pictures with their size on the graphics card. */
    figures() {
      const info = rh.renderer.info, all = pictures(); let bytes = 0;
      for (const t of all) { const i = t.image; if (i) bytes += (i.width ?? 0) * (i.height ?? 0) * 4 * (t.generateMipmaps ? 4 / 3 : 1); }
      return { steps: info.render.drawCalls ?? info.render.calls, triangles: info.render.triangles, pictures: all.size, pictureBytes: Math.round(bytes) };
    },
    dispose() {
      state.disposed = true; cancelAnimationFrame(raf); watch.disconnect(); select(null); orbit.dispose(); round.dispose();
      canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('dblclick', twice);
      for (const m of [tint, frame, ...Object.values(kit)]) m.dispose();
      rh.dispose(); canvas.remove();
    },
  };
  return api;
}
