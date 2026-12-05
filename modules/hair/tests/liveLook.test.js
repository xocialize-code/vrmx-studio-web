// The item's look in Mesh mode (gap plan B21): the item rebuilt as the document changes (core/liveBuild.js), gathering
// changes, one build at a time, nothing shown once stopped; and the item it builds looking the same as Try On's and the
// export's, which add colliders.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createLiveBuild } from '../src/core/liveBuild.js';
import { parseDocument } from '../src/core/document.js';
import { hairGlb } from '../src/core/export.js';

const sampleDoc = () => parseDocument(readFileSync(path.resolve(__dirname, '../src/samples/sample-hair.json'), 'utf8')).document;
// Spec beside this repository, as the scripts find it (or $VRMXA_SPEC_VRM); the colliders are fitted to its body
const specPath = process.env.VRMXA_SPEC_VRM || path.resolve(__dirname, '../../../../vrmx-specification/assets/spec/spec.vrm');
const spec = () => new Uint8Array(readFileSync(specPath));
function glbParts(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + n)));
  const bin = bytes.subarray(20 + n + 8);
  const view = (i) => { const v = json.bufferViews[i]; return Buffer.from(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)).toString('base64'); };
  return { json, images: json.images.map((im) => view(im.bufferView)) };
}

// a build that waits until let go, to see what happens while one runs
function rig() {
  const log = [], waiting = [];
  let n = 0;
  const live = createLiveBuild({
    delay: 100,
    build: () => new Promise((res) => { const k = ++n; log.push(`build ${k}`); waiting.push(() => res(`look ${k}`)); }),
    show: async (out, current) => { log.push(`show ${out}${current() ? '' : ' (stale)'}`); },
    clear: (e) => log.push(e ? `clear ${e.message}` : 'clear'),
  });
  const release = async () => { waiting.shift()(); await vi.advanceTimersByTimeAsync(0); };
  return { live, log, release };
}

describe('the item\'s look kept up in Mesh mode', () => {
  afterEach(() => vi.useRealTimers());

  it('gathers changes into one build, and builds once more for changes made while one runs', async () => {
    vi.useFakeTimers();
    const { live, log, release } = rig();
    live.poke(); live.poke(); live.poke();
    await vi.advanceTimersByTimeAsync(99);
    expect(log).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(log).toEqual(['build 1']);
    live.poke(); live.poke(); // a slider dragged while it builds
    await vi.advanceTimersByTimeAsync(500);
    expect(log).toEqual(['build 1']); // one at a time
    await release();
    expect(log).toEqual(['build 1', 'show look 1']); // still shown: newer than what's on screen
    await vi.advanceTimersByTimeAsync(100);
    expect(log.at(-1)).toBe('build 2');
    await release();
    expect(log.at(-1)).toBe('show look 2');
    await vi.advanceTimersByTimeAsync(1000);
    expect(log.length).toBe(4); // nothing more without a change
  });

  it('drops a build in flight once stopped, and clears what was shown', async () => {
    vi.useFakeTimers();
    const { live, log, release } = rig();
    live.poke();
    await vi.advanceTimersByTimeAsync(100);
    live.stop();
    expect(log).toEqual(['build 1', 'clear']);
    await release();
    expect(log).toEqual(['build 1', 'clear']); // not shown after
    live.poke(); // on again: builds afresh
    await vi.advanceTimersByTimeAsync(100);
    expect(log.at(-1)).toBe('build 2');
    live.stop();
    live.stop(); // stopping twice clears once more at most
    expect(log.filter((l) => l === 'clear').length).toBe(2);
  });

  it('tells a show that loads slowly it is out of date once stopped', async () => {
    vi.useFakeTimers();
    let current = null;
    const shown = [];
    const live = createLiveBuild({ delay: 10, build: () => 'look', show: async (out, c) => { current = c; await new Promise((r) => setTimeout(r, 50)); if (c()) shown.push(out); }, clear: () => {} });
    live.poke();
    await vi.advanceTimersByTimeAsync(20);
    expect(current()).toBe(true);
    live.stop();
    await vi.advanceTimersByTimeAsync(100);
    expect(current()).toBe(false);
    expect(shown).toEqual([]);
  });

  it('shows nothing when there is nothing to build, and nothing when the build fails', async () => {
    vi.useFakeTimers();
    const log = [];
    let fail = false;
    const live = createLiveBuild({ delay: 10, build: () => { if (fail) throw new Error('bad'); return null; }, show: () => log.push('show'), clear: (e) => log.push(e ? `clear ${e.message}` : 'clear') });
    live.poke();
    await vi.advanceTimersByTimeAsync(10);
    fail = true;
    live.poke();
    await vi.advanceTimersByTimeAsync(10);
    expect(log).toEqual(['clear', 'clear bad']);
  });

  it.skipIf(!existsSync(specPath))('builds an item that looks as Try On\'s and the export\'s do: the colliders are all that differ', () => {
    const body = spec();
    for (const look of [null, {}]) { // the sample as saved (no look), and with the look on
      const doc = sampleDoc();
      if (look) doc.look = look;
      const a = glbParts(hairGlb(doc, { body, colliders: false }).glb), b = glbParts(hairGlb(doc, { body, colliders: true }).glb);
      expect(b.json.nodes.length).toBeGreaterThan(a.json.nodes.length); // the colliders were fitted: the files do differ
      for (const k of ['materials', 'textures', 'samplers']) expect(a.json[k]).toEqual(b.json[k]);
      expect(a.json.images.map((i) => i.name)).toEqual(b.json.images.map((i) => i.name));
      expect(a.images).toEqual(b.images);
      expect(a.json.meshes).toEqual(b.json.meshes);
    }
  });
});
