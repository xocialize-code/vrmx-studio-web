// A sheet of notes with undo, and what an agent can do with it (docs/AGENTS.md). Nothing here knows of the page, so it is tested without one.

/** A sheet: { name, lines }, and each step before it. */
export function createNotes(changed = () => {}) {
  const n = { name: 'Untitled', lines: [], saved: true, done: [] };
  return {
    get name() { return n.name; }, get lines() { return [...n.lines]; }, get unsaved() { return !n.saved; }, get undoes() { return n.done.at(-1)?.label ?? null; },
    begin(name) { Object.assign(n, { name: name || 'Untitled', lines: [], saved: true, done: [] }); changed(); },
    /** One step of undo, whatever `work` does to the lines. */
    change(label, work) { const before = [...n.lines]; work(n.lines); if (before.join('\n') !== n.lines.join('\n')) { n.done.push({ label, before }); n.saved = false; } changed(); },
    undo() { const last = n.done.pop(); if (last) { n.lines = last.before; n.saved = false; } changed(); },
    kept(name) { n.name = name; n.saved = true; changed(); },
  };
}

const TYPES = ['txt', 'md'];

/** notes: createNotes(); keep(name, text): where they are saved, → why not, or nothing. */
export function createAgent({ notes, keep }) {
  const refuse = (text) => ({ refused: true, text });
  /** `tell` throws once the person has stopped the agent: a step like any other that fails, so what came before it is still one step of undo. */
  const stopped = (telling) => { try { telling(); return null; } catch (e) { return e.message; } };
  const unsaved = () => (notes.unsaved ? `“${notes.name}” has changes that aren’t saved, and they would be lost. Save it with \`studio_save\`, or ask the person to` : null);
  const steps = {
    write: (lines, s) => { if (typeof s.text !== 'string' || !s.text.trim()) return '`write` needs a `text`'; lines.push(s.text.trim()); return null; },
    strike: (lines, s) => { const at = lines.indexOf(s.text); if (at < 0) return `there is no line “${s.text}”`; lines.splice(at, 1); return null; },
  };
  const tools = {
    status: () => ({ text: `“${notes.name}” is open, ${notes.lines.length} lines${notes.unsaved ? ', with changes that aren’t saved' : ''}` }),
    read: () => ({ text: [`# ${notes.name}`, ...notes.lines.map((l, i) => `${i + 1}. ${l}`)].join('\n') }),
    do({ steps: list }, who, _app, tell) {
      if (!Array.isArray(list) || !list.length) return refuse('`steps` is a list such as [{ "do": "write", "text": "Milk" }]');
      const said = []; let failed = null;
      notes.change(`${who}: ${list[0]?.do}${list.length > 1 ? ` and ${list.length - 1} more` : ''}`, (lines) => {
        for (const [i, s] of list.entries()) { const why = stopped(() => tell(i, list.length, `${s?.do}`)) ?? (steps[s?.do] ? steps[s.do](lines, s) : `there is no such step. There are: ${Object.keys(steps).join(', ')}`); if (why) { failed = `${i + 1}. ${s?.do} was NOT done: ${why}. Nothing after it was tried.`; break; } said.push(`${i + 1}. ${s.do}: ${s.text}`); }
      });
      return { text: [...said, ...(failed ? [failed] : [])].join('\n'), ...(failed && !said.length ? { refused: true } : {}) };
    },
    list: () => ({ text: `Open: “${notes.name}”. This example keeps no others.` }),
    open({ name, new: fresh }) { const why = unsaved(); if (why) return refuse(why); if (!fresh) return refuse('this example keeps no others. With `new` it is a new one'); notes.begin(String(name ?? '')); return tools.status(); },
    async save({ name }, _who, app) { if (!app?.library) return refuse('There is no Library to save in'); const why = await keep(String(name || notes.name), notes.lines.join('\n')); if (why) return refuse(why); notes.kept(String(name || notes.name)); return { text: `“${notes.name}” is saved.` }; },
    may({ name }) { return TYPES.includes(String(name).split('.').pop()) ? { text: '', endings: TYPES, most: 1 } : refuse(`only ${TYPES.map((t) => `.${t}`).join(' and ')} can be read here`); },
    async import({ name, url }, who) { const text = await (await fetch(url)).text(); notes.change(`${who}: Read ${name}`, (lines) => { lines.push(...text.split('\n').map((l) => l.trim()).filter(Boolean)); }); return { text: `“${name}” is added.\n${tools.read().text}` }; },
    export: () => ({ text: '', words: `the note “${notes.name}”`, file: { name: `${notes.name}.txt`, base64: btoa(String.fromCharCode(...new TextEncoder().encode(notes.lines.join('\n')))) } }),
  };
  return async (tool, given, who, app, tell = () => {}) => {
    if (!Object.hasOwn(tools, tool)) return refuse(`Notes has no tool ${tool}`);
    try { return await tools[tool](given ?? {}, who || 'Agent', app, tell); } catch (e) { return refuse(e?.message ?? String(e)); }
  };
}
