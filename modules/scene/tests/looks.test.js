// The evening look, and the sheen of anime hair in the dark.
import { describe, it, expect } from 'vitest';
import { Color, Group, Mesh } from 'three';
import { applyLook, daylightOf, dimRims } from '../src/stage/looks.js';
import { daylight } from '../src/edit/daylight.js';

const worldOf = (/** @type {any[]} */ ...nodes) => ({ things: [], tree: { all: () => nodes } });
const atHour = (/** @type {number} */ h) => { const d = daylight(h); return worldOf({ type: 'DirectionalLight', props: d.sun.props }, { type: 'Environment', props: d.sky }); };
const hair = (mix = 0.3) => Object.assign(new Mesh(), { material: { isMToonNodeMaterial: true, userData: {}, rimLightingMixFactor: mix, parametricRimColorFactor: new Color(0.5, 0.5, 0.5), matcapFactor: new Color(0.4, 0.4, 0.4) } });

describe('the evening', () => {
  it('turns a bright day down to a tenth, and gives the day back', () => {
    const w = worldOf({ type: 'DirectionalLight', props: { intensity: 2.4 } }, { type: 'Environment', props: { skyTopColor: '#6f9bd1' } });
    applyLook(w, 'evening', {}); const [sun, sky] = w.tree.all();
    expect(sun.props.intensity).toBeCloseTo(0.24); expect(sky.props.ambientIntensity).toBeCloseTo(0.06); expect(sky.props.environmentIntensity).toBeCloseTo(0.04);
    expect(sky.props.skyTopColor).toBe(`#${new Color('#6f9bd1').multiplyScalar(0.03).getHexString()}`);
    applyLook(w, 'finished', {}); expect(sun.props.intensity).toBe(2.4); expect(sky.props).toEqual({ skyTopColor: '#6f9bd1' });
  });
  it('is no darker in a scene that is set late already: it isn’t turned down twice (2026-12-26)', () => {
    const w = atHour(19.5), was = w.tree.all().map((n) => n.props); applyLook(w, 'evening', {}); const [sun, sky] = w.tree.all();
    expect(sun.props.intensity).toBeCloseTo(0.2); expect(sky.props.ambientIntensity).toBeCloseTo(0.06); expect(sky.props.environmentIntensity).toBeCloseTo(0.04);
    // and never brighter than the scene itself
    for (const h of [0, 5, 19.5, 23]) { const n = atHour(h), before = daylightOf(n); applyLook(n, 'evening', {}); expect(daylightOf(n)).toBeLessThanOrEqual(before + 1e-9); expect(daylightOf(n)).toBeGreaterThan(0.09); }
    expect(new Color(sky.props.skyTopColor).b).toBeLessThanOrEqual(new Color(was[1].skyTopColor).b);
  });
});

describe('the sheen of her hair', () => {
  it('is what its file says by day, and goes with the daylight as far as no light is mixed into it', () => {
    const m = hair(), who = new Group().add(m), rim = () => m.material.parametricRimColorFactor.r, mix = () => m.material.rimLightingMixFactor;
    dimRims(who, 1); expect([rim(), mix()]).toEqual([0.5, 0.3]);
    dimRims(who, 0.1); expect(rim() * (1 - mix())).toBeCloseTo(0.5 * 0.7 * 0.1); expect(rim() * mix()).toBeCloseTo(0.5 * 0.3); // what glows by itself, and what a lamp lights
    expect(m.material.matcapFactor.r * (1 - mix())).toBeCloseTo(0.4 * 0.7 * 0.1);
    dimRims(who, 1); expect(rim()).toBeCloseTo(0.5); expect(mix()).toBeCloseTo(0.3);
  });
  it('is left alone where all of it is lit', () => { const m = hair(1); dimRims(new Group().add(m), 0.1); expect(m.material.parametricRimColorFactor.r).toBe(0.5); });
  it('follows the look and the hour for whoever walks', () => {
    const m = hair(), w = atHour(12); w.tree.all().push({ type: 'Character', vrm: { scene: new Group().add(m) }, props: {} });
    applyLook(w, 'finished', {}); expect(m.material.rimLightingMixFactor).toBeCloseTo(0.3); applyLook(w, 'evening', {}); expect(m.material.rimLightingMixFactor).toBeGreaterThan(0.7);
  });
});
