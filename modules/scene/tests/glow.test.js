// Which things give light, and where: a lantern that can be lit, a lamp that always glows.
import { describe, it, expect } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { glowOf, isLamp } from '../src/edit/glow.js';

/** A lamp like the engine's items: its flame is shown in the states that name it. */
function lantern({ states, tags = ['prop:lantern'] } = {}) {
  const model = new Group(), body = new Mesh(new BoxGeometry(0.2, 0.3, 0.2), new MeshStandardMaterial()), flame = new Mesh(new BoxGeometry(0.02, 0.04, 0.02), new MeshStandardMaterial({ emissive: '#ffb347' }));
  body.position.y = 0.15; flame.position.set(0, 0.2, 0.05); model.add(body, flame);
  const object3d = new Group(); object3d.position.set(3, 1, 2); object3d.add(model);
  const node = { manifest: { tags }, model, object3d, states, current: states?.[0].name, applyState() { flame.visible = this.states.find((s) => s.name === this.current).show.includes('flame'); } };
  if (states) node.applyState();
  return { node, flame };
}

describe('what gives light', () => {
  it('is told by its tags', () => {
    expect(isLamp(lantern().node)).toBe(true); expect(isLamp({ manifest: { tags: ['furniture:floor-lamp'] } })).toBe(true);
    expect(isLamp({ manifest: { tags: ['prop:lampshade-box'] } })).toBe(false); expect(isLamp({})).toBe(false);
  });
  it('shines where its flame is, in the states that show it, and stays as it was', () => {
    const { node, flame } = lantern({ states: [{ name: 'unlit', show: [] }, { name: 'lit', show: ['flame'] }] }), glow = glowOf(node);
    expect(glow.states).toEqual(['lit']); expect(glow.color).toBe('#ffb347');
    expect(glow.at.toArray().map((v) => +v.toFixed(3))).toEqual([0, 0.2, 0.05]);   // in its own frame, not the room's
    expect(node.current).toBe('unlit'); expect(flame.visible).toBe(false);
  });
  it('always shines when it has no states', () => { expect(glowOf(lantern().node)).toMatchObject({ states: null, color: '#ffb347' }); });
});
