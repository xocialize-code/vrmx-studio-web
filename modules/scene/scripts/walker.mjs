// Who walks through a scene (docs/scene/HOST.md "Walking"): Spec in clothes and with hair, as one character file (.vrmxa) the page loads when
// somebody starts to walk. Made when the page is built, from what is here already: Spec's file, vrmx-core's wardrobe and
// a hair of the library. So nothing is kept twice, and she changes with them. It takes about 5 seconds, so the
// result stays in node_modules/.cache until one of them changes.
//
//   node modules/scene/scripts/walker.mjs OUT.vrmxa [--spec spec.vrm]      make her now, and say what she weighs
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url)), ROOT = here('../../../');
/** What she wears: a blouse tucked into plain trousers. The order says what lies over what. */
const HAIR = 'long-bangs';
const plain = (base, trim) => ({ colors: { base, trim }, pattern: { type: 'none' } });
const CLOTHES = [
  ['socks', {}],
  ['shirt', { look: plain('#f6f1e6', '#e6dcc8'), values: { length: 0.7, sleeve: 1, puff: 0.45, fit: 0.3, cuff: 'band', cuffSize: 0.6, collar: 'round', collarSize: 0.5, neckline: 'crew', neckDepth: 0.05 } }],
  ['pants', { look: plain('#34435c', '#2a364b'), values: { rise: 0.75, fit: 0.32 } }],
  ['shoes', { look: plain('#7a4a2e', '#efe6d6') }],
];
const META = { version: '1.0', authors: ['VRMX Studio'], licenseUrl: 'https://vrm.dev/licenses/1.0/', commercialUsage: 'corporation', creditNotation: 'unnecessary', allowRedistribution: true, modification: 'allowModificationRedistribution' };

/** @param {{ spec: Uint8Array, core: string }} o core: vrmx-core's folder → the file's bytes, with her finished look in it */
export async function makeWalker({ spec, core }) {
  const from = (p) => import(pathToFileURL(path.join(core, 'src', p)).href);
  const [{ createBundle, writeBundle }, { addItem, putOn, changeHair }, { redrawAvatar }, { outfitItems, newRecipe }, { parseGlb }] = await Promise.all(['vrmxa.js', 'closet/ops.js', 'closet/avatar.js', 'outfit/index.js', 'glb.js'].map(from));
  const bundle = createBundle({ avatar: spec, title: 'Spec' }), clothes = await outfitItems(parseGlb(spec), CLOTHES.map(([preset, over]) => newRecipe(preset, over)), { meta: META });
  for (const { bytes } of clothes) await putOn(bundle, (await addItem(bundle, bytes)).id);
  await changeHair(bundle, (await addItem(bundle, new Uint8Array(fs.readFileSync(path.join(ROOT, `src/assets/library/hair/${HAIR}/item.vrmxw`))))).id);
  await redrawAvatar(bundle, { spec });
  return writeBundle(bundle);
}

/** The same, from the cache when nothing she is made of has changed. */
export async function walker({ spec, core, cache = path.join(ROOT, 'node_modules/.cache/vrmx-studio-web') }) {
  const h = createHash('sha256').update(spec).update(fs.readFileSync(fileURLToPath(import.meta.url))).update(fs.readFileSync(path.join(ROOT, `src/assets/library/hair/${HAIR}/item.vrmxw`)));
  for (const f of fs.readdirSync(path.join(core, 'src'), { recursive: true }).map(String).filter((f) => f.endsWith('.js')).sort()) h.update(f).update(fs.readFileSync(path.join(core, 'src', f)));
  const kept = path.join(cache, `walker-${h.digest('hex').slice(0, 16)}.vrmxa`);
  if (fs.existsSync(kept)) return new Uint8Array(fs.readFileSync(kept));
  const bytes = await makeWalker({ spec, core });
  fs.mkdirSync(cache, { recursive: true });
  for (const f of fs.readdirSync(cache)) if (/^walker-.*\.vrm(xa)?$/.test(f)) fs.rmSync(path.join(cache, f));
  fs.writeFileSync(`${kept}.part`, bytes); fs.renameSync(`${kept}.part`, kept);
  return bytes;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), i = args.indexOf('--spec'), core = process.env.VRMX_CORE ?? path.join(ROOT, '../vrmx-core');
  const spec = new Uint8Array(fs.readFileSync(i >= 0 ? args[i + 1] : path.join(ROOT, '../vrmx-specification/assets/spec/spec.vrm'))), t = performance.now(), bytes = await makeWalker({ spec, core });
  fs.writeFileSync(args[0], bytes); console.log(`${args[0]}: ${(bytes.length / 1e6).toFixed(1)} MB, made in ${((performance.now() - t) / 1000).toFixed(1)} s`);
}
