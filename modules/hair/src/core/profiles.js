// Profiles of your own (PRD H2-18, 2026-12-05): a cross-section saved under a name, offered beside the built-in ones
// (tube.js PROFILES) in the Profile panel's preset list, and put on a lock as a preset is: on all three of its
// profiles, or on the one shown when the point counts match. { name: [[x, y], …] }, kept in this browser
// (ownProfiles.js), not in the hairstyle. A built-in name is refused, so a built-in profile always reads as itself; saving
// a name again replaces it; read back, anything that isn't a valid profile is dropped, not repaired.
// Ours. Plain data, no three.js.
import { PROFILES } from './tube.js';

export const OWN_PROFILES = Object.freeze({ count: 24, name: 40, points: [3, 32], reach: 2 });

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Whether `P` can be a profile (3–32 points [x, y], each within ±2, as the Profile editor keeps them); '' when it can. */
export function profileProblem(P) {
  const [lo, hi] = OWN_PROFILES.points;
  if (!Array.isArray(P) || P.length < lo || P.length > hi) return `is not ${lo}–${hi} points`;
  if (!P.every((q) => Array.isArray(q) && q.length === 2 && q.every((v) => isNum(v) && Math.abs(v) <= OWN_PROFILES.reach))) return `has a point that isn't [x, y] within ±${OWN_PROFILES.reach}`;
  return '';
}

/** Whether `name` can be one of your own profiles; '' when it can, else why not. */
export function ownProfileNameProblem(name) {
  if (typeof name !== 'string' || !name.trim()) return 'give the profile a name';
  if (name !== name.trim()) return 'the name starts or ends with a space';
  if (name.length > OWN_PROFILES.name) return `keep the name to ${OWN_PROFILES.name} letters`;
  if (Object.hasOwn(PROFILES, name)) return `${name} is a built-in profile`;
  return '';
}

/** Your own profiles as read back from storage, kept to what is valid. → { name: profile } */
export function cleanOwnProfiles(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [name, P] of Object.entries(raw)) {
    if (Object.keys(out).length >= OWN_PROFILES.count) break;
    if (ownProfileNameProblem(name) || profileProblem(P)) continue;
    out[name] = P.map(([x, y]) => [x, y]);
  }
  return out;
}

/** Your own profiles with `P` saved as `name` (a new object). → { own, replaced } or { error } */
export function withOwnProfile(own, name, P) {
  const clean = cleanOwnProfiles(own), n = typeof name === 'string' ? name.trim() : name;
  const why = ownProfileNameProblem(n) || (profileProblem(P) && `the profile ${profileProblem(P)}`);
  if (why) return { error: why };
  const replaced = Object.hasOwn(clean, n);
  if (!replaced && Object.keys(clean).length >= OWN_PROFILES.count) return { error: `you have ${OWN_PROFILES.count} profiles already: delete one first` };
  clean[n] = P.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
  return { own: clean, replaced };
}

/** Your own profiles without `name` (a new object). */
export function withoutOwnProfile(own, name) {
  const clean = cleanOwnProfiles(own);
  delete clean[name];
  return clean;
}
