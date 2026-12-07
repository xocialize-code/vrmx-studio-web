// The Help tab (PRD H2-30) as a table, drawn by the page's FormRows and by a host (docs/hair/HOST.md): the guide's
// topics, searched as you type; a topic opens to its text, with "Show me" to point at its control and "Use" to take up
// its tool; the walkthrough at the foot. Only the open topic carries its text, so the table stays small. Plain JS, no DOM.
import { searchTopics } from '../help/search.js';

/**
 * The Help tab's rows.
 * @param {Array<{ id: string, title: string, body: string[], show?: string, tool?: string, tab?: string }>} topics
 * @param {{ query: string, open: string | null, focus?: number, tools: { value: string, key: string, name: string }[],
 *   setQuery: (q: string) => void, setOpen: (id: string | null) => void, show: (topic: any) => void,
 *   use: (tool: string) => void, walkthrough: () => void }} s
 */
export function helpRows(topics, s) {
  const q = s.query || '';
  const found = searchTopics(topics, q).map((x) => x.topic);
  const tool = (v) => s.tools.find((x) => x.value === v);
  // with one topic found, it opens by itself
  const isOpen = (id) => s.open === id || (found.length === 1 && q.trim() !== '');
  const rows = [
    { kind: 'heading', level: 2, text: 'Help' },
    { kind: 'field', id: 'help-search', search: true, live: true, value: q, placeholder: 'Search the guide', aria: 'Search the guide', focus: s.focus || 0, set: (v) => s.setQuery(String(v ?? '')) },
  ];
  if (!found.length) rows.push({ kind: 'para', id: 'help-none', text: `Nothing about “${q.trim()}”. Try another word, or Help › Keyboard Shortcuts.` });
  found.forEach((t, i) => {
    const open = isOpen(t.id);
    const acts = [];
    if (t.show) acts.push({ id: `help-show-${t.id}`, label: 'Show me', icon: 'focus', fit: true, press: () => s.show(t) });
    if (t.tool && tool(t.tool)) acts.push({ id: `help-use-${t.id}`, label: `Use ${tool(t.tool).name}`, icon: 'mouse-pointer-2', fit: true, press: () => s.use(t.tool) });
    rows.push({
      kind: 'topic', id: `help-${t.id}`, title: t.title, hint: t.tool ? tool(t.tool)?.key : undefined, open, gap: i ? 0 : 10,
      set: (v) => s.setOpen(v ? t.id : null),
      rows: open ? [...t.body.map((text) => ({ kind: 'para', text })), ...(acts.length ? [{ kind: 'buttons', items: acts }] : [])] : [],
    });
  });
  rows.push({ kind: 'buttons', gap: 12, items: [{ id: 'help-walkthrough', label: 'The walkthrough', icon: 'play', press: () => s.walkthrough() }] });
  return rows;
}
