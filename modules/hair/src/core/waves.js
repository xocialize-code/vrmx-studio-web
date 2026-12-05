// Waves on many profile locks at once. Challenge run 3's princess was 58 strands from a generated hair, and waving their
// ends took 58 Add Waves and 58 settings, as blunting run 2's bob took 43 edits before B19. Here several selected locks
// are given waves in one step, set together and taken off together, the way B19 sets their tips.
//
// A lock's wave is its own ({ amp, freq, rot, pure, seed }, tube.js): added here as Add Waves adds one (its depth its
// root radius), but each new one with a seed of its own, so the locks don't wave in step. Ours; plain data, no three.js.
import { WAVE_DEFAULTS } from './tube.js';
import { clamp } from './vec.js';

/** The limits the wave sliders keep to (the single lock's panel's). */
export const WAVE_LIMITS = Object.freeze({ amp: [0, 0.06], freq: [0.5, 12], rot: [-180, 180], pure: [0, 1] });

const stat = (xs) => (xs.length ? { min: Math.min(...xs), max: Math.max(...xs), mean: xs.reduce((s, x) => s + x, 0) / xs.length } : null);

/**
 * What a set of profile locks' waves are: → { count (locks), waved (how many wave), amp, freq, rot, pure ({ min, max,
 * mean } over the locks that wave, or null when none does), first (the first waving lock's { amp, freq, rot, pure }, or
 * null: what the others are given to match, since a mean of mixed planes or counts matches none of them) }.
 */
export function wavesOf(tubes) {
  const w = tubes.filter((u) => u.wave).map((u) => u.wave);
  return {
    count: tubes.length,
    waved: w.length,
    amp: stat(w.map((x) => x.amp)),
    freq: stat(w.map((x) => x.freq ?? WAVE_DEFAULTS.freq)),
    rot: stat(w.map((x) => x.rot ?? 0)),
    pure: stat(w.map((x) => x.pure ?? 1)),
    first: w.length ? { amp: w[0].amp, freq: w[0].freq ?? WAVE_DEFAULTS.freq, rot: w[0].rot ?? 0, pure: w[0].pure ?? 1 } : null,
  };
}

/**
 * Give waves to the locks of `tubes` that have none, leaving those that wave as they are. Each new one is Add Waves'
 * (its depth the lock's root radius, three waves, one plane, regular) with `props` over it, and a seed of its own: one
 * past the highest seed among `all` (the hairstyle's locks, so that locks waved in another step don't repeat these
 * seeds; `tubes` themselves when not given), and so on. → how many locks were given waves
 */
export function addWaves(tubes, props = {}, all = tubes) {
  let seed = Math.max(0, ...[...all, ...tubes].filter((u) => u.wave).map((u) => u.wave.seed ?? 1));
  let n = 0;
  for (const u of tubes) {
    if (u.wave) continue;
    u.wave = { amp: u.r[0], ...WAVE_DEFAULTS, seed: ++seed };
    setWave(u.wave, props);
    n++;
  }
  return n;
}

function setWave(w, { amp, freq, rot, pure } = {}) {
  if (amp !== undefined) w.amp = clamp(amp, ...WAVE_LIMITS.amp);
  if (freq !== undefined) w.freq = clamp(freq, ...WAVE_LIMITS.freq);
  if (rot !== undefined) w.rot = clamp(rot, ...WAVE_LIMITS.rot);
  if (pure !== undefined) w.pure = clamp(pure, ...WAVE_LIMITS.pure);
}

/**
 * Set the waves of `tubes` together: any of amp (m), freq (waves along the lock), rot (degrees) and pure (0–1), each the
 * same on every lock that waves; locks without waves are left without. → how many locks changed
 */
export function setWaves(tubes, props = {}) {
  let n = 0;
  for (const u of tubes) {
    if (!u.wave) continue;
    const before = JSON.stringify(u.wave);
    setWave(u.wave, props);
    if (JSON.stringify(u.wave) !== before) n++;
  }
  return n;
}

/** Take the waves off `tubes`. → how many locks had them */
export function removeWaves(tubes) {
  let n = 0;
  for (const u of tubes) if (u.wave) { u.wave = null; n++; }
  return n;
}
