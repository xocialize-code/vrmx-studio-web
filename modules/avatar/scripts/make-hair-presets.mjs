#!/usr/bin/env node
// Makes the web studio's hair presets (phase 1 plan §5): hair items of our own, made by the hair designer's own export.
// Each starts from one of our corpus hairs (corpus/hair: our own pictures, through the local Gaea's HairDeck), taken
// through the designer as the hair pipeline does (Open Generated Hair, Fit to Head, Fit to Scalp, Make Locks from Its
// Spring Chains as strands, a scalp cover) and kept as its hairstyle under src/assets/library/hair/sources. Every item is
// passed by vrmx-core's item checker before it is kept, and carries HairDeck's licence record as its `madeWith`
// (HairDeck's DINOv3 conditioner asks for "Built with DINOv3" wherever it ships).
//
//   node --import ./modules/hair/scripts/alias.mjs modules/avatar/scripts/make-hair-presets.mjs [--glb DIR] [--thumbs DIR]
//
// --glb DIR     also writes each preset's model as DIR/<id>.glb (the hair on Spec), for drawing its picture
// --thumbs DIR  takes each preset's picture from DIR/<id>.png (256 × 256, drawn by the hair designer's stage from that
//               GLB: modules/avatar/README.md, "Hair presets"); without one a preset is kept without a picture
// Needs the corpus's HairDeck meshes (Git LFS), for their licence records.
//
// It writes, from the repository's root:
//   src/assets/library/hair/<id>/item.vrmxw   the hair item (its picture inside as thumbnail.png)
//   src/assets/library/hair/<id>/thumb.png    the same picture, for the Hair panel's tiles
//   src/assets/library/hair/index.json        the presets in order: [{ id, item, name, colour }]
// Each preset keeps its item id from one run to the next (PRESETS below), so a character wearing one meets the same item.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from '../../hair/src/core/document.js';
import { hairItem, hairGlb } from '../../hair/src/core/export.js';
import { recolourDocument, hairColourOf } from '../../hair/src/core/recolour.js';
import { parseGlb } from '../../../../vrmx-core/src/glb.js';
import { createHash } from 'node:crypto';
import { checkItem } from '../../../../vrmx-core/src/checker.js';
import { readItem, writeItem } from '../../../../vrmx-core/src/vrmxw.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const glbDir = arg('--glb'), thumbDir = arg('--thumbs');
const spec = new Uint8Array(fs.readFileSync(path.join(root, '../vrmx-specification/assets/spec/spec.vrm')));
const out = path.join(root, 'src/assets/library/hair');

// our own hairstyles, in our own words: `from` the corpus item and its HairDeck mesh (seed 42), `colour` to recolour (none: as made)
const PRESETS = [
  { id: 'long-bangs', item: '71a596ec-2dc2-4207-b0f1-6e41ab9b87b4', name: 'Long, with bangs', corpus: 'bob-bangs-wig', mesh: 'bob-bangs-wig-s3-s42.glb', picture: 'bob-bangs-wig-s3.png' },
  { id: 'long-black', item: '5af568f4-8d7d-4da2-842e-5f863bdc272b', name: 'Long, black, side bangs', corpus: 'ponytail-wig', mesh: 'ponytail-wig-s1-s42.glb', picture: 'ponytail-wig-s1.png' },
  { id: 'very-long-dark', item: 'b2016bd8-5204-47ed-b750-d2cff65c5aad', name: 'Very long, dark brown', corpus: 'ringlets-wig', mesh: 'ringlets-wig-s1-s42.glb', picture: 'ringlets-wig-s1.png' },
  { id: 'swept-auburn', item: '79214590-1fac-4548-a305-37c22dbfd850', name: 'Swept fringe, auburn', corpus: 'sweep-wig', mesh: 'sweep-wig-s7-s42.glb', picture: 'sweep-wig-s7.png' },
];
// the export dialog's first licence (the hair designer's LICENCES[0]); the presets' licence is the operator's to settle
const META = { authors: ['VRMX Studio'], licenseUrl: 'https://vrm.dev/licenses/1.0/' };
const sha = (b) => createHash('sha256').update(b).digest('hex');

// HairDeck's own licence record (its glTF asset, extras.mes), as the designer keeps it (project.js licenceOf)
function hairDeckRecord(p) {
  const dir = path.join(root, 'corpus/hair', p.corpus);
  const glb = fs.readFileSync(path.join(dir, 'hairdeck', p.mesh));
  if (glb.subarray(0, 4).toString() !== 'glTF') throw new Error(`${p.mesh}: not a GLB (a Git LFS pointer? run git lfs pull)`);
  const { asset } = parseGlb(new Uint8Array(glb)).json;
  const mes = asset?.extras?.mes || {};
  return { model: mes.model || 'HairDeck', generator: asset.generator, licence: mes.license, attribution: mes.attribution, notice: mes.notice, seed: 42, input: sha(fs.readFileSync(path.join(dir, p.picture))) };
}
const CREATED = '2026-12-06T00:00:00.000Z';

const kept = [];
for (const p of PRESETS) {
  const from = `src/assets/library/hair/sources/${p.id}.json`;
  const parsed = parseDocument(fs.readFileSync(path.join(root, from), 'utf8'));
  if (!parsed.ok) throw new Error(`${from}: ${parsed.errors?.[0]?.message}`);
  const doc = p.colour ? recolourDocument(parsed.document, p.colour) : parsed.document;
  if (glbDir) { fs.mkdirSync(glbDir, { recursive: true }); fs.writeFileSync(path.join(glbDir, `${p.id}.glb`), hairGlb(doc, { body: spec, colliders: true }).glb); }
  const tp = thumbDir && path.join(thumbDir, `${p.id}.png`);
  const thumbnail = tp && fs.existsSync(tp) ? new Uint8Array(fs.readFileSync(tp)) : null;
  // a fixed id and date: the same preset, revision 1, each run
  const made = await readItem((await hairItem(doc, { body: spec, name: p.name, meta: META, colliders: true, thumbnail, licences: [hairDeckRecord(p)] })).bytes);
  Object.assign(made.manifest, { id: p.item, created: CREATED, revision: 1 });
  const bytes = await writeItem(made);
  const findings = await checkItem(bytes);
  const errors = findings.filter((f) => f.severity === 'error');
  if (errors.length) { console.log(`${p.id}: not kept, ${errors.map((f) => `${f.code} ${f.message}`).join('; ')}`); continue; }
  fs.mkdirSync(path.join(out, p.id), { recursive: true });
  fs.writeFileSync(path.join(out, p.id, 'item.vrmxw'), bytes);
  if (thumbnail) fs.writeFileSync(path.join(out, p.id, 'thumb.png'), thumbnail);
  kept.push({ id: p.id, item: p.item, name: p.name, colour: hairColourOf(doc) });
  console.log(`${p.id}: kept, ${(bytes.length / 1024).toFixed(0)} KB, ${findings.length} findings${thumbnail ? '' : ', no picture'}`);
}
fs.writeFileSync(path.join(out, 'index.json'), `${JSON.stringify(kept, null, 2)}\n`);
