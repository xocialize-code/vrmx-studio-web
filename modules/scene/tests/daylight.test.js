import { describe, it, expect } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { clock, daylight, hourOf, setHour, STEP } from '../src/edit/daylight.js';
import { emptyScene, Furnishing } from '../src/edit/furnish.js';
import { worldOf } from '../src/scene/world.js';

const shines = (hour) => new Vector3(0, 0, -1).applyQuaternion(new Quaternion().fromArray(daylight(hour).sun.q));
describe('the time of day', () => {
  it('has the sun rise in the east and set in the west, always from above', () => {
    expect(shines(8).x).toBeLessThan(-0.3); expect(shines(17).x).toBeGreaterThan(0.3); expect(Math.abs(shines(12.5).x)).toBeLessThan(0.05);
    for (let h = 0; h <= 24; h += STEP) { const d = daylight(h); expect(shines(h).y).toBeLessThan(-0.1); expect(Math.hypot(...d.sun.q)).toBeCloseTo(1, 5); }
    expect(daylight(12).sun.props.intensity).toBeGreaterThan(daylight(23).sun.props.intensity * 5);
  });
  it('is read back from the light alone', async () => {
    const w = await worldOf({ doc: emptyScene(), files: new Map() }, { stubTextures: true }), f = new Furnishing(w), read = () => hourOf(f.first('DirectionalLight'), f.first('Environment'));
    expect(read()).toBe(null);
    for (const h of [6.25, 8, 12.5, 18.75]) { setHour(f, h); expect(read()).toBe(h); }
    expect(w.tree.all().filter((n) => n.type === 'Environment').length).toBe(1);
    f.set(f.first('DirectionalLight').id, { intensity: 9 }, 'Sun'); expect(read()).toBe(null);
    f.undo(); expect(read()).toBe(18.75);
  });
  it('is one step however far the slider goes', async () => {
    const w = await worldOf({ doc: emptyScene(), files: new Map() }, { stubTextures: true }), f = new Furnishing(w), was = f.text();
    f.begin(); for (let h = 8; h < 20; h += STEP) setHour(f, h); f.end();
    expect(w.tree.all().filter((n) => n.type === 'Environment' && !n.id.startsWith('scene-page')).length).toBe(1);
    f.undo(); expect(f.text()).toBe(was); expect(f.history.undo).toBe(null);
  });
  it('is said as people say it', () => { expect([0, 6.25, 12, 12.5, 18.75, 24].map(clock)).toEqual(['12:00 AM', '6:15 AM', '12:00 PM', '12:30 PM', '6:45 PM', '12:00 AM']); });
});
