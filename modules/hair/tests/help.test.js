// Learning the tool (PRD H2-30): the Help tab's topics and their search, the walkthrough's steps, and the radial menus'
// maths. Every control a topic or step points at must be one the page has, so a renamed id fails here, not in front of
// a reader.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HELP_TOPICS, WALKTHROUGH } from '../src/help/topics.js';
import { searchTopics } from '../src/help/search.js';
import { slotAt, sliceAt, ringInside, radiusFor, RADIAL } from '../src/help/radial.js';

const app = readFileSync(path.resolve(__dirname, '../src/App.vue'), 'utf8');
const menuBar = readFileSync(path.resolve(__dirname, '../../../src/studio/components/MenuBar.vue'), 'utf8');
/** Every id App.vue gives an element: written out, or made from a list (the rail's slots, the tabs, the menus). */
function pageIds() {
  const ids = new Set([...app.matchAll(/\sid="([\w-]+)"/g)].map((m) => m[1]));
  const listOf = (name) => [...(app.match(new RegExp(`const ${name} = \\[([^;]*)\\];`))?.[1] || '').matchAll(/\['([\w-]+)'/g)].map((m) => m[1]);
  for (const t of listOf('leftTabs')) ids.add(`outliner-${t}`);
  for (const t of listOf('rightTabs')) ids.add(`attribute-${t}`);
  const rail = app.slice(app.indexOf('const railGroups'), app.indexOf('const railLast'));
  for (const m of rail.matchAll(/\{ id: '([\w-]+)', name:/g)) ids.add(`slot-${m[1]}`);
  expect(menuBar).toContain('`${m.id}MenuToggle`');
  for (const m of app.matchAll(/\{ id: '([\w-]+)', label: '[^']+', items:/g)) ids.add(`${m[1]}MenuToggle`);
  return ids;
}
const toolValues = [...app.slice(app.indexOf('const tools = ['), app.indexOf('const toolNames')).matchAll(/value: '([\w-]+)'/g)].map((m) => m[1]);

describe('the Help tab', () => {
  it('has topics with ids, titles and text of their own, each pointing only at controls and tools the page has', () => {
    const ids = pageIds();
    expect(ids.has('slot-draw')).toBe(true); // the lists were read
    expect(ids.has('attribute-help')).toBe(true);
    expect(ids.has('fileMenuToggle')).toBe(true);
    expect(new Set(HELP_TOPICS.map((t) => t.id)).size).toBe(HELP_TOPICS.length);
    for (const t of HELP_TOPICS) {
      expect(t.title.length).toBeGreaterThan(3);
      expect(t.body.length).toBeGreaterThan(0);
      if (t.show) expect(ids.has(t.show), `${t.id} shows #${t.show}`).toBe(true);
      if (t.tool) expect(toolValues, `${t.id} uses ${t.tool}`).toContain(t.tool);
      if (t.tab) expect(ids.has(`outliner-${t.tab}`)).toBe(true);
      // never a control that is only there with a selection: Show me would ring nothing
      expect(t.show || '').not.toMatch(/^task-/);
    }
    // every tool has a topic
    for (const v of toolValues.filter((v) => v !== 'move' && v !== 'twist' && v !== 'scissors' && v !== 'place')) expect(HELP_TOPICS.some((t) => t.tool === v), v).toBe(true);
  });

  it('finds topics by the start of any word in the title, keywords or text, every word of the query, title first', () => {
    const all = searchTopics(HELP_TOPICS, '   ');
    expect(all.map((x) => x.topic.id)).toEqual(HELP_TOPICS.map((t) => t.id));
    const roots = searchTopics(HELP_TOPICS, 'root');
    expect(roots[0].topic.id).toBe('roots'); // "Where hair roots" in the title
    const hairline = searchTopics(HELP_TOPICS, 'HAIRLINE outline').map((x) => x.topic.id);
    expect(hairline[0]).toBe('scalp');
    expect(searchTopics(HELP_TOPICS, 'export vrmxw').map((x) => x.topic.id)).toEqual(['save']);
    expect(searchTopics(HELP_TOPICS, 'zzzz')).toEqual([]);
    expect(searchTopics(HELP_TOPICS, 'wave zzzz')).toEqual([]); // every word must be found
    // a keyword ranks above a word only in the text
    const t = [{ title: 'A', words: '', body: ['the plait is here'] }, { title: 'B', words: 'plait', body: [] }];
    expect(searchTopics(t, 'plait').map((x) => x.topic.title)).toEqual(['B', 'A']);
    expect(searchTopics(t, 'Pla').length).toBe(2);
    expect(searchTopics([{ title: 'Café', words: '', body: [] }], 'cafe').length).toBe(1);
  });
});

describe('the walkthrough', () => {
  it('points at controls the page has, one a step, and brings forward only tabs that exist', () => {
    const ids = pageIds();
    expect(WALKTHROUGH.length).toBeGreaterThanOrEqual(5);
    expect(WALKTHROUGH[0].show).toBeUndefined(); // the welcome, in the middle
    for (const s of WALKTHROUGH) {
      if (s.show) expect(ids.has(s.show), `#${s.show}`).toBe(true);
      if (s.tab) expect(ids.has(`outliner-${s.tab}`)).toBe(true);
    }
    expect(WALKTHROUGH[0].text).toContain(['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][WALKTHROUGH.length]); // says how many
  });

  it('is only offered, never started, and never on an address that opens a state', () => {
    expect(app).toMatch(/walk\.offer = !seen && location\.search\.length <= 1 && !navigator\.webdriver/);
    expect(app).not.toMatch(/onMounted\([^]*?startWalk\(\)/m);
  });
});

describe('radial menus', () => {
  it('put the first item straight up and the rest clockwise round the ring', () => {
    const [x0, y0] = slotAt(0, 4, 100), [x1, y1] = slotAt(1, 4, 100), [x2, y2] = slotAt(2, 4, 100);
    expect(x0).toBeCloseTo(0, 9); expect(y0).toBeCloseTo(-100, 9);
    expect(x1).toBeCloseTo(100, 9); expect(y1).toBeCloseTo(0, 9);
    expect(x2).toBeCloseTo(0, 9); expect(y2).toBeCloseTo(100, 9);
    expect(Math.hypot(...slotAt(3, 10))).toBeCloseTo(RADIAL.radius, 9);
    // wider for more items: neighbours about 100 px apart round the ring
    expect(radiusFor(6)).toBe(RADIAL.radius);
    expect(radiusFor(10)).toBe(165);
    const [a, b] = [slotAt(0, 10, radiusFor(10)), slotAt(1, 10, radiusFor(10))];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(100);
  });

  it('pick the item the pointer points at from the middle, none inside the dead zone', () => {
    expect(sliceAt(0, -50, 4)).toBe(0);
    expect(sliceAt(50, 0, 4)).toBe(1);
    expect(sliceAt(0, 50, 4)).toBe(2);
    expect(sliceAt(-50, 0, 4)).toBe(3);
    expect(sliceAt(-10, -50, 4)).toBe(0); // a little to the left of up, still the first
    expect(sliceAt(-50, -45, 4)).toBe(3); // just past halfway to the left one
    expect(sliceAt(5, 5, 4)).toBe(-1);
    expect(sliceAt(0, -50, 0)).toBe(-1);
    // each of n items is picked by pointing at it
    for (const n of [3, 6, 10]) for (let i = 0; i < n; i++) { const [x, y] = slotAt(i, n); expect(sliceAt(x, y, n)).toBe(i); }
  });

  it('keep the ring inside the window', () => {
    expect(ringInside(5, 5, 800, 600)).toEqual([150, 150]);
    expect(ringInside(790, 590, 800, 600)).toEqual([650, 450]);
    expect(ringInside(5, 5, 800, 600, radiusFor(10))).toEqual([205, 205]);
    expect(ringInside(400, 300, 800, 600)).toEqual([400, 300]);
  });
});
