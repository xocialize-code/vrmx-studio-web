// A sculpted shape for the corpus: the local Gaea's mesh.generate (TRELLIS.2 or Pixal3D) on a picture, usually a wig
// sheet, with its provenance added to steps.json beside it. The mesh is a shape to trace and to fit, not an item: no
// bones, and it lands at the origin about a metre tall (Fit to Head places it, core/fitAround.js placeOnSpec).
//
//   node scripts/gaea-sculpt.mjs PICTURE [--model trellis2-512] [--seed 42] [--out DIR] [--hair-only [--light 0.5]]
//                                [--points 40000]
//
// Writes into DIR (default: the picture's folder): <picture>-<model>-s<seed>.glb and its preview. --hair-only adds
// <…>-hair.glb, the sculpt with the mannequin TRELLIS.2 puts inside a wig taken out (scripts/hair-only.mjs). --points
// adds a small copy of the hair (or of the whole sculpt) holding only that many of its vertices (POSITION alone, no
// faces), the size a check needs.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, extname } from 'node:path';
import { run, get, outputs, provenance, upload, fail, nameOf, sha256 } from './gaea-lib.mjs';
import { pointsGlb, glbPoints } from './points-glb.mjs';
import { parseGlb } from '../../../../vrmx-core/src/glb.js';
import { hairOnly, HAIR_ONLY } from './hair-only.mjs';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const picture = args[0];
if (!picture || picture.startsWith('--') || !existsSync(picture)) { console.log('usage: node scripts/gaea-sculpt.mjs PICTURE [--model trellis2-512] [--seed 42] [--hair-only [--light 0.5]] [--points 40000]'); process.exit(2); }
const model = arg('model', 'trellis2-512'), seed = Number(arg('seed', 42));
const out = resolve(arg('out', dirname(picture)));
const types = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const type = types[extname(picture).toLowerCase()] ?? fail('send a PNG, JPEG or WebP');

const rec = provenance(out, { item: nameOf(out) });
const bytes = readFileSync(picture);
const request = { operation: 'mesh.generate', model, params: { seed } };
const { job, seconds } = await run(request, { image: { upload: await upload(bytes, type) } });
const entry = rec.add({ step: 'sculpt', request: { ...request, inputs: { image: `${nameOf(picture)}${extname(picture)}`, sha256: sha256(bytes) } }, job: job.id, seconds, warnings: job.warnings ?? [] });
const base = `${nameOf(picture)}-${model}-s${seed}`;
let mesh = null;
for (const o of outputs(job)) {
  const data = await get(o.href);
  if (o.kind === 'mesh' || o.name === 'mesh') { mesh = data; rec.file(entry, `${base}.glb`, data); }
  else rec.file(entry, `${base}-${o.name}.png`, data);
}
console.log(`${base}.glb in ${seconds.toFixed(1)} s`);
let shape = mesh, name = base;
if (mesh && args.includes('--hair-only')) {
  const light = Number(arg('light', HAIR_ONLY.light)), h = hairOnly(mesh, { light });
  shape = h.glb; name = `${base}-hair`;
  entry.hairOnly = { light, triangles: h.triangles, vertices: h.vertices };
  rec.file(entry, `${name}.glb`, h.glb);
  console.log(`${name}.glb: ${h.triangles[0]} of ${h.triangles[1]} triangles kept (lighter than ${light} dropped)`);
}
if (shape && arg('points')) {
  const all = glbPoints(shape), want = Number(arg('points'));
  const small = pointsGlb(all, want, { generator: `points of ${name}.glb`, asset: parseGlb(mesh).json.asset });
  rec.file(entry, `${name}-points.glb`, small);
  console.log(`${name}-points.glb: ${glbPoints(small).length / 3} of ${all.length / 3} vertices, ${(small.length / 1024).toFixed(0)} KB`);
}
