// The local Gaea (a MES media engine on this Mac), as the scripts call it: the hair-only reference of PRD H2-1 (Klein 4B
// redraws a picture's hair alone, from the front, as a wig sheet) and the small MES client it runs on. The instructions
// are the ones docs/hair/GAEA-STEP.md settled on (2026-12-04); scripts/gaea-hair.mjs imports them from here.
//
// Not part of the web build: the operator took Gaea out of VRMX Studio for the web on 2026-12-06 (the Mac plan's Q7).
// The step lived in the page (Reference › Hair-Only Picture through Gaea) until then; on the Mac it is the Gaea Item
// Creator's (vrmx-studio App/VRMXStudio/Gaea, whose presets copy these). This file stays as the scripts' client.
//
// A page may call Gaea only from an origin the operator allowed (Gaea 1.15.0: Settings › General › Browser origins,
// or `gaea origins add <origin>`; AB-A-0384). Native callers (the scripts) send no origin and are unaffected.

export const GAEA_DEFAULT = 'http://127.0.0.1:17630';
const H = { 'MES-Version': '0.1' };
const DONE = ['holding', 'purged', 'failed', 'cancelled', 'succeeded'];

/** The wig sheet: the hair alone, from the front, on white (scripts/gaea-hair.mjs --prep wig). */
export const WIG_INSTRUCTION = 'Show only this character\'s hair, from the front, as a wig on an invisible head: keep the bangs, side locks, '
  + 'ponytails or tails, curls, ribbons and hair ornaments exactly as they are, with the same colours, shapes and lengths, hanging down naturally. '
  + 'Remove the body, the clothes and the background. Leave the face area empty white. Plain white background.';
/** The ornaments taken out, the rest of the picture kept (--prep clean). */
export const CLEAN_INSTRUCTION = 'Remove every ribbon, bow, hair tie, hair clip, crown, bun cover and hair ornament from this character\'s hair, and fill the hair in '
  + 'where they were with the same hair colours and strand direction. Keep the hair\'s shape, length, parting, bangs, curls and colours exactly as they are. '
  + 'Keep buns and other shapes made of hair. Change nothing else in the picture.';
/** The hat taken off and the hair under it drawn in, the rest of the picture kept (--prep hat; 2026-12-07, first tried on
 *  challenge run 4's picture, a wide hat hiding the crown). Harder than CLEAN: Klein has to invent the crown and parting. */
export const HAT_INSTRUCTION = 'Remove the hat from this character\'s head, with its shadow, and show the hair that was under it: draw the top of the head, '
  + 'the crown and the parting with the same hair colour, shine and strand direction as the hair that shows. Keep the bangs, side locks, length and '
  + 'every strand that shows exactly as they are. Change nothing else in the picture.';
export const WIG_SIZE = Object.freeze({ width: 768, height: 1024 });
export const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/**
 * Why a call failed, as a code the page can word:
 * unreachable (nothing answers), origin (Gaea answers but refuses this page), not_offered (no image.edit with Klein 4B),
 * too_big, refused (Gaea said no to the request), failed (the job failed), cancelled.
 */
export class GaeaError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) { super(message); this.code = code; }
}

/**
 * A MES client for one Gaea. `fetch` and `wait` are passed in so the tests can stand in for Gaea.
 * @param {{ base?: string, fetch?: typeof fetch, wait?: (ms: number) => Promise<void>, poll?: number }} [o]
 */
export function gaeaClient({ base = GAEA_DEFAULT, fetch: f = (...a) => globalThis.fetch(...a), wait = (ms) => new Promise((r) => setTimeout(r, ms)), poll = 700 } = {}) {
  const url = (p) => new URL(p, base).href;
  /** A page refused by Gaea's origin list sees the same TypeError as a Gaea that isn't running. A no-cors request
   *  tells them apart: it needs no preflight and resolves (opaque) whenever anything answers. */
  async function why() {
    try { await f(url('/mes/v0/engine'), { mode: 'no-cors' }); } catch { return new GaeaError('unreachable', `Nothing answers at ${base}: start Gaea, or set its address.`); }
    const origin = globalThis.location?.origin ?? 'this page';
    return new GaeaError('origin', `Gaea at ${base} doesn't take requests from ${origin}: add it in Gaea › Settings › General › Browser origins (or run gaea origins add ${origin}).`);
  }
  async function call(path, init = {}) {
    let r;
    try { r = await f(url(path), { ...init, headers: { ...H, ...(init.headers || {}) } }); } catch (e) { if (e?.name === 'AbortError') throw e; throw await why(); }
    return r;
  }
  async function json(path, init) {
    const r = await call(path, init);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new GaeaError(j?.error?.code === 'origin_not_allowed' ? 'origin' : 'refused', j?.error?.message || `${r.status} from ${path}`);
    return j;
  }
  return {
    base,
    /** The operation's models, or null when Gaea doesn't offer it. */
    async models(operation) {
      const { operations = [] } = await json('/mes/v0/operations');
      const op = operations.find((o) => o.operation === operation);
      return op ? (op.models || []).map((m) => (typeof m === 'string' ? m : m.id)) : null;
    },
    async limits() { return (await json('/mes/v0/engine')).limits || {}; },
    /** @param {Uint8Array} bytes @param {string} type → upload id (MES uploads are used once) */
    async upload(bytes, type) { return (await json('/mes/v0/uploads', { method: 'POST', headers: { 'Content-Type': type }, body: bytes })).upload_id; },
    /**
     * One job, run to its end; `progress(job, seconds)` on each poll. Aborting `signal` cancels the job in Gaea.
     * @param {object} request @param {object} inputs @param {{ signal?: AbortSignal, progress?: (job: any, s: number) => void }} [o]
     */
    async run(request, inputs, { signal, progress } = {}) {
      const t0 = Date.now();
      let job = await json('/mes/v0/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...request, inputs }) });
      const cancel = () => call(`/mes/v0/jobs/${job.id}`, { method: 'DELETE' }).catch(() => {});
      while (!DONE.includes(job.state)) {
        if (signal?.aborted) { await cancel(); throw new GaeaError('cancelled', 'Cancelled.'); }
        progress?.(job, (Date.now() - t0) / 1000);
        await wait(poll);
        if (signal?.aborted) { await cancel(); throw new GaeaError('cancelled', 'Cancelled.'); }
        job = await json(`/mes/v0/jobs/${job.id}`);
      }
      if (job.state !== 'holding' && job.state !== 'succeeded') throw new GaeaError(job.state === 'cancelled' ? 'cancelled' : 'failed', `${request.operation} ${job.state}${job.error?.message ? `: ${job.error.message}` : ''}`);
      return { job, seconds: (Date.now() - t0) / 1000 };
    },
    /** An output's bytes. */
    async get(href) {
      const r = await call(new URL(href, base).href);
      if (!r.ok) throw new GaeaError('refused', `${r.status} reading ${href}`);
      return new Uint8Array(await r.arrayBuffer());
    },
  };
}

/** The job's picture output. */
export const imageOutput = (job) => (job.result?.outputs ?? []).find((o) => o.kind === 'image' || ['image', 'images'].includes(o.name)) ?? job.result?.outputs?.[0];

/**
 * The hair-only reference: the picture's hair redrawn alone, from the front, as a wig sheet on white.
 * @param {ReturnType<typeof gaeaClient>} client @param {Uint8Array} bytes @param {string} type
 * @param {{ seed?: number, signal?: AbortSignal, progress?: (job: any, s: number) => void }} [o]
 * @returns {Promise<{ bytes: Uint8Array, type: string, seed: number, seconds: number, request: object }>}
 */
export async function hairOnlyPicture(client, bytes, type, { seed = 1, signal, progress } = {}) {
  if (!PICTURE_TYPES.includes(type)) throw new GaeaError('refused', 'Send a PNG, JPEG or WebP picture.');
  const models = await client.models('image.edit');
  if (!models?.includes('klein-4b')) throw new GaeaError('not_offered', `Gaea at ${client.base} doesn't offer image.edit with Klein 4B${models ? '' : ' (no image.edit at all)'}.`);
  const { max_upload_bytes: most } = await client.limits();
  if (most && bytes.length > most) throw new GaeaError('too_big', `The picture is ${(bytes.length / 1048576).toFixed(0)} MB; Gaea takes at most ${(most / 1048576).toFixed(0)} MB.`);
  const request = { operation: 'image.edit', model: 'klein-4b', params: { seed, size: { ...WIG_SIZE } } };
  const upload = await client.upload(bytes, type);
  const { job, seconds } = await client.run(request, { images: [{ upload }], instruction: WIG_INSTRUCTION }, { signal, progress });
  const out = imageOutput(job);
  if (!out?.href) throw new GaeaError('failed', 'Gaea finished without a picture.');
  return { bytes: await client.get(out.href), type: out.media_type || 'image/png', seed, seconds, request };
}

/**
 * The wig sheet's white background made clear, so the plane shows the hair and not a white card behind the head.
 * A flood fill from the picture's edges through near-white pixels: white enclosed by hair (the empty face, shine
 * highlights, white hair inside the outline) is kept. Pixels within `soft` of the cut-off fade out, for a clean edge.
 * Works on RGBA bytes in place; → the share of the picture cleared.
 * @param {Uint8ClampedArray|Uint8Array} data @param {number} w @param {number} h @param {{ cut?: number, soft?: number }} [o]
 */
export function clearBackground(data, w, h, { cut = 236, soft = 14 } = {}) {
  const low = cut - soft, seen = new Uint8Array(w * h), stack = [];
  const light = (i) => Math.min(data[4 * i], data[4 * i + 1], data[4 * i + 2]);
  const push = (i) => { if (!seen[i] && light(i) >= low) { seen[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  let cleared = 0;
  while (stack.length) {
    const i = stack.pop(), v = light(i);
    if (v >= cut) { data[4 * i + 3] = 0; cleared++; } else data[4 * i + 3] = Math.round(data[4 * i + 3] * (cut - v) / soft); // the fringe: fades, and the fill stops here
    if (v < cut) continue;
    const x = i % w, y = (i - x) / w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (y > 0) push(i - w);
    if (y < h - 1) push(i + w);
  }
  return cleared / (w * h);
}
