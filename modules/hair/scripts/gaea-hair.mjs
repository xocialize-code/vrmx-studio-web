// The Gaea step by hand (gap plan A6, docs/hair/GAEA-STEP.md): one picture → hair items from the local Gaea's HairDeck,
// on Spec, one per seed, with everything needed to make them again. Nothing in the app calls Gaea yet; this is the step
// the app will take.
//
//   node scripts/gaea-hair.mjs PICTURE (--box X,Y,W,H | --locate) [--prep clean|wig] [--seeds 1,2,3,4]
//                              [--out DIR] [--body BODY.vrm] [--quality standard] [--texture atlas|none] [--no-physics]
//                              [--prep-seed 1] [--gaea http://127.0.0.1:17630]
//
// --box: the box around all of the hair and the face, as shares of the upright picture (x, y, width, height).
// --locate: ask Gaea's image.locate for it instead (needs gaea-plugin-locate); check the box it prints.
// --prep clean: Klein 4B takes the ribbons and ornaments out first; the hair colour is then checked against the picture.
// --prep wig: Klein 4B redraws the hair alone, from the front, as a wig sheet; its box is then the whole sheet.
// The steps and their reasons: docs/hair/GAEA-STEP.md.
// Writes to DIR (default: the repository's git-ignored work/gaea-hair/<picture name>): the picture as sent, <name>-s<seed>.glb with its preview and job
// record, and steps.json: every request as sent (upload ids left out) and what came back, so the run can be repeated.
// Third-party pictures and what is made from them stay out of the repository: keep DIR in a git-ignored folder.
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, extname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes(`--${k}`);
const SWITCHES = ['--locate', '--no-physics']; // every other option takes a value
const picture = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !SWITCHES.includes(args[i - 1])));
if (!picture || (!arg('box') && !flag('locate'))) {
  console.log('usage: node scripts/gaea-hair.mjs PICTURE (--box X,Y,W,H | --locate) [--prep clean|wig] [--seeds 1,2,3,4] [--out DIR]');
  process.exit(2);
}

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const BASE = arg('gaea', process.env.GAEA_URL || 'http://127.0.0.1:17630'), H = { 'MES-Version': '0.1' };
const body = arg('body', process.env.VRMXA_SPEC_VRM || here('../../../../vrmx-specification/assets/spec/spec.vrm'));
const seeds = arg('seeds', '1,2,3,4').split(',').map(Number);
const prep = arg('prep', null);
const name = basename(picture, extname(picture));
const out = resolve(arg('out', here(`../../../work/gaea-hair/${name}`)));
const types = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.vrm': 'model/gltf-binary', '.glb': 'model/gltf-binary' };
if (!existsSync(picture)) { console.log(`no picture at ${picture}`); process.exit(2); }
if (!existsSync(body)) { console.log(`no body at ${body} (set VRMXA_SPEC_VRM or --body)`); process.exit(2); }
if (prep && !['clean', 'wig'].includes(prep)) { console.log('--prep is clean or wig'); process.exit(2); }
mkdirSync(out, { recursive: true });

// The two Klein instructions of docs/hair/GAEA-STEP.md, step 2 (tried on 2026-12-04: gap plan, "A1b and A6").
const WIG = 'Show only this character\'s hair, from the front, as a wig on an invisible head: keep the bangs, side locks, '
  + 'ponytails or tails, curls, ribbons and hair ornaments exactly as they are, with the same colours, shapes and lengths, hanging down naturally. '
  + 'Remove the body, the clothes and the background. Leave the face area empty white. Plain white background.';
const CLEAN = 'Remove every ribbon, bow, hair tie, hair clip, crown, bun cover and hair ornament from this character\'s hair, and fill the hair in '
  + 'where they were with the same hair colours and strand direction. Keep the hair\'s shape, length, parting, bangs, curls and colours exactly as they are. '
  + 'Keep buns and other shapes made of hair. Change nothing else in the picture.';
// The wig sheet fills the picture: its box is the whole sheet less a little at the sides, as the 2026-12-04 runs used
const WIG_BOX = { x: 0.04, y: 0, width: 0.92, height: 1 };

function fail(message) { console.log(message); process.exit(1); }
// Gaea not running, or a file that can't be read: say so in one line
process.on('uncaughtException', (e) => fail(e?.message === 'fetch failed' ? `no Gaea at ${BASE} (start it, or pass --gaea)` : String(e?.message ?? e)));
const steps = { picture: basename(picture), gaea: BASE, body: basename(body), made: new Date().toISOString(), requests: [] };
const save = () => writeFileSync(join(out, 'steps.json'), JSON.stringify(steps, null, 1));

async function upload(bytes, type) {
  const r = await fetch(`${BASE}/mes/v0/uploads`, { method: 'POST', headers: { ...H, 'Content-Type': type }, body: bytes });
  const j = await r.json(); if (!r.ok) fail(`upload: ${JSON.stringify(j.error ?? j)}`);
  return j.upload_id;
}
// An upload is used once (MES "Single use"), so every job sends its own.
const sendFile = (path) => upload(readFileSync(path), types[extname(path).toLowerCase()]);
async function run(request, inputs, label) {
  const t0 = Date.now();
  const r = await fetch(`${BASE}/mes/v0/jobs`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...request, inputs }) });
  let job = await r.json();
  if (!r.ok && job.error?.code === 'unknown_operation') fail(`${request.operation} isn't offered by this Gaea${request.operation === 'image.locate' ? ' (add gaea-plugin-locate, or draw the box and pass --box)' : ''}`);
  if (!r.ok) fail(`${label}: ${JSON.stringify(job.error ?? job)}`);
  while (!['holding', 'purged', 'failed', 'cancelled', 'succeeded'].includes(job.state)) {
    await new Promise((s) => setTimeout(s, 500));
    job = await (await fetch(`${BASE}/mes/v0/jobs/${job.id}`, { headers: H })).json();
  }
  const ms = Date.now() - t0;
  steps.requests.push({ label, request, job: job.id, state: job.state, seconds: ms / 1000, warnings: job.warnings ?? [], error: job.error ?? null });
  save();
  if (job.state !== 'holding' && job.state !== 'succeeded') fail(`${label}: ${job.state} ${JSON.stringify(job.error ?? '')}`);
  return job;
}
const get = async (href) => new Uint8Array(await (await fetch(new URL(href, BASE), { headers: H })).arrayBuffer());
const image = (job) => (job.result?.outputs ?? []).find((o) => o.kind === 'image' || ['image', 'images'].includes(o.name)) ?? job.result?.outputs?.[0];

// The colour check after "clean" (gap plan: Klein sometimes recolours the hair). The hair is taken to be the picture's
// main colour: the most common hue among its coloured pixels (saturation over 0.2, not near black). The check counts
// the pixels within 25° of that hue in both pictures and compares their number, saturation and brightness:
//   recoloured: fewer than 70 % as many (the hair took another colour; seen as grey or grey-green);
//   duller: saturation or brightness off by more than a quarter (still the hair's colour, paler or darker);
//   kept: neither. Thresholds set by eye on the 2026-12-04 runs of the test picture, not calibrated.
// Pictures are read through macOS sips as small BMPs.
function pixels(path) {
  const bmp = join(out, `.check-${basename(path)}.bmp`);
  execFileSync('sips', ['-s', 'format', 'bmp', '-Z', '256', path, '--out', bmp], { stdio: 'ignore' });
  const b = readFileSync(bmp); unlinkSync(bmp);
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), h = Math.abs(b.readInt32LE(22)), bpp = b.readUInt16LE(28) / 8;
  const row = Math.ceil((w * bpp) / 4) * 4, px = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = off + y * row + x * bpp;
    if (bpp === 4 && b[o + 3] < 128) continue; // transparent
    const r = b[o + 2] / 255, g = b[o + 1] / 255, bl = b[o] / 255, mx = Math.max(r, g, bl), d = mx - Math.min(r, g, bl), sat = mx ? d / mx : 0;
    if (sat < 0.2 || mx < 0.15) continue;
    const hue = (((mx === r ? ((g - bl) / d) % 6 : mx === g ? (bl - r) / d + 2 : (r - g) / d + 4) * 60) + 360) % 360;
    px.push([hue, sat, mx]);
  }
  return { px, total: w * h };
}
const near = (a, b) => Math.abs(((a - b + 540) % 360) - 180) <= 25;
function colourChange(before, after) {
  try {
    const A = pixels(before), B = pixels(after);
    const bins = new Array(36).fill(0); for (const [hue] of A.px) bins[Math.floor(hue / 10) % 36]++;
    const hue = bins.indexOf(Math.max(...bins)) * 10 + 5;
    const pick = (P) => { const q = P.px.filter(([h]) => near(h, hue)); return { share: q.length / P.total, s: q.reduce((t, p) => t + p[1], 0) / (q.length || 1), v: q.reduce((t, p) => t + p[2], 0) / (q.length || 1) }; };
    const a = pick(A), b = pick(B);
    if (!a.share) return null;
    const pixelsKept = +(b.share / a.share).toFixed(2), saturation = +(b.s / a.s || 0).toFixed(2), brightness = +(b.v / a.v || 0).toFixed(2);
    const verdict = pixelsKept < 0.7 ? 'recoloured' : Math.abs(1 - saturation) > 0.25 || Math.abs(1 - brightness) > 0.25 ? 'duller' : 'kept';
    return { hue, pixelsKept, saturation, brightness, verdict };
  } catch { return null; }
}

// 1. the picture, and the optional Klein step before HairDeck
let source = picture, sourceType = types[extname(picture).toLowerCase()];
if (!sourceType) { console.log(`${picture}: send a PNG, JPEG or WebP`); process.exit(2); }
writeFileSync(join(out, basename(picture)), readFileSync(picture));
if (prep) {
  const instruction = prep === 'wig' ? WIG : CLEAN;
  // the wig sheet at 768 × 1024; a cleaned picture at its own aspect, about a megapixel, sides a multiple of 16
  let size = { width: 768, height: 1024 };
  if (prep === 'clean') {
    const dims = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', picture], { encoding: 'utf8' });
    const w = Number(/pixelWidth: (\d+)/.exec(dims)[1]), h = Number(/pixelHeight: (\d+)/.exec(dims)[1]), k = Math.sqrt(1048576 / (w * h));
    size = { width: Math.round((w * k) / 16) * 16, height: Math.round((h * k) / 16) * 16 };
  }
  const params = { seed: Number(arg('prep-seed', 1)), size };
  const request = { operation: 'image.edit', model: 'klein-4b', params };
  // A transparent picture goes to Klein as it is: flattened onto white it lost the hair colour in three seeds of
  // three on the test picture (2026-12-04), against two of three as it is, so the colour is checked below either way
  const toKlein = picture;
  const job = await run(request, { images: [{ upload: await sendFile(toKlein) }], instruction }, `prep:${prep}`);
  steps.requests.at(-1).instruction = instruction;
  source = join(out, `${name}-${prep}.png`); sourceType = 'image/png';
  writeFileSync(source, await get(image(job).href));
  let note = ' — check it keeps the style (Klein makes every hair a symmetric front wig)';
  if (prep === 'clean') {
    const c = colourChange(picture, source);
    steps.requests.at(-1).colour = c;
    const advice = { recoloured: '. RECOLOURED: try another --prep-seed, or use the picture as it is', duller: '. DULLER: look at it before using it, or try another --prep-seed', kept: '' }[c?.verdict];
    note = c ? ` — hair colour (hue ${c.hue}°): ${Math.round(c.pixelsKept * 100)} % of its pixels kept, saturation ×${c.saturation}, brightness ×${c.brightness}${advice}`
      : ' — colour not checked (needs macOS sips): compare the hair colours by eye';
  }
  console.log(`${prep}: ${basename(source)} in ${steps.requests.at(-1).seconds.toFixed(1)} s${note}`);
}

// 2. the subject box: given, the whole wig sheet, or from image.locate
let box;
if (prep === 'wig') box = WIG_BOX;
else if (arg('box')) {
  const v = arg('box').split(',').map(Number);
  if (v.length !== 4 || v.some((n) => !(n >= -0.5 && n <= 1.5))) { console.log('--box is x,y,width,height as shares of the picture'); process.exit(2); }
  box = { x: v[0], y: v[1], width: v[2], height: v[3] };
} else {
  const prompt = 'the character\'s hair and face, all of the hair down to its ends';
  const job = await run({ operation: 'image.locate', params: { count: 1 } }, { image: { upload: await upload(readFileSync(source), sourceType) }, prompt }, 'locate');
  steps.requests.at(-1).prompt = prompt;
  const boxes = job.result?.outputs?.find((o) => o.name === 'boxes')?.value ?? [];
  const b = boxes[0]?.box ?? boxes[0];
  if (!b) fail(`locate: no box in ${JSON.stringify(job.result?.outputs ?? [])}; draw the box and pass --box`);
  box = Array.isArray(b) ? { x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1] } : b;
  console.log(`locate: box ${JSON.stringify(box)} — check it covers all of the hair and the face`);
}
steps.subject_box = box;
save();

// 3. HairDeck on Spec, one hair per seed
const params = { quality: arg('quality', 'standard'), subject_box: box, texture: arg('texture', 'atlas'), physics: !flag('no-physics') };
for (const seed of seeds) {
  const label = `${name}${prep ? '-' + prep : ''}-s${seed}`;
  const request = { operation: 'mesh.generate_part', model: 'hairdeck', params: { ...params, seed } };
  const job = await run(request, { image: { upload: await upload(readFileSync(source), sourceType) }, body: { upload: await sendFile(body) } }, label);
  writeFileSync(join(out, `${label}.json`), JSON.stringify(job, null, 1));
  for (const o of job.result?.outputs ?? []) writeFileSync(join(out, o.name === 'mesh' ? `${label}.glb` : `${label}-${o.name}.png`), await get(o.href));
  const restarted = (job.warnings ?? []).some((w) => (w.code ?? w) === 'worker_restarted');
  console.log(`${label}: ${job.state} in ${steps.requests.at(-1).seconds.toFixed(1)} s${restarted ? ' (Gaea restarted its worker for this job)' : ''}`);
}
console.log(`→ ${out}\nOpen one in the editor: File › Open Generated Hair…; it is kept in the project as Design/generated.glb.`);
