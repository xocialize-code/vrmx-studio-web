// The stage a character stands on in the Avatar Editor, the Item Designer, Garment Studio and the Animation Studio: she is
// on the VRMXG engine's render host, with the edits applied live and the
// appear animation (@xocialize/stage-effects) when it first shows. Ported from VRMXA Avatar Studio's stage
// (app/src/stage/engine.js), cut down to what phase 1 step 3 needs: no motion clips, worn items, heat map, handles or
// pictures yet (they come with the steps that use them).
//
// The world is a SceneTree that never steps: an Environment (transparent background, the engine's room environment and
// ambient, Neutral tone mapping) and a DirectionalLight, the key light, aimed from the camera each frame. The model and
// the floor rings hang under the tree's `stage` node. WebGPU where the page has it, else WebGL (`?renderer=webgpu|webgl`);
// on WebGPU characters load with the engine's MToonNodeMaterial (host.mtoonMaterial), and the reveal takes its
// TSL path.
//
//   createStage(host, { onFrame, beforeStep, afterStep, renderer, onLost, look }) →
//     { load(bytes, { reveal, lift }), applyEdits(edits), setLift(m), specFit(accessors), pictureOf(objects, { size, from, pitch }), setView(view), view, setExpression(name), expressions, blink(),
//       showState({ binds, parts, weight, pictures, hide, blush } | null) (an expression state, VRMX-A §6.4),
//       appear(o), reveal(obj, o), compile(), backend, frames, model, mtoonMaterial, renderer, scene, camera, controls,
//       dispose() }
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, MToonMaterialLoaderPlugin, VRMUtils, VRMExpression, VRMExpressionMorphTargetBind } from '@vrmxg/three-vrm';
import { exactPictures } from '@vrmxg/pictures';
import { RenderHost, warmUpWebGPU } from '@vrmxg/render';
import { SceneTree } from '@vrmxg/core';
import { m0Registry } from '@vrmxg/registry/m0';
import { reveal as playReveal, revealDuration } from '@xocialize/stage-effects';
import { createLiveEdits } from '@vrmxa-core/edit/three/live.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { worldMatrix, parents } from '@vrmxa-core/math.js';
import { FIT_CONTROLS, adjustValue } from '@vrmxa-core/closet/fit.js';
import { STATE_BLUSH_COLOUR } from '@vrmxa-core/states/index.js';
import { STAGE_FOV, cameraFor, ringRadii, keyLightOffset } from './framing.js';
import { untone } from './tonemap.js';
import { goOnWhenCovered } from './covered.js';
import { createStill } from './still.js';
import { ownFrames, pace } from './pace.js';
import { createNap } from './nap.js';
import { changeFunction, latticePoints } from './placing.js';
import { VIEWS, RELAXED, COMPILE_WAIT_MS, rendererChoice, framingOf, closeOn } from './views.js';

// The expression state shown (VRMX-A §6.4) is two expressions of the stage's own, registered on the model while a state
// is shown: its face at the state's weight, and the eye and mouth states' shapes at 1. Never written to a file.
const STATE_FACE = 'vrmxa-state-face';
const STATE_PARTS = 'vrmxa-state-parts';
const STATE_EXPRESSIONS = new Set([STATE_FACE, STATE_PARTS]);

export { VIEWS, rendererChoice };

// three.js waits for a frame between two objects when it compiles, and a covered window has none
goOnWhenCovered();

// The stage's world, in the engine's scene format: the old studio's (the sample scenes' look on a transparent
// background, so the page's own stage colours show behind the model), and one key light that follows the camera.
export const STAGE_ENVIRONMENT = Object.freeze({ background: 'transparent', environment: 'room', environmentIntensity: 0.35, ambientIntensity: 0.5, toneMapping: 'neutral', exposure: 1 });
export const KEY_LIGHT = Object.freeze({ intensity: 2.4, castShadow: true, shadowPreset: 'high', shadowExtent: 1.5 });
const STAGE_DOC = {
  format: 'vrmxs', version: 1, id: 'vrmx-avatar-editor-stage', assets: [], connections: [],
  nodes: [
    { id: 'root', type: 'Node3D' },
    { id: 'env', type: 'Environment', parent: 'root', props: { ...STAGE_ENVIRONMENT } },
    { id: 'key', type: 'DirectionalLight', parent: 'root', props: { ...KEY_LIGHT } },
    { id: 'stage', type: 'Node3D', parent: 'root' },
  ],
};

// Spec's body, and any made from it: its skin's material by name
const BODY_SKIN = /(^|_)Body_\d+_SKIN/i;

/**
 * Make a stage in `host` (an element): resolves once its renderer is ready.
 * `look()`: the appear animation's colours and blending for the look in front ({ wireColor, bandColor, blending }).
 * `onLost(message)`: the GPU was lost and the stage couldn't draw again (it tries once, as the engine's editor does).
 */
/**
 * @param {HTMLElement} host
 * @param {{ onFrame?: (frames: number) => void, beforeStep?: (dt: number, vrm: object | null) => void, afterStep?: (dt: number, vrm: object | null) => void, renderer?: string, onLost?: (message: string) => void, look?: () => object }} [opts]
 *   beforeStep and afterStep run each frame around the model's own update: before it a page may pose the model's
 *   normalized bones (a motion), and after it step what it hangs on the model (bones and springs of its own). Both
 *   run before the frame is drawn; onFrame runs after.
 */
export async function createStage(host, { onFrame, beforeStep, afterStep, renderer: choice = rendererChoice(), onLost, look = () => ({}) } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'stage-gl';
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  host.appendChild(canvas);

  let rh = await RenderHost.create({ canvas, backend: rendererChoice(choice) });
  // node materials (WebGPU, and three's WebGL2 fallback after a lost device) take the reveal's TSL path
  const nodesFor = async (h) => (h.renderer.isWebGPURenderer ? { ...(await import('three/tsl')), MeshBasicNodeMaterial: (await import('three/webgpu')).MeshBasicNodeMaterial } : null);
  let nodes = await nodesFor(rh);

  const tree = new SceneTree({ registry: m0Registry() }).instantiate(structuredClone(STAGE_DOC));
  const keyNode = tree.find('key'), envNode = tree.find('env');
  const stage = tree.find('stage').object3d;
  const camera = new THREE.PerspectiveCamera(STAGE_FOV, 1, 0.01, 100);
  camera.position.set(0, 1, 6);
  function adopt(h) {
    rh = h;
    rh.interpolate = false; // nothing steps: the tree is drawn as it is
    rh.camera = camera;
    rh.renderer.setClearColor?.(0x000000, 0);
    ownFrames(rh.renderer);
    if (rh.tree !== tree) rh.attach(tree);
  }
  adopt(rh);
  // the page's first renderer, which the engine keeps, has nothing to tick for either
  if (rh.renderer.isWebGPURenderer) ownFrames((await warmUpWebGPU()).renderer);
  rh.onLost = (lost) => recover(lost);

  // A colour as it should show: WebGLRenderer draws a material marked toneMapped: false as it is; three r188's
  // WebGPURenderer tone-maps the whole frame, so there the colour goes in pre-compensated (tonemap.js).
  const shown = (c) => { const color = new THREE.Color(c); return rh.renderer.isWebGPURenderer ? untone(color) : color; };
  // the reveal on this stage. Drawn normally (the light look) its colours go in as they should show; the dark look's
  // additive glow is a sum, tone-mapped as a sum on WebGPU, so its colours go in as they are (the old studio's rule)
  const plays = new Set(); // those playing now
  const reveal = (obj, o = {}) => {
    const l = { ...look(), ...o };
    const exact = l.blending === 'normal';
    if (exact && l.wireColor != null) l.wireColor = shown(l.wireColor);
    if (exact && l.bandColor != null) l.bandColor = shown(l.bandColor);
    const playing = playReveal(obj, { renderer: rh.renderer, nodes, ...l });
    plays.add(playing); playing.finished.then(() => plays.delete(playing));
    return playing;
  };

  // her body as a mannequin's, for a picture in which she wears nothing over it yet (shots)
  let plain = null, unseenOne = null;
  const plainMaterial = () => (plain ??= new THREE.MeshStandardMaterial({ name: 'mannequin', color: 0xb8b2a8, roughness: 0.95, metalness: 0 }));
  const unseenMaterial = () => (unseenOne ??= new THREE.MeshBasicMaterial({ name: 'unseen', visible: false }));

  const rings = new THREE.Group();
  rings.name = 'floor-rings';
  const ringMaterial = new THREE.LineBasicMaterial({ color: 0x8a8f99, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false });
  stage.add(rings);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.screenSpacePanning = true;
  controls.minDistance = 0.15;
  controls.maxDistance = 20;
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
  let moved = false;
  const onStart = () => { moved = true; };
  controls.addEventListener('start', onStart);

  let disposed = false;
  let loadSeq = 0; // each load's number: an older one that finishes parsing after a newer one began is dropped
  const state = { vrm: null, root: null, box: null, head: null, view: 'front', close: null, live: null, lost: null, reveal: null, ready: null, expression: 'neutral', restHead: null, json: null };
  const blinking = { t: -1 };
  const BLINK_TIME = 0.22;
  const v3 = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);

  // The key light: the node stands at `target`, its +Z towards the light's offset from the camera's direction (it shines
  // along the node's -Z), so the side and the back are lit the way the front is.
  function aimLight(target, toCamera) {
    const off = keyLightOffset([toCamera.x, toCamera.y, toCamera.z]);
    const o = keyNode.object3d;
    o.position.copy(target);
    o.quaternion.setFromUnitVectors(Z, new THREE.Vector3(off[0], off[1], off[2]).normalize());
    o.updateMatrixWorld(true);
  }
  function lightExtent() {
    if (!state.box) return;
    const size = Math.max(state.box.max[0] - state.box.min[0], state.box.max[1] - state.box.min[1], state.box.max[2] - state.box.min[2]);
    const extent = Math.max(0.5, +(size * 0.75).toFixed(2));
    if (keyNode.props.shadowExtent !== extent) keyNode.props = { ...keyNode.props, shadowExtent: extent };
  }

  function buildRings() {
    for (const c of rings.children) c.geometry.dispose();
    rings.clear();
    if (!state.box) return;
    const height = state.box.max[1] - state.box.min[1];
    for (const r of ringRadii(height)) {
      const pts = [];
      // a closed Line, not a LineLoop: three r188's WebGPURenderer draws no LineLoop
      for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
      rings.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMaterial));
    }
    const cx = (state.box.min[0] + state.box.max[0]) / 2, cz = (state.box.min[2] + state.box.max[2]) / 2;
    rings.position.set(cx, state.box.min[1], cz);
  }

  // the model's bounds and head as it stands now, with its edits (a skinned mesh keeps the box it measured first, so it
  // is measured again), and the floor rings and the light sized to them
  function measure() {
    const root = state.root;
    if (!root) return;
    root.updateMatrixWorld(true);
    root.traverse((o) => { if (o.isSkinnedMesh) o.computeBoundingBox(); });
    const box = new THREE.Box3().setFromObject(root);
    state.box = { min: box.min.toArray(), max: box.max.toArray() };
    const head = state.vrm?.humanoid?.getRawBoneNode('head');
    state.head = head ? head.getWorldPosition(new THREE.Vector3()).toArray() : null;
    buildRings();
    lightExtent();
  }
  // the finished textures the layered editors give (the eyes, step 5), by material name: kept, so a model loaded again
  // takes them too
  let shownTextures = {};
  // the expression state shown: its eye textures over the eyes' own (hiding what it hides), its blush over the edit
  // document's, and its two expressions; the edits as last given, so the blush can be laid over them
  const mood = { on: false, binds: [], parts: [], weight: 0, pictures: {}, hide: [], blush: null };
  let lastEdits = null;
  // how far worn shoes raise the figure (vrmx-core wornPieces' lift), metres: the live edits put it on the hips
  let lift = 0;
  function withBlush(edits, blush = mood.blush) {
    if (blush == null || !edits) return edits;
    const face = { ...(edits.face || {}) };
    face.shapes = { ...(face.shapes || {}), blush };
    const c = face.colors?.cheek;
    // white is no blush: a state's blush shows in a soft pink when the character has no blush colour of its own
    if (!c || c.every((v) => Math.abs(v - 1) < 1e-3)) face.colors = { ...(face.colors || {}), cheek: [...STATE_BLUSH_COLOUR] };
    return { ...edits, face };
  }
  function liveTextures(withState = true) {
    if (!state.live) return;
    state.live.textures(withState ? { ...shownTextures, ...mood.pictures } : shownTextures, { hide: withState ? mood.hide : [] });
  }
  // after a change of the body's size or the head's, measured again once the change rests (not on every frame of a
  // drag), and framed again unless the person has turned or zoomed the view
  let remeasureTimer = 0;
  let sizeKey = '';
  function remeasureSoon(edits) {
    const key = JSON.stringify([edits.body, edits.face?.headShape, edits.face?.shapes]);
    if (key === sizeKey) return;
    sizeKey = key;
    clearTimeout(remeasureTimer);
    remeasureTimer = setTimeout(() => { measure(); if (!moved) frame(); }, 180);
  }

  function frame() {
    if (!state.box) return;
    const f = framingOf(state.view), c = state.close;
    const cam = c ? cameraFor({ box: c.box }, closeOn(c.box, camera.aspect, c.side), c.side, camera.fov) : cameraFor({ box: state.box, head: state.head }, f.framing, f.side, camera.fov);
    controls.target.fromArray(cam.target);
    camera.position.fromArray(cam.position);
    camera.near = Math.max(cam.distance / 200, 0.005);
    camera.far = cam.distance * 40;
    camera.updateProjectionMatrix();
    controls.update();
    moved = false;
  }

  // hidden: the module isn't in front (the shell keeps it mounted, display: none) or the page is hidden
  const hidden = () => host.clientWidth === 0 || host.clientHeight === 0;
  // nobody sees the stage: hidden, or another window covers this one (an AI agent's own mostly does). No frame comes then, so nothing is played: what was playing is finished at once
  const unseen = () => document.hidden || hidden();
  // the picture as everything is now, to be read from the canvas in the same task, whether a frame comes or not
  function drawNow() {
    if (rh.backend !== 'webgl') canvas.width = canvas.width; // eslint-disable-line no-self-assign -- else WebGPU hands out the first picture of the task until it ends
    // twice, each as a frame of its own: the camera and the lights are read once a frame, and a covered page has none
    for (let k = 0; k < 2; k++) { rh.renderer.updateFrame?.(); rh.render(1, false); }
  }
  // her as a frame would show her, with no time passing: also as the page poses her around the model's own update, such as with her arms out for sewing
  function asShown() { beforeStep?.(0, state.vrm); state.vrm?.update(0); state.live?.step(0); afterStep?.(0, state.vrm); }
  // hair and skirts where they come to rest: with the page covered no frame has moved them since she changed, and right after a change they are still on their way
  function settle() {
    if (!state.vrm) return;
    asShown(); state.root.updateMatrixWorld(true);
    if (unseen()) state.vrm.springBoneManager?.reset();
    for (let i = 0; i < 75; i++) { state.vrm.springBoneManager?.update(1 / 50); state.live?.step(1 / 50); }
  }
  const endReveal = () => { const r = state.reveal; state.reveal = null; r?.cancel(); };
  const onCovered = () => { if (document.hidden) endReveal(); };
  document.addEventListener('visibilitychange', onCovered);
  function resize() {
    if (hidden()) return; // nothing to size to: kept as it was until shown again
    const w = host.clientWidth, h = host.clientHeight;
    rh.resize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!moved) frame(); // keep the view's placement until the person turns or zooms
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // Timer replaces the deprecated Clock (three r183); connect() keeps a hidden page from returning one huge delta.
  const timer = new THREE.Timer();
  timer.connect(document);
  let frames = 0, away = false;
  // drawn when something is different from the last picture, and not otherwise (still.js)
  const still = createStill({ scene: () => rh.scene, camera: () => camera, renderer: () => rh.renderer, element: host, look: (w) => { w.which(keyNode.props); w.which(envNode.props); } });
  /** What was playing is over: nobody saw it, and hidden it would never end. */
  const over = () => { for (const p of [...plays]) p.cancel(); state.reveal = null; return ''; };
  // hidden for long, it lets go of its graphics, and nothing else (nap.js); looked at again, or asked for a picture, it makes them anew
  const nap = createNap({
    host: () => rh, make: (o) => RenderHost.create(o),
    set: (h) => { if (h.naps) rh = h; else adopt(h); },
    may: () => (disposed || recovering ? 'it is closing' : !unseen() ? 'somebody looks at it' : compiling || leaving ? 'it is drawing' : over()),
    async back(h) { nodes = await nodesFor(h); if (disposed) return; resize(); await compileAll(COMPILE_WAIT_MS); still.touch(); h.onLost = (l) => recover(l); },
    failed: (e) => { state.lost = `The stage couldn't draw again (${e?.message ?? e}). Reload the page to draw again.`; onLost?.(state.lost); },
  });
  function stepBlink(dt) {
    const em = state.vrm?.expressionManager;
    if (!em || blinking.t < 0) return;
    blinking.t += dt;
    const k = blinking.t / BLINK_TIME;
    if (k >= 1) { blinking.t = -1; em.setValue('blink', 0); return; }
    em.setValue('blink', Math.sin(Math.PI * k));
  }
  function step(dt) {
    controls.update();
    v3.copy(camera.position).sub(controls.target).normalize();
    aimLight(controls.target, v3);
    stepBlink(dt);
    beforeStep?.(dt, state.vrm);
    state.vrm?.update(dt);
    state.live?.step(dt);
    afterStep?.(dt, state.vrm);
  }
  function loop(now) {
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.05);
    // nothing drawn while hidden: the GPU stays free for the module in front. The reveal runs on its own clock, so one
    // that was playing when the module was hidden has finished when it is shown again.
    if (rh.lost || hidden()) { away = true; return false; }
    if (nap.on) { if (!document.hidden) nap.wake().catch(() => {}); return false; }
    if (away) { away = false; still.touch(); }
    step(dt);
    if (plays.size) still.touch(); // a reveal plays in shaders of its own
    const why = still.needs();
    if (!why) return false;
    rh.renderer.updateFrame?.();
    rh.render(1, false);
    still.drew();
    frames++;
    onFrame?.(frames);
    return why === 2;
  }
  loop(performance.now());
  const endLoop = pace.each(loop);

  // The GPU device (or WebGL context) was lost. The stage makes a host in its place on the same canvas and backend, as
  // the engine's editor does (OrbitControls listen on the canvas), with the same tree; WebGL waits for the browser to
  // restore the context first.
  let recovering = false;
  async function recover(lost) {
    if (recovering || disposed) return;
    recovering = true;
    console.warn(`[avatar stage] the GPU was lost (${lost?.api}: ${lost?.reason ?? 'no reason'}: ${lost?.message}); drawing again`);
    try {
      const old = rh;
      if (old.backend === 'webgl') await contextRestored(canvas, 15000);
      const next = await RenderHost.replace(old, { canvas, backends: [old.backend === 'webgl' ? 'webgl' : 'webgpu'] });
      if (disposed) { next.dispose(); return; }
      adopt(next);
      nodes = await nodesFor(next);
      state.lost = null;
      resize();
    } catch (e) {
      state.lost = `The GPU was lost and the stage couldn't draw again (${e?.message ?? e}). Reload the page to draw again.`;
      onLost?.(state.lost);
    } finally { recovering = false; }
    if (!state.lost && !disposed) rh.onLost = (l) => recover(l);
  }

  // a model kept on screen while the one replacing it compiles (a quiet load): dropped when that one shows
  let leaving = null;
  function dropLeaving() {
    if (!leaving) return;
    stage.remove(leaving);
    VRMUtils.deepDispose(leaving);
    leaving = null;
  }
  // the model shown taken out of the stage's state; with `keep` it stays drawn (as `leaving`) until dropLeaving()
  function removeModel({ keep = false } = {}) {
    state.reveal?.cancel(); // the reveal puts the materials back first, then they are disposed
    state.reveal = null;
    state.live?.dispose?.();
    state.live = null;
    dropLeaving();
    clearMarks();
    if (!state.root) return;
    if (keep) leaving = state.root;
    else { stage.remove(state.root); VRMUtils.deepDispose(state.root); }
    state.vrm = null;
    state.root = null;
  }

  /** Put `root` on layer 1, which the stage's camera doesn't draw; restore() puts each object back as it was. */
  function hideFromCamera(root) {
    const saved = new Map();
    root.traverse((o) => { saved.set(o, o.layers.mask); o.layers.set(1); });
    return { restore() { root.traverse((o) => { if (saved.has(o)) o.layers.mask = saved.get(o); else o.layers.set(0); }); } };
  }

  /**
   * Compile everything in the stage's scene, whatever layer it is on: the render host's warmUp, through a copy of the
   * view camera with every layer on, without its draw into a target nobody sees (the old studio's measurements: the draw
   * cost seconds in a cold web view and saved nothing). Best effort: a failure leaves it to the first draw. → ms
   */
  let compiling = null; // the compile in flight: dispose() lets the renderer go only after it
  async function compileAll(wait = Infinity) {
    const t0 = performance.now();
    const job = rh.warmUp(rh.scene, { camera, draw: false }).catch((e) => { if (!disposed) console.info('[avatar stage] compile:', e?.message ?? e); });
    compiling = job;
    job.finally(() => { if (compiling === job) compiling = null; });
    let late = false;
    await (Number.isFinite(wait) ? Promise.race([job, new Promise((res) => setTimeout(() => { late = true; res(); }, wait))]) : job);
    if (late) console.info(`[avatar stage] compiling took more than ${wait} ms: shown before it finished`);
    return Math.round(performance.now() - t0);
  }

  // A skinned mesh's WebGPU bone buffer is sized for its skeleton when its material is built; a live edit that binds
  // another skeleton or swaps its skin attributes after that needs its materials rebuilt. Not needed on WebGL.
  const skins = new WeakMap();
  const tints = new WeakMap(); // a hair material's own colour factors, while tintHair has them changed
  const skinKey = (o) => ({ skeleton: o.skeleton, bones: o.skeleton?.bones.length ?? 0, skinIndex: o.geometry.attributes.skinIndex, skinWeight: o.geometry.attributes.skinWeight });
  function noteSkins(root) { root?.traverse((o) => { if (o.isSkinnedMesh) skins.set(o, skinKey(o)); }); }
  function refreshSkins() {
    state.reveal?.follow?.(); // the reveal's wire shares each mesh's geometry: it takes the new skeleton at once
    if (!rh.renderer.isWebGPURenderer || !state.root) return;
    state.root.traverse((o) => {
      if (!o.isSkinnedMesh || !skins.has(o)) return;
      const was = skins.get(o), now = skinKey(o);
      if (was.skeleton === now.skeleton && was.bones === now.bones && was.skinIndex === now.skinIndex && was.skinWeight === now.skinWeight) return;
      for (const m of [].concat(o.material)) if (m) m.needsUpdate = true;
      skins.set(o, now);
    });
  }

  function expressionNames() {
    const em = state.vrm?.expressionManager;
    if (!em) return [];
    return em.expressions.map((e) => e.expressionName);
  }
  function setExpression(name = 'neutral') {
    const em = state.vrm?.expressionManager;
    state.expression = name || 'neutral';
    if (!em) return false;
    for (const e of em.expressions) if (e.expressionName !== 'blink' && !STATE_EXPRESSIONS.has(e.expressionName)) em.setValue(e.expressionName, 0);
    if (state.expression !== 'neutral') em.setValue(state.expression, 1);
    return true;
  }

  // the file nodes' objects, for an expression's binds (a node's primitives: the mesh, or a group's meshes, as
  // three-vrm's own loader finds them)
  let nodeObjects = new Map();
  function primitivesOf(node) {
    const o = nodeObjects.get(node);
    if (!o) return [];
    return o.isMesh ? [o] : o.children.filter((c) => c.isMesh);
  }
  /** Register one of the state's expressions on the model (replacing the one before), or take it away (no binds). */
  function stateExpression(name, binds) {
    const vrm = state.vrm, em = vrm?.expressionManager;
    if (!em) return false;
    const old = em.getExpression(name);
    if (old) { em.setValue(name, 0); old.clearAppliedWeight?.(); em.unregisterExpression(old); old.removeFromParent(); }
    if (!binds?.length) return false;
    const e = new VRMExpression(name);
    for (const b of binds) {
      const primitives = primitivesOf(b.node);
      if (primitives.length) e.addBind(new VRMExpressionMorphTargetBind({ primitives, index: b.index, weight: b.weight }));
    }
    vrm.scene.add(e);
    em.registerExpression(e);
    return true;
  }
  function applyStateFace() {
    const em = state.vrm?.expressionManager;
    stateExpression(STATE_FACE, mood.on ? mood.binds : null);
    stateExpression(STATE_PARTS, mood.on ? mood.parts : null);
    if (em && mood.on) { em.setValue(STATE_FACE, mood.weight); em.setValue(STATE_PARTS, 1); }
  }

  // ---- the fit gizmo (phase 1 plan §5: Move, Size and Turn over the worn hair's `fitting.adjust`, VRMX-A §7.5) -----
  // A proxy object at the fine-tuning's centre, as the hair is drawn now: the centre (vrmx-core's mark on the hair's
  // meshes, extras.vrmxaFit, in the model's space) plus the move, carried by the head from where Spec's file has it to
  // where the edits put it (headNow · headRest⁻¹), turned by the frame and the adjust's turn, sized by its size.
  // TransformControls drags the proxy; each change is read back as an adjust (clamped, so the gizmo stops at a limit),
  // shown live by the caller, and the drag's end commits it (one undo step there).
  const D = Math.PI / 180;
  const LIMIT = Object.fromEntries(FIT_CONTROLS.map((c) => [c.key, c]));
  const fit = { tc: null, proxy: null, item: null, adjust: {}, mode: 'translate', M: null, Minv: null, q: null, centre: null, startSize: 1, on: {} };
  function restHeadOf(json) {
    const node = json.extensions?.VRMC_vrm?.humanoid?.humanBones?.head?.node;
    return node == null ? null : new THREE.Matrix4().fromArray(worldMatrix(json.nodes, node, parents(json.nodes)));
  }
  function fitCentre(item) {
    let c = null;
    state.root?.traverse((o) => {
      if (c || !o.isMesh) return;
      let f = null;
      for (let p = o; p && !f; p = p.parent) f = p.userData?.vrmxaFit || null;
      if (f?.item === item && Array.isArray(f.centre)) c = f.centre;
    });
    return c;
  }
  const round = (k, v) => { const c = LIMIT[k]; const r = c.unit === '°' ? 10 : c.unit === '×' ? 1000 : 10000; return Math.round(Math.min(c.max, Math.max(c.min, v)) * r) / r; };
  function cleanAdjust(a) {
    const out = {};
    for (const c of FIT_CONTROLS) { const v = round(c.key, adjustValue(a, c.key)); if (Math.abs(v - c.def) > 1e-9) out[c.key] = v; }
    return out;
  }
  // put the proxy where the adjust puts the hair's centre; false when there is no hair or head to fit
  function placeFit(adjust) {
    const head = state.vrm?.humanoid?.getRawBoneNode('head');
    fit.centre = fitCentre(fit.item);
    if (!head || !state.restHead || !fit.centre) return false;
    head.updateWorldMatrix(true, false);
    fit.M = head.matrixWorld.clone().multiply(state.restHead.clone().invert());
    fit.Minv = fit.M.clone().invert();
    const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    fit.M.decompose(pos, q, sc);
    fit.q = q;
    const c = fit.centre;
    fit.proxy.position.set(c[0] - adjustValue(adjust, 'right'), c[1] + adjustValue(adjust, 'up'), c[2] + adjustValue(adjust, 'forward')).applyMatrix4(fit.M);
    fit.proxy.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(adjustValue(adjust, 'tilt') * D, adjustValue(adjust, 'turn') * D, adjustValue(adjust, 'lean') * D, 'YXZ')));
    fit.proxy.scale.setScalar(adjustValue(adjust, 'size'));
    fit.proxy.updateMatrixWorld(true);
    return true;
  }
  function readFit() {
    const a = { ...fit.adjust };
    const c = fit.centre;
    if (fit.mode === 'translate') {
      const p = fit.proxy.position.clone().applyMatrix4(fit.Minv);
      a.right = -(p.x - c[0]); a.up = p.y - c[1]; a.forward = p.z - c[2];
    } else if (fit.mode === 'rotate') {
      const e = new THREE.Euler().setFromQuaternion(fit.q.clone().invert().multiply(fit.proxy.quaternion), 'YXZ');
      a.tilt = e.x / D; a.turn = e.y / D; a.lean = e.z / D;
    } else {
      // one size: the axis dragged furthest from where the drag began, at a quarter of the handle's own rate (the
      // range is 0.9 … 1.15, which the handle would cross in a few pixels)
      const s = fit.proxy.scale;
      const v = [s.x, s.y, s.z].reduce((best, x) => (Math.abs(x - fit.startSize) > Math.abs(best - fit.startSize) ? x : best), fit.startSize);
      a.size = fit.startSize * (1 + (v / fit.startSize - 1) / 4);
    }
    return cleanAdjust(a);
  }
  // "Show where" (the clearance check, plan §5): the hair's buried points, as small marks drawn over everything, held to
  // the head (model space at rest, carried by the head bone as the fit gizmo is: head now · head at rest⁻¹)
  const marks = { mesh: null };
  const MARK_COLOUR = 0xff3b6b; // a warning's colour, kept apart from the one accent (DESIGN §7)
  function clearMarks() {
    if (!marks.mesh) return;
    marks.mesh.removeFromParent();
    marks.mesh.geometry.dispose();
    marks.mesh.material.dispose();
    marks.mesh = null;
  }
  function resyncFit() {
    if (!fit.item) return;
    if (!placeFit(fit.adjust)) api.endFit();
  }

  // ---- the place gizmo (an item placed on Spec, written into the item: clothes/place.js) ---------------------------
  // vrmxa-studio's importer handles brought here: Move, Turn and Size on a proxy at the item's middle, and Shape: the
  // points of a lattice around it (a pair's left half, mirrored onto the right), one picked and moved. The proxy is
  // carried from rest to now by a bone (the item's own, or the hips for a pair), as the hair's fit gizmo is by the
  // head. A drag is shown live with the same function the item is written with; its end is handed to the caller as a
  // change ({ place } or { shape }), which writes the item (one undo step) and loads the model again.
  const place = { tc: null, proxy: null, item: null, info: null, mode: 'translate', eachSide: undefined, grid: [3, 3, 3], M: null, Minv: null, q: null, base: [], points: null, picked: null, pointRest: null, startSize: 1, on: {}, onPick: null };
  const SIDE = (name) => (/^left/.test(name) ? 0 : /^right/.test(name) ? 1 : 2);
  function boneSides() {
    const h = state.vrm?.humanoid;
    const map = new Map();
    if (!h) return map;
    for (const name of Object.keys(h.humanBones || {})) { const n = h.getRawBoneNode(name); if (n) map.set(n, { name, side: SIDE(name) }); }
    return map;
  }
  function itemMeshes(item) {
    const out = [];
    state.root?.traverse((o) => {
      if (!o.isMesh || !o.geometry?.attributes?.position) return;
      let f = null;
      for (let p = o; p && !f; p = p.parent) f = p.userData?.vrmxaFit || null;
      if (f?.item === item) out.push(o);
    });
    return out;
  }
  // per vertex its weight on the left, right and middle bones (the item's skin); `tally` sums each bone's weight
  function sidesOf(mesh, bones, tally) {
    const n = mesh.geometry.attributes.position.count;
    const out = new Float32Array(n * 3);
    const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
    const humanOf = (b) => { for (let p = b; p; p = p.parent) if (bones.has(p)) return bones.get(p); return null; };
    if (!mesh.isSkinnedMesh || !si || !sw) { for (let v = 0; v < n; v++) out[v * 3 + 2] = 1; return out; }
    const hb = mesh.skeleton.bones.map(humanOf);
    for (let v = 0; v < n; v++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        const w = sw.getComponent(v, k);
        if (!(w > 0)) continue;
        const j = si.getComponent(v, k);
        const h = hb[j];
        out[v * 3 + (h ? h.side : 2)] += w;
        sum += w;
        const key = `${mesh.uuid}:${j}`;
        const t = tally.get(key) || { mesh, j, w: 0, side: h ? h.side : 2 };
        t.w += w;
        tally.set(key, t);
      }
      if (sum > 0) for (let s = 0; s < 3; s++) out[v * 3 + s] /= sum; else out[v * 3 + 2] = 1;
    }
    return out;
  }
  // the item's meshes as they are drawn now, with their sides, and the matrix that takes its model space (the skinned
  // mesh's bind space, where the item is written) to the world as one bone draws it now: the item's bone with the most
  // weight (for a pair, the most of those in the middle, else of all). false without them
  function holdPlace() {
    const meshes = itemMeshes(place.item);
    if (!meshes.length || !place.info) return false;
    const bones = boneSides();
    const tally = new Map();
    place.base = meshes.map((m) => ({ mesh: m, pos: m.geometry.attributes.position.array.slice(), sides: sidesOf(m, bones, tally) }));
    const all = [...tally.values()].sort((a, b) => b.w - a.w);
    const pick = (place.info.pair && all.find((t) => t.side === 2)) || all[0];
    state.root.updateMatrixWorld(true);
    if (pick) {
      const { mesh, j } = pick;
      const bone = mesh.skeleton.bones[j];
      place.M = mesh.matrixWorld.clone().multiply(mesh.bindMatrixInverse).multiply(bone.matrixWorld).multiply(mesh.skeleton.boneInverses[j]).multiply(mesh.bindMatrix);
    } else {
      // a mesh on a node (a pinned item): its model space is the model's, drawn by the model's root
      place.M = state.root.matrixWorld.clone();
    }
    place.Minv = place.M.clone().invert();
    const p = new THREE.Vector3(), s = new THREE.Vector3();
    place.q = new THREE.Quaternion();
    place.M.decompose(p, place.q, s);
    return true;
  }
  const toWorld = (v) => new THREE.Vector3(...v).applyMatrix4(place.M);
  function previewPlace(change) {
    const fn = change ? changeFunction(change, place.info, place.eachSide) : null;
    for (const b of place.base) {
      const attr = b.mesh.geometry.attributes.position;
      if (!fn) attr.array.set(b.pos);
      else for (let v = 0; v < attr.count; v++) {
        const t = fn([b.pos[v * 3], b.pos[v * 3 + 1], b.pos[v * 3 + 2]], [b.sides[v * 3], b.sides[v * 3 + 1], b.sides[v * 3 + 2]]);
        attr.array[v * 3] = t[0]; attr.array[v * 3 + 1] = t[1]; attr.array[v * 3 + 2] = t[2];
      }
      attr.needsUpdate = true;
      b.mesh.geometry.computeBoundingSphere();
    }
  }
  function clearPoints() {
    if (!place.points) return;
    place.points.removeFromParent();
    place.points.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    place.points = null;
  }
  const POINT_COLOUR = 0xff8800, POINT_PICKED = 0xffffff; // the reference studio's lattice colours
  function showPoints() {
    clearPoints();
    const g = new THREE.Group();
    g.name = 'place-lattice';
    const pts = latticePoints(place.info, place.grid, place.eachSide);
    const r = Math.max(0.003, Math.min(0.008, Math.max(...place.info.box.size) / 60));
    for (const p of pts) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: POINT_COLOUR, depthTest: false, transparent: true, opacity: 0.95 }));
      m.position.copy(toWorld(p.position));
      m.renderOrder = 998;
      m.userData.at = p.at;
      m.userData.rest = p.position;
      g.add(m);
    }
    rh.scene.add(g);
    place.points = g;
  }
  function pickPoint(at) {
    place.picked = at;
    let hit = null;
    for (const m of place.points?.children || []) {
      const on = !!at && m.userData.at.join() === at.join();
      m.material.color.setHex(on ? POINT_PICKED : POINT_COLOUR);
      if (on) hit = m;
    }
    if (!hit) { place.tc?.detach(); return false; }
    place.pointRest = hit.userData.rest;
    place.proxy.position.copy(hit.position);
    place.proxy.quaternion.copy(place.q);
    place.proxy.scale.setScalar(1);
    place.proxy.updateMatrixWorld(true);
    place.tc?.attach(place.proxy);
    return true;
  }
  // the proxy where the item's middle is now, unturned and unsized (a change is always from where it is)
  function setPlaceProxy() {
    place.proxy.position.copy(toWorld(place.info.box.centre));
    place.proxy.quaternion.copy(place.q);
    place.proxy.scale.setScalar(1);
    place.proxy.updateMatrixWorld(true);
  }
  function readPlace() {
    if (place.mode === 'shape') {
      const p = place.proxy.position.clone().applyMatrix4(place.Minv);
      const move = [p.x - place.pointRest[0], p.y - place.pointRest[1], p.z - place.pointRest[2]].map((v) => Math.round(v * 1e5) / 1e5);
      return { shape: { grid: [...place.grid], points: [{ at: [...place.picked], move }] } };
    }
    if (place.mode === 'translate') {
      const p = place.proxy.position.clone().applyMatrix4(place.Minv);
      const c = place.info.box.centre;
      return { place: { move: [p.x - c[0], p.y - c[1], p.z - c[2]].map((v) => Math.round(v * 1e5) / 1e5) } };
    }
    if (place.mode === 'rotate') {
      const e = new THREE.Euler().setFromQuaternion(place.q.clone().invert().multiply(place.proxy.quaternion), 'XYZ');
      return { place: { turn: [e.x, e.y, e.z].map((r) => Math.round((r * 180) / Math.PI * 100) / 100) } };
    }
    // one size: the axis dragged furthest, at a quarter of the handle's own rate (fine changes are the usual ones)
    const s = place.proxy.scale;
    const v = [s.x, s.y, s.z].reduce((best, x) => (Math.abs(x - 1) > Math.abs(best - 1) ? x : best), 1);
    return { place: { size: Math.round(Math.min(2, Math.max(0.5, 1 + (v - 1) / 4)) * 1e4) / 1e4 } };
  }
  function onPlacePointer(e) {
    if (place.mode !== 'shape' || !place.points || place.tc?.axis) return;
    const r = rh.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(place.points.children, false)[0];
    if (hit) { pickPoint(hit.object.userData.at); place.on.onPick?.(hit.object.userData.at); }
  }
  function resyncPlace() {
    if (!place.item) return;
    if (!holdPlace()) { api.endPlace(); return; }
    if (place.mode === 'shape') { showPoints(); if (place.picked) pickPoint(place.picked); else place.tc?.detach(); }
    else { clearPoints(); setPlaceProxy(); place.tc?.attach(place.proxy); }
  }

  const api = {
    get renderer() { return rh.renderer; },
    get scene() { return rh.scene; },
    camera, controls, stage,
    /** Which backend it draws on: 'webgpu', 'webgl' or 'webgl-fallback'. */
    get backend() { return rh.backend; },
    get lost() { return state.lost; },
    get frames() { return frames; },
    /** What decides whether it is drawn (still.js): touch() after a change that can't be seen by looking. */
    still,
    /** Its graphics let go while nobody looks (nap.js): now() → '' or why not, wake(), on. */
    nap,
    get model() { return state.vrm || state.root; },
    /** The MToon class models load with here (MToonNodeMaterial on WebGPU), null where it is three-vrm's own: what a
     *  caller drawing its own meshes in MToon (the Item Designer's garments) makes them with. */
    get mtoonMaterial() { return rh.mtoonMaterial || null; },
    get view() { return state.view; },
    get expression() { return state.expression; },
    /** The expressions the character has (VRM 1.0 names), in the file's order. */
    get expressions() { return expressionNames(); },
    /** The live edits on the model shown (vrmx-core createLiveEdits), or null. */
    get live() { return state.live; },
    /** The appear animation running now, or null. */
    get revealing() { return state.reveal; },
    /** The appear animation on this stage's renderer and materials (TSL on node materials). */
    reveal: (obj, o = {}) => reveal(obj, o),
    /** Compile everything on the stage, whatever layer it is on. → ms */
    compile: () => compileAll(),

    /**
     * Parse a .vrm from its bytes and show it, with its edits applied live once `edits` are given (applyEdits).
     * With `reveal` (true, or the reveal's options), it builds up from the floor once its materials are compiled.
     * With `press` (store.shownPress), the hair lies under a hat as in a saved character, and follows both as they are fitted.
     * With `keepShown` the model shown stays drawn until the new one is ready to show, so a change (the hair's colour)
     * swaps in place without a gap.
     * → { ready: Promise<{ compileMs, revealCompileMs } | null>, finished: Promise, isVrm, title, height, backend }
     */
    async load(bytes, { reveal: revealOpts = true, keepShown = false, edits = null, adjusts = null, press = null, lift: liftNow = lift } = {}) {
      lift = liftNow || 0;
      const seq = ++loadSeq;
      const loader = new GLTFLoader();
      loader.register(exactPictures);
      // MToon as the engine loads it: the render host's material class (MToonNodeMaterial on WebGPU), else three-vrm's
      const mt = rh.mtoonMaterial;
      loader.register((parser) => new VRMLoaderPlugin(parser, mt ? { mtoonMaterialPlugin: new MToonMaterialLoaderPlugin(parser, { materialType: mt }) } : undefined));
      const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      const ab = u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength ? u8.buffer : u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
      const gltf = await loader.parseAsync(ab, '');
      if (disposed || seq !== loadSeq) { VRMUtils.deepDispose(gltf.scene); return null; }
      const vrm = gltf.userData.vrm || null;
      removeModel({ keep: keepShown });
      let root = gltf.scene;
      if (vrm) {
        VRMUtils.removeUnnecessaryVertices(vrm.scene);
        // Skeletons are kept as the file has them, one per skin, never combined (VRMUtils.combineSkeletons): live edits
        // write a hair piece's new inverse binds into its own skin's skeleton by joint (the head follow, vrmx-core
        // live.js), which in a combined skeleton would land on the body's bones
        VRMUtils.rotateVRM0(vrm);
        for (const [bone, z] of RELAXED) { const n = vrm.humanoid?.getNormalizedBoneNode(bone); if (n) n.rotation.z = z; }
        vrm.update(0);
        root = vrm.scene;
      }
      // which primitive of the file each mesh draws, and which file node each object is (live edits find them so)
      const nodes = new Map();
      root.traverse((o) => {
        const a = gltf.parser.associations.get(o);
        if (o.isMesh && a && a.meshes !== undefined) o.userData.piece = `${a.meshes}/${a.primitives ?? 0}`;
        if (a && a.nodes !== undefined) { o.userData.node = a.nodes; if (!nodes.has(a.nodes)) nodes.set(a.nodes, o); }
        // as the engine draws a character: never culled (skinned bounds lag the pose), casting and taking shadows
        if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; }
      });
      stage.add(root);
      root.updateMatrixWorld(true);
      nodeObjects = nodes;
      // a state's binds name the old model's nodes: the caller shows the state again on this one (showState)
      mood.binds = [];
      mood.parts = [];
      state.vrm = vrm;
      state.root = root;
      if (vrm) {
        const parsedFile = parseGlb(u8);
        state.json = parsedFile.json;
        try { state.live = createLiveEdits(vrm, parsedFile); } catch (e) { console.info('[avatar stage] live edits unavailable:', e?.message || e); }
        state.restHead = restHeadOf(parsedFile.json);
      }
      if (edits) lastEdits = edits;
      if (edits && state.live) state.live.apply(withBlush(edits), { lift });
      if (adjusts && state.live) state.live.fit(adjusts);
      if (press?.length && state.live) state.live.press(press); // before the materials are compiled: it gives the hair weights of its own
      if (state.live && (Object.keys(shownTextures).length || Object.keys(mood.pictures).length || mood.hide.length)) liveTextures();
      setExpression(state.expression);
      measure();
      sizeKey = edits ? JSON.stringify([edits.body, edits.face?.headShape, edits.face?.shapes]) : '';
      frame();
      // Shown only once its materials are compiled (a cold WebGPU compiles MToon's pipelines for seconds, which would
      // stall the stage and eat the reveal); meanwhile it is on layer 1, which the camera doesn't draw. Then the reveal
      // is made (paused, so the cut and the wire it adds compile too, before its clock runs) and played.
      const hiddenModel = hideFromCamera(root);
      const ready = (async () => {
        await new Promise((res) => setTimeout(res, 0));
        if (disposed || state.root !== root) return null;
        noteSkins(root);
        const compileMs = await compileAll(COMPILE_WAIT_MS);
        if (disposed || state.root !== root) return null;
        const r = revealOpts && !unseen() ? reveal(root, { kind: 'model', autoplay: false, ...(typeof revealOpts === 'object' ? revealOpts : {}) }) : null;
        state.reveal = r;
        const revealCompileMs = r ? await compileAll(COMPILE_WAIT_MS) : 0;
        if (disposed || state.root !== root) return null;
        hiddenModel.restore();
        if (r && unseen()) endReveal(); // covered while it compiled
        dropLeaving();
        refreshSkins();
        resyncFit();
        resyncPlace();
        r?.play();
        r?.finished.then(() => { if (state.reveal === r) state.reveal = null; });
        return { compileMs, revealCompileMs, reveal: r };
      })();
      state.ready = ready;
      const meta = vrm?.meta || {};
      return {
        ready: ready.then((x) => (x ? { compileMs: x.compileMs, revealCompileMs: x.revealCompileMs } : null)),
        finished: ready.then((x) => (x?.reveal ? x.reveal.finished : undefined)),
        isVrm: !!vrm, title: meta.name || meta.title || null, height: +(state.box.max[1] - state.box.min[1]).toFixed(3), backend: rh.backend,
      };
    },

    /**
     * A live look at the hair in another colour while one is being chosen (phase 1 plan §5): the hair pieces' materials
     * (`extras.vrmxaHair` 'piece', vrmx-core's merge) have their colour and shade factors multiplied by the ratio of the
     * colour chosen to the hair's own (`from`, `to`: #rrggbb), in linear light. Only a preview: the recolour that follows
     * remakes the item, and the model loads again. Without colours the hair's own factors come back. → materials tinted
     */
    tintHair(from = null, to = null) {
      if (!state.root) return 0;
      const a = from && to ? new THREE.Color(from) : null, b = a ? new THREE.Color(to) : null;
      const k = a ? [b.r / Math.max(a.r, 0.01), b.g / Math.max(a.g, 0.01), b.b / Math.max(a.b, 0.01)].map((v) => Math.min(v, 16)) : null;
      let n = 0;
      state.root.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of [].concat(o.material)) {
          if (m?.userData?.vrmxaHair !== 'piece') continue;
          let was = tints.get(m);
          if (!was) { was = { color: m.color?.clone?.(), shadeColorFactor: m.shadeColorFactor?.clone?.() }; tints.set(m, was); }
          for (const key of ['color', 'shadeColorFactor']) {
            if (!was[key] || !m[key]?.copy) continue;
            m[key].copy(was[key]);
            if (k) { m[key].r *= k[0]; m[key].g *= k[1]; m[key].b *= k[2]; }
          }
          n++;
        }
      });
      return n;
    },

    /**
     * The fit gizmo on a worn item (the hair): Move, Size or Turn (`mode`: 'translate', 'scale', 'rotate') over its
     * `adjust`. onChange(adjust) on every move of a drag (show it live), onCommit(adjust) when a drag ends, onEnd() when
     * the fit ends (endFit, or the item gone from the model). → false when the item can't be fitted here
     */
    startFit({ item, adjust = {}, mode = 'translate', onChange = () => {}, onCommit = () => {}, onEnd = () => {} }) {
      api.endFit();
      api.endPlace();
      if (!fit.proxy) { fit.proxy = new THREE.Object3D(); fit.proxy.name = 'fit-gizmo-proxy'; }
      Object.assign(fit, { item, adjust: cleanAdjust(adjust), mode, on: { onChange, onCommit, onEnd } });
      stage.add(fit.proxy);
      if (!placeFit(fit.adjust)) { fit.proxy.removeFromParent(); fit.item = null; return false; }
      const tc = new TransformControls(camera, rh.renderer.domElement);
      tc.setSpace('local');
      tc.setMode(mode);
      tc.setSize(0.8);
      tc.attach(fit.proxy);
      tc.addEventListener('dragging-changed', (e) => {
        controls.enabled = !e.value;
        if (e.value) { fit.startSize = adjustValue(fit.adjust, 'size'); placeFit(fit.adjust); return; }
        fit.on.onCommit?.(fit.adjust);
      });
      tc.addEventListener('objectChange', () => {
        if (!tc.dragging) return;
        fit.adjust = readFit();
        placeFit(fit.adjust); // a limit holds the gizmo where it stops
        fit.on.onChange?.(fit.adjust);
      });
      fit.tc = tc;
      // TransformControls is a Controls, not an Object3D (three r169): its gizmo is getHelper()
      rh.scene.add(tc.getHelper());
      return true;
    },
    setFitMode(mode) { fit.mode = mode; fit.tc?.setMode(mode); },
    /** The adjust changed elsewhere (undo, a slider): the gizmo goes where it puts the item. */
    syncFit(adjust) { if (!fit.item || fit.tc?.dragging) return; fit.adjust = cleanAdjust(adjust || {}); resyncFit(); },
    endFit() {
      if (!fit.item) return;
      const onEnd = fit.on.onEnd;
      fit.tc?.detach();
      fit.tc?.getHelper().removeFromParent();
      fit.tc?.dispose();
      fit.tc = null;
      fit.proxy?.removeFromParent();
      fit.item = null;
      fit.on = {};
      controls.enabled = true;
      onEnd?.();
    },
    get fitting() { return fit.item ? { item: fit.item, mode: fit.mode, adjust: fit.adjust } : null; },

    /**
     * The place gizmo on a worn item (clothes/place.js): `mode` 'translate', 'rotate' or 'scale' (Move, Turn, Size on
     * its middle) or 'shape' (the lattice's points: one picked, then moved). `info` is the item's placeInfo; `eachSide`
     * a pair's halves each on their own (its default: on for a pair); `grid` the lattice's points ([3, 3, 3]).
     * onChange(change) on every move of a drag (shown live here), onCommit(change) when a drag ends (the caller writes
     * it), onPick(at) when a lattice point is picked, onEnd() when it ends. → false when the item can't be placed here
     */
    startPlace({ item, info, mode = 'translate', eachSide = undefined, grid = [3, 3, 3], onChange = () => {}, onCommit = () => {}, onPick = () => {}, onEnd = () => {} }) {
      api.endPlace();
      api.endFit();
      Object.assign(place, { item, info, mode, eachSide, grid: [...grid], picked: null, on: { onChange, onCommit, onPick, onEnd } });
      if (!place.proxy) { place.proxy = new THREE.Object3D(); place.proxy.name = 'place-gizmo-proxy'; }
      stage.add(place.proxy);
      if (!holdPlace()) { place.proxy.removeFromParent(); place.item = null; return false; }
      const tc = new TransformControls(camera, rh.renderer.domElement);
      tc.setSpace('local');
      tc.setMode(mode === 'shape' ? 'translate' : mode);
      tc.setSize(0.8);
      tc.addEventListener('dragging-changed', (e) => {
        controls.enabled = !e.value;
        if (e.value) { holdPlace(); return; }
        const change = readPlace();
        place.on.onCommit?.(change);
      });
      tc.addEventListener('objectChange', () => {
        if (!tc.dragging) return;
        const change = readPlace();
        if (change.place?.size != null && place.mode === 'scale') place.proxy.scale.setScalar(1 + (change.place.size - 1) * 4);
        previewPlace(change);
        place.on.onChange?.(change);
      });
      place.tc = tc;
      rh.scene.add(tc.getHelper());
      rh.renderer.domElement.addEventListener('pointerdown', onPlacePointer);
      resyncPlace();
      return true;
    },
    /** Move, Turn, Size or Shape, on the item being placed. */
    setPlaceMode(mode) {
      if (!place.item) return false;
      place.mode = mode;
      place.tc?.setMode(mode === 'shape' ? 'translate' : mode);
      resyncPlace();
      return true;
    },
    /** The item was written (or undone, or the model loaded again): the gizmo goes where it is now. */
    syncPlace({ info = null, eachSide = place.eachSide, grid = place.grid } = {}) {
      if (!place.item || place.tc?.dragging) return;
      if (info) place.info = info;
      place.eachSide = eachSide;
      place.grid = [...grid];
      resyncPlace();
    },
    /** Pick a lattice point (Shape) by [a, b, c]; null picks none. → whether one is picked */
    pickPlacePoint(at) { return place.mode === 'shape' && place.points ? pickPoint(at) : false; },
    /** Show a change on the stage without writing it (null: as it is). */
    previewPlace(change) { if (place.item) previewPlace(change); },
    endPlace() {
      if (!place.item) return;
      const onEnd = place.on.onEnd;
      if (!place.tc?.dragging) previewPlace(null);
      place.tc?.detach();
      place.tc?.getHelper().removeFromParent();
      place.tc?.dispose();
      place.tc = null;
      rh.renderer.domElement.removeEventListener('pointerdown', onPlacePointer);
      clearPoints();
      place.proxy?.removeFromParent();
      place.item = null;
      place.base = [];
      place.on = {};
      controls.enabled = true;
      onEnd?.();
    },
    get placing() { return place.item ? { item: place.item, mode: place.mode, eachSide: place.eachSide ?? !!place.info?.pair, grid: [...place.grid], picked: place.picked } : null; },

    /**
     * Mark points on the character (Float32Array of xyz in model space at rest, as the clearance check gives them; at most
     * 3000), or clear the marks (null). → whether any are shown
     */
    showMarks(points) {
      clearMarks();
      const head = state.vrm?.humanoid?.getRawBoneNode('head');
      if (!points?.length || !head || !state.restHead) return false;
      const n = Math.min(points.length / 3, 3000);
      const mat = new THREE.MeshBasicMaterial({ color: MARK_COLOUR, depthTest: false, depthWrite: false, transparent: true, opacity: 0.9 });
      const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0012, 8, 6), mat, n);
      const m = new THREE.Matrix4();
      for (let i = 0; i < n; i++) mesh.setMatrixAt(i, m.makeTranslation(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.renderOrder = 999;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(state.restHead).invert();
      mesh.name = 'clearance-marks';
      head.add(mesh);
      marks.mesh = mesh;
      return true;
    },
    /** How many marks are mood. */
    get marks() { return marks.mesh?.count || 0; },

    /**
     * The character's thumbnail (VRMX-A §3.3): the bust from the front, as the old studio framed it, with the neutral face
     * and eyes open, without the floor rings, the fit gizmo or marks, cropped square from the middle of the canvas, as a
     * `size`-pixel PNG. Drawn and read in one task, then everything goes back as it was. null when the stage can't draw
     * it now (hidden, lost, nothing loaded, or the build-up still playing).
     */
    async thumbnail({ size = 512 } = {}) {
      if (nap.on && !hidden()) await nap.wake();
      if (unseen()) endReveal();
      if (disposed || rh.lost || hidden() || !state.root || !state.box || state.reveal) return null;
      const em = state.vrm?.expressionManager;
      const was = { pos: camera.position.clone(), target: controls.target.clone(), near: camera.near, far: camera.far, expression: state.expression, blink: em?.getValue('blink') ?? 0 };
      const hide = [rings, fit.tc?.getHelper(), place.tc?.getHelper(), place.points, marks.mesh].filter(Boolean).map((o) => [o, o.visible]);
      try {
        for (const [o] of hide) o.visible = false;
        setExpression('neutral');
        em?.setValue('blink', 0);
        // the character as it is, not the expression state shown: no state face, the eyes' own textures, its own blush
        if (mood.on) {
          em?.setValue(STATE_FACE, 0); em?.setValue(STATE_PARTS, 0);
          liveTextures(false);
          if (mood.blush != null && lastEdits) state.live?.apply(lastEdits, { lift });
        }
        if (unseen()) settle(); else state.vrm?.update(0);
        const c = cameraFor({ box: state.box, head: state.head }, 'bust', 'front', camera.fov);
        camera.position.fromArray(c.position);
        controls.target.fromArray(c.target);
        camera.near = Math.max(c.distance / 200, 0.005);
        camera.far = c.distance * 40;
        camera.lookAt(controls.target);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
        aimLight(controls.target, camera.position.clone().sub(controls.target).normalize());
        drawNow();
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
        if (!blob) return null;
        const img = await createImageBitmap(blob), side = Math.min(img.width, img.height);
        const out = new OffscreenCanvas(size, size), g = out.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        img.close();
        return new Uint8Array(await (await out.convertToBlob({ type: 'image/png' })).arrayBuffer());
      } catch {
        return null;
      } finally {
        for (const [o, v] of hide) o.visible = v;
        setExpression(was.expression);
        em?.setValue('blink', was.blink);
        if (mood.on) {
          em?.setValue(STATE_FACE, mood.weight); em?.setValue(STATE_PARTS, 1);
          liveTextures();
          if (mood.blush != null && lastEdits) state.live?.apply(withBlush(lastEdits), { lift });
        }
        camera.position.copy(was.pos);
        controls.target.copy(was.target);
        camera.near = was.near;
        camera.far = was.far;
        camera.lookAt(was.target);
        camera.updateProjectionMatrix();
        controls.update();
      }
    },

    /**
     * Pictures from several places, for an AI agent: whatever the person looks at, and whether the window is seen or covered. Nothing here waits for a frame, and everything goes back as it was.
     *   views: [{ way: the unit direction to look from, at?: a place in metres, size?: how much of it to show, box?: { min, max }: what to come as near to as it fits, instead of all of her, before?: () => void, such as an expression state to show in this one }]
     *   plain: her body is drawn as a plain mannequin's; each: (canvas, i, across) => void, in the task that drew it; across: how many metres it shows, where she stands
     * @param {{ views: { way: number[], at?: number[], size?: number, box?: { min: number[], max: number[] }, before?: () => void }[], width: number, height: number, plain?: boolean, each: (canvas: HTMLCanvasElement, i: number, across?: number) => void }} o
     */
    async shots({ views, width, height, plain: asPlain = false, each }) {
      await state.ready; await nap.wake();
      if (state.reveal && !unseen()) await Promise.race([state.reveal.finished, new Promise((res) => setTimeout(res, 2500))]);
      if (disposed || rh.lost || !state.root) throw new Error('the stage can’t draw just now');
      endReveal();
      const was = { pos: camera.position.clone(), target: controls.target.clone(), near: camera.near, far: camera.far, up: camera.up.clone(), moved };
      const aside = [rings, fit.tc?.getHelper(), place.tc?.getHelper(), place.points, marks.mesh].filter(Boolean).map((o) => [o, o.visible]), bodies = [];
      try {
        for (const [o] of aside) o.visible = false;
        if (asPlain) state.root.traverse((o) => { if (o.isMesh && [].concat(o.material).some((m) => BODY_SKIN.test(m?.name || ''))) { bodies.push([o, o.material]); o.material = Array.isArray(o.material) ? o.material.map((_, i) => (i ? unseenMaterial() : plainMaterial())) : plainMaterial(); } });
        settle();
        rh.resize(width, height); camera.aspect = width / height; camera.updateProjectionMatrix();
        const up = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), wide = up * camera.aspect, v = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), c = new THREE.Vector3();
        views.forEach(({ way, at, size, before, box = null }, i) => {
          before?.(); asShown(); if (!i) measure(); for (const [o] of aside) o.visible = false;
          const { min, max } = box ?? state.box; z.fromArray(way).normalize();
          if (at) c.fromArray(at); else c.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
          camera.up.set(0, 1, 0); if (Math.abs(z.y) > 0.99) camera.up.set(0, 0, -1);
          camera.position.copy(c).add(z); camera.lookAt(c); camera.updateMatrixWorld(true); camera.matrixWorld.extractBasis(x, y, new THREE.Vector3());
          // `size` across the narrower way, or as near as every corner still fits
          let d = size ? size / 2 / Math.min(up, wide) : 0;
          if (!size) for (let k = 0; k < 8; k++) { v.set(k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]).sub(c); d = Math.max(d, v.dot(z) + Math.max(Math.abs(v.dot(x)) / wide, Math.abs(v.dot(y)) / up) * 1.05); }
          camera.position.copy(c).addScaledVector(z, d); controls.target.copy(c); camera.near = Math.max(d / 200, 0.005); camera.far = d * 40; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
          aimLight(c, z);
          drawNow();
          each(canvas, i, 2 * d * Math.min(up, wide)); // and how much it shows across, where she stands
        });
      } finally {
        for (const [o, m] of bodies) o.material = m;
        for (const [o, shows] of aside) o.visible = shows;
        camera.up.copy(was.up); camera.position.copy(was.pos); controls.target.copy(was.target); camera.near = was.near; camera.far = was.far;
        moved = true; resize(); moved = was.moved; // sized as it was, and not framed anew
        camera.lookAt(was.target); camera.updateProjectionMatrix(); controls.update();
      }
    },

    /** Where a part of what is shown is, as posed: 'head', 'hands', 'feet', or the closet items' ids. → { at: its middle, size: how far it reaches at most }, or null */
    whereIs(what) {
      if (!state.root) return null;
      asShown(); state.root.updateMatrixWorld(true);
      const box = new THREE.Box3(), bone = (n) => state.vrm?.humanoid?.getRawBoneNode(n)?.getWorldPosition(new THREE.Vector3());
      const around = (names, r) => { for (const n of names) { const p = bone(n); if (p) box.expandByPoint(p.clone().addScalar(r)).expandByPoint(p.clone().addScalar(-r)); } };
      if (what === 'head') { const p = bone('head'); if (p) box.set(p.clone().add(new THREE.Vector3(-0.1, -0.02, -0.1)), p.clone().add(new THREE.Vector3(0.1, 0.2, 0.12))); }
      else if (what === 'hands') around(['leftHand', 'rightHand', 'leftMiddleProximal', 'rightMiddleProximal'], 0.08);
      else if (what === 'feet') around(['leftFoot', 'rightFoot', 'leftToes', 'rightToes'], 0.08);
      else state.root.traverse((o) => { if (o.isMesh && what.includes((o.userData.vrmxaFit ?? o.parent?.userData.vrmxaFit)?.item)) { if (o.isSkinnedMesh) o.computeBoundingBox(); box.expandByObject(o); } });
      if (box.isEmpty()) return null;
      return { at: box.getCenter(new THREE.Vector3()).toArray(), size: Math.max(...box.getSize(new THREE.Vector3()).toArray()) };
    },

    /**
     * A picture of only `objects` (meshes on this stage, such as a garment the Item Designer draws), the rest of the
     * scene hidden for it: framed on their bounds as posed, seen from the front ('back', 'left' or 'right': the
     * character's), looking down by `pitch` degrees (a hat's brim, shoes), lit from the camera, cropped square on a clear background, as a `size`-pixel PNG. A stage not on
     * screen draws it on a square canvas of twice the size. Everything goes back as it was. null when there is nothing
     * to picture or the stage can't draw now (lost, or the build-up playing).
     */
    async pictureOf(objects, { size = 256, margin = 1.15, from = 'front', pitch = 0 } = {}) {
      const list = (objects || []).filter(Boolean);
      if (nap.on) await nap.wake();
      if (disposed || rh.lost || !list.length || state.reveal) return null;
      const keep = new Set();
      for (const o of list) o.traverse((x) => keep.add(x));
      const hide = [];
      rh.scene.traverse((o) => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.visible && !keep.has(o)) { hide.push(o); o.visible = false; } });
      const was = { pos: camera.position.clone(), target: controls.target.clone(), near: camera.near, far: camera.far, aspect: camera.aspect };
      const offScreen = hidden();
      const sizeWas = rh.renderer.getSize?.(new THREE.Vector2());
      try {
        rh.scene.updateMatrixWorld(true);
        const box = new THREE.Box3();
        for (const o of list) o.traverse((x) => {
          if (!x.isMesh || !x.visible) return;
          if (x.isSkinnedMesh) x.computeBoundingBox(); // as posed, not the bind pose's bounds
          box.expandByObject(x);
        });
        if (box.isEmpty()) return null;
        const c = box.getCenter(new THREE.Vector3()), dim = box.getSize(new THREE.Vector3());
        let w = host.clientWidth, h = host.clientHeight;
        if (offScreen) { w = h = size * 2; rh.resize(w, h); }
        camera.aspect = w / h;
        const half = w >= h ? THREE.MathUtils.degToRad(camera.fov) / 2 : Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
        const sideOn = from === 'left' || from === 'right', across = sideOn ? dim.z : dim.x, deep = sideOn ? dim.x : dim.z;
        if (!(Math.max(across, dim.y) > 0) || !Number.isFinite(across + dim.y)) return null;
        // looking down, the frame takes in the depth too
        const p = THREE.MathUtils.degToRad(Math.max(0, Math.min(80, pitch)));
        const tall = dim.y * Math.cos(p) + deep * Math.sin(p);
        const d = (Math.max(across, tall) / 2) * margin / Math.tan(half) + deep / 2;
        const flat = d * Math.cos(p), up = d * Math.sin(p);
        controls.target.copy(c);
        if (from === 'back') camera.position.set(c.x, c.y + up, c.z - flat);
        else if (sideOn) camera.position.set(c.x + (from === 'left' ? flat : -flat), c.y + up, c.z);
        else camera.position.set(c.x, c.y + up, c.z + flat);
        camera.near = Math.max(d / 200, 0.005); camera.far = d * 40;
        camera.up.set(0, 1, 0); camera.lookAt(c); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
        aimLight(c, camera.position.clone().sub(c).normalize());
        drawNow();
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
        if (!blob) return null;
        const img = await createImageBitmap(blob), side = Math.min(img.width, img.height);
        const out = new OffscreenCanvas(size, size), g = out.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        img.close();
        return new Uint8Array(await (await out.convertToBlob({ type: 'image/png' })).arrayBuffer());
      } catch {
        return null;
      } finally {
        for (const o of hide) o.visible = true;
        camera.position.copy(was.pos); controls.target.copy(was.target); camera.near = was.near; camera.far = was.far;
        camera.aspect = was.aspect; camera.lookAt(was.target); camera.updateProjectionMatrix(); controls.update();
        if (offScreen && sizeWas) rh.resize(Math.max(1, sizeWas.x), Math.max(1, sizeWas.y)); // and sized again when shown
        else resize();
      }
    },

    /** The fine-tuning of the worn hair and pinned items ({ itemId: adjust }, VRMX-A §7.5), live. Never reloads. */
    applyFitting(adjusts) {
      if (!state.live) return false;
      state.live.fit(adjusts || {});
      refreshSkins();
      return true;
    },

    /** How far worn shoes raise the figure, metres. */
    get lift() { return lift; },
    /** Raise the figure by worn shoes (metres), with the edits applied again. Never reloads it. */
    setLift(v) {
      lift = Number.isFinite(v) && v > 0 ? v : 0;
      if (state.live && lastEdits) { state.live.apply(withBlush(lastEdits), { lift }); refreshSkins(); }
    },
    /**
     * Spec-fit's result for the model shown (vrmx-core fitWorn's `accessors`): each Spec-fitted garment takes the
     * shape fitted to this body. null puts the merged shape back. Never reloads it.
     */
    specFit(accessors = null) {
      if (!state.live) return false;
      state.live.specFit(accessors || null);
      refreshSkins();
      return true;
    },

    /** Apply a character's edits (readEdits(doc).edits) to the model mood. Never reloads it. */
    applyEdits(edits) {
      if (edits) lastEdits = edits;
      if (!state.live || !edits) return false;
      state.live.apply(withBlush(edits), { lift });
      refreshSkins();
      remeasureSoon(edits);
      return true;
    },

    /**
     * Put finished textures on the model's materials, by material name (the eyes' default state, VRMX-A §6.1): each
     * replaces the picture its material's base colour uses, and the shade's where it is the same picture. An empty
     * set puts Spec's own back. Never reloads the model.
     */
    showTextures(pictures = {}) {
      shownTextures = pictures || {};
      if (!state.live) return false;
      liveTextures();
      refreshSkins();
      return true;
    },

    /**
     * Show an expression state (VRMX-A §6.4), or none (null): `binds` its face (VRM morph binds on the model shown:
     * src/states/show.js stateShow) at `weight`, `parts` the eye and mouth states' shapes at 1, `pictures` and `hide`
     * its eye state's textures by material name over the eyes' own, `blush` its strength (null: the character's).
     * Only the shown model's look changes; never reloads, and nothing goes into the file.
     */
    showState(s = null) {
      const blushWas = mood.blush;
      if (!s) Object.assign(mood, { on: false, binds: [], parts: [], weight: 0, pictures: {}, hide: [], blush: null });
      else Object.assign(mood, { on: true, binds: s.binds || [], parts: s.parts || [], weight: Math.max(0, Math.min(1, s.weight ?? 0)), pictures: s.pictures || {}, hide: s.hide || [], blush: Number.isFinite(s.blush) ? s.blush : null });
      applyStateFace();
      liveTextures();
      if (mood.blush !== blushWas && state.live && lastEdits) state.live.apply(withBlush(lastEdits), { lift });
      state.vrm?.update(0);
      refreshSkins();
      return mood.on;
    },
    /** The glTF JSON of the model shown (for a state's binds), or null. */
    get json() { return state.json; },
    /** The expression state shown: { weight, binds, parts, blush } or null. */
    get shownState() { return mood.on ? { weight: mood.weight, binds: mood.binds.length, parts: mood.parts.length, blush: mood.blush, pictures: Object.keys(mood.pictures), hide: [...mood.hide] } : null; },

    /**
     * The appear animation again on the model shown (the options row's Appear). `autoplay: false` gives the handle
     * paused, for a session to `seek(t)` it; it is compiled before it is handed back either way.
     */
    async appear({ autoplay = true, ...o } = {}) {
      if (!state.root || (autoplay && unseen())) return null;
      state.reveal?.cancel();
      const r = reveal(state.root, { kind: 'model', autoplay: false, ...o });
      state.reveal = r;
      await compileAll(COMPILE_WAIT_MS);
      if (state.reveal !== r) return r;
      if (autoplay) r.play();
      r.finished.then(() => { if (state.reveal === r) state.reveal = null; });
      return r;
    },

    /** 'front' (the full figure), 'side' or 'face' (head and shoulders, close). Puts the camera back for it. */
    setView(view = 'front') {
      state.view = VIEWS.includes(view) ? view : 'front';
      state.close = null;
      frame();
      return state.view;
    },
    /** One part of what is shown, whole and near ({ box: { min, max } in metres, side: 'front', 'back' or 'side' }), until a view is chosen; null: the view again. */
    lookClose(close = null) {
      state.close = close;
      frame();
    },
    /** Put the camera back to the view's own placement. */
    reframe: () => frame(),

    /** Show one of the character's expressions at full weight ('neutral' clears them). */
    setExpression,
    /** Blink once. */
    blink() { if (!state.vrm?.expressionManager) return false; blinking.t = 0; return true; },

    dispose() {
      api.endFit();
      api.endPlace();
      clearTimeout(remeasureTimer);
      disposed = true;
      document.removeEventListener('visibilitychange', onCovered);
      plain?.dispose();
      endLoop(); still.dispose();
      timer.dispose();
      ro.disconnect();
      controls.removeEventListener('start', onStart);
      controls.dispose();
      rh.onLost = null;
      canvas.remove();
      // a compile still in flight makes pipelines from these materials on this renderer: the GPU side goes after it
      const old = rh;
      const gone = () => {
        removeModel();
        for (const c of rings.children) c.geometry.dispose();
        ringMaterial.dispose();
        old.dispose();
        if (old.renderer.isWebGLRenderer) old.renderer.forceContextLoss();
      };
      if (compiling) compiling.finally(gone); else gone();
    },
  };
  return api;
}

/** Resolves when the canvas has its WebGL context back (the browser restores a lost one), or rejects after `ms`. */
function contextRestored(canvas, ms) {
  const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
  if (gl && !gl.isContextLost()) return Promise.resolve();
  return new Promise((ok, fail) => {
    const done = () => { clearTimeout(t); canvas.removeEventListener('webglcontextrestored', done); ok(); };
    const t = setTimeout(() => { canvas.removeEventListener('webglcontextrestored', done); fail(new Error('the WebGL context was not restored')); }, ms);
    canvas.addEventListener('webglcontextrestored', done);
  });
}

export { revealDuration };
