// What an agent does to the open scene (agent.js), step by step: put a sofa against the back wall, two chairs at the table, make the room larger.
// A call is one step of undo with the agent's name on it. The first step that fails stops the rest, and what came before it stays.
//
//   runSteps(steps, kit, who)  → { done: [{ what, id }], failed: { n, what, why } | null }
//   kit: what useFurnish does already (its `kit`): { f, world, models(), make(id, settings, sliders), remake(id, made, from), madeWith, piece, room(id), light(id) }
import { Matrix4, Quaternion, Vector3 } from 'three';
import { setHour } from '../edit/daylight.js';
import { isLamp } from '../edit/glow.js';
import { HAIR, letDown, loadOf } from '../edit/placing.js';
import { roomOf } from '../edit/room.js';
import { placeOf } from '../edit/standing.js';
import { turnOf } from '../scene/world.js';

const no = (/** @type {string} */ text) => { throw new Error(text); };
export const said = (/** @type {number} */ v) => `${Math.round(v * 100) / 100 + 0}`;
export const listed = (/** @type {any[]} */ all, most = 40) => (all.length ? all.slice(0, most).join(', ') + (all.length > most ? ` and ${all.length - most} more` : '') : 'none');
const same = (/** @type {string} */ a, /** @type {string} */ b) => a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'base' }) === 0;
const WHERE = ['at', 'on', 'wall', 'along', 'up', 'beside', 'side', 'gap', 'shift', 'turn', 'facing'];
/** What each step takes beside `do`. */
export const TAKES = {
  add: ['model', 'name', 'settings', 'state', ...WHERE], put: ['id', ...WHERE], set: ['id', 'settings', 'color', 'strength', 'reach'], renew: ['id'], remove: ['id'], copy: ['id', 'name', ...WHERE],
  rename: ['id', 'name'], use: ['id', 'state'], light: ['at', 'name', 'color', 'strength', 'reach'], hour: ['hour'], name: ['name'], entrance: [...WHERE], view: ['name', 'from', 'to'],
};
const NUMBERS = new Set(['along', 'up', 'gap', 'shift', 'turn', 'strength', 'reach', 'hour']), TEXTS = new Set(['id', 'model', 'name', 'state', 'on', 'beside', 'side', 'wall', 'color']);
const place = (/** @type {any} */ v, /** @type {number[]} */ many) => Array.isArray(v) && many.includes(v.length) && v.every((n) => Number.isFinite(n) && Math.abs(n) <= 1000);

/** What is wrong with a step before anything is done, in words, or null. */
export function misfit(/** @type {any} */ s) {
  const takes = TAKES[s?.do]; if (!takes) return `there is no step ${JSON.stringify(s?.do ?? null)}. There are: ${Object.keys(TAKES).join(', ')}`;
  for (const [k, v] of Object.entries(s)) {
    if (k === 'do') continue;
    if (!takes.includes(k)) return `\`${s.do}\` doesn’t take \`${k}\`. It takes: ${takes.join(', ')}`;
    if (NUMBERS.has(k) && !Number.isFinite(v)) return `\`${k}\` is a number, not ${JSON.stringify(v)}`;
    if (TEXTS.has(k) && (typeof v !== 'string' || !v.trim() || v.length > 200)) return `\`${k}\` is a short text, not ${JSON.stringify(v)?.slice(0, 80)}`;
    if (k === 'at' && !place(v, [2, 3])) return '`at` is [x, z], or [x, y, z] with how high its lowest point is, in meters';
    if ((k === 'from' || k === 'to') && !place(v, [3])) return `\`${k}\` is [x, y, z] in meters`;
    if (k === 'facing' && !(typeof v === 'string' || place(v, [2]))) return '`facing` is something in the scene, or [x, z]';
    if (k === 'settings' && (typeof v !== 'object' || !v || Array.isArray(v) || Object.values(v).some((x) => !['string', 'number', 'boolean'].includes(typeof x)))) return '`settings` is an object, such as { "seats": "3" }';
    if (k === 'color' && !/^#[0-9a-f]{6}$/i.test(v)) return '`color` is such as "#ffd9a8"';
  }
  const needs = { add: ['model'], put: ['id'], set: ['id'], renew: ['id'], remove: ['id'], copy: ['id'], rename: ['id', 'name'], use: ['id', 'state'], light: ['at'], hour: ['hour'], name: ['name'], view: ['name', 'from', 'to'] }[s.do] ?? [], gone = needs.filter((k) => s[k] === undefined);
  if (gone.length) return `\`${s.do}\` needs ${gone.map((k) => `\`${k}\``).join(' and ')}`;
  if (s.do === 'light' && s.at.length !== 3) return 'a light needs all three numbers in `at`: [x, y, z]';
  if (s.do === 'hour' && (s.hour < 0 || s.hour > 24)) return '`hour` goes from 0 to 24';
  if (s.do === 'set' && !['settings', 'color', 'strength', 'reach'].some((k) => s[k] !== undefined)) return '`set` needs `settings`, or for a light `color`, `strength` or `reach`';
  return null;
}

/** Something in the scene by its id, or by its name as `scene_read` gives it. */
export function find(world, /** @type {string} */ ref) {
  const n = world.thing(ref) ?? world.point(ref); if (n) return n;
  const all = [...world.names].filter(([, name]) => same(name, ref)).map(([k]) => k), points = world.points().filter((/** @type {any} */ p) => same(String(p.name ?? ''), ref));
  const views = world.views().filter((/** @type {any} */ v) => v.id === ref || same(v.name, ref));
  return all[0] ?? points[0] ?? (views[0] && world.tree.find(views[0].id)) ?? no(`there is nothing called ${JSON.stringify(ref)} in the scene. There are: ${listed([...world.names].map(([k, name]) => (same(k.id, name) ? k.id : `${k.id} (${name})`)))}`);
}
/** A model by its name or id: a file somebody opened for the agent first, then its own drafts. */
export function modelOf(/** @type {any[]} */ models, /** @type {string} */ ref) {
  const kinds = ['file', 'agent', 'yours', 'ready'], hits = models.filter((m) => m.id === ref || same(m.name, ref)).sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
  return hits[0] ?? no(`there is no model called ${JSON.stringify(ref)}. There are: ${listed(models.map((m) => m.name), 80)}`);
}
/** The thing itself, for what is only a piece of one: a door of a room goes where the room goes. */
const whole = (/** @type {any} */ f, /** @type {any} */ n) => { const m = f.madeFrom(n.id); return m?.piece && n.parent ? n.parent : null; };
const texts = (/** @type {any} */ s) => Object.fromEntries(Object.entries(s ?? {}).map(([k, v]) => [k, String(v)]));

/** tell: hears how far it is while the models are made, which is all that takes long */
export async function runSteps(steps, kit, who = 'Agent', tell = /** @type {import('./agent.js').Tell} */ (() => {})) {
  const { f, world } = kit, ready = /** @type {any[]} */ ([]); let failed = /** @type {any} */ (null);
  const label = (/** @type {any} */ s) => ({ add: 'Add', put: 'Move', set: 'Change', renew: 'Change', remove: 'Delete', copy: 'Duplicate', rename: 'Rename', use: 'Use', light: 'Add', hour: 'Time of Day', name: 'Name', entrance: 'Entrance', view: 'Add' })[s.do] + (s.do === 'light' ? ` ${s.name ?? 'Light'}` : s.do === 'view' ? ` ${s.name}` : s.model ? ` ${s.name ?? s.model}` : s.id ? ` ${s.id}` : '');
  // first everything that takes time: the models are made and read, so that the steps themselves are done in one go
  const models = kit.models(), made = new Map(), soon = [], wished = new Map();
  /** How a thing will be when its turn comes: what earlier steps of this call change about it counts as well. */
  const plan = (/** @type {any} */ s) => {
    let id; try { id = find(world, s.id).id; } catch { return null; }
    const was = wished.get(id) ?? f.madeFrom(id); if (!was?.model || was.piece) return null;
    // renewed, a draft is as its sliders are now; else as they were when the thing was made
    const now = { model: was.model, settings: { ...was.settings, ...texts(s.settings) }, sliders: s.do === 'renew' || was.asNow ? undefined : was.sliders ?? {}, asNow: s.do === 'renew' || !!was.asNow }; wished.set(id, now); return now;
  };
  for (const [i, s] of steps.entries()) {
    const why = misfit(s); if (why) { failed = { n: i + 1, what: s?.do ?? '?', why }; break; }
    ready.push(s);
    if (s.do === 'add') { const { id } = modelOf(models, s.model); soon.push([i, () => kit.make(id, texts(s.settings)), id, s.settings]); }
    if ((s.do === 'set' && s.settings) || s.do === 'renew') { const now = plan(s); if (now) soon.push([i, () => kit.make(now.model, now.settings, now.sliders), now.model, s.settings]); }
  }
  let read = 0; if (soon.length) tell(0, soon.length + 1, 'making the models');
  /** What the settings that were asked for take, since a refusal is all that an agent has to go by. */
  const takes = async (/** @type {string} */ id, /** @type {any} */ asked) => { const its = ((await kit.settingsFor(id).catch(() => null)) ?? []).filter((/** @type {any} */ h) => asked && h.name in asked); return its.length ? ` It takes ${its.map(settingSaid).join('; ')}` : ''; };
  await Promise.all(soon.map(async ([i, make, id, asked]) => { try { made.set(i, { ok: await make() }); } catch (e) { made.set(i, { why: ((/** @type {any} */ (e)?.message ?? String(e)) + await takes(id, asked)).replace(/\.$/, '') }); } tell(++read, soon.length + 1, 'making the models'); }));
  const done = /** @type {any[]} */ ([]); if (!ready.length) return { done, failed };
  if (kit.f !== f || !kit.may) return { done, failed: { n: 1, what: label(ready[0]), why: 'the person opened another scene, or went for a walk in this one, while it was made' } };
  const undo = f.session.editor, depth = () => undo.history().length;
  f.session.compose(`${who}: ${label(ready[0])}${ready.length > 1 ? ` and ${ready.length - 1} more` : ''}`, () => {
    for (const [i, s] of ready.entries()) {
      const before = depth(), m = made.get(i);
      try { if (m?.why) no(m.why); done.push({ do: s.do, ...one[s.do](s, kit, m?.ok, models) }); } catch (e) {
        if (depth() > before) { while (depth() > before) undo.undo(); undo.dropRedo(); }   // half a step is none
        f.onChange({ ...f.follower.follow(f.doc), label: null }); failed = { n: i + 1, what: label(s), why: /** @type {any} */ (e)?.message ?? String(e) }; break;
      }
    }
  });
  return { done, failed };
}

/** Names in place of ids for the places in a step. */
function where(world, s) {
  const out = /** @type {any} */ ({}); for (const k of WHERE) if (s[k] !== undefined) out[k] = ['on', 'beside'].includes(k) || (k === 'facing' && typeof s[k] === 'string') ? find(world, s[k]) : s[k]; return out;
}
function go(kit, node, s, label) {
  const { world, f } = kit, r = placeOf(world, node, where(world, s), roomOf(world)); f.move(r.moves, label); return r;
}
/** The names a model's settings have, so that a wrong one is told and not passed over. */
function known(made, /** @type {any} */ settings, name) {
  const list = made.settings ?? [], odd = Object.keys(settings ?? {}).filter((k) => !list.some((/** @type {any} */ l) => l.name === k));
  if (odd.length) no(list.length ? `${name} has no setting \`${odd[0]}\`. It has: ${list.map(settingSaid).join('; ')}` : `${name} has no settings`);
}
/** One setting: what it is called, what it is now and what it can be. */
export function settingSaid(/** @type {any} */ s) {
  // a length in the unit its value has: "400mm", from 250mm to 600mm
  const unit = s.kind === 'length' ? /[a-z]+$/.exec(String(s.value))?.[0] ?? 'm' : '', per = { mm: 1000, cm: 100 }[unit] ?? 1, end = (/** @type {number} */ v) => `${Math.round(v * per * 1000) / 1000}${unit}`;
  const range = s.choices?.length ? s.choices.join(' | ') : s.kind === 'color' ? 'a color' : s.kind === 'yes' ? 'yes | no' : s.least !== undefined && s.most !== undefined ? `${end(s.least)} to ${end(s.most)}` : s.kind;
  return `${s.name} = ${s.value} (${s.label}: ${range})`;
}

const one = {
  add(s, kit, made, models) {
    const { f, world } = kit, card = modelOf(models, s.model), name = s.name ?? made.made.name ?? card.name; known(made.made, s.settings, card.name);
    const fixed = card.kind === 'file' || (card.kind === 'yours' && !made.made.settings?.length), refs = made.refs, from = fixed ? undefined : kit.madeWith(card.id, texts(s.settings), made.made);
    const id = f.place(refs[0].ref, { name, made: from && refs.length > 1 ? { ...from, pieces: refs.slice(1).map((/** @type {any} */ r) => r.key) } : from }), node = world.tree.find(id);
    for (const r of refs.slice(1)) kit.piece(id, r, card.id, name);
    if (card.place && !WHERE.some((k) => s[k] !== undefined)) kit.entrance(id); else go(kit, node, s, 'Move');
    if (isLamp(node)) kit.light(id);
    if (s.state !== undefined) one.use({ id, state: s.state }, kit);
    return { id };
  },
  put(s, kit) {
    const { f, world } = kit, node = find(world, s.id), of = whole(f, node); if (of) no(`${world.names.get(node)} belongs to ${world.names.get(of)}, and goes where that goes: move \`${of.id}\``);
    if (!WHERE.some((k) => s[k] !== undefined)) no('it says nothing about where: give `at`, `on`, `wall`, `beside`, `turn` or `facing`');
    const only = ['turn', 'facing'].some((k) => s[k] !== undefined) && !['at', 'on', 'wall', 'beside'].some((k) => s[k] !== undefined);
    if (node.type === 'Camera') no('a view is set with `view`: the same name, with `from` and `to`');
    if (!node.model && node.type !== 'Marker') { if (s.at?.length !== 3) no('a light goes to `at` [x, y, z]'); f.move([{ id: node.id, matrix: new Matrix4().makeTranslation(...s.at) }], 'Move'); return { id: node.id }; }
    // only turned: where it is, as high as it is
    let gone; if (only) { const p = new Vector3().setFromMatrixPosition(node.object3d.matrixWorld), low = node.model ? world.boxOf(node).min.y - (node.file?.plan?.bodies?.some((/** @type {any} */ k) => !k.kinematic) ? HAIR : 0) : p.y; gone = go(kit, node, { ...s, at: [p.x, low, p.z] }, 'Move'); } else gone = go(kit, node, s, 'Move');
    return { id: node.id, along: gone.moves.map((/** @type {any} */ m) => m.id).filter((/** @type {string} */ id) => id !== node.id && world.thing(id) && !whole(f, world.thing(id))) };
  },
  set(s, kit, made) {
    const { f, world } = kit, node = find(world, s.id);
    if (node.type === 'PointLight' || node.type === 'SpotLight') {
      if (s.settings) no('a light has `color`, `strength` and `reach`, no `settings`');
      f.set(node.id, { ...(s.color && { color: s.color }), ...(s.strength !== undefined && { intensity: s.strength }), ...(s.reach !== undefined && { range: s.reach }) }, 'Change'); return { id: node.id };
    }
    if (!s.settings) no(`${world.names.get(node)} is no light: it takes \`settings\``);
    return remake(s, kit, made, node);
  },
  renew(s, kit, made) { return remake(s, kit, made, find(kit.world, s.id)); },
  remove(s, kit) {
    const { f, world } = kit, node = find(world, s.id), on = node.model ? loadOf(world, node).map((/** @type {any} */ l) => l.node.id) : [], name = world.names.get(node) ?? node.name;
    f.remove([node.id]);
    for (const id of on) { const n = world.tree.find(id); if (n) f.move([{ id, matrix: letDown(world, n) }], 'Move'); }
    return { what: `${name} is gone${on.length ? `, and what stood on it is on the floor: ${on.join(', ')}` : ''}` };
  },
  copy(s, kit) {
    const { f, world } = kit, node = find(world, s.id); if (!node.model) no('only things can be copied, no lights'); const of = whole(f, node); if (of) no(`${world.names.get(node)} is a piece of ${world.names.get(of)}`);
    const [id] = f.duplicate([node.id]), copy = world.tree.find(id); if (s.name) f.rename(id, s.name);
    const some = WHERE.some((k) => s[k] !== undefined); go(kit, copy, some ? s : { beside: node.id, side: 'right' }, 'Move');
    return { id };
  },
  rename(s, kit) { const n = find(kit.world, s.id); kit.f.rename(n.id, s.name.trim()); return { id: n.id }; },
  use(s, kit) {
    const { f, world } = kit, n = find(world, s.id), states = (n.states ?? []).map((/** @type {any} */ x) => x.name), name = world.names.get(n) ?? n.id;
    if (!states.length) no(`${name} is always as it is: it has no states`); const to = states.find((/** @type {string} */ x) => same(x, s.state)) ?? no(`${name} has no state ${JSON.stringify(s.state)}. It has: ${states.join(', ')}`);
    world.setState(n.id, to); f.keepStates('Use'); return { id: n.id };
  },
  light(s, kit) { return { id: kit.f.add('PointLight', { name: s.name ?? 'Light', matrix: new Matrix4().makeTranslation(...s.at), props: { color: s.color ?? '#ffd9a8', intensity: s.strength ?? 9, range: s.reach ?? 8 } }) }; },
  hour(s, kit) { setHour(kit.f, s.hour); return { what: `it is ${said(s.hour)} o’clock` }; },
  name(s, kit) { kit.rename(s.name.trim().slice(0, 60)); return { what: `the scene is called “${s.name.trim().slice(0, 60)}”` }; },
  entrance(s, kit) {
    const { f, world } = kit, there = f.first('Marker', (/** @type {any} */ n) => n.props?.purpose === 'spawn'), id = there?.id ?? f.add('Marker', { name: 'Entrance', matrix: new Matrix4(), props: { purpose: 'spawn' } });
    if (!s.at) no('`entrance` needs `at` [x, z], and `turn` or `facing` for where one looks on coming in'); go(kit, world.tree.find(id), s, 'Entrance'); return { id };
  },
  view(s, kit) {
    const from = new Vector3(...s.from), to = new Vector3(...s.to); if (from.distanceTo(to) < 0.05) no('`from` and `to` are the same place');
    const m = new Matrix4().lookAt(from, to, Math.abs(to.clone().sub(from).normalize().y) > 0.999 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0)), q = new Quaternion().setFromRotationMatrix(m);
    const matrix = new Matrix4().compose(from, q, new Vector3(1, 1, 1)), there = kit.world.views().find((/** @type {any} */ v) => same(v.name, s.name));
    if (there) kit.f.move([{ id: there.id, matrix }], 'Move'); else kit.f.add('Camera', { name: s.name, matrix, props: { focalLength: 20 } });
    return { what: `the view “${s.name}” ${there ? 'looks from there now' : 'is there'}, for \`scene_look\` and for the person` };
  },
};
function remake(s, kit, made, node) {
  const { f, world } = kit, name = world.names.get(node), from = f.madeFrom(node.id), of = whole(f, node);
  if (of) no(`${name} belongs to ${world.names.get(of)}, whose settings it goes by: change \`${of.id}\``);
  if (!from?.model) no(`${name} has no settings: it isn’t made by VRMX Studio`);
  if (!made) no(`${name} only came with this call: give its \`settings\` in \`add\`, or change them with the next call`);
  known(made.made, s.settings, name); kit.remake(node.id, made, kit.madeWith(from.model, { ...from.settings, ...texts(s.settings) }, made.made));
  return { id: node.id, set: texts(s.settings) };
}

/** A thing in a line: what it is, how large, and where. */
export function lineOf(world, n, floor = 0) {
  const name = world.names.get(n) ?? n.name ?? n.id, w = world.whereIs(n), size = n.model ? world.sizeOf(n) : null, low = n.model ? world.boxOf(n).min.y : w.at[1];
  const up = Math.abs(low - floor) > 0.05 ? `, ${said(low)} up` : '';
  return `${n.id}${same(n.id, name) ? '' : ` (${name})`}: ${size ? `${size.map(said).join(' × ')} m, ` : ''}at ${said(w.at[0])}, ${said(w.at[2])}${up}, turn ${Math.round(turnOf(n.object3d.matrixWorld)) % 360}`;
}
