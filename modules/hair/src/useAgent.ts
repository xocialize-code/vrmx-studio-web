// What the hair designer gives the agent that works in it (agent/agent.js): the head it grows on, the converted hair, its pictures, its file. App.vue has the parts, this puts them together.
import { convertDocument } from './core/convert.js';
import { clearEyes, eyeCheck } from './core/eyes.js';
import { headSurface } from './core/scalp.js';
import { hairGlb, hairItem } from './core/export.js';
import { createAgent } from './agent/agent.js';
import { offHead } from './agent/locks.js';

type Parts = {
  ed: any, view: { value: any }, state: () => any, ready: Promise<void>, sample: () => Promise<any>, begin: (kind: string, name: string) => Promise<void>,
  body: () => Promise<any>, colliders: () => boolean, name: () => string, licence: () => string, licences: () => any[],
  /** The items as the Avatar wears them, by whoever the person said, or else `author`. */
  items: (author: string) => Promise<any>,
};
export function useAgent(p: Parts) {
  const stage = () => p.view.value?.stage, box = () => p.view.value?.head?.box || undefined;
  function head() {
    const h = p.view.value?.head, m = stage()?.landmarks(), f = p.view.value?.scalpField(); if (!h) throw new Error('there is no head on the stage');
    return { centre: h.center, chin: m?.chin ?? h.box?.min?.[1] ?? -0.02, marks: m?.marks ?? [], surface: f ? headSurface(f) : null };
  }
  const meshes = (doc: any) => convertDocument(doc, { head: p.view.value?.head });
  return createAgent({ ed: p.ed, page: {
    state: p.state, sample: p.sample, begin: p.begin, head, meshes, ready: () => p.ready,
    body: () => (stage()?.bodyHits ? { hits: (a: number[], b: number[]) => stage().bodyHits(a, b) } : null),
    field: () => p.view.value?.scalpField() ?? null,
    eyes: (doc: any, m: any) => { const e = stage()?.eyeParts(); return e ? eyeCheck(doc, m, e) : null; },
    clearEyes: (doc: any) => { const e = stage()?.eyeParts(), h = head(); return e ? clearEyes(doc, { eyes: e, convert: meshes, keepOut: (q: number[]) => offHead(h, q, 0.002) }) : null; },
    bytes: async () => hairGlb(p.ed.document, { body: await p.body(), headBox: box() }).glb,
    shots: (bytes: Uint8Array, o: any) => p.view.value.shots(bytes, o),
    /** To check, by anybody and kept nowhere; or as it goes out. */
    async item(author: string, out: boolean) {
      if (!out) return { hair: (await hairItem(p.ed.document, { body: await p.body(), name: p.name(), meta: { authors: [author], licenseUrl: p.licence() }, colliders: p.colliders(), headBox: box(), licences: p.licences() })).bytes };
      const r = await p.items(author); if (r.needsAuthor) return { refused: 'The person hasn’t said yet who their hair is by, which is written into the file. They say it once: with File › Made By… in the 3D Builder or in Scenes, or in Hair under File › Export Hair Item…. Ask them to, and try again then.' };
      if (!r.ok) return { refused: r.message ?? 'the hair couldn’t be made into a file' };
      const terms = [...new Set(p.licences().map((l: any) => l.attribution).filter(Boolean))]; return { hair: r.hair, ornaments: r.accessories, name: r.name, note: terms.length ? `Whoever passes it on has to credit it: ${terms.join('; ')}.` : '' };
    },
    async faults(bytes: Uint8Array) { const { checkItem } = await import('@vrmxa-core/checker.js'); return (await checkItem(bytes)).filter((x: any) => x.severity !== 'info').map((x: any) => `${x.where}: ${x.message}`); },
  } });
}
