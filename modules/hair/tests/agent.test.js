// The agent that works in the hair designer (src/agent), on a round head and without a page: what each step does, what it says, and what it never touches.
import { describe, it, expect, beforeEach } from 'vitest';
import card from '../agent/module.json';
import guide from '../agent/designing-hair/SKILL.md?raw';
import sampleText from '../src/samples/sample-hair.json?raw';
import { createEditor } from '../src/editor.js';
import { parseDocument, validateDocument } from '../src/core/document.js';
import { convertDocument } from '../src/core/convert.js';
import { headSurface } from '../src/core/scalp.js';
import { clearEyes } from '../src/core/eyes.js';
import { LIBRARY } from '../src/core/accessory.js';
import { BUILT_IN_ELEMENTS } from '../src/core/presets.js';
import { createAgent } from '../src/agent/agent.js';
import { runSteps, STEPS } from '../src/agent/steps.js';
import { allLocks, atHead, heightOf, onHead } from '../src/agent/locks.js';
import { viewOf, VIEWS } from '../src/agent/views.js';

// a round head of 10 cm, 9 cm above the head bone; shoulders are a slab 16 cm below the chin, wide to both sides
const field = { centre: [0, 0.09, 0], rows: 18, cols: 36, r: new Array(18 * 36).fill(100) };
const head = { centre: [0, 0.09, 0], chin: -0.02, marks: [{ name: 'chin', y: -0.02 }, { name: 'shoulders', y: -0.12 }], surface: headSurface(field) };
const slab = { hits: (a, b) => { const y = -0.12, t = (y - a[1]) / (b[1] - a[1]); if (!(t >= 0 && t <= 1)) return []; const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t; return Math.abs(x) < 0.2 && Math.abs(z) < 0.07 ? [{ t }] : []; } };
const sample = parseDocument(sampleText).document;
const ctx = { head, body: null, field, sample, meshes: (d) => convertDocument(d), clearEyes: () => null };
const near = (v, want, by = 0.05) => expect(Math.abs(v - want), `${v}, not ${want}`).toBeLessThan(by);

let ed, agent, said, state;
beforeEach(() => {
  ed = createEditor({ storage: null, autosave: false }); state = { name: 'Hair', unsaved: false, busy: false, asks: false, wearing: false, generated: false }; said = [];
  const page = { state: () => state, ready: async () => {}, head: () => head, body: () => null, field: () => field, sample: async () => sample, meshes: ctx.meshes, clearEyes: () => null, eyes: () => null, bytes: () => new Uint8Array(1),
    shots: async (_b, o) => { said.push(o); }, begin: async (kind, name) => { ed.clearAll(); if (kind === 'sample') ed.openAsNew(sampleText, 'Open'); state.name = name; }, item: async (author) => (author ? { hair: new Uint8Array([1, 2]), ornaments: null, name: state.name, note: '' } : { refused: 'nobody said who' }), faults: async () => [] };
  const run = createAgent({ ed, page }); agent = (tool, given = {}, who = 'Ada', app = { author: 'Mira', library: true }) => run(tool, given, who, app);
});
const doing = async (...steps) => { const r = await agent('do', { steps }); if (r.refused) throw new Error(r.text); return r.text; };
const locks = () => allLocks(ed.document);

describe('growing hair', () => {
  it('grows a row of locks from where it is told, as long as it is told, off the head', async () => {
    const t = await doing({ do: 'grow', group: 'Fringe', around: [-40, 40], down: 30, count: 5, length: 14, width: 2 });
    expect(t).toMatch(/5 locks \(c\d+ to c\d+\) in Fringe/); expect(locks()).toHaveLength(5);
    expect(locks().map((l) => onHead(head, l.root).around)).toEqual([-40, -20, 0, 20, 40]);
    for (const l of locks()) { near(l.length * 100, 14, 0.4); near(l.width * 100, 2, 0.01); near(onHead(head, l.root).down, 30, 1.1); for (const p of l.lines[0]) expect(Math.hypot(p[0], p[1] - 0.09, p[2])).toBeGreaterThan(0.1); }
  });
  it('spreads a full circle without a lock twice in one place', async () => {
    await doing({ do: 'grow', around: [-180, 180], down: 60, count: 8, length: 20 });
    expect(new Set(locks().map((l) => (onHead(head, l.root).around + 360) % 360)).size).toBe(8);
  });
  it('goes from the first length to the last, and is uneven only when asked', async () => {
    await doing({ do: 'grow', around: [-60, 60], count: 3, length: [10, 20] }); const L = locks().map((l) => l.length * 100); near(L[0], 10, 0.4); near(L[1], 15, 0.4); near(L[2], 20, 0.4);
    const twice = () => runSteps(ed.document, [{ do: 'grow', group: 'B', around: [90, 270], count: 6, length: 30, vary: 0.8 }], ctx).doc; expect(twice()).toEqual(twice());
    expect(new Set(allLocks(twice()).filter((l) => l.length > 0.17).map((l) => l.length.toFixed(3))).size).toBeGreaterThan(3);
  });
  it('makes one sheet, closed when it goes all the way round', async () => {
    await doing({ do: 'grow', group: 'Bob', around: [-180, 180], down: 50, count: 10, length: 18, as: 'sheet' }); expect(locks()).toHaveLength(1); expect(locks()[0].kind).toBe('sheet'); expect(ed.document.walls).toHaveLength(10);
  });
  it('goes round the shoulders', () => {
    const r = runSteps(ed.document, [{ do: 'grow', around: [150, 210], down: 70, count: 3, length: 40 }], { ...ctx, body: slab }); expect(r.failed).toBe(null);
    for (const l of allLocks(r.doc)) for (let i = 1; i < l.lines[0].length; i++) expect(slab.hits(l.lines[0][i - 1], l.lines[0][i])).toHaveLength(0);
  });
  it('draws one lock through places counted from the chin', async () => {
    await doing({ do: 'draw', group: 'Tail', points: [[0, 20, -11], [0, 22, -16], [0, 5, -20], [2, -20, -18]], width: 4, end: 'blunt' });
    const [l] = locks(), tip = l.lines[0].at(-1); near(tip[0], 0.02, 0.001); near(heightOf(head, tip[1]), -20); expect(l.tube.collapse).toBe(false);
  });
  it('takes the hair’s colors, and every ready-made piece', async () => {
    await doing({ do: 'grow', around: 0, length: 10 }, { do: 'color', color: '#123456', root: '#000011' }, { do: 'grow', group: 'More', around: 20, length: 10 }, ...BUILT_IN_ELEMENTS.map((p) => ({ do: 'add', piece: p.name })), { do: 'scalp', front: 45 });
    const used = new Set([...locks().map((l) => l.group), ...ed.document.scalps.map((s) => s.group)]); for (const g of ed.document.groups.filter((x) => used.has(x.id))) expect([g.name, g.color, g.root]).toEqual([g.name, '#123456', '#000011']);
  });
});

describe('changing hair', () => {
  beforeEach(async () => { await doing({ do: 'grow', group: 'Back', around: [100, 260], down: 60, count: 6, length: 30, width: 3 }, { do: 'grow', group: 'Fringe', around: [-40, 40], down: 30, count: 4, length: 13 }); });
  it('makes locks longer, shorter, and all one length', async () => {
    const of = (n) => locks().filter((l) => ed.document.groups.find((g) => g.id === l.group).name === n).map((l) => l.length * 100);
    await doing({ do: 'length', of: 'Back', by: -8 }); for (const v of of('Back')) near(v, 22, 0.7); for (const v of of('Fringe')) near(v, 13, 0.4);
    await doing({ do: 'length', to: 18 }); for (const v of [...of('Back'), ...of('Fringe')]) near(v, 18, 0.7);
  });
  it('cuts straight at a height, and says when nothing is there to cut', async () => {
    expect(await doing({ do: 'cut', of: 'Back', height: -5, sides: 0 })).toMatch(/cut straight at -5: 6 locks shortened/);
    const g = ed.document.groups.find((x) => x.name === 'Back'), low = Math.min(...convertDocument(ed.document).find((m) => m.group === g.id).pos.map((p) => p[1])); near(heightOf(head, low), -5, 0.05);
    const r = await agent('do', { steps: [{ do: 'cut', of: 'Fringe', height: -60 }] }); expect(r.refused).toBe(true); expect(r.text).toMatch(/nothing hangs down to -60: the longest ends at/);
    expect((await agent('do', { steps: [{ do: 'cut', height: 29 }] })).text).toMatch(/takes everything off/);
  });
  it('waves, curls, twists, braids and makes ringlets, and takes each away again', async () => {
    await doing({ do: 'wave', of: 'Back', depth: 1.2, count: 4 }); let t = ed.document.tubes.filter((u) => u.wave); expect(t).toHaveLength(6); expect(new Set(t.map((u) => u.wave.seed)).size).toBe(6); near(t[0].wave.amp, 0.012, 1e-6);
    await doing({ do: 'wave', off: true }, { do: 'curl', side: 'left', radius: 1.5, turns: 6 }); t = ed.document.tubes; expect(t.some((u) => u.wave)).toBe(false); for (const l of locks()) { expect(!!l.tube.curl).toBe(l.root[0] > 0.004); if (l.tube.curl) near(l.tube.curl.d.reduce((a, b) => a + b), 6, 1e-6); }
    await doing({ do: 'curl', off: true }, { do: 'twist', turns: 2 }, { do: 'twist', off: true }, { do: 'ringlet', of: 'Fringe', turns: 3 }, { do: 'braid', of: 'Back', tight: 2 }); expect(ed.document.tubes.filter((u) => u.braid)).toHaveLength(6); for (const u of ed.document.tubes.filter((x) => x.braid)) near(u.r[0] * 200, 3, 1e-6); expect(ed.document.tubes.filter((u) => u.twist)).toHaveLength(4);
    await doing({ do: 'braid', off: true }); expect(ed.document.tubes.some((u) => u.braid)).toBe(false);
  });
  it('bends the tips and leaves the roots', async () => {
    const before = locks().map((l) => [l.root, l.lines[0].at(-1)]); await doing({ do: 'bend', of: 'Fringe', by: [4, 0, 0] });
    locks().forEach((l, i) => { const [root, tip] = before[i], on = ed.document.groups.find((g) => g.id === l.group).name === 'Fringe'; expect(l.root).toEqual(root); near(l.lines[0].at(-1)[0] - tip[0], on ? 0.04 : 0, on ? 0.012 : 1e-9); });
    const w = () => Math.max(...locks().map((l) => Math.hypot(l.lines[0].at(-1)[0], l.lines[0].at(-1)[2]))), was = w(); await doing({ do: 'bend', out: 3 }); near(w() - was, 0.03, 0.006);
  });
  it('gives locks a group and a color of their own, and drops a group that is left empty', async () => {
    const r = await agent('do', { steps: [{ do: 'color', of: locks()[0].id, color: '#ff0000' }] }); expect(r.text).toMatch(/is the whole group’s.*"do": "group"/s);
    const back = locks().filter((l) => ed.document.groups.find((g) => g.id === l.group).name === 'Back').map((l) => l.id); await doing({ do: 'group', of: back.slice(0, 2), name: 'Streak' }, { do: 'color', of: 'Streak', color: '#FF0000' }, { do: 'remove', of: 'Fringe' });
    expect(ed.document.groups.find((g) => g.name === 'Streak').color).toBe('#ff0000'); expect(ed.document.groups.some((g) => g.name === 'Fringe')).toBe(false); expect(locks()).toHaveLength(6);
  });
  it('puts an ornament on a lock, where it moves along, and on the hair', async () => {
    const id = locks()[0].id, t = await doing({ do: 'ornament', ornament: 'Ribbon bow', lock: id, color: '#ff88aa', size: 6 }, { do: 'ornament', ornament: 'Hair pin', around: 13.3, down: 40, pair: true }); expect(t).toMatch(new RegExp(`Ribbon bow \\(x\\d+\\), on ${id}, moving with it, 6 cm`));
    const [a, b] = ed.document.accessories; expect([a.colour, a.size, a.on.ref]).toEqual(['#ff88aa', 0.06, id]); expect(b.mirror).toBe(true); expect(Math.hypot(b.pos[0], b.pos[1] - 0.09, b.pos[2])).toBeGreaterThan(0.1);
    for (const e of LIBRARY) await doing({ do: 'ornament', ornament: e.name, around: 0, down: 10 }); await doing({ do: 'remove', of: 'Ribbon bow' }); expect(ed.document.accessories.some((x) => x.name === 'Ribbon bow' && x.on?.ref === id)).toBe(false);
  });
  it('keeps every result a hairstyle that can be read again', async () => {
    await doing({ do: 'look', shine: 0.8, outline: 1.2, lines: 4 }, { do: 'swing', stiffness: 2 }, { do: 'width', times: 1.5, tip: 0.3 }, { do: 'tips', end: 'blunt' }, { do: 'mirror', of: 'Fringe' }, { do: 'rename', of: 'Back', name: 'Long' });
    expect(validateDocument(ed.document).ok).toBe(true); expect(parseDocument(ed.saveText()).ok).toBe(true);
  });
});

describe('an agent beside a person', () => {
  it('is one step of undo with its name, undoes only its own, and leaves the selection', async () => {
    await doing({ do: 'grow', around: [0, 90], count: 2, length: 10 }); const id = locks()[0].id; ed.select('curve', id);
    await doing({ do: 'color', color: '#112233' }, { do: 'length', by: 2 }); expect(ed.ui.undoName).toBe('Ada: Color and 1 more'); expect(ed.sel.curves).toEqual([id]);
    expect((await agent('do', { steps: [{ do: 'undo' }] })).text).toBe('“Color and 1 more” is undone.'); near(locks()[0].length * 100, 10, 0.4);
    ed.newGroup(); const r = await agent('do', { steps: [{ do: 'undo' }] }); expect(r.refused).toBe(true); expect(r.text).toMatch(/person’s own/);
  });
  it('stops at the first step that fails, keeps what came before, and says so', async () => {
    const r = await agent('do', { steps: [{ do: 'grow', around: 0, length: 10 }, { do: 'length', of: 'Tail', by: 2 }, { do: 'color', color: '#112233' }] }); expect(r.refused).toBeUndefined(); expect(r.text).toMatch(/1\. grow: .*\n2\. length wasn’t done: there is no group and no lock called "Tail".*stays/s); expect(locks()).toHaveLength(1);
    const was = ed.document, no = await agent('do', { steps: [{ do: 'grow', around: 0, length: 500 }] }); expect(no.refused).toBe(true); expect(no.text).toMatch(/`length` is a number from 2 to 150 cm/); expect(ed.document).toBe(was);
  });
  it('tells what is wrong with a step before it does anything', async () => {
    for (const [step, why] of [[{ do: 'dye' }, /there is no step "dye"\. There are: color/], [{ do: 'color', color: 'red' }, /`color` is such as "#7a4a2b", not "red"/], [{ do: 'color', of: 'all' }, /needs one of `color`, `root`, `shade`/], [{ do: 'wave', radius: 2 }, /`wave` doesn’t take `radius`/], [{ do: 'length', by: 2, to: 3 }, /not both/], [{ do: 'constructor' }, /no step/], [{ do: 'grow', length: 3 }, /needs `around`/]]) expect((await agent('do', { steps: [step] })).text).toMatch(why);
  });
  it('waits while the person draws, drags or has a window open, and closes nothing that isn’t saved', async () => {
    ed.drawPoint([0, 0.2, 0]); expect((await agent('do', { steps: [{ do: 'eyes' }] })).text).toMatch(/drawing a lock/); ed.finishDrawing();
    await doing({ do: 'grow', around: 0, length: 10 }); ed.setLook({ shine: 0.9 }); expect((await agent('look')).text).toMatch(/changing something/); ed.setLook({ shine: 0.9 }, 'Shine');
    state.asks = true; expect((await agent('check')).refused).toBe(true); state.asks = false; state.unsaved = true; expect((await agent('open', { new: true, name: 'B' })).text).toMatch(/aren’t saved/);
    state.unsaved = false; expect((await agent('open', { new: true, name: 'B', start: 'sample' })).text).toMatch(/“B” is open.*locks/s);
  });
  it('sends out the hair only once it is known by whom', async () => {
    await doing({ do: 'grow', around: 0, length: 10 }); const r = await agent('export', { format: 'hair' }); expect(r.file).toEqual({ name: 'Hair.vrmxw', base64: btoa('\x01\x02') });
    expect((await agent('export', {}, 'Ada', { author: '' })).text).toBe('Nobody said who'.replace('N', 'n')); expect((await agent('export', { format: 'ornaments' })).text).toMatch(/no ornaments/);
  });
  it('says what is wrong with the hair: bare scalp, through the head', async () => {
    const t = await doing({ do: 'grow', around: [100, 260], down: 60, count: 6, length: 20 }); expect(t).toMatch(/The scalp shows between the locks: \d+ % of it/); expect(await doing({ do: 'scalp' })).not.toMatch(/scalp shows/);
    ed.setAnchors([[ed.document.curves[0].anchors[2], [0, 0.09, -0.03]]]); ed.commitMove?.(); const c = await agent('check'); expect(c.text).toMatch(new RegExp(`1 lock runs through the head: ${ed.document.curves[0].id}`));
  });
});

describe('looking', () => {
  it('knows its views, and comes close to a lock', async () => {
    await doing({ do: 'grow', around: [0, 90], count: 2, length: 10 }); for (const v of VIEWS) { const w = viewOf(ed.document, head, v); near(Math.hypot(...w.way), 1, 1e-9); }
    expect(viewOf(ed.document, head, 'left').way[0]).toBeGreaterThan(0.99); const id = locks()[1].id, w = viewOf(ed.document, head, { around: 90, up: 0, near: id }); near(w.at[0], locks()[1].root[0], 0.05); expect(w.size).toBeLessThan(0.2);
    expect(() => viewOf(ed.document, head, 'top')).toThrow(/there is no view "top"/);
  });
  it('reads as words with every lock in it', async () => {
    await doing({ do: 'grow', group: 'Fringe', around: [-20, 20], count: 2, length: 10 }); const { text } = await agent('read'); expect(text).toMatch(/“Hair” is open: 2 locks, [\d,]+ triangles\./); expect(text).toMatch(/## Fringe: 2 locks/); for (const l of locks()) expect(text).toContain(`\n${l.id}: front, `); expect(atHead(head, 0, 90)[2]).toBeCloseTo(0.1, 6);
  });
});

describe('what an agent is told', () => {
  const tool = card.tools.find((t) => t.name === 'do'), props = tool.input.steps.items.properties;
  it('has every step and every value of one, and no other', () => {
    expect([...props.do.enum].sort()).toEqual([...Object.keys(STEPS), 'undo'].sort()); expect(Object.keys(props).filter((k) => k !== 'do').sort()).toEqual([...new Set(Object.values(STEPS).flatMap((s) => Object.keys(s.takes)))].sort());
    expect(props.ornament.enum).toEqual(LIBRARY.map((e) => e.name)); expect(props.piece.enum).toEqual(BUILT_IN_ELEMENTS.map((p) => p.name)); expect(tool.input.steps.maxItems).toBe(60);
    for (const v of VIEWS) expect(card.tools.find((t) => t.name === 'look').input.views.description).toContain(v);
  });
});

describe('the guide for agents', () => {
  it('has every step, with all that it takes', () => {
    for (const [step, { takes }] of Object.entries(STEPS)) { expect(guide, step).toContain(`\`${step}\``); for (const t of Object.keys(takes)) expect(guide, `${step}: ${t}`).toContain(t); }
  });
  it('has examples that work', async () => {
    const all = [...guide.matchAll(/```json\n(.*?)\n```/gs)].map((m) => JSON.parse(m[1])); expect(all.length).toBeGreaterThan(1);
    for (const steps of all) { ed.clearAll(); await doing(...steps); expect(locks().length).toBeGreaterThan(1); expect(validateDocument(ed.document)).toEqual({ ok: true, errors: [] }); }
  });
});
