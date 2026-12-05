// Phase 7 of 1.0: work kept under the key it is given, and items kept as new revisions. (1.0's suite, gap plan A5.
// 1.0's embedded mode, the avatar studio's Hair › Locks screen, is not in 2.0, so its test is left out.)
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from '../src/core/document.js';
import { hairItem } from '../src/core/export.js';
import { createEditor } from '../src/editor.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sample = fs.readFileSync(path.resolve(here, '../src/samples/sample-hair.json'), 'utf8');
const META = { authors: ['Tests'], licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };

describe('the editor\'s storage', () => {
  it('keeps its work under the key it is given', () => {
    const m = new Map(), storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    const ed = createEditor({ storage, key: 'studio:character-1' });
    ed.addStroke([[0.06, 0.16, 0.09], [0.07, 0.11, 0.1], [0.08, 0.05, 0.1]]);
    expect(m.has('studio:character-1')).toBe(true);
    expect(m.has('vrmxa-hair-editor:document')).toBe(false);
    expect(createEditor({ storage, key: 'studio:character-1' }).document.curves).toHaveLength(1);
  });
});

describe('a new revision of a hair piece', () => {
  it('keeps the item id and creation time, and counts the revision on', async () => {
    const doc = parseDocument(sample).document;
    const first = await hairItem(doc, { meta: META, name: 'Bob' });
    const m = first.item.manifest;
    const next = await hairItem(doc, { meta: META, name: 'Bob', previous: m });
    expect(next.item.manifest.id).toBe(m.id);
    expect(next.item.manifest.revision).toBe(m.revision + 1);
    expect(next.item.manifest.created).toBe(m.created);
  });
});
