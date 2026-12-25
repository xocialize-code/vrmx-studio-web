import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import { LookRound } from '../src/stage/lookRound.js';

/** A pointer over the picture, as the browser tells of it. */
function hand() {
  const element = Object.assign(new EventTarget(), { clientHeight: 600 }), camera = new PerspectiveCamera(50), look = new LookRound(camera, /** @type {any} */ (element));
  const say = (/** @type {string} */ type, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ buttons, at = 0) => element.dispatchEvent(Object.assign(Object.defineProperty(new Event(type), 'timeStamp', { value: at }), { pointerId: 1, button: 0, buttons, clientX: x, clientY: y }));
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
  it('hears of a quick drag when it is over already, and WebKit names no button any more', () => {
    const { look, say } = hand();
    say('pointerdown', 100, 100, 0, 1000); say('pointermove', 180, 100, 0, 1040); say('pointerup', 180, 100, 0, 1050);
    expect(look.yaw).toBeGreaterThan(0.1);
  });
  it('stops as well when the page never heard that the button was let go', () => {
    const { look, say } = hand();
    say('pointerdown', 100, 100, 1, 0); say('pointermove', 110, 100, 1, 500); const held = look.yaw;
    say('pointermove', 110, 100, 0, 900); say('pointermove', 400, 300, 0, 1200); say('pointermove', 500, 400, 1, 1300);
    expect([look.yaw, Math.abs(look.pitch)]).toEqual([held, 0]);
  });
});
