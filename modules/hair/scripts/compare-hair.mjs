// What generated hairs are made of, and how far apart they are (gap plan A1b/A6): for each .glb its cards, chains and
// extent about the head bone, then for each pair how far one surface is from the other (both ways, mean and 90th
// percentile) and how much of the space they fill is shared (1 cm voxels). Use it to see how much a hair drifts with
// the seed, or between two pictures of the same character.
//
//   node scripts/compare-hair.mjs A.glb B.glb [C.glb ...] [--pairs a:b,c:d] [--json]
//
// Without --pairs every pair is compared. Positions are in the hair's own space at rest, about its head bone.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import * as THREE from 'three';
import { parseGlb, readAccessor } from '../../../../vrmx-core/src/glb.js';
import { loadAtRest } from './fit-report-lib.mjs';

const args = process.argv.slice(2);
const files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--pairs');
const pairArg = args.includes('--pairs') ? args[args.indexOf('--pairs') + 1] : null;
const asJson = args.includes('--json');

// a seeded random, so the samples (and the numbers) are the same every run
function rand(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

function measure(path) {
  const bytes = new Uint8Array(readFileSync(path));
  const { json } = parseGlb(bytes);
  const hair = loadAtRest(bytes);
  const H = hair.head ? new THREE.Vector3().setFromMatrixPosition(hair.head) : new THREE.Vector3();
  const tris = [];
  let verts = 0, cards = 0;
  for (const g of hair.geometries) {
    const p = g.attributes.position.array, idx = g.index ? g.index.array : Uint32Array.from({ length: p.length / 3 }, (_, i) => i);
    const n = p.length / 3, base = verts; verts += n;
    // cards: connected pieces of the mesh, by shared vertices and by shared positions
    const parent = Int32Array.from({ length: n }, (_, i) => i);
    const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };
    const at = new Map();
    for (let i = 0; i < n; i++) { const k = `${p[i * 3].toFixed(5)},${p[i * 3 + 1].toFixed(5)},${p[i * 3 + 2].toFixed(5)}`; if (at.has(k)) join(i, at.get(k)); else at.set(k, i); }
    for (let t = 0; t < idx.length; t += 3) { join(idx[t], idx[t + 1]); join(idx[t], idx[t + 2]); }
    const roots = new Set(); for (let i = 0; i < n; i++) roots.add(find(i)); cards += roots.size;
    for (let t = 0; t < idx.length; t += 3) {
      const v = [0, 1, 2].map((k) => new THREE.Vector3(p[idx[t + k] * 3], p[idx[t + k] * 3 + 1], p[idx[t + k] * 3 + 2]).sub(H));
      tris.push(v);
    }
    void base;
  }
  // area-weighted samples over the surface
  const areas = tris.map(([a, b, c]) => new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).length() / 2);
  const total = areas.reduce((s, x) => s + x, 0), cum = []; let acc = 0; for (const a of areas) cum.push(acc += a / total);
  const r = rand(7), N = 6000, samples = new Float32Array(N * 3);
  for (let s = 0; s < N; s++) {
    let lo = 0, hi = cum.length - 1; const u = r(); while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < u) lo = m + 1; else hi = m; }
    let a = r(), b = r(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const [A, B, C] = tris[lo];
    samples[s * 3] = A.x + a * (B.x - A.x) + b * (C.x - A.x); samples[s * 3 + 1] = A.y + a * (B.y - A.y) + b * (C.y - A.y); samples[s * 3 + 2] = A.z + a * (B.z - A.z) + b * (C.z - A.z);
  }
  const box = new THREE.Box3(); for (const t of tris) for (const v of t) box.expandByPoint(v);
  const sb = json.extensions?.VRMC_springBone;
  return {
    name: basename(path, '.glb'), path,
    vertices: verts, triangles: tris.length, cards,
    chains: sb?.springs?.length ?? 0, chainJoints: sb?.springs?.reduce((s, x) => s + x.joints.length, 0) ?? 0,
    colliders: sb?.colliders?.length ?? 0,
    area: total, // m²
    min: box.min.toArray(), max: box.max.toArray(), // about the head bone, m
    samples,
  };
}

// nearest-point distances from each sample of a to b (all pairs: 6000 × 6000 is quick enough)
function distances(a, b) {
  const out = new Float32Array(a.length / 3);
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i], y = a[i + 1], z = a[i + 2];
    let best = Infinity;
    for (let j = 0; j < b.length; j += 3) { const dx = x - b[j], dy = y - b[j + 1], dz = z - b[j + 2], d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; }
    out[i / 3] = Math.sqrt(best);
  }
  return out;
}
const stat = (d) => { const s = Array.from(d).sort((x, y) => x - y); return { mean: s.reduce((a, x) => a + x, 0) / s.length, p90: s[Math.floor(s.length * 0.9)] }; };
function voxels(p, cell = 0.01) { const v = new Set(); for (let i = 0; i < p.length; i += 3) v.add(`${Math.floor(p[i] / cell)},${Math.floor(p[i + 1] / cell)},${Math.floor(p[i + 2] / cell)}`); return v; }
function compare(A, B) {
  const ab = stat(distances(A.samples, B.samples)), ba = stat(distances(B.samples, A.samples));
  const va = voxels(A.samples), vb = voxels(B.samples); let both = 0; for (const k of va) if (vb.has(k)) both++;
  return { a: A.name, b: B.name, aToB: ab, bToA: ba, mean: (ab.mean + ba.mean) / 2, shared: both / (va.size + vb.size - both) };
}

const hairs = files.map(measure);
const byName = Object.fromEntries(hairs.map((h) => [h.name, h]));
const pairs = pairArg ? pairArg.split(',').map((p) => p.split(':').map((n) => byName[n] ?? byName[basename(n, '.glb')]))
  : hairs.flatMap((a, i) => hairs.slice(i + 1).map((b) => [a, b]));
const results = pairs.filter(([a, b]) => a && b).map(([a, b]) => compare(a, b));

if (asJson) console.log(JSON.stringify({ hairs: hairs.map(({ samples, ...h }) => h), pairs: results }, null, 1));
else {
  const mm = (v) => String(Math.round(v * 1000)).padStart(5);
  console.log('hair'.padEnd(18), 'cards chains joints colliders  area cm²   x from  to   y from  to   z from  to (mm about the head bone)');
  for (const h of hairs) console.log(h.name.padEnd(18), String(h.cards).padStart(5), String(h.chains).padStart(6), String(h.chainJoints).padStart(6), String(h.colliders).padStart(9), String(Math.round(h.area * 1e4)).padStart(9), ' ', mm(h.min[0]), mm(h.max[0]), ' ', mm(h.min[1]), mm(h.max[1]), ' ', mm(h.min[2]), mm(h.max[2]));
  if (results.length) {
    console.log('\npair'.padEnd(36), 'mean apart  a→b mean / p90   b→a mean / p90   shared space');
    for (const r of results) console.log(`${r.a} : ${r.b}`.padEnd(35), mm(r.mean), '     ', mm(r.aToB.mean), '/', mm(r.aToB.p90), '   ', mm(r.bToA.mean), '/', mm(r.bToA.p90), '   ', `${Math.round(r.shared * 100)} %`.padStart(6));
  }
}
