// Would the picture come out any different from the last one? A stage that asks draws only then (vrmx-studio, 3D-build-engine
// docs/optimization-plan.md, step 2): a character that stands still was drawn 60 times a second, at a fifth of a processor core.
//
// Nobody has to say that they changed something, since one would forget it somewhere. What is drawn is looked through every
// frame and held against what it was when it was last drawn: where everything is, what shows, materials, textures, shapes,
// lights, the camera. That takes some hundredths of a millisecond. What can't be seen this way (a value inside a shader of our own) is
// said with `touch()`; and whatever is missed all the same shows within a second, since one picture a second is drawn anyway.
// The same file is in vrmx-studio's web/src, for the app's own stage.

/** Less than this, in meters or as a part of 1, and nobody sees it. Against the last picture, so what creeps is drawn once it has come this far. */
const NEAR = 1e-5;

/** Numbers of one look held against those of the look that was drawn. */
export function createWatch(near = NEAR) {
  let now = new Float64Array(4096), was = new Float64Array(4096), n = 0, drawn = -1, differs = false, first = '';
  const ids = new WeakMap(), keys = new WeakMap(); let last = 0;
  const seen = new Set();
  const put = (/** @type {any} */ v) => {
    const x = +v || 0;
    if (n === now.length) { const a = new Float64Array(n * 2), b = new Float64Array(n * 2); a.set(now); b.set(was); now = a; was = b; }
    if (!differs && x !== was[n] && !(Math.abs(x - was[n]) <= near)) differs = true;   // two infinities are alike
    now[n++] = x;
  };
  /** Which one it is, not what is in it. */
  const which = (/** @type {any} */ o) => { if (!o) return put(0); let id = ids.get(o); if (!id) ids.set(o, id = ++last); put(id); };
  const array = (/** @type {ArrayLike<number>} */ a) => { for (let i = 0; i < a.length; i++) put(a[i]); };
  /** Where something is: the three rows of its matrix that aren't always the same. */
  const place = (/** @type {{ elements: ArrayLike<number> }} */ m) => { const e = m.elements; put(e[0]); put(e[1]); put(e[2]); put(e[4]); put(e[5]); put(e[6]); put(e[8]); put(e[9]); put(e[10]); put(e[12]); put(e[13]); put(e[14]); };
  const texture = (/** @type {any} */ t) => {
    which(t); put(t.version); put(t.source?.version); put(t.offset?.x); put(t.offset?.y); put(t.repeat?.x); put(t.repeat?.y); put(t.rotation); put(t.channel);
  };
  /** One value of a material, a light or a scene. */
  const value = (/** @type {any} */ v) => {
    if (v === null || v === undefined) return put(0);
    if (typeof v === 'number') return put(v);
    if (typeof v === 'boolean') return put(v ? 1 : 0);
    if (typeof v !== 'object') return;
    if (v.isColor) { put(v.r); put(v.g); put(v.b); return; }
    if (v.isTexture) return texture(v);
    if (v.isVector2) { put(v.x); put(v.y); return; }
    if (v.isVector3 || v.isEuler) { put(v.x); put(v.y); put(v.z); return; }
    if (v.isVector4 || v.isQuaternion) { put(v.x); put(v.y); put(v.z); put(v.w); return; }
    if (v.isMatrix3 || v.isMatrix4) return array(v.elements);
    if (v.isPlane) { value(v.normal); put(v.constant); return; }
    if (v.isNode) { which(v); if (v.isUniformNode || v.isTextureNode) value(v.value); return; }
    if (Array.isArray(v)) { put(v.length); for (const x of v) value(x); }
  };
  const material = (/** @type {any} */ m) => {
    which(m); if (!m) return; put(m.version);
    if (seen.has(m)) return; seen.add(m);
    let of = keys.get(m);
    if (!of || of.version !== m.version) keys.set(m, of = { version: m.version, list: Object.keys(m).filter((k) => !SKIP.has(k)) });
    for (const k of of.list) value(m[k]);
    if (m.uniforms) for (const k in m.uniforms) value(m.uniforms[k]?.value);
  };
  const attribute = (/** @type {any} */ a) => { which(a); if (a) { put(a.version); put(a.data?.version); } };
  const geometry = (/** @type {any} */ g) => {
    which(g); if (!g) return; put(g.drawRange?.start); put(g.drawRange?.count === Infinity ? -1 : g.drawRange?.count); put(g.groups?.length); put(g.instanceCount === Infinity ? -1 : g.instanceCount);
    if (seen.has(g)) return; seen.add(g);
    attribute(g.index); for (const k in g.attributes) attribute(g.attributes[k]); for (const k in g.morphAttributes) for (const a of g.morphAttributes[k]) attribute(a);
  };
  const skeleton = (/** @type {any} */ s) => { which(s); if (!s || seen.has(s)) return; seen.add(s); for (const m of s.boneInverses) array(m.elements); };
  const light = (/** @type {any} */ l) => {
    put(l.intensity); value(l.color); value(l.groundColor); put(l.distance); put(l.angle); put(l.penumbra); put(l.decay); put(l.width); put(l.height); put(l.castShadow);
    if (l.target) { if (!l.target.parent) l.target.updateMatrixWorld?.(); place(l.target.matrixWorld); }
    const s = l.shadow; if (!s || !l.castShadow) return;
    put(s.bias); put(s.normalBias); put(s.radius); put(s.intensity); put(s.blurSamples); value(s.mapSize); put(s.needsUpdate);
    const c = s.camera; if (c) { put(c.left); put(c.right); put(c.top); put(c.bottom); put(c.near); put(c.far); put(c.fov); }
  };
  const object = (/** @type {any} */ o) => {
    put(o.id); if (!o.visible) return false;
    put(o.layers.mask); place(o.matrixWorld);
    if (o.isLight) light(o);
    if (o.isClippingGroup) { put(o.enabled); value(o.clippingPlanes); }
    if (o.geometry) {
      put(o.renderOrder); put(o.castShadow); put(o.receiveShadow); geometry(o.geometry);
      const m = o.material; if (Array.isArray(m)) for (const x of m) material(x); else material(m);
      if (o.morphTargetInfluences) array(o.morphTargetInfluences);
      if (o.isSkinnedMesh) { skeleton(o.skeleton); array(o.bindMatrix.elements); }
      if (o.isInstancedMesh) { put(o.count); attribute(o.instanceMatrix); attribute(o.instanceColor); }
    } else if (o.isSprite) material(o.material);
    return true;
  };
  return {
    put, which, value,
    /** Everything that shows in `scene`, and the scene's own background, light and fog. */
    scene(/** @type {any} */ scene) {
      value(scene.background); value(scene.environment); put(scene.backgroundIntensity); put(scene.backgroundBlurriness); put(scene.environmentIntensity); value(scene.environmentRotation); value(scene.backgroundRotation);
      const f = scene.fog; which(f); if (f) { value(f.color); put(f.near); put(f.far); put(f.density); }
      material(scene.overrideMaterial);
      const todo = [scene]; let o; while ((o = todo.pop())) { const was = differs, shows = object(o); if (differs && !was) first = o.name || o.type; if (shows) for (let i = o.children.length; i--;) todo.push(o.children[i]); }
    },
    camera(/** @type {any} */ c) { place(c.matrixWorld); array(c.projectionMatrix.elements); put(c.layers.mask); put(c.zoom); },
    /** A look is over. → whether it differs from the one that was drawn */
    over() { return differs || n !== drawn; },
    begin() { n = 0; differs = drawn < 0; first = ''; seen.clear(); },
    /** The first thing that differs, by name; '' for the camera or the scene itself. */
    get first() { return first; },
    /** This look is drawn now. */
    keep() { [now, was] = [was, now]; if (was.length > now.length) now = new Float64Array(was.length); drawn = n; },
  };
}
// what a material carries that isn't looked at, or is looked at by itself
const SKIP = new Set(['id', 'uuid', 'name', 'type', 'userData', 'version', 'uniforms', 'defines', 'extensions', '_listeners', 'vertexShader', 'fragmentShader', 'index0AttributeName']);

/**
 * For a stage's loop: `if (still.needs(now)) { draw(); still.drew(now); }`.
 *
 * look: puts into the watch what this stage draws; the scene and the camera by itself, here what else it hangs on (a tree node's props).
 * element: a touch on it is drawn at once, and for a moment longer: a handle under the pointer changes its color only while it is drawn.
 * @param {{ scene: () => any, camera: () => any, renderer: () => any, element?: HTMLElement | null, look?: ((w: ReturnType<typeof createWatch>) => void) | null, every?: number }} of
 */
export function createStill({ scene, camera, renderer, element = null, look = null, every = 1000 }) {
  const watch = createWatch();
  // each change is drawn three times: the WebGPU renderer reads the lights and the camera once a frame of its own, and shadows follow what throws them
  const MORE = 3, TOUCH = 300;
  // what has moved in 20 pictures one after another is taken to go on: it is drawn, and looked at only every 8th time, since looking costs as well
  const STEADY = 20, LOOK = 8;
  let streak = 0, ahead = 0, unseen = false, looked = false;
  let more = MORE, touched = -Infinity, drawnAt = -Infinity, count = -1, size = '', draws = 0, why = '';
  const touch = () => { touched = performance.now(); };
  const EVENTS = ['pointermove', 'pointerdown', 'pointerup', 'pointerleave', 'wheel']; const how = { capture: true, passive: true };
  for (const e of EVENTS) element?.addEventListener(e, touch, how);
  // how many pictures the renderer has drawn, by whomever: one taken for somebody else is on the canvas now
  const drawings = (/** @type {any} */ r) => (r.isWebGPURenderer ? r.info?.render?.calls : r.info?.render?.frame) ?? 0;
  const still = {
    /** Milliseconds after which a picture is drawn in any case; 0 never, for tests that look for what is missed. */
    every,
    get draws() { return draws; },
    /** What the last pictures were drawn for, to look into it. */
    get why() { return why; },
    /** Something changed that can't be seen by looking, or that is about to. */
    touch,
    /** → 2: something is different, 1: it is only time again, 0: nothing to draw. `still.more` pictures are owed after a change. */
    needs(now = performance.now()) {
      if (ahead > 0) { ahead--; unseen = true; looked = false; return 2; }
      looked = true;
      const s = scene(), c = camera(), r = renderer(), at = r.domElement;
      s.updateMatrixWorld(); if (!c.parent) c.updateMatrixWorld();
      watch.begin(); watch.which(r); watch.which(s); watch.which(c); watch.camera(c); watch.scene(s); watch.put(r.toneMappingExposure); watch.put(r.toneMapping); look?.(watch);
      const other = `${at?.width}x${at?.height}`;
      const differs = watch.over(); streak = differs ? streak + 1 : 0; if (streak >= STEADY) ahead = LOOK - 1;
      const cause = differs ? `changed: ${watch.first || 'the view'}` : drawings(r) !== count ? 'drawn by others' : other !== size ? 'size' : now - touched < TOUCH ? 'touched' : unseen ? why : '';   // it may have moved and come back while nobody looked: what is on the canvas isn't what was seen last
      unseen = false;
      if (cause) { more = MORE; why = cause; }
      return more > 0 ? 2 : still.every && now - drawnAt >= still.every ? 1 : 0;
    },
    /** What `needs` looked at is on the canvas. */
    drew(now = performance.now()) {
      const r = renderer(), at = r.domElement;
      if (looked) watch.keep(); if (more > 0) more--; drawnAt = now; draws++; count = drawings(r); size = `${at?.width}x${at?.height}`;
    },
    dispose() { for (const e of EVENTS) element?.removeEventListener(e, touch, how); },
  };
  return still;
}
