// A hair made off the body (src/core/fitAround.js placeOnSpec): a mesh that isn't where HairDeck puts a hair on Spec is
// moved and sized there first, so Fit to Head can find its scalp. Challenge run 3's TRELLIS.2 mesh landed on the origin,
// a metre tall, and Fit to Head said it "covers too little of the scalp" (run 3, gap 4).
import { describe, it, expect } from 'vitest';
import { sitsOnSpec, placeOnSpec, placeAndFit, betterPlacing, fitAtLimit, fitAroundHead, SPEC_HAIR } from '../src/core/fitAround.js';

const B = SPEC_HAIR.bone;
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
// Spec's head, roughly: a round head of 10 cm about 9 cm above the head bone
const rows = 36, cols = 72;
const field = { centre: [B[0], B[1] + 0.09, B[2]], basis: I, rows, cols, r: new Float32Array(rows * cols).fill(0.1) };
// a hair as HairDeck would put it: a cap over the head (two layers 5 mm apart, down to 110° from the top), its top 220 mm
// above the bone and 12 mm in front, and a cape 50 cm long down the back, which mustn't count in sizing it
function hair() {
  const c = [B[0], B[1] + 0.1, B[2] + 0.012], p = [];
  for (let i = 0; i <= 40; i++) for (let j = 0; j < 80; j++) for (const l of [0, 0.005]) {
    const phi = (i / 40) * (110 * Math.PI / 180), th = (j / 80) * Math.PI * 2;
    p.push(c[0] + (0.105 + l) * Math.sin(phi) * Math.sin(th), c[1] + (0.12 + l) * Math.cos(phi), c[2] + (0.125 + l) * Math.sin(phi) * Math.cos(th));
  }
  for (let i = 0; i < 60; i++) for (let j = 0; j < 20; j++) p.push(c[0] - 0.12 + j * 0.012, c[1] - 0.05 - i * 0.008, c[2] - 0.14 - i * 0.002);
  return Float32Array.from(p);
}
const apply = (m, P) => P.map((v, k) => { const i = k - (k % 3), c = k % 3; return m[c] * P[i] + m[4 + c] * P[i + 1] + m[8 + c] * P[i + 2] + m[12 + c]; });
// as a mesh made on its own would be: 4.2 times the size, somewhere near the origin
const elsewhere = (P) => apply([4.2, 0, 0, 0, 0, 4.2, 0, 0, 0, 0, 4.2, 0, 0.03, -6.2, 0.4, 1], P);

describe('a hair made off the body', () => {
  it('leaves a hair where HairDeck puts one alone', () => {
    const P = hair(), s = sitsOnSpec(P);
    expect(s.on).toBe(true);
    expect(Math.abs(s.top - SPEC_HAIR.top)).toBeLessThan(0.006); // its outer layer is 5 mm above the cap
    expect(s.width).toBeGreaterThan(0.17);
    expect(s.width).toBeLessThan(0.23);
    expect(placeOnSpec(P)).toBe(null);
  });

  it('moves and sizes one made elsewhere back to where HairDeck puts it', () => {
    const P = hair(), Q = elsewhere(P), r = placeOnSpec(Q);
    expect(sitsOnSpec(Q).on).toBe(false);
    expect(r).not.toBe(null);
    expect(r.scale * 4.2).toBeGreaterThan(0.95); // within 5 % of the size it was made at
    expect(r.scale * 4.2).toBeLessThan(1.1);
    const back = apply(r.matrix, Q), s = sitsOnSpec(back);
    expect(s.on).toBe(true);
    expect(s.top).toBeCloseTo(SPEC_HAIR.top, 3); // the top where HairDeck's is, the crown in the middle
    expect(Math.abs(s.crown[0])).toBeLessThan(0.002);
    expect(Math.abs(s.crown[1] - SPEC_HAIR.crownZ)).toBeLessThan(0.003);
    expect(placeOnSpec(back)).toBe(null); // and done once, not again
  });

  it('lets Fit to Head find the scalp it couldn\'t before', () => {
    const Q = elsewhere(hair());
    expect(fitAroundHead(Q, field)).toBe(null);
    const fit = fitAroundHead(apply(placeOnSpec(Q).matrix, Q), field);
    expect(fit).not.toBe(null);
    expect(fit.after.inside).toBeLessThan(0.2);
  });

  it('has nothing to say about too few points', () => {
    expect(placeOnSpec(new Float32Array(0))).toBe(null);
    expect(placeOnSpec(null)).toBe(null);
  });

  it('can line it up by the front of its fringe instead of its crown', () => {
    const Q = elsewhere(hair()), crown = placeOnSpec(Q), front = placeOnSpec(Q, { anchor: 'front' });
    expect(front.anchor).toBe('front');
    expect(crown.anchor).toBe('crown');
    expect(front.scale).toBeCloseTo(crown.scale, 6); // the same size, only moved
    const back = apply(front.matrix, Q), s = sitsOnSpec(back);
    expect(s.top).toBeCloseTo(SPEC_HAIR.top, 3);
    expect(s.front).toBeCloseTo(SPEC_HAIR.frontZ, 3);
    expect(s.on).toBe(true); // on Spec by its fringe, so not placed again
    expect(placeOnSpec(back)).toBe(null);
  });
});

// Fit to Head keeps the crown's placing unless its fit failed (core/fitAround.js betterPlacing): corpus ponytail-wig,
// whose top is its tie, is the case (scripts/check-sculpt.mjs checks it on the real sculpt)
describe('choosing how to place a hair made off the body', () => {
  const fit = (size, move, inside) => ({ size, move, after: { inside }, kept: false });
  it('knows a fit that stopped at a limit', () => {
    expect(fitAtLimit(fit([1.8, 1.05, 1.77], [-0.004, 0.024, 0.03], 0.32))).toBe(true);
    expect(fitAtLimit(fit([1.1, 1, 1.08], [0.002, 0.03, -0.023], 0.17))).toBe(true); // a move of 30 mm
    expect(fitAtLimit(fit([1.11, 1, 1.08], [0.002, 0.014, -0.023], 0.17))).toBe(false);
    expect(fitAtLimit({ ...fit([1, 1, 1], [0, 0, 0], 0.1), kept: true })).toBe(false);
    expect(fitAtLimit(null)).toBe(false);
  });

  it('takes the fringe only when the crown\'s fit failed and the fringe\'s is clearly better', () => {
    const pinned = fit([1.8, 1.05, 1.77], [-0.004, 0.024, 0.03], 0.32);
    expect(betterPlacing(pinned, fit([1.24, 1.06, 0.9], [-0.005, 0.03, 0.009], 0.22))).toBe('front');
    expect(betterPlacing(pinned, fit([1.2, 1, 1], [0, 0.01, 0], 0.29))).toBe('crown'); // not clearly better
    // a crown fit free of its limits stays, though the fringe leaves less inside (near ties flip with sampling)
    expect(betterPlacing(fit([1.07, 1, 1.1], [0.003, 0.008, -0.003], 0.15), fit([1.08, 1, 1.05], [0, 0.009, 0.01], 0.07))).toBe('crown');
    expect(betterPlacing(null, pinned)).toBe('front');
    expect(betterPlacing(pinned, null)).toBe('crown');
  });

  it('places and fits by the crown when that fits', () => {
    const r = placeAndFit(elsewhere(hair()), field);
    expect(r.place.anchor).toBe('crown');
    expect(r.fit.after.inside).toBeLessThan(0.2);
    expect(sitsOnSpec(r.points).on).toBe(true);
    // without a head there is nothing to choose by: the crown, and no fit
    const n = placeAndFit(elsewhere(hair()), null);
    expect(n.place.anchor).toBe('crown');
    expect(n.fit).toBe(null);
  });
});
