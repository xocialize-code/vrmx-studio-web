// Checks Fit around the head (src/core/fitAround.js) without a browser, on shapes whose answer is known:
// a round head of 10 cm and hair caps that are too small, already fitting, or narrow and shallow.
// Run: node scripts/check-fit.mjs
import { fitAroundHead } from '../src/core/fitAround.js';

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
const checks = {
  // 8 cm → 10.3 cm: 129 %
  smallGrows: !!small && near(small.size[0], (0.1 + gap) / 0.08, 0.03) && small.after.inside < 0.05 && small.before.inside > 0.95,
  smallStaysPut: !!small && small.move.every((v) => Math.abs(v) < 0.003),
  fittingLeftAlone: !!fits && near(fits.size[0], 1, 0.02) && fits.move.every((v) => Math.abs(v) < 0.002),
  // narrow (7 cm) and shallow (8 cm), tall enough: widened most, deepened, height kept
  narrowWidenedMost: !!narrow && narrow.size[0] > narrow.size[2] && narrow.size[2] > narrow.size[1],
  narrowHeightKept: !!narrow && near(narrow.size[1], 1.05, 0.08),
  narrowClear: !!narrow && narrow.after.inside < 0.1,
  tooLittleHair: fitAroundHead(Float32Array.from([0, 1.6, 0, 0.01, 1.6, 0]), field) === null,
};
const fmt = (f) => f && { size: f.size.map((v) => +v.toFixed(3)), move: f.move.map((v) => +(v * 1000).toFixed(1)), inside: [+f.before.inside.toFixed(2), +f.after.inside.toFixed(2)] };
console.log('fit:', JSON.stringify({ small: fmt(small), fits: fmt(fits), narrow: fmt(narrow) }));
console.log('checks:', JSON.stringify(checks));
if (!Object.values(checks).every(Boolean)) process.exit(1);
