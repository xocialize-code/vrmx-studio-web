// An original picture for the corpus (docs/hair/GAP-PLAN.md, "Our own corpus"): the local Gaea's image.generate from a
// prompt of our own, one picture per seed, with its provenance in steps.json beside it.
//
//   node scripts/gaea-picture.mjs NAME --prompt "…" [--negative "…"] [--model z-image-turbo] [--seeds 1,2,3,4]
//                                 [--size 768x1024] [--out DIR]
//
// Writes DIR (default: the repository's git-ignored work/corpus/NAME): NAME-s<seed>.png and steps.json. Pick the good
// picture there before promoting it into corpus/hair/. Prompts describe the hair, the framing and the light; they never
// name a character, a franchise, an artist or a studio.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, get, outputs, provenance, fail } from './gaea-lib.mjs';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const name = args[0];
const prompt = arg('prompt');
if (!name || name.startsWith('--') || !prompt) { console.log('usage: node scripts/gaea-picture.mjs NAME --prompt "…" [--negative "…"] [--model z-image-turbo] [--seeds 1,2,3,4] [--size 768x1024]'); process.exit(2); }
const model = arg('model', 'z-image-turbo');
const seeds = arg('seeds', '1,2,3,4').split(',').map(Number);
const [width, height] = arg('size', '768x1024').split('x').map(Number);
if (!(width >= 256 && height >= 256)) fail('--size is WIDTHxHEIGHT, each at least 256');
const out = resolve(arg('out', fileURLToPath(new URL(`../../../work/corpus/${name}`, import.meta.url))));
mkdirSync(out, { recursive: true });

const rec = provenance(out, { item: name });
for (const seed of seeds) {
  const request = { operation: 'image.generate', model, params: { seed, size: { width, height }, ...(arg('negative') ? { negative_prompt: arg('negative') } : {}) } };
  const { job, seconds } = await run(request, { prompt });
  const entry = rec.add({ step: 'picture', request: { ...request, inputs: { prompt } }, job: job.id, seconds, warnings: job.warnings ?? [] });
  const img = outputs(job).find((o) => o.kind === 'image') ?? outputs(job)[0];
  rec.file(entry, `${name}-s${seed}.png`, await get(img.href));
  console.log(`${name}-s${seed}.png in ${seconds.toFixed(1)} s`);
}
console.log(`→ ${out}`);
