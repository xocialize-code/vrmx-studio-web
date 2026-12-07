// The Help tab as a table (src/tables/help.js), the rows the page and a host both draw.
import { describe, it, expect } from 'vitest';
import { HELP_TOPICS } from '../src/help/topics.js';
import { helpRows } from '../src/tables/help.js';

const tools = [{ value: 'draw', key: 'D', name: 'Draw' }, { value: 'select', key: 'V', name: 'Select' }];
function table(query = '', open = null) {
  const s = { query, open, focus: 0, tools, said: [], setQuery: (q) => { s.query = q; }, setOpen: (id) => { s.open = id; },
    show: (t) => s.said.push(['show', t.id]), use: (t) => s.said.push(['use', t]), walkthrough: () => s.said.push(['walk']) };
  return { s, rows: helpRows(HELP_TOPICS, s) };
}
const topics = (rows) => rows.filter((r) => r.kind === 'topic');

describe('the Help table', () => {
  it('lists every topic, closed and without its text, between the search box and the walkthrough', () => {
    const { rows } = table();
    expect(rows[1]).toMatchObject({ kind: 'field', id: 'help-search', search: true, live: true, value: '' });
    expect(topics(rows).map((r) => r.id)).toEqual(HELP_TOPICS.map((t) => `help-${t.id}`));
    expect(topics(rows).every((r) => !r.open && r.rows.length === 0)).toBe(true);
    expect(rows.at(-1).items[0].id).toBe('help-walkthrough');
    expect(rows.find((r) => r.id === 'help-none')).toBeUndefined();
  });

  it('opens one topic to its text, Show me and Use, which run the page\'s functions', () => {
    const { s, rows } = table('', 'draw');
    const t = topics(rows).find((r) => r.id === 'help-draw');
    expect(t.open).toBe(true);
    expect(t.hint).toBe('D');
    const acts = t.rows.at(-1).items;
    expect(acts.map((b) => b.id)).toEqual(['help-show-draw', 'help-use-draw']);
    expect(acts[1].label).toBe('Use Draw');
    acts.forEach((b) => b.press());
    expect(s.said).toEqual([['show', 'draw'], ['use', 'draw']]);
    expect(topics(rows).filter((r) => r.open).length).toBe(1);
    t.set(false);
    expect(s.open).toBe(null);
  });

  it('opens the only topic found by itself, and says when nothing is found', () => {
    const one = topics(table('export vrmxw').rows);
    expect(one.map((r) => [r.id, r.open])).toEqual([['help-save', true]]);
    const none = table('zzqx').rows;
    expect(topics(none)).toEqual([]);
    expect(none.find((r) => r.id === 'help-none').text).toBe('Nothing about “zzqx”. Try another word, or Help › Keyboard Shortcuts.');
  });
});
