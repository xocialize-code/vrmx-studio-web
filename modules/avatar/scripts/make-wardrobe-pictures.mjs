// Draws the wardrobe's pictures (the shell's src/assets/library/wardrobe/, one for each cut of modules/avatar/src/wardrobe/catalog.js) with vrmx-core's
// plain JavaScript drawing, so it needs no browser and no graphics card, and the same cut gives the same bytes:
//
//   node modules/avatar/scripts/make-wardrobe-pictures.mjs            every picture; ones no cut has any more go
//   node modules/avatar/scripts/make-wardrobe-pictures.mjs skirt tail  those cards'
//   node modules/avatar/scripts/make-wardrobe-pictures.mjs outfits     the ready-made outfits'
//
// Underwear and swimwear are drawn as plain shapes in one color. Run it again when a cut or a preset changes.
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const core = process.env.VRMX_CORE || here('../../../../vrmx-core');
const specFile = process.env.VRMXA_SPEC_VRM || here('../../../../vrmx-specification/assets/spec/spec.vrm');
const from = (p) => import(pathToFileURL(path.join(core, 'src', p)).href);
const [{ outfitItem, outfitBody, newRecipe }, { parseGlb }, { drawItem }] = await Promise.all([from('outfit/index.js'), from('glb.js'), from('character/thumbnail.js')]);
// the page's own modules name vrmx-core as the page does
registerHooks({ resolve: (name, context, next) => next(name.startsWith('@vrmxa-core/') ? pathToFileURL(path.join(core, 'src', name.slice(12))).href : name, context) });
const { OUTFITS, outfitPicture, withCuts, pictureName } = await import('../src/wardrobe/catalog.js'), { drawOutfit } = await import('../src/wardrobe/figure.js'), { viewOfCard } = await import('../src/wardrobe/views.js');

const only = process.argv.slice(2);
const out = here('../../../src/assets/library/wardrobe/');
fs.mkdirSync(out, { recursive: true });
const specBytes = new Uint8Array(fs.readFileSync(specFile)), spec = parseGlb(specBytes);
const body = outfitBody(spec);
const itemOf = async (k) => outfitItem(spec, newRecipe(k.preset, { values: k.values || {}, ...(k.look ? { look: k.look } : {}) }), { meta: { authors: ['VRMX Studio'], licenseUrl: 'https://vrm.dev/licenses/1.0/' }, body });
const kept = new Set();
let bytes = 0;
for (const c of withCuts()) for (const k of c.cuts) {
  const name = pictureName(k.key);
  kept.add(name);
  if (only.length && !only.includes(c.id)) continue;
  const { item } = await itemOf(k);
  const png = drawItem(item.entries.get('model.glb'), viewOfCard(c.id, { flat: k.flat }));
  fs.writeFileSync(path.join(out, name), png);
  bytes += png.length;
}
const cuts = withCuts().flatMap((c) => c.cuts);
for (const o of OUTFITS) {
  kept.add(outfitPicture(o.id));
  if (only.length && !only.includes('outfits')) continue;
  const items = [];
  for (const key of o.wear) items.push((await itemOf(cuts.find((k) => k.key === key))).bytes);
  const png = await drawOutfit(specBytes, items);
  fs.writeFileSync(path.join(out, outfitPicture(o.id)), png);
  bytes += png.length;
}
if (!only.length) for (const f of fs.readdirSync(out)) if (f.endsWith('.png') && !kept.has(f)) fs.unlinkSync(path.join(out, f));
console.log(`${only.length ? only.join(', ') : `${kept.size} pictures`}: ${(bytes / 1024).toFixed(0)} KB`);
