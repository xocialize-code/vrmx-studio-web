// The Avatar Editor's round trip (VRMX Studio for the web, Avatar plan §5): one colour for a whole hairstyle, the head
// accessories' item linked to the hair (VRMX-W §11 withHair), and an item opened again keeping its id.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseDocument } from '../src/core/document.js';
import { hairColourOf, recolourDocument, hexRgb } from '../src/core/recolour.js';
import { hairItem, documentFromItem, madeWithOf, licencesOfMadeWith } from '../src/core/export.js';
import { toLab } from '@vrmxa-core/layers/flatten.js';

const sample = parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
const meta = { authors: ['test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' };
const dE = (a, b) => { const x = toLab(...hexRgb(a)), y = toLab(...hexRgb(b)); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

describe('recolour', () => {
  it('lands the hair\'s main colour on the one chosen, keeping the groups apart', () => {
    for (const hex of ['#24201f', '#c9a46a', '#9a4a26']) {
      const d = recolourDocument(sample, hex);
      expect(dE(hairColourOf(d), hex)).toBeLessThan(2.5);
      // the groups keep their differences (a darker back stays darker)
      const L = (doc, id) => toLab(...hexRgb(doc.groups.find((g) => g.id === id).color))[0];
      expect(Math.sign(L(d, 'g1') - L(d, 'g3'))).toBe(Math.sign(L(sample, 'g1') - L(sample, 'g3')));
    }
    expect(sample.groups[0].color).toBe('#7a5b2e'); // the original untouched
  });
});

describe('items for a character', () => {
  it('opens an item again with its id, and the next export is the same item at its next revision', async () => {
    const first = await hairItem(sample, { meta, name: 'Linked', colliders: false });
    const r = await documentFromItem(first.bytes);
    expect(r.ok).toBe(true);
    expect(r.item).toMatchObject({ id: first.item.manifest.id, revision: 1, name: 'Linked' });
    const second = await hairItem(r.document, { meta, name: 'Linked', colliders: false, previous: r.item });
    expect(second.item.manifest).toMatchObject({ id: first.item.manifest.id, revision: 2, created: first.item.manifest.created });
  });

  it('carries a generated hair\'s licence record as madeWith, and keeps it when the item is opened again', async () => {
    const record = { model: 'HairDeck', generator: 'Gaea 1.14.0 (HairDeck)', licence: 'LicenseRef-DINOv3', attribution: 'Built with DINOv3', notice: 'HairDeck is Apache-2.0.', seed: 42 };
    const first = await hairItem(sample, { meta, colliders: false, licences: [record, record] });
    expect(first.item.manifest.madeWith).toEqual(madeWithOf([record]));
    expect(first.item.manifest.madeWith).toEqual([{ model: 'HairDeck', version: 'Gaea 1.14.0 (HairDeck)', license: { spdx: 'LicenseRef-DINOv3', attribution: 'Built with DINOv3', notice: 'HairDeck is Apache-2.0.' }, seed: 42, prompt: null, input: null }]);
    const r = await documentFromItem(first.bytes);
    expect(r.licences).toEqual([record]);
    const again = await hairItem(r.document, { meta, colliders: false, licences: r.licences, previous: r.item, source: 'a test' });
    expect(again.item.manifest.madeWith).toEqual(first.item.manifest.madeWith);
    expect(again.item.manifest.origin.source).toBe('a test');
    // a hand-made hair has none
    expect((await hairItem(sample, { meta, colliders: false })).item.manifest.madeWith).toBeUndefined();
    expect(licencesOfMadeWith(undefined)).toEqual([]);
  });
});
