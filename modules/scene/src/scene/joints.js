// Doors and drawers that an item hangs on a joint instead of moving them with an animation (VRMX-I §6), where there is no
// physics: each part goes to where the state's motor would take it, eased, with nothing to push against. The VRMX Engine
// does it with its physics as soon as there is some.
import { Matrix4, Quaternion, Vector3 } from 'three';

/** The share of what is left that a part covers in a second is 1 - e^-RATE. */
const RATE = 7;
const _a = new Matrix4(), _b = new Matrix4(), _q = new Quaternion(), _v = new Vector3();

export class Joints {
  /** @param {any} node an Item node of the engine's */
  constructor(node) {
    this.node = node;
    const root = node.object3d;
    root.updateWorldMatrix(true, true);
    const inItem = (/** @type {any} */ o) => new Matrix4().copy(root.matrixWorld).invert().multiply(o.matrixWorld);
    /** @type {any[]} */ this.all = (node.manifest.joints ?? []).flatMap((/** @type {any} */ def) => {
      const part = node.part(def.body);
      return part && ['hinge', 'slider'].includes(def.type) ? [{ def, part, rest: inItem(part), at: 0, goal: def.motor?.target ?? 0 }] : [];
    });
    for (const j of this.all) j.on = this.all.find((o) => o.def.body === j.def.to) ?? null;
    const depth = (/** @type {any} */ o) => { let n = 0; for (let p = o; p; p = p.parent) n++; return n; };
    this.all.sort((a, b) => depth(a.part) - depth(b.part)); // a part inside another moves after it
    this.settle();
  }

  /** Where the state has a joint, within its limits. A state that doesn't name it leaves it as it was. */
  target(j) {
    const set = this.node.state(this.node.current)?.joints?.[j.def.name];
    if (set !== undefined && j.def.motor) j.goal = set;
    const { min = -Infinity, max = Infinity } = j.def.limits ?? {};
    return Math.min(max, Math.max(min, j.goal));
  }
  /** Whether a part is still on its way. */
  get moving() { return this.all.some((j) => this.target(j) !== j.at); }
  /** Every part where its state has it, at once. */
  settle() { for (const j of this.all) j.at = this.target(j); this.pose(); }
  /** @param {number} dt seconds */
  step(dt) {
    if (!this.moving) return;
    for (const j of this.all) { const to = this.target(j), left = to - j.at; j.at = Math.abs(left) < 1e-4 ? to : j.at + left * (1 - Math.exp(-RATE * dt)); }
    this.pose();
  }

  /** How far a joint has moved its part, in the item's frame; the part it hangs on takes it along. */
  moved(j, depth = 0) {
    const axis = new Vector3(...j.def.axis).normalize(), anchor = new Vector3(...(j.def.anchor ?? [0, 0, 0])), m = new Matrix4();
    if (j.def.type === 'slider') m.makeTranslation(axis.multiplyScalar(j.at));
    else m.makeTranslation(anchor).multiply(_a.makeRotationFromQuaternion(_q.setFromAxisAngle(axis, j.at))).multiply(_b.makeTranslation(_v.copy(anchor).negate()));
    return j.on && depth < 16 ? this.moved(j.on, depth + 1).multiply(m) : m;
  }
  pose() {
    const root = this.node.object3d;
    for (const j of this.all) {
      const pose = this.moved(j).multiply(j.rest);
      j.part.parent.updateWorldMatrix(true, false);
      const parent = new Matrix4().copy(root.matrixWorld).invert().multiply(j.part.parent.matrixWorld);
      parent.invert().multiply(pose).decompose(j.part.position, j.part.quaternion, j.part.scale);
      j.part.updateMatrixWorld(true);
    }
  }
}
