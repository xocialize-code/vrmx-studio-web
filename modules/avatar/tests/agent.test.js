// The agent that works in the Avatar Editor (src/agent), on a real character with the real wardrobe and without a page: what each step does, what it says, what is one step of undo, and what it never touches.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { effectScope } from 'vue';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import card from '../agent/module.json';
import { createAgent } from '../src/agent/agent.js';
import { COLORS, named, RESETS, STEPS } from '../src/agent/steps.js';
import { PARTS } from '../src/agent/report.js';
import { viewOf, VIEWS } from '../src/agent/views.js';
import { STATES } from '../src/states/show.js';
import { OUTFITS, withCuts } from '../src/wardrobe/catalog.js';
import { createClothes } from '../src/wardrobe/clothes.js';
import { readBundle } from '@vrmxa-core/index.js';
import { readItem } from '@vrmxa-core/vrmxw.js';
import { drawAvatar } from '@vrmxa-core/closet/index.js';
import { hairThroughHats } from '../src/hair/hats.js';
import { skinOutside } from '@vrmxa-core/closet/hide.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { createCharacterStore } from '../src/character/store.js';
import { createPresetLibrary } from '../src/eyes/presets.js';
import designer from '../../item/src/wardrobe/index.js';

const at = (p) => fileURLToPath(new URL(p, import.meta.url)), file = (p) => new Uint8Array(readFileSync(at(p)));
const spec = file('../../../../vrmx-specification/assets/spec/spec.vrm'), full = file('../../../../vrmx-specification/fixtures/characters/full.vrmxa');
const library = '../../../src/assets/library/', HAIRS = JSON.parse(readFileSync(at(`${library}hair/index.json`), 'utf8')), EYES = JSON.parse(readFileSync(at(`${library}eyes/index.json`), 'utf8'));
const cards = withCuts(), scopes = [];
let hairItem; beforeAll(() => { hairItem = file(`${library}hair/${HAIRS[0].id}/item.vrmxw`); });
afterEach(() => { for (const s of scopes.splice(0)) s.stop(); });

/** A page as the agent sees one: a store, a wardrobe, and a stage that only remembers what it was asked. */
async function start({ now = { t: 1000 }, maker = designer } = {}) {
  const presets = createPresetLibrary({ list: EYES, read: async (id, f) => file(`${library}eyes/${id}/${f}`) }), store = createCharacterStore({ spec: async () => spec, now: () => now.t, presets }), ch = store.state, scope = effectScope(); scopes.push(scope);
  await store.newCharacter({ name: 'Mira' });
  const clothes = scope.run(() => createClothes({ store, makers: [{ id: 'item', holds: 'x-xocialize.outfit-recipe', verb: 'Edit Shape' }], load: async () => ({ cards, outfits: OUTFITS, more: { item: { ...maker, module: 'item' } } }) }));
  const seen = { shown: 0, held: [], moods: [], shots: [], brought: [], sent: [] }, person = { busy: '', at: null };
  const page = {
    ready: async () => {}, state: () => ({ name: ch.name, unsaved: ch.dirty && (ch.revision > 0 || ch.history.undo.length > 0), busy: ch.busy || person.busy, at: person.at }), shown: async () => { seen.shown++; },
    hold: (words) => { ch.busy = words; seen.held.push(words); return () => { ch.busy = ''; }; }, begin: (o) => store.newCharacter(o), openFile: (bytes, name) => store.openCharacter(bytes, name),
    sent: async () => seen.sent, openSent: async (id) => { const p = seen.sent.find((x) => x.id === id), r = await store.openCharacter(p.bytes, `${p.name}.vrmxa`); if (r.ok) ch.dirty = true; return r; },
    shots: async (o) => { seen.shots.push(o); }, whereIs: (what) => (what === 'nowhere' ? null : { at: [0, 1.4, 0], size: 0.3 }), mood: (s) => { seen.moods.push(s); },
    designs: async () => EYES.map((e) => ({ ...e, own: false })), readDesign: async () => {}, bringEyes: async (e) => { seen.brought.push(e); return EYES[0].id; }, hairs: () => [...ch.hairs.map((h) => ({ closet: h.id, name: h.name })), ...HAIRS.filter((h) => !ch.hairs.some((x) => x.id === h.item))],
    wearPreset: async (id) => store.wearHair(file(`${library}hair/${id}/item.vrmxw`), { source: 'the presets' }), recolor: (hex) => store.recolourHair(hex), resetPanel: (id) => { seen.reset = id; },
  };
  const run = createAgent({ store, clothes, page }), agent = (tool, given = {}, who = 'Ada', tell) => run(tool, given, who, { author: 'Mira', library: true }, tell);
  const doing = async (...steps) => { const r = await agent('do', { steps }); if (r.refused) throw new Error(r.text); return r.text; };
  return { store, ch, clothes, agent, doing, seen, person, page, now, worn: () => ch.clothes.filter((c) => c.worn).map((c) => c.name) };
}

describe('changing her', () => {
  it('does figure, body, face and colors as one step of undo with the agent’s name on it', async () => {
    const t = await start();
    const said = await t.doing({ do: 'figure', to: 'Spec-F' }, { do: 'body', set: { height: 0.3 } }, { do: 'face', set: { head: 'heart', noseSize: -0.4, iris: 1.1, BRW_Angry: 0.2 } }, { do: 'color', set: { skin: '#ffe9d8', blushStrength: 0.4 } });
    expect(said.split('\n')).toHaveLength(4); expect(t.ch.edits.body.height).toBeCloseTo(0.3); expect(t.ch.edits.face).toMatchObject({ headShape: 'heart', shapes: { noseSize: -0.4, blush: 0.4 }, morphs: { BRW_Angry: 0.2 } });
    expect(t.ch.history.undo).toEqual(['Ada: Figure and 3 more']); expect(t.ch.busy).toBe(''); expect(t.seen.held).toHaveLength(1);
    expect((await t.agent('do', { steps: [{ do: 'undo' }] })).text).toContain('undone'); expect([t.ch.history.undo, t.ch.edits.body.height ?? 0, t.ch.edits.face.headShape ?? 'spec']).toEqual([[], 0, 'spec']);
  });
  it('takes a set without the word, and null as how it was', async () => {
    const t = await start(); await t.doing({ do: 'body', height: 0.4, legLength: 0.2 }); expect(t.ch.edits.body.legLength).toBeCloseTo(0.2);
    await t.doing({ do: 'body', set: { height: null } }); expect([t.ch.edits.body.height ?? 0, t.ch.edits.body.legLength]).toEqual([0, 0.2]);
  });
  it('names her: in what she is called, in her file and in its name, and takes it back in one step', async () => {
    const t = await start(); await expect(t.doing({ do: 'name', to: ' ' })).rejects.toThrow('what she is called');
    expect(await t.doing({ do: 'body', set: { height: 0.2 } }, { do: 'name', to: '  Lady   Ash ' })).toContain('She is called Lady Ash');
    const r = await t.agent('export'), b = await readBundle(new Uint8Array(Buffer.from(r.file.base64, 'base64')));
    expect(r.file.name).toBe('Lady Ash.vrmxa'); expect(b.manifest.title).toBe('Lady Ash'); expect(parseGlb(b.entries.get('avatar.vrm')).json.extensions.VRMC_vrm.meta.name).toBe('Lady Ash');
    t.store.undo(); expect(t.ch.name).toBe('Mira'); expect(t.ch.history.undo).toHaveLength(0); t.store.redo(); expect(t.ch.name).toBe('Lady Ash');
    expect(t.store.rename('Lady Ash')).toBe(false); expect(t.ch.history.undo).toHaveLength(1);
  });
  it('lists who is open and who was sent on, and opens such a copy by name, never over changes that aren’t saved', async () => {
    const t = await start(); await t.doing({ do: 'body', set: { height: 0.2 } }); expect((await t.agent('list')).text).toMatch(/Open: “Mira”.*aren’t saved.*as they were then: none yet/s);
    const mira = new Uint8Array(Buffer.from((await t.agent('export')).file.base64, 'base64')); t.seen.sent.push({ id: 'b', name: 'Ada', bytes: full }, { id: 'a', name: 'Rowan', bytes: mira }, { id: 'c', name: 'Rowan', bytes: full });
    expect((await t.agent('list')).text).toContain('“Ada”, “Rowan”. `studio_open`'); expect((await t.agent('list', { filter: 'row' })).text).toContain('then: “Rowan”. `studio_open`'); expect((await t.agent('list', { filter: 'x' })).text).toContain('none with “x”');
    const lost = await t.agent('open', { name: 'Rowan' }); expect(lost.refused).toBe(true); expect(lost.text).toContain('aren’t saved'); expect((await t.agent('open', { name: 'mira' })).text).toContain('is the one that is open');
    const none = await t.agent('open', { name: 'Kai' }); expect(none.refused).toBe(true); expect(none.text).toMatch(/there are Ada, Rowan\. .*studio_import/);
    await t.agent('kept', { format: 'character', name: 'Mira.vrmxa' }); t.ch.dirty = false; const r = await t.agent('open', { name: 'rowan' }); expect(r.refused).toBeUndefined(); expect(r.text).toContain('is open: the copy'); expect(t.ch.edits.body.height).toBeCloseTo(0.2); expect(t.page.state().unsaved).toBe(true);
  });
  it('says how something that isn’t saved yet comes over', async () => {
    const t = await start(); await expect(t.doing({ do: 'eyes', design: 'Not saved' })).rejects.toThrow('from "eyes" to "avatar"'); await expect(t.doing({ do: 'hair', wear: 'Not saved' })).rejects.toThrow('from "hair" to "avatar"');
  });
  it('gives her eyes, one side too, and says when there is nothing to color', async () => {
    const t = await start(); await expect(t.doing({ do: 'eyes', color: '#3f7a5a' })).rejects.toThrow(/design/);
    await t.doing({ do: 'eyes', design: 'preset 2', color: '#3f7a5a' }, { do: 'eyes', design: 'Preset 1', side: 'left' }); expect([t.ch.eyes.left.name, t.ch.eyes.right.name]).toEqual(['Preset 1', 'Preset 2']);
    expect(t.ch.eyes.right.colour.map((v) => Math.round(v * 255))).toEqual([63, 122, 90]); await t.doing({ do: 'eyes', design: null }); expect(t.ch.eyes.kind).toBe('spec');
  });
  it('begins with a figure, also when its name comes wrapped', async () => {
    for (const start_ of ['Tall', { figure: 'Tall' }]) { const t = await start(); t.ch.dirty = false; t.ch.history.undo.length = 0; const r = await t.agent('open', { new: true, name: 'Ada', start: start_ }); expect(r.refused, r.text).toBeFalsy(); expect(r.text).toContain('Tall'); }
  });
  it('takes eyes that another place hands over, as one step with the agent’s name', async () => {
    const t = await start(), r = await t.agent('import', { kind: 'eyes', name: 'Sea Glass', id: 'x1', data: { template: { layers: [] }, files: {} }, icon: 'aWNvbg==' }, 'Claude Code');
    expect(r).toEqual({ text: 'She has the eyes “Sea Glass” now, both of hers.' });
    expect(t.seen.brought).toEqual([{ name: 'Sea Glass', id: 'x1', preset: undefined, icon: 'aWNvbg==', template: { layers: [] }, files: {} }]);
    expect(t.ch.history.undo).toEqual(['Claude Code: Eyes “Sea Glass”']); expect(t.ch.eyes.left.preset ?? t.ch.eyes.preset ?? EYES[0].id).toBe(EYES[0].id);
  });
  it('puts hair on, colors it, fits it in centimeters and takes it off', async () => {
    const t = await start(); await expect(t.doing({ do: 'hair', color: '#5b3724' })).rejects.toThrow(/no hair yet/);
    const said = await t.doing({ do: 'hair', wear: HAIRS[0].name, fit: { up: 0.5 } }); expect(said).toMatch(/^- Hair: “/); expect(t.ch.hair.adjust.up).toBeCloseTo(0.005); expect(t.ch.history.undo).toHaveLength(1);
    expect(await t.doing({ do: 'hair', fit: { size: 0.95, up: null } }, { do: 'hair', clear: true })).toMatch(/fitted: .*\n- Hair: (brought out of her head|still \d+ points?)/);
    await expect(t.doing({ do: 'hair', fit: { up: 9 } })).rejects.toThrow(/-3 to 3 cm/); await t.doing({ do: 'hair', wear: null }); expect(t.ch.hair).toBe(null);
  });
  it('sets an expression and puts it back', async () => {
    const t = await start(); await t.doing({ do: 'expression', of: 'happy', face: { happy: 0.6, BRW_Surprised: 0.4 }, blush: 0.5 });
    expect(t.ch.states.happy).toMatchObject({ face: { expressions: { happy: 0.6 }, morphs: { BRW_Surprised: 0.4 } }, blush: 0.5 });
    await expect(t.doing({ do: 'expression', of: 'happy', face: { grin: 1 } })).rejects.toThrow(/no `grin`/); await t.doing({ do: 'expression', of: 'happy', face: null }); expect(t.ch.states.happy).toBeUndefined();
  });
  it('has a panel put its own back', async () => { const t = await start(); await t.doing({ do: 'reset', what: 'skin' }); expect(t.seen.reset).toBe('skin'); await expect(t.doing({ do: 'reset', what: 'all' })).rejects.toThrow(/one of body/); });
});

describe('dressing her', () => {
  it('gives a top other sleeves by their name, tells which there are, and says so of what has none', async () => {
    const list = [{ id: 'short', name: 'Short' }, { id: 'puff', name: 'Long, puffed' }], asked = []; let now = 'short';
    const maker = { ...designer, change: { ...designer.change, choices: async (b) => { const c = await designer.change.choices(b); return (await readItem(b)).manifest.type !== 'pants' ? { ...c, sleeves: { value: now, start: 'short', list } } : c; }, make: async (id, set, o) => { asked.push(set); now = set.sleeves; return designer.change.make(id, { size: now === 'puff' ? 0.7 : 0.6 }, o); } } };
    const t = await start({ maker }); await t.doing({ do: 'wear', what: 'Shirt', cut: 'close' }); const has = (await t.clothes.choicesOf(t.ch.clothes.find((c) => c.worn).id)).sleeves; expect(has).toBeTruthy();
    expect(await t.doing({ do: 'change', what: 'Shirt', sleeves: 'Long, puffed' })).toContain('sleeves Long, puffed'); expect((await t.agent('read', { of: 'clothes' })).text).toContain('- sleeves: “Short”, “Long, puffed”. Now “Long, puffed”, made with “Short”');
    await t.doing({ do: 'change', what: 'Shirt', sleeves: null }); expect(asked).toEqual([{ sleeves: 'puff' }, { sleeves: 'short' }]);
    const bad = await t.agent('do', { steps: [{ do: 'change', what: 'Shirt', sleeves: 'cape' }] }); expect(bad.refused).toBe(true); expect(bad.text).toMatch(/Short/);
    await t.doing({ do: 'wear', what: 'Trousers' }); const none = await t.agent('do', { steps: [{ do: 'change', what: 'Trousers', sleeves: 'Short' }] }); expect(none.refused).toBe(true); expect(none.text).toMatch(/no sleeves to change/);
  });
  it('has a hem end at a place that is named, tells which there are, and says so of what has none', async () => {
    const hems = [{ id: 'thigh', name: 'Mid-thigh', at: 'mid-thigh' }, { id: 'knee', name: 'Knee', at: 'the knee' }], asked = []; let now = null, size = 0.7;
    const maker = { ...designer, change: { ...designer.change, choices: async (b) => { const c = await designer.change.choices(b); return (await readItem(b)).manifest.type === 'pants' ? { ...c, length: { min: -30, max: 2, step: 1, value: now ? -24 : 0, start: 0, unit: 'cm', hem: now, hems } } : c; }, make: async (id, set, o) => { asked.push(set); now = set.hem ?? null; return designer.change.make(id, { size: (size -= 0.05) }, o); } } };
    const t = await start({ maker }); await t.doing({ do: 'wear', what: 'Trousers' }); expect((await t.agent('read', { of: 'clothes' })).text).toMatch(/- length.*: -30 to 2 cm, now 0\. Its hem can end at: mid-thigh, knee/);
    expect(await t.doing({ do: 'change', what: 'Trousers', length: 'at the knee' })).toContain('its hem at the knee, its length -24 cm'); expect((await t.agent('read', { of: 'clothes' })).text).toContain('now -24. Its hem is kept at the knee. Its hem can end at: mid-thigh, knee');
    await t.doing({ do: 'change', what: 'Trousers', length: 'Mid thigh' }); await t.doing({ do: 'change', what: 'Trousers', length: null }); expect(asked).toEqual([{ hem: 'knee' }, { hem: 'thigh' }, { length: 0 }]);
    const bad = await t.agent('do', { steps: [{ do: 'change', what: 'Trousers', length: 'ankle' }] }); expect(bad.refused).toBe(true); expect(bad.text).toMatch(/can’t end at “ankle”\. It can end at: mid-thigh, knee/);
    await t.doing({ do: 'wear', what: 'Shirt', cut: 'close' }); const none = await t.agent('do', { steps: [{ do: 'change', what: 'Shirt', length: 'knee' }] }); expect(none.refused).toBe(true); expect(none.text).toMatch(/`length` of .* is a number/);
  });
  it('wears, says what gave way, changes and takes off', async () => {
    const t = await start(); await t.doing({ do: 'wear', what: 'T-shirt' }); const said = await t.doing({ do: 'wear', what: 'shirt' }, { do: 'wear', what: 'Trousers' }, { do: 'change', what: 'trousers', pattern: 'dots', color: { Print: '#ffffff' }, length: 20 });
    expect(said).toContain('It took the place of T-shirt'); expect(t.worn()).toEqual(['Shirt', 'Trousers']); expect(t.ch.history.undo).toEqual(['Ada: Wear', 'Ada: Wear and 2 more']);
    const c = await t.clothes.choicesOf(t.ch.clothes.find((x) => x.name === 'Trousers').id); expect([c.parts[0].print, c.parts[0].colors.find((x) => x.id === 'pattern').hex, c.length.value]).toEqual(['dots', '#ffffff', 0.2]);
    await t.doing({ do: 'off', what: 'all' }); expect(t.worn()).toEqual([]); t.store.undo(); expect(t.worn()).toEqual(['Shirt', 'Trousers']);
  });
  it('puts an outfit on in place of everything, and takes a cut by name', async () => {
    const t = await start(); await t.doing({ do: 'wear', what: 'Shoes' }, { do: 'wear', what: 'Sporty' }); expect(t.worn()).toContain('Wristbands'); expect(t.worn().filter((n) => n === 'Shoes')).toHaveLength(1);
    expect(await t.doing({ do: 'wear', what: 'Socks', cut: 'thigh high' })).toContain('cut “Thigh high”');
    // a garment that was changed is one of the person’s own, by the same name, and has only the cut it was made in
    await t.doing({ do: 'change', what: 'Socks', color: '#203040' }, { do: 'off', what: 'Socks' }); expect(await t.doing({ do: 'wear', what: 'Socks' })).toContain('the person’s own');
    await t.doing({ do: 'off', what: 'Socks' }); expect(await t.doing({ do: 'wear', what: 'Socks', cut: 'mid-calf' })).toContain('cut “Mid-calf”');
    // an outfit and a garment can have one name: a cut means the garment, and without one it says that there are both
    expect(await t.doing({ do: 'wear', what: 'Long robe' })).toMatch(/the outfit “Long robe”.*say its `cut` for it alone/s); expect(await t.doing({ do: 'wear', what: 'Long robe', cut: 'At the hips' })).toContain('She wears Long robe, cut “At the hips”');
  });
  it('says what there is when a name isn’t known, and stops there with what came before', async () => {
    const t = await start(), r = await t.agent('do', { steps: [{ do: 'wear', what: 'Robe' }, { do: 'wear', what: 'Spacesuit' }, { do: 'wear', what: 'Boots' }] });
    expect(r.refused).toBeUndefined(); expect(r.text).toMatch(/Step 2 failed.*Spacesuit/s); expect(t.worn()).toEqual(['Robe']); expect(t.ch.history.undo).toHaveLength(1);
    for (const [step, why] of [[{ do: 'wear', what: 'Socks', cut: 'mini' }, /no cut of Socks/], [{ do: 'off', what: 'hat' }, /Robe/], [{ do: 'change', what: 'Robe', colour: '#fff' }, /no `colour`/], [{ do: 'body', set: { heigth: 1 } }, /It has: height/], [{ do: 'body', set: { height: 5 } }, /from -1 to 1/], [{ do: 'color', set: { skin: 'tan' } }, /"#8a5a3c"/], [{ do: 'dance' }, /There are: name, figure/]]) { const x = await t.agent('do', { steps: [step] }); expect(x.refused).toBe(true); expect(x.text).toMatch(why); }
    expect(t.ch.history.undo).toHaveLength(1);
  });
  it('stops where the person stopped it', async () => {
    const t = await start(); let n = 0; const r = await t.agent('do', { steps: [{ do: 'wear', what: 'Boots' }, { do: 'wear', what: 'Robe' }] }, 'Ada', () => { if (n++) throw new Error('The person stopped you'); });
    expect(r.text).toContain('The person stopped you'); expect(t.worn()).toEqual(['Boots']); expect(t.ch.busy).toBe('');
  });
});

describe('beside the person', () => {
  it('undoes only its own, and waits while they are at something', async () => {
    const t = await start(); await t.doing({ do: 'wear', what: 'Boots' }); t.store.setEdit('body.height', 0.2);
    expect((await t.agent('do', { steps: [{ do: 'body', set: { height: 0 } }] })).text).toMatch(/changing something just now/); t.now.t += 2000;
    const r = await t.agent('do', { steps: [{ do: 'undo' }] }); expect([r.refused, r.text]).toEqual([true, 'The last step, “Height”, is the person’s own: only they undo it']);
    t.person.at = 'fitting the hair'; expect((await t.agent('do', { steps: [{ do: 'off', what: 'all' }] })).text).toContain('The person is fitting the hair'); t.person.at = null; t.person.busy = 'Sewing: Shirt…';
    expect((await t.agent('look')).text).toContain('Sewing: Shirt'); expect(t.worn()).toEqual(['Boots']);
  });
  it('begins another character only when nothing is lost', async () => {
    const t = await start(); await t.doing({ do: 'wear', what: 'Boots' }); expect((await t.agent('open', { new: true, name: 'B' })).refused).toBe(true); expect((await t.agent('may', { name: 'x.vrmxa' })).refused).toBe(true);
    await t.agent('do', { steps: [{ do: 'undo' }] }); const r = await t.agent('open', { new: true, name: 'Ben', start: 'Spec-M' }); expect(r.text).toMatch(/^“Ben”\nFigure: Spec-M/); expect((await t.agent('open', { name: 'Ben' })).text).toContain('is the one that is open'); expect((await t.agent('open', { name: 'Somebody' })).refused).toBe(true);
  });
});

describe('looking, reading and checking', () => {
  it('draws her as a mannequin until she is dressed, and gives the person’s view back', async () => {
    const t = await start(); globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ width: 10 }), set: () => true }), toDataURL: () => 'data:image/png;base64,AAAA' }) };
    try {
      const a = await t.agent('look'); expect([a.picture, t.seen.shots[0].plain, t.seen.shots[0].views.length]).toEqual(['AAAA', true, 3]); expect(a.text).toContain('mannequin'); expect(t.seen.moods.at(-1)).toBe(undefined);
      await t.doing({ do: 'wear', what: 'Swimsuit' }); await t.agent('look', { views: ['face', { near: 'swimsuit', around: 30, expression: 'happy' }] }); expect([t.seen.shots[1].plain, t.seen.shots[1].views[1].size > 0]).toEqual([false, true]);
    } finally { delete globalThis.document; }
  });
  it('knows its views', () => {
    const o = { whereIs: () => ({ at: [0, 1, 0], size: 0.2 }), ch: { clothes: [{ id: 'a', name: 'Shirt', worn: true }] } }; for (const v of VIEWS) { const x = viewOf(v, o); expect(Math.hypot(...x.way)).toBeCloseTo(1); expect(x.name).toBe(v); }
    expect(viewOf('left', o).way[0]).toBeCloseTo(1); expect(viewOf({ view: 'face', expression: 'Happy' }, o)).toMatchObject({ state: 'happy', name: 'face, front, happy' }); for (const bad of ['top', { near: 'cape' }, { around: 'x' }, { expression: 'bored' }, null]) expect(() => viewOf(bad, o)).toThrow();
  });
  it('reads all of her and each part', async () => {
    const t = await start(); await t.doing({ do: 'wear', what: 'Sporty' }); const all = (await t.agent('read')).text; expect(all).toMatch(/Clothes: Tank top, Shorts/); for (const of of PARTS) { const r = await t.agent('read', { of }); expect(r.refused, of).toBeUndefined(); expect(r.text.length, of).toBeGreaterThan(20); }
    expect((await t.agent('read', { of: 'shoes' })).refused).toBe(true); expect((await t.agent('read', { of: 'clothes' })).text).toContain('- patterns: Plain, Stripes');
  });
  it('goes by what is seen of her skin in the finished file, where a spot that has come through is left out (2026-12-26)', async () => {
    const t = await start(); await t.doing({ do: 'figure', to: 'Spec-M' }, { do: 'wear', what: 'Bandeau' }, { do: 'wear', what: 'Trousers' });
    expect((await t.agent('check')).text).toMatch(/Good: she is dressed, .*no skin shows/);
    // drawn without leaving out what lies under her clothes, it shows at the edge
    const b = await readBundle((await t.store.fileNow()).bytes), [spot] = skinOutside((await drawAvatar(b, { spec, hideSkin: false })).bytes); expect(spot.cm2).toBeGreaterThan(0.1); expect(skinOutside(b.entries.get('avatar.vrm'))).toEqual([]);
  });
  it('sees hair that comes through a hat, and not over what is open above', async () => {
    const t = await start(); await t.doing({ do: 'wear', what: 'Swimsuit' }, { do: 'hair', wear: HAIRS[0].name }, { do: 'wear', what: 'Witch hat' });
    // it is pressed under the hat (VRMX-A D53): nothing to say. Drawn without that, or where the hat forbids it, there is
    expect((await t.agent('check')).text).not.toContain('comes through');
    const b = await readBundle((await t.store.fileNow()).bytes), [loose] = hairThroughHats((await drawAvatar(b, { spec, pressHair: false })).bytes); expect(loose.points).toBeGreaterThan(300);
    expect(await t.store.shownPress()).toContainEqual({ id: loose.item, pressHair: true, withHair: false });
    await t.doing({ do: 'off', what: 'Witch hat' }); expect((await t.agent('check')).text).not.toContain('comes through');
    for (const c of cards.filter((x) => /band|horn|ears|tiara|crown|halo/i.test(x.name))) { await t.doing({ do: 'wear', what: c.name }); expect(`${c.name}: ${(await t.agent('check')).text}`).not.toContain('Her hair comes'); await t.doing({ do: 'off', what: c.name }); }
  });
  it('says what is wrong with her, and that she is fine when she is', async () => {
    const t = await start(); expect((await t.agent('check')).text).toContain('She wears nothing on her body yet'); await t.doing({ do: 'wear', what: 'Swimsuit' }, { do: 'hair', wear: HAIRS[0].name });
    const was = t.store.asItIs(), r = await t.agent('check'); expect(r.text).toContain('Good'); expect(t.store.stillIs(was)).toBe(true); expect([t.ch.revision, t.ch.dirty]).toEqual([0, true]);
  });
});

describe('files', () => {
  it('hands her to another module as she is now, and says when she was changed since', async () => {
    const t = await start(), was = t.store.marking(); expect(t.store.marking()).toEqual(was); const f = await t.store.fileNow(); expect([f.id, t.store.marking()]).toEqual([was.id, was]);
    expect([...f.picture.subarray(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG'); expect((await readBundle(f.bytes)).manifest.id).toBe(was.id);
    await t.doing({ do: 'wear', what: 'Swimsuit' }); const now = t.store.marking(); expect(now.id).toBe(was.id); expect(now.mark).not.toBe(was.mark); expect(t.store.marking()).toEqual(now);
  });
  it('gives her file without saving her, and saves her once the person has kept it', async () => {
    const t = await start(); await t.doing({ do: 'wear', what: 'Swimsuit' }); const r = await t.agent('export', { format: 'character' }); expect([r.file.name, r.kept, t.ch.dirty]).toEqual(['Mira.vrmxa', true, true]);
    await t.agent('kept', { format: 'character', name: 'Mira 2.vrmxa' }); expect([t.ch.dirty, t.ch.fileName, t.ch.revision]).toEqual([false, 'Mira 2.vrmxa', 1]);
    await t.agent('export', {}); await t.doing({ do: 'off', what: 'all' }); await t.agent('kept', { format: 'character', name: 'x.vrmxa' }); expect([t.ch.dirty, t.ch.fileName]).toEqual([true, 'Mira 2.vrmxa']);
    const s = await start(), again = await s.store.openCharacter(new Uint8Array(Buffer.from(r.file.base64, 'base64')), 'Mira.vrmxa'); expect([again.ok, s.worn()]).toEqual([true, ['Swimsuit']]);
  });
  it('gives a VRM, and says nothing of it to the person yet', async () => { const t = await start(), r = await t.agent('export', { format: 'vrm' }); expect([r.file.name, t.ch.notice]).toEqual(['Mira.vrm', '']); });
  it('takes in hair and clothes as one step, and opens a character', async () => {
    const t = await start(), given = globalThis.fetch; let bytes = hairItem; globalThis.fetch = async () => ({ arrayBuffer: async () => bytes.slice().buffer });
    try {
      expect((await t.agent('may', { name: 'a.vrmxw' })).endings).toEqual(['vrmxa', 'vrmxw']); expect((await t.agent('import', { name: 'Bangs.vrmxw', url: 'x' })).text).toContain('as her hair'); expect(t.ch.history.undo).toEqual(['Ada: Wear Bangs']);
      expect((await t.agent('import', { name: 'a.glb', url: 'x' })).refused).toBe(true); t.store.undo(); bytes = full; const r = await t.agent('import', { name: 'full.vrmxa', url: 'x' }); expect(r.text).toMatch(/is open\./);
    } finally { globalThis.fetch = given; }
  });
});

describe('what is declared', () => {
  const steps = card.tools.find((t) => t.name === 'do').input.steps.items.properties;
  it('has every step and every choice there is', () => {
    expect([...steps.do.enum].sort()).toEqual([...Object.keys(STEPS), 'undo'].sort()); expect(steps.of.enum).toEqual([...STATES]); expect(card.tools[0].input.of.enum).toEqual(PARTS); for (const r of RESETS) expect(steps.what.description).toContain(r);
    const look = card.tools.find((t) => t.name === 'look').input.views.description; for (const v of VIEWS) expect(look).toContain(v); expect(Object.keys(COLORS)).toEqual(['skin', 'blush', 'eyebrows', 'eyeline', 'mouth']);
  });
  it('finds a name whatever its case, or says which could be meant', () => {
    const all = [{ name: 'Glasses' }, { name: 'Glasses (Model)' }, { name: 'Tank top', words: 'vest singlet' }]; expect(named(all, 'glasses', 'thing').name).toBe('Glasses'); expect(named(all, 'vest', 'thing').name).toBe('Tank top'); expect(() => named(all, 'glass', 'thing')).toThrow(/could be Glasses, Glasses \(Model\)/);
  });
});

describe('the guide for agents', () => {
  const guide = readFileSync(new URL('../agent/dressing-characters/SKILL.md', import.meta.url), 'utf8');
  it('has every step', () => { for (const step of [...Object.keys(STEPS), 'undo']) expect(guide, step).toContain(`\`${step}\``); });
  it('has examples that work', async () => {
    const all = [...guide.matchAll(/```json\n(.*?)\n```/gs)].map((m) => JSON.parse(m[1])).map((x) => x.steps ?? x); expect(all.length).toBeGreaterThan(0);
    for (const steps of all) { const t = await start(); await t.doing(...steps); expect(t.worn().length).toBeGreaterThan(1); }
  });
});
