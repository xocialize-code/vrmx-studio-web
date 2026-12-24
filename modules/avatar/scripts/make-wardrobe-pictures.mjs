// Draws the wardrobe's pictures (the shell's src/assets/library/wardrobe/, one for each cut of modules/avatar/src/wardrobe/catalog.js) with vrmx-core's
// plain JavaScript drawing, so it needs no browser and no graphics card, and the same cut gives the same bytes:
//
//   node modules/avatar/scripts/make-wardrobe-pictures.mjs            every picture; ones no cut has any more go
//   node modules/avatar/scripts/make-wardrobe-pictures.mjs skirt tail  those cards'
//
// Underwear and swimwear are drawn as plain shapes in one color. Run it again when a cut or a preset changes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const core = process.env.VRMX_CORE || here('../../../../vrmx-core');
const specFile = process.env.VRMXA_SPEC_VRM || here('../../../../vrmx-specification/assets/spec/spec.vrm');
const from = (p) => import(pathToFileURL(path.join(core, 'src', p)).href);
const [{ outfitItem, outfitBody, newRecipe }, { parseGlb }, { drawItem }] = await Promise.all([from('outfit/index.js'), from('glb.js'), from('character/thumbnail.js')]);
const { withCuts, pictureName } = await import('../src/wardrobe/catalog.js');

export const SIZE = 224;
/** Where each is seen from, when not from its front and a little to the side: { yaw, pitch, roll } in degrees; half: one of a pair. */
const VIEWS = { shoes: { yaw: 35, pitch: 25 }, boots: { yaw: 35, pitch: 10 }, beanie: { pitch: 15 }, witchhat: { pitch: 15 }, tail: { yaw: 90 }, glasses: { yaw: 25, pitch: 10 }, choker: { pitch: 25 }, belt: { pitch: 25 }, garter: { pitch: 25 }, wristbands: { yaw: 50, pitch: 25, half: true }, gloves: { yaw: 0, pitch: 65, roll: 60, half: true }, armcovers: { yaw: 0, pitch: 25, roll: 55, half: true }, headband: { yaw: 30, pitch: 15 } };
const FLAT = [0.63, 0.7, 0.78];

const only = process.argv.slice(2);
const out = here('../../../src/assets/library/wardrobe/');
fs.mkdirSync(out, { recursive: true });
const spec = parseGlb(new Uint8Array(fs.readFileSync(specFile)));
const body = outfitBody(spec);
const kept = new Set();
let bytes = 0;
for (const c of withCuts()) for (const k of c.cuts) {
  const name = pictureName(k.key);
  kept.add(name);
  if (only.length && !only.includes(c.id)) continue;
  const { item } = await outfitItem(spec, newRecipe(k.preset, { values: k.values || {}, ...(k.look ? { look: k.look } : {}) }), { meta: { authors: ['VRMX Studio'], licenseUrl: 'https://vrm.dev/licenses/1.0/' }, body });
  const png = drawItem(item.entries.get('model.glb'), { size: SIZE, ...(VIEWS[c.id] || {}), ...(k.flat ? { flat: FLAT, yaw: 0 } : {}) });
  fs.writeFileSync(path.join(out, name), png);
  bytes += png.length;
}
if (!only.length) for (const f of fs.readdirSync(out)) if (f.endsWith('.png') && !kept.has(f)) fs.unlinkSync(path.join(out, f));
console.log(`${only.length ? only.join(', ') : `${kept.size} pictures`}: ${(bytes / 1024).toFixed(0)} KB`);
