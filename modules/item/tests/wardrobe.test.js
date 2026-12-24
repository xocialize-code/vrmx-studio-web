// What the Clothes panel gets from the Item Designer (src/wardrobe): a saved outfit's garments listed, known again, and
// made as items of their own, without touching the project.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { outfitBody } from '@vrmxa-core/outfit/index.js';
import { checkItem } from '@vrmxa-core/checker.js';
import { decodePng } from '@vrmxa-core/edit/png.js';
import { readItem } from '@vrmxa-core/vrmxw.js';
import { createOutfit } from '../src/outfit/doc.js';
import { exportItems } from '../src/outfit/export.js';
import { projectFiles } from '../src/outfit/project.js';
import yours from '../src/wardrobe/index.js';

const specVrm = new Uint8Array(readFileSync(fileURLToPath(new URL('../../../../vrmx-specification/assets/spec/spec.vrm', import.meta.url))));
const META = { authors: ['Mia'], licenseUrl: 'https://vrm.dev/licenses/1.0/' };
let body;
beforeAll(() => { body = outfitBody(specVrm); });

describe('a saved outfit in the wardrobe', () => {
  it('lists its garments, and knows the items they were worn as until either is changed', async () => {
    const o = createOutfit(), { read, madeOf } = yours.yours;
    o.commands.newOutfit({ presets: ['dress', 'apron', 'bra'], name: 'Bakery' });
    o.commands.setValue(o.state.garments[0].id, 'flare', 0.6);
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    o.commands.setItems(Object.fromEntries(out.map((r) => [r.id, { id: r.item.manifest.id, revision: 1, created: r.item.manifest.created }])), []);
    const { files } = projectFiles({ project: { id: 'p' }, file: { ...o.commands.toFile(), name: 'Bakery' } }), list = await read(files);
    expect(list.name).toBe('Bakery');
    expect(list.garments.map((g) => [g.id, g.name, g.type, g.item])).toEqual([[0, 'Dress', 'dress', out[0].item.manifest.id], [1, 'Apron', 'bodyAccessory', out[1].item.manifest.id], [2, 'Bra or bikini top', 'innerTop', out[2].item.manifest.id]]);
    for (const [i, r] of out.entries()) expect(await madeOf(r.bytes)).toBe(list.garments[i].made);
    o.commands.setValue(o.state.garments[0].id, 'flare', 0.3);
    const after = await read(projectFiles({ project: { id: 'p' }, file: o.commands.toFile() }).files);
    expect(after.garments[0].made).not.toBe(list.garments[0].made);
    expect(after.garments[1].made).toBe(list.garments[1].made); // (what lies under it is another matter)
    expect(await madeOf(new Uint8Array(4))).toBe(null);
  });

  it('makes all of it, or one garment, as new items with a picture each', async () => {
    const o = createOutfit(), { make } = yours.yours, spec = async () => specVrm;
    o.commands.newOutfit({ presets: ['shirt', 'skirt', 'briefs'] });
    const { files } = projectFiles({ project: { id: 'p' }, file: o.commands.toFile() }), before = JSON.stringify(files);
    const all = await make(files, { spec, author: 'Mia', body: {}, worn: [] }), again = await make(files, { spec, only: [1], body: {}, worn: [] });
    expect(all.items.length).toBe(3);
    expect(again.items.length).toBe(1);
    const items = await Promise.all([...all.items, ...again.items].map((b) => readItem(b)));
    expect(items.map((i) => i.manifest.name)).toEqual(['Button-up shirt', 'Skirt', 'Briefs or bikini bottoms', 'Skirt']);
    expect(new Set(items.map((i) => i.manifest.id)).size).toBe(4);
    expect(items.map((i) => i.manifest.meta.authors[0])).toEqual(['Mia', 'Mia', 'Mia', 'Unnamed']);
    for (const b of all.items) expect((await checkItem(b)).filter((p) => p.severity === 'error')).toEqual([]);
    const colours = items.map((i) => { const p = decodePng(i.entries.get(i.manifest.thumbnail)), s = new Set(); for (let k = 0; k < p.data.length; k += 4) if (p.data[k + 3] === 255) s.add(p.data.slice(k, k + 3).join()); return s.size; });
    expect(colours[1]).toBeGreaterThan(20);
    expect(colours[2]).toBe(1); // underwear is a plain shape
    expect(JSON.stringify(files)).toBe(before);
  });
});
