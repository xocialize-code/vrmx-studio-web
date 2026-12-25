// A scene opened as the page opens it, but without its pictures: the specification's own sample rooms.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openWorld } from '../src/scene/world.js';
import { problemOf } from '../src/scene/words.js';

const file = (name) => new Uint8Array(readFileSync(fileURLToPath(new URL(`../../../../vrmx-specification/fixtures-vrmxs/${name}`, import.meta.url))));
const open = (name) => openWorld(file(name), { stubTextures: true });
const run = (world, seconds) => { for (let t = 0; t < seconds; t += 1 / 60) world.step(1 / 60 + 1e-9); };

describe('a scene that is opened', () => {
  it('says what it is and what stands in it', async () => {
    const w = await open('scenes/small-room.vrmxs'), d = w.describe();
    expect(d).toMatchObject({ name: 'Small room', authors: ['Xocialize LLC'], revision: 1, entrance: true, notShown: [], views: [] });
    expect(d.things.map((t) => [t.id, t.kind])).toEqual([['walls', 'model'], ['stool-1', 'item'], ['stool-2', 'item'], ['door', 'item'], ['switch', 'item'], ['sword', 'item']]);
    expect(d.things[1].name).toBe('Stool 1');
    expect(d.things.find((t) => t.id === 'door').state).toBe('locked'); // as the scene has it, not the item's first
    expect(d.triangles).toBeGreaterThan(50);
    expect(d.size.every((v) => v > 0)).toBe(true);
    const { at, facing } = w.entrance();
    expect(at.toArray()).toEqual([0, 0, 3]);
    expect(facing.z).toBeCloseTo(-1); // into the room
  });
  it('gives a thing its own size, however it is turned or scaled', async () => {
    const w = await open('scenes/small-room.vrmxs'), [a, b] = ['stool-1', 'stool-2'].map((id) => w.about(id).size);
    a.forEach((v, i) => expect(b[i]).toBeCloseTo(v * 1.1, 3));
  });
  it('tells things of one name apart', async () => {
    const w = await open('scenes/two-pairs.vrmxs'), names = w.describe().things.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
  });
  it('places a scene in a scene', async () => {
    const d = (await open('scenes/two-pairs.vrmxs')).describe();
    expect(d.things.length).toBeGreaterThan(2);
    expect(new Set(d.things.map((t) => t.id)).size).toBe(d.things.length);
    expect(d.things.every((t) => !t.name.includes('/'))).toBe(true);
  });
});

describe('its things', () => {
  it('do what they offer, and what is connected follows', async () => {
    const w = await open('scenes/small-room.vrmxs'), door = w.thing('door');
    expect(w.moving).toBe(false);
    expect(w.step(1)).toBe(false);
    expect(w.use('stool-1')).toBe(false); // nothing to see happen
    const [offer] = w.about('switch').uses;
    expect(offer).toBeTruthy();
    expect(w.use('switch', offer.verb)).toBe(true);
    expect(door.current).toBe('open'); // by the scene's connection
    expect(w.moving).toBe(true);
    const before = JSON.stringify([...door.objects].filter(Boolean).map((o) => o.matrixWorld.elements));
    run(w, 4);
    expect(w.moving).toBe(false);
    expect(JSON.stringify([...door.objects].filter(Boolean).map((o) => o.matrixWorld.elements))).not.toBe(before);
    w.reset();
    expect(door.current).toBe('locked');
    expect(w.moving).toBe(false);
    expect(JSON.stringify([...door.objects].filter(Boolean).map((o) => o.matrixWorld.elements.map((v) => +v.toFixed(6))))).toBe(JSON.stringify(JSON.parse(before).map((m) => m.map((v) => +v.toFixed(6)))));
  });
  it('take a state by its name, and refuse one they do not have', async () => {
    const w = await open('scenes/small-room.vrmxs');
    expect(w.setState('door', 'open')).toBe(true);
    expect(w.setState('door', 'melted')).toBe(false);
    expect(w.setState('walls', 'open')).toBe(false);
    expect(w.setState('nobody', 'open')).toBe(false);
  });
});

describe('a file that is no good', () => {
  const why = async (bytes) => { try { await openWorld(bytes, { stubTextures: true }); } catch (e) { return problemOf(e); } return null; };
  it('is refused with a reason a person can read', async () => {
    const good = file('scenes/small-room.vrmxs'), bent = good.slice();
    bent[Math.floor(bent.length / 2)] ^= 0xff;
    expect(await why(bent)).toMatch(/damaged/);
    expect(await why(good.slice(0, good.length / 2))).toMatch(/damaged/);
    expect(await why(new TextEncoder().encode('hello'))).toMatch(/not a scene/i);
    expect(await why(file('scenes/project.vrmxs'))).toMatch(/project/);
    expect(await why(new Uint8Array(0))).toBeTruthy();
  });
});
