// The open scene in words, for whoever can't see it: an AI agent. Everything here only reads.
import { Vector3 } from 'three';
import { clock, hourOf } from '../edit/daylight.js';
import { overlaps, undersides } from '../edit/overlap.js';
import { Shapes, feetOf, placementOf } from '../edit/placing.js';
import { roomOf } from '../edit/room.js';
import { inDoorway } from '../edit/standing.js';
import { readable } from '../scene/words.js';
import { eachSeen, turnOf } from '../scene/world.js';
import { lineOf, listed, said, settingSaid } from './steps.js';

/** So many triangles a scene may have before a Mac of today has trouble with it. */
export const FULL = 200000;
const DOWN = new Vector3(0, -1, 0);

/** What a thing stands on: what is nearest under one of its feet, and how far below it is. */
export function under(world, n, shapes = new Shapes(world, new Set())) {
  const low = world.boxOf(n).min.y, own = world.ownBox(n), scale = n.object3d.getWorldScale(new Vector3()), mid = own.getCenter(new Vector3()).multiply(scale); let best = /** @type {any} */ (null);
  for (const f of feetOf(n, own.min.y * scale.y, mid)) {
    // drawn in a little, as where it was put (edit/standing.js)
    const o = new Vector3(mid.x + (f.x - mid.x) * 0.95, 0, mid.z + (f.z - mid.z) * 0.95).divide(scale).applyMatrix4(n.object3d.matrixWorld).setY(low + 0.03), h = shapes.through(o, DOWN).find((/** @type {any} */ k) => k.normal.y > 0.7 && k.node !== n && k.node.parent !== n);
    if (h && (!best || h.distance < best.gap + 0.03)) best = { node: h.node, gap: Math.max(0, h.distance - 0.03) };
  }
  // a pot on a shelf whose strands hang over the edge: its lowest point is a leaf, and what stands is what one bumps into
  if (!best || best.gap > 0.03) for (const p of undersides(n)) {
    const h = shapes.through(p.setY(p.y + 0.03), DOWN, { far: 0.06 }).find((/** @type {any} */ k) => k.normal.y > 0.7 && k.node !== n && k.node.parent !== n);
    if (h) return { node: h.node, gap: 0 };
  }
  return best;
}

/** Whether a wall beside it or the ceiling over it holds a thing up. Much that hangs doesn't say so (VRMX-I `placement`): it was made before one could, or elsewhere. What is loose is held by nothing. */
function isHeld(/** @type {any} */ n, /** @type {any} */ b, /** @type {Shapes} */ shapes) {
  if (n.file?.plan?.bodies?.some((/** @type {any} */ k) => !k.kinematic)) return false;
  const at = [0.1, 0.3, 0.5, 0.7, 0.9], low = b.min.toArray(), high = b.max.toArray();
  for (const way of [[0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]]) {
    const i = way.findIndex(Boolean), [j, k] = [0, 1, 2].filter((x) => x !== i), o = [0, 0, 0]; o[i] = way[i] > 0 ? high[i] - 0.03 : low[i] + 0.03;
    for (const u of at) for (const v of at) {
      o[j] = low[j] + (high[j] - low[j]) * u; o[k] = low[k] + (high[k] - low[k]) * v;
      if (shapes.through(new Vector3(...o), new Vector3(...way), { far: 0.08, overhead: true }).some((/** @type {any} */ h) => h.node !== n && h.node.parent !== n)) return true;
    }
  }
  return false;
}

/** What is wrong with how things stand, a line each: in each other, in the air, in a doorway. @param {Set<any> | null} [only] only what these have to do with, which somebody has just put there: then what hangs without saying so is told as well */
export function troubles(world, room = roomOf(world), only = null) {
  const name = (/** @type {any} */ n) => n.id, deep = overlaps(world, only).sort((a, b) => b.deep - a.deep), into = new Set(deep.flatMap((o) => (o.a === room?.node ? [o.b] : o.b === room?.node ? [o.a] : []))), out = deep.map((o) => {
    const [a, b] = only && !only.has(o.b) ? [o.b, o.a] : [o.a, o.b], w = o.way.clone().multiplyScalar(b === o.b ? 1 : -1), way = Math.abs(w.y) > 0.7 ? (w.y > 0 ? 'up' : 'down') : Math.abs(w.x) > Math.abs(w.z) ? (w.x > 0 ? 'to +x' : 'to -x') : w.z > 0 ? 'to +z' : 'to -z';
    return `${name(b)} stands ${Math.round(o.deep * 100)} cm deep in the collision shape of ${name(a)}: the shortest way out is ${way}.`;
  });
  const shapes = new Shapes(world, new Set());
  for (const n of world.things) {
    if ((only && !only.has(n)) || n === room?.node || n.parent && world.byObject.has(n.parent.object3d) || n.tags?.includes('overhead')) continue;
    const b = world.boxOf(n); if (b.isEmpty()) continue;
    if (placementOf(world, n) === 'floor') {
      const u = under(world, n, shapes), floor = room?.floor ?? 0, gap = u ? u.gap : b.min.y - floor;
      if (gap > 0.03 && (only || !isHeld(n, b, shapes))) out.push(`${name(n)} hangs in the air, ${Math.round(gap * 100)} cm above ${u ? name(u.node) : 'the floor'}.`);
    }
    const poke = room && !into.has(n) ? pokes(world, n, b, room, shapes) : null; if (poke) out.push(poke);
    if (room && b.min.y < room.floor + 1.8 && b.max.y > room.floor + 0.35) for (const o of room.openings) if (o.door && inDoorway(b, o, room)) out.push(`${name(n)} stands in the way of the doorway in the ${o.wall} wall.`); else if (!o.door && hides(b, o, room)) out.push(`${name(n)} hides most of the window in the ${o.wall} wall.`);
  }
  if (world.triangles > FULL) out.push(`The scene has ${Math.round(world.triangles).toLocaleString('en-US')} triangles, more than the ${FULL.toLocaleString('en-US')} it should have.`);
  return out;
}

/** A part of it that comes through a wall, in words, or null: a plant's leaves, which no collision shape holds, so `overlaps` doesn't find them. */
function pokes(world, n, b, room, /** @type {Shapes} */ shapes) {
  const c = b.getCenter(new Vector3()); if (c.x < room.x[0] || c.x > room.x[1] || c.z < room.z[0] || c.z > room.z[1]) return null;
  let worst = /** @type {any} */ (null); const v = new Vector3();
  for (const [wall, past] of /** @type {[string, (p: any) => number][]} */ ([['left', (p) => room.x[0] - p.x], ['right', (p) => p.x - room.x[1]], ['back', (p) => room.z[0] - p.z], ['front', (p) => p.z - room.z[1]]])) {
    if (Math.max(past(b.min), past(b.max)) < 0.03) continue;
    // its corners as they are drawn: the box round a thing that is turned reaches further than the thing
    let far = 0.03; const at = new Vector3();
    eachSeen(n.model, (/** @type {any} */ o) => { const all = o.geometry.attributes.position; for (let i = 0; i < all.count; i++) { const by = past(v.fromBufferAttribute(all, i).applyMatrix4(o.matrixWorld)); if (by > far) { far = by; at.copy(v); } } });
    if (far === 0.03 || (worst && worst.far > far)) continue;
    // not through an open door, nor where the room goes on round a corner
    const way = at.clone().sub(c), long = way.length(); if (shapes.through(c, way.divideScalar(long), { only: room.node, far: long - 0.02 }).length) worst = { wall, far };
  }
  return worst && `${n.id} comes ${Math.round(worst.far * 100)} cm through the face of the ${worst.wall} wall, with a part that has no collision shape, such as leaves. Move it away from there, or make it smaller.`;
}

/** Whether it stands before a window and covers most of its width, well above the sill. */
function hides(b, o, room) {
  const [low, high, near] = o.wall === 'back' ? [b.min.x, b.max.x, b.min.z - room.z[0]] : o.wall === 'front' ? [b.min.x, b.max.x, room.z[1] - b.max.z] : o.wall === 'left' ? [b.min.z, b.max.z, b.min.x - room.x[0]] : [b.min.z, b.max.z, room.x[1] - b.max.x];
  return near < 0.4 && b.min.y < room.floor + o.low && b.max.y > room.floor + o.low + 0.35 && Math.min(high, o.to) - Math.max(low, o.from) > (o.to - o.from) * 0.5;
}

/** The room in a few lines. */
export function roomText(r) {
  if (!r) return 'There is no room: nothing encloses a place. Things stand on the ground at 0, and `wall` can’t be used.';
  const o = r.openings.map((/** @type {any} */ k) => `${k.door ? 'a doorway' : 'a window'} in the ${k.wall} wall, ${k.wall === 'back' || k.wall === 'front' ? 'x' : 'z'} from ${said(k.from)} to ${said(k.to)}, ${said(r.floor + k.low)} to ${said(r.floor + k.high)} up`);
  return `The room (${r.node.id}) inside: x from ${said(r.x[0])} (left wall) to ${said(r.x[1])} (right wall), z from ${said(r.z[0])} (back wall) to ${said(r.z[1])} (front wall), floor at ${said(r.floor)}${r.ceiling === null ? ', no ceiling' : `, ceiling at ${said(r.ceiling)}${r.beams === null ? '' : `, its beams down to ${said(r.beams)}`}`}. ${o.length ? `Openings: ${o.join('; ')}.` : 'Its walls have no openings.'}`;
}

/** Everything in the open scene. */
export function readText({ f, world, unsaved, mine, seen }) {
  const d = f.doc, r = roomOf(world), way = world.entrance(), sun = f.first('DirectionalLight'), hour = hourOf(sun, f.first('Environment')), sound = f.first('AudioPlayer'), lines = [];
  lines.push(`“${d.name}”${unsaved ? ', with changes that aren’t saved' : ''}${mine ? '' : ', not one of the person’s own: it can be saved under a new name'}. ${world.things.length} things, ${Math.round(world.triangles).toLocaleString('en-US')} of ${FULL.toLocaleString('en-US')} triangles.`, roomText(r));
  if (way) lines.push(`One comes in at ${said(way.at.x)}, ${said(way.at.z)}, looking to ${lookSaid(way.facing)}.`); else lines.push('Nobody has said where one comes in: use `entrance`.');
  if (seen) lines.push(`The person looks at it from ${seen.position.toArray().map(said).join(', ')}, towards ${lookSaid(new Vector3(0, 0, -1).applyQuaternion(seen.quaternion))}.`);
  if (hour !== null) lines.push(`Daylight: ${clock(hour)}.`);
  if (sound) lines.push(`In the background one hears ${sound.name ?? readable(sound.id)}.`);
  const shapes = new Shapes(world, new Set()), top = world.things.filter((/** @type {any} */ n) => !(n.parent && world.byObject.has(n.parent.object3d))), of = (/** @type {any} */ n) => world.things.filter((/** @type {any} */ k) => k.parent === n);
  lines.push('', '## Things');
  for (const n of top) { lines.push(`- ${thingLine(world, n, r, f, shapes)}`); for (const k of of(n)) lines.push(`  - its ${world.names.get(k)} (${k.id})${statesSaid(k)}`); }
  if (!top.length) lines.push('None yet.');
  const lights = world.points().filter((/** @type {any} */ n) => n.type !== 'Marker');
  if (lights.length) lines.push('', '## Lights', ...lights.map((/** @type {any} */ n) => { const p = n.dayProps ?? n.props, w = world.whereIs(n); return `- ${n.id}: at ${w.at.map(said).join(', ')}, ${p.color ?? '#ffffff'}, strength ${said(p.intensity ?? 1)}${p.range ? `, reach ${said(p.range)} m` : ''}${n.parent && world.byObject.has(n.parent.object3d) ? `, goes with ${n.parent.id}` : ''}`; }));
  const views = d.nodes.filter((/** @type {any} */ n) => n.type === 'Camera'); if (views.length) lines.push('', `Views the scene has: ${views.map((/** @type {any} */ v) => v.name ?? v.id).join(', ')}.`);
  const bad = troubles(world, r); lines.push('', bad.length ? `## To look at\n${bad.slice(0, 20).map((t) => `- ${t}`).join('\n')}${bad.length > 20 ? `\n- and ${bad.length - 20} more` : ''}` : 'Nothing stands in anything else, in the air or in a doorway.');
  return lines.join('\n');
}
const lookSaid = (/** @type {Vector3} */ v) => (Math.abs(v.x) > Math.abs(v.z) ? (v.x > 0 ? 'the right (+x)' : 'the left (-x)') : v.z > 0 ? 'the front (+z)' : 'the back (-z)');
const statesSaid = (/** @type {any} */ n) => (n.states?.length > 1 ? `, ${n.current} (${n.states.map((/** @type {any} */ s) => s.name).join(' | ')})` : '');
function thingLine(world, n, r, f, shapes) {
  const u = placementOf(world, n) === 'floor' && n !== r?.node ? under(world, n, shapes) : null, on = u && u.gap < 0.03 && u.node !== r?.node ? `, on ${u.node.id}` : '';
  return `${lineOf(world, n, r?.floor ?? 0)}${on}${statesSaid(n)}${f.owns(n.id) ? '' : ', in a scene that is placed here: it can’t be changed'}`;
}

/** One thing, closer. settings: what can be set about it, when it is made by VRMX Studio; 'gone' when what it was made from isn't there any more */
export function thingText({ f, world }, n, settings) {
  const r = roomOf(world), b = n.model ? world.boxOf(n) : null, m = n.manifest, lines = [`${thingLine(world, n, r, f)}.`];
  if (b) lines.push(`It takes x from ${said(b.min.x)} to ${said(b.max.x)}, z from ${said(b.min.z)} to ${said(b.max.z)}, and is ${said(b.min.y)} to ${said(b.max.y)} up. Its front looks to ${lookSaid(new Vector3(0, 0, 1).transformDirection(n.object3d.matrixWorld))} (turn ${said(turnOf(n.object3d.matrixWorld))}).`);
  const where = n.model ? placementOf(world, n) : null; if (where && where !== 'floor') lines.push(where === 'wall' ? 'It hangs on a wall.' : 'It hangs from the ceiling.');
  const uses = n.model ? world.uses(n) : []; if (uses.length) lines.push(`Now one can: ${uses.map((/** @type {any} */ u) => u.label).join(', ')}.`);
  const seats = m?.seat?.points?.length ?? 0; if (seats) lines.push(seats === 1 ? 'One can sit on it.' : `It has ${seats} seats.`);
  if (settings === 'gone') lines.push('Its settings can’t be changed any more: the model it was made from is no longer in VRMX Studio. The thing itself stays as it is. A draft that was deleted can be put back from the Trash by the person.');
  else if (settings?.length) lines.push('Its settings, for `set`:', ...settings.map((/** @type {any} */ s) => `- ${settingSaid(s)}`)); else if (n.model) lines.push(f.madeFrom(n.id)?.piece ? `It is a piece of ${n.parent?.id}, whose settings it goes by.` : 'It has no settings.');
  const t = n.model ? troubles(world, r, new Set([n])) : []; if (t.length) lines.push(...t);
  return lines.join('\n');
}

/** What came of an agent's steps. */
export function doneText({ f, world }, { done, failed }) {
  const r = roomOf(world), here = done.map((/** @type {any} */ d) => (d.id ? f.world.tree.find(d.id) : null)), lines = done.map((/** @type {any} */ d, /** @type {number} */ i) => `${i + 1}. ${d.do}: ${here[i] ? here[i].model ? thingLine(world, here[i], r, f) : pointLine(world, here[i], d.do) : d.what ?? 'it is gone again'}${setSaid(d.set)}${d.along?.length ? `. With it went: ${listed(d.along)}` : ''}`);
  if (failed) lines.push(`${failed.n}. ${failed.what} was NOT done: ${failed.why}.${done.length ? ' What came before it stays.' : ''} Nothing after it was tried.`);
  const touched = new Set(here.filter((/** @type {any} */ n) => n?.model)), bad = touched.size ? troubles(world, r, touched) : [];
  if (bad.length) lines.push('', 'To look at:', ...bad.slice(0, 16).map((t) => `- ${t}`), ...(bad.length > 16 ? [`- and ${bad.length - 16} more`] : [])); else if (touched.size) lines.push('', 'None of it stands in anything else, in the air or in a doorway.');
  return lines.join('\n');
}
const setSaid = (/** @type {Record<string, string> | undefined} */ set) => (Object.keys(set ?? {}).length ? `, now with ${Object.entries(set ?? {}).map(([k, v]) => `${k} = ${v}`).join(', ')}` : '');
const pointLine = (world, n, step) => { const w = world.whereIs(n); return `${n.id === step ? '' : `${n.id}: `}at ${w.at.map(said).join(', ')}${n.type === 'Marker' ? `, turn ${said(w.turn)}` : ''}`; };

/** The models that can be put in, by their groups. */
export function modelsText(models, filter = '') {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean), fits = models.filter((m) => words.every((w) => `${m.name} ${m.about ?? ''} ${m.group} ${m.kind}`.toLowerCase().includes(w))), groups = new Map();
  for (const m of fits) { const g = m.kind === 'agent' ? 'Drafts by agents, not saved' : m.kind === 'yours' ? 'The person’s own' : m.group; (groups.get(g) ?? groups.set(g, []).get(g)).push(m); }
  const long = fits.length <= 24;
  return groups.size ? [...groups].map(([g, all]) => (long ? `### ${g}\n${all.map((/** @type {any} */ m) => `- ${m.name}${m.about ? `: ${m.about}` : ''}${m.place ? ' (a place: a scene begins with it)' : ''}`).join('\n')}` : `- ${g}: ${listed(all.map((/** @type {any} */ m) => m.name + (m.place ? ' (a place)' : '')), 60)}`)).join('\n') : filter ? `No model goes with “${filter}”.` : 'There are no models.';
}
