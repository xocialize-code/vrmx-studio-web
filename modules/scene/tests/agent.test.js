// An agent furnishes: its tools through useFurnish itself, with the specification's own items as the models. The picture and the view are stand-ins.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Quaternion, Vector3 } from 'three';
import { reactive } from 'vue';
import { openWorld, worldOf } from '../src/scene/world.js';
import { useFurnish } from '../src/useFurnish.ts';
import { createAgent } from '../src/agent/agent.js';
import { readFileSync } from 'node:fs';
import { misfit, settingSaid, TAKES } from '../src/agent/steps.js';

const spec = (name) => new Uint8Array(readFileSync(fileURLToPath(new URL(`../../../../vrmx-specification/${name}`, import.meta.url))));
const url = (name) => `data:application/octet-stream;base64,${Buffer.from(spec(`fixtures-vrmxi/items/${name}.vrmxi`)).toString('base64')}`;
const MODELS = [
  { id: 'ready:stool', name: 'Stool', about: 'To sit on.', group: 'Furniture', kind: 'ready', file: 'stool' }, { id: 'ready:chest', name: 'Chest', group: 'Furniture', kind: 'ready', file: 'chest' },
  { id: 'ready:switch', name: 'Light Switch', group: 'Lamps', kind: 'ready', file: 'switch' }, { id: 'agent:1', name: 'Box', group: 'Drafts', kind: 'agent', file: 'prop' }, { id: 'ready:box', name: 'Box', group: 'Others', kind: 'ready', file: 'prop' },
];
async function start({ open = true, who = 'Tester' } = {}) {
  /** Where the sliders of the draft stand in the 3D Builder, and the models there are. */
  const there = { sliders: {}, models: MODELS };
  const scenes = [{ id: 'yours:a', name: 'Kitchen', kind: 'yours' }, { id: 'ready:b', name: 'The Copper Kettle', about: 'a coffee shop with a counter', kind: 'ready' }];
  let world = null; const saved = [], built = [], state = { busy: '', asks: null, walking: false, held: false }, ui = reactive({ notice: '', view: 'outside', kept: '' }), from = reactive({ id: null, own: false, fresh: false, name: '' });
  const host = {
    models: async () => there.models, author: async () => who, // what VRMX Studio does with one: a new entry or the old one, and the mark of an agent as it was sent
    save: async (o) => { saved.push(o); let c = scenes.find((s) => s.id === o.over); if (!c) scenes.push(c = { id: `yours:${scenes.length}`, kind: 'yours' }); Object.assign(c, { name: o.name, agent: o.agent }); return { saved: o.name, id: c.id }; },
    model: async ({ id, settings: given, sliders: then }) => { const m = MODELS.find((x) => x.id === id), sliders = id.startsWith('agent:') ? then ?? { ...there.sliders } : {}, settings = { ...sliders, ...given }; built.push([id, settings]); return settings.wood === 'jelly' ? { failed: 'there is no wood called jelly' } : { name: m.name, pieces: [{ url: url(m.file), ext: 'vrmxi', key: 'model' }], settings: [{ name: 'wood', label: 'Wood', kind: 'choice', value: settings.wood ?? 'oak', choices: ['oak', 'walnut'] }, { name: 'tall', label: 'Height', kind: 'text', value: settings.tall ?? '56cm' }], sliders }; },
  };
  const stage = { edited() {}, setView: () => true, pose: () => ({ position: { x: 0, y: 2, z: 5 } }) };
  const furnish = useFurnish({ stage: () => stage, world: () => world, host, ui, from, chosen: () => null, choose: () => null, told: () => {}, walking: () => state.walking, picture: async () => new Blob([new Uint8Array([1])]), ask: async () => 'yes' });
  const show = async (w, whence) => { world = w; Object.assign(from, whence); furnish.open(w); return { ok: true }; };
  if (open) await show(await openWorld(spec('fixtures-vrmxs/scenes/small-room.vrmxs'), { stubTextures: true }), { fresh: false, name: 'Small Room' });
  const agent = createAgent({ kit: furnish.kit, page: {
    who: () => ({ id: 'spec', name: 'Spec', names: ['Spec', 'Spec-F', 'Isa'], byName: (n) => ({ spec: 'spec', 'spec-f': 'spec-f', isa: 'isa' })[(n ?? 'spec').toLowerCase()] ?? null }), bring: async (b, name) => ({ id: 'x', name: name.replace('.vrmxa', '') }),
    seen: () => ({ position: new Vector3(1, 1.6, 4), quaternion: new Quaternion() }), scenes: () => scenes, picture: async () => new Uint8Array([1]), state: () => ({ ...state, unsaved: furnish.unsaved.value, mine: furnish.state.value.mine, card: from.id }),
    begin: async (_place, _settings, name = 'My Scene') => show(await worldOf({ doc: furnish.fresh(name), files: new Map() }), { id: null, fresh: true, name }), open: async (id) => show(await openWorld(spec('fixtures-vrmxs/scenes/small-room.vrmxs'), { stubTextures: true }), { id, fresh: false, name: 'Small Room' }), stage: () => stage, save: ({ over, by, agent }) => furnish.save({ asNew: !over, by, agent }), base64: async (b) => Buffer.from(b).toString('base64'),
  } });
  return { agent: (tool, given, name = 'Claude', app, tell) => agent(tool, given, name, app, tell), furnish, state, saved, scenes, built, there, get f() { return furnish.furnishing; }, get world() { return world; } };
}
const ids = (t) => t.f.doc.nodes.map((n) => n.id);

describe('what is told of the tools', () => {
  const card = JSON.parse(readFileSync(new URL('../agent/module.json', import.meta.url), 'utf8')), step = card.tools.find((x) => x.name === 'do').input.steps.items.properties;
  it('has every step, and all that one can take', () => { expect(step.do.enum).toEqual([...Object.keys(TAKES), 'undo']); expect(Object.keys(step).sort()).toEqual([...new Set(['do', ...Object.values(TAKES).flat()])].sort()); });
  it('names every tool the page has', async () => { const t = await start(); for (const x of ['status', ...card.tools.map((y) => y.name), 'list', 'open', 'save', 'export', 'may']) expect((await t.agent(x, {})).text, x).not.toContain('has no tool'); expect((await t.agent('fly')).text).toContain('no tool fly'); });
});

describe('an agent reads', () => {
  it('has every step in the guide for agents, with all that it takes', () => {
    const guide = readFileSync(new URL('../agent/furnishing-scenes/SKILL.md', import.meta.url), 'utf8');
    for (const [step, takes] of Object.entries(TAKES)) { expect(guide).toContain(`\`${step}\``); for (const t of takes) expect(guide, `${step}: ${t}`).toContain(t); }
  });
  it('changes nothing when the person stops it while the models are made', async () => {
    const t = await start(), was = t.f.text(), r = await t.agent('do', { steps: [{ do: 'add', model: 'Stool', at: [0, 0] }, { do: 'add', model: 'Chest', at: [1, 0] }] }, 'Claude', undefined, (done) => { if (done) throw new Error('the person stopped it'); });
    expect(r.refused).toBe(true); expect(r.text).toContain('person stopped it'); expect(t.f.text()).toBe(was); expect((await t.agent('do', { steps: [{ do: 'add', model: 'Stool', at: [0, 0] }] })).refused).toBeFalsy();
  });
  it('says a setting in the unit it has', () => {
    expect(settingSaid({ name: 'back', label: 'Height of the back', kind: 'length', value: '400mm', least: 0.25, most: 0.6 })).toBe('back = 400mm (Height of the back: 250mm to 600mm)');
    expect(settingSaid({ name: 'ww', label: 'Window width', kind: 'length', value: '1.2m', least: 0.7000000000000001, most: 2.4 })).toBe('ww = 1.2m (Window width: 0.7m to 2.4m)');
    expect(settingSaid({ name: 'n', label: 'Seats', kind: 'whole', value: '2', least: 1, most: 3 })).toBe('n = 2 (Seats: 1 to 3)');
  });
  it('a loose thing is put down a hair above, or a round one falls through a round table (Rapier 0.21)', async () => {
    const t = await start(); await t.agent('open', { new: true, name: 'Bare' }); await t.agent('do', { steps: [{ do: 'add', model: 'Stool', at: [0, 0] }, { do: 'add', model: 'Chest', at: [2, 0] }] });
    const y = (id) => { const n = t.world.thing(id); return { loose: n.file.plan.bodies.some((b) => !b.kinematic), low: t.world.boxOf(n).min.y }; }, [stool, chest] = [y('stool'), y('chest')];
    expect(stool.loose).toBe(true); expect(stool.low).toBeCloseTo(1e-4, 6); expect(chest.loose).toBe(false); expect(chest.low).toBeCloseTo(0, 6);
    await t.agent('do', { steps: [{ do: 'put', id: 'stool', turn: 40 }] }); expect(y('stool').low).toBeCloseTo(1e-4, 6);
  });
  it('a view of the same name looks from somewhere else then, and can be taken away', async () => {
    const t = await start(), see = (from) => ({ do: 'view', name: 'Corner', from, to: [0, 1, 0] }), views = () => t.f.doc.nodes.filter((n) => n.type === 'Camera' && n.name === 'Corner');
    await t.agent('do', { steps: [see([1, 1.6, 1])] }); const r = await t.agent('do', { steps: [see([2, 1.5, 0])] });
    expect(r.text).toContain('“Corner” looks from there now'); expect(views().length).toBe(1); expect(views()[0].transform.p).toEqual([2, 1.5, 0]);
    expect((await t.agent('do', { steps: [{ do: 'put', id: 'Corner', at: [0, 0] }] })).text).toContain('a view is set with `view`');
    await t.agent('do', { steps: [{ do: 'remove', id: 'Corner' }] }); expect(views().length).toBe(0);
  });
  it('finds the scenes and the models', async () => {
    const t = await start(), all = (await t.agent('list')).text;
    for (const w of ['Kitchen', 'The Copper Kettle (a coffee shop with a counter)', 'Stool: To sit on.', 'Drafts by agents']) expect(all).toContain(w);
    expect((await t.agent('list', { filter: 'lamps' })).text).toContain('Light Switch');
    expect((await t.agent('list', { name: 'stool' })).text).toContain('wood = oak (Wood: oak | walnut)');
    expect(await t.agent('list', { name: 'Sofa' })).toEqual({ refused: true, text: expect.stringContaining('There is no model called "Sofa"') });
  });
  it('gets the room in numbers, and one thing closer', async () => {
    const t = await start(), all = (await t.agent('read')).text;
    expect(all).toMatch(/“.+”.*things.*of 200,000 triangles/); expect(all).toContain('stool-1'); expect(all).toContain('## Things'); expect(all).toContain('looks at it from 1, 1.6, 4, towards the back (-z).');
    const one = (await t.agent('read', { id: 'Stool 1' })).text; expect(one).toContain('One can sit on it.'); expect(one).toContain('It has no settings.');
    expect((await t.agent('read', { id: 'sofa' })).refused).toBe(true);
  });
});

describe('an agent furnishes', () => {
  it('does several steps as one step of undo, with its name on it', async () => {
    const t = await start(), before = t.f.text(), r = await t.agent('do', { steps: [{ do: 'add', model: 'Chest', at: [2.4, -2.3], turn: 90 }, { do: 'add', model: 'stool', name: 'Low Stool', beside: 'chest', side: 'front', gap: 0.1, settings: { wood: 'walnut' } }, { do: 'put', id: 'low-stool', turn: 45 }] });
    expect(r.refused).toBeUndefined(); expect(r.text).toMatch(/^1\. add: chest: .*at 2\.4, -2\.3, turn 90/); expect(r.text).toContain('2. add: low-stool (Low Stool)'); expect(r.text).toContain('turn 45');
    expect(t.f.history.undo).toBe('Claude: Add Chest and 2 more'); expect(t.f.madeFrom('low-stool')).toEqual({ model: 'ready:stool', settings: { wood: 'walnut' } });
    expect((await t.agent('do', { steps: [{ do: 'undo' }] })).text).toContain('is undone'); expect(t.f.text()).toBe(before); t.f.redo(); expect(ids(t)).toContain('low-stool');
  });
  it('never undoes what the person did', async () => {
    const t = await start(); t.furnish.rename('stool-1', 'Mine'); const r = await t.agent('do', { steps: [{ do: 'undo' }] }); expect(r.refused).toBe(true); expect(r.text).toContain('person’s own'); expect(t.f.node('stool-1').name).toBe('Mine');
    await t.agent('do', { steps: [{ do: 'rename', id: 'Mine', name: 'Yours' }] }); expect((await t.agent('do', { steps: [{ do: 'undo' }] }, 'Other')).refused).toBe(true);
  });
  it('stops at the first step that fails, keeps what came before and leaves nothing half done', async () => {
    const t = await start(), r = await t.agent('do', { steps: [{ do: 'add', model: 'Chest' }, { do: 'add', model: 'Stool', on: 'nowhere' }, { do: 'remove', id: 'chest' }] });
    expect(r.refused).toBeUndefined(); expect(r.text).toContain('2. Add Stool was NOT done: there is nothing called "nowhere"'); expect(r.text).toContain('Nothing after it was tried'); expect(ids(t)).toContain('chest'); expect(ids(t)).not.toContain('stool'); expect(t.world.thing('stool')).toBeFalsy();
    expect(t.f.history).toEqual({ undo: 'Claude: Add Chest and 2 more', redo: null });
    const was = t.f.text(), bad = await t.agent('do', { steps: [{ do: 'add', model: 'Stool', settings: { wood: 'jelly' } }] }); expect(bad.refused).toBe(true); expect(bad.text).toContain('no wood called jelly'); expect(bad.text).toMatch(/It takes wood = oak \(Wood: oak \| .*\)\. Nothing after it/); expect(t.f.text()).toBe(was); expect(t.f.history.redo).toBe(null);
  });
  it('is told what a step takes', async () => {
    const t = await start(), why = async (s) => { const r = await t.agent('do', { steps: [s] }); expect(r.refused).toBe(true); return r.text; };
    expect(await why({ do: 'paint' })).toContain('There are: add, put'); expect(await why({ do: 'add', model: 'Stool', where: 1 })).toContain('doesn’t take `where`'); expect(await why({ do: 'add', model: 'Stool', settings: { color: 'red' } })).toContain('no setting `color`. It has: wood');
    expect(await why({ do: 'put', id: 'stool-1' })).toContain('nothing about where'); expect(await why({ do: 'add', model: 'Stool', at: ['a', 1] })).toContain('`at` is [x, z]'); expect(await why({ do: 'use', id: 'stool-1', state: 'open' })).toContain('no states');
    expect(misfit({ do: 'light', at: [0, 1] })).toContain('all three'); expect(misfit(null)).toContain('there is no step');
  });
  it('changes settings and takes the newest draft', async () => {
    const t = await start(); await t.agent('do', { steps: [{ do: 'add', model: 'Stool', name: 'A' }, { do: 'add', model: 'Box', name: 'B' }] });
    expect(t.f.madeFrom('b').model).toBe('agent:1');   // its own draft before the ready-made one of the same name
    const r = await t.agent('do', { steps: [{ do: 'set', id: 'a', settings: { wood: 'walnut' } }, { do: 'renew', id: 'b' }, { do: 'renew', id: 'a' }] }); expect(r.text).not.toContain('NOT done'); expect(t.f.madeFrom('a').settings).toEqual({ wood: 'walnut' }); expect(t.built.at(-1)).toEqual(['ready:stool', { wood: 'walnut' }]);
    const late = await t.agent('do', { steps: [{ do: 'copy', id: 'a', name: 'C' }, { do: 'set', id: 'C', settings: { wood: 'oak' } }] }); expect(late.text).toContain('only came with this call'); expect(t.f.doc.nodes.map((n) => n.name)).toContain('C');
  });
  it('sets light, the hour, the way in, a view and the name', async () => {
    const t = await start(), r = await t.agent('do', { steps: [{ do: 'light', at: [0, 2, 0], name: 'Glow' }, { do: 'set', id: 'Glow', strength: 3 }, { do: 'hour', hour: 18.5 }, { do: 'entrance', at: [0, 1], turn: 180 }, { do: 'view', name: 'Corner', from: [1, 1.6, 1], to: [0, 1, 0] }, { do: 'name', name: 'Den' }] });
    expect(r.text).not.toContain('NOT done'); expect(t.f.node('glow').props).toMatchObject({ intensity: 3, color: '#ffd9a8' }); expect(t.world.entrance().facing.z).toBeCloseTo(-1, 3); expect(t.world.views().map((v) => v.name)).toContain('Corner'); expect(t.f.doc.name).toBe('Den'); expect((await t.agent('read')).text).toContain('Daylight: 6:30 PM');
  });
  it('takes a thing away, and what stood on it comes down', async () => {
    const t = await start(); await t.agent('do', { steps: [{ do: 'add', model: 'Chest', at: [2.4, -2.3] }, { do: 'add', model: 'Box', on: 'chest' }] }); const high = t.world.boxOf(t.world.thing('box')).min.y; expect(high).toBeGreaterThan(0.2);
    const r = await t.agent('do', { steps: [{ do: 'remove', id: 'chest' }] }); expect(r.text).toContain('on the floor: box'); expect(t.world.boxOf(t.world.thing('box')).min.y).toBeLessThan(0.05);
  });
  it('says what stands in something else', async () => {
    const t = await start(), r = await t.agent('do', { steps: [{ do: 'add', model: 'Chest', at: [2.4, -2.3] }, { do: 'add', model: 'Chest', name: 'Second', at: [2.5, -2.3] }] }); expect(r.text).toMatch(/second stands \d+ cm deep in the collision shape of chest: the shortest way out is/);
    expect((await t.agent('do', { steps: [{ do: 'put', id: 'second', at: [2.5, 1.4, -2.3] }] })).text).toMatch(/second hangs in the air, \d+ cm above/);
  });
});

describe('a thing keeps how it was made', () => {
  const add = { do: 'add', model: 'agent:1', name: 'Case', at: [2, 0] };
  it('with the sliders its draft had then, whatever somebody does to them later', async () => {
    const t = await start(); t.there.sliders = { tall: '58cm' }; await t.agent('do', { steps: [add] });
    expect(t.f.madeFrom('case')).toEqual({ model: 'agent:1', settings: {}, sliders: { tall: '58cm' } });
    t.there.sliders = { tall: '64cm' }; expect((await t.agent('read', { id: 'case' })).text).toContain('tall = 58cm');
    // a new color changes the color, and nothing else
    const r = await t.agent('do', { steps: [{ do: 'set', id: 'case', settings: { wood: 'walnut' } }] }); expect(r.text).toContain('now with wood = walnut'); expect(t.built.at(-1)).toEqual(['agent:1', { tall: '58cm', wood: 'walnut' }]);
    expect(t.f.madeFrom('case')).toEqual({ model: 'agent:1', settings: { wood: 'walnut' }, sliders: { tall: '58cm' } });
    // by hand as well
    await t.furnish.setSetting('case', 'wood', 'oak'); expect(t.built.at(-1)).toEqual(['agent:1', { tall: '58cm', wood: 'oak' }]);
    // renewed it is as the draft is now, with what was set about this one
    await t.agent('do', { steps: [{ do: 'renew', id: 'case' }] }); expect(t.f.madeFrom('case')).toEqual({ model: 'agent:1', settings: { wood: 'oak' }, sliders: { tall: '64cm' } });
    t.there.sliders = {}; await t.agent('do', { steps: [{ do: 'renew', id: 'case' }, { do: 'set', id: 'case', settings: { wood: 'walnut' } }] }); expect(t.f.madeFrom('case')).toEqual({ model: 'agent:1', settings: { wood: 'walnut' } });
  });
  it('and says so when its model is gone, for an agent and for the person', async () => {
    const t = await start(); await t.agent('do', { steps: [add] }); t.there.models = MODELS.filter((m) => m.id !== 'agent:1');
    const r = await t.agent('read', { id: 'case' }); expect(r.text).toContain('settings can’t be changed any more'); expect(r.text).not.toContain('It has no settings');
    await t.furnish.readSettings('case'); expect(t.furnish.settings.value).toEqual({ of: 'case', list: [], gone: true });
  });
  it('and a move says what went along', async () => {
    const t = await start(); await t.agent('do', { steps: [{ do: 'add', model: 'Chest', name: 'Base', at: [2, 0] }, { do: 'add', model: 'agent:1', name: 'Case', on: 'base' }] });
    expect((await t.agent('do', { steps: [{ do: 'put', id: 'base', at: [2, 0.3] }] })).text).toContain('With it went: case');
    expect((await t.agent('do', { steps: [{ do: 'put', id: 'case', turn: 20 }] })).text).not.toContain('With it went');
  });
});

describe('an agent is given a file', () => {
  it('that it can put in like any model, with its maker’s name', async () => {
    const t = await start(); expect((await t.agent('may', { name: 'Vase.vrmxi' })).endings).toEqual(['vrmxi', 'vrmxw', 'glb', 'vrmxa']);
    const r = await t.agent('import', { name: 'Stool.vrmxi', url: url('stool') }), name = JSON.parse(/"model": (".*?") }/.exec(r.text)[1]); expect(r.text).toContain('can be put in now'); expect(r.text).toMatch(/It is by .+/); expect(r.text).toMatch(/It is [\d.]+ × [\d.]+ × [\d.]+ m/); expect(r.text).not.toContain('plain model'); expect(t.f.history.undo).toBe(null);
    expect((await t.agent('list')).text).toContain('Files the person opened for you'); expect((await t.agent('list', { name: name })).text).toContain('It has no settings');
    const put = await t.agent('do', { steps: [{ do: 'add', model: name, name: 'Theirs', at: [2, 0] }] }); expect(put.refused).toBeUndefined(); expect(t.f.madeFrom('theirs')).toBe(null); expect(t.built.length).toBe(0); expect(t.world.thing('theirs')).toBeTruthy();
    expect((await t.agent('do', { steps: [{ do: 'add', model: name, settings: { wood: 'oak' } }] })).text).toContain('has no settings');
    // in the next scene it is there still
    await t.agent('save', { name: 'Den' }); await t.agent('open', { new: true, name: 'Yard' }); expect((await t.agent('do', { steps: [{ do: 'add', model: name, at: [0, 0] }] })).refused).toBeUndefined();
  });
  it('or is told why not, before anybody is asked', async () => {
    const t = await start(), may = async (name) => { const r = await t.agent('may', { name }); expect(r.refused).toBe(true); return r.text; };
    expect(await may('room.vrmxs')).toContain('scene of its own'); expect(await may('rain.mp3')).toContain('sound'); expect(await may('x.blend')).toContain('.vrmxi, .vrmxw, .glb'); t.state.walking = true; expect(await may('x.glb')).toContain('walking');
    expect((await (await start({ open: false })).agent('may', { name: 'x.glb' })).text).toContain('No scene is open');
    t.state.walking = false; const broken = await t.agent('import', { name: 'x.vrmxi', url: 'data:application/octet-stream;base64,AAAA' }); expect(broken.refused).toBe(true); expect((await t.agent('list')).text).not.toContain('Files the person');
  });
});

describe('an agent leaves the person’s work alone', () => {
  it('waits while they walk, hold something or are asked', async () => {
    const t = await start(); for (const [k, v, word] of [['walking', true, 'walking'], ['held', true, 'moving something'], ['asks', 'Save?', 'being asked'], ['busy', 'Opening…', 'still at it']]) { const was = t.state[k]; t.state[k] = v; const r = await t.agent('do', { steps: [{ do: 'add', model: 'Stool' }] }); expect(r.refused).toBe(true); expect(r.text).toContain(word); t.state[k] = was; }
  });
  it('opens and begins nothing over changes that aren’t saved, and saves only under a new name', async () => {
    const t = await start(); await t.agent('do', { steps: [{ do: 'add', model: 'Stool' }] });
    for (const [tool, given] of [['open', { name: 'Kitchen' }], ['open', { name: 'coffee shop' }], ['open', { new: true }]]) { const r = await t.agent(tool, given); expect(r.refused).toBe(true); expect(r.text).toContain('aren’t saved'); }
    expect((await t.agent('save', { name: 'kitchen' })).text).toContain('already'); expect(t.saved.length).toBe(0);
    expect((await t.agent('save', { name: 'Den' })).text).toContain('Saved in the person’s Library as “Den”'); expect(t.saved[0]).toMatchObject({ name: 'Den', over: null }); expect(t.f.unsaved(true)).toBe(false);
    expect((await t.agent('open', { new: true, name: 'Yard' })).text).toContain('“Yard”'); expect(t.f.history.undo).toBe(null);
    expect((await t.agent('open', { new: true, name: 'Other Yard' })).text).toContain('“Other Yard”');   // nothing was done in the first one: it can go
  });
  it('saves again over a scene it made, until somebody else works on it', async () => {
    const t = await start(), add = (name) => t.agent('do', { steps: [{ do: 'add', model: 'Stool', name }] }), save = (given, who) => t.agent('save', given, who); await t.agent('open', { new: true, name: 'Den' }); await add('A');
    expect((await save({})).text).toContain('`name` says');   // nowhere yet
    expect((await save({ name: 'Den' })).text).toContain('You can save it again, over itself'); const id = t.scenes.at(-1).id; expect(t.saved[0]).toMatchObject({ over: null, by: 'Claude', agent: 'Claude' });
    await add('B'); expect((await save({})).text).toContain('“Den” is saved again'); expect(t.saved[1]).toMatchObject({ name: 'Den', over: id, by: 'Claude', agent: 'Claude' });
    await add('C'); expect((await save({ name: 'den' })).text).toContain('saved again'); expect(t.saved[2]).toMatchObject({ over: id }); expect(t.scenes.length).toBe(3);
    await add('D'); const other = await save({}, 'Codex'); expect(other.refused).toBe(true); expect((await save({ name: 'Den' }, 'Codex')).text).toContain('a scene Claude made');
    // under another name it is a copy, and the first one stays
    expect((await save({ name: 'Den 2' })).text).toContain('as “Den 2”'); expect(t.saved.at(-1).over).toBe(null); expect((await save({ name: 'Den' })).text).toContain('it isn’t the one that is open');
    // a lamp somebody lit is nothing; a chair they moved makes it theirs
    t.f.tried.add(t.f.session.editor.history().at(-1)); expect(t.f.othersThan('Claude')).toBe(false); t.furnish.rename('a', 'My Chair'); expect(t.f.othersThan('Claude')).toBe(true);
    const last = await save({}); expect(last.text).toContain('from now on it is theirs'); expect(t.saved.at(-1).agent).toBeUndefined(); expect(t.saved.at(-1).over).not.toBe(null);
    await add('E'); const r = await save({ name: 'Den 2' }); expect(r.refused).toBe(true); expect(r.text).toContain('is the person’s'); expect((await save({ name: 'Den 3' })).refused).toBeUndefined();
  });
  it('never saves over a scene of the person’s, open or not', async () => {
    const t = await start(); await t.agent('open', { name: 'Kitchen' }); await t.agent('do', { steps: [{ do: 'add', model: 'Stool' }] });
    for (const name of ['Kitchen', undefined, 'The Copper Kettle']) { const r = await t.agent('save', { name }); expect(r.refused).toBe(true); } expect(t.saved.length).toBe(0);
    await t.furnish.save(); expect(t.saved[0]).toMatchObject({ over: 'yours:a' }); expect(t.saved[0].by).toBeUndefined();
  });
  it('gives up a scene that the person has saved', async () => {
    const t = await start(); await t.agent('open', { new: true, name: 'Den' }); await t.agent('do', { steps: [{ do: 'add', model: 'Stool' }] }); await t.agent('save', { name: 'Den' }); await t.furnish.save();
    expect(t.scenes.at(-1).agent).toBeUndefined(); expect((await t.agent('save', {})).refused).toBe(true); expect((await t.agent('save', { name: 'Den' })).text).toContain('is the person’s');
  });
  it('is told when nobody has said whose work it is, and the name stays', async () => { const t = await start({ who: null }), was = t.f.doc.name, r = await t.agent('save', { name: 'Den' }); expect(r.refused).toBe(true); expect(t.f.doc.name).toBe(was); });
  it('needs something open', async () => { const t = await start({ open: false }); expect((await t.agent('do', { steps: [{ do: 'add', model: 'Stool' }] })).text).toContain('No scene is open'); expect((await t.agent('list')).text).toContain('No scene is open'); });
it('gives the scene as a file, to try it out', async () => {
    const t = await start(), r = await t.agent('check', { walk: ['0,1.5/2,0'] }); expect(r.file.name).toMatch(/\.vrmxs$/); expect(r.file.base64.length).toBeGreaterThan(1000); expect(r.try.asked.from.length).toBe(2); expect(r.try.asked.walk).toEqual(['0,1.5/2,0']); expect(Array.isArray(r.try.wrong)).toBe(true); expect(t.f.unsaved(true)).toBe(false);
    for (const walk of ['0,1', [1], Array(13).fill('0,1/1,1')]) expect((await t.agent('check', { walk })).text).toContain('`walk` is a list');
  });
  it('gives it as a file for elsewhere, with whose work it is', async () => {
    const t = await start(), r = await t.agent('export', { format: 'scene' }, 'Claude', { author: 'Tester', library: true }); expect(r.file.name).toMatch(/\.vrmxs$/); expect(r.words).toMatch(/^the scene “.+” with everything in it$/); expect(typeof r.note).toBe('string');
    const no = await t.agent('export', {}, 'Claude', { author: '', library: true }); expect(no.refused).toBe(true); expect(no.text).toContain('Made By…');
  });
  it('says in time that nobody has said whose work it is, or that there is no Library', async () => {
    const t = await start(), app = { author: '', library: true }; for (const [tool, given] of [['list', {}], ['open', { name: 'Kitchen' }], ['open', { new: true, name: 'Den' }]]) expect((await t.agent(tool, given, 'Claude', app)).text).toContain('Made By…');
    expect((await t.agent('list', {}, 'Claude', { author: 'Tester', library: true })).text).not.toContain('Made By…'); expect((await t.agent('save', { name: 'Den' }, 'Claude', app)).refused).toBe(true); expect((await t.agent('save', { name: 'Den' }, 'Claude', { author: 'Tester', library: false })).text).toContain('working folder');
  });
  it('tells how it stands, in a line, and how far it is', async () => {
    expect((await (await start({ open: false })).agent('status')).text).toBe('no scene is open'); const t = await start(), told = []; expect((await t.agent('status')).text).toMatch(/^“.+” is open, \d+ things$/);
    await t.agent('do', { steps: [{ do: 'add', model: 'Stool' }, { do: 'add', model: 'Chest' }] }, 'Claude', undefined, (...a) => told.push(a)); expect(told.map((x) => x[0])).toEqual([0, 1, 2]); expect(told[0][1]).toBe(3);
    expect((await t.agent('status')).text).toContain('aren’t saved'); t.state.walking = true; expect((await t.agent('status')).text).toContain('walks through it');
  });
});
