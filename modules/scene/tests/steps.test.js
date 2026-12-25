// What the page's menus do, through useFurnish itself: Copy and Paste, and saving to a host. The picture and the view are stand-ins.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { reactive } from 'vue';
import { Quaternion, Ray, Vector3 } from 'three';
import { openWorld, worldOf } from '../src/scene/world.js';
import { useFurnish } from '../src/useFurnish.ts';

const spec = (name) => new Uint8Array(readFileSync(fileURLToPath(new URL(`../../../../vrmx-specification/${name}`, import.meta.url))));
/** The small room, open on a page without a picture. */
async function page(host = {}) {
  const world = await openWorld(spec('fixtures-vrmxs/scenes/small-room.vrmxs'), { stubTextures: true }), ui = reactive({ notice: '', kept: '' }), from = reactive({ id: null, own: true, fresh: false, name: 'Small room' });
  const at = { chosen: null }, down = new Ray(new Vector3(1, 3, 1), new Vector3(0, -1, 0));
  const furnish = useFurnish({
    stage: () => ({ edited() {}, pose: () => ({ position: new Vector3(0, 1.6, 4), quaternion: new Quaternion() }), rayAt: () => down, rayAhead: () => down }), world: () => world, host: reactive(host), ui, from,
    chosen: () => (at.chosen ? { id: at.chosen } : null), choose: (id) => { at.chosen = id; }, told() {}, walking: () => false, picture: async () => new Blob([new Uint8Array([1, 2, 3])]), ask: async () => 'yes',
  });
  furnish.open(world); return { world, furnish, ui, from, at, things: () => world.things.length };
}

describe('the page’s own steps', () => {
  it('copies a thing and pastes it, more than once, and into another scene', async () => {
    const a = await page(), n = a.things(); a.at.chosen = 'stool-1';
    expect(a.furnish.copy()).toBe(true); expect(a.furnish.hasClip.value).toBe(true);
    const one = await a.furnish.paste(); expect(a.ui.notice).toContain('is copied'); expect(typeof one).toBe('string'); expect(a.things()).toBe(n + 1); expect(a.at.chosen).toBe(one);
    expect(await a.furnish.paste()).not.toBe(one); expect(a.things()).toBe(n + 2);
    a.furnish.undo(); a.furnish.undo(); expect(a.things()).toBe(n); expect(a.furnish.past.value.undo).toBe(null);
    // the clipboard outlives the scene
    const b = (await page()).world; a.furnish.close(); a.furnish.open(b); expect(a.furnish.hasClip.value).toBe(true);
  });
  it('hands the host one file to save, and knows afterwards that it is saved', async () => {
    const got = [], a = await page({ author: async () => 'A. Maker', save: async (o) => { got.push(o); return { saved: 'My room', id: 'yours:1' }; } });
    a.at.chosen = 'stool-1'; a.furnish.duplicate(); expect(a.furnish.unsaved.value).toBe(true);
    expect(await a.furnish.save()).toEqual({ saved: 'My room', id: 'yours:1' }); expect(a.furnish.unsaved.value).toBe(false); expect(a.from.id).toBe('yours:1'); expect(got[0].over).toBe(null);
    expect(got[0].authors.at(-1)).toBe('A. Maker');
    const again = await openWorld(Uint8Array.from(atob(got[0].base64), (c) => c.charCodeAt(0)), { stubTextures: true }); expect(again.things.length).toBe(a.things());
    a.furnish.rename('stool-1', 'By the window'); await a.furnish.save(); expect(got[1].over).toBe('yours:1');
  });
  it('names the scene, before anything else was changed too, and the name outlives a step back', async () => {
    const a = await page(); a.furnish.setName('  By the sea '); expect(a.world.describe().name).toBe('By the sea'); expect(a.furnish.unsaved.value).toBe(true);
    a.at.chosen = 'stool-1'; a.furnish.duplicate(); a.furnish.setName('The harbour'); a.furnish.undo(); expect(a.world.describe().name).toBe('The harbour');
  });
  it('begins a new scene with light, an entrance and ground to stand on', async () => {
    const { furnish } = await page(), d = furnish.fresh('Mine'), w = await worldOf({ doc: d, files: new Map(), prefabs: new Map() }, { stubTextures: true });
    expect(d.nodes.map((n) => n.type)).toEqual(['Node3D', 'Environment', 'Collider', 'DirectionalLight', 'Marker']); expect(new Set(d.nodes.map((n) => n.id)).size).toBe(5);
    const g = d.nodes.find((n) => n.type === 'Collider'); expect(g.transform.p[1] + g.props.size[1] / 2).toBe(0); expect(w.describe().notShown).toEqual([]); expect(w.things.length).toBe(0);
  });
  it('says what a host couldn’t do, and stays unsaved', async () => {
    const a = await page({ author: async () => 'A. Maker', save: async () => ({ failed: 'the disk is full' }) }); a.at.chosen = 'stool-1'; a.furnish.remove();
    expect((await a.furnish.save()).failed).toBe('the disk is full'); expect(a.ui.notice).toContain('the disk is full'); expect(a.furnish.unsaved.value).toBe(true);
  });
});
