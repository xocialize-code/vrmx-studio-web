// The hair-only reference through Gaea (PRD H2-1, scripts/gaea.js), against a stand-in Gaea: what is sent, how the job is
// followed, cancelled and refused, and how the wig sheet's white background is cleared.
import { describe, it, expect } from 'vitest';
import { gaeaClient, hairOnlyPicture, clearBackground, WIG_INSTRUCTION, WIG_SIZE, GaeaError } from '../scripts/gaea.js';

const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
const out = new Uint8Array([9, 9, 9]);
const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, arrayBuffer: async () => body.buffer });

/** A stand-in Gaea: answers like 1.15.0 for an allowed page. `polls` states before the job ends. */
function fakeGaea({ models = ['klein-4b'], polls = 2, end = 'holding', limits = { max_upload_bytes: 1000 }, refuse = null } = {}) {
  const calls = [];
  let left = polls;
  const f = async (url, init = {}) => {
    const u = new URL(url), m = init.method || 'GET';
    calls.push({ path: u.pathname, method: m, headers: init.headers, body: init.body, mode: init.mode });
    if (refuse === 'down') throw new TypeError('Failed to fetch');
    if (refuse === 'origin') { if (init.mode === 'no-cors') return reply(0, {}); throw new TypeError('Failed to fetch'); }
    if (u.pathname === '/mes/v0/operations') return reply(200, { operations: models ? [{ operation: 'image.edit', models: models.map((id) => ({ id })) }] : [] });
    if (u.pathname === '/mes/v0/engine') return reply(200, { limits });
    if (u.pathname === '/mes/v0/uploads') return reply(201, { upload_id: 'up_1' });
    if (u.pathname === '/mes/v0/jobs' && m === 'POST') return reply(202, { id: 'job_1', state: 'queued' });
    if (u.pathname === '/mes/v0/jobs/job_1' && m === 'DELETE') return reply(200, { id: 'job_1', state: 'cancelled' });
    if (u.pathname === '/mes/v0/jobs/job_1') return reply(200, left-- > 0 ? { id: 'job_1', state: 'running' } : { id: 'job_1', state: end, error: end === 'failed' ? { message: 'out of memory' } : undefined, result: { outputs: [{ name: 'image', kind: 'image', media_type: 'image/png', href: '/mes/v0/assets/a1' }] } });
    if (u.pathname === '/mes/v0/assets/a1') return reply(200, out);
    return reply(404, { error: { code: 'not_found' } });
  };
  return { calls, client: gaeaClient({ base: 'http://127.0.0.1:17630', fetch: f, wait: async () => {} }) };
}

describe('the hair-only reference through Gaea', () => {
  it('sends the picture to Klein 4B with the wig instruction and brings the picture back', async () => {
    const { calls, client } = fakeGaea();
    const seen = [];
    const r = await hairOnlyPicture(client, png, 'image/png', { seed: 3, progress: (j) => seen.push(j.state) });
    expect(r.bytes).toEqual(out);
    expect(r.type).toBe('image/png');
    const up = calls.find((c) => c.path === '/mes/v0/uploads');
    expect(up.headers).toMatchObject({ 'MES-Version': '0.1', 'Content-Type': 'image/png' });
    expect(up.body).toBe(png);
    const job = JSON.parse(calls.find((c) => c.path === '/mes/v0/jobs').body);
    expect(job).toEqual({ operation: 'image.edit', model: 'klein-4b', params: { seed: 3, size: { ...WIG_SIZE } }, inputs: { images: [{ upload: 'up_1' }], instruction: WIG_INSTRUCTION } });
    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(calls.every((c) => c.headers?.['MES-Version'] === '0.1')).toBe(true);
  });

  it('says why it can\'t: not offered, too big, not a picture, the job failed', async () => {
    await expect(hairOnlyPicture(fakeGaea({ models: ['z-image'] }).client, png, 'image/png')).rejects.toMatchObject({ code: 'not_offered' });
    await expect(hairOnlyPicture(fakeGaea({ models: null }).client, png, 'image/png')).rejects.toThrow(/no image.edit/);
    await expect(hairOnlyPicture(fakeGaea({ limits: { max_upload_bytes: 4 } }).client, png, 'image/png')).rejects.toMatchObject({ code: 'too_big' });
    await expect(hairOnlyPicture(fakeGaea().client, png, 'image/gif')).rejects.toMatchObject({ code: 'refused' });
    await expect(hairOnlyPicture(fakeGaea({ end: 'failed' }).client, png, 'image/png')).rejects.toThrow(/failed: out of memory/);
  });

  it('tells a Gaea that isn\'t running from one that refuses this page', async () => {
    const down = await hairOnlyPicture(fakeGaea({ refuse: 'down' }).client, png, 'image/png').catch((e) => e);
    expect(down).toBeInstanceOf(GaeaError);
    expect(down.code).toBe('unreachable');
    const { calls, client } = fakeGaea({ refuse: 'origin' });
    const refused = await hairOnlyPicture(client, png, 'image/png').catch((e) => e);
    expect(refused.code).toBe('origin');
    expect(refused.message).toMatch(/Browser origins/);
    expect(calls.some((c) => c.mode === 'no-cors')).toBe(true);
  });

  it('cancels the job in Gaea when stopped', async () => {
    const { calls, client } = fakeGaea({ polls: 5 });
    const stop = new AbortController();
    const e = await hairOnlyPicture(client, png, 'image/png', { signal: stop.signal, progress: () => stop.abort() }).catch((x) => x);
    expect(e.code).toBe('cancelled');
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/mes/v0/jobs/job_1')).toBe(true);
  });
});

describe('clearing the wig sheet\'s background', () => {
  // 7 × 7: white round a dark ring of hair, white inside the ring (the face, a highlight)
  function sheet() {
    const w = 7, h = 7, d = new Uint8ClampedArray(w * h * 4).fill(255);
    const set = (x, y, v) => { const i = 4 * (y * w + x); d[i] = d[i + 1] = d[i + 2] = v; };
    for (let k = 1; k <= 5; k++) { set(k, 1, 40); set(k, 5, 40); set(1, k, 40); set(5, k, 40); }
    set(0, 3, 228); // near-white at the edge: the soft fringe
    return { d, w, h, a: (x, y) => d[4 * (y * w + x) + 3] };
  }
  it('clears white reached from the edges and keeps white the hair encloses', () => {
    const { d, w, h, a } = sheet();
    const share = clearBackground(d, w, h);
    expect(a(0, 0)).toBe(0);
    expect(a(6, 6)).toBe(0);
    expect(a(3, 3)).toBe(255); // inside the ring
    expect(a(1, 1)).toBe(255); // the hair
    expect(a(0, 3)).toBeGreaterThan(0);
    expect(a(0, 3)).toBeLessThan(255);
    expect(share).toBeCloseTo(23 / 49, 6);
  });
});
