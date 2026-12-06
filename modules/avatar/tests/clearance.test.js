// The clearance check (phase 1 step 6, plan §5, decision 10): the worn hair measured against the head on the character
// as drawn, held to the hair as made on Spec, and pushed out by the least change to its fit, as one undo step.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCharacterStore } from '../src/character/store.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const lib = fileURLToPath(new URL('../../../src/assets/library/hair/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const preset = (id) => new Uint8Array(readFileSync(`${lib}${id}/item.vrmxw`));

async function wearing(id) {
  const store = createCharacterStore({ spec: async () => specVrm, now: () => 1000 });
  await store.newCharacter();
  await store.wearHair(preset(id));
  return store;
}

describe('the clearance check', () => {
  it('finds nothing inside a preset as made, nor after the head is reshaped (the hair follows it)', async () => {
    const store = await wearing('very-long-dark');
    const r = await store.hairClearance();
    expect(r.measured).toBeGreaterThan(1000);
    expect(r.inside).toBe(0);
    store.setEdits([['face.headShape', 'square'], ['face.shapes.headWidth', 1]], 'Face: square');
    expect((await store.hairClearance()).inside).toBe(0);
    // nothing to push: no step
    const steps = store.state.history.undo.length;
    expect((await store.pushHairOut()).changed).toBe(false);
    expect(store.state.history.undo.length).toBe(steps);
  }, 60000);

  it('finds the hair a fit sinks, on the top of the head, and pushes it out in one undo step', async () => {
    const store = await wearing('swept-auburn');
    await store.setHairFit({ up: -0.006, turn: 2 }, { label: 'Hair fit: move' });
    const r = await store.hairClearance();
    expect(r.inside).toBeGreaterThan(100);
    expect(r.deepest).toBeGreaterThan(0.003);
    expect(r.points.length).toBe(r.inside * 3);
    expect(r.out[1]).toBeGreaterThan(0.9); // straight up from the head's centre
    const steps = store.state.history.undo.length;
    const pushed = await store.pushHairOut();
    expect(pushed).toMatchObject({ changed: true, cleared: true });
    expect(pushed.after.inside).toBe(0);
    expect(store.state.history.undo.length).toBe(steps + 1);
    expect(store.state.history.undo.at(-1)).toBe('Hair fit: Push it out');
    expect((await store.hairClearance()).inside).toBe(0);
    store.undo();
    expect(store.state.hair.adjust).toEqual({ up: -0.006, turn: 2 });
    expect((await store.hairClearance()).inside).toBe(r.inside);
  }, 60000);

  it('brings a hair moved far down back up rather than making it larger (the hand test, 2026-12-06)', async () => {
    const store = await wearing('long-bangs');
    await store.setHairFit({ up: -0.03 }, { label: 'Hair fit: move' });
    expect((await store.hairClearance()).inside).toBeGreaterThan(100);
    const pushed = await store.pushHairOut();
    expect(pushed).toMatchObject({ changed: true, cleared: true });
    expect(['move', 'ease']).toContain(pushed.lever);
    expect(store.state.hair.adjust?.size ?? 1).toBe(1);
    expect(store.state.hair.adjust?.up ?? 0).toBeGreaterThan(-0.03);
    expect((await store.hairClearance()).inside).toBe(0);
  }, 60000);

  it('does not count what is inside the head as made (a ponytail\'s root) or the inner walls of strands', async () => {
    const store = await wearing('long-black');
    const r = await store.hairClearance();
    expect(r.inside).toBe(0);
    // a sunk strand's inner wall faces the skin: counted apart
    const sunk = await store.hairClearance({ size: 0.95 });
    expect(sunk.inside).toBeGreaterThan(0);
    expect(sunk.hidden).toBeGreaterThan(0);
  }, 60000);

  it('measures nothing without hair', async () => {
    const store = createCharacterStore({ spec: async () => specVrm, now: () => 1000 });
    await store.newCharacter();
    expect(await store.hairClearance()).toBe(null);
  });
});
