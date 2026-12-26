import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createNap, napOf } from '@/stage/nap.js';
import { AFTER, createNaps } from '@shell/naps.js';

/** A render host as far as a nap is concerned. */
function hostOn(canvas = { width: 400, height: 300 }) {
  const size = new THREE.Vector2(200, 150), own = new THREE.Object3D(); own.name = 'ambient';
  const h = {
    backend: 'webgpu', lost: null, scene: new THREE.Scene(), tree: null, camera: null, interpolate: true, mtoonMaterial: class {}, gone: false, onLost: () => {},
    renderer: { domElement: canvas, toneMapping: 4, toneMappingExposure: 1, getSize: (to) => to.copy(size), getPixelRatio: () => 2 },
    attach(tree) { h.tree = tree; h.scene.add(tree.root.object3d); }, detach() { if (h.tree) h.scene.remove(h.tree.root.object3d); h.tree = null; }, resize: vi.fn((w, y) => size.set(w, y)), dispose() { h.gone = true; own.removeFromParent(); },
    views: { update: vi.fn(() => { h.scene.environment = h.room; }) }, room: new THREE.Texture(),
  };
  h.scene.add(own); return h;
}
function stageOf({ may = () => '', back = async () => {}, make } = {}) {
  let rh = hostOn(); const first = rh, tree = { root: { object3d: new THREE.Group() } }, others = new THREE.Group(), failed = vi.fn(); rh.camera = new THREE.PerspectiveCamera(); rh.interpolate = false; rh.attach(tree); rh.scene.add(others);
  const made = [], nap = createNap({ host: () => rh, set: (h) => { rh = h; }, back, may, failed, make: make ?? (async (o) => { const h = hostOn(o.canvas); made.push(h); return h; }) });
  return { nap, first, tree, others, made, failed, get rh() { return rh; } };
}
afterEach(() => vi.restoreAllMocks());

describe('a stage that lets go of its graphics', () => {
  it('lets the renderer go, and keeps the canvas, its size and everything that hangs in the scene', () => {
    const s = stageOf(), { scene } = s.first; expect(s.nap.now()).toBe(''); expect(s.nap.on).toBe(true); expect(s.first.gone).toBe(true); expect(s.first.onLost).toBe(null);
    expect(s.rh).not.toBe(s.first); expect(s.rh.renderer.domElement).toBe(s.first.renderer.domElement); expect(s.rh.renderer.getSize(new THREE.Vector2()).toArray()).toEqual([200, 150]);
    expect(s.rh.scene).toBe(scene); expect(s.others.parent).toBe(scene); expect(s.tree.root.object3d.parent).toBe(scene);
    expect(() => { s.rh.resize(10, 10); s.rh.render(1, false); s.rh.renderer.updateFrame(); }).not.toThrow(); // whoever has something to show it meanwhile
  });
  it('comes back with the same scene, tree, camera and size on the same canvas, and says when it is ready', async () => {
    const order = [], s = stageOf({ back: async () => { order.push('back'); await null; } }), { scene, camera } = s.first; s.nap.now(); s.rh.resize(320, 240);
    const woke = s.nap.wake().then(() => order.push('awake')); expect(s.nap.on).toBe(true); expect(s.nap.why()).toBe('it is just waking'); await woke;
    expect(order).toEqual(['back', 'awake']); expect(s.nap.on).toBe(false); const h = s.made[0]; expect(s.rh).toBe(h); expect(h.scene).toBe(scene); expect(h.camera).toBe(camera); expect(h.interpolate).toBe(false); expect(h.tree).toBe(s.tree);
    expect(h.resize).toHaveBeenCalledWith(320, 240); expect(h.renderer.domElement).toBe(s.first.renderer.domElement); expect(s.others.parent).toBe(scene); expect(scene.children.filter((o) => o.name === 'ambient')).toHaveLength(1);
  });
  it('has the light of its room anew before anything is compiled for it', async () => {
    let seen = null; const s = stageOf({ back: async (h) => { seen = h.scene.environment; } }); s.first.views.update(); s.nap.now(); await s.nap.wake();
    expect(seen).toBe(s.made[0].room); expect(seen).not.toBe(s.first.room);
  });
  it('is made once, however many ask, and rests again afterwards', async () => {
    const s = stageOf(); s.nap.now(); await Promise.all([s.nap.wake(), s.nap.wake(), s.nap.wake()]); expect(s.made).toHaveLength(1); await s.nap.wake(); expect(s.made).toHaveLength(1);
    expect(s.nap.now()).toBe(''); await s.nap.wake(); expect(s.made).toHaveLength(2); expect(s.made[0].gone).toBe(true);
  });
  it('stays when it is looked at, drawn without WebGPU, or lost', () => {
    const looked = stageOf({ may: () => 'somebody looks at it' }); expect(looked.nap.now()).toBe('somebody looks at it'); expect(looked.first.gone).toBe(false);
    const gl = stageOf(); gl.first.backend = 'webgl'; expect(gl.nap.now()).not.toBe(''); const lost = stageOf(); lost.first.lost = { api: 'webgpu' }; expect(lost.nap.now()).not.toBe(''); expect(lost.first.gone).toBe(false);
  });
  it('says once that no renderer could be made, waits a while, and tries again', async () => {
    let now = 1000, ok = false; vi.spyOn(performance, 'now').mockImplementation(() => now); const make = vi.fn(async (o) => { if (!ok) throw new Error('no device'); return hostOn(o.canvas); }), s = stageOf({ make }); s.nap.now();
    await expect(s.nap.wake()).rejects.toThrow('no device'); await expect(s.nap.wake()).rejects.toThrow('no device'); expect(make).toHaveBeenCalledTimes(1); expect(s.failed).toHaveBeenCalledTimes(1); expect(s.nap.on).toBe(true); expect(s.tree.root.object3d.parent).toBe(s.first.scene);
    now += 6000; ok = true; await s.nap.wake(); expect(s.nap.on).toBe(false); expect(s.rh.tree).toBe(s.tree);
  });
});

describe('which places rest, and when', () => {
  const place = (mind = {}) => { const p = { nap: { on: false, mind: () => ({ unsaved: false, steps: false, busy: false, ...mind }), now: vi.fn(() => { p.nap.on = true; return ''; }) } }; return p; };
  function studio(places, front = 'hair') { let t = 0; const s = { front }; const naps = createNaps({ handle: (id) => places[id] ?? null, opened: () => Object.keys(places), front: () => s.front, now: () => t }); naps.came(front); return { naps, go(id) { naps.came(id, s.front); s.front = id; }, later(ms) { t += ms; }, resting: (o) => naps.check(o).filter((x) => x.rests).map((x) => x.id) }; }
  it('after ten minutes out of sight, and never the one in front', () => {
    const s = studio({ hair: place(), avatar: place() }); s.go('avatar'); s.later(AFTER - 1); expect(s.resting()).toEqual([]); s.later(1); expect(s.resting()).toEqual(['hair']); s.later(AFTER * 9); expect(s.resting()).toEqual(['hair']);
  });
  it('one that was looked at in between begins anew', () => { const p = { hair: place(), avatar: place() }, s = studio(p); s.go('avatar'); s.later(AFTER - 1); s.go('hair'); s.go('avatar'); s.later(AFTER - 1); expect(s.resting()).toEqual([]); s.later(1); expect(s.resting()).toEqual(['hair']); });
  it('at once when memory runs short', () => { const s = studio({ hair: place(), avatar: place() }); s.go('avatar'); expect(s.resting({ short: true })).toEqual(['hair']); });
  it.each([['unsaved', 'isn’t saved'], ['steps', 'undo'], ['busy', 'under way']])('never with something %s, not even then', (what, says) => {
    const s = studio({ hair: place({ [what]: true }), avatar: place() }); s.go('avatar'); s.later(AFTER * 2); expect(s.resting({ short: true })).toEqual([]); expect(s.naps.check({ short: true })[0].why).toContain(says);
  });
  it('not where something was asked lately, as an agent does', () => { const s = studio({ hair: place(), avatar: place() }); s.go('avatar'); s.later(AFTER * 2); s.naps.asked('hair'); expect(s.resting({ short: true })).toEqual([]); s.later(AFTER); expect(s.resting()).toEqual(['hair']); });
  it('the one in front too, once nobody sees the page', () => { const s = studio({ hair: place() }); s.naps.away(true); s.later(AFTER); expect(s.resting()).toEqual(['hair']); const t = studio({ hair: place() }); t.naps.away(true); t.later(5000); t.naps.away(false); t.later(AFTER * 2); expect(t.resting({ short: true })).toEqual([]); });
  it('one that doesn’t say what it has open stays, and one that fails takes nobody along', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); const bad = place(); bad.nap.now = () => { throw new Error('no'); }; const s = studio({ other: {}, bad, hair: place(), avatar: place() }, 'avatar'); s.later(AFTER); s.naps.check(); s.later(AFTER); expect(s.resting()).toEqual(['hair']);
  });
  it('a module without a stage yet stays', () => { const n = napOf(() => null, () => ({})); expect(n.on).toBe(false); expect(n.now()).not.toBe(''); return expect(n.wake()).resolves.toBeUndefined(); });
});
