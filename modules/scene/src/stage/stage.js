// The view of a scene: the VRMX Engine's render host with a camera that turns round the whole scene, or looks round from
// where one stands in it. It draws only when something changed (the camera, a door on its way, another look), and the
// shadows only when a thing moved: a room at rest costs nothing.
//
//   createSceneStage(element, { onPick, onUse, onView, onLost, onAgain (the card was lost: show the scene once more) }) →
//     { show(world) (null: nothing), edited(change) (its document was changed), setView(id, { atOnce }), view, goTo(id), select(id), setLook(look), look, changed(),
//       walk(walk) (null: back to where one was), key(code, down), setActive(on), picture({ width, height }) → a PNG, measure(frames), figures(), backend, dispose() }
//
// While somebody walks (scene/walk.js) her world is drawn instead, by her own camera, with every frame; the scene waits as it is.
import { BufferGeometry, Color, Float32BufferAttribute, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RenderHost, warmUpWebGPU } from '@vrmxg/render';
import { untone } from '@/stage/tonemap.js';
import { eachSeen } from '../scene/world.js';
import { applyLook, daylightOf, dimRims, lookKit, LOOKS } from './looks.js';
import { letGo } from './letGo.js';
import { LookRound } from './lookRound.js';
import { createHands } from './hands.js';
import { goOnWhenCovered } from '@/stage/covered.js';
import { ownFrames, pace } from '@/stage/pace.js';
import { createNap } from '@/stage/nap.js';
import { handOver } from './pictures.js';
import { FOV, lensOf, poseOf, poseOfThing } from './views.js';

/** How long the camera takes from one view to the next, seconds. */
const FLIGHT = 0.7;
const ACCENT = 0x5b9dff;
const ease = (/** @type {number} */ t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
/** The renderer asked for in the address (`?renderer=webgpu|webgl`), else the engine's own choice. */
const asked = () => { const v = new URLSearchParams(globalThis.location?.search || '').get('renderer'); return v === 'webgpu' || v === 'webgl' ? v : 'auto'; };

/** @param {HTMLElement} host @param {{ onPick?: (id: string | null) => void, onUse?: (id: string) => void, onView?: (id: string | null) => void, onLost?: (message: string) => void, onAgain?: () => void, onWalk?: (over: boolean) => void, onMoved?: (list: any, what: string) => void, onHold?: (h: any) => void, bound?: (id: string) => boolean, renderer?: any }} [o] bound: what belongs to its place, as a room's doors do, and isn't dragged; onWalk: after each frame of a walk; over: the card was lost, and the walk with it */
export async function createSceneStage(host, { onPick = () => {}, onUse = () => {}, onView = () => {}, onLost = () => {}, onAgain = () => {}, onWalk = () => {}, onMoved = () => {}, onHold = () => {}, bound = () => false, renderer = asked() } = {}) {
  goOnWhenCovered();
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none' });
  host.appendChild(canvas);
  let rh = await RenderHost.create({ canvas, backend: renderer });
  const camera = new PerspectiveCamera(FOV.outside, 1, 0.05, 400), calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const shown = (/** @type {any} */ c) => { const color = new Color(c); return rh.renderer.isWebGPURenderer ? untone(color) : color; };
  const state = { world: /** @type {any} */ (null), walk: /** @type {any} */ (null), before: { orbit: false }, view: /** @type {string | null} */ (null), own: false, lens: /** @type {any} */ (null), look: 'finished', chosen: /** @type {string | null} */ (null), flight: /** @type {any} */ (null), active: true, dirty: true, disposed: false };

  let kit = lookKit(shown);
  const tint = new MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, toneMapped: false });
  const frame = new LineBasicMaterial({ transparent: true, opacity: 0.9, toneMapped: false }); // round what is chosen
  /** The WebGPU renderer mixes in linear light, where the same share of blue looks far stronger, over a dark room above all. */
  const colour = () => { const linear = rh.renderer.isWebGPURenderer, dark = state.look === 'evening'; frame.color.copy(shown(ACCENT)); tint.color.set(ACCENT); tint.opacity = linear ? (dark ? 0.03 : 0.16) : (dark ? 0.14 : 0.24); };
  colour();
  function adopt(/** @type {any} */ h) {
    rh = h; rh.interpolate = false; rh.camera = camera; rh.renderer.setClearColor?.(0x000000, 0); ownFrames(rh.renderer);
    rh.onLost = (/** @type {any} */ l) => recover(l);
    if (hands) rh.scene.add(hands.aids);
  }
  let hands = /** @type {ReturnType<typeof createHands> | null} */ (null);
  adopt(rh);
  // the page's first renderer, which the engine keeps, has nothing to tick for either
  if (rh.renderer.isWebGPURenderer) ownFrames((await warmUpWebGPU()).renderer);

  // ---- the camera ----------------------------------------------------------------------------------------------------
  const orbit = new OrbitControls(camera, canvas), round = new LookRound(camera, canvas, { onUse: () => taken() });
  Object.assign(orbit, { enableDamping: true, dampingFactor: 0.12, screenSpacePanning: true, zoomToCursor: true, minDistance: 0.3, maxPolarAngle: Math.PI * 0.53, enabled: false });
  let held = false; // by the pointer or the wheel: a click that turns nothing leaves the view the one it is
  orbit.addEventListener('start', () => { held = true; }); orbit.addEventListener('end', () => { held = false; });
  orbit.addEventListener('change', () => { state.dirty = true; if (held) taken(); });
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
  /** What is as large as the place itself, such as its walls: it is chosen, and never dragged by accident. */
  function fixed(/** @type {any} */ n) {
    if (!n.model || !state.world) return false;
    if (n.tags?.includes('overhead')) return true;
    const a = state.world.boxOf(n).getSize(new Vector3()), all = state.world.box.getSize(new Vector3());
    return a.x * a.z > 4 && a.x * a.z > all.x * all.z * 0.3 && state.world.things.length > 1;
  }
  function select(/** @type {string | null} */ id) {
    for (const m of marks) m.removeFromParent();
    lines?.removeFromParent(); lines?.geometry.dispose(); lines = null;
    marks = []; state.chosen = null; state.dirty = true;
    const n = id ? state.world?.thing(id) ?? state.world?.point(id) : null;
    hands?.take(n ?? null);
    if (!n) return;
    state.chosen = n.id;
    if (!n.model) return;   // a light: its sign says it
    if (!fixed(n)) eachSeen(n.model, (o) => { const m = new Mesh(o.geometry, tint); m.userData.aid = true; m.raycast = () => {}; m.renderOrder = 5; marks.push(m); o.add(m); }); // the walls themselves aren't painted blue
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
    const point = hands?.pointAt(x, y); if (point) return point.id;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera);
    // a ceiling that is left out because one looks in from above isn't in the way either
    const away = new Set(rh.overhead.above(state.world.tree, camera.position.y).map((/** @type {any} */ n) => n.object3d)), there = (/** @type {any} */ o) => { for (let p = o; p; p = p.parent) if (away.has(p)) return false; return true; };
    const hits = ray.intersectObject(state.world.tree.root.object3d, true).filter((h) => /** @type {any} */ (h.object).isMesh && seen(h.object) && there(h.object));
    const clear = (/** @type {any} */ h) => [h.object.userData.own ?? h.object.material].flat()[h.face?.materialIndex ?? 0]?.transparent;
    const hit = hits.find((h) => !clear(h)) ?? hits[0];
    return hit ? state.world.thingAt(hit.object)?.id ?? null : null;
  }
  hands = createHands({
    host, canvas, camera, shown, getWorld: () => state.world, fixed: (n) => fixed(n) || bound(n.id), may: () => !!state.world && !state.walk && !state.flight,
    pick: (x, y) => { const id = pickAt(x, y); return id ? state.world.thing(id) ?? state.world.point(id) : null; },
    onLive: () => { const n = state.chosen ? state.world.thing(state.chosen) : null; if (n) outline(n); moved(); }, onMoved, onHold,
  });
  rh.scene.add(hands.aids);
  let down = /** @type {number[] | null} */ (null), gone = letGo();
  const press = (/** @type {PointerEvent} */ e) => { down = e.button === 0 ? [e.clientX, e.clientY] : null; gone = letGo(); if (state.walk && down) canvas.setPointerCapture?.(e.pointerId); };
  /** Behind her a drag turns the view round her, as it does round the scene; through her eyes what is under the pointer stays there. */
  const drag = (/** @type {PointerEvent} */ e) => {
    if (!state.walk || !down) return;
    if (gone(e)) { down = null; return; }
    const eyes = state.walk.eyes, k = (eyes ? (state.walk.camera.camera.fov * Math.PI) / 180 : Math.PI * 1.3) / Math.max(1, host.clientHeight);
    state.walk.look((down[0] - e.clientX) * k, (eyes ? down[1] - e.clientY : e.clientY - down[1]) * k); down = [e.clientX, e.clientY];
  };
  const wheel = (/** @type {WheelEvent} */ e) => { if (!state.walk) return; e.preventDefault(); state.walk.zoom(Math.max(-0.25, Math.min(0.25, e.deltaY * 0.004))); };
  const lift = (/** @type {PointerEvent} */ e) => { if (state.walk) { down = null; return; } if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) onPick(pickAt(e.clientX, e.clientY)); down = null; };
  const twice = (/** @type {MouseEvent} */ e) => { if (state.walk) return; const id = pickAt(e.clientX, e.clientY); if (id) onUse(id); };
  canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointerup', lift); canvas.addEventListener('dblclick', twice);
  canvas.addEventListener('pointermove', drag); canvas.addEventListener('pointercancel', () => { down = null; }); canvas.addEventListener('wheel', wheel, { passive: false });

  // ---- drawing -------------------------------------------------------------------------------------------------------
  /** A thing moved, came or went: the shadows are drawn anew with the next picture. */
  function moved() { for (const v of rh.views.lights.values()) if (v.light.shadow) v.light.shadow.needsUpdate = true; state.dirty = true; }
  function draw() { rh.render(1, false); }
  /** Her world goes on by this much and is drawn. A wrong connection in a scene stops one step of it, not the walk. */
  function stride(/** @type {number} */ dt) { const w = state.walk; w.quietly(() => rh.frame(dt, () => { w.stepped(); w.present(); })); }
  let last = 0, frames = 0, once = false;
  /** → whether anything moves (pace.js) */
  function tick(/** @type {number} */ now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    if (state.active && nap.on && !document.hidden) { nap.wake().catch(() => {}); return false; }
    if (!state.active || !state.world || rh.lost || nap.on) return false;
    if (state.walk) { rh.renderer.updateFrame?.(); stride(dt); frames++; onWalk(false); return true; }
    if (state.world.step(dt)) { moved(); const n = state.chosen ? state.world.thing(state.chosen) : null; if (n) outline(n); }
    const f = state.flight;
    if (f) {
      f.t = Math.min(1, f.t + dt / FLIGHT); const k = ease(f.t);
      camera.position.lerpVectors(f.from.position, f.to.position, k); camera.quaternion.copy(new Quaternion().slerpQuaternions(f.from.quaternion, f.to.quaternion, k)); camera.fov = f.from.fov + (f.to.fov - f.from.fov) * k;
      span(); state.dirty = true; if (f.t === 1) arrive(f.to);
    } else if (orbit.enabled) { if (orbit.update()) { span(); state.dirty = true; } } else if (round.update(dt)) state.dirty = true;
    // Every change is drawn twice: the WebGPU renderer reads a light's values once per frame of its own, so a picture made
    // soon after another can still show the old light, and nothing would draw the next one.
    if (!state.dirty && !once) return false;
    once = state.dirty; state.dirty = false; rh.renderer.updateFrame?.(); draw(); frames++;
    return true;
  }
  const endLoop = pace.each(tick);
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    rh.resize(w, h);
    // a view stays the view it is in a window of another shape, until the person moves
    if (state.walk) return;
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
      const old = rh; select(null); state.flight = null; old.detach(); if (state.walk) { state.walk = null; onWalk(true); } state.world = null;
      const next = await RenderHost.replace(old, { canvas, backends: [old.backend === 'webgl' ? 'webgl' : 'webgpu'] });
      if (state.disposed) { next.dispose(); return; }
      adopt(next); colour(); hands?.recolour(); resize();
      onAgain();   // the pictures went with the card, and the page keeps no copies: the scene has to be read again
    } catch (e) { onLost(`The graphics card was lost and the scene couldn’t be drawn again (${/** @type {any} */ (e)?.message ?? e}). Reload the page and open it again.`); } finally { recovering = false; }
  }

  // ---- at rest -------------------------------------------------------------------------------------------------------
  // Hidden for long, it lets go of its graphics (nap.js). A scene's pictures aren't kept in the page either, so the page reads the scene again when somebody looks (`onAgain`), and
  // the camera goes on from where it was.
  let before = /** @type {any} */ (null);
  const graphics = createNap({
    host: () => rh, make: (o) => RenderHost.create(o), set: (h) => { if (h.naps) rh = h; else adopt(h); },
    may: () => (state.disposed || recovering ? 'it is closing' : state.active && !document.hidden ? 'somebody looks at it' : state.walk ? 'somebody walks in it' : ''),
    async back() {
      colour(); hands?.recolour(); resize(); await onAgain(); const p = before; before = null; if (!p || !state.world) return;
      state.flight = null; round.stop(); camera.position.copy(p.position); camera.quaternion.copy(p.quaternion); camera.fov = p.fov; orbit.enabled = p.orbit; orbit.target.copy(p.target); if (p.orbit) orbit.update(); else round.start();
      state.view = p.view; state.own = p.own; state.lens = p.lens && p.view ? state.world.tree.find(p.view.slice(7)).props : null; onView(p.view); span(); state.dirty = true;
    },
    failed: (e) => onLost(`The scene couldn’t be drawn again (${e?.message ?? e}). Reload the page and open it again.`),
  });
  const nap = {
    get on() { return graphics.on; }, why: graphics.why, wake: graphics.wake,
    now() {
      const why = graphics.why(); if (why || graphics.on) return why;
      if (state.flight) arrive(state.flight.to);
      before = state.world ? { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov, orbit: orbit.enabled, target: orbit.target.clone(), view: state.view, own: state.own, lens: !!state.lens } : null;
      select(null); rh.detach(); state.world = null; canvas.style.visibility = 'hidden';
      return graphics.now();
    },
  };

  /** Before a picture is read from the canvas. WebKit hands out one of a WebGPU canvas a frame, however often it is drawn, and a covered page has no frames: a new buffer has a new one. */
  const anew = () => { if (rh.backend !== 'webgl') canvas.width = canvas.width; };   // eslint-disable-line no-self-assign
  /** Every picture the scene's models use, once. */
  const pictures = () => picturesOf(state.world ? state.world.things.map((/** @type {any} */ n) => n.model) : []);
  function picturesOf(/** @type {any[]} */ models) {
    const all = new Set(), take = (/** @type {any} */ v) => { if (v?.isTexture) all.add(v); };
    for (const model of models) model.traverse((/** @type {any} */ o) => { for (const m of [o.userData?.own ?? o.material].flat()) if (m) { Object.values(m).forEach(take); for (const u of Object.values(m.uniforms ?? {})) take(/** @type {any} */ (u)?.value); } });
    return all;
  }

  /** Still shadows: `moved` says when they have to be drawn again. */
  function still(/** @type {any} */ world) { for (const n of world.tree.all()) if (/Light$/.test(n.type) && n.props.shadowUpdate !== 'once') n.props = { ...n.props, shadowUpdate: 'once' }; }

  const api = {
    canvas, camera, get hands() { return hands; }, /** Its graphics let go while nobody looks: now() → '' or why not, wake(), on. */ nap,
    get backend() { return rh.backend; }, /** the engine's render host, for tests */ get host() { return rh; }, get world() { return state.world; }, get view() { return state.view; }, get look() { return state.look; }, get frames() { return frames; }, get chosen() { return state.chosen; },
    /** Show a scene, or nothing. Resolves once it is on the screen. */
    async show(/** @type {any} */ world, { view = 'outside' } = {}) {
      select(null); state.flight = null; orbit.enabled = false; round.stop(); rh.detach(); rh.views.reset(); state.walk = null; rh.camera = camera; rh.interpolate = false; state.world = null; state.view = null;
      if (!world) { canvas.style.visibility = 'hidden'; return; }   // clearing it isn't enough: a renderer made anew after a lost card left the last picture
      still(world);
      rh.attach(world.tree); state.world = world;
      if (state.look !== 'finished') applyLook(world, state.look, kit);
      setView(view, { atOnce: true }); resize();
      handOver(rh.renderer, pictures());
      await rh.warmUp(rh.scene, { camera });
      if (state.world === world) { moved(); draw(); frames++; canvas.style.visibility = ''; }
    },
    setView, goTo, select, pickAt, resize, fixed: (/** @type {string} */ id) => { const n = state.world?.thing(id); return !!n && fixed(n); },
    /** Somebody walks through the scene (scene/walk.js) from now on, or nobody any more: then everything is as it was. */
    async walk(/** @type {any} */ walk) {
      if (!state.world || walk === state.walk) return;
      if (state.flight) arrive(state.flight.to);
      const before = state.walk ? state.before : { orbit: orbit.enabled };
      select(null); orbit.enabled = false; round.stop(); rh.detach(); rh.views.reset(); state.walk = null; down = null;
      hands.aids.visible = !walk;
      if (walk) {
        state.before = before; rh.camera = null; rh.interpolate = true; rh.attach(walk.tree);
        applyLook(walk, state.look, kit);   // also as it is: who walks here is lit by the hour
        walk.present(); resize();
        handOver(rh.renderer, picturesOf([walk.she.vrm.scene]));
        await rh.warmUp(rh.scene);   // her clothes and hair are compiled before she is seen
        orbit.enabled = false; round.stop();   // fitting the view into its window has switched them on again; the scene's own camera stays where it is
        last = performance.now(); state.walk = walk;
      } else {
        rh.camera = camera; rh.interpolate = false; rh.attach(state.world.tree); applyLook(state.world, state.look, kit);
        if (before.orbit) orbit.enabled = true; else round.start();
        resize(); moved();
      }
    },
    get walking() { return state.walk; },
    /**
     * The scene's document was changed, and the live scene follows it already (edit/follow.js): what is new gets the look there
     * is, and its pictures go to the graphics card.
     */
    edited(/** @type {{ came: any[], gone: string[], moved: string[], lit: string[] }} */ change) {
      const { world } = state; if (!world || state.walk) return;
      if (state.chosen && !world.thing(state.chosen) && !world.point(state.chosen)) select(null);
      if (change.came.length || change.lit.length || change.gone.length) { still(world); applyLook(world, state.look, kit); }
      if (change.came.length) handOver(rh.renderer, picturesOf(change.came.flatMap((n) => (n.model ? [n.model] : []))));
      if (state.chosen) { const n = world.thing(state.chosen); if (change.came.some((c) => c.id === state.chosen) || !n) select(state.chosen); else outline(n); }
      hands?.follow(); moved();
    },
    /** What the pointer is over as a ray, for what is let go there. */
    rayAt: (/** @type {number} */ x, /** @type {number} */ y) => /** @type {any} */ (hands).rayAt(x, y),
    /** The same for the middle of the picture, a little below it: where one looks. */
    rayAhead() { const r = canvas.getBoundingClientRect(); return /** @type {any} */ (hands).rayAt(r.left + r.width / 2, r.top + r.height * 0.56); },
    /** Lights and the way in get their signs, or only the one that is chosen does. */
    setMarks(/** @type {boolean} */ on) { hands?.marks(on); state.dirty = true; },
    /** Where the camera is, as a node of the scene would have it. */
    pose: () => ({ position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov, aspect: aspect() }),
    /** Something in the scene was changed: a lamp was lit. */
    changed() { if (state.chosen) select(state.chosen); hands?.follow(); moved(); },
    setLook(/** @type {string} */ look) { if (!LOOKS.includes(look)) return false; state.look = look; colour(); if (state.walk) applyLook(state.walk, look, kit); else if (state.world) { select(null); applyLook(state.world, look, kit); } moved(); return true; },
    key: (/** @type {string} */ code, /** @type {boolean} */ on) => state.active && (state.walk ? state.walk.key(code, on) : round.key(code, on)),
    release: () => { round.release(); state.walk?.release(); },
    get inside() { return !!state.world && !orbit.enabled && !state.flight?.to.target; },
    /** Whether the page is the one in front: nothing is drawn while it isn't. */
    setActive(/** @type {boolean} */ on) { state.active = on; if (on) { last = performance.now(); resize(); } else { round.release(); state.walk?.release(); } },

    /** What is on the screen as a PNG of this many pixels, without the marks of what is chosen. */
    async picture({ width = 1920, height = 0 } = {}) {
      if (!state.world) throw new Error('No scene is open.');
      if (state.flight) arrive(state.flight.to);
      // what was just changed has to be on the screen first (above); a page behind another window draws nothing
      for (let i = 0; i < 12 && (state.dirty || once); i++) await new Promise((done) => setTimeout(done, 20));
      const w = Math.round(Math.min(4096, Math.max(64, width))), h = Math.round(Math.min(4096, height || w / aspect())), chosen = state.chosen, dpr = rh.renderer.getPixelRatio(), had = camera.fov;
      const sheet = document.createElement('canvas'); sheet.width = w; sheet.height = h;
      select(null); if (hands) hands.aids.visible = false;
      try {
        rh.renderer.setPixelRatio(1); rh.resize(w, h); camera.aspect = w / h; if (state.lens && !state.walk) camera.fov = lensOf(state.lens, w / h); camera.updateProjectionMatrix(); anew(); for (let k = 0; k < 2; k++) { rh.renderer.updateFrame?.(); draw(); }   // as in `shots`
        const g = /** @type {CanvasRenderingContext2D} */ (sheet.getContext('2d')); g.drawImage(canvas, 0, 0, w, h);   // at once: the canvas keeps its picture only until the page draws again
      } finally { rh.renderer.setPixelRatio(dpr); camera.fov = had; if (hands) hands.aids.visible = true; resize(); if (chosen) select(chosen); }
      const blob = /** @type {Blob | null} */ (await new Promise((done) => sheet.toBlob(done, 'image/png'))); if (!blob) throw new Error('The view gave no picture.');
      return blob;
    },

    /**
     * Pictures from several places, whatever the person looks at and whether the window is seen or covered: nothing here waits for a frame, and their view stays as it is.
     * @param {{ poses: { position: Vector3, quaternion: Quaternion, fov: number }[], width: number, height: number, look?: string, guest?: any, each: (canvas: HTMLCanvasElement, i: number, camera: PerspectiveCamera) => void }} o guest: somebody who is in these pictures only (scene/somebody.js); each: called at once after a picture was drawn, for the canvas keeps it only until the next
     */
    shots({ poses, width, height, look = state.look, guest = null, each }) {
      if (!state.world || state.walk) throw new Error('No scene is open.');
      if (state.flight) arrive(state.flight.to);
      const chosen = state.chosen, dpr = rh.renderer.getPixelRatio(), was = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, look: state.look }, across = state.world.box.getSize(new Vector3()).length();
      const as = (/** @type {string} */ to) => { if (state.look === to) return; state.look = to; colour(); applyLook(state.world, to, kit); };
      select(null); if (hands) hands.aids.visible = false;
      if (guest) { guest.traverse((/** @type {any} */ o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } }); rh.scene.add(guest); }
      try {
        as(LOOKS.includes(look) ? look : state.look); if (guest) dimRims(guest, daylightOf(state.world)); moved(); rh.renderer.setPixelRatio(1); rh.resize(width, height);
        poses.forEach((pose, i) => {
          camera.position.copy(pose.position); camera.quaternion.copy(pose.quaternion); camera.fov = pose.fov; camera.aspect = width / height; camera.near = 0.04; camera.far = Math.max(100, across * 5); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
          // twice, each as a frame of its own: the lights are read once a frame, and a covered page has none
          anew(); for (let k = 0; k < 2; k++) { rh.renderer.updateFrame?.(); draw(); }
          each(canvas, i, camera);
        });
      } finally {
        guest?.removeFromParent(); as(was.look); rh.renderer.setPixelRatio(dpr); camera.position.copy(was.p); camera.quaternion.copy(was.q); camera.fov = was.fov; camera.updateMatrixWorld(true);
        if (hands) hands.aids.visible = true; resize(); span(); moved(); if (chosen) select(chosen); rh.renderer.updateFrame?.(); draw();
      }
    },

    /** How long a picture takes, graphics card included: { still, moving } in ms (the middle one of `count`), moving with the shadows drawn anew. */
    async measure(count = 60) {
      if (!state.world) return null;
      const time = async (/** @type {boolean} */ shadows) => { const all = []; for (let i = 0; i < count; i++) { if (shadows) moved(); const t = performance.now(); draw(); await rh.finish(); all.push(performance.now() - t); } all.sort((a, b) => a - b); return { middle: +all[count >> 1].toFixed(2), worst: +all[Math.floor(count * 0.95)].toFixed(2) }; };
      if (state.walk) { const all = []; for (let i = 0; i < count; i++) { const t = performance.now(); stride(1 / 60); await rh.finish(); all.push(performance.now() - t); } all.sort((a, b) => a - b); return { walking: +all[count >> 1].toFixed(2), slowest: +all[count - 1].toFixed(2), size: rh.drawingBufferSize(), backend: rh.backend }; }
      return { still: await time(false), moving: await time(true), size: rh.drawingBufferSize(), backend: rh.backend };
    },
    /** What the scene costs: drawing steps, triangles drawn, and its pictures with their size on the graphics card. */
    figures() {
      const info = rh.renderer.info, all = pictures(); let bytes = 0;
      for (const t of all) { const i = t.image; if (i) bytes += (i.width ?? 0) * (i.height ?? 0) * 4 * (t.generateMipmaps ? 4 / 3 : 1); }
      return { steps: info.render.drawCalls ?? info.render.calls, triangles: info.render.triangles, pictures: all.size, pictureBytes: Math.round(bytes) };
    },
    dispose() {
      state.disposed = true; endLoop(); watch.disconnect(); select(null); orbit.dispose(); round.dispose();
      canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('dblclick', twice);
      hands?.dispose(); for (const m of [tint, frame, ...Object.values(kit)]) m.dispose();
      rh.dispose(); canvas.remove();
    },
  };
  return api;
}
