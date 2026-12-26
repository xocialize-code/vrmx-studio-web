// Furnishing as the page does it, without a picture: the specification's own rooms and items.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three';
import { readZip } from '@vrmxa-core/zip.js';
import { openWorld, worldOf } from '../src/scene/world.js';
import { emptyScene, Furnishing, matrixAt, turnOf } from '../src/edit/furnish.js';

const spec = (name) => new Uint8Array(readFileSync(fileURLToPath(new URL(`../../../../vrmx-specification/${name}`, import.meta.url))));
const stub = { stubTextures: true };
async function room() { const world = await openWorld(spec('fixtures-vrmxs/scenes/small-room.vrmxs'), stub), said = []; return { world, said, f: new Furnishing(world, { onChange: (c) => said.push(c) }) }; }
const place = (w, id) => w.tree.find(id).object3d.getWorldPosition(new Vector3()).toArray().map((v) => +v.toFixed(4));
/** The live scene as the document has it: every node there, at its place, in its state, and nothing else. */
function agrees(world) {
  const { doc, tree } = world, live = tree.all().filter((n) => !n.id.startsWith('scene-page:') && !n.id.includes('/'));
  expect(live.map((n) => n.id).sort()).toEqual(doc.nodes.map((n) => n.id).sort());
  for (const n of doc.nodes) {
    const l = tree.find(n.id);
    expect(l.parent.id === n.parent || (n.parent === undefined && l.parent === tree.root)).toBe(true);
    (n.transform?.p ?? [0, 0, 0]).forEach((v, i) => expect(l.object3d.position.toArray()[i]).toBeCloseTo(v, 5));
    (n.transform?.q ?? [0, 0, 0, 1]).forEach((v, i) => expect(l.object3d.quaternion.toArray()[i]).toBeCloseTo(v, 5));
    if (n.type === 'Item') expect(l.current ?? null).toBe(n.props?.state ?? l.states[0]?.name ?? null);
  }
  const order = doc.nodes.map((n) => n.id).filter((id) => world.thing(id));
  expect(world.things.map((n) => n.id).filter((id) => !id.includes('/'))).toEqual(order);
}

describe('a scene that is furnished', () => {
  it('moves, turns and puts back', async () => {
    const { world, f } = await room(), before = f.text();
    agrees(world);
    f.move([{ id: 'stool-1', matrix: matrixAt([1.23456, 0, -0.5], 90) }], 'Move Stool 1');
    expect(place(world, 'stool-1')).toEqual([1.235, 0, -0.5]);
    expect(turnOf(world.tree.find('stool-1').object3d.matrixWorld)).toBeCloseTo(90, 1);
    expect(f.history.undo).toBe('Move Stool 1');
    agrees(world);
    expect(f.move([{ id: 'stool-1', matrix: matrixAt([1.235, 0, -0.5], 90) }], 'Move Stool 1')).toBe(false); // nowhere else: no step
    f.undo(); agrees(world);
    expect(f.text()).toBe(before);
    f.redo(); agrees(world);
    expect(place(world, 'stool-1')[0]).toBe(1.235);
  });
  it('copies and removes, with what hangs on a thing', async () => {
    const { world, f } = await room(), many = world.things.length;
    const [copy] = f.duplicate(['stool-1'], 'Duplicate Stool 1');
    expect(world.things.length).toBe(many + 1); agrees(world);
    expect(world.describe().things.filter((t) => /^Stool/.test(t.name)).map((t) => t.name).sort()).toEqual(['Stool 1', 'Stool 2', 'Stool 3']);
    f.remove([copy, 'stool-2']); expect(world.things.length).toBe(many - 1); agrees(world);
    f.undo(); expect(world.things.length).toBe(many + 1); agrees(world);
    f.undo(); expect(world.things.length).toBe(many); agrees(world);
  });
  it('keeps the wires of what goes and comes back', async () => {
    const { world, f } = await room();
    f.remove(['switch']); agrees(world);
    expect(f.doc.connections.length).toBe(0);
    f.undo(); agrees(world);
    const [offer] = world.about('switch').uses;
    expect(world.use('switch', offer.verb)).toBe(true);
    expect(world.thing('door').current).toBe('open');
    f.remove(['door']); f.undo(); // the door is another one now
    agrees(world);
  });
  it('remembers what somebody opened, as one step for all that it moved', async () => {
    const { world, f } = await room(), was = f.text(), [offer] = world.about('switch').uses;
    world.use('switch', offer.verb);
    expect(f.keepStates('Use Switch')).toBe(true);
    agrees(world);
    expect(f.node('door').props.state).toBe('open');
    expect(f.unsaved(false)).toBe(false); // no loss in somebody else's scene
    expect(f.unsaved(true)).toBe(true);
    f.undo(); agrees(world);
    expect(world.thing('door').current).toBe('locked');
    expect(f.text()).toBe(was);
  });
  it('takes files in and places them', async () => {
    const world = await worldOf({ doc: emptyScene('Mine'), files: new Map() }, stub), f = new Furnishing(world);
    agrees(world);
    expect(world.things.length).toBe(0);
    const { world: other, f: theirs } = await room(), stool = theirs.doc.assets.find((a) => a.id === theirs.node('stool-1').asset), bytes = other.files.get(stool.ref);
    const ref = await f.take({ bytes, ext: 'vrmxi' });
    expect(ref).toBe(stool.ref); // by its content, as in any scene
    const id = f.place(ref, { name: 'Stool', matrix: matrixAt([1, 0, 2], 45), made: { model: 'm', settings: { height: '60cm' } } });
    agrees(world);
    expect(f.madeFrom(id)).toEqual({ model: 'm', settings: { height: '60cm' } });
    expect(f.history.undo).toBe('Add Stool');
    f.undo(); agrees(world); expect(f.doc.assets).toEqual([]);
    f.redo(); agrees(world); expect(world.things.length).toBe(1);
    await expect(f.take({ bytes: new Uint8Array([1, 2, 3]), ext: 'vrmxi' })).rejects.toThrow();
    await expect(f.take({ bytes, ext: 'vrmxs' })).rejects.toThrow(/Open it/);
    expect(world.files.size).toBe(1);
  });
  it('pastes from another scene, files and all', async () => {
    const { f: from } = await room(), world = await worldOf({ doc: emptyScene(), files: new Map() }, stub), f = new Furnishing(world);
    const clip = from.copy(['door', 'switch']), ids = await f.paste(clip, from.filesOf(clip), 'Paste 2 Objects');
    agrees(world); expect(ids.length).toBe(2); expect(f.doc.connections.length).toBe(1);
    const [door, sw] = ids; world.use(sw); expect(world.thing(door).current).toBe('open');
  });
  it('is saved as a file that opens the same', async () => {
    const { world, f } = await room();
    f.move([{ id: 'stool-1', matrix: matrixAt([-1, 0, 1], 15) }], 'Move');
    f.remove(['sword']);
    const { bytes, keys } = await f.pack({ name: 'My Room', authors: ['A Person'], id: crypto.randomUUID() });
    const again = await openWorld(bytes, stub), d = again.describe();
    expect(d).toMatchObject({ name: 'My Room', authors: ['A Person'], revision: 1 });
    expect(again.files.size).toBe(new Set(f.doc.assets.map((a) => a.ref)).size); // the sword's isn't there any more
    expect(d.things.map((t) => t.id)).toEqual(world.describe().things.map((t) => t.id));
    expect(place(again, 'stool-1')).toEqual([-1, 0, 1]);
    expect(again.doc.origin.source).toBe('Small room, by Xocialize LLC');
    expect(f.unsaved(true)).toBe(true); f.keep(keys); expect(f.unsaved(true)).toBe(false);
    const second = await openWorld((await f.pack({ name: 'My Room', authors: ['A Person'] })).bytes, stub);
    expect(second.doc.id).toBe(keys.id); expect(second.describe().revision).toBe(2);
    world.thing('door').manifest.meta.allowRedistribution = undefined;   // as most files are: nothing said, not allowed
    expect(f.held(['A Person']).length).toBeGreaterThan(0); expect(f.held(['Xocialize LLC'])).toEqual([]);
  });
  it('is packed without making its files smaller for a check, with the same in it', async () => {
    const { f } = await room(), o = { name: 'My Room', authors: ['A Person'] }, small = await f.pack(o), quick = await f.pack({ ...o, packed: false }), of = (/** @type {Uint8Array} */ b) => new Map(readZip(b).map((e) => [e.name, e]));
    const a = of(small.bytes), b = of(quick.bytes); expect([...b.keys()]).toEqual([...a.keys()]);
    for (const [name, e] of b) { expect(e.method).toBe(0); if (name !== 'vrmxs.json') expect(e.data).toEqual(a.get(name).data); }   // the scene itself says when it was saved
    expect([...a.values()].some((e) => e.method === 8)).toBe(true); expect(quick.bytes.length).toBeGreaterThan(small.bytes.length);
  });
  it('sets a light with a slider in one step', async () => {
    const { world, f } = await room(), id = f.add('PointLight', { name: 'Light', matrix: matrixAt([0, 2, 0]), props: { intensity: 5 } });
    agrees(world);
    f.begin(); for (const v of [6, 7, 8]) f.set(id, { intensity: v }, 'Brightness'); f.end();
    expect(world.tree.find(id).props.intensity).toBe(8);
    f.undo(); expect(world.tree.find(id).props.intensity).toBe(5);
    f.undo(); expect(world.tree.find(id)).toBe(null); agrees(world);
  });
});
