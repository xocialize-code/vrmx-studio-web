// The cards of a generated hair (gap plan B15): pick them, delete them, shorten them. A card is one connected piece of
// the mesh (fitAround.js cardsOf): in a HairDeck hair, a strand of rings of four vertices from root to tip, skinned to the
// head and one spring chain. Run 1 had strays across the face that the brushes could only move.
//
// Ours. Card numbers come from the file's own mesh, once, so they stay put through the brushes, Fit to head and deletes.
// A card's rings are its vertices by texture row (v): HairDeck lays each card down one column of the texture, a ring per
// row. Which end is the root comes from the skin (a chain's joints hang root first, so the root's ring is carried by
// joints nearer the top of the tree), else from v (high v at the root, as HairDeck lays them). Plain maths, no three.js.
import { cardsOf } from './fitAround.js';

/**
 * A mesh's cards. points: flat positions; index: triangle indices or null; uv: flat texture coordinates or null; rank:
 * per vertex, how deep in the skeleton the joints that carry it are (weighted), or null.
 * → { card: Int32Array (per vertex), count, rings: per card [[vertex…]…] root first, or null where the card's rows
 * can't be read }. A triangle's card is its first corner's: the same in any index made from the file's by deleting.
 */
export function cardTable(points, index, uv = null, rank = null) {
  const card = cardsOf(points, index);
  const n = points.length / 3;
  let count = 0;
  for (let i = 0; i < n; i++) if (card[i] + 1 > count) count = card[i] + 1;
  const rings = Array.from({ length: count }, () => null);
  if (uv) {
    const rows = Array.from({ length: count }, () => new Map());
    for (let i = 0; i < n; i++) {
      const key = Math.round(uv[i * 2 + 1] * 1e4);
      const m = rows[card[i]];
      if (!m.has(key)) m.set(key, []);
      m.get(key).push(i);
    }
    rows.forEach((m, c) => {
      if (m.size < 2) return;
      const keys = [...m.keys()].sort((a, b) => b - a); // high v first
      const list = keys.map((k) => m.get(k));
      if (list.some((r) => r.length < 2)) return; // not a strand of rings
      let rootFirst = true;
      if (rank) {
        const mean = (r) => r.reduce((s, i) => s + rank[i], 0) / r.length;
        const a = mean(list[0]), b = mean(list.at(-1));
        if (Math.abs(a - b) > 1e-6) rootFirst = a < b;
      }
      rings[c] = rootFirst ? list : list.reverse();
    });
  }
  return { card, count, rings };
}

/**
 * The index without the triangles of `cards` (a Set of card numbers), of the same type. Triangles are told apart by
 * their first corner's card. → a new index, or null if nothing would be left.
 */
export function withoutCards(index, table, cards) {
  const keep = [];
  for (let t = 0; t < index.length / 3; t++) if (!cards.has(table.card[index[t * 3]])) keep.push(index[t * 3], index[t * 3 + 1], index[t * 3 + 2]);
  if (!keep.length) return null;
  const out = new index.constructor(keep.length);
  out.set(keep);
  return out;
}

/**
 * The index without the walls inside the cards, of the same type; the same index if there are none. HairDeck builds a
 * card as a closed tube with a wall across the inside at every ring: a fifth of its triangles, never seen. A wall is a
 * triangle with all its corners on one ring, neither the card's first nor its last (those are its ends). They go only
 * from a card that is closed without them (every edge between exactly two triangles) and when they reach across from side
 * to side, so a sculpt, a card that is open anywhere and a loose flap keep all they have. The vertices stay: the sides
 * use them.
 */
export function withoutInnerWalls(index, table) {
  const n = table.card.length, ring = new Int32Array(n).fill(-1);
  for (const rings of table.rings) rings?.forEach((r, k) => { for (const v of r) ring[v] = k; });
  const wall = new Uint8Array(index.length / 3), sides = new Map(), across = new Map(); // edge → how many triangles
  let walls = 0;
  for (let t = 0; t < wall.length; t++) {
    const v = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]], k = ring[v[0]];
    if (k > 0 && k < table.rings[table.card[v[0]]].length - 1 && ring[v[1]] === k && ring[v[2]] === k) { wall[t] = 1; walls++; }
    const to = wall[t] ? across : sides;
    for (let q = 0; q < 3; q++) { const a = v[q], b = v[(q + 1) % 3], e = Math.min(a, b) * n + Math.max(a, b); to.set(e, (to.get(e) || 0) + 1); }
  }
  if (!walls) return index;
  const open = new Set();
  for (const [e, faces] of sides) if (faces !== 2) open.add(table.card[e % n]);
  for (const [e, faces] of across) if (faces === 1 && !sides.has(e)) open.add(table.card[e % n]);
  const keep = [];
  for (let t = 0; t < wall.length; t++) if (!wall[t] || open.has(table.card[index[t * 3]])) keep.push(index[t * 3], index[t * 3 + 1], index[t * 3 + 2]);
  return keep.length === index.length ? index : index.constructor.from(keep);
}

/** The cards still drawn by `index`: → Set of card numbers. */
export function cardsDrawn(index, table) {
  const s = new Set();
  for (let t = 0; t < index.length / 3; t++) s.add(table.card[index[t * 3]]);
  return s;
}

/** The triangles of `cards` from `index`: → an index (Uint32Array) of just those. */
export function trianglesOf(index, table, cards) {
  const out = [];
  for (let t = 0; t < index.length / 3; t++) if (cards.has(table.card[index[t * 3]])) out.push(index[t * 3], index[t * 3 + 1], index[t * 3 + 2]);
  return Uint32Array.from(out);
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// rotate v by the shortest turn that takes unit a to unit b (Rodrigues)
function turn(v, a, b) {
  const k = cross(a, b), s = len(k), c = dot(a, b);
  if (s < 1e-9) return v;
  const u = [k[0] / s, k[1] / s, k[2] / s];
  const ux = cross(u, v), ud = dot(u, v);
  return [0, 1, 2].map((i) => v[i] * c + ux[i] * s + u[i] * ud * (1 - c));
}

/** A card's length along its rings' centres (metres), or 0 if its rings can't be read. */
export function cardLength(points, table, c) {
  const rings = table.rings[c];
  if (!rings) return 0;
  const cen = rings.map((r) => centreOf(points, r));
  let L = 0;
  for (let k = 1; k < cen.length; k++) L += len(sub(cen[k], cen[k - 1]));
  return L;
}

function centreOf(points, ring) {
  const m = [0, 0, 0];
  for (const i of ring) for (let d = 0; d < 3; d++) m[d] += points[i * 3 + d] / ring.length;
  return m;
}

/**
 * Shorten `cards` to `keep` (0–1) of their length: each ring slides up the card's own path to `keep` of the way it was
 * along it, turned with the path, so the root stays, the card follows the line it had, and its tip keeps its taper.
 * → { points: Float32Array (a copy, changed), shortened: how many cards, skipped: cards whose rings can't be read }
 */
export function shortenCards(points, table, cards, keep) {
  const out = Float32Array.from(points);
  const f = Math.max(0.05, Math.min(1, keep));
  let shortened = 0, skipped = 0;
  for (const c of cards) {
    const rings = table.rings[c];
    if (!rings || rings.length < 2) { skipped++; continue; }
    const cen = rings.map((r) => centreOf(points, r));
    const s = [0];
    for (let k = 1; k < cen.length; k++) s.push(s[k - 1] + len(sub(cen[k], cen[k - 1])));
    if (s.at(-1) < 1e-6) { skipped++; continue; }
    const tan = (k) => norm(sub(cen[Math.min(k + 1, cen.length - 1)], cen[Math.max(k - 1, 0)]));
    const at = (x) => { // the point and direction `x` along the centre line
      let k = 0;
      while (k < s.length - 2 && s[k + 1] < x) k++;
      const t = s[k + 1] > s[k] ? (x - s[k]) / (s[k + 1] - s[k]) : 0;
      const p = [0, 1, 2].map((d) => cen[k][d] + (cen[k + 1][d] - cen[k][d]) * t);
      const a = tan(k), b = tan(k + 1);
      return { p, d: norm([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t)) };
    };
    rings.forEach((ring, k) => {
      if (k === 0) return; // the root stays
      const { p, d } = at(s[k] * f);
      const from = tan(k);
      for (const i of ring) {
        const off = turn(sub([points[i * 3], points[i * 3 + 1], points[i * 3 + 2]], cen[k]), from, d);
        for (let q = 0; q < 3; q++) out[i * 3 + q] = p[q] + off[q];
      }
    });
    shortened++;
  }
  return { points: out, shortened, skipped };
}
