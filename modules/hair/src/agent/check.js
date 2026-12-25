// What is wrong with a hairstyle, in words (agent.js `check`): what a picture from the front doesn't show. Plain maths, no three.js.
import { allLocks, atHead, filled, listed, many, said, wayTo } from './locks.js';
import { add, scale, sub, cross, dot, length } from '../core/vec.js';
import { hairlineAt, SCALP_DEFAULTS } from '../core/scalp.js';

/** So many triangles a hairstyle may have before it weighs as much as the character herself. */
export const FULL = 60000;
const DEG = Math.PI / 180;

/** The converted hair as triangles: Float64Array, 9 numbers each; the scalp covers' left out when `hair`. */
export function trianglesOf(/** @type {any[]} */ meshes, hair = true) {
  const out = /** @type {number[]} */ ([]);
  for (const g of meshes) g.faces.forEach((/** @type {number[]} */ f, /** @type {number} */ i) => { if (hair && g.src[i]?.scalp) return; for (let k = 1; k + 1 < f.length; k++) out.push(...g.pos[f[0]], ...g.pos[f[k]], ...g.pos[f[k + 1]]); });
  return Float64Array.from(out);
}
/** The first of `tris` a ray meets, from outside: { t, normal } or null. */
export function firstHit(tris, /** @type {number[]} */ from, /** @type {number[]} */ way, far = Infinity) {
  let best = /** @type {any} */ (null), at = far; const [ox, oy, oz] = from, [dx, dy, dz] = way;
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i], ay = tris[i + 1], az = tris[i + 2], ex = tris[i + 3] - ax, ey = tris[i + 4] - ay, ez = tris[i + 5] - az, fx = tris[i + 6] - ax, fy = tris[i + 7] - ay, fz = tris[i + 8] - az;
    const px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-14) continue;
    const tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
    const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue;
    const t = (fx * qx + fy * qy + fz * qz) / det; if (t > 1e-6 && t < at) { at = t; best = i; }
  }
  if (best === null) return null;
  const p = (/** @type {number} */ k) => [tris[best + k], tris[best + k + 1], tris[best + k + 2]], n = cross(sub(p(3), p(0)), sub(p(6), p(0))), L = length(n) || 1;
  return { t: at, normal: scale(n, (dot(n, way) > 0 ? -1 : 1) / L) };
}
/** Where the scalp shows between the locks, looked at from straight outside: { share, where } (0 when a cover lies under them). */
export function bareScalp(doc, head, tris) {
  if (doc.scalps?.length || !head.surface) return { share: 0, where: [] };
  let all = 0, bare = 0; const sides = /** @type {Record<string, number[]>} */ ({ front: [0, 0], left: [0, 0], back: [0, 0], right: [0, 0], top: [0, 0] });
  for (let a = -180; a < 180; a += 15) for (let d = 5; d < 110; d += 10) {
    // half a degree off the middle, where a mirrored group's halves meet; inside the hairline
    if (d > hairlineAt(SCALP_DEFAULTS, a * DEG) - 8) continue; const w = Math.sin(d * DEG), way = wayTo(a + 0.5, d), p = atHead(head, a + 0.5, d), side = d < 30 ? 'top' : ['front', 'left', 'back', 'right'][((Math.round(a / 90) % 4) + 4) % 4];
    const hit = firstHit(tris, add(p, scale(way, 0.4)), scale(way, -1), 0.4); all += w; sides[side][1] += w; if (!hit) { bare += w; sides[side][0] += w; }
  }
  return { share: all ? bare / all : 0, where: Object.entries(sides).filter(([, [n, of]]) => of && n / of > 0.12).sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1]).map(([k]) => k) };
}
/** Locks that run through the head, and through the body: [{ lock, deep }], [lock]. */
export function runsInto(doc, head, body) {
  const inHead = /** @type {any[]} */ ([]), inBody = /** @type {any[]} */ ([]);
  for (const l of allLocks(doc)) {
    let deep = 0, through = false;
    for (const P of l.lines) {
      const at = P.map((/** @type {number[]} */ p) => { const v = sub(p, head.centre), L = length(v), r = L > 1e-9 ? head.surface?.radius(scale(v, 1 / L)) : null; return r ? r - L : -1; });
      at.forEach((/** @type {number} */ d, /** @type {number} */ i) => { if (i > P.length * 0.12) deep = Math.max(deep, d); });
      // the body: from well below the root on, where the head's own surface isn't met any more
      if (body && !through) { const step = Math.max(1, Math.round(P.length / 14)); for (let i = Math.round(P.length * 0.25); i + step < P.length; i += step) if (P[i][1] < head.chin + 0.02 && body.hits(P[i], P[i + step]).length) { through = true; break; } }
    }
    if (deep > 0.006) inHead.push({ lock: l, deep }); if (through) inBody.push(l);
  }
  return { inHead, inBody };
}

/** Everything, a line each. eyes: the eye check's result, or null; meshes: the converted hair */
export function troubles(doc, head, { meshes, eyes = null, body = null }) {
  const out = /** @type {string[]} */ ([]), ids = (/** @type {any[]} */ l) => listed(l, 8), tris = trianglesOf(meshes), count = trianglesOf(meshes, false).length / 9;
  if (eyes && !eyes.clear) out.push(`Hair is in the eyes: ${ids(eyes.locks.map((/** @type {any} */ l) => l.curves?.[0] ?? l.id))}. The step \`eyes\` moves it out to the side${eyes.locks.some((/** @type {any} */ l) => !l.movable) ? ', except what is a mesh or a crown' : ''}.`);
  const { inHead, inBody } = runsInto(doc, head, body);
  if (inHead.length) out.push(`${many(inHead.length, 'lock runs', 'locks run')} through the head: ${ids(inHead.sort((a, b) => b.deep - a.deep).map((x) => `${x.lock.id} (${said(x.deep * 100)} cm deep)`))}. \`bend\` with \`out\` brings them outside.`);
  if (inBody.length) out.push(`${many(inBody.length, 'lock runs', 'locks run')} through the body: ${ids(inBody.map((l) => l.id))}. \`bend\` them to the front or the back, or make them shorter.`);
  const bare = bareScalp(doc, head, tris);
  if (bare.share > 0.04) out.push(`The scalp shows between the locks: ${Math.round(bare.share * 100)} % of it, most at the ${bare.where.slice(0, 2).join(' and the ') || 'top'}. The step \`scalp\` lays a cover in the color of the hair under them.`);
  if (count > FULL) out.push(`It has ${Math.round(count).toLocaleString('en-US')} triangles, more than the ${FULL.toLocaleString('en-US')} that suit a game. Take locks out, or make wide ones of several thin ones.`);
  for (const g of filled(doc)) if (g.sym && allLocks(doc).filter((l) => l.group === g.id).some((l) => l.root[0] > 0.01) && allLocks(doc).filter((l) => l.group === g.id).some((l) => l.root[0] < -0.01)) out.push(`${g.name} is mirrored and has locks on both sides, so they lie on top of each other’s mirror images. Turn \`mirror\` off, or remove one side.`);
  return out;
}
