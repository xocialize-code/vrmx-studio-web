import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import { LookRound } from '../src/stage/lookRound.js';

/** A pointer over the picture, as the browser tells of it. */
function hand() {
  const element = Object.assign(new EventTarget(), { clientHeight: 600 }), camera = new PerspectiveCamera(50), look = new LookRound(camera, /** @type {any} */ (element));
  const say = (/** @type {string} */ type, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ buttons) => element.dispatchEvent(Object.assign(new Event(type), { pointerId: 1, button: 0, buttons, clientX: x, clientY: y }));
  look.start(); return { look, say };
}

describe('looking round', () => {
  it('turns while the button is held, and no longer', () => {
    const { look, say } = hand();
    say('pointerdown', 100, 100, 1); say('pointermove', 150, 100, 1);
    const yaw = look.yaw; expect(yaw).toBeGreaterThan(0.05);
    say('pointerup', 150, 100, 0); say('pointermove', 400, 300, 0);
    expect(look.yaw).toBe(yaw);
  });
  it('stops as well when the page never heard that the button was let go', () => {
    const { look, say } = hand();
    say('pointerdown', 100, 100, 1); say('pointermove', 400, 300, 0); say('pointermove', 500, 400, 0);
    expect(Math.hypot(look.yaw, look.pitch)).toBe(0);
  });
});
