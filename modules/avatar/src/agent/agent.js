// The Avatar Editor for an AI agent, through whoever shows the page (VRMX Studio's door for agents; docs/avatar/HOST.md). It works on the character that is open, beside the person, who sees everything as it happens: one call is
// one step of undo with the agent's name on it, it undoes only its own, the panels keep still while a call changes something, and nothing is closed, saved over or asked. Nothing here waits for a frame: an agent's own window
// mostly covers this one.
//
//   createAgent({ store, clothes, page }) → (tool, given, who, app, tell) => { text } | { picture: base64, text } | { refused: true, text } …: what every module of the page gives a host for agents (docs/AGENTS.md). It never
//   throws: what is wrong is told in words. How to dress a character well is in ../../agent/dressing-characters, and what is told of the tools in ../../agent/module.json.
//   the tools: status, list, open { new, name, start }, read { of }, do { steps }, look { views, size }, check, may and import (a character, or something for her to wear), export { format }, kept { format, name }
//   store: the character's; clothes: ../wardrobe/clothes.js's
//   page: { ready(), state(): { name, unsaved, busy, at: what the person is in the middle of, in words }, hold(words) → () => void: the panels keep still, begin({ name, body }), openFile(bytes, name), shown(): the stage shows what the
//     store has, shots, whereIs: the stage's, mood(state | null): shows her with an expression, sent(): the characters that went from here to other places of the studio, the last one first (src/studio/people.js), openSent(id): opens such a copy, designs(), readDesign(id), bringEyes(eyes): their id, hairs(), wearPreset(id), recolor(hex), resetPanel(id) }
import { listed, many, said, word } from '@/words.js';
import { skinOutside } from '@vrmxa-core/closet/hide.js';
import { hairThroughHats } from '../hair/hats.js';
import { offeredPresets } from '../character/look.js';
import { named, runSteps, wornNow } from './steps.js';
import { bare, bareSaid, doneText, partOf, PARTS, summary } from './report.js';
import { sheetOf, USUAL, viewOf } from './views.js';

/** So many steps in one call, and so many views in one picture. */
const MOST = 40, VIEWS = 8;
/** So little skin outside her clothes, in square centimeters, that one doesn't see it. */
const SPECK = 0.1;
/** So many points of a hair may come through a hat: one strand's end. */
const STRAY = 20;
const base64 = (/** @type {Uint8Array} */ b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const upper = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Their names, each once. */
const sentNames = (/** @type {any[]} */ all) => [...new Set(all.map((p) => p.name))];

/** @param {{ store: any, clothes: any, page: any }} o */
export function createAgent({ store, clothes, page }) {
  const ch = store.state, refuse = (/** @type {string} */ text) => ({ refused: true, text });
  /** The character as an agent handed it out, until the host says that the file is kept. */
  let handed = /** @type {any} */ (null);
  /** Why an agent has to wait, in words, or null. */
  function wait() {
    const s = page.state();
    if (s.busy) return `The Avatar Editor is still at something: ${s.busy.replace(/…$/, '')}. Try again in a moment.`;
    if (s.at) return `The person is ${s.at} just now. Ask them to finish, or wait.`;
    if (!store.settled()) return 'The person is changing something just now. Try again in a moment.';
    return null;
  }
  const shut = () => wait() ?? (ch.open ? null : 'No character is open. `studio_open` with `new` begins one.');
  const loses = () => (page.state().unsaved ? `“${ch.name}” has changes that aren’t saved, and they would be lost. Ask the person to save it, or ask them for the file with \`studio_export\`.` : null);
  /** Changes, as one step of undo, with the panels kept still. */
  async function changing(/** @type {string} */ who, /** @type {string | (() => string)} */ label, /** @type {() => Promise<any>} */ run) {
    const free = page.hold(`${who} is at work on her…`);
    try { const r = await store.asOne(label, run); await page.shown(); return r; } finally { free(); }
  }
  const colorNow = () => (ch.hair ? store.hairColour().catch(() => null) : null);

  const tools = /** @type {Record<string, Function>} */ ({
    /** What is open, in a line. */
    async status() { if (!ch.open) return { text: 'no character is open' }; const n = wornNow(ch).length; return { text: `“${ch.name}” is open${page.state().unsaved ? ', with changes that aren’t saved' : ''}, wearing ${n ? many(n, 'thing') : 'nothing yet'}` }; },
    /** Who is open, and who can be opened by name: a copy of each that went from here to another place of the studio is kept there, so that one whose file was never saved isn't lost. */
    async list({ filter = '' } = /** @type {any} */ ({})) {
      const all = sentNames(await page.sent()), some = all.filter((n) => n.toLowerCase().includes(String(filter).toLowerCase()));
      return { text: [`Open: ${ch.open ? `“${ch.name}”${page.state().unsaved ? ', with changes that aren’t saved' : ''}` : 'no character'}`,
        `Copies of characters that were sent from here to other places, as they were then: ${some.length ? listed(some.map((n) => `“${n}”`)) : `none${filter ? ` with “${filter}”` : ' yet'}`}${some.length ? '. `studio_open` opens one here by its `name`; the Animation Studio and Scenes show them as they are' : ''}`,
        'All other characters are files of the person’s: `studio_import` asks them to open one'].join('\n') };
    },
    async open({ new: fresh = false, name, start = 'Spec-F' } = /** @type {any} */ ({})) {
      if (!fresh) {
        const wanted = String(name ?? '').trim(), like = (/** @type {string} */ n) => n.toLowerCase() === wanted.toLowerCase(), all = await page.sent(), one = wanted ? all.find((/** @type {any} */ p) => like(p.name)) : null;
        if (ch.open && wanted && like(ch.name)) return { text: `“${ch.name}” is the one that is open.\n${summary(ch, page.state(), await colorNow())}` };
        if (!one) return refuse(`${wanted ? `No character called “${wanted}” was sent from here to another place${all.length ? `; there are ${listed(sentNames(all))}` : ''}. ` : ''}Characters are files of the person’s: \`studio_import\` asks them to open one. With \`new\` you begin a new one`);
        const why = wait() ?? loses(); if (why) return refuse(why);
        const r = await page.openSent(one.id); if (!r?.ok) return refuse(`“${one.name}” can’t be opened: ${r?.error ?? ch.error}`);
        return { text: `“${ch.name}” is open: the copy that was kept when she was sent to another place. She counts as not saved: whether the person has her as a file as well isn’t known here.\n${summary(ch, page.state(), await colorNow())}` };
      }
      const p = named(offeredPresets(), word(start), 'figure'), why = wait() ?? loses(); if (why) return refuse(why);
      await page.begin({ name: String(name ?? '').trim().slice(0, 60) || 'Untitled', body: p.values }); return { text: summary(ch, page.state(), null) };
    },
    async read({ of } = /** @type {any} */ ({})) {
      if (!ch.open) return refuse(/** @type {string} */ (shut())); if (of === undefined || of === 'all') return { text: summary(ch, page.state(), await colorNow()) };
      if (!PARTS.includes(of)) return refuse(`\`of\` is one of ${PARTS.join(', ')}`); return { text: await partOf(of, { ch, clothes, page }) };
    },
    async do({ steps } = /** @type {any} */ ({}), who = 'Agent', _app = null, tell = undefined) {
      const why = shut(); if (why) return refuse(why);
      if (!Array.isArray(steps) || !steps.length || steps.length > MOST) return refuse(`\`steps\` is a list of 1 to ${MOST} steps, each such as { "do": "wear", "what": "Hoodie" }`);
      if (steps.some((s) => s?.do === 'undo')) {
        if (steps.length > 1) return refuse('`undo` goes alone in a call: it takes back your whole last call'); const last = ch.history.undo.at(-1);
        if (!last?.startsWith(`${who}: `)) return refuse(last ? `The last step, “${last}”, is the person’s own: only they undo it` : 'There is nothing to undo');
        store.undo(); await page.shown(); return { text: `“${last.slice(who.length + 2)}” is undone.` };
      }
      let done = /** @type {any[]} */ ([]);
      const r = await changing(who, () => `${who}: ${upper(done[0].name)}${done.length > 1 ? ` and ${done.length - 1} more` : ''}`, async () => { const x = await runSteps(steps, { store, clothes, page, ch, now: () => null }, tell); done = x.done; return x; });
      return { text: doneText(r), ...(r.failed && !r.done.length ? { refused: true } : {}) };
    },
    async look({ views = USUAL, size } = /** @type {any} */ ({})) {
      const why = shut(); if (why) return refuse(why);
      if (!Array.isArray(views) || !views.length || views.length > VIEWS) return refuse(`\`views\` is a list of 1 to ${VIEWS} views`);
      await page.shown(); const all = views.map((/** @type {any} */ v) => viewOf(v, { whereIs: page.whereIs, ch })), none = bare(ch), width = Math.round(Math.min(900, Math.max(200, Number(size) || (all.length > 3 ? 340 : all.length > 1 ? 420 : 700))));
      const picture = await sheetOf(page.shots, all, { width, plain: !!none.length, mood: page.mood }); page.mood(undefined);
      return { picture, text: `${listed(all.map((v) => v.name))}. “left” is seen from her own left.${none.length ? ` ${bareSaid(none)}, so her body is drawn as a plain mannequin’s.` : ''}` };
    },
    /** What is wrong with her, and whether her file keeps to the format. */
    async check(_given, _who, _app, tell) {
      const why = shut(); if (why) return refuse(why); const wrong = /** @type {string[]} */ ([]), none = bare(ch);
      if (none.length) wrong.push(bareSaid(none));
      if (ch.hair) { const r = await store.hairClearance(); if (r?.inside) wrong.push(`${many(r.inside, 'point')} of her hair ${r.inside === 1 ? 'is' : 'are'} in her head, up to ${said(r.deepest * 1000)} mm. { "do": "hair", "clear": true } brings the hair out`); }
      const note = ch.hair ? '' : '\nNote: she has no hair.';
      for (const l of ch.left) wrong.push(`${l.name} is in her closet and not on her${l.by ? `: ${l.by.name} took its place` : ''}`);
      tell?.(1, 2, 'her file');
      const f = await store.fileNow(), named = (/** @type {string} */ id) => ch.clothes.find((/** @type {any} */ c) => c.id === id)?.name ?? 'hat';
      // what is seen in the finished file: skin under her clothes is left out of it (VRMX-A D37), a spot that has come through them too
      for (const s of skinOutside(f.avatar)) if (s.cm2 > SPECK) wrong.push(`Her skin comes through the ${named(s.item)}, about ${said(s.cm2)} cm² of it, ${s.at[2] < 0 ? 'at her back' : 'in front'}, ${Math.round(s.at[1] * 100)} cm up. Look near, and take another cut: \`size\` hardly moves it`);
      if (ch.hair) for (const h of hairThroughHats(f.avatar)) if (h.points > STRAY) wrong.push(`Her hair comes through the ${named(h.item)} at ${many(h.points, 'point')}. The hair under a hat is pressed down, so this hat keeps it from that or sits too low for it. Look near, and if it shows, take the hat off with { "do": "off", "what": "${named(h.item)}" }, or tell the person if they asked for it`);
      for (const p of f.problems) wrong.push(`Her file: ${p.message}${p.where ? ` (${p.where})` : ''}`);
      const head = `“${ch.name}”, ${many(wornNow(ch).length, 'thing')} worn, ${said(f.bytes.length / 1048576)} MB.`;
      return { text: wrong.length ? [`${head} ${many(wrong.length, 'thing is', 'things are')} to see to:`, ...wrong.map((t) => `- ${t}`)].join('\n') : `${head} Good: she is dressed, no hair is in her head, no skin shows through her clothes, and her file keeps to its format (VRMX-A).${note}` };
    },
    may({ name = '' } = /** @type {any} */ ({})) {
      const why = wait() ?? (/\.vrmxa$/i.test(name) ? loses() : ch.closetLock ? `what she wears can’t be changed here: ${ch.closetLock}` : null);
      return why ? refuse(why) : { endings: ['vrmxa', 'vrmxw'], text: '' };
    },
    async import({ name = '', url, kind, ...more } = /** @type {any} */ ({}), who = 'Agent') {
      const why = wait(); if (why) return refuse(why);
      if (kind === 'eyes') { // no file: a design as the host's Eye Designer hands it over
        if (!ch.open) await page.begin({ name: 'Untitled', body: null });
        await changing(who, () => `${who}: Eyes “${name}”`, async () => { await store.setEyePreset('both', await page.bringEyes({ name, id: more.id ?? name, preset: more.preset, icon: more.icon, ...more.data })); });
        return { text: `She has the eyes “${name}” now, both of hers.` };
      }
      const read = await fetch(url), bytes = new Uint8Array(await read.arrayBuffer());
      if (/\.vrmxa$/i.test(name)) { const lost = loses(); if (lost) return refuse(lost); const r = await page.openFile(bytes, name); return r.ok ? { text: `“${ch.name}” is open.\n${summary(ch, page.state(), await colorNow())}` } : refuse(`${name} can’t be opened: ${r.error ?? ch.error}`); }
      if (!/\.vrmxw$/i.test(name)) return refuse('The Avatar Editor takes a character (.vrmxa) or something to wear (.vrmxw)');
      if (!ch.open) await page.begin({ name: 'Untitled', body: null });
      const source = name.replace(/\.vrmxw$/i, ''), hair = (await store.slotOf(bytes, source)) === 'hair';
      const on = await changing(who, () => `${who}: Wear ${source}`, async () => (hair ? store.wearHair(bytes, { source }) : store.wearItems([bytes], { source })));
      const it = hair ? ch.hair?.name : ch.clothes.find((/** @type {any} */ c) => c.id === on.ids[0])?.name; return { text: `She wears “${it}” now${hair ? ', as her hair' : ''}.` };
    },
    /** As she is now. The file is the person's to keep: nothing is saved here until the host says that it was (kept). */
    async export({ format = 'character' } = /** @type {any} */ ({})) {
      const why = shut(); if (why) return refuse(why);
      if (format === 'vrm') { const r = await store.exportVrm({ download: false }); ch.notice = ''; return { file: { name: r.fileName, base64: base64(r.bytes) }, words: `the character “${ch.name}” as a VRM, for other apps`, note: r.notes.join(' '), text: r.leavesOut.length ? `A VRM can’t carry: ${listed(r.leavesOut)}.` : '' }; }
      const is = store.asItIs(), f = await store.fileNow(); handed = { is, format };
      return { file: { name: f.fileName, base64: base64(f.bytes) }, words: `the character “${ch.name}”`, note: '', kept: true, text: f.problems.length ? `Her file isn’t in order: ${listed(f.problems.map((/** @type {any} */ p) => p.message), 3)}` : '' };
    },
    /** The person has kept the file: if she is still as she was then, she is saved. */
    async kept({ format, name } = /** @type {any} */ ({})) {
      const h = handed; handed = null; if (!h || h.format !== format || !store.stillIs(h.is) || page.state().busy) return { text: '' };
      await store.saveCharacter({ hand: async () => ({ saved: true, name }) }); return { text: '' };
    },
  });
  return async (/** @type {string} */ tool, /** @type {any} */ given, /** @type {string} */ who, /** @type {any} */ app, /** @type {any} */ tell) => {
    const fn = tools[tool]; if (!fn) return refuse(`the Avatar Editor has no tool ${tool}`);
    try { await page.ready(); return await fn(given ?? {}, who || 'Agent', app, tell); } catch (e) { const t = /** @type {any} */ (e)?.message ?? String(e); console.info('[avatar] an agent’s', tool, e); return refuse(upper(t)); }
  };
}
