#!/usr/bin/env node
// Bundles an eye design made in the Mac app's Eye Designer as one of the web studio's eye presets (phase 1 plan §4,
// decision 7: the four Mac Library designs as Preset 1–4).
//
//   node modules/avatar/scripts/make-eye-preset.mjs <design folder> <preset id> "<name>"
//
// From the design folder it reads only Template/ (template.json and its pictures) and Textures/ (what the Mac made from
// the template, kept as the test's reference). Nothing else is read: not the design's own eyes.json (its name, id and
// dates) and not Design/. It writes, from the repository's root:
//   src/assets/library/eyes/<id>/template.json      the template, as the Mac wrote it
//   src/assets/library/eyes/<id>/<file>.png          its pictures, with only the chunks that draw them (no EXIF)
//   src/assets/library/eyes/<id>/thumb.png           a picture to pick it by: the character's left eye on Spec's eye white
//   src/assets/library/eyes/index.json               the presets in order: [{ id, name }]
//   modules/avatar/tests/fixtures/eyes/<id>/<texture>.png   the Mac's finished iris and highlight, for the comparison test
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, encodePng } from '../../../../vrmx-core/src/edit/png.js';
import { flattenTarget } from '../../../../vrmx-core/src/layers/flatten.js';
import { materialPicture } from '../../../../vrmx-core/src/layers/documents.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const [design, id, name] = process.argv.slice(2);
if (!design || !/^preset-\d+$/.test(id || '') || !name) {
  console.error('usage: make-eye-preset.mjs <design folder> <preset-N> "<name>"');
  process.exit(2);
}

// a PNG with only the chunks that draw it: the pixels stay byte for byte, the metadata goes
const KEEP = new Set(['IHDR', 'PLTE', 'tRNS', 'sRGB', 'gAMA', 'IDAT', 'IEND']);
function stripPng(bytes) {
  const out = [bytes.subarray(0, 8)];
  for (let i = 8; i < bytes.length;) {
    const n = bytes.readUInt32BE(i);
    const type = bytes.toString('latin1', i + 4, i + 8);
    if (KEEP.has(type)) out.push(bytes.subarray(i, i + 12 + n));
    i += 12 + n;
  }
  return Buffer.concat(out);
}

const tdir = path.join(design, 'Template');
const template = JSON.parse(fs.readFileSync(path.join(tdir, 'template.json'), 'utf8'));
if (template.format !== 'vrmx-studio-eye-template' || template.version !== 1) throw new Error(`not an eye template version 1: ${template.format} ${template.version}`);
const roles = template.textures.flatMap((t) => t.layers.map((l) => l.role));
if (roles.includes('sclera')) throw new Error('this template has a sclera colour role, which the web studio does not map yet (plan §4: to check)');

const out = path.join(root, 'src/assets/library/eyes', id);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const files = new Set([...template.textures.flatMap((t) => t.layers.map((l) => l.file)), ...template.finished.map((f) => f.file)]);
for (const f of files) fs.writeFileSync(path.join(out, f), stripPng(fs.readFileSync(path.join(tdir, f))));
fs.writeFileSync(path.join(out, 'template.json'), `${JSON.stringify(template, null, 2)}\n`);

// the Mac's finished iris and highlight, for the comparison test (the finished art is the template's own pictures)
const fix = path.join(root, 'modules/avatar/tests/fixtures/eyes', id);
fs.rmSync(fix, { recursive: true, force: true });
fs.mkdirSync(fix, { recursive: true });
for (const t of template.textures) {
  const from = path.join(design, 'Textures', `${t.image}.png`);
  if (fs.existsSync(from)) fs.writeFileSync(path.join(fix, `${t.texture}.png`), stripPng(fs.readFileSync(from)));
}

// the pick picture: Spec's eye white, the iris and highlight over it at the template's colours, around the character's
// left eye (the right half of the texture), 96 px square
const spec = fs.readFileSync(path.join(root, '../vrmx-specification/assets/spec/spec.vrm'));
const white = materialPicture(spec, 'N00_000_00_EyeWhite_00_EYE (Instance)');
const pic = (f) => decodePng(fs.readFileSync(path.join(out, f)));
const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255); };
const layers = [{ id: 'white', kind: 'image', image: white }];
for (const t of template.textures) for (const l of t.layers) {
  if (l.fill) layers.push({ id: l.role, kind: 'fill', fill: { type: 'solid', color: hex(l.colour) }, mask: pic(l.file), opacity: l.opacity });
  else layers.push({ id: l.role, kind: 'image', image: pic(l.file), blend: l.blend, opacity: l.opacity });
}
const [w, h] = [white.width, white.height];
const flat = flattenTarget({ size: [w, h] }, layers, {});
const S = 96, box = 300, cx = 766, cy = 261;
const thumb = new Uint8ClampedArray(S * S * 4);
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  const acc = [0, 0, 0, 0];
  const x0 = cx - box / 2 + (x * box) / S, y0 = cy - box / 2 + (y * box) / S;
  for (let yy = Math.floor(y0); yy < Math.floor(y0 + box / S); yy++) for (let xx = Math.floor(x0); xx < Math.floor(x0 + box / S); xx++) {
    if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
    const k = (yy * w + xx) * 4, a = flat.data[k + 3] / 255;
    acc[0] += flat.data[k] * a; acc[1] += flat.data[k + 1] * a; acc[2] += flat.data[k + 2] * a; acc[3] += a;
  }
  const n = Math.floor(box / S) ** 2, k = (y * S + x) * 4;
  if (acc[3] > 0) { thumb[k] = acc[0] / acc[3]; thumb[k + 1] = acc[1] / acc[3]; thumb[k + 2] = acc[2] / acc[3]; thumb[k + 3] = (acc[3] / n) * 255; }
}
fs.writeFileSync(path.join(out, 'thumb.png'), encodePng({ width: S, height: S, data: thumb }));

// the list, in preset order
const indexPath = path.join(root, 'src/assets/library/eyes/index.json');
const list = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')).filter((p) => p.id !== id) : [];
list.push({ id, name });
list.sort((a, b) => Number(a.id.slice(7)) - Number(b.id.slice(7)));
fs.writeFileSync(indexPath, `${JSON.stringify(list, null, 2)}\n`);
console.log(`${id} (${name}): ${files.size} pictures, ${template.textures.map((t) => t.texture).join(' + ')} layered, ${template.finished.map((f) => f.texture).join(', ')} finished`);
