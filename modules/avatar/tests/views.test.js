// The stage's plain parts: the views, the expressions menu and the appear animation's look.
import { describe, it, expect } from 'vitest';
import { VIEWS, framingOf, expressionMenu, revealLook, rendererChoice } from '../src/stage/views.js';
import { FRAMINGS } from '@/stage/framing.js';

describe('views', () => {
  it('maps each view to a framing the studio kit has', () => {
    for (const v of VIEWS) expect(FRAMINGS[framingOf(v).framing]).toBeTruthy();
    expect(framingOf('side')).toEqual({ framing: 'body', side: 'side' });
    expect(framingOf('nonsense')).toEqual(framingOf('front'));
  });
  it('takes the renderer from the address, else auto', () => {
    expect(rendererChoice('webgl')).toBe('webgl');
    expect(rendererChoice('webgpu')).toBe('webgpu');
    expect(rendererChoice('x')).toBe('auto');
  });
});

describe('the expressions menu', () => {
  it('lists Neutral first, the presets the character has in order, then its own, and never Blink', () => {
    const m = expressionMenu(['blink', 'sad', 'happy', 'aa', 'wink_custom', 'neutral']);
    expect(m.map((x) => x.value)).toEqual(['neutral', 'happy', 'sad', 'aa', 'wink_custom']);
    expect(m[0].label).toBe('Neutral');
  });
  it('has Neutral alone for a model without expressions', () => {
    expect(expressionMenu([])).toEqual([{ value: 'neutral', label: 'Neutral' }]);
  });
});

describe('the appear animation\'s look', () => {
  it('glows on the dark stage and is drawn normally on the light one', () => {
    expect(revealLook({ dark: true }).blending).toBe('additive');
    expect(revealLook({ dark: false }).blending).toBe('normal');
    expect(revealLook({ dark: true, wire: '#123456', band: '#abcdef' })).toEqual({ wireColor: '#123456', bandColor: '#abcdef', blending: 'additive' });
  });
});
