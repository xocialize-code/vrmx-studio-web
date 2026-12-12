// A picture reader's reply → an outfit (src/outfit/reading.js; docs/item/HOST.md, "A reading"). The replies here are
// written by hand in the shape the question asks for.
import { describe, it, expect } from 'vitest';
import { READING_QUESTION, fromReading } from '@vrmxa-core/outfit/index.js';
import { createOutfit } from '../src/outfit/doc.js';
import { readingQuestion, readReply, openReply } from '../src/outfit/reading.js';

const g = (kind, color, more = {}) => ({ kind, color, pattern: 'none', length: 'n/a', sleeve: 'n/a', neckline: 'n/a', ...more });
const PLAIN = { garments: [g('longsleeve (long-sleeved top)', 'white', { length: 'hip', sleeve: 'long' }), g('skirt', 'navy', { pattern: 'plaid', length: 'above knee' }), g('socks', 'white', { length: 'knee' }), g('shoes', 'brown')] };
// a dress beside a top and trousers: the wearing rules cannot take all three (the top is set aside, and the trousers
// are made as leggings, which are worn under a dress)
const CLASH = { garments: [g('tshirt', 'red', { length: 'hip', sleeve: 'short' }), g('dress', 'blue', { length: 'knee', sleeve: 'short' }), g('pants', 'black', { length: 'ankle' }), g('boots', 'black', { length: 'below knee' })] };
const UNKNOWN = { garments: [g('cape', 'red'), g('tshirt', 'green', { length: 'hip', sleeve: 'short' }), g('pants', 'blue', { pattern: 'denim', length: 'ankle' })] };

describe('a reading', () => {
  it('asks vrmx-core\'s question as it is', () => {
    expect(readingQuestion()).toBe(READING_QUESTION);
    expect(readingQuestion()).toMatch(/^This picture shows a figure wearing an outfit\./);
  });

  it('gives the recipes vrmx-core makes of a reply, as an outfit file, and names what is made', () => {
    for (const reply of [PLAIN, JSON.stringify(PLAIN), `Here is the list:\n\`\`\`json\n${JSON.stringify(PLAIN)}\n\`\`\``]) {
      const r = readReply(reply, { name: 'Day out' });
      expect(r.ok).toBe(true);
      expect(r.file).toMatchObject({ format: 'vrmx-outfit', version: 1, name: 'Day out' });
      expect(r.file.garments).toEqual(fromReading(reply).recipes);
      expect(r.garments.map((x) => x.family)).toEqual(r.file.garments.map((x) => x.family));
      expect(r.garments.map((x) => x.pattern)).toEqual(['none', 'plaid', 'none', 'none']);
      expect(r.aside).toEqual([]);
      expect(r.triggers).toEqual([]);
    }
    expect(readReply(PLAIN).file.name).toBe('From a picture');
  });

  it('names what was set aside and what it clashes with, and never drops it silently', () => {
    const core = fromReading(CLASH);
    const r = readReply(CLASH);
    expect(r.ok).toBe(true);
    expect(core.setAside.length).toBeGreaterThan(0);
    expect(r.aside.length).toBe(core.setAside.length);
    expect(r.triggers).toContain('set-aside');
    for (const a of r.aside) {
      expect(a.with.length).toBeGreaterThan(0);
      for (const w of a.with) expect(r.garments.map((x) => x.name)).toContain(w);
    }
    // every garment read is made or set aside
    expect(r.garments.length + r.aside.length).toBe(core.recipes.length + core.setAside.length);
    // the notes say the rest in words, without the specification's section numbers, and don't repeat what aside says
    expect(r.notes.some((n) => /set aside/.test(n))).toBe(false);
    expect(r.notes.some((n) => /made as leggings, which are worn under one/.test(n))).toBe(true);
    expect(r.garments.map((x) => x.preset)).toEqual(['dress', 'leggings', 'boots']);
    expect(r.aside.map((a) => a.name)).toEqual(['T-shirt']);
    expect(r.notes.join(' ')).not.toMatch(/§/);
    expect(r.findings).toEqual(core.findings);
  });

  it('says what it did not understand, and makes the rest', () => {
    const r = readReply(UNKNOWN);
    expect(r.ok).toBe(true);
    expect(r.garments.map((x) => x.preset)).toEqual(['tshirt', 'pants']);
    expect(r.triggers).toContain('out-of-vocabulary');
    expect(r.notes.some((n) => /"cape" is not a garment/.test(n))).toBe(true);
  });

  it('answers not ok, with why, when a reply makes no garment', () => {
    const none = readReply('I see a person in a red dress.');
    expect(none).toMatchObject({ ok: false, garments: [], aside: [], triggers: ['no-json'] });
    expect(none.message).toMatch(/no list of garments/);
    expect(none.file).toBeUndefined();
    const odd = readReply({ garments: [g('cape', 'red'), g('umbrella', 'black')] });
    expect(odd.ok).toBe(false);
    expect(odd.message).toMatch(/no garment in the reply/);
    expect(odd.notes.length).toBe(2);
  });

  it('a length the reader is known to give wrongly is kept at the preset\'s without a note', () => {
    const r = readReply({ garments: [g('shirt', 'white', { length: 'above waist', sleeve: 'long' })] });
    expect(r.findings.some((f) => f.code === 'outfit.reading.length-kept')).toBe(true);
    expect(r.notes).toEqual([]);
  });
});

describe('opening a reading', () => {
  it('opens what the reply gives in place of the outfit, as changed work, in one step that undo does not cross', () => {
    const o = createOutfit();
    o.commands.newOutfit({ name: 'Before', presets: ['dress'] });
    const r = openReply(o, PLAIN, { name: 'From a picture' });
    expect(r.ok).toBe(true);
    expect(r.file).toBeUndefined();
    expect(o.state.name).toBe('From a picture');
    expect(o.commands.toFile().garments).toEqual(fromReading(PLAIN).recipes);
    expect(o.state.dirty).toBe(true);
    expect(o.state.undoLabel).toBe('');
    expect(o.state.selected).toBe(o.state.garments[0].id);
  });

  it('leaves the outfit untouched when the reply makes nothing', () => {
    const o = createOutfit();
    o.commands.newOutfit({ name: 'Before', presets: ['dress', 'boots'] });
    const before = JSON.stringify(o.commands.toFile());
    const r = openReply(o, 'no list here');
    expect(r.ok).toBe(false);
    expect(JSON.stringify(o.commands.toFile())).toBe(before);
    expect(o.state.dirty).toBe(false);
  });

  it('opens only what can be worn together; what was set aside is in the answer', () => {
    const o = createOutfit();
    const r = openReply(o, CLASH);
    expect(r.ok).toBe(true);
    expect(o.state.garments.length).toBe(r.garments.length);
    expect(r.aside.length).toBeGreaterThan(0);
    expect(o.commands.toFile().garments).toEqual(fromReading(CLASH).recipes);
  });
});
