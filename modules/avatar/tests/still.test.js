// A stage draws only when its picture would come out different (src/studio/stage/still.js), and the page's clock slows down when nothing moves (pace.js).
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createStill } from '@/stage/still.js';
import { createPace, ownFrames } from '@/stage/pace.js';

/** A scene with one of everything, and a stage that has drawn it to rest. */
function rest({ webgpu = true, look = null } = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100); camera.position.z = 3;
  const map = new THREE.DataTexture(new Uint8Array(4), 1, 1), material = new THREE.MeshStandardMaterial({ map });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material); mesh.morphTargetInfluences = [0, 0];
  const bone = new THREE.Bone(), tip = new THREE.Bone(); bone.add(tip); const skinned = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); skinned.add(bone); skinned.bind(new THREE.Skeleton([bone, tip]));
  const light = new THREE.DirectionalLight(0xffffff, 2); light.castShadow = true; const group = new THREE.Group(); group.add(mesh); scene.add(group, skinned, light);
  const renderer = { isWebGPURenderer: webgpu, info: { render: { calls: 0, frame: 0 } }, domElement: { width: 100, height: 100 }, toneMappingExposure: 1, toneMapping: 0 };
  const element = new EventTarget(), still = createStill({ scene: () => scene, camera: () => camera, renderer: () => renderer, element, look });
  const draw = () => { renderer.info.render.calls += 3; renderer.info.render.frame++; };
  let now = 0; vi.spyOn(performance, 'now').mockImplementation(() => now);
  const tick = (ms = 16) => { now += ms; const why = still.needs(now); if (why) { draw(); still.drew(now); } return why; };
  /** How many pictures come in the next `n` ticks, 16 ms apart. */
  const pictures = (n = 30) => { let drawn = 0; for (let i = 0; i < n; i++) if (tick()) drawn++; return drawn; };
  pictures(10);
  return { scene, camera, mesh, material, map, bone, tip, skinned, light, group, renderer, element, still, tick, pictures, draw };
}

describe('a stage at rest', () => {
  it('draws nothing, but one picture a second', () => {
    const r = rest(); expect(r.pictures(30)).toBe(0);
    expect(r.pictures(250)).toBe(4); // 4 seconds
    r.still.every = 0; expect(r.pictures(250)).toBe(0);
  });
  it('draws a change, and twice more for the lights and the shadows', () => { const r = rest(); r.mesh.position.x = 1; expect(r.pictures()).toBe(3); expect(r.pictures()).toBe(0); });

  const CHANGES = {
    'a thing moves': (r) => { r.mesh.position.x += 0.001; },
    'what it hangs on turns': (r) => { r.group.rotation.y = 0.01; },
    'a bone turns': (r) => { r.tip.rotation.z = 0.01; },
    'a thing is hidden': (r) => { r.mesh.visible = false; },
    'a thing is added': (r) => { r.group.add(new THREE.Object3D()); },
    'a thing goes': (r) => { r.group.remove(r.mesh); },
    'one is put in place of another': (r) => { r.group.remove(r.mesh); r.group.add(new THREE.Mesh(r.mesh.geometry, r.material)); },
    'its layers': (r) => { r.mesh.layers.set(2); },
    'its color': (r) => { r.material.color.set(0xff0000); },
    'its roughness': (r) => { r.material.roughness = 0.2; },
    'see-through': (r) => { r.material.transparent = true; },
    'another material': (r) => { r.mesh.material = new THREE.MeshBasicMaterial(); },
    'one of several materials': (r) => { r.mesh.material = [r.material, new THREE.MeshBasicMaterial()]; },
    'its shader': (r) => { r.material.needsUpdate = true; },
    'another picture': (r) => { r.material.map = new THREE.DataTexture(new Uint8Array(4), 1, 1); },
    'painted into its picture': (r) => { r.map.needsUpdate = true; },
    'the picture moved on it': (r) => { r.map.offset.x = 0.1; },
    'an expression': (r) => { r.mesh.morphTargetInfluences[1] = 0.5; },
    'its shape': (r) => { r.mesh.geometry.attributes.position.needsUpdate = true; },
    'another shape': (r) => { r.mesh.geometry = new THREE.BoxGeometry(); },
    'less of its shape': (r) => { r.mesh.geometry.setDrawRange(0, 6); },
    'its rest pose': (r) => { r.skinned.skeleton.boneInverses[1].elements[13] += 0.01; },
    'another skeleton': (r) => { r.skinned.bind(new THREE.Skeleton([r.bone, r.tip])); },
    'a light is brighter': (r) => { r.light.intensity = 3; },
    'a light stands elsewhere': (r) => { r.light.position.x = 1; },
    'a light looks elsewhere': (r) => { r.light.target.position.x = 1; },
    'a shadow reaches further': (r) => { r.light.shadow.camera.left = -9; },
    'the background': (r) => { r.scene.background = new THREE.Color(1, 0, 0); },
    'the light around': (r) => { r.scene.environmentIntensity = 0.3; },
    fog: (r) => { r.scene.fog = new THREE.Fog(0xffffff); },
    'the camera moves': (r) => { r.camera.position.x = 0.01; },
    'the camera zooms': (r) => { r.camera.fov = 29; r.camera.updateProjectionMatrix(); },
    'the exposure': (r) => { r.renderer.toneMappingExposure = 1.1; },
    'the window': (r) => { r.renderer.domElement.width = 200; },
    'somebody else drew on its canvas': (r) => { r.draw(); },
    'it was told': (r) => { r.still.touch(); },
    'the pointer on it': (r) => { r.element.dispatchEvent(new Event('pointermove')); },
  };
  for (const [name, change] of Object.entries(CHANGES)) for (const webgpu of [true, false]) it(`draws when ${name} (${webgpu ? 'WebGPU' : 'WebGL'})`, () => {
    const r = rest({ webgpu }); r.still.every = 0; expect(r.pictures()).toBe(0); change(r); expect(r.pictures()).toBeGreaterThanOrEqual(3); expect(r.pictures(60)).toBe(0);
  });

  it('draws when a clipping group cuts elsewhere, or a value of a shader changes', () => {
    const r = rest(); r.still.every = 0; const cut = Object.assign(new THREE.Group(), { isClippingGroup: true, enabled: true, clippingPlanes: [new THREE.Plane()] }), shader = new THREE.ShaderMaterial({ uniforms: { much: { value: 0 } } });
    r.scene.add(cut, new THREE.Mesh(new THREE.BoxGeometry(), shader)); r.pictures();
    cut.clippingPlanes[0].constant = 0.5; expect(r.pictures()).toBe(3); shader.uniforms.much.value = 1; expect(r.pictures()).toBe(3);
  });
  it('draws when what the stage itself names changes', () => { let props = {}; const r = rest({ look: (w) => w.which(props) }); r.still.every = 0; expect(r.pictures()).toBe(0); props = {}; expect(r.pictures()).toBe(3); });
  it('takes no notice of what is hidden', () => { const r = rest(); r.group.visible = false; r.pictures(); r.still.every = 0; r.mesh.position.x = 2; r.material.color.set(1); expect(r.pictures()).toBe(0); });
  it('takes no notice of a hair that trembles by less than one can see, but of one that creeps', () => {
    const r = rest(); r.still.every = 0; let s = 1;
    for (let i = 0; i < 50; i++) { r.tip.position.x = 4e-6 * (s = -s); expect(r.tick()).toBe(0); }
    let drawn = 0; for (let i = 0; i < 100; i++) { r.tip.position.x += 1e-6; if (r.tick()) drawn++; } expect(drawn).toBeGreaterThan(5);
  });
  it('rests with handles, which are drawn last of all: in the order Infinity', () => { const r = rest(); r.still.every = 0; r.mesh.renderOrder = Infinity; expect(r.pictures()).toBe(3); expect(r.pictures()).toBe(0); });
  it('looks less often at what goes on moving, draws every picture of it, and rests soon after', () => {
    const r = rest(); r.still.every = 0; let looks = 0; const own = r.scene.updateMatrixWorld.bind(r.scene); r.scene.updateMatrixWorld = () => { looks++; own(); };
    let drawn = 0; for (let i = 0; i < 100; i++) { r.mesh.position.x += 0.01; if (r.tick()) drawn++; }
    expect(drawn).toBe(100); expect(looks).toBeLessThan(35);
    r.pictures(20); expect(r.pictures()).toBe(0);                                    // it rests again
    r.mesh.position.x += 0.01; expect(r.pictures()).toBe(3);                         // and sees the next change at once
  });
  it('draws the end of a movement that comes back to where it was last looked at', () => {
    for (let stop = 0; stop < 8; stop++) {
      const r = rest(); r.still.every = 0; let x = 0; for (let i = 0; i < 40 + stop; i++) { x += 0.01; r.mesh.position.x = x; r.tick(); }
      const places = []; const own = r.still.drew; r.still.drew = (t) => { places.push(r.mesh.position.x); own(t); };
      r.mesh.position.x = 5; r.tick(); r.mesh.position.x = x; r.pictures(20);
      expect(places.at(-1)).toBe(x); expect(r.pictures()).toBe(0);
    }
  });
  it('goes on with a scene of any size', () => { const r = rest(); r.still.every = 0; for (let i = 0; i < 1500; i++) r.scene.add(new THREE.Object3D()); expect(r.pictures()).toBe(3); r.scene.children.at(-1).position.y = 1; expect(r.pictures()).toBe(3); });
});

describe("the page's clock", () => {
  function page() {
    const p = Object.assign(new EventTarget(), { time: 0, frames: [], timers: [], console, document: Object.assign(new EventTarget(), { hidden: false }), performance: { now: () => p.time },
      requestAnimationFrame: (f) => p.frames.push(f), cancelAnimationFrame: () => { p.frames.length = 0; }, setTimeout: (f, ms) => p.timers.push([f, ms]), clearTimeout: () => { p.timers.length = 0; } });
    /** The next tick, by whichever clock was asked. → its interval */
    p.go = () => { if (p.frames.length) { p.time += 16; p.frames.shift()(p.time - 5); return 16; } if (p.timers.length) { const [f, ms] = p.timers.shift(); p.time += ms; f(); return ms; } return 0; };
    return p;
  }
  it('ticks with the display while something moves, slowly a second later, and at once after a touch', () => {
    const p = page(), pace = createPace(p); let moves = true, n = 0; pace.each(() => { n++; return moves; });
    for (let i = 0; i < 100; i++) expect(p.go()).toBe(16);
    moves = false; let k = 0; while (p.go() === 16) k++; expect(k).toBeGreaterThan(55); expect(k).toBeLessThan(70); expect(pace.rests).toBe(true); expect(p.go()).toBe(50);
    p.dispatchEvent(new Event('pointerdown')); expect(pace.rests).toBe(false); expect(p.go()).toBe(16);
    while (p.go() === 16); moves = true; p.go(); expect(p.go()).toBe(16); expect(n).toBeGreaterThan(200);
  });
  it('never runs backwards', () => { const p = page(), pace = createPace(p), at = []; let moves = false; pace.each((now) => { at.push(now); return moves; }); for (let i = 0; i < 200; i++) { moves = i % 90 === 0; p.go(); } for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]); });
  it('asks nothing of a page nobody sees', () => {
    const p = page(), pace = createPace(p); pace.each(() => false); while (p.go() === 16); p.document.hidden = true; p.document.dispatchEvent(new Event('visibilitychange'));
    expect(p.timers.length).toBe(0); expect(p.frames.length).toBe(1); // which comes when it is seen again
    p.document.hidden = false; p.document.dispatchEvent(new Event('visibilitychange')); expect(p.go()).toBe(16);
  });
  it('goes on for the others when one fails, and stops with the last', () => {
    const p = page(), said = vi.spyOn(console, 'error').mockImplementation(() => {}), pace = createPace(p); let n = 0; const a = pace.each(() => { throw new Error('no'); }), b = pace.each(() => { n++; });
    p.go(); p.go(); expect(n).toBe(2); expect(said).toHaveBeenCalled(); a(); b(); expect(p.frames.length + p.timers.length).toBe(0); said.mockRestore();
  });
});

describe("three's own clock", () => {
  it('stops for good, and the stage begins its frames itself; a WebGL renderer has none', () => {
    let ticks = 0; const r = { isWebGPURenderer: true, frameAutoUpdate: true, updateFrame() {}, _animation: { stop() { ticks = 0; }, start() { ticks++; } } };
    r._animation.start(); ownFrames(r); r._animation.start(); expect(ticks).toBe(0); expect(r.frameAutoUpdate).toBe(false);
    const gl = { isWebGLRenderer: true }; ownFrames(gl); expect(gl).toEqual({ isWebGLRenderer: true }); expect(() => ownFrames({ isWebGPURenderer: true, updateFrame() {} })).not.toThrow();
  });
});
