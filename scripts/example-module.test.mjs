// The example module (docs/example-module): it can be built into the page, and what it declares for agents is what it answers (docs/AGENTS.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readModules } from './more-modules.mjs';
import { createAgent, createNotes } from '../docs/example-module/src/notes.js';

const at = path.resolve(import.meta.dirname, '../docs/example-module'), card = JSON.parse(fs.readFileSync(path.join(at, 'agent/module.json'), 'utf8'));
const start = () => { const kept = {}, told = [], notes = createNotes(), agent = createAgent({ notes, keep: async (name, text) => { kept[name] = text; return null; } }); return { notes, kept, told, agent: (tool, given, app = { author: 'Somebody', library: true }) => agent(tool, given, 'Claude Code', app, (...a) => told.push(a)) }; };

test('it is a module, and declares itself under the same id', () => {
  assert.equal(readModules(at)[0].id, card.id); assert.ok(fs.readFileSync(path.join(at, `agent/${card.guide}/SKILL.md`), 'utf8').includes(`name: ${card.guide}\n`));
});

test('it answers whatever it declares, and never throws', async () => {
  const tools = [...card.tools.map((t) => t.name), 'status', 'may', ...['list', 'open', 'save', 'export'].filter((s) => card[s])];
  for (const tool of tools) { const r = await start().agent(tool, {}); assert.equal(typeof r.text, 'string', tool); assert.doesNotMatch(r.text, /has no tool/, tool); }
  assert.equal((await start().agent('dance', {})).refused, true); assert.equal((await start().agent('toString', {})).refused, true);
  assert.deepEqual(card.tools.find((t) => t.name === 'do').input.steps.items.properties.do.enum, ['write', 'strike']);
});

test('one call is one step of undo with the agent’s name, and stops at the first step that fails', async () => {
  const t = start(), r = await t.agent('do', { steps: [{ do: 'write', text: 'Milk' }, { do: 'write', text: 'Bread' }, { do: 'dance' }, { do: 'write', text: 'Never' }] });
  assert.ok(!r.refused); assert.match(r.text, /3\. dance was NOT done.*Nothing after it/); assert.deepEqual(t.notes.lines, ['Milk', 'Bread']); assert.equal(t.notes.undoes, 'Claude Code: write and 3 more'); assert.deepEqual(t.told[0], [0, 4, 'write']);
  t.notes.undo(); assert.deepEqual(t.notes.lines, []); assert.equal((await t.agent('do', { steps: [{ do: 'strike', text: 'Tea' }] })).refused, true);
});

test('Stop holds it at its next step, and what came before is one step of undo', async () => {
  const notes = createNotes(), agent = createAgent({ notes, keep: async () => null }), tell = (i) => { if (i === 2) throw new Error('the person stopped it'); };
  const r = await agent('do', { steps: ['Milk', 'Bread', 'Tea', 'Eggs'].map((text) => ({ do: 'write', text })) }, 'Claude Code', {}, tell);
  assert.match(r.text, /3\. write was NOT done: the person stopped it/); assert.deepEqual(notes.lines, ['Milk', 'Bread']); notes.undo(); assert.deepEqual(notes.lines, []);
});

test('files come in and go out through the host, and nothing is lost', async () => {
  const t = start(); assert.deepEqual((await t.agent('may', { name: 'list.txt' })).endings, ['txt', 'md']); assert.equal((await t.agent('may', { name: 'list.docx' })).refused, true);
  assert.match((await t.agent('import', { name: 'list.txt', url: 'data:text/plain,Milk%0A%0ATea%20%C3%A9' })).text, /1\. Milk\n2\. Tea é/); assert.equal((await t.agent('open', { new: true, name: 'Other' })).refused, true);
  assert.match((await t.agent('save', { name: 'Shopping' })).text, /“Shopping” is saved/); assert.equal(t.kept.Shopping, 'Milk\nTea é'); const { file, words } = await t.agent('export', { format: 'text' }); assert.equal(file.name, 'Shopping.txt'); assert.equal(Buffer.from(file.base64, 'base64').toString(), 'Milk\nTea é'); assert.equal(words, 'the note “Shopping”');
  assert.ok(!(await t.agent('open', { new: true, name: 'Other' })).refused); assert.equal((await t.agent('save', {}, { author: '', library: false })).refused, true);
});
