// A preview light that stays put (gap plan B25, src/studio/stage/framing.js): the key light held in one world direction,
// the engine's scene sun by default, instead of following the camera; a view setting, never in the hairstyle.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SCENE_SUN, fixedLightDirection, previewLightOf, keyLightOffset } from '../src/studio/stage/framing.js';
import { newDocument } from '../src/core/document.js';

// a unit quaternion [x, y, z, w] turning v
function turn([x, y, z, w], v) {
  const ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w - iw * x - iy * z + iz * y, iy * w - iw * y - iz * x + ix * z, iz * w - iw * z - ix * y + iy * x];
}
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
// the engine's scenes beside this repository, as the scripts find them
const engine = path.resolve(__dirname, '../../../../vrmx-engine/content');
function sunOf(file) {
  const doc = JSON.parse(readFileSync(path.join(engine, file), 'utf8'));
  const n = doc.nodes.find((x) => x.type === 'DirectionalLight');
  return unit(turn(unit(n.transform.q), [0, 0, 1])); // the node shines along its -Z: +Z is towards the light
}

describe('the preview light', () => {
  it('stays put where the engine\'s scenes put their sun by default: 45° up, to the character\'s left', () => {
    const d = fixedLightDirection();
    expect(Math.hypot(...d)).toBeCloseTo(1, 12);
    const cafe = unit(turn(unit([-0.354, 0.354, 0.146, 0.854]), [0, 0, 1]));
    d.forEach((v, i) => expect(v).toBeCloseTo(cafe[i], 2));
    expect(d[0]).toBeGreaterThan(0); // +X: Spec's left, as it faces +Z
    expect(SCENE_SUN).toEqual({ turn: 45, height: 45 });
  });

  it.skipIf(!(() => { try { readFileSync(path.join(engine, 'sample/cafe.vrmxs')); return true; } catch { return false; } })())('matches the café\'s, the game level\'s and the templates\' sun as they are written', () => {
    const d = fixedLightDirection(SCENE_SUN);
    for (const f of ['sample/cafe.vrmxs', 'sample/game/level.vrmxs', 'templates/empty/main.vrmxs', 'templates/level/level.vrmxs']) sunOf(f).forEach((v, i) => expect(v).toBeCloseTo(d[i], 2));
  });

  it('turns round the character and rises', () => {
    const at = (turn, height) => fixedLightDirection({ turn, height }).map((v) => +v.toFixed(9) + 0);
    expect(at(0, 0)).toEqual([0, 0, 1]); // in front
    expect(at(90, 0)).toEqual([1, 0, 0]); // its left
    expect(at(-90, 0)).toEqual([-1, 0, 0]); // its right
    expect(at(180, 0)).toEqual([0, 0, -1]); // behind
    expect(at(30, 90)).toEqual([0, 1, 0]); // overhead, whichever way it's turned
    expect(fixedLightDirection({ turn: 180, height: 45 })[2]).toBeLessThan(0);
  });

  it('is kept in range as stored, following the view unless told otherwise', () => {
    expect(previewLightOf(null)).toEqual({ fixed: false, ...SCENE_SUN });
    expect(previewLightOf({ fixed: 'yes', turn: 400, height: -20 })).toEqual({ fixed: false, turn: 180, height: 0 });
    expect(previewLightOf({ fixed: true, turn: -120, height: 30 })).toEqual({ fixed: true, turn: -120, height: 30 });
    expect(previewLightOf({ fixed: true, turn: NaN, height: '10' })).toEqual({ fixed: true, ...SCENE_SUN });
  });

  it('leaves the light that follows the view as it was, and isn\'t in a hairstyle', () => {
    keyLightOffset([0, 0, 1]).forEach((v, i) => expect(v).toBeCloseTo(unit([0.5, 0.8, 1])[i], 12)); // up and to the right of the view
    expect(Object.keys(newDocument().look).some((k) => /light/i.test(k))).toBe(false);
  });
});
