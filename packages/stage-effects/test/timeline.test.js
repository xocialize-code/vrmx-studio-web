import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revealState, stateAt, revealHeights, revealDuration, WINDOWS } from '../src/timeline.js';

test('at the start nothing is shown, at the end everything is', () => {
  const a = revealState(0), b = revealState(1);
  assert.equal(a.wire, 0); assert.equal(a.solid, 0); assert.equal(a.fade, 1);
  assert.equal(b.wire, 1); assert.equal(b.solid, 1); assert.equal(b.fade, 0);
});

test('time outside 0 to 1 is held at the ends', () => {
  assert.deepEqual(revealState(-2), revealState(0));
  assert.deepEqual(revealState(5), revealState(1));
});

test('the wire always leads the real model, and each only climbs', () => {
  let prev = revealState(0);
  for (let i = 1; i <= 200; i++) {
    const s = revealState(i / 200);
    assert.ok(s.wire >= s.solid - 1e-12, `wire behind solid at t=${s.t}`);
    assert.ok(s.wire >= prev.wire - 1e-12 && s.solid >= prev.solid - 1e-12, `went back down at t=${s.t}`);
    assert.ok(s.ring >= 0 && s.ring <= 1);
    prev = s;
  }
});

test('the windows overlap, so the band is visible while the wire is still climbing', () => {
  assert.ok(WINDOWS.solid[0] < WINDOWS.wire[1]);
  assert.ok(WINDOWS.fade[0] < WINDOWS.solid[1]);
});

test('heights start under the floor and end over the top', () => {
  const lo = revealHeights(revealState(0), 0, 1.6), hi = revealHeights(revealState(1), 0, 1.6);
  assert.ok(lo.wireTop < 0 && lo.solidCut < 0);
  assert.ok(hi.wireTop > 1.6 && hi.solidCut > 1.6);
  assert.ok(Math.abs(lo.band - 1.6 * 0.035) < 1e-12);
});

test('an item is quicker than a whole model', () => {
  assert.ok(revealDuration('item') < revealDuration('model'));
});

test('taking away is building up played backwards', () => {
  for (let i = 0; i <= 50; i++) {
    const t = i / 50;
    assert.deepEqual(stateAt(t, 'out'), revealState(1 - t));
  }
  const start = stateAt(0, 'out'), end = stateAt(1, 'out');
  assert.equal(start.solid, 1); assert.equal(start.fade, 0); // whole, no wire, when it begins
  assert.equal(end.solid, 0); assert.equal(end.wire, 0);     // gone when it ends
});
