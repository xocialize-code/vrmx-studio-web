// The hands on the stage: what is chosen is moved by dragging it and turned by the ring round it. Nothing is written down
// while it is under way; when it is let go, the page gets where everything is now, as one step (`onMoved`).
//
//   hands.take(node | null)      what is chosen now;  hands.marks(on)   lights and the way in, which have no shape, get a sign
//   hands.nudge([x, z]), hands.turnBy(degrees), hands.raise(metres)      the same with keys
//   hands.busy                   something is held: the camera has to wait
//
// The rules of where a thing may stand are in edit/placing.js.
import { letGo } from './letGo.js';
import { BufferGeometry, CircleGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, Plane, Quaternion, Raycaster, RingGeometry, Shape, ShapeGeometry, SphereGeometry, Vector2, Vector3 } from 'three';
import { Placing, placementOf } from '../edit/placing.js';
import { turnOf } from '../edit/furnish.js';

const UP = new Vector3(0, 1, 0), ACCENT = 0x5b9dff;
/** The steps of a turn, degrees, and how near to the ring a press counts as on it, pixels. */
const TURN = 15, REACH = 11;
/** A press that moves less than this is a click, pixels. */
const STILL = 4;

/**
 * @param {{ host: HTMLElement, canvas: HTMLCanvasElement, camera: any, shown: (c: any) => Color, getWorld: () => any, pick: (x: number, y: number) => any, may: () => boolean, fixed: (node: any) => boolean,
 *   onLive: () => void, onMoved: (list: { id: string, matrix: Matrix4 }[], what: 'Move' | 'Turn' | 'Raise') => void, onHold: (info: any) => void }} o
 *   may: whether things can be moved now (nobody walks); onLive: draw again; onHold: { what, turn } while something is held, else null
 */
export function createHands({ host, canvas, camera, shown, getWorld, pick, may, fixed, onLive, onMoved, onHold }) {
  const aids = new Group(); aids.name = 'hands'; aids.userData.aid = true;
  const paint = (/** @type {number} */ opacity, extra = {}) => new MeshBasicMaterial({ color: shown(ACCENT), transparent: true, opacity, depthTest: false, depthWrite: false, side: DoubleSide, toneMapped: false, ...extra });
  const mats = { ring: paint(0.75), knob: paint(1), entrance: paint(0.8) };
  const ring = new Group(), band = new Mesh(new BufferGeometry(), mats.ring), knob = new Mesh(new CircleGeometry(1, 24).rotateX(-Math.PI / 2), mats.knob);
  ring.add(band, knob); ring.visible = false; ring.renderOrder = 8; band.renderOrder = 8; knob.renderOrder = 9; aids.add(ring);
  const signs = new Group(); aids.add(signs);
  const arrow = (() => { const s = new Shape(); s.moveTo(0, 0.42); s.lineTo(0.3, 0.05); s.lineTo(0.11, 0.05); s.lineTo(0.11, -0.3); s.lineTo(-0.11, -0.3); s.lineTo(-0.11, 0.05); s.lineTo(-0.3, 0.05); return new ShapeGeometry(s).rotateX(Math.PI / 2); })();   // points along +Z, the way one comes in
  const bulb = new SphereGeometry(0.075, 20, 12);
  let node = /** @type {any} */ (null), radius = 0, base = new Vector3(), held = /** @type {any} */ (null), snap = true, showing = false;
  const ray = new Raycaster(), at2 = new Vector2(), plane = new Plane(), spot = new Vector3();

  const rayAt = (/** @type {number} */ x, /** @type {number} */ y) => { const r = canvas.getBoundingClientRect(); camera.updateMatrixWorld(); ray.setFromCamera(at2.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), camera); return { origin: ray.ray.origin.clone(), direction: ray.ray.direction.clone() }; };
  /** A place in the world on the screen, in the page's pixels. */
  const onScreen = (/** @type {Vector3} */ p) => { const r = canvas.getBoundingClientRect(), v = p.clone().project(camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; };
  const level = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ h) => { const k = rayAt(x, y); plane.set(UP, -h); return k && ray.ray.intersectPlane(plane, spot) ? spot.clone() : null; };

  // ---- the ring --------------------------------------------------------------------------------------------------------
  const turns = (/** @type {any} */ n) => !!n && !n.inner && !fixed(n) && !['PointLight'].includes(n.type) && !(n.model && placementOf(getWorld(), n) === 'wall');
  let turnable = false;
  /** The ring round what is chosen, where it is now. */
  function draw() {
    ring.visible = !!node && turnable; if (!ring.visible) return;
    const b = getWorld().ownBox(node), s = node.object3d.getWorldScale(new Vector3()), size = b.isEmpty() ? new Vector3(0.6, 0, 0.6) : b.getSize(new Vector3()).multiply(s), mid = b.isEmpty() ? new Vector3() : b.getCenter(new Vector3());
    base.copy(mid).setY(b.isEmpty() ? 0 : b.min.y).applyMatrix4(node.object3d.matrixWorld);
    const r = Math.max(0.14, Math.hypot(size.x, size.z) / 2 + 0.05), thick = Math.min(0.035, Math.max(0.006, r * 0.06));
    if (Math.abs(r - radius) > 1e-4) { radius = r; band.geometry.dispose(); band.geometry = new RingGeometry(r, r + thick, 72).rotateX(-Math.PI / 2); knob.scale.setScalar(thick * 2.2); knob.position.set(0, 0, r + thick / 2); }
    ring.position.copy(base).y += 0.004; ring.quaternion.setFromAxisAngle(UP, (turnOf(node.object3d.matrixWorld) * Math.PI) / 180);
  }
  /** Whether a press there is on the ring: near to it on the screen. */
  function onRing(/** @type {number} */ x, /** @type {number} */ y) {
    if (!ring.visible) return false;
    const p = level(x, y, base.y); if (!p) return false;
    const out = p.clone().sub(base).setY(0); if (out.lengthSq() < 1e-8) return false;
    const [sx, sy] = onScreen(out.setLength(radius * 1.03).add(base)); return Math.hypot(sx - x, sy - y) < REACH;
  }

  // ---- signs for what has no shape ---------------------------------------------------------------------------------------
  function sign() {
    for (const c of [...signs.children]) { signs.remove(c); /** @type {any} */ (c).userData.mine?.dispose(); }
    const world = getWorld(); if (!world) return;
    for (const n of world.points()) {
      if (n !== node && (!showing || n.parent?.type === 'Item')) continue;   // a lamp's own light is chosen from the list: a sign would hide its flame
      const light = n.type !== 'Marker', mine = light ? new MeshBasicMaterial({ color: shown(new Color(n.props.color ?? '#ffffff').lerp(new Color('#ffffff'), 0.25)), depthTest: false, depthWrite: false, transparent: true, opacity: 0.95, toneMapped: false }) : null;
      const m = new Mesh(light ? bulb : arrow, mine ?? mats.entrance); m.renderOrder = 7; m.userData = { point: n, mine, aid: true };
      n.object3d.updateWorldMatrix(true, false); n.object3d.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.scale.setScalar(1); if (!light) m.position.y += 0.006;
      signs.add(m);
    }
  }
  /** The light or the way in whose sign is under the pointer. */
  function pointAt(/** @type {number} */ x, /** @type {number} */ y) {
    rayAt(x, y); aids.updateMatrixWorld(true);
    return ray.intersectObjects(signs.children, false)[0]?.object.userData.point ?? null;
  }

  // ---- holding -----------------------------------------------------------------------------------------------------------
  /** Everything that is held to where it is now, on the screen alone. */
  function live(/** @type {{ id: string, matrix: Matrix4 }[]} */ list) {
    const { tree } = getWorld();
    for (const { id, matrix } of list) {
      const o = tree.find(id).object3d, m = matrix.clone(); if (o.parent) m.premultiply(o.parent.matrixWorld.clone().invert());
      m.decompose(o.position, o.quaternion, o.scale); o.updateMatrixWorld(true);
    }
    draw(); if (signs.children.length) sign(); onLive();
  }
  /** Turned by so many degrees round its own middle. */
  function turned(/** @type {Placing} */ placing, /** @type {number} */ degrees) {
    const q = new Quaternion().setFromAxisAngle(UP, (degrees * Math.PI) / 180), c = placing.middle.clone().applyQuaternion(new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(placing.start))).add(new Vector3().setFromMatrixPosition(placing.start));
    const m = new Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new Matrix4().makeRotationFromQuaternion(q)).multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z)).multiply(placing.start);
    return placing.all(m);
  }
  const press = (/** @type {PointerEvent} */ e) => {
    if (e.button !== 0 || held || !node || !may() || node.inner) return;
    // what is held itself comes before its ring: round a mug the ring is near everywhere
    const x = e.clientX, y = e.clientY, point = signs.children.length ? pointAt(x, y) : null, on = (point ?? pick(x, y)) === node && !fixed(node), ringed = !on && onRing(x, y);
    if (!on && !ringed) return;
    const foot = new Vector3().setFromMatrixPosition(node.object3d.matrixWorld), [fx, fy] = onScreen(foot);
    held = { id: e.pointerId, ringed, x, y, dx: fx - x, dy: fy - y, moved: false, gone: letGo(), placing: null, from: ringed ? angle(x, y) : 0, list: null };
    canvas.setPointerCapture?.(e.pointerId); e.stopPropagation(); e.preventDefault();
    window.addEventListener('pointermove', drag, true); window.addEventListener('pointerup', lift, true); window.addEventListener('pointercancel', drop, true);
  };
  const angle = (/** @type {number} */ x, /** @type {number} */ y) => { const p = level(x, y, base.y) ?? base; return (Math.atan2(p.x - base.x, p.z - base.z) * 180) / Math.PI; };
  let waits = /** @type {PointerEvent | null} */ (null), asked = 0;
  const drag = (/** @type {PointerEvent} */ e) => {
    if (!held || e.pointerId !== held.id) return;
    e.stopPropagation();
    if (held.gone(e)) { put(); return; }   // it stays where it was last
    if (!held.moved) { if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < STILL) return; held.moved = true; held.placing = new Placing(getWorld(), node, { snap }); canvas.style.cursor = 'grabbing'; }
    // one place for each picture, however often the pointer says something
    waits = e; if (!asked) asked = requestAnimationFrame(() => { asked = 0; if (waits) step(waits); waits = null; });
  };
  function step(/** @type {{ clientX: number, clientY: number, altKey: boolean }} */ e) {
    if (!held?.placing) return;
    const free = e.altKey;
    if (held.ringed) {
      const was = turnOf(held.placing.start), by = angle(e.clientX, e.clientY) - held.from, to = free || !snap ? was + by : Math.round((was + by) / TURN) * TURN;
      held.list = turned(held.placing, to - was); live(held.list);
    } else {
      const r = held.placing.at(rayAt(e.clientX + held.dx, e.clientY + held.dy), { free }); if (!r) return;
      held.list = held.placing.all(); live(held.list);
    }
    onHold({ what: held.ringed ? 'turn' : 'move', turn: turnOf(node.object3d.matrixWorld), at: new Vector3().setFromMatrixPosition(node.object3d.matrixWorld).toArray() });
  }
  function done() {
    const was = held; held = null; waits = null; if (asked) cancelAnimationFrame(asked); asked = 0; canvas.style.cursor = '';
    window.removeEventListener('pointermove', drag, true); window.removeEventListener('pointerup', lift, true); window.removeEventListener('pointercancel', drop, true);
    onHold(null); return was;
  }
  const lift = (/** @type {PointerEvent} */ e) => {
    if (!held || e.pointerId !== held.id) return;
    e.stopPropagation(); if (held.moved) step(e);
    put();
  };
  function put() { const was = done(); if (was.list) onMoved(was.list, was.ringed ? 'Turn' : 'Move'); }
  /** Back to where it was: Escape, or another program took the pointer. */
  const drop = () => { if (!held) return false; const was = done(); if (was.placing) live(was.placing.all(was.placing.start)); return true; };
  host.addEventListener('pointerdown', press, true);   // before the camera's own controls hear of it
  const over = (/** @type {PointerEvent} */ e) => { if (held || e.buttons || !node || !may()) return; const near = onRing(e.clientX, e.clientY); mats.ring.opacity = near ? 1 : 0.75; const c = near ? 'grab' : ''; if (canvas.style.cursor !== c) { canvas.style.cursor = c; onLive(); } };
  canvas.addEventListener('pointermove', over);

  const now = (/** @type {(p: Placing) => { id: string, matrix: Matrix4 }[]} */ fn, /** @type {'Move' | 'Turn' | 'Raise'} */ what) => { if (!node || held || !may() || node.inner) return false; onMoved(fn(new Placing(getWorld(), node, { snap })), what); return true; };
  return {
    aids, get busy() { return !!held; }, get node() { return node; }, rayAt, pointAt,
    take(/** @type {any} */ n) { drop(); node = n; turnable = turns(n); radius = 0; draw(); sign(); },
    /** It was changed from elsewhere: the ring and the signs go along. */
    follow() { if (held) return; if (node) turnable = turns(node); draw(); sign(); },
    marks(/** @type {boolean} */ on) { showing = on; sign(); }, get snap() { return snap; }, set snap(on) { snap = on; },
    drop,
    /** By a step to the side and to the front, as one looks at it now. */
    nudge(/** @type {number} */ right, /** @type {number} */ near) {
      const way = camera.getWorldDirection(new Vector3()).setY(0), side = Math.abs(way.x) > Math.abs(way.z) ? new Vector3(0, 0, Math.sign(way.x)) : new Vector3(-Math.sign(way.z) || 1, 0, 0), front = new Vector3().crossVectors(side, UP);
      return now((p) => { const m = p.start.clone(); m.elements[12] += side.x * right + front.x * near; m.elements[14] += side.z * right + front.z * near; return p.all(m); }, 'Move');
    },
    raise(/** @type {number} */ by) { return now((p) => { const m = p.start.clone(); m.elements[13] += by; return p.all(m); }, 'Raise'); },
    /** To a height over the scene's zero, or a turn, or a place. */
    put({ x, y, z, turn } = /** @type {any} */ ({})) {
      return now((p) => {
        const list = turn === undefined ? null : turned(p, turn - turnOf(p.start)), m = (list ? list[0].matrix : p.start).clone();
        if (x !== undefined) m.elements[12] = x; if (y !== undefined) m.elements[13] = y; if (z !== undefined) m.elements[14] = z;
        return p.all(m);
      }, turn !== undefined ? 'Turn' : y !== undefined ? 'Raise' : 'Move');
    },
    turnBy(/** @type {number} */ degrees) { return now((p) => turned(p, degrees), 'Turn'); },
    /** The colours, for another renderer. */
    recolour() { for (const m of Object.values(mats)) m.color.copy(shown(ACCENT)); },
    dispose() {
      done(); host.removeEventListener('pointerdown', press, true); canvas.removeEventListener('pointermove', over);
      for (const m of Object.values(mats)) m.dispose(); for (const g of [band.geometry, knob.geometry, arrow, bulb]) g.dispose(); for (const c of signs.children) /** @type {any} */ (c).userData.mine?.dispose();
      aids.removeFromParent();
    },
  };
}
