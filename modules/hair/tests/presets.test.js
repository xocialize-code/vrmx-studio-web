// The Preset Library's elements (gap plan B14, src/core/element.js and presets.js): parts of a hairstyle lifted out and
// added to another in one step, with fresh ids, the source and the hairstyle's other locks left as they were.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { newDocument, parseDocument, serializeDocument, validateDocument, addGroup, addCurve, addWall, addRibbon, addGuide, addScalp, hairColours, LIMITS } from '../src/core/document.js';
import { extractElement, insertElement, parseElement, groupNotElement } from '../src/core/element.js';
import { BUILT_IN_ELEMENTS, builtInElement } from '../src/core/presets.js';
import { convertDocument } from '../src/core/convert.js';
import { hairGlb } from '../src/core/export.js';
import { createEditor } from '../src/editor.js';

const sampleText = readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8');
const sampleDoc = () => parseDocument(sampleText).document;
const named = (doc, name) => doc.groups.find((g) => g.name === name);
const allIds = (doc) => [...doc.groups, ...doc.curves, ...doc.walls, ...(doc.guides || []), ...(doc.tubes || []), ...(doc.ribbons || [])].map((x) => x.id).concat(Object.keys(doc.anchors));

describe('elements', () => {
  it('lifts groups out whole, leaving the source as it was, and saves and opens as a hairstyle does', () => {
    const doc = sampleDoc(), before = serializeDocument(doc);
    const { element } = extractElement(doc, { groups: [named(doc, 'Back').id] });
    expect(serializeDocument(doc)).toBe(before);
    expect(validateDocument(element).ok).toBe(true);
    expect(element.groups.map((g) => g.name)).toEqual(['Back']);
    expect(element.curves.length).toBe(doc.curves.filter((c) => c.group === named(doc, 'Back').id).length);
    expect(element.walls.length).toBe(4);
    expect(element.crowns).toEqual([]);
    // only the anchors its curves use, copied (the roots it shares with the crown included)
    expect(Object.keys(element.anchors).length).toBe(new Set(element.curves.flatMap((c) => c.anchors)).size);
    const back = parseElement(serializeDocument(element));
    expect(back.error).toBeUndefined();
    expect(serializeDocument(back.element)).toBe(serializeDocument(element));
  });

  it('keeps only the picked curves, the walls between them, and the guides wholly on them', () => {
    const doc = newDocument(), g = doc.groups[0];
    const cs = [0, 1, 2].map((i) => addCurve(doc, [[i * 0.02, 0.15, 0.08], [i * 0.02, 0.1, 0.1], [i * 0.02, 0.05, 0.1]], { group: g.id }));
    addWall(doc, cs[0].id, cs[1].id); addWall(doc, cs[1].id, cs[2].id);
    addGuide(doc, [{ curve: cs[0].id, t: 0.5 }, { curve: cs[1].id, t: 0.5 }]);
    addGuide(doc, [{ curve: cs[1].id, t: 0.5 }, { curve: cs[2].id, t: 0.5 }]);
    const { element } = extractElement(doc, { groups: [g.id], curves: [cs[0].id, cs[1].id] });
    expect(element.curves.length).toBe(2);
    expect(element.walls.length).toBe(1);
    expect(element.guides.length).toBe(1);
    expect(validateDocument(element).ok).toBe(true);
  });

  it('carries a flat lock\'s widths and a branch\'s two root anchors with it', () => {
    const doc = newDocument(), g = doc.groups[0];
    const host = addCurve(doc, [[-0.01, 0.15, 0.08], [0.01, 0.15, 0.08]], { group: g.id });
    const c = addCurve(doc, [[0, 0.15, 0.08], [0, 0.1, 0.1], [0, 0.05, 0.1]], { group: g.id });
    const r = addRibbon(doc, c.id, { w: 0.007, ends: [host.anchors[0], host.anchors[1]] });
    r.split = { n: 3, len: 0.2, spread: 0.2 };
    const { element } = extractElement(doc, { groups: [g.id], curves: [c.id] });
    const er = element.ribbons[0];
    expect(validateDocument(element).ok).toBe(true);
    expect(Object.keys(er.k).every((a) => element.anchors[a])).toBe(true);
    expect(er.ends.every((a) => element.anchors[a])).toBe(true);
    expect(er.ends.map((a) => element.anchors[a])).toEqual(r.ends.map((a) => doc.anchors[a]));
    expect(er.split).toEqual(r.split);
  });

  it('won\'t take a crown or a scalp cover, or nothing', () => {
    const doc = sampleDoc(), crown = doc.crowns[0].group;
    expect(groupNotElement(doc, crown)).toMatch(/crown/);
    expect(extractElement(doc, { groups: [crown] }).error).toMatch(/crown/);
    const g = addScalp(doc, { centre: [0, 0.1, 0] }).group;
    expect(extractElement(doc, { groups: [g.id] }).error).toMatch(/scalp/);
    expect(extractElement(doc, { groups: [] }).error).toMatch(/nothing/);
  });

  it('adds with fresh ids, any number of times, the hairstyle\'s other locks converting exactly as before', () => {
    const doc = sampleDoc();
    const { element } = extractElement(sampleDoc(), { groups: [named(doc, 'Fringe').id] });
    const meshesBefore = convertDocument(doc);
    const idsBefore = new Set(allIds(doc));
    const a = insertElement(doc, element), b = insertElement(doc, element);
    expect(validateDocument(doc).ok).toBe(true);
    expect(a.groups.length).toBe(1);
    expect(new Set([...a.curves, ...b.curves]).size).toBe(a.curves.length * 2);
    expect(allIds(doc).filter((id) => idsBefore.has(id)).length).toBe(idsBefore.size); // nothing renamed
    expect(new Set(allIds(doc)).size).toBe(allIds(doc).length); // nothing twice
    expect(doc.groups.slice(-2).map((g) => g.name)).toEqual(['Fringe 2', 'Fringe 3']);
    const after = new Map(convertDocument(doc).map((m) => [m.group, m])); // (listed by first lock, so compared by group)
    for (const m of meshesBefore) { expect(after.get(m.group).pos).toEqual(m.pos); expect(after.get(m.group).faces).toEqual(m.faces); }
  });

  it('takes the hairstyle\'s colours when it has hair, keeps its own in an empty one, and refuses another head', () => {
    const src = sampleDoc(), g = named(src, 'Back');
    g.color = '#112233'; g.root = '#445566'; g.shade = '#778899';
    const { element } = extractElement(src, { groups: [g.id] });
    const into = newDocument(), t = addCurve(into, [[0, 0.15, 0.08], [0, 0.1, 0.1]]);
    into.groups[0].color = '#d0a070';
    void t;
    const r = insertElement(into, element);
    expect(into.groups.find((x) => x.id === r.groups[0])).toMatchObject({ color: '#d0a070' });
    expect('root' in into.groups.find((x) => x.id === r.groups[0])).toBe(false);
    const empty = newDocument();
    expect(hairColours(empty)).toBe(null);
    const e = insertElement(empty, element);
    expect(empty.groups.find((x) => x.id === e.groups[0])).toMatchObject({ color: '#112233', root: '#445566', shade: '#778899' });
    const other = newDocument({ head: 'someone' }), text = serializeDocument(other);
    expect(insertElement(other, element).error).toMatch(/another head/);
    expect(serializeDocument(other)).toBe(text);
  });

  it('keeps a mirrored group mirrored', () => {
    const doc = sampleDoc();
    const { element } = extractElement(doc, { groups: [named(doc, 'Sides').id] });
    expect(element.groups[0].sym).toBe(true);
  });
});

describe('the editor', () => {
  it('adds an element as one undo step, selects it, and undo puts the text back exactly', () => {
    const ed = createEditor({ storage: null });
    ed.open(sampleText);
    const before = ed.saveText();
    const el = builtInElement('bun', sampleDoc());
    const r = ed.addElement(el, 'Bun');
    expect(r.groups.length).toBe(1);
    expect(ed.ui.undoName).toBe('Add Bun');
    expect(ed.sel.group).toBe(r.groups[0]);
    expect(ed.sel.curves).toEqual(r.curves);
    ed.undo();
    expect(ed.saveText()).toBe(before);
    ed.redo();
    expect(ed.document.groups.at(-1).name).toBe('Bun');
  });

  it('changes nothing and adds no step when the element can\'t go in', () => {
    const ed = createEditor({ storage: null });
    const doc = newDocument();
    while (doc.groups.length < LIMITS.groups) addGroup(doc);
    ed.open(serializeDocument(doc));
    const before = ed.saveText(), undo = ed.ui.undoName;
    expect(ed.addElement(builtInElement('flat', sampleDoc()), 'Flat lock')).toBe(null);
    expect(ed.ui.message).toMatch(/Couldn’t add Flat lock: groups/);
    expect(ed.saveText()).toBe(before);
    expect(ed.ui.undoName).toBe(undo);
  });

  it('saves the selected locks, or the selected group, as an element', () => {
    const ed = createEditor({ storage: null });
    ed.open(sampleText);
    expect(ed.elementSelection()).toBe(null);
    expect(ed.selectionElement().error).toMatch(/select/);
    const back = named(ed.document, 'Back');
    ed.sel.group = back.id;
    expect(ed.elementSelection()).toEqual({ groups: [back.id], curves: null });
    const w = ed.document.walls.find((x) => x.group === back.id);
    ed.select('wall', w.id);
    expect(ed.elementSelection().curves.sort()).toEqual([w.a, w.b].sort());
    const { element } = ed.selectionElement();
    expect(element.curves.length).toBe(2);
    expect(element.walls.length).toBe(1);
    ed.sel.walls = []; ed.sel.curves = []; ed.sel.group = ed.document.crowns[0].group;
    expect(ed.selectionElement().error).toMatch(/crown/);
  });
});

describe('the built-in elements', () => {
  it('are each a valid element that exports alone and in the sample without warnings', () => {
    for (const p of BUILT_IN_ELEMENTS) {
      const el = builtInElement(p.id, sampleDoc());
      expect(validateDocument(el).ok, p.id).toBe(true);
      expect(parseElement(serializeDocument(el)).error, p.id).toBeUndefined();
      expect(['front', 'back', 'left']).toContain(p.view);
      const alone = hairGlb(el).hair;
      expect(alone.stats.triangles, p.id).toBeGreaterThan(20);
      expect(alone.warnings || [], p.id).toEqual([]);
      const doc = sampleDoc();
      insertElement(doc, el);
      expect(hairGlb(doc).hair.warnings || [], p.id).toEqual([]);
    }
  });

  it('come out the same each time, and leave the sample as it was', () => {
    const s = sampleDoc(), before = serializeDocument(s);
    for (const p of BUILT_IN_ELEMENTS) expect(serializeDocument(builtInElement(p.id, s))).toBe(serializeDocument(builtInElement(p.id, sampleDoc())));
    expect(serializeDocument(s)).toBe(before);
  });
});
