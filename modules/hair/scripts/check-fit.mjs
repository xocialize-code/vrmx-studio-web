// Checks Fit around the head (src/core/fitAround.js) without a browser, on shapes whose answer is known:
// a round head of 10 cm and hair caps that are too small, already fitting, or narrow and shallow; and the warp (lengths
// kept) on a small cap with a lock hanging 25 cm down its back.
// Run: node scripts/check-fit.mjs
import { fitAroundHead, warpFit, innerShell, shellReport } from '../src/core/fitAround.js';

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const rows = 36, cols = 72;
const field = { centre: [0, 1.45, 0], basis: I, rows, cols, r: new Float32Array(rows * cols).fill(0.1) };
// a cap of hair: points over the scalp on an ellipsoid with semi-axes (a, b, c) about the head's centre, two layers 4 mm apart
function cap(a, b, c) {
  const p = [];
  for (let i = 0; i <= 40; i++) for (let j = 0; j < 80; j++) for (const layer of [0, 0.004]) {
    const phi = (i / 40) * (100 * Math.PI / 180), th = (j / 80) * Math.PI * 2;
    p.push(field.centre[0] + (a + layer) * Math.sin(phi) * Math.sin(th), field.centre[1] + (b + layer) * Math.cos(phi), field.centre[2] + (c + layer) * Math.sin(phi) * Math.cos(th));
  }
  return Float32Array.from(p);
}
const gap = 0.003, near = (x, y, tol) => Math.abs(x - y) <= tol;
const small = fitAroundHead(cap(0.08, 0.08, 0.08), field, { gap, axes: false });
const fits = fitAroundHead(cap(0.1 + gap, 0.1 + gap, 0.1 + gap), field, { gap, axes: false });
const narrow = fitAroundHead(cap(0.07, 0.098, 0.08), field, { gap, axes: true });
// the warp: a lock 2 cm wide from the back of the 8 cm cap straight down 25 cm, as a strip of triangles
const capPts = cap(0.08, 0.08, 0.08), strip = [], tris = [];
const rowsS = 26, back = [0, 1.45 + 0.08 * Math.cos(100 * Math.PI / 180), -0.08 * Math.sin(100 * Math.PI / 180)];
for (let i = 0; i < rowsS; i++) for (const x of [-0.01, 0.01]) strip.push(back[0] + x, back[1] - i * 0.01, back[2]);
const base = capPts.length / 3;
for (let i = 0; i + 1 < rowsS; i++) { const a = base + i * 2; tris.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
const lockPts = Float32Array.from([...capPts, ...strip]);
const lockFit = fitAroundHead(lockPts, field, { gap, axes: false });
const warped = lockFit && warpFit(lockPts, Uint32Array.from(tris), field, lockFit.matrix);
const plainPts = lockFit && lockPts.map((v, k) => { const i = k - (k % 3), M = lockFit.matrix, c = k % 3; return M[c] * lockPts[i] + M[4 + c] * lockPts[i + 1] + M[8 + c] * lockPts[i + 2] + M[12 + c]; });
const sv = (P, i) => [P[(base + i) * 3], P[(base + i) * 3 + 1], P[(base + i) * 3 + 2]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
let edgeErr = 0, inside = 0;
const freeFrom = 3; // the rows past the blend band (70 mm from the head): the top three still blend with the cap
if (warped) for (let i = freeFrom * 2; i + 2 < rowsS * 2; i++) {
  edgeErr = Math.max(edgeErr, Math.abs(dist(sv(warped.points, i), sv(warped.points, i + 2)) - dist(sv(lockPts, i), sv(lockPts, i + 2))));
  const p = sv(warped.points, i); if (Math.hypot(p[0] - field.centre[0], p[1] - field.centre[1], p[2] - field.centre[2]) < 0.1) inside++;
}
const drop = (P) => sv(P, freeFrom * 2)[1] - sv(P, rowsS * 2 - 2)[1];
const shellOf = (P) => shellReport(innerShell(P, field), field, I).inside;
const checks = {
  // 8 cm → 10.3 cm: 129 %
  smallGrows: !!small && near(small.size[0], (0.1 + gap) / 0.08, 0.03) && small.after.inside < 0.05 && small.before.inside > 0.95,
  smallStaysPut: !!small && small.move.every((v) => Math.abs(v) < 0.003),
  fittingLeftAlone: !!fits && near(fits.size[0], 1, 0.02) && fits.move.every((v) => Math.abs(v) < 0.002),
  // narrow (7 cm) and shallow (8 cm), tall enough: widened most, deepened, height kept
  narrowWidenedMost: !!narrow && narrow.size[0] > narrow.size[2] && narrow.size[2] > narrow.size[1],
  narrowHeightKept: !!narrow && near(narrow.size[1], 1.05, 0.08),
  narrowClear: !!narrow && narrow.after.inside < 0.1,
  // the lock keeps its length and shape where it hangs free, stays out of the head, and the cap fits as the plain fit does
  lockKeepsShape: !!warped && edgeErr < 1e-5,
  lockKeepsLength: !!warped && near(drop(warped.points), drop(lockPts), 0.001) && drop(plainPts) > drop(lockPts) + 0.03,
  lockOutside: !!warped && inside === 0,
  capFitsAsPlain: !!warped && Math.abs(shellOf(warped.points) - shellOf(plainPts)) < 0.02,
  tooLittleHair: fitAroundHead(Float32Array.from([0, 1.6, 0, 0.01, 1.6, 0]), field) === null,
};
const fmt = (f) => f && { size: f.size.map((v) => +v.toFixed(3)), move: f.move.map((v) => +(v * 1000).toFixed(1)), inside: [+f.before.inside.toFixed(2), +f.after.inside.toFixed(2)] };
console.log('fit:', JSON.stringify({ small: fmt(small), fits: fmt(fits), narrow: fmt(narrow) }));
if (warped) console.log('warp:', JSON.stringify({ free: warped.free, edgeErr, drop: [drop(lockPts), drop(plainPts), drop(warped.points)].map((v) => +(v * 1000).toFixed(1)), shell: [shellOf(plainPts), shellOf(warped.points)].map((v) => +v.toFixed(3)) }));
console.log('checks:', JSON.stringify(checks));
if (!Object.values(checks).every(Boolean)) process.exit(1);
