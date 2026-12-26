// The 3D stage, on the VRMXG engine's render host as 1.0's was (the studio's stage/engine.js), so a hair is seen in the
// light and materials of the apps it will be used in: WebGPU where the page has it, else WebGL (`?renderer=webgpu|webgl|
// auto`); on WebGPU characters load with the engine's MToonNodeMaterial (host.mtoonMaterial). The world is a
// SceneTree that never steps: an Environment (transparent background, the engine's room environment and ambient,
// Neutral tone mapping) and a DirectionalLight, the key light, aimed from the camera each frame, or held in one direction
// as a scene's sun is (setPreviewLight, B25). The model, the guides and the gizmo hang under the tree's `stage` node. It
// gives the viewport the calls it used:
//   createStage(host) → { renderer, scene, camera, controls, model, backend, load(bytes), setFraming(name),
//                         pointOnHead(x, y, { lift, plane }), setOrbit(on), setHandles(opts), picture(o), view(side),
//                         addGuide(obj), removeGuide(obj), useClayHead(), setShift(px), bodyHits(a, b),
//                         bodyFacing(p, dir, lift), setPreviewLight(dir), dispose() }
// Points from pointOnHead are in the head bone's space, in metres: the space the hair document is stored in.
//
// Without a VRM (Spec missing), useClayHead() puts a plain clay head on the stage with a head bone where Spec's is
// (0, 1.3716, -0.0247), so drawing works and a generated hair made for Spec still lines up.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, MToonMaterialLoaderPlugin, VRMSpringBoneLoaderPlugin, VRMSpringBoneColliderHelper, VRMUtils } from '@vrmxg/three-vrm';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { exactPictures } from '@vrmxg/pictures';
import { createStill } from '@/stage/still.js';
import { ownFrames, pace } from '@/stage/pace.js';
import { createNap } from '@/stage/nap.js';
import { RenderHost, warmUpWebGPU } from '@vrmxg/render';
import { SceneTree } from '@vrmxg/core';
import { m0Registry } from '@vrmxg/registry/m0';
import { cameraFor, keyLightOffset } from '@/stage/framing.js';
import { hasGPU } from '@/stage/webgl.js';
import { RELAXED_ARMS } from '../core/colliders.js';
import { isRaised, liveStiffness } from '../core/bones.js';
import { patchesOf } from './patches.js';

export const STAGE_FOV = 24;
// how the head sits in the viewport: the head, neck and shoulders, as a sculpting bust is shown
export const FRAMINGS = {
  hair: { anchor: 'head', worldHeight: 0.46, offset: 0.02, height: 0.7, bottom: 0.14 },
  close: { anchor: 'head', worldHeight: 0.3, offset: 0.08, height: 0.8, bottom: 0.12 },
  bust: { anchor: 'head', worldHeight: 0.62, offset: -0.03, height: 0.92, bottom: 0 },
  body: { anchor: 'box', worldHeight: 1.06, offset: 0, height: 0.86, bottom: 0.07 },
};
export const SPEC_HEAD_BONE = [0, 1.3716, -0.0247];
const RELAXED = RELAXED_ARMS; // the arms hanging relaxed (core/colliders.js: the item's hit radii allow for it)

// The stage's world in the engine's scene format: the studio's (the sample scenes' look on a transparent background)
export const STAGE_ENVIRONMENT = Object.freeze({ background: 'transparent', environment: 'room', environmentIntensity: 0.35, ambientIntensity: 0.5, toneMapping: 'neutral', exposure: 1 });
export const KEY_LIGHT = Object.freeze({ intensity: 2.4, castShadow: false, shadowPreset: 'high', shadowExtent: 1.5 });
const STAGE_DOC = {
  format: 'vrmxs', version: 1, id: 'vrmxa-hair-editor-stage', assets: [], connections: [],
  nodes: [
    { id: 'root', type: 'Node3D' },
    { id: 'env', type: 'Environment', parent: 'root', props: { ...STAGE_ENVIRONMENT } },
    { id: 'key', type: 'DirectionalLight', parent: 'root', props: { ...KEY_LIGHT } },
    { id: 'stage', type: 'Node3D', parent: 'root' },
  ],
};

/** The renderer asked for in the address (`?renderer=webgpu|webgl`), else 'auto'. */
export function rendererChoice(value = new URLSearchParams(globalThis.location?.search || '').get('renderer')) {
  return value === 'webgpu' || value === 'webgl' ? value : 'auto';
}

/** Whether this browser can draw the stage at all (WebGPU or WebGL). */
export const hasWebGL = hasGPU;

export async function createStage(host, { onFrame, renderer: choice = rendererChoice(), onLost } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'stage-gl';
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  host.appendChild(canvas);

  let rh = await RenderHost.create({ canvas, backend: choice });
  const tree = new SceneTree({ registry: m0Registry() }).instantiate(structuredClone(STAGE_DOC));
  const keyNode = tree.find('key'), envNode = tree.find('env');
  const stage = tree.find('stage').object3d;
  const camera = new THREE.PerspectiveCamera(STAGE_FOV, 1, 0.01, 50);
  camera.position.set(0, 1.45, 1.6);
  function adopt(h) {
    rh = h;
    rh.interpolate = false; // nothing steps: the tree is drawn as it is
    rh.camera = camera;
    rh.renderer.setClearColor?.(0x000000, 0);
    ownFrames(rh.renderer);
    if (rh.tree !== tree) rh.attach(tree);
    rh.onLost = (lost) => onLost?.(`The GPU was lost (${lost?.message || lost?.reason || 'no reason given'}). Reload the page to draw again.`);
  }
  adopt(rh);
  // the page's first renderer, which the engine keeps, has nothing to tick for either
  if (rh.renderer.isWebGPURenderer) ownFrames((await warmUpWebGPU()).renderer);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.screenSpacePanning = true;
  controls.minDistance = 0.15;
  controls.maxDistance = 6;
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };

  const guides = new THREE.Group();
  guides.name = 'guides';
  stage.add(guides);

  const state = { root: null, vrm: null, headBone: null, framing: 'hair', handles: null, proxy: null, disposed: false, clay: false, look: 'clay', itemLook: null, lookHidden: false };
  // the head's look: 'clay' (one matte grey, as a sculpting bust is shown) or 'textured' (its own materials)
  const clayMats = new WeakMap();
  const CLAY = new THREE.MeshStandardMaterial({ color: 0x9a999f, roughness: 0.9, metalness: 0 });
  const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });
  // The body as it stands, for bodyHits and bodyFacing (B1): a plain copy of each of its meshes with the skinning baked
  // in, so rays see the arms where the stage shows them (relaxed, not the bind pose) and don't skin every vertex again per
  // ray. Made again when the head or its pose changes. See-through parts (lashes, brows, eye highlights) are left out.
  let bodyCache = null;
  function bodySnapshot() {
    if (!state.root || !state.headBone) return null;
    state.root.updateWorldMatrix(true, true);
    const meshes = [];
    state.root.traverse((o) => { if (o.isMesh && !o.userData.overlay) meshes.push(o); });
    // keyed on every bone's whole world matrix (a turn moves no bone's origin), each skeleton once
    const skeletons = new Set(meshes.filter((o) => o.isSkinnedMesh).map((o) => o.skeleton));
    const key = [state.root.uuid, ...[...skeletons].flatMap((sk) => sk.bones.flatMap((b) => b.matrixWorld.elements.map((e) => e.toFixed(4)))), ...meshes.filter((o) => !o.isSkinnedMesh).flatMap((o) => o.matrixWorld.elements.map((e) => e.toFixed(4)))].join(',');
    if (bodyCache?.key === key) return bodyCache.list;
    // getVertexPosition skins with the bone matrices of the last frame drawn: brought up to the bones as they stand, so a
    // copy made just after Try on stops (before a frame) isn't of the sway
    for (const sk of skeletons) sk.update();
    bodyCache?.list.forEach((m) => m.geometry.dispose());
    const side = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const list = [];
    const v = new THREE.Vector3();
    for (const o of meshes) {
      const mats = Array.isArray(o.userData.lookOriginal || o.material) ? (o.userData.lookOriginal || o.material) : [o.userData.lookOriginal || o.material];
      if (mats.every((m) => m && m.transparent)) continue; // see-through parts (Spec's skin is cut-out, alphaTest 0.5: kept)
      const src = o.geometry, n = src.attributes.position.count;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { o.getVertexPosition(i, v); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const index = 'fullIndex' in o.userData ? o.userData.fullIndex : src.index;
      if (index) g.setIndex(index);
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, side);
      m.matrixAutoUpdate = false;
      m.matrixWorld.copy(o.matrixWorld);
      list.push(m);
    }
    bodyCache = { key, list };
    return list;
  }

  function clayOf(m) {
    if (Array.isArray(m)) return m.map(clayOf);
    if (!m) return m;
    if (m.isOutline) return HIDDEN; // MToon's outline pass
    if (!m.transparent) return CLAY; // opaque and cut-out (skin, eye whites) alike: one clay
    if (!clayMats.has(m)) clayMats.set(m, new THREE.MeshStandardMaterial({ color: 0x9a999f, roughness: 0.9, metalness: 0, map: m.map || null, transparent: !!m.transparent, alphaTest: m.alphaTest || 0, depthWrite: m.depthWrite, side: m.side }));
    return clayMats.get(m);
  }
  // 'bust': the clay look with the body trimmed off below the neck (its triangles left out of the index, the same on
  // WebGL and WebGPU) standing on a small base, as a sculpting bust; the full body comes back with 'clay' or 'textured'
  // (to draw long hair onto the shoulders and back, PRD H2-2)
  const BUST_CUT = 0.068; // metres below the head bone: under the jaw, above where the shoulders slope away
  let plinth = null;
  function bustIndex(o, cutY) {
    const g = o.geometry, pos = g.attributes.position;
    const full = g.index ? g.index.array : null;
    const n = full ? full.length : pos.count;
    const keep = [], v = new THREE.Vector3();
    const ys = new Float32Array(pos.count);
    o.updateWorldMatrix(true, false);
    for (let i = 0; i < pos.count; i++) { o.getVertexPosition(i, v); ys[i] = v.applyMatrix4(o.matrixWorld).y; }
    for (let t = 0; t < n; t += 3) {
      const a = full ? full[t] : t, b = full ? full[t + 1] : t + 1, c = full ? full[t + 2] : t + 2;
      if (Math.min(ys[a], ys[b], ys[c]) > cutY) keep.push(a, b, c); // wholly above the cut: no flaps past the base
    }
    return new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1);
  }
  function applyLook() {
    if (!state.root || state.clay) { if (plinth) plinth.visible = false; return; }
    const bust = state.look === 'bust';
    const cutY = state.headBone ? new THREE.Vector3().setFromMatrixPosition(state.headBone.matrixWorld).y - BUST_CUT : -Infinity;
    state.root.traverse((o) => {
      if (!o.isMesh || o.userData.overlay) return;
      if (!o.userData.lookOriginal) o.userData.lookOriginal = o.material;
      o.material = state.look === 'textured' ? o.userData.lookOriginal : clayOf(o.userData.lookOriginal);
      if (!('fullIndex' in o.userData)) o.userData.fullIndex = o.geometry.index;
      if (bust) { o.userData.bustIndex ||= bustIndex(o, cutY); o.geometry.setIndex(o.userData.bustIndex); }
      else if (o.geometry.index !== o.userData.fullIndex) o.geometry.setIndex(o.userData.fullIndex);
    });
    if (!plinth) plinth = bustBase();
    if (bust && state.headBone) {
      state.headBone.updateWorldMatrix(true, false);
      plinth.position.setFromMatrixPosition(state.headBone.matrixWorld);
      stage.add(plinth);
    }
    plinth.visible = bust;
  }
  const timer = new THREE.Timer();
  timer.connect(document);
  let frames = 0, fps = 60, fpsT = 0, fpsN = 0;

  // shift: CSS px the picture moves left, so the head sits in the middle of the space between the side panels
  let shift = 0;
  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    rh.resize(w, h);
    camera.aspect = w / h;
    if (shift) camera.setViewOffset(w, h, shift, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // the key light stands at the target, its +Z towards the light (it shines along -Z): offset from the camera's direction,
  // so what faces the view is lit, or held in one world direction (`fixedLight`, B25), so the shade falls where a scene's
  // sun puts it whichever way the view turns. World, not the head's: a scene's sun doesn't sway with the hair.
  const Z = new THREE.Vector3(0, 0, 1), toCam = new THREE.Vector3();
  let fixedLight = null;
  function aimLight(follow = !fixedLight) {
    let off = fixedLight;
    if (follow) { toCam.copy(camera.position).sub(controls.target).normalize(); off = keyLightOffset([toCam.x, toCam.y, toCam.z]); }
    const o = keyNode.object3d;
    o.position.copy(controls.target);
    o.quaternion.setFromUnitVectors(Z, new THREE.Vector3(off[0], off[1], off[2]).normalize());
    o.updateMatrixWorld(true);
  }

  // Try on's motion and scratch matrix: made before the first frame draws (loop() runs once at once)
  const motion = { kind: 'still', t: 0, mixer: null, action: null, cache: new Map() };
  // Try on's head moved by hand (B8): a shake (a quick turn side to side, dying away) and a turn held by dragging, eased
  // back when let go; both on top of the motion, as head and neck turns
  const handHead = { shake: -1, yaw: 0, pitch: 0, held: false };
  // each turned bone's pose before the turn, and after it: put back before the next frame's motion, unless something
  // wrote the bone since, so a clip that leaves the head or neck alone (Idle) doesn't pile the turns up
  const handTurned = new Map();
  const SHAKE_TIME = 1.6;
  const _q = new THREE.Quaternion(), _e = new THREE.Euler();
  const _m = new THREE.Matrix4();
  // drawn when something is different from the last picture, and not otherwise (still.js)
  const still = createStill({ scene: () => rh.scene, camera: () => camera, renderer: () => rh.renderer, element: host, look: (w) => { w.which(keyNode.props); w.which(envNode.props); } });
  let away = false;
  // hidden for long, it lets go of its graphics, and nothing else (nap.js); looked at again, or asked for a picture, it makes them anew
  const nap = createNap({
    host: () => rh, make: (o) => RenderHost.create(o),
    set: (h) => { if (h.naps) rh = h; else adopt(h); },
    may: () => (state.disposed ? 'it is closing' : host.clientWidth && !document.hidden ? 'somebody looks at it' : ''),
    async back() { resize(); await rh.warmUp(rh.scene, { camera, draw: false }).catch((e) => console.info('[stage] compile:', e?.message ?? e)); still.touch(); },
    failed: (e) => onLost?.(`The stage couldn't draw again (${e?.message ?? e}). Reload the page to draw again.`),
  });
  function loop(now) {
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.05);
    // nothing drawn while its host is hidden (another module of the shell in front): the GPU is that module's
    if (rh.lost || host.clientWidth === 0) { away = true; return false; }
    if (nap.on) { if (!document.hidden) nap.wake().catch(() => {}); return false; }
    if (away) { away = false; still.touch(); }
    controls.update();
    aimLight();
    unturnHandHead();
    stepMotion(dt);
    stepHandHead(dt);
    state.vrm?.update?.(dt);
    stepTryOn(dt);
    placeLook();
    onFrame?.(dt);
    const why = still.needs();
    if (!why) return false;
    rh.renderer.updateFrame?.();
    rh.render(1, false);
    still.drew();
    frames++;
    // the rate while something moves; a stage that stands still has none, and keeps the last
    if (why === 2 && !pace.rests) { fpsT += dt; fpsN++; }
    if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; }
    return why === 2;
  }
  loop(performance.now());
  const endLoop = pace.each(loop);

  function modelBox() {
    const box = new THREE.Box3();
    if (state.root) box.setFromObject(state.root);
    if (box.isEmpty()) box.set(new THREE.Vector3(-0.2, 1.2, -0.2), new THREE.Vector3(0.2, 1.6, 0.2));
    return box;
  }
  function headPos() {
    if (!state.headBone) return null;
    state.headBone.updateWorldMatrix(true, false);
    return new THREE.Vector3().setFromMatrixPosition(state.headBone.matrixWorld).toArray();
  }
  function frame(side = 'front') {
    const box = modelBox();
    const f = FRAMINGS[state.framing] || FRAMINGS.hair;
    const c = cameraFor({ box: { min: box.min.toArray(), max: box.max.toArray() }, head: headPos() }, f, side === 'left' ? 'side' : side, STAGE_FOV);
    controls.target.set(...c.target);
    const d = c.distance;
    const dirs = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0], top: [0, 1, 0.0001], bottom: [0, -1, 0.0001] };
    const v = dirs[side] || dirs.front;
    camera.position.set(c.target[0] + v[0] * d, c.target[1] + v[1] * d, c.target[2] + v[2] * d);
    camera.near = Math.max(d / 200, 0.005);
    camera.far = d * 40;
    camera.up.set(0, 1, 0);
    camera.lookAt(...c.target);
    camera.updateProjectionMatrix();
    controls.update();
  }

  // ---- Try on: the hair item (hair-locks' GLB, with its VRMC_springBone chains) worn on the head: its head node follows
  // the head bone each frame and its springs are stepped after the body has moved. Motion: a sway of the head and neck,
  // or a clip (.vrma) on the body's humanoid, so the springs swing.
  function stillPose() {
    const h = state.vrm?.humanoid;
    if (h) { h.resetNormalizedPose(); for (const [bone, z] of RELAXED) { const n = h.getNormalizedBoneNode(bone); if (n) n.rotation.z = z; } }
    else if (state.headBone && state.clay) state.headBone.rotation.set(0, 0, 0);
  }
  function stopMotion() {
    if (motion.mixer) { motion.mixer.stopAllAction(); if (state.vrm) motion.mixer.uncacheRoot(state.vrm.scene); }
    motion.mixer = null; motion.action = null; motion.kind = 'still';
    stillPose();
  }
  function stepMotion(dt) {
    if (motion.mixer) { motion.mixer.update(dt); return; }
    if (motion.kind !== 'sway') return;
    motion.t += dt;
    const t = motion.t, yaw = 0.55 * Math.sin(t * 2.1), roll = 0.16 * Math.sin(t * 3.3), nod = 0.12 * Math.sin(t * 2.7);
    const h = state.vrm?.humanoid;
    if (h) {
      const head = h.getNormalizedBoneNode('head'), neck = h.getNormalizedBoneNode('neck'), chest = h.getNormalizedBoneNode('upperChest') || h.getNormalizedBoneNode('chest');
      head?.rotation.set(nod, yaw * 0.6, roll);
      neck?.rotation.set(nod * 0.5, yaw * 0.4, roll * 0.5);
      chest?.rotation.set(0, yaw * 0.25, 0);
    } else if (state.headBone && state.clay) state.headBone.rotation.set(nod, yaw, roll);
  }
  function stepHandHead(dt) {
    if (!state.tryOn) return;
    let yaw = handHead.yaw, pitch = handHead.pitch;
    if (!handHead.held && (yaw || pitch)) { const k = Math.exp(-dt * 6); handHead.yaw = Math.abs(yaw * k) < 1e-4 ? 0 : yaw * k; handHead.pitch = Math.abs(pitch * k) < 1e-4 ? 0 : pitch * k; }
    if (handHead.shake >= 0) {
      const t = (handHead.shake += dt);
      if (t > SHAKE_TIME) handHead.shake = -1;
      else yaw += 0.5 * Math.sin(2 * Math.PI * 2.5 * t) * Math.exp(-2.2 * t);
    }
    if (!yaw && !pitch) return;
    const h = state.vrm?.humanoid;
    const turn = (node, share) => {
      if (!node) return;
      const base = node.quaternion.clone();
      node.quaternion.multiply(_q.setFromEuler(_e.set(pitch * share, yaw * share, 0)));
      handTurned.set(node, { base, turned: node.quaternion.clone() });
    };
    if (h) { turn(h.getNormalizedBoneNode('head'), 0.6); turn(h.getNormalizedBoneNode('neck'), 0.4); }
    else if (state.headBone && state.clay) turn(state.headBone, 1);
  }
  function unturnHandHead() {
    for (const [node, { base, turned }] of handTurned) if (node.quaternion.equals(turned)) node.quaternion.copy(base);
    handTurned.clear();
  }
  function clearHandHead() { unturnHandHead(); handHead.shake = -1; handHead.yaw = 0; handHead.pitch = 0; handHead.held = false; }

  function stepTryOn(dt) {
    const w = state.tryOn;
    if (!w || !state.headBone) return;
    state.headBone.updateWorldMatrix(true, false);
    w.root.updateWorldMatrix(true, false);
    // the head node and the collider bones follow the body's bones (each kept at its rest place against its bone)
    for (const f of w.follow) {
      f.bone.updateWorldMatrix(true, false);
      _m.multiplyMatrices(f.bone.matrixWorld, f.offset);
      _m.premultiply(new THREE.Matrix4().copy(f.node.parent.matrixWorld).invert());
      _m.decompose(f.node.position, f.node.quaternion, f.node.scale);
      f.node.updateMatrixWorld(true);
    }
    w.manager?.update(dt);
  }
  // A hair item (GLB bytes) on the stage, its MToon as the engine loads it, with its springs or without; the head node
  // and where it sits against the head bone (they coincide for hair made on this head). → { root, manager, headNode, offset }
  async function loadItem(bytes, { springs = true, name = 'hair-item' } = {}) {
    const loader = new GLTFLoader();
    loader.register(exactPictures);
    const mt = rh.mtoonMaterial;
    loader.register((parser) => new MToonMaterialLoaderPlugin(parser, mt ? { materialType: mt } : undefined));
    if (springs) loader.register((parser) => new VRMSpringBoneLoaderPlugin(parser));
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const gltf = await loader.parseAsync(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength), '');
    const root = gltf.scene;
    root.name = name;
    root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    stage.add(root);
    root.updateMatrixWorld(true);
    const manager = gltf.userData.vrmSpringBoneManager || null;
    // the hair's head node: the top of its chains (the file's root node that isn't the mesh)
    const joint = manager ? [...manager.joints][0]?.bone : null;
    let headNode = joint || root.children.find((o) => !o.isMesh);
    while (headNode && headNode.parent && headNode.parent !== root) headNode = headNode.parent;
    if (!headNode || !state.headBone) { root.removeFromParent(); VRMUtils.deepDispose(root); throw new Error('the hair item has no head node'); }
    // where it sits against the head bone at rest
    state.headBone.updateWorldMatrix(true, false);
    const offset = new THREE.Matrix4().copy(state.headBone.matrixWorld).invert().multiply(headNode.matrixWorld);
    return { root, manager, headNode, offset };
  }
  // The item's look in Mesh mode (gap plan B21): the item itself, still, riding the head bone; hidden while something is
  // tried on or the item's picture is taken. Marked overlay, so nothing that looks for the head finds it.
  function placeLook() {
    const w = state.itemLook;
    if (!w) return;
    w.root.visible = !state.tryOn && !state.lookHidden;
    if (!w.root.visible || !state.headBone) return;
    state.headBone.updateWorldMatrix(true, false);
    w.root.updateWorldMatrix(true, false);
    _m.multiplyMatrices(state.headBone.matrixWorld, w.offset);
    _m.premultiply(new THREE.Matrix4().copy(w.headNode.parent.matrixWorld).invert());
    _m.decompose(w.headNode.position, w.headNode.quaternion, w.headNode.scale);
    w.headNode.updateMatrixWorld(true);
  }
  function endLook() {
    const w = state.itemLook;
    if (!w) return;
    state.itemLook = null;
    w.root.removeFromParent();
    VRMUtils.deepDispose(w.root);
  }
  function endTryOn() {
    const w = state.tryOn;
    if (!w) return;
    state.tryOn = null;
    w.root.removeFromParent();
    for (const h of w.helpers || []) { h.removeFromParent(); h.dispose?.(); }
    VRMUtils.deepDispose(w.root);
  }
  async function clipOf(name) {
    if (motion.cache.has(name)) return motion.cache.get(name);
    const res = await fetch(`/models/clips/${name}.vrma`);
    if (!res.ok) throw new Error(`the ${name} clip isn't in this build`);
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
    const gltf = await loader.parseAsync(await res.arrayBuffer(), '');
    const anim = gltf.userData.vrmAnimations?.[0];
    if (!anim) throw new Error(`${name}.vrma is not a VRM animation`);
    motion.cache.set(name, anim);
    return anim;
  }

  function clearModel() {
    endTryOn();
    endLook(); // placed against the head going away
    stopMotion();
    if (!state.root) return;
    state.root.traverse((o) => {
      if (o.userData.lookOriginal) o.material = o.userData.lookOriginal; // its own, to dispose
      if ('fullIndex' in o.userData && o.geometry.index !== o.userData.fullIndex) { o.userData.bustIndex = null; o.geometry.setIndex(o.userData.fullIndex); }
    });
    if (plinth) plinth.visible = false;
    state.root.removeFromParent();
    VRMUtils.deepDispose(state.root);
    state.root = null; state.vrm = null; state.headBone = null; state.clay = false;
  }

  // the picture as everything is now, to be read from the canvas in the same task, whether a frame comes or not
  function drawNow() {
    if (rh.backend !== 'webgl') canvas.width = canvas.width; // eslint-disable-line no-self-assign -- else WebGPU hands out the first picture of the task until it ends
    // twice, each as a frame of its own: the camera and the lights are read once a frame, and a covered page has none
    for (let k = 0; k < 2; k++) { rh.renderer.updateFrame?.(); rh.render(1, false); }
  }

  /** `draw(root)` with the hair item (GLB bytes) worn at rest and everything else set aside: the view, the light, what is tried on. All of it is put back after. */
  async function aside(bytes, draw) {
    await nap.wake();
    const was = { pos: camera.position.clone(), target: controls.target.clone(), near: camera.near, far: camera.far, shift };
    const keep = state.tryOn; // something tried on: set aside, put back after
    if (keep) { state.tryOn = null; keep.root.visible = false; for (const x of keep.helpers || []) x.visible = false; }
    const gizmo = state.handles?.getHelper(), gizmoWas = gizmo?.visible;
    if (gizmo) gizmo.visible = false;
    state.lookHidden = true; // the item's own picture: not two hairs in one place
    if (state.itemLook) state.itemLook.root.visible = false;
    try {
      await api.tryOn(bytes);
      const root = state.tryOn.root;
      stepTryOn(0);
      root.updateMatrixWorld(true);
      return await draw(root);
    } finally {
      endTryOn();
      if (keep) { keep.root.visible = true; for (const x of keep.helpers || []) x.visible = true; state.tryOn = keep; }
      if (gizmo) gizmo.visible = gizmoWas;
      state.lookHidden = false;
      shift = was.shift; resize();
      camera.position.copy(was.pos); controls.target.copy(was.target); camera.near = was.near; camera.far = was.far;
      camera.up.set(0, 1, 0); camera.lookAt(was.target); camera.updateProjectionMatrix(); controls.update();
      aimLight();
    }
  }

  const api = {
    get renderer() { return rh.renderer; },
    get scene() { return rh.scene; },
    camera, controls, stage, guides,
    get host() { return rh; },
    /** 'webgpu', 'webgl' or 'webgl-fallback': which backend the engine's render host draws on. */
    get backend() { return rh.backend; },
    get frames() { return frames; },
    /** What decides whether it is drawn (still.js): touch() after a change that can't be seen by looking. */
    still,
    /** Its graphics let go while nobody looks (nap.js): now() → '' or why not, wake(), on. */
    nap,
    get fps() { return fps; },
    get model() { return state.vrm || (state.root ? { scene: state.root, humanoid: null } : null); },
    get headBone() { return state.headBone; },
    get isClay() { return state.clay; },

    /** A .vrm (or a .glb with a head bone) from its bytes, shown on the stage, MToon as the engine loads it. */
    async load(bytes) {
      const loader = new GLTFLoader();
      loader.register(exactPictures);
      const mt = rh.mtoonMaterial;
      loader.register((parser) => new VRMLoaderPlugin(parser, mt ? { mtoonMaterialPlugin: new MToonMaterialLoaderPlugin(parser, { materialType: mt }) } : undefined));
      const buf = bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const gltf = await loader.parseAsync(buf, '');
      if (state.disposed) { VRMUtils.deepDispose(gltf.scene); return null; }
      clearModel();
      const vrm = gltf.userData.vrm || null;
      let root = gltf.scene;
      if (vrm) {
        VRMUtils.removeUnnecessaryVertices(vrm.scene);
        VRMUtils.combineSkeletons(vrm.scene);
        VRMUtils.rotateVRM0(vrm); // a 0.x model faces the other way
        for (const [bone, z] of RELAXED) { const n = vrm.humanoid?.getNormalizedBoneNode(bone); if (n) n.rotation.z = z; }
        vrm.update(0);
        root = vrm.scene;
      }
      root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      stage.add(root);
      root.updateMatrixWorld(true);
      state.root = root;
      state.vrm = vrm;
      state.headBone = vrm?.humanoid?.getRawBoneNode('head') || root.getObjectByName('J_Bip_C_Head') || root.getObjectByName('Head') || null;
      applyLook();
      frame();
      const meta = vrm?.meta || {};
      return { isVrm: !!vrm, title: meta.name || meta.title || null, version: meta.metaVersion === '0' ? '0.x' : vrm ? '1.0' : null, ready: Promise.resolve() };
    },

    /** A plain clay head, neck and bust base, with a head bone where Spec's is. */
    useClayHead() {
      clearModel();
      const root = clayHead();
      stage.add(root);
      state.root = root;
      state.headBone = root.getObjectByName('head');
      state.clay = true;
      frame();
      return { isVrm: false, title: 'Clay head', version: null, ready: Promise.resolve() };
    },

    setFraming(f) { state.framing = f || 'hair'; frame(); },

    /** Wear a hair item (GLB bytes from hair-locks, made for this head) on the head, springs moving. → { joints, chains } */
    // follow: [{ name, role }]: the hair's collider bones (by node name) and the body's bones they ride on
    async tryOn(bytes, { follow = [] } = {}) {
      endTryOn();
      const { root, manager, headNode, offset } = await loadItem(bytes, { springs: true, name: 'try-on-hair' });
      const ride = [{ node: headNode, bone: state.headBone, offset }];
      for (const f of follow) {
        if (f.role === 'head') continue;
        const node = root.getObjectByName(f.name), bone = state.vrm?.humanoid?.getRawBoneNode(f.role);
        if (!node || !bone) continue;
        // written at the bone's rest place, so it rides on the bone as it is (the body may not be at rest now: its arms
        // hang relaxed, or a clip plays)
        ride.push({ node, bone, offset: new THREE.Matrix4() });
      }
      state.tryOn = { root, manager, headNode, offset, follow: ride, helpers: [] };
      stepTryOn(0);
      manager?.setInitState();
      const chains = new Set();
      if (manager) for (const j of manager.joints) chains.add(j.bone.parent);
      return { joints: manager ? manager.joints.size : 0, springs: manager?.springs?.length ?? null, colliders: manager ? [...manager.colliders].length : 0 };
    },
    endTryOn() { clearHandHead(); endTryOn(); stopMotion(); },
    /**
     * The hair's spring settings on the springs swinging now (B8): { stiffness, gravityPower, dragForce }, as the item
     * built from the document would carry them; each joint's hit radius and gravity direction stay its own.
     */
    // A Stiff lock's joints (H2-26) were loaded stiffer than the hairstyle's: the first call (made as Try On starts, with
    // the settings the item was built with) marks them, and they stay raised as the hairstyle's stiffness changes.
    setSprings(s) {
      if (!state.tryOn) return;
      const raised = (state.tryOn.raised ??= new WeakMap());
      for (const j of state.tryOn.manager?.joints || []) {
        const set = j.settings;
        if (!set) continue;
        if (!raised.has(j)) raised.set(j, isRaised(set.stiffness, s?.stiffness));
        for (const k of ['stiffness', 'gravityPower', 'dragForce']) if (Number.isFinite(s?.[k])) set[k] = k === 'stiffness' ? liveStiffness(raised.get(j), s[k]) : s[k];
      }
    },
    /** The springs' settings now, one entry per joint: { stiffness, gravityPower, dragForce, hitRadius, gravityDir } (for checks). */
    get springSettings() { return [...(state.tryOn?.manager?.joints || [])].map((j) => ({ ...j.settings, gravityDir: j.settings?.gravityDir?.toArray?.() ?? j.settings?.gravityDir })); },
    /** Shake the head once, side to side, dying away (B8). */
    shake() { if (state.tryOn) handHead.shake = 0; },
    /** Turn the head by hand (B8), radians: held while `held`; null lets it go, eased back to the motion. */
    setHeadTurn(yaw, pitch = 0) {
      if (yaw == null) { handHead.held = false; return; }
      handHead.held = true;
      handHead.yaw = Math.max(-1, Math.min(1, yaw));
      handHead.pitch = Math.max(-0.6, Math.min(0.6, pitch));
    },

    /**
     * Show the item's look (GLB bytes) in place of the last one, which stays until this one is ready (B21). `keep()` is
     * asked once it has loaded: false drops it (a newer one was asked for, or the look turned off). → true when shown
     */
    async showLook(bytes, { keep = () => true } = {}) {
      const it = await loadItem(bytes, { springs: false, name: 'item-look' });
      if (!keep() || state.disposed) { it.root.removeFromParent(); VRMUtils.deepDispose(it.root); return false; }
      it.root.traverse((o) => { o.userData.overlay = true; });
      const old = state.itemLook;
      state.itemLook = { root: it.root, headNode: it.headNode, offset: it.offset };
      placeLook();
      if (old) { old.root.removeFromParent(); VRMUtils.deepDispose(old.root); }
      return true;
    },
    endLook() { endLook(); },
    get hasLook() { return !!state.itemLook; },
    /** The item's look's meshes, for measuring (B21). */
    get lookRoot() { return state.itemLook?.root || null; },
    get tryingOn() { return !!state.tryOn; },
    /** Motion for Try on: 'still', 'sway', or a clip: 'idle' | 'dance'. The springs start again from the pose. */
    async playMotion(kind) {
      stopMotion();
      if (kind === 'sway') { motion.kind = 'sway'; motion.t = 0; }
      else if (kind === 'idle' || kind === 'dance') {
        if (!state.vrm) { motion.kind = 'sway'; return 'sway'; } // the clay head has no body to move: it sways
        const anim = await clipOf(kind);
        state.vrm.humanoid.resetNormalizedPose(); // bones the clip doesn't move rest in the T-pose
        const clip = createVRMAnimationClip(anim, state.vrm);
        motion.mixer = new THREE.AnimationMixer(state.vrm.scene);
        motion.action = motion.mixer.clipAction(clip);
        motion.action.setLoop(THREE.LoopRepeat, Infinity);
        motion.action.play();
        motion.kind = kind;
      }
      state.vrm?.update(0);
      stepTryOn(0);
      state.tryOn?.manager?.reset();
      return motion.kind;
    },
    resetSprings() { state.tryOn?.manager?.reset(); },

    /**
     * The head's (and body's) outer surface measured from a point inside it: for rows × cols directions over the whole
     * sphere (in head-bone space), how far the surface is. Rays come in from outside, so the first hit is the outside.
     * The whole body counts, even when the Bust look trims it. → { centre (world), basis (head bone's world rotation),
     * rows, cols, r: Float32Array (metres, -1 where nothing was hit) }
     */
    headField({ centre = [0, 0.09, 0], rows = 36, cols = 72, reach = 0.7 } = {}) {
      if (!state.root || !state.headBone) return null;
      const bone = state.headBone;
      bone.updateWorldMatrix(true, false);
      // the head doesn't change while it's on the stage: measured once per head and setting (Fit to head and Fit to
      // scalp both ask), until another head is loaded
      const key = [state.root.uuid, ...centre, rows, cols, reach, ...bone.matrixWorld.elements.map((v) => v.toFixed(5))].join(',');
      if (state.fieldCache?.key === key) return state.fieldCache.field;
      const C = new THREE.Vector3(...centre).applyMatrix4(bone.matrixWorld);
      const basis = new THREE.Matrix4().extractRotation(bone.matrixWorld);
      // rays hit plain copies: three.js skins a skinned mesh's vertices again for every ray, which made this take a
      // minute; the head is measured in its rest pose, where the skinned shape is the bind shape. In patches, so a ray
      // tests the triangles near it and not all of them: that took 10 seconds
      const meshes = [], swapped = [];
      state.root.traverse((o) => {
        if (!o.isMesh || !o.visible || o.userData.overlay) return;
        if ('fullIndex' in o.userData && o.geometry.index !== o.userData.fullIndex) { swapped.push([o, o.geometry.index]); o.geometry.setIndex(o.userData.fullIndex); }
        o.updateWorldMatrix(true, false);
        meshes.push(...patchesOf(o.geometry, o.material, o.matrixWorld)); // at rest, bone · boneInverse is the identity, so a skinned vertex lands at matrixWorld · p
      });
      const r = new Float32Array(rows * cols).fill(-1);
      const ray = new THREE.Raycaster(), dir = new THREE.Vector3(), from = new THREE.Vector3();
      try {
        for (let i = 0; i < rows; i++) {
          const phi = ((i + 0.5) / rows) * Math.PI;
          for (let j = 0; j < cols; j++) {
            const th = (j / cols) * Math.PI * 2;
            dir.set(Math.sin(phi) * Math.sin(th), Math.cos(phi), Math.sin(phi) * Math.cos(th)).applyMatrix4(basis).normalize();
            from.copy(C).addScaledVector(dir, reach);
            ray.set(from, dir.clone().negate());
            ray.far = reach;
            const hit = ray.intersectObjects(meshes, false)[0];
            if (hit) r[i * cols + j] = reach - hit.distance;
          }
        }
      } finally { for (const [o, idx] of swapped) o.geometry.setIndex(idx); }
      const field = { centre: C.toArray(), basis: basis.toArray(), rows, cols, r };
      state.fieldCache = { key, field };
      return field;
    },
    /**
     * The head's eyes for the eye check (src/core/eyes.js): the eye whites, the irises and the face's skin as triangle
     * lists (9 numbers a triangle) in head-bone space, as the head stands, found by their materials' names (VRoid's:
     * EyeWhite, EyeIris, Face_00_SKIN). → { white, iris, skin }, or null when the head has no eye whites (the clay head,
     * a model whose materials are named otherwise). Measured once per head and pose.
     */
    eyeParts() {
      if (!state.root || !state.headBone) return null;
      state.root.updateWorldMatrix(true, true);
      const bone = state.headBone;
      const key = [state.root.uuid, ...bone.matrixWorld.elements.map((v) => v.toFixed(5))].join(',');
      if (state.eyeCache?.key === key) return state.eyeCache.parts;
      const kinds = [['white', /eye_?white|sclera/i], ['iris', /eye_?iris/i], ['skin', /face.*skin/i]];
      const out = { white: [], iris: [], skin: [] };
      const v = new THREE.Vector3(), toHead = bone.matrixWorld.clone().invert();
      state.root.traverse((o) => {
        if (!o.isMesh || o.userData.overlay) return;
        const own = o.userData.lookOriginal || o.material, mats = Array.isArray(own) ? own : [own];
        const index = 'fullIndex' in o.userData ? o.userData.fullIndex : o.geometry.index;
        const n = index ? index.count : o.geometry.attributes.position.count;
        const groups = Array.isArray(own) && o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: n, materialIndex: 0 }];
        const at = (i) => { o.getVertexPosition(i, v); return v.applyMatrix4(o.matrixWorld).applyMatrix4(toHead); };
        for (const g of groups) {
          const name = mats[g.materialIndex]?.name || '';
          const kind = !/outline/i.test(name) && kinds.find(([, re]) => re.test(name))?.[0]; // a skin's outline pass covers the same triangles
          if (!kind) continue;
          for (let k = g.start; k + 2 < Math.min(n, g.start + g.count); k += 3) {
            for (let c = 0; c < 3; c++) { const p = at(index ? index.getX(k + c) : k + c); out[kind].push(p.x, p.y, p.z); }
          }
        }
      });
      const parts = out.white.length ? { white: Float32Array.from(out.white), iris: Float32Array.from(out.iris), skin: Float32Array.from(out.skin) } : null;
      state.eyeCache = { key, parts };
      return parts;
    },
    /**
     * Heights of the body that say how long hair is, in head-bone space (metres): → { chin, marks: [{ name, y }] }, from the top down. The chin is felt for from the front: the lowest place where the face still stands out before the neck.
     * Measured once per head; a head without a body (the clay one) has its own only.
     */
    landmarks() {
      if (!state.root || !state.headBone) return null;
      if (state.markCache?.key === state.root.uuid) return state.markCache.marks;
      const bone = state.headBone, front = (y) => { const h = api.bodyHits([0, y, 0.4], [0, y, -0.1])[0]; return h ? h.point[2] : null; }, marks = [];
      const nose = front(0.05) ?? 0.08; let chin = -0.02; for (let y = 0.05; y > -0.09; y -= 0.0025) { const z = front(y); if (z == null || z < nose - 0.045) { chin = y + 0.0025; break; } }
      let top = 0.2; for (let y = 0.35; y > 0.1; y -= 0.0025) if (api.bodyHits([0, y, 0.4], [0, y, -0.4]).length) { top = y; break; }
      bone.updateWorldMatrix(true, false); marks.push({ name: 'top of the head', y: top });
      const h = state.vrm?.humanoid, v = new THREE.Vector3();
      for (const [name, ...bones] of [['eyes', 'leftEye'], ['shoulders', 'leftUpperArm'], ['chest', 'upperChest', 'chest'], ['waist', 'spine'], ['hips', 'hips'], ['knees', 'leftLowerLeg']]) {
        const n = bones.map((b) => h?.getRawBoneNode(b)).find(Boolean); if (!n) continue; n.updateWorldMatrix(true, false); bone.worldToLocal(v.setFromMatrixPosition(n.matrixWorld)); marks.push({ name, y: v.y });
      }
      marks.splice(marks.findIndex((x) => x.y < chin) < 0 ? marks.length : marks.findIndex((x) => x.y < chin), 0, { name: 'chin', y: chin });
      state.markCache = { key: state.root.uuid, marks: { chin, marks } }; return state.markCache.marks;
    },
    /**
     * Where the straight way from a to b (head-bone space, metres) crosses the body as it stands on the stage (gap plan
     * B1): → [{ t (0–1 along the way), point }] in order. Rays hit a posed copy of the body (bodySnapshot), the whole of
     * it even when the Bust look trims it, as V1's collision meshes count while hidden.
     */
    bodyHits(a, b) {
      const snap = bodySnapshot();
      if (!snap) return [];
      const A = new THREE.Vector3(...a).applyMatrix4(state.headBone.matrixWorld), B = new THREE.Vector3(...b).applyMatrix4(state.headBone.matrixWorld);
      const d = B.clone().sub(A), L = d.length();
      if (L < 1e-6) return [];
      const ray = new THREE.Raycaster(A, d.divideScalar(L), 0, L);
      return ray.intersectObjects(snap, false).map((h) => { const l = state.headBone.worldToLocal(h.point.clone()); return { t: h.distance / L, point: [l.x, l.y, l.z] }; });
    },
    /**
     * The body's surface facing `dir`'s source at `p` (head-bone space): along the line through p in direction `dir`
     * (unit, head-bone space), the first surface met coming from far back, lifted `lift` towards where the line came
     * from. → [x, y, z], or null if the line misses the body. V1's collideBetween does this along the view.
     */
    bodyFacing(p, dir, lift = 0.002) {
      const snap = bodySnapshot();
      if (!snap) return null;
      const m = state.headBone.matrixWorld;
      const D = new THREE.Vector3(...dir).transformDirection(m), P = new THREE.Vector3(...p).applyMatrix4(m);
      const ray = new THREE.Raycaster(P.clone().addScaledVector(D, -2), D, 0, 4);
      const h = ray.intersectObjects(snap, false)[0];
      if (!h) return null;
      const w = h.point.clone().addScaledVector(D, -lift);
      const l = state.headBone.worldToLocal(w);
      return [l.x, l.y, l.z];
    },
    /** Show Try on's colliders as wire shapes (or hide them). */
    showColliders(on) {
      const w = state.tryOn;
      if (!w) return;
      for (const h of w.helpers) { h.removeFromParent(); h.dispose?.(); }
      w.helpers = [];
      if (!on || !w.manager) return;
      // drawn last (the transparent pass, above everything): the helpers' lines don't test depth, so drawn among the
      // opaque meshes the head and body were drawn over them and Show Colliders showed nothing (found 2026-12-05)
      for (const c of w.manager.colliders) {
        const h = new VRMSpringBoneColliderHelper(c);
        h.traverse((o) => { o.userData.overlay = true; if (o.material) { o.renderOrder = 1000; o.material.transparent = true; } });
        stage.add(h); w.helpers.push(h);
      }
    },
    /** 'clay' or 'textured'. */
    setHeadLook(look) { state.look = ['textured', 'clay'].includes(look) ? look : 'bust'; applyLook(); },
    get headLook() { return state.look; },
    /**
     * The key light (B25): `dir`, [x, y, z] towards the light in world space (framing.js's fixedLightDirection), holds it
     * there whichever way the view turns; null aims it from the camera again, as the stage always did.
     */
    setPreviewLight(dir) {
      fixedLight = Array.isArray(dir) && dir.length === 3 && dir.every(Number.isFinite) && Math.hypot(...dir) > 1e-9 ? [...dir] : null;
      aimLight();
    },
    get previewLight() { return fixedLight ? [...fixedLight] : null; },
    setShift(px) { shift = Math.round(px) || 0; resize(); },
    /** Look at the head from one side: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'. */
    view(side) { frame(side); },
    resetView() { frame('front'); },

    // planeOnly: skip the head and land on the plane facing the view through `plane` (the head's middle when none)
    pointOnHead(clientX, clientY, { lift = 0.002, plane = null, guides: onGuides = false, planeOnly = false } = {}) {
      if (!state.root || !state.headBone) return null;
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      const targets = [];
      state.root.traverse((o) => { if (o.isMesh && o.visible && !o.userData.overlay) targets.push(o); });
      if (onGuides) guides.traverse((o) => { if (o.isMesh && o.visible && !o.userData.overlay) targets.push(o); });
      const hit = planeOnly ? null : ray.intersectObjects(targets, false)[0];
      if (planeOnly && !plane) plane = [0, 0.09, 0];
      let p = null;
      if (hit) {
        p = hit.point.clone();
        if (hit.face) {
          const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
          if (n.dot(ray.ray.direction) > 0) n.negate(); // a double-sided hair seen from inside
          p.addScaledVector(n, lift);
        }
      } else if (plane) {
        state.headBone.updateWorldMatrix(true, false);
        const at = new THREE.Vector3(...plane).applyMatrix4(state.headBone.matrixWorld);
        const n = camera.getWorldDirection(new THREE.Vector3());
        const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, at);
        p = ray.ray.intersectPlane(pl, new THREE.Vector3());
      }
      if (!p) return null;
      const l = state.headBone.worldToLocal(p);
      return [l.x, l.y, l.z];
    },

    setOrbit(on) { controls.enabled = !!on; },

    /** Move handles at `centre` (world): onChange(place) while dragging, onCommit(place) when let go; null removes them. */
    setHandles(opts) {
      // TransformControls is a Controls, not an Object3D (three r169): its gizmo is getHelper()
      if (state.handles) { state.handles.detach(); stage.remove(state.handles.getHelper()); state.handles.dispose(); stage.remove(state.proxy); state.handles = null; }
      if (!opts) return;
      // opts: { centre (world), place: { move, turn (degrees), size (a number or [x, y, z]) }, mode: 'move' | 'turn' |
      // 'size', onChange(place), onCommit(place) }: the proxy stands at centre + move, turned and sized as place says
      const proxy = new THREE.Object3D();
      const tc = new TransformControls(camera, canvas);
      const pl = opts.place || {};
      const m0 = pl.move || [0, 0, 0], t0 = pl.turn || [0, 0, 0], s0 = Array.isArray(pl.size) ? pl.size : [pl.size ?? 1, pl.size ?? 1, pl.size ?? 1];
      proxy.position.set(opts.centre[0] + m0[0], opts.centre[1] + m0[1], opts.centre[2] + m0[2]);
      proxy.rotation.set(...t0.map((d) => THREE.MathUtils.degToRad(d)), 'XYZ');
      proxy.scale.set(...s0);
      const read = () => ({
        move: [0, 1, 2].map((a) => proxy.position.getComponent(a) - opts.centre[a]),
        turn: ['x', 'y', 'z'].map((k) => THREE.MathUtils.radToDeg(proxy.rotation[k])),
        size: [proxy.scale.x, proxy.scale.y, proxy.scale.z].map((v) => Math.min(3, Math.max(0.2, v))),
      });
      tc.setMode(opts.mode === 'turn' ? 'rotate' : opts.mode === 'size' ? 'scale' : 'translate');
      tc.setSize(0.8);
      tc.addEventListener('dragging-changed', (e) => { controls.enabled = !e.value; if (!e.value) opts.onCommit?.(read()); });
      tc.addEventListener('objectChange', () => opts.onChange?.(read()));
      stage.add(proxy);
      tc.attach(proxy);
      stage.add(tc.getHelper());
      state.handles = tc;
      state.proxy = proxy;
    },

    addGuide(obj) { guides.add(obj); },
    removeGuide(obj) { obj.removeFromParent(); },

    /**
     * The item's picture for closet lists (gap plan A4): the hair item (GLB bytes) worn on the head at rest, seen from the
     * front, framed on the hair and cropped square, as a `size`-pixel PNG. The camera, the view's shift and anything
     * being tried on come back as they were. `from`: 'back', 'left' or 'right' (the character's) for a preset's
     * picture (B14), where the hair is on the far side of the head from the front. → Uint8Array
     */
    async thumbnail(bytes, { size = 256, margin = 1.25, from = 'front' } = {}) {
      return aside(bytes, async (root) => {
        const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()), dim = box.getSize(new THREE.Vector3());
        shift = 0; resize(); // centred: the crop is the middle of the canvas
        let w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
        // a stage not on screen (the designer hidden behind another module of the studio) has no size of its own: drawn
        // on a square canvas of the picture's size, twice over, for the time it takes
        if (w < 64 || h < 64) { w = h = size * 2; rh.resize(w, h); camera.aspect = 1; camera.clearViewOffset(); camera.updateProjectionMatrix(); }
        const half = w >= h ? THREE.MathUtils.degToRad(camera.fov) / 2 : Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
        // seen along z from the front or back, along x from a side: across it the width, along it the depth
        const sideOn = from === 'left' || from === 'right', across = sideOn ? dim.z : dim.x, deep = sideOn ? dim.x : dim.z;
        if (Math.max(across, dim.y) <= 0 || !Number.isFinite(across + dim.y)) throw new Error('nothing to picture');
        const d = (Math.max(across, dim.y) / 2) * margin / Math.tan(half) + deep / 2;
        controls.target.copy(c);
        if (from === 'back') camera.position.set(c.x, c.y, c.z - d);
        else if (sideOn) camera.position.set(c.x + (from === 'left' ? d : -d), c.y, c.z);
        else camera.position.set(c.x, c.y, c.z + d);
        camera.near = Math.max(d / 200, 0.005); camera.far = d * 40;
        camera.up.set(0, 1, 0); camera.lookAt(c); camera.updateProjectionMatrix(); controls.update();
        aimLight(true); // lit from its own camera, whatever the view's light: every item's picture alike
        drawNow();
        const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
        if (!blob) throw new Error('the stage could not be read as a picture');
        const img = await createImageBitmap(blob), side = Math.min(img.width, img.height);
        const out = new OffscreenCanvas(size, size), g = out.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        img.close();
        return new Uint8Array(await (await out.convertToBlob({ type: 'image/png' })).arrayBuffer());
      });
    },
    /**
     * The hair item worn on the head from several places (an agent's look, src/agent/views.js). `views`: { way: the unit direction to look from (head-bone space), at?: the middle of the picture (head-bone metres), size?: how many
     * metres of it to show; without them, all of the hair and the head }. `each(canvas, i, camera, toWorld)` is called in the task that drew view i, so it can copy the canvas. Drawn on a canvas of its own size, whatever is on screen.
     */
    async shots(bytes, { views, width, height, each }) {
      return aside(bytes, (root) => {
        const bone = state.headBone.matrixWorld, turn = new THREE.Matrix4().extractRotation(bone), toWorld = (p) => new THREE.Vector3(...p).applyMatrix4(bone);
        const all = new THREE.Box3().setFromObject(root); all.expandByPoint(toWorld([0, -0.09, 0.02])); all.expandByPoint(toWorld([0, 0.2, 0.02]));
        shift = 0; rh.resize(width, height); camera.aspect = width / height; camera.clearViewOffset(); camera.updateProjectionMatrix(); // twice as fine as it is shown, where the screen is
        const up = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), wide = up * camera.aspect, v = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
        views.forEach(({ way, at, size }, i) => {
          z.set(...way).applyMatrix4(turn).normalize(); const c = at ? toWorld(at) : all.getCenter(new THREE.Vector3());
          camera.up.set(0, 1, 0); if (Math.abs(z.y) > 0.99) camera.up.set(0, 0, -1).applyMatrix4(turn);
          camera.position.copy(c).add(z); camera.lookAt(c); camera.updateMatrixWorld(true); camera.matrixWorld.extractBasis(x, y, new THREE.Vector3());
          // as near as every corner still fits, or `size` across the narrower way
          let d = size ? size / 2 / Math.min(up, wide) : 0;
          if (!size) for (let k = 0; k < 8; k++) { v.set(k & 1 ? all.max.x : all.min.x, k & 2 ? all.max.y : all.min.y, k & 4 ? all.max.z : all.min.z).sub(c); d = Math.max(d, v.dot(z) + (Math.max(Math.abs(v.dot(x)) / wide, Math.abs(v.dot(y)) / up)) * 1.04); }
          camera.position.copy(c).addScaledVector(z, d); controls.target.copy(c); camera.near = Math.max(d / 200, 0.005); camera.far = d * 40; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
          aimLight(true);
          drawNow();
          each(canvas, i, camera, toWorld);
        });
      });
    },

    /** A PNG of the stage as it is drawn now (Uint8Array), read in the task that drew it. */
    async picture() {
      await nap.wake();
      rh.renderer.updateFrame?.();
      rh.render(1, false);
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
      return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
    },

    dispose() {
      state.disposed = true;
      endLoop(); still.dispose();
      ro.disconnect();
      timer.dispose?.();
      api.setHandles(null);
      clearModel();
      controls.dispose();
      rh.dispose();
      canvas.remove();
    },
  };
  return api;
}

// ---- the bust's base: a collar and a six-sided foot under the neck, in the clay ----
function bustBase() {
  const g = new THREE.Group();
  g.name = 'bust-base';
  const clay = new THREE.MeshStandardMaterial({ color: 0x9a999f, roughness: 0.9, metalness: 0 });
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.112, 0.05, 6, 1, false), clay);
  collar.position.set(0, -0.088, -0.01);
  collar.rotation.y = Math.PI / 6;
  collar.scale.set(1, 1, 0.6);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.108, 0.02, 6, 1, false), clay);
  foot.position.set(0, -0.123, -0.01);
  foot.rotation.y = Math.PI / 6;
  foot.scale.set(1, 1, 0.6);
  g.add(collar, foot);
  g.traverse((o) => { o.userData.overlay = true; }); // not drawn on: pointOnHead skips it
  return g;
}

// ---- the clay head ----
// A sphere shaped into a head (a round cranium, a tapering jaw and small chin, a soft nose and brow, shallow eye
// sockets), ears, a neck and a bust's base, in one grey clay. Sizes in metres, around Spec's head bone.
function clayHead() {
  const root = new THREE.Group();
  root.name = 'clay-head';
  const head = new THREE.Object3D();
  head.name = 'head';
  head.position.set(...SPEC_HEAD_BONE);
  root.add(head);
  const clay = new THREE.MeshStandardMaterial({ color: 0x9a999f, roughness: 0.9, metalness: 0 });

  const g = new THREE.SphereGeometry(1, 128, 96);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const bump = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let { x, y, z } = v;
    const front = z > 0;
    let X = x * 0.086, Y, Z;
    if (y >= 0) {
      Y = y * 0.098;
      Z = z * (front ? 0.088 : 0.097);
    } else {
      const t = -y;
      Y = y * 0.11;
      X *= 1 - 0.46 * t * t * (0.5 + 0.5 * t); // the jaw narrows to a small chin
      Z = z * (front ? 0.088 * (1 - 0.1 * t * t) : 0.097 * (1 - 0.6 * t)); // the back of the skull tucks in towards the neck
      if (front) Z += 0.007 * t * t * Math.max(0, 1 - Math.abs(x) * 2.6); // the chin
    }
    if (front) {
      const zf = Math.max(0, z);
      Z += 0.0045 * bump(x, y, 0, -0.4, 0.07, 0.13) * zf; // nose
      Z -= 0.002 * (bump(x, y, 0.36, -0.12, 0.17, 0.11) + bump(x, y, -0.36, -0.12, 0.17, 0.11)) * zf; // eye sockets
      Z += 0.0015 * bump(x, y, 0, 0.04, 0.5, 0.08) * zf; // brow
    }
    p.setXYZ(i, X, Y, Z);
  }
  g.computeVertexNormals();
  const skull = new THREE.Mesh(g, clay);
  skull.position.set(0, 0.086, 0.006);
  skull.name = 'clay-skull';
  head.add(skull);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), clay);
    ear.scale.set(0.008, 0.022, 0.014);
    ear.position.set(s * 0.083, 0.068, -0.004);
    ear.rotation.y = s * 0.3;
    head.add(ear);
  }
  // neck and the bust's base
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.13, 48, 1, true), clay);
  neck.position.set(0, -0.025, -0.008);
  head.add(neck);
  const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.112, 0.045, 6, 1, false), clay);
  shoulders.position.set(0, -0.1, -0.008);
  shoulders.rotation.y = Math.PI / 6;
  shoulders.scale.set(1, 1, 0.6);
  head.add(shoulders);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.108, 0.02, 6, 1, false), clay);
  base.position.set(0, -0.1325, -0.008);
  base.rotation.y = Math.PI / 6;
  base.scale.set(1, 1, 0.6);
  head.add(base);
  root.traverse((o) => { if (o.isMesh) o.name ||= 'clay'; });
  return root;
}
