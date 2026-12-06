// Hair accessories (PRD H2-14; Q4 settled: in the editor): balls, ribbon bows, hair pins, bands and a small crown,
// placed on the hair and exported as an item of their own. The editor keeps them in the document beside the hair;
// they are not hair, so conversion, the rig and the hair item leave them out. They go out as one pinned accessory item
// (VRMX-W §5.4): each a mesh under the head bone, following the head.
//
// An accessory in the document (`doc.accessories`, left out when empty):
//   { id, name, kind, pos, rot, spin, tilt, lift, size, detail, colour, mirror? }
//   pos     where it sits, head-bone space (m); rot its frame there (a unit quaternion [x, y, z, w]): z out of the
//           surface it was put on, y up along it, x across
//   spin, tilt   degrees about its own z and x after rot; lift: metres out along its z
//   size    its overall size (m); detail: one number whose meaning is the kind's (KINDS)
//   colour  '#rrggbb'; mirror: a copy reflected across the head (x = 0) as well, for pairs
//
// The shapes are made here, from a few plain surfaces; the library is ours. Plain maths, no three.js.
import { add, sub, scale, normalize, cross, dot, length } from './vec.js';

export const ACCESSORY_LIMITS = Object.freeze({ count: 64, size: [0.005, 0.3], spin: [-180, 180], tilt: [-90, 90], lift: [-0.02, 0.05], name: 80 });
// each kind's detail: what it means, its range and whether it counts
export const KINDS = Object.freeze({
  ball: Object.freeze({ label: 'Ball', detail: 'Height', range: [0.5, 1.5], step: 0.05, whole: false }),
  bow: Object.freeze({ label: 'Ribbon bow', detail: 'Tails', range: [0, 1.5], step: 0.05, whole: false }),
  pin: Object.freeze({ label: 'Hair pin', detail: 'Pins', range: [1, 3], step: 1, whole: true }),
  band: Object.freeze({ label: 'Band', detail: 'Gathers', range: [0, 0.6], step: 0.05, whole: false }),
  crown: Object.freeze({ label: 'Crown', detail: 'Points', range: [3, 9], step: 1, whole: true }),
});

/** The built-in library: our own shapes, sizes and colours. */
export const LIBRARY = Object.freeze([
  { id: 'ball-small', name: 'Small ball', kind: 'ball', size: 0.022, detail: 1, colour: '#d94a5a' },
  { id: 'ball-bun', name: 'Bun ball', kind: 'ball', size: 0.045, detail: 0.9, colour: '#f3d36b' },
  { id: 'bow-small', name: 'Small bow', kind: 'bow', size: 0.045, detail: 0.4, colour: '#f2a6bf' },
  { id: 'bow-ribbon', name: 'Ribbon bow', kind: 'bow', size: 0.075, detail: 0.8, colour: '#c8324b' },
  { id: 'bow-big', name: 'Big ribbon', kind: 'bow', size: 0.12, detail: 1.1, colour: '#2f2f38' },
  { id: 'pin-bar', name: 'Hair pin', kind: 'pin', size: 0.05, detail: 1, colour: '#c9ccd4' },
  { id: 'pin-cross', name: 'Crossed pins', kind: 'pin', size: 0.045, detail: 2, colour: '#e3bf55' },
  { id: 'pin-three', name: 'Three pins', kind: 'pin', size: 0.04, detail: 3, colour: '#e86d8a' },
  { id: 'band-tie', name: 'Hair tie', kind: 'band', size: 0.026, detail: 0, colour: '#262626' },
  { id: 'band-scrunchie', name: 'Scrunchie', kind: 'band', size: 0.046, detail: 0.45, colour: '#8fb8de' },
  { id: 'crown-small', name: 'Small crown', kind: 'crown', size: 0.06, detail: 5, colour: '#e8c45a' },
].map((x) => Object.freeze(x)));

export const getAccessory = (doc, id) => (doc.accessories || []).find((a) => a.id === id) || null;

// ---- frames --------------------------------------------------------------------------------------------------

/** The quaternion of a frame whose axes are x, y, z (unit, square to each other). */
export function quatOfBasis(x, y, z) {
  const m00 = x[0], m11 = y[1], m22 = z[2], tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  const n = Math.hypot(...q);
  return q.map((v) => v / n);
}
export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qrot = (q, v) => {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
};
const axisQuat = (axis, deg) => { const h = (deg * Math.PI) / 360, s = Math.sin(h); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(h)]; };

/** The frame for a surface whose outward normal is `n`: z along it, y as near head-up as it can be. → quaternion */
export function frameOnSurface(n) {
  const z = normalize(n);
  let x = cross([0, 1, 0], z);
  if (length(x) < 1e-4) x = cross(z, [0, 0, 1]); // on top of the head: x across, y to the front
  x = normalize(x);
  return quatOfBasis(x, cross(z, x), z);
}

/** An accessory's whole turn: its frame, then spin about its z and tilt about its x. */
export const turnOf = (a) => qmul(qmul(a.rot, axisQuat([0, 0, 1], a.spin || 0)), axisQuat([1, 0, 0], a.tilt || 0));

// ---- surfaces ------------------------------------------------------------------------------------------------
// a mesh being built: positions, normals and triangles, in the accessory's own frame
function builder() {
  const pos = [], nrm = [], idx = [];
  return {
    pos, nrm, idx,
    /** A grid of rows × cols vertices, `at(i, j)` → [p, n]; wraps across (cols) when `wrap`, along (rows) when `loop`. */
    grid(rows, cols, at, { wrap = false, loop = false } = {}) {
      const b = pos.length / 3;
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const [p, n] = at(i, j); pos.push(...p); nrm.push(...n); }
      const R = loop ? rows : rows - 1, C = wrap ? cols : cols - 1;
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
        const a = b + i * cols + j, c = b + ((i + 1) % rows) * cols + j, d = b + i * cols + ((j + 1) % cols), e = b + ((i + 1) % rows) * cols + ((j + 1) % cols);
        idx.push(a, c, d, d, c, e);
      }
    },
  };
}
// an ellipsoid of half-sizes r at c
function ellipsoid(m, c, r, seg = 18, rings = 12) {
  m.grid(rings + 1, seg, (i, j) => {
    const th = (Math.PI * i) / rings, ph = (2 * Math.PI * j) / seg;
    const u = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
    return [[c[0] + r[0] * u[0], c[1] + r[1] * u[1], c[2] + r[2] * u[2]], normalize([u[0] / r[0], u[1] / r[1], u[2] / r[2]])];
  }, { wrap: true });
}
// a tube along `pts` (closed when `loop`), its cross-section an ellipse of half-sizes a(t) along `up`'s part square to
// the line and b(t) across; t from 0 to 1
function tube(m, pts, up, a, b, { loop = false, side = 10 } = {}) {
  const n = pts.length;
  const tan = pts.map((p, i) => normalize(sub(pts[loop ? (i + 1) % n : Math.min(n - 1, i + 1)], pts[loop ? (i - 1 + n) % n : Math.max(0, i - 1)])));
  m.grid(n, side, (i, j) => {
    const T = tan[i], t = loop ? i / n : i / (n - 1), u = typeof up === 'function' ? up(t) : up;
    const N = normalize(sub(u, scale(T, dot(u, T)))), B = cross(T, N), ph = (2 * Math.PI * j) / side;
    const ca = Math.cos(ph) * a(t), cb = Math.sin(ph) * b(t);
    return [add(pts[i], add(scale(N, ca), scale(B, cb))), normalize(add(scale(N, Math.cos(ph) / Math.max(a(t), 1e-6)), scale(B, Math.sin(ph) / Math.max(b(t), 1e-6))))];
  }, { wrap: true, loop });
}
// a flat band along `pts`: half-width w(t) along `across` (the band's face square to it and the line)
function band(m, pts, across, w, { loop = false } = {}) {
  const n = pts.length;
  m.grid(n, 2, (i, j) => {
    const t = loop ? i / n : i / (n - 1), T = normalize(sub(pts[loop ? (i + 1) % n : Math.min(n - 1, i + 1)], pts[loop ? (i - 1 + n) % n : Math.max(0, i - 1)]));
    const A = typeof across === 'function' ? across(t) : across;
    return [add(pts[i], scale(A, (j ? 1 : -1) * w(t))), normalize(cross(T, A))];
  }, { loop });
}
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));

// ---- the kinds, in the accessory's frame: z out of the surface, sitting on it at z = 0 ------------------------
const SHAPES = {
  ball(m, s, d) { const r = s / 2; ellipsoid(m, [0, 0, r * d], [r, r, r * d]); },
  bow(m, s, d) {
    const L = s / 2, w = s * 0.26, dep = s * 0.1;
    for (const side of [-1, 1]) {
      // a loop: out along x and back, front and behind, pinched at the knot
      const pts = range(28, (i) => { const t = i / 28, c = (1 - Math.cos(2 * Math.PI * t)) / 2; return [side * L * c, 0, dep * (1 + Math.sin(2 * Math.PI * t))]; });
      band(m, pts, [0, 1, 0], (t) => w * (0.32 + 0.68 * ((1 - Math.cos(2 * Math.PI * t)) / 2)), { loop: true });
      if (d > 0) { // a tail: down and out, a little wider at its end
        const T = s * 0.55 * d, tail = range(12, (i) => { const t = i / 11; return [side * (w * 0.15 + L * 0.45 * t), -T * t, dep * (1.1 - 0.4 * t)]; });
        band(m, tail, [1, 0, 0], (t) => w * (0.42 + 0.18 * t));
      }
    }
    ellipsoid(m, [0, 0, dep * 1.1], [w * 0.36, w * 0.48, dep * 0.95], 14, 10); // the knot
  },
  pin(m, s, d) {
    const n = Math.round(d), half = s / 2, w = s * 0.07, th = Math.max(0.0012, s * 0.035);
    for (let k = 0; k < n; k++) {
      const ang = n === 1 ? 0 : ((k / (n - 1)) - 0.5) * (n === 2 ? 50 : 60) * (Math.PI / 180);
      const dir = [Math.cos(ang), Math.sin(ang), 0];
      // a flat bar bowed a little to the head, lying on it
      const pts = range(16, (i) => { const t = i / 15 - 0.5; return add(scale(dir, t * 2 * half), [0, 0, th + k * th * 0.9 + s * 0.06 * (0.25 - t * t)]); });
      tube(m, pts, [0, 0, 1], () => th, (t) => w * (t < 0.08 || t > 0.92 ? 0.7 : 1), { side: 8 });
    }
  },
  band(m, s, d) {
    const R = s / 2 - s * 0.12, r = s * 0.12 * (1 + d * 0.6);
    const pts = range(48, (i) => { const a = (2 * Math.PI * i) / 48; return [R * Math.cos(a), R * Math.sin(a), r]; });
    const puff = (t) => r * (1 + d * 0.45 * Math.sin(2 * Math.PI * 8 * t));
    tube(m, pts, (t) => [Math.cos(2 * Math.PI * t), Math.sin(2 * Math.PI * t), 0], puff, puff, { loop: true, side: 12 });
  },
  crown(m, s, d) {
    const n = Math.round(d), R = s / 2, h = s * 0.42, arc = (200 * Math.PI) / 180, cols = n * 8 + 1;
    // a band round the front of a circle, its top edge rising to n points; standing out of the surface (z up)
    const ring = (i) => { const a = -arc / 2 + (arc * i) / (cols - 1); return [Math.sin(a) * R, Math.cos(a) * R - R * 0.6, a]; };
    m.grid(cols, 2, (i, j) => {
      const [x, y, a] = ring(i), f = ((i / (cols - 1)) * n) % 1, top = h * (0.38 + 0.62 * (1 - Math.abs(2 * f - 1)) ** 1.4);
      return [[x, y, j ? top : 0], [Math.sin(a), Math.cos(a), 0]];
    });
    for (let k = 0; k < n; k++) { const [x, y] = ring(Math.round(((k + 0.5) / n) * (cols - 1))); ellipsoid(m, [x, y, h + s * 0.03], [s * 0.035, s * 0.035, s * 0.035], 10, 7); }
  },
};

/** An accessory's mesh in its own frame (m). → { pos, nrm, idx } (flat arrays) */
export function accessoryShape(a) {
  const m = builder();
  SHAPES[a.kind](m, a.size, a.detail);
  return { pos: m.pos, nrm: m.nrm, idx: m.idx };
}

/**
 * Every accessory's mesh in head-bone space, mirrored copies included. → [{ id, name, colour, pos, nrm, idx, mirror, centre, lock }]
 * (centre: where it sits; lock: the lock it follows, from `place`, or null)
 * (a mirrored copy reflected across x = 0, its triangles turned so they still face out)
 */
export function accessoryMeshes(doc, { place = null, copy = null, only = null } = {}) {
  const out = [];
  for (const a of doc.accessories || []) {
    if (only && !only(a)) continue;
    // `place`: where it is now (accessoryFollow.js placeOf, for one that follows a lock); without it, where it was put
    const pl = place ? place(a) : a, s = accessoryShape(a);
    const { pos, nrm } = placed(a, s, pl.pos, pl.rot);
    out.push({ id: a.id, name: a.name, colour: a.colour, pos, nrm, idx: s.idx, mirror: false, centre: pl.pos, lock: pl.lock || null, flip: !!pl.flip });
    if (a.mirror) {
      // `copy`: where the copy is now when it follows a lock of its own (copyPlaceOf, as a mirror image); without it,
      // the accessory's mirror image
      const cp = copy ? copy(a) : null, fx = (arr) => arr.map((v, i) => (i % 3 === 0 ? -v : v)), idx = [];
      for (let i = 0; i < s.idx.length; i += 3) idx.push(s.idx[i], s.idx[i + 2], s.idx[i + 1]);
      const m = cp ? placed(a, s, [-cp.pos[0], cp.pos[1], cp.pos[2]], [cp.rot[0], -cp.rot[1], -cp.rot[2], cp.rot[3]]) : { pos, nrm };
      out.push({
        id: a.id, name: `${a.name} mirror`, colour: a.colour, pos: fx(m.pos), nrm: fx(m.nrm), idx, mirror: true,
        centre: cp ? cp.pos : [-pl.pos[0], pl.pos[1], pl.pos[2]], lock: cp ? cp.lock : pl.lock || null, flip: cp ? !!cp.flip : !!pl.flip, own: !!cp,
      });
    }
  }
  return out;
}
// an accessory's shape `s` put at `pos`, turned `rot` (then its spin, tilt and lift): → { pos, nrm } (flat lists)
function placed(a, s, at0, rot) {
  const q = turnOf({ ...a, rot }), at = add(at0, qrot(q, [0, 0, a.lift || 0]));
  const pos = [], nrm = [];
  for (let i = 0; i < s.pos.length; i += 3) {
    pos.push(...add(at, qrot(q, [s.pos[i], s.pos[i + 1], s.pos[i + 2]])));
    nrm.push(...qrot(q, [s.nrm[i], s.nrm[i + 1], s.nrm[i + 2]]));
  }
  return { pos, nrm };
}

// ---- in the document -----------------------------------------------------------------------------------------

/** A new accessory from a library entry, at `pos` on a surface facing `normal` (head-bone space). Not yet added. */
export function accessoryFrom(entry, pos, normal, id) {
  return { id, name: entry.name, kind: entry.kind, pos: pos.slice(), rot: frameOnSurface(normal), spin: 0, tilt: 0, lift: 0, size: entry.size, detail: entry.detail, colour: entry.colour };
}

/** An accessory's settings made to fit their ranges (the panel's live calls). */
export function clampAccessory(a) {
  const L = ACCESSORY_LIMITS, k = KINDS[a.kind], c = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  a.size = c(a.size, L.size); a.spin = c(a.spin || 0, L.spin); a.tilt = c(a.tilt || 0, L.tilt); a.lift = c(a.lift || 0, L.lift);
  a.detail = c(k.whole ? Math.round(a.detail) : a.detail, k.range);
  return a;
}

/** Problems with a document's accessories (validateDocument): [[path, message]…]. */
export function accessoryProblems(doc, far = 2) {
  const out = [], err = (p, m) => out.push([p, m]);
  if (doc.accessories === undefined) return out;
  if (!Array.isArray(doc.accessories)) return [['accessories', 'is not a list']];
  const L = ACCESSORY_LIMITS, num = (v) => typeof v === 'number' && Number.isFinite(v), within = (v, [lo, hi]) => num(v) && v >= lo && v <= hi;
  if (doc.accessories.length > L.count) err('accessories', `more than ${L.count}`);
  const ids = new Set();
  doc.accessories.forEach((a, i) => {
    const p = `accessories[${i}]`;
    if (!a || typeof a !== 'object' || typeof a.id !== 'string' || !a.id) return err(p, 'bad id');
    if (ids.has(a.id)) err(p, 'id used twice'); ids.add(a.id);
    if (typeof a.name !== 'string' || a.name.length > L.name) err(`${p}.name`, 'bad name');
    const k = KINDS[a.kind];
    if (!k) return err(`${p}.kind`, `is not one of ${Object.keys(KINDS).join(', ')}`);
    if (!Array.isArray(a.pos) || a.pos.length !== 3 || !a.pos.every((v) => num(v) && Math.abs(v) <= far)) err(`${p}.pos`, `is not a point within ${far} m`);
    if (!Array.isArray(a.rot) || a.rot.length !== 4 || !a.rot.every(num) || Math.abs(Math.hypot(...a.rot) - 1) > 1e-3) err(`${p}.rot`, 'is not a unit quaternion');
    for (const f of ['spin', 'tilt', 'lift', 'size']) if (!within(a[f], L[f])) err(`${p}.${f}`, `is not ${L[f][0]}–${L[f][1]}`);
    if (!within(a.detail, k.range) || (k.whole && !Number.isInteger(a.detail))) err(`${p}.detail`, `is not ${k.range[0]}–${k.range[1]}`);
    if (typeof a.colour !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(a.colour)) err(`${p}.colour`, 'is not #rrggbb');
    if (a.mirror !== undefined && typeof a.mirror !== 'boolean') err(`${p}.mirror`, 'is not true or false');
    for (const pr of followProblems(a.on, `${p}.on`, far)) out.push(pr);
  });
  return out;
}

/** Problems with an accessory's `on`, the lock it follows (accessoryFollow.js): [[path, message]…]. */
export function followProblems(on, path, far = 2) {
  if (on === undefined) return [];
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!on || typeof on !== 'object' || typeof on.ref !== 'string' || !on.ref) return [[path, 'is not a lock to follow']];
  const out = [];
  if (!num(on.at) || on.at < 0 || on.at > 1) out.push([`${path}.at`, 'is not 0–1']);
  if (!Array.isArray(on.p) || on.p.length !== 3 || !on.p.every((v) => num(v) && Math.abs(v) <= far)) out.push([`${path}.p`, `is not a point within ${far} m`]);
  if (!Array.isArray(on.q) || on.q.length !== 4 || !on.q.every(num) || Math.abs(Math.hypot(...on.q) - 1) > 1e-3) out.push([`${path}.q`, 'is not a unit quaternion']);
  if (on.flip !== undefined && on.flip !== true) out.push([`${path}.flip`, 'is not true (or left out)']);
  if (on.pair !== undefined) {
    const pr = on.pair;
    if (!pr || typeof pr !== 'object' || pr.pair !== undefined) out.push([`${path}.pair`, 'is not a copy\'s lock']);
    else {
      out.push(...followProblems({ ...pr, pos: undefined, rot: undefined }, `${path}.pair`, far));
      if (!Array.isArray(pr.pos) || pr.pos.length !== 3 || !pr.pos.every((v) => num(v) && Math.abs(v) <= far)) out.push([`${path}.pair.pos`, `is not a point within ${far} m`]);
      if (!Array.isArray(pr.rot) || pr.rot.length !== 4 || !pr.rot.every(num) || Math.abs(Math.hypot(...pr.rot) - 1) > 1e-3) out.push([`${path}.pair.rot`, 'is not a unit quaternion']);
    }
  }
  if (on.run !== undefined && !(Array.isArray(on.run) && on.run.length === 3 && typeof on.run[0] === 'string' && typeof on.run[1] === 'string' && Number.isInteger(on.run[2]) && on.run[2] >= 2)) out.push([`${path}.run`, 'is not [first anchor, last anchor, count]']);
  return out;
}

// ---- the accessory item (VRMX-W §5.4: a pinned item under the head bone) ---------------------------------------

export const ACCESSORY_TYPE = 'x-xocialize.hairAccessory'; // a vendor type (VRMX-W §6, W15): slot accessory, pinned to the head
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgbOf = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

/**
 * The accessories as a GLB: the head node at the root, placed where the body's head bone is (`headTranslation`,
 * `headRotation`, as hair-locks' headOf gives them), and each accessory a mesh node under it, its vertices in the head
 * bone's own space as the document keeps them (the head node's transform places them on the body). → GLB bytes with
 * `humanBones` ({ head: 0 })
 */
export function writeAccessoryGlb(meshes, { BinWriter, buildGlb }, { headBoneName = 'Head', headTranslation = [0, 0, 0], headRotation = [0, 0, 0, 1], generator = 'vrmxa-hair-editor' } = {}) {
  if (!meshes.length) throw new RangeError('there are no accessories to export');
  const json = { asset: { generator, version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: headBoneName, translation: [...headTranslation], rotation: [...headRotation], children: [] }], meshes: [], materials: [], extensionsUsed: ['VRMC_materials_mtoon'] };
  const w = new BinWriter(json), mats = new Map();
  for (const m of meshes) {
    if (!mats.has(m.colour)) {
      const c = rgbOf(m.colour);
      json.materials.push({ name: `Accessory ${m.colour}`, doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [...c, 1], metallicFactor: 0, roughnessFactor: 0.8 },
        extensions: { VRMC_materials_mtoon: { specVersion: '1.0', shadeColorFactor: c.map((v) => v * 0.55), shadingToonyFactor: 0.9, shadingShiftFactor: -0.05 } } });
      mats.set(m.colour, json.materials.length - 1);
    }
    const V = m.pos.length / 3;
    const POSITION = w.accessor(new Float32Array(m.pos), 5126, 'VEC3', { target: 34962, minmax: true });
    const NORMAL = w.accessor(new Float32Array(m.nrm), 5126, 'VEC3', { target: 34962 });
    const indices = V > 65535 ? w.accessor(new Uint32Array(m.idx), 5125, 'SCALAR', { target: 34963 }) : w.accessor(new Uint16Array(m.idx), 5123, 'SCALAR', { target: 34963 });
    json.meshes.push({ name: m.name, primitives: [{ attributes: { POSITION, NORMAL }, indices, material: mats.get(m.colour), mode: 4 }] });
    json.nodes[0].children.push(json.nodes.length);
    json.nodes.push({ name: m.name, mesh: json.meshes.length - 1 });
  }
  const bin = w.bytes();
  json.buffers = [{ byteLength: bin.length }];
  const out = buildGlb(json, bin);
  Object.defineProperty(out, 'humanBones', { value: { head: 0 }, enumerable: false });
  return out;
}
