// What an agent looks at (agent.js): which places it can ask for, and what is written over the pictures so that it can tell the
// things apart and read off where they are: a grid of metres and the things' ids over the view from above.
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { DIRECTIONS, FOV, poseOf, poseOfThing, standOff } from '../stage/views.js';
import { placementOf } from '../edit/placing.js';
import { roomOf } from '../edit/room.js';
import { find, listed, said } from './steps.js';

const same = (/** @type {string} */ a, /** @type {string} */ b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const probe = new PerspectiveCamera();
function looking(from, to) { probe.position.copy(from); probe.up.set(0, 1, 0); if (Math.hypot(from.x - to.x, from.z - to.z) < 1e-3) probe.up.set(0, 0, -1); probe.lookAt(to); return probe.quaternion.clone(); }
const CORNERS = { 'back-left': [0, 0], 'back-right': [1, 0], 'front-left': [0, 1], 'front-right': [1, 1] };
/** What `views` can hold besides the scene's own and a thing's id. */
export const VIEWS = ['above', 'outside', 'entrance', ...Object.keys(CORNERS)];

/** One view an agent asks for → { name, pose }. It throws with what is wrong, in words. guest: somebody who is in the picture (scene/somebody.js), with the view of her */
export function viewOf(world, /** @type {any} */ v, aspect, guest = /** @type {any} */ (null)) {
  if (v && typeof v === 'object') {
    const place = (/** @type {any} */ a) => Array.isArray(a) && a.length === 3 && a.every((n) => Number.isFinite(n) && Math.abs(n) <= 1000); if (!place(v.from) || !place(v.to)) throw new Error('a view is a name, or { "from": [x, y, z], "to": [x, y, z] }');
    const from = new Vector3(...v.from), to = new Vector3(...v.to); if (from.distanceTo(to) < 0.02) throw new Error('`from` and `to` are the same place');
    return { name: `from ${v.from.map(said).join(', ')}`, pose: { position: from, quaternion: looking(from, to), fov: FOV.inside } };
  }
  const name = String(v ?? ''), key = name.toLowerCase();
  if (key === 'character') { if (!guest) throw new Error('nobody is in the scene to look at: say with `character` who is, and where'); return { name: guest.name, pose: { position: guest.look.from, quaternion: looking(guest.look.from, guest.look.to), fov: guest.look.from.distanceTo(guest.look.to) < 2.2 ? 56 : 44 } }; }
  if (key === 'above') return { name: key, above: true, pose: fromAbove(world, aspect) };
  if (key === 'outside' || key === 'entrance') return { name: key, pose: poseOf(world, key, aspect) };
  if (CORNERS[key]) {
    const r = roomOf(world); if (!r) throw new Error(`there is no room, so it has no corner ${key}`); const [u, w] = CORNERS[key], at = (/** @type {number[]} */ a, /** @type {number} */ k) => a[k] + (k ? -0.25 : 0.25), high = Math.min(1.9, (r.ceiling ?? 9) - r.floor - 0.2);
    const from = new Vector3(at(r.x, u), r.floor + high, at(r.z, w)), to = new Vector3(at(r.x, 1 - u), r.floor + 0.5, at(r.z, 1 - w)); return { name: key, pose: { position: from, quaternion: looking(from, to), fov: 74 } };
  }
  const own = world.views().find((/** @type {any} */ c) => same(c.name, name) || c.id === name); if (own) return { name: own.name, pose: poseOf(world, `camera:${own.id}`, aspect) };
  let n; try { n = find(world, name); } catch { throw new Error(`there is no view ${JSON.stringify(name)}. There are: ${VIEWS.join(', ')}${world.views().length ? `, ${world.views().map((/** @type {any} */ c) => c.name).join(', ')}` : ''}, the id of anything in the scene to see it from close by, or { "from": […], "to": […] }`); }
  if (!n.model) throw new Error(`${n.id} is a light or a place, and can’t be looked at`);
  return { name: n.id, pose: closeTo(world, n, aspect) };
}
/** The room from above, or the whole scene when there is none. From far off with a long lens, so that a place on the floor and what is over it lie nearly at the same spot. */
function fromAbove(world, aspect) {
  const r = roomOf(world), box = r ? new Box3(new Vector3(r.x[0] - 0.45, r.floor, r.z[0] - 0.45), new Vector3(r.x[1] + 0.45, r.floor + 1, r.z[1] + 0.45)) : world.box, target = box.getCenter(new Vector3()), fov = 14, position = target.clone().setY(target.y + Math.max(standOff(box, DIRECTIONS.above, fov, aspect), (r?.ceiling ?? 0) + 2));
  return { position, quaternion: looking(position, target), fov };
}
/** Close to a thing, from the side its front looks to, a little from the side, and from inside the room it is in. */
function closeTo(world, n, aspect) {
  const box = world.boxOf(n), mid = box.getCenter(new Vector3()), front = new Vector3(0, 0, 1).transformDirection(n.object3d.matrixWorld).setY(0); if (front.lengthSq() < 1e-6) front.set(0, 0, 1); front.normalize();
  const way = front.clone().applyAxisAngle(new Vector3(0, 1, 0), 0.45), pose = poseOfThing(box, mid.clone().add(way), 40, aspect), r = roomOf(world);
  if (r && n !== r.node) {   // not through a wall: nearer, and wider
    const p = pose.position, was = p.distanceTo(mid); p.x = Math.min(r.x[1] - 0.12, Math.max(r.x[0] + 0.12, p.x)); p.z = Math.min(r.z[1] - 0.12, Math.max(r.z[0] + 0.12, p.z)); if (r.ceiling !== null) p.y = Math.min(r.ceiling - 0.12, p.y);
    const now = Math.max(0.2, p.distanceTo(mid)); pose.fov = Math.min(88, (2 * Math.atan(Math.tan((40 * Math.PI) / 360) * (was / now)) * 180) / Math.PI); pose.quaternion = looking(p, mid);
  }
  return pose;
}

/** Where a place in the world is in a picture: [x, y] in its pixels, or null behind the camera. */
export function onPicture(camera, /** @type {Vector3} */ v, w, h) { const p = v.clone().project(camera); return p.z > 1 || p.z < -1 ? null : [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h]; }

/** What is written over a picture from above: lines every metre with their numbers, and every thing's id. @param {CanvasRenderingContext2D} g */
export function drawMarks(g, world, camera, w, h) {
  const r = roomOf(world), b = world.box, low = r?.floor ?? 0, x0 = Math.floor(r ? r.x[0] : b.min.x), x1 = Math.ceil(r ? r.x[1] : b.max.x), z0 = Math.floor(r ? r.z[0] : b.min.z), z1 = Math.ceil(r ? r.z[1] : b.max.z), every = Math.max(1, Math.ceil(Math.max(x1 - x0, z1 - z0) / 16));
  const line = (/** @type {number[]} */ a, /** @type {number[]} */ c, strong) => { const p = onPicture(camera, new Vector3(a[0], low + 0.01, a[1]), w, h), q = onPicture(camera, new Vector3(c[0], low + 0.01, c[1]), w, h); if (!p || !q) return; for (const [style, wide] of [['rgba(0,0,0,.35)', strong ? 3 : 2], [strong ? 'rgba(255,214,120,.9)' : 'rgba(255,255,255,.45)', strong ? 1.5 : 1]]) { g.strokeStyle = /** @type {string} */ (style); g.lineWidth = /** @type {number} */ (wide); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); } };
  g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let x = x0; x <= x1; x += every) { line([x, z0], [x, z1], x === 0); const p = onPicture(camera, new Vector3(x, low, z1), w, h); if (p) note(g, `${x}`, p[0], Math.min(h - 10, p[1] + 10), '#ffd678'); }
  for (let z = z0; z <= z1; z += every) { line([x0, z], [x1, z], z === 0); const p = onPicture(camera, new Vector3(x0, low, z), w, h); if (p) note(g, `${z}`, Math.max(11, p[0] - 12), p[1], '#9fd8ff'); }
  // the largest first; what finds no free place near it only gets its dot
  g.font = '600 11px system-ui, sans-serif'; const took = /** @type {number[][]} */ ([]), free = (/** @type {number[]} */ q) => q[0] > 0 && q[1] > 0 && q[2] < w && q[3] < h && !took.some((t) => t[0] < q[2] && t[2] > q[0] && t[1] < q[3] && t[3] > q[1]);
  const all = world.things.filter((/** @type {any} */ n) => n !== r?.node && !n.tags?.includes('overhead') && !(n.parent && world.byObject.has(n.parent.object3d))).map((/** @type {any} */ n) => ({ n, box: world.boxOf(n) })).filter((/** @type {any} */ t) => !t.box.isEmpty())
    .map((/** @type {any} */ t) => ({ ...t, large: (t.box.max.x - t.box.min.x) * (t.box.max.z - t.box.min.z) - (placementOf(world, t.n) === 'ceiling' ? 100 : 0) })).sort((/** @type {any} */ a, /** @type {any} */ c) => c.large - a.large);
  let without = 0;
  for (const { n, box } of all) {
    const p = onPicture(camera, box.getCenter(new Vector3()), w, h); if (!p || p[0] < 0 || p[1] < 0 || p[0] > w || p[1] > h) continue;
    const half = g.measureText(n.id).width / 2 + 3; g.fillStyle = '#ff7a45'; g.beginPath(); g.arc(p[0], p[1], 2.5, 0, 7); g.fill();
    const at = [[0, 11], [0, -11], [half + 5, 0], [-half - 5, 0], [half, 14], [-half, 14], [half, -14], [-half, -14], [0, 24], [0, -24]].map(([x, y]) => [p[0] + x, p[1] + y]).find(([x, y]) => free([x - half, y - 7, x + half, y + 7])); if (!at) { without++; continue; }
    took.push([at[0] - half, at[1] - 7, at[0] + half, at[1] + 7]); note(g, n.id, at[0], at[1], '#ffffff', 14);
  }
  return without;
}
function note(g, text, x, y, color, high = 16) { const w = g.measureText(text).width + 6; g.fillStyle = 'rgba(12,16,22,.72)'; g.fillRect(x - w / 2, y - high / 2, w, high); g.fillStyle = color; g.fillText(text, x, y + 0.5); }

/** Several views in one picture, two in a row, each with its name. → a PNG as base64, and how many things got no name in it */
export async function sheetOf(stage, world, views, { width, look, marks = true, guest = null }) {
  const height = Math.round(width * 0.72), many = views.length > 1 ? 2 : 1, rows = Math.ceil(views.length / many), sheet = document.createElement('canvas'); sheet.width = width * many; sheet.height = height * rows;
  let without = 0; const g = /** @type {CanvasRenderingContext2D} */ (sheet.getContext('2d')); g.fillStyle = '#20262d'; g.fillRect(0, 0, sheet.width, sheet.height);
  stage.shots({ poses: views.map((v) => v.pose), width, height, look, guest, each: (canvas, i, camera) => {
    g.save(); g.translate((i % many) * width, Math.floor(i / many) * height); g.beginPath(); g.rect(0, 0, width, height); g.clip(); g.drawImage(canvas, 0, 0, width, height);
    if (views[i].above && marks) without += drawMarks(g, world, camera, width, height);
    g.font = '600 13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; note(g, views[i].name, 8 + g.measureText(views[i].name).width / 2, 14, '#ffffff'); g.restore();
  } });
  return { picture: sheet.toDataURL('image/png').split(',')[1], without };
}
