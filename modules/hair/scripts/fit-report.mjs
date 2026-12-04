// How a generated hair sits on a head, without a browser (gap plan A1/A1b): how much of its inner shell over the scalp
// is inside the head, and the move and size Fit to head would give it (one size, and width / height / depth).
// Run it on each hair Gaea makes, to see whether HairDeck's fit is off by the same amount every time (then it belongs
// in the HairDeck port) or differs from hair to hair (then it belongs in the editor).
//
//   node scripts/fit-report.mjs HAIR.glb [BODY.vrm] [--json] [--limits 0.5,2] [--reach 0.1] [--out FITTED.glb [--plain]]
// --out writes the hair fitted as Fit to head does (per axis, the lengths kept; --plain: the matrix alone), baked in.
//
// BODY defaults to Spec (../../../vrmx-specification/assets/spec/spec.vrm, or $VRMXA_SPEC_VRM).
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
import { loadAtRest, headField, fitAndBake } from './fit-report-lib.mjs';
import { fitAroundHead, innerShell, shellReport } from '../src/core/fitAround.js';

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : null; };
const args = argv.filter((a, i) => !a.startsWith('--') && !['--limits', '--reach', '--out'].includes(argv[i - 1]));
// --limits 0.5,2 (size range) and --reach 0.1 (largest move, m): to see where a fit goes without the usual bounds
const fitOpts = { ...(opt('limits') ? { limits: opt('limits').split(',').map(Number) } : {}), ...(opt('reach') ? { reach: Number(opt('reach')) } : {}) };
const asJson = process.argv.includes('--json');
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const hairPath = args[0];
const bodyPath = args[1] || process.env.VRMXA_SPEC_VRM || here('../../../../vrmx-specification/assets/spec/spec.vrm');
if (!hairPath) { console.error('usage: node scripts/fit-report.mjs HAIR.glb [BODY.vrm] [--json]'); process.exit(2); }
if (!existsSync(bodyPath)) { console.error(`no body at ${bodyPath} (give one, or set VRMXA_SPEC_VRM)`); process.exit(2); }

const body = loadAtRest(new Uint8Array(readFileSync(bodyPath)));
const hair = loadAtRest(new Uint8Array(readFileSync(hairPath)));
if (!body.head) { console.error(`${bodyPath} has no head bone`); process.exit(1); }
const field = headField(body);
const points = Float32Array.from(hair.geometries.flatMap((g) => Array.from(g.attributes.position.array)));
const one = fitAroundHead(points, field, { axes: false, ...fitOpts });
const axes = fitAroundHead(points, field, { axes: true, ...fitOpts });
const shell = innerShell(points, field);
const report = {
  hair: hairPath, body: bodyPath,
  sameHeadBone: hair.head ? new THREE.Vector3().setFromMatrixPosition(hair.head).distanceTo(new THREE.Vector3().setFromMatrixPosition(body.head)) < 1e-3 : null,
  shellPoints: shell.length,
  asMade: shellReport(shell, field, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  oneSize: one && { size: one.size[0], move: one.move, after: one.after },
  perAxis: axes && { size: axes.size, move: axes.move, after: axes.after },
};
if (asJson) console.log(JSON.stringify(report, null, 1));
else {
  const pc = (v) => `${Math.round(v * 100)} %`, mm = (v) => `${Math.round(v * 1000)} mm`;
  console.log(`${hairPath} on ${bodyPath.split('/').pop()}${report.sameHeadBone === false ? ' (made for another head bone)' : ''}`);
  console.log(`  as made:  ${pc(report.asMade.inside)} of the scalp shell inside the head, up to ${mm(report.asMade.deepest)} (${report.shellPoints} directions)`);
  if (one) console.log(`  one size: ${pc(one.size[0])}, moved ${one.move.map(mm).join(' / ')} → ${pc(one.after.inside)} inside, up to ${mm(one.after.deepest)}`);
  if (axes) console.log(`  per axis: width ${pc(axes.size[0])}, height ${pc(axes.size[1])}, depth ${pc(axes.size[2])}, moved ${axes.move.map(mm).join(' / ')} → ${pc(axes.after.inside)} inside, up to ${mm(axes.after.deepest)}`);
  if (!one) console.log('  covers too little of the scalp to fit around it');
}
if (opt('out')) {
  const r = await fitAndBake(new Uint8Array(readFileSync(hairPath)), field, { warp: !argv.includes('--plain') });
  writeFileSync(opt('out'), r.bytes);
  if (!asJson) console.log(`  wrote ${opt('out')}${r.fit?.kept ? ' (the fit made it worse: left as made)' : ''}${argv.includes('--plain') ? '' : `, ${r.free} vertices kept their shape`}`);
}
