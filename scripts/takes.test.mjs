// What the modules here say they take from others (agent/module.json, docs/AGENTS.md) and what they offer the shell belong together.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../modules'), KINDS = ['character', 'worn', 'held', 'item', 'scene', 'motion', 'pose', 'eyes', 'picture', 'model'];
const declared = fs.readdirSync(root).map((id) => path.join(root, id, 'agent/module.json')).filter((f) => fs.existsSync(f)).map((f) => ({ card: JSON.parse(fs.readFileSync(f, 'utf8')), app: fs.readFileSync(path.join(path.dirname(f), '../src/App.vue'), 'utf8') }));

test('what takes something has a `take` in its handle, and what is for agents has an `agent`', () => {
  assert.ok(declared.length >= 2);
  for (const { card, app } of declared) {
    const handle = /provide\?\.\((?:MODULE_ID|'[a-z]+'), \{([^}]*)\}/.exec(app)?.[1] ?? '', offers = (name) => new RegExp(`\\b${name}\\b`).test(handle);
    for (const kind of [...card.gives ?? [], ...card.takes ?? []]) assert.ok(KINDS.includes(kind), `${card.id}: ${kind}`);
    assert.equal(offers('take'), !!card.takes?.length, `${card.id}: take`); assert.equal(offers('agent'), !!card.may, `${card.id}: agent`);
    // who takes a character is in the Avatar Editor's "Use in", which reads the shell's own row
    if (card.takes?.includes('character')) assert.match(fs.readFileSync(path.join(root, '../src/modules.ts'), 'utf8'), new RegExp(`id: '${card.id}'[^\\n]*takes: `), `${card.id}: its row in src/modules.ts has no takes`);
    // one without a word on what agents may do there is only for handing things on
    if (!card.may) assert.ok(!card.tools && !card.note, card.id);
  }
});
