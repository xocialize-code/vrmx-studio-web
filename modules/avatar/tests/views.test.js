// The stage's plain parts: the views, the expressions menu and the appear animation's look.
import { describe, it, expect } from 'vitest';
import { VIEWS, framingOf, closeOn, expressionMenu, stateOfValue, revealLook, rendererChoice } from '../src/stage/views.js';
import { FRAMINGS, STAGE_FOV, cameraFor } from '@/stage/framing.js';

describe('views', () => {
  it('maps each view to a framing the studio kit has', () => {
    for (const v of VIEWS) expect(FRAMINGS[framingOf(v).framing]).toBeTruthy();
    expect(framingOf('side')).toEqual({ framing: 'body', side: 'side' });
    expect(framingOf('nonsense')).toEqual(framingOf('front'));
  });
  it('shows one part whole and near, a wide one and a high one, on a narrow stage and a wide one', () => {
    const half = Math.tan((STAGE_FOV * Math.PI) / 360);
    for (const box of [{ min: [-0.6, 1, -0.1], max: [0.6, 1.4, 0.1] }, { min: [-0.2, 0.1, -0.2], max: [0.2, 1.1, 0.2] }]) for (const aspect of [0.8, 1.6]) for (const side of ['front', 'back']) {
      const c = cameraFor({ box }, closeOn(box, aspect, side), side), up = half * c.distance, out = up * aspect, middle = (box.min[1] + box.max[1]) / 2;
      expect(Math.sign(c.position[2])).toBe(side === 'back' ? -1 : 1);
      expect(up).toBeGreaterThan((box.max[1] - box.min[1]) / 2 + Math.abs(c.target[1] - middle)); // all of its height
      expect(out).toBeGreaterThan((box.max[0] - box.min[0]) / 2); // and its width
      expect(Math.min(up / ((box.max[1] - box.min[1]) / 2), out / ((box.max[0] - box.min[0]) / 2))).toBeLessThan(1.2); // and no further away than that takes
    }
  });
  it('takes the renderer from the address, else auto', () => {
    expect(rendererChoice('webgl')).toBe('webgl');
    expect(rendererChoice('webgpu')).toBe('webgpu');
    expect(rendererChoice('x')).toBe('auto');
  });
});

describe('the expressions menu', () => {
  it('lists the seven states first, then the shapes the character has for checking, then its own, and never Blink', () => {
    const m = expressionMenu(['blink', 'sad', 'happy', 'aa', 'wink_custom', 'neutral', 'love', 'blinkLeft']);
    expect(m.map((x) => x.value)).toEqual(['state:default', 'state:happy', 'state:angry', 'state:sad', 'state:confused', 'state:love', 'state:scared', 'aa', 'blinkLeft', 'wink_custom']);
    expect(m[0]).toEqual({ value: 'state:default', label: 'Default', group: 'States' });
    expect(stateOfValue('state:love')).toBe('love');
    expect(stateOfValue('aa')).toBe(null);
  });
  it('has the seven states for a model without expressions', () => {
    expect(expressionMenu([]).map((x) => x.label)).toEqual(['Default', 'Happy', 'Angry', 'Sad', 'Confused', 'Love', 'Scared']);
  });
});

describe('the appear animation\'s look', () => {
  it('glows on the dark stage and is drawn normally on the light one', () => {
    expect(revealLook({ dark: true }).blending).toBe('additive');
    expect(revealLook({ dark: false }).blending).toBe('normal');
    expect(revealLook({ dark: true, wire: '#123456', band: '#abcdef' })).toEqual({ wireColor: '#123456', bandColor: '#abcdef', blending: 'additive' });
  });
});
