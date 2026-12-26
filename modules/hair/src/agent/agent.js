// The hair designer for an AI agent, through whoever shows the page (VRMX Studio's door for agents; docs/hair/HOST.md). It works on the hairstyle that is open, beside the person, who sees everything as it happens:
// one call is one step of undo with the agent's name on it, it undoes only its own, the person's selection stays as it is, and nothing is closed, saved over or asked. Nothing here waits for a frame: an agent's own window mostly covers this one.
//
//   createAgent({ ed, page }) → (tool, given, who, app) => { text } | { picture: base64, text } | { refused: true, text } …: what every module of the page gives a host for agents (docs/AGENTS.md). It never throws: what is wrong is told in words.
//   How to design hair well is in ../../agent/designing-hair, and what is told of the tools in ../../agent/module.json. The hairstyles in the Library are the host's: it lists, opens and saves them.
//   the tools: status, open { new, name, start }, read { of }, do { steps }, look { views, ids, size }, check, export { format }
//   app: { author: who the person is to be named as, '' while they haven't said }
//   page: { state(): { name, unsaved: there are changes that would be lost, busy, asks, wearing, generated }, ready(): the stage is there, head(), body(), field(), sample(), meshes(doc), clearEyes(doc), eyes(meshes), bytes(): the hair as a GLB, shots, begin(kind, name), item(author): { hair, ornaments, name, note } | { refused }, faults(bytes) }
import { validateDocument } from '../core/document.js';
import { runSteps } from './steps.js';
import { doneText, readText } from './report.js';
import { trianglesOf, troubles } from './check.js';
import { sheetOf, USUAL, viewOf } from './views.js';
import { word } from '@/words.js';
import { allLocks, listed, many } from './locks.js';

/** So many steps in one call, and so many views in one picture. */
const MOST = 60, VIEWS = 8;
/** What a new hairstyle can begin with. */
export const STARTS = /** @type {Record<string, string>} */ ({ empty: 'empty', sample: 'sample' });
const base64 = (/** @type {Uint8Array} */ b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };

export function createAgent({ ed, page }) {
  const refuse = (/** @type {string} */ text) => ({ refused: true, text });
  /** Why an agent has to wait, in words, or null. */
  function wait() {
    const s = page.state();
    if (s.busy) return 'The hair designer is still at something the person began. Try again in a moment.';
    if (s.asks) return 'A window is open in the hair designer that the person has to close first. Ask them, or wait.';
    if (s.wearing) return 'The person is trying the hair on. Ask them to stop, or wait.';
    if (ed.ui.drawing) return 'The person is drawing a lock just now. Try again in a moment.';
    if (!ed.settled()) return 'The person is changing something just now. Try again in a moment.';
    return null;
  }
  const context = async (sample = false) => ({ head: page.head(), body: page.body(), field: page.field(), sample: sample ? await page.sample() : null, meshes: page.meshes, clearEyes: page.clearEyes });
  const count = () => trianglesOf(page.meshes(ed.document), false).length / 9;
  const wrong = (/** @type {any} */ doc) => { const meshes = page.meshes(doc); return troubles(doc, page.head(), { meshes, eyes: page.eyes(doc, meshes), body: page.body() }); };

  const tools = /** @type {Record<string, Function>} */ ({
    /** What is open, in a line. */
    async status() { const s = page.state(), n = allLocks(ed.document).length; return { text: `“${s.name}” is open${s.unsaved ? ', with changes that aren’t saved' : ''}, ${many(n, 'lock')}${s.generated ? ' and a generated hair' : ''}` }; },
    /** A new hairstyle: what is in the Library the host opens. */
    async open({ new: fresh = false, name, start: begin = 'empty' } = /** @type {any} */ ({})) {
      const start = word(begin);
      const s = page.state(), why = wait() ?? (s.unsaved && (allLocks(ed.document).length || s.generated) ? `“${s.name}” has changes that aren’t saved, and they would be lost. Save it with \`studio_save\`, or ask the person to save it.` : null); if (why) return refuse(why);
      if (!fresh) return refuse('`name` says which hairstyle of the Library. With `new` it is a new one');
      if (!STARTS[start]) return refuse(`\`start\` is a word, one of ${Object.keys(STARTS).join(', ')}`);
      await page.begin(STARTS[start], String(name ?? '').trim().slice(0, 60) || 'Hair'); return { text: readText(ed.document, page.head(), page.state(), allLocks(ed.document).length ? count() : 0) };
    },
    async read({ of } = /** @type {any} */ ({})) { return { text: readText(ed.document, page.head(), page.state(), count(), of) }; },
    async do({ steps } = /** @type {any} */ ({}), who = 'Agent') {
      const why = wait(); if (why) return refuse(why);
      if (!Array.isArray(steps) || !steps.length || steps.length > MOST) return refuse(`\`steps\` is a list of 1 to ${MOST} steps, each such as { "do": "length", "of": "Back", "by": -6 }`);
      if (steps.some((s) => s?.do === 'undo')) {
        if (steps.length > 1) return refuse('`undo` goes alone in a call: it takes back your whole last call'); const last = ed.ui.undoName;
        if (!last?.startsWith(`${who}: `)) return refuse(last ? `the last step, “${last}”, is the person’s own: only they undo it` : 'there is nothing to undo');
        ed.undo(); return { text: `“${last.slice(who.length + 2)}” is undone.` };
      }
      const before = ed.document, ctx = await context(steps.some((s) => s?.do === 'add')), name = (/** @type {any} */ s) => `${String(s.do).charAt(0).toUpperCase()}${String(s.do).slice(1)}`;
      if (ed.document !== before || wait()) return refuse('The person changed something just now, so nothing was done. Try it again.');
      const r = runSteps(before, steps, ctx); if (r.done.length) { const v = validateDocument(r.doc); if (!v.ok) return refuse(`Nothing was changed: ${v.errors[0]?.message}`); ed.replaceWith(r.doc, `${who}: ${name(r.done[0])}${r.done.length > 1 ? ` and ${r.done.length - 1} more` : ''}`); }
      return { text: doneText(r, r.done.length ? wrong(ed.document) : []), ...(r.failed && !r.done.length ? { refused: true } : {}) };
    },
    async look({ views = USUAL, ids = false, size } = /** @type {any} */ ({})) {
      const why = wait(); if (why) return refuse(why); if (!allLocks(ed.document).length && !ed.document.scalps?.length) return refuse('there is no hair to look at yet');
      if (!Array.isArray(views) || !views.length || views.length > VIEWS) return refuse(`\`views\` is a list of 1 to ${VIEWS} views`);
      const head = page.head(), all = views.map((/** @type {any} */ v) => viewOf(ed.document, head, v)), width = Math.round(Math.min(900, Math.max(240, Number(size) || (all.length > 3 ? 400 : all.length > 1 ? 480 : 800))));
      const { picture, without } = await sheetOf(page.shots, ed.document, head, await page.bytes(), all, { width, ids: !!ids });
      return { picture, text: `${listed(all.map((/** @type {any} */ v) => v.name))}. “left” is seen from the character’s own left.${ids && without ? ` ${without} locks had no room for their id: come nearer with { "near": … }.` : ''}` };
    },
    /** What is wrong with it, and whether its file keeps to the format. */
    async check(_given, _who, app) {
      const why = wait(); if (why) return refuse(why); if (!allLocks(ed.document).length) return refuse('there are no locks to check yet');
      const w = wrong(ed.document), item = await page.item(app?.author || 'Preview', false), faults = item.refused ? [item.refused] : await page.faults(item.hair), head = `“${page.state().name}”: ${many(allLocks(ed.document).length, 'lock')}, ${Math.round(count()).toLocaleString('en-US')} triangles.`;
      if (!w.length && !faults.length) return { text: `${head} Good: no hair in the eyes, in the head or in the body, no bare scalp, and the file keeps to its format (VRMX-W).` };
      return { text: [`${head} ${many(w.length + faults.length, 'thing is', 'things are')} wrong:`, ...w.map((t) => `- ${t}`), ...faults.map((/** @type {string} */ t) => `- The file: ${t}`)].join('\n') };
    },
    /** As it is now, so that what the person agrees to is what is written. */
    async export({ format = 'hair' } = /** @type {any} */ ({}), _who, app) {
      const why = wait(); if (why) return refuse(why); if (!allLocks(ed.document).length) return refuse('there are no locks to export yet');
      const item = await page.item(app?.author || '', true); if (item.refused) return refuse(item.refused);
      const bytes = format === 'ornaments' ? item.ornaments : item.hair; if (!bytes) return refuse('the hairstyle has no ornaments');
      const name = `${item.name}${format === 'ornaments' ? ' ornaments' : ''}`.replace(/[/\\:*?"<>|]+/g, ' ').trim();
      return { file: { name: `${name}.vrmxw`, base64: base64(bytes) }, words: format === 'ornaments' ? `the ornaments of the hair “${item.name}”` : `the hair “${item.name}”, as something a character wears`, note: item.note, text: format === 'hair' && item.ornaments ? 'Its ornaments are something of their own: format `ornaments`.' : '' };
    },
  });
  return async (/** @type {string} */ tool, /** @type {any} */ given, /** @type {string} */ who, /** @type {any} */ app) => {
    const fn = tools[tool]; if (!fn) return refuse(`the hair designer has no tool ${tool}`);
    try { await page.ready(); return await fn(given ?? {}, who || 'Agent', app); } catch (e) { const t = /** @type {any} */ (e)?.message ?? String(e); console.info('[hair] an agent’s', tool, e); return refuse(t.charAt(0).toUpperCase() + t.slice(1)); }
  };
}
