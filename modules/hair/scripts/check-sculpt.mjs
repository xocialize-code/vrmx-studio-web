// Checks Fit to Head on the corpus's sculpts (corpus/hair/*/item.json with a "sculpt"): meshes made off the body by
// TRELLIS.2 from a wig sheet of our own, kept as points (scripts/points-glb.mjs). Each lands at the origin about a
// metre tall, so before placing it isn't where HairDeck puts a hair and fitAroundHead finds no scalp; placeOnSpec
// (core/fitAround.js) moves and sizes it there, at the scale item.json records, by its crown or, where that fit fails (a
// high ponytail, whose top is its tie), by the front of its fringe (placeAndFit, betterPlacing; item.json says which),
// and the fit then leaves little of its scalp inside Spec's head. This covers core/, not the editor's Fit to head button
// (App.vue fitToHead, which makes the same choice with betterPlacing).
// Run: node scripts/check-sculpt.mjs   (needs Spec beside the repository, or $VRMXA_SPEC_VRM; otherwise placing only)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { sitsOnSpec, placeAndFit, fitAroundHead, SPEC_HAIR } from '../src/core/fitAround.js';
import { loadAtRest, headField } from './fit-report-lib.mjs';
import { glbPoints } from './points-glb.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const corpus = here('../../../corpus/hair');
const specPath = process.env.VRMXA_SPEC_VRM || here('../../../../vrmx-specification/assets/spec/spec.vrm');
const field = existsSync(specPath) ? headField(loadAtRest(new Uint8Array(readFileSync(specPath)))) : null;
if (!field) console.log(`no Spec at ${specPath}: placing checked, fitting not`);

// placeOnSpec doesn't turn a mesh, so a sculpt must face +z as HairDeck's hairs do: below the chin, the middle of the
// hair is behind the head (a bob is open at the front there). → the median z there, relative to the head bone
function belowChinZ(P) {
  const B = SPEC_HAIR.bone, top = B[1] + SPEC_HAIR.top, z = [];
  for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i] - B[0]) < 0.03 && P[i + 1] < top - 0.24 && P[i + 1] > top - 0.32) z.push(P[i + 2] - B[2]);
  z.sort((a, b) => a - b);
  return z.length ? z[z.length >> 1] : NaN;
}

// TRELLIS.2 puts a mannequin head inside a wig (scripts/hair-only.mjs takes it out): → the points in the face window
// (the middle 6 cm, 17–24 cm below the hair's top, more than 3 cm in front of the head bone), where a wig has none
function inFaceWindow(P) {
  const B = SPEC_HAIR.bone, top = B[1] + SPEC_HAIR.top;
  let n = 0;
  for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i] - B[0]) < 0.03 && P[i + 1] < top - 0.17 && P[i + 1] > top - 0.24 && P[i + 2] - B[2] > 0.03) n++;
  return n;
}

const items = readdirSync(corpus, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(corpus, d.name, 'item.json')))
  .map((d) => ({ name: d.name, item: JSON.parse(readFileSync(join(corpus, d.name, 'item.json'), 'utf8')) })).filter((x) => x.item.sculpt);
for (const { name, item } of items.filter((x) => !x.item.sculpt.expect)) console.log(`${name}: sculpt not checked (${item.sculpt.notChecked ?? 'no expect in item.json'})`);
const checks = { someSculpt: items.length > 0 };
for (const { name, item } of items.filter((x) => x.item.sculpt.expect)) {
  const s = item.sculpt, P = glbPoints(new Uint8Array(readFileSync(join(corpus, name, s.points))));
  // with no Spec there is no fit to choose by, so placeAndFit places it by its crown alone
  const was = sitsOnSpec(P), { place, fit, points: R } = placeAndFit(P, field), now = sitsOnSpec(R);
  const [lo, hi] = s.expect.scale;
  checks[`${name}:offSpecAtFirst`] = !was.on;
  if (field) checks[`${name}:noFitAtFirst`] = fitAroundHead(P, field) === null;
  checks[`${name}:placed`] = !!place && place.scale >= lo && place.scale <= hi && now.on;
  if (field && s.expect.anchor) checks[`${name}:anchor`] = !!place && place.anchor === s.expect.anchor;
  // only for a hair that is open at the front below the chin (a bob, long hair behind the shoulders): item.json says
  if (s.expect.belowChinZ) checks[`${name}:facesFront`] = belowChinZ(R) >= s.expect.belowChinZ[0] && belowChinZ(R) <= s.expect.belowChinZ[1];
  if (s.expect.faceWindow != null) checks[`${name}:noHead`] = inFaceWindow(R) <= s.expect.faceWindow;
  if (field) checks[`${name}:fits`] = !!fit && fit.after.inside <= s.expect.insideAfter && fit.before.inside > fit.after.inside;
  const mm = (v) => Math.round(v * 1000);
  console.log(`${name}:`, JSON.stringify({ points: P.length / 3, top: mm(was.top), scale: place && +place.scale.toFixed(4), anchor: place?.anchor, placedTop: mm(now.top), width: mm(now.width), depth: mm(now.depth), belowChinZ: mm(belowChinZ(R)), faceWindow: inFaceWindow(R),
    fit: fit ? { size: fit.size.map((v) => +v.toFixed(3)), inside: [+fit.before.inside.toFixed(3), +fit.after.inside.toFixed(3)] } : null }));
}
console.log('checks:', JSON.stringify(checks));
if (!Object.values(checks).every(Boolean)) process.exit(1);
