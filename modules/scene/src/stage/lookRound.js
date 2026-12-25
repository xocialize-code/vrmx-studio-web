// Looking round from where one stands: a drag turns the head, the wheel and the arrow keys (or W A S D) take one a few
// steps at the same height. Nothing is in the way yet: walking with a body, doors and chairs comes with Spec.
import { Euler, Quaternion, Vector3 } from 'three';
import { turnsOf } from './views.js';

const KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] }, TURNS = { ArrowLeft: 1, ArrowRight: -1 };
/** Metres and radians in a second, and how soon a step comes to speed. */
const SPEED = 1.7, TURN = 1.3, SOON = 9, UP = (85 * Math.PI) / 180;

export class LookRound {
  /** @param {import('three').PerspectiveCamera} camera @param {HTMLElement} element @param {{ onUse?: () => void }} [o] onUse: the person took over */
  constructor(camera, element, { onUse = () => {} } = {}) {
    this.camera = camera; this.element = element; this.onUse = onUse; this.enabled = false;
    this.yaw = this.pitch = 0; this.held = new Set(); this.pace = [0, 0, 0]; this.pointers = new Map(); this.changed = false;
    this.off = [];
    const on = (/** @type {any} */ to, /** @type {string} */ name, /** @type {any} */ fn, /** @type {any} */ o) => { to.addEventListener(name, fn, o); this.off.push(() => to.removeEventListener(name, fn, o)); };
    on(element, 'pointerdown', (e) => { if (!this.enabled || e.button > 0) return; this.pointers.set(e.pointerId, [e.clientX, e.clientY]); element.setPointerCapture?.(e.pointerId); });
    on(element, 'pointermove', (e) => {
      const was = this.pointers.get(e.pointerId); if (!this.enabled || !was) return;
      if (!e.buttons) { this.pointers.delete(e.pointerId); return; }   // it was let go where the page didn't hear of it, such as over another window
      const k = (this.camera.fov * Math.PI) / 180 / Math.max(1, element.clientHeight); // what is under the pointer stays under it
      this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
      this.turn((e.clientX - was[0]) * k, (e.clientY - was[1]) * k); this.onUse();
    });
    for (const n of ['pointerup', 'pointercancel']) on(element, n, (e) => this.pointers.delete(e.pointerId));
    on(element, 'wheel', (e) => { if (!this.enabled) return; e.preventDefault(); this.go(0, Math.max(-0.6, Math.min(0.6, -e.deltaY * 0.004))); this.onUse(); }, { passive: false });
  }
  /** Take over from where the camera is. */
  start() { Object.assign(this, turnsOf(this.camera.quaternion)); this.pitch = Math.max(-UP, Math.min(UP, this.pitch)); this.enabled = true; this.pace = [0, 0, 0]; }
  stop() { this.enabled = false; this.held.clear(); this.pointers.clear(); this.pace = [0, 0, 0]; }
  turn(yaw, pitch) { this.yaw += yaw; this.pitch = Math.max(-UP, Math.min(UP, this.pitch + pitch)); this.camera.quaternion.copy(new Quaternion().setFromEuler(new Euler(this.pitch, this.yaw, 0, 'YXZ'))); this.changed = true; }
  /** Metres to the right and ahead, on the level. */
  go(right, ahead) { this.camera.position.add(new Vector3(right * Math.cos(this.yaw) - ahead * Math.sin(this.yaw), 0, -right * Math.sin(this.yaw) - ahead * Math.cos(this.yaw))); this.changed = true; }
  /** A key went down or up. → whether it is one of these. */
  key(code, down) { if (!this.enabled || !(KEYS[code] || TURNS[code])) return false; if (down) { this.held.add(code); this.onUse(); } else this.held.delete(code); return true; }
  release() { this.held.clear(); }
  /** → whether the camera moved since the last time */
  update(dt) {
    if (!this.enabled) return false;
    const want = [0, 0, 0];
    for (const c of this.held) { if (KEYS[c]) { want[0] += KEYS[c][0]; want[1] += KEYS[c][1]; } else want[2] += TURNS[c]; }
    const n = Math.hypot(want[0], want[1]) || 1, to = [(want[0] / n) * SPEED, (want[1] / n) * SPEED, want[2] * TURN], k = 1 - Math.exp(-SOON * dt);
    this.pace = this.pace.map((v, i) => (Math.abs(to[i] - v) < 1e-3 ? to[i] : v + (to[i] - v) * k));
    if (this.pace[0] || this.pace[1]) this.go(this.pace[0] * dt, this.pace[1] * dt);
    if (this.pace[2]) this.turn(this.pace[2] * dt, 0);
    const was = this.changed; this.changed = false; return was;
  }
  dispose() { for (const f of this.off) f(); }
}
