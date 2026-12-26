// What the Avatar Editor gives the agent that works in it (agent/agent.js): the character, her clothes, the stage. App.vue has the parts, this puts them together.
import { nextTick, ref } from 'vue';
import { createAgent } from './agent/agent.js';
import { restBlush, stateShow } from './states/show.js';

type Parts = {
  store: any, clothes: any, stage: { value: any }, ready: Promise<void>,
  /** What of the page's own is under way: { unsaved, busy, at: what the person is in the middle of }. */
  now: () => { unsaved: boolean, busy: string, at: string | null },
  /** What the stage shows is made what the store has, whether a frame comes or not. */
  show: () => Promise<void>,
  /** An expression's own eyes for the stage, and the stage back to what the person looks at. */
  eyesOf: (eyes: any) => { pictures: any, hide: any[] }, showMood: () => void,
  begin: (o: { name: string, body: any }) => Promise<void>, openFile: (bytes: Uint8Array, name: string) => Promise<any>,
  /** The characters that went from here to other places, and one of those copies opened here again. */
  sent: () => Promise<{ id: string, name: string }[]>, openSent: (id: string) => Promise<any>,
  designs: () => Promise<{ id: string, name: string, own: boolean }[]>, readDesign: (id: string) => Promise<void>,
  /** Eyes that another place of the app hands over, among the designs here. → their id */
  bringEyes: (eyes: any) => Promise<string>,
  hairs: () => { id?: string, closet?: string, name: string }[], wearPreset: (id: string) => Promise<any>, recolor: (hex: string) => Promise<any>, resetPanel: (id: string) => any,
};
export function useAgent(p: Parts) {
  /** An agent is changing something: the panels keep still, and so does the person's Undo. */
  const atWork = ref(false);
  const ch = p.store.state;
  /** Until no agent is changing anything: what the person sends her from another place waits for it. */
  const turn = async () => { await p.ready; while (atWork.value) await new Promise((r) => setTimeout(r, 60)); };
  const agent = createAgent({ store: p.store, clothes: p.clothes, page: {
    ready: () => p.ready, state: () => ({ name: ch.name, ...p.now() }), shown: async () => { await nextTick(); await p.show(); },
    hold(words: string) { atWork.value = true; ch.busy = words; return () => { atWork.value = false; ch.busy = ''; }; },
    begin: p.begin, openFile: p.openFile, sent: p.sent, openSent: p.openSent, designs: p.designs, readDesign: p.readDesign, bringEyes: p.bringEyes, hairs: p.hairs, wearPreset: p.wearPreset, recolor: p.recolor, resetPanel: p.resetPanel,
    shots: (o: any) => p.stage.value.shots(o), whereIs: (what: any) => p.stage.value.whereIs(what),
    /** null: her face at rest; undefined: whatever the person looks at. */
    mood(state: string | null | undefined) {
      const s = p.stage.value; if (state === undefined) return p.showMood(); if (!state || !s.json) return s.showState(null);
      const r = stateShow(state, 1, { doc: p.store.statesDoc()[state] || null, json: s.json, eyesDoc: p.store.eyesDoc(), mouthDoc: p.store.mouthDoc(), rest: restBlush(ch.edits) }), t = r.eyes ? p.eyesOf(r.eyes) : { pictures: {}, hide: [] };
      s.showState({ binds: r.binds, parts: r.parts, weight: r.look.intensity, pictures: t.pictures, hide: t.hide, blush: r.blush });
    },
  } });
  return { agent, atWork, turn };
}
