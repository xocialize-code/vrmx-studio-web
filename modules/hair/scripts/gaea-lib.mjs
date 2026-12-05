// What the corpus scripts (gaea-picture.mjs, gaea-sculpt.mjs) share: the local Gaea's MES calls, and a provenance
// record (steps.json) that says how every file was made: each request as sent, the job, how long it took, and the
// sha256 of each file written, so an item of the corpus can be checked and made again.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { createHash } from 'node:crypto';

export const GAEA = process.env.GAEA_URL || 'http://127.0.0.1:17630';
const H = { 'MES-Version': '0.1' };

export function fail(message) { console.log(message); process.exit(1); }
process.on('uncaughtException', (e) => fail(e?.message === 'fetch failed' ? `no Gaea at ${GAEA} (start it, or set GAEA_URL)` : String(e?.message ?? e)));

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** steps.json in `dir`: read if there, else started; `add` records a request, `file` a file written. */
export function provenance(dir, about) {
  const path = join(dir, 'steps.json');
  const steps = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { ...about, gaea: GAEA, requests: [] };
  const save = () => writeFileSync(path, JSON.stringify(steps, null, 1) + '\n');
  return {
    steps,
    save,
    add(entry) { steps.requests.push({ made: new Date().toISOString(), ...entry }); save(); return steps.requests.at(-1); },
    file(entry, name, bytes) { writeFileSync(join(dir, name), bytes); (entry.files ??= []).push({ name, bytes: bytes.length, sha256: sha256(bytes) }); save(); },
  };
}

export async function upload(bytes, type) {
  const r = await fetch(`${GAEA}/mes/v0/uploads`, { method: 'POST', headers: { ...H, 'Content-Type': type }, body: bytes });
  const j = await r.json(); if (!r.ok) fail(`upload: ${JSON.stringify(j.error ?? j)}`);
  return j.upload_id;
}

/** One job, run to its end: → { job, seconds }. */
export async function run(request, inputs) {
  const t0 = Date.now();
  const r = await fetch(`${GAEA}/mes/v0/jobs`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...request, inputs }) });
  let job = await r.json();
  if (!r.ok) fail(`${request.operation} ${request.model}: ${JSON.stringify(job.error ?? job)}`);
  while (!['holding', 'purged', 'failed', 'cancelled', 'succeeded'].includes(job.state)) {
    await new Promise((s) => setTimeout(s, 1000));
    job = await (await fetch(`${GAEA}/mes/v0/jobs/${job.id}`, { headers: H })).json();
  }
  if (job.state !== 'holding' && job.state !== 'succeeded') fail(`${request.operation} ${request.model}: ${job.state} ${JSON.stringify(job.error ?? '')}`);
  return { job, seconds: (Date.now() - t0) / 1000 };
}

export const get = async (href) => new Uint8Array(await (await fetch(new URL(href, GAEA), { headers: H })).arrayBuffer());
export const outputs = (job) => job.result?.outputs ?? [];
export const nameOf = (path) => basename(path).replace(/\.[^.]+$/, '');
