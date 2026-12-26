// The host seam and the host API (src/host.js, src/hostApi.js; vrmx-studio HAIR-DESIGNER-MAC-PLAN §5): a host replaces
// parts of the browser's file handling and questions; state() is JSON-safe; onState hears each change once a frame,
// only when the snapshot differs; actions run by name.
import { describe, it, expect } from 'vitest';
import { fromBase64, toBase64 } from '@/base64.js';
import { createHost, filesToText, filesFromText } from '../src/host.js';
import { projectFiles, projectFromFiles } from '../src/core/project.js';
import { createHostApi } from '../src/hostApi.js';

const fakeBase = () => {
  const calls = [];
  return {
    calls,
    base: {
      name: 'browser',
      download: (...a) => calls.push(['download', ...a]),
      confirm: async (t) => { calls.push(['confirm', t]); return false; },
      openFile: (kind, o) => calls.push(['openFile', kind, o.accept]),
    },
  };
};

describe('the host seam', () => {
  it('uses the browser until a host replaces a part, and puts it back', async () => {
    const { base, calls } = fakeBase();
    const host = createHost(base);
    expect(host.name).toBe('browser');
    expect(await host.confirm('Clear?')).toBe(false);
    const got = [];
    const back = host.set({ confirm: async (t) => { got.push(t); return true; } });
    expect(host.name).toBe('host');
    expect(host.replaced()).toEqual(['confirm']);
    expect(await host.confirm('Clear?')).toBe(true);
    host.download(new Uint8Array(1), 'a.zip', 'application/zip'); // not replaced: the browser's
    back();
    expect(await host.confirm('Again?')).toBe(false);
    expect(got).toEqual(['Clear?']);
    expect(calls.map((c) => c[0])).toEqual(['confirm', 'download', 'confirm']);
  });

  it('answers a confirm as a boolean, whatever the host returns', async () => {
    const host = createHost(fakeBase().base);
    host.set({ confirm: () => 'yes' });
    expect(await host.confirm('?')).toBe(true);
    host.set({ confirm: () => 0 });
    expect(await host.confirm('?')).toBe(false);
  });

  it('refuses parts it does not have, and parts that are not functions; null gives a part back', async () => {
    const { base } = fakeBase();
    const host = createHost(base);
    expect(() => host.set({ print: () => {} })).toThrow(/not print/);
    expect(() => host.set({ confirm: true })).toThrow(/must be a function/);
    host.set({ confirm: async () => true });
    host.set({ confirm: null });
    expect(host.replaced()).toEqual([]);
    expect(await host.confirm('?')).toBe(false);
  });

  it('passes openFile its kind and accept list, and a host can take the file itself', () => {
    const { base, calls } = fakeBase();
    const host = createHost(base);
    host.openFile('doc', { accept: '.zip', input: null, take: () => {} });
    expect(calls).toEqual([['openFile', 'doc', '.zip']]);
    const taken = [];
    host.set({ openFile: (kind, { take }) => take({ name: `${kind}.zip` }) });
    host.openFile('doc', { accept: '.zip', input: null, take: (f) => taken.push(f.name) });
    expect(taken).toEqual(['doc.zip']);
  });
});

describe('the host API', () => {
  const setup = () => {
    const s = { tool: 'select', revision: 1, sculpt: { kind: 'move', radius: 0.02 } };
    const queue = [];
    const api = createHostApi({
      snapshot: () => ({ tool: s.tool, revision: s.revision, sculpt: { ...s.sculpt } }),
      actions: { pickTool: (t) => { s.tool = t; return t; }, bump: () => { s.revision++; } },
      layout: { tools: ['select', 'draw'] },
      schedule: (fn) => queue.push(fn),
    });
    const run = () => { while (queue.length) queue.shift()(); };
    return { s, api, run, queue };
  };

  it('gives a copy of the state, safe to keep', () => {
    const { s, api } = setup();
    const st = api.state();
    st.sculpt.kind = 'smooth';
    expect(s.sculpt.kind).toBe('move');
    expect(JSON.parse(JSON.stringify(st))).toEqual(st);
  });

  it('runs actions by name and says which there are', async () => {
    const { s, api } = setup();
    expect(api.actions).toEqual(['pickTool', 'bump']);
    expect(await api.do('pickTool', 'draw')).toBe('draw');
    expect(s.tool).toBe('draw');
    await expect(api.do('fly')).rejects.toThrow(/no action fly/);
    expect(api.layout.tools).toEqual(['select', 'draw']);
  });

  it('sends one state for many changes in a frame, and none when nothing changed', () => {
    const { s, api, run, queue } = setup();
    const heard = [];
    api.notify(); // nobody listening: nothing scheduled
    expect(queue.length).toBe(0);
    const off = api.onState((st) => heard.push(st));
    for (let i = 0; i < 30; i++) { s.revision++; api.notify(); } // a drag: thirty moves within one frame
    expect(queue.length).toBe(1);
    run();
    expect(heard.length).toBe(1);
    expect(heard[0].revision).toBe(31);
    api.notify(); run(); // nothing changed
    expect(heard.length).toBe(1);
    s.tool = 'draw'; api.notify(); run();
    expect(heard.map((h) => h.tool)).toEqual(['select', 'draw']);
    expect(api.sent).toBe(2);
    off();
    s.tool = 'sketch'; api.notify(); run();
    expect(heard.length).toBe(2);
  });

  it('keeps going when a listener throws', () => {
    const { s, api, run } = setup();
    const heard = [];
    const err = console.error; console.error = () => {};
    try {
      api.onState(() => { throw new Error('a broken listener'); });
      api.onState((st) => heard.push(st.tool));
      s.tool = 'draw'; api.notify(); run();
    } finally { console.error = err; }
    expect(heard).toEqual(['draw']);
  });

  it('sends the menus on a signal of their own, only when they change', () => {
    const queue = [];
    const m = { undo: 'Undo', on: false };
    const api = createHostApi({
      snapshot: () => ({ tool: 'select' }),
      actions: {},
      menus: () => [{ id: 'edit', label: 'Edit', items: [{ id: 'undo-menu', label: m.undo, disabled: !m.on }] }],
      schedule: (fn) => queue.push(fn),
    });
    const run = () => { while (queue.length) queue.shift()(); };
    const menus = [], states = [];
    api.onMenus((x) => menus.push(x));
    api.onState((x) => states.push(x));
    api.notifyMenus(); run();
    expect(menus.length).toBe(1);
    expect(states.length).toBe(0); // the menus' signal leaves the state's alone
    api.notifyMenus(); run();
    expect(menus.length).toBe(1); // nothing changed
    m.undo = 'Undo Delete'; m.on = true;
    api.notifyMenus(); api.notifyMenus(); run();
    expect(menus.length).toBe(2);
    expect(menus[1][0].items[0]).toEqual({ id: 'undo-menu', label: 'Undo Delete', disabled: false });
    expect(api.menus()[0].items[0].label).toBe('Undo Delete');
    expect(api.menusSent).toBe(2);
  });

  it('sends the outliner on a signal of its own, apart from the state and the menus', () => {
    const queue = [];
    const o = { open: false };
    const api = createHostApi({
      snapshot: () => ({ tool: 'select' }),
      actions: {},
      menus: () => [],
      outline: () => ({ tab: 'locks', groups: [{ id: 'g1', open: o.open }] }),
      schedule: (fn) => queue.push(fn),
    });
    const run = () => { while (queue.length) queue.shift()(); };
    const outlines = [], states = [], menus = [];
    api.onOutline((x) => outlines.push(x));
    api.onState((x) => states.push(x));
    api.onMenus((x) => menus.push(x));
    api.notifyOutline(); run();
    expect(outlines.length).toBe(1);
    expect(states.length + menus.length).toBe(0);
    api.notifyOutline(); run();
    expect(outlines.length).toBe(1); // nothing changed
    o.open = true;
    api.notifyOutline(); run();
    expect(outlines[1].groups[0].open).toBe(true);
    expect(api.outline().groups[0].open).toBe(true);
    expect(api.outlineSent).toBe(2);
  });

  it('sends the Attributes tables on a signal of their own, without the rows\' functions', () => {
    const queue = [];
    const walls = { on: true };
    const api = createHostApi({
      snapshot: () => ({ tool: 'select' }),
      actions: {},
      attributes: () => ({ display: { sections: [{ id: 'view', rows: [{ kind: 'toggle', id: 'show-walls', label: 'Walls', value: walls.on, set: (v) => { walls.on = v; } }] }] } }),
      schedule: (fn) => queue.push(fn),
    });
    const run = () => { while (queue.length) queue.shift()(); };
    const got = [], states = [];
    api.onAttributes((x) => got.push(x));
    api.onState((x) => states.push(x));
    api.notifyAttributes(); run();
    expect(got.length).toBe(1);
    expect(states.length).toBe(0);
    const row = got[0].display.sections[0].rows[0];
    expect(row).toEqual({ kind: 'toggle', id: 'show-walls', label: 'Walls', value: true }); // set stays in the page
    walls.on = false;
    api.notifyAttributes(); run();
    expect(got[1].display.sections[0].rows[0].value).toBe(false);
    expect(api.attributesSent).toBe(2);
  });

  it('sends the walkthrough\'s step on a signal of its own, and null once it ends', () => {
    const queue = [];
    let step = { at: 0, count: 8, title: 'Menus', text: 'File…', show: 'fileMenuToggle', tab: null, hosted: true };
    const api = createHostApi({ snapshot: () => ({}), actions: {}, walk: () => step, schedule: (fn) => queue.push(fn) });
    const run = () => { while (queue.length) queue.shift()(); };
    const got = [];
    api.onWalk((w) => got.push(w));
    api.notifyWalk(); run();
    api.notifyWalk(); run(); // unchanged: not sent again
    step = null;
    api.notifyWalk(); run();
    expect(got).toEqual([{ at: 0, count: 8, title: 'Menus', text: 'File…', show: 'fileMenuToggle', tab: null, hosted: true }, null]);
  });
});

describe('saving where the host keeps projects (vrmx-studio HAIR-DESIGNER-MAC-PLAN step 8)', () => {
  it('has no save in the browser, and a host that adds one gets its answer back', async () => {
    const host = createHost(fakeBase().base);
    expect(host.saves).toBe(false);
    expect((await host.save({ asNew: false })).failed).toBeTruthy();
    const asked = [];
    const back = host.set({ save: async (o) => { asked.push(o); return { saved: true, name: 'Bob' }; } });
    expect(host.saves).toBe(true);
    expect(await host.save({ asNew: true })).toEqual({ saved: true, name: 'Bob' });
    expect(asked).toEqual([{ asNew: true }]);
    back();
    expect(host.saves).toBe(false);
  });

  it('turns a failing or silent host save into failed, never saved', async () => {
    const host = createHost(fakeBase().base);
    host.set({ save: async () => { throw new Error('disk full'); } });
    expect(await host.save({})).toEqual({ failed: 'disk full' });
    host.set({ save: async () => undefined });
    expect((await host.save({})).saved).toBeUndefined();
    host.set({ save: async () => ({ cancelled: true }) });
    expect(await host.save({})).toEqual({ cancelled: true });
  });

  it('carries bytes as base64 both ways, past the chunk size', () => {
    const bytes = new Uint8Array(70000).map((_, i) => (i * 31) & 255);
    expect([...fromBase64(toBase64(bytes))]).toEqual([...bytes]);
    expect(toBase64(new Uint8Array([104, 105]))).toBe('aGk=');
  });

  it('gives a project back from its files sent as text', () => {
    const doc = JSON.stringify({ format: 'vrmxa-hair', version: 1, groups: [], curves: [], walls: [] });
    const { files } = projectFiles({ id: 'A1B2', name: 'Bob', created: '2026-12-07T00:00:00Z', modified: '2026-12-07T00:00:00Z', document: doc, licences: [], references: {}, sketches: [], output: null, item: { source: 'long-bangs' }, icon: { png: new Uint8Array([1, 2, 3]), of: 'x' } });
    const text = filesToText(files);
    expect(Object.values(text).every((v) => typeof v === 'string')).toBe(true);
    const r = projectFromFiles(filesFromText(text));
    expect(r.ok).toBe(true);
    expect(r.project.id).toBe('A1B2');
    expect(r.project.name).toBe('Bob');
    expect(r.project.item).toEqual({ source: 'long-bangs' });
    expect([...r.project.icon.png]).toEqual([1, 2, 3]);
  });
});
