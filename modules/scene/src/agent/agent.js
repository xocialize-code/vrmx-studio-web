// Scenes for an AI agent, through whoever shows the page (VRMX Studio's door for agents; docs/scene/HOST.md). It furnishes the scene that is open, beside the person, who sees everything as it happens:
// one call is one step of undo with the agent's name on it, it undoes only its own, and nothing is closed, saved over or asked. Nothing here waits for a frame: an agent's own window mostly covers this one.
//
//   createAgent({ kit, page }) → (tool, given, who) => { text } | { picture: base64, text } | { refused: true, text }. It never throws: what is wrong is told in words.
//   how to furnish well is in ../../agent/furnishing-scenes, which a host hands to the agent before the first call
//   the tools: list { filter, model }, new { name, place, settings }, open { name }, read { id }, build { steps }, look { views, look, size, marks }, save { name }
//   for a file the host asks the person for: may { name } → { endings }, before anybody is asked, and bring { name, url }: from then on it is a model like the others
//   and for the host itself: pack { author, picture } → { name, base64, from: [x, z] | null, held, wrong }: the scene as a file, to check it or to export it
//   kit: useFurnish's; page: { scenes, state, begin, open, stage, save, picture, base64 }
import { doneText, modelsText, readText, thingText, troubles } from './report.js';
import { find, listed, modelOf, runSteps, said, settingSaid } from './steps.js';
import { sheetOf, viewOf } from './views.js';
import { LOOKS } from '../stage/looks.js';
import { HEARD, PLACED } from '../edit/furnish.js';
import { roomOf } from '../edit/room.js';

/** So many steps in one call, and so many views in one picture. */
const MOST = 60, VIEWS = 8;
const same = (/** @type {string} */ a, /** @type {string} */ b) => a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'base' }) === 0;
const texts = (/** @type {any} */ s) => Object.fromEntries(Object.entries(s ?? {}).map(([k, v]) => [k, String(v)]));

export function createAgent({ kit, page }) {
  const refuse = (/** @type {string} */ text) => ({ refused: true, text });
  /** Why an agent has to wait, in words, or null. */
  function wait() {
    const s = page.state();
    if (s.busy) return `Scenes is still at it: ${s.busy} Try again in a moment.`;
    if (s.asks) return `The person is being asked something in Scenes (“${s.asks}”). Wait until they have answered.`;
    if (s.walking) return 'The person is walking through the scene. Ask them to stop, or wait.';
    if (s.held) return 'The person is moving something just now. Try again in a moment.';
    return null;
  }
  const nothing = 'No scene is open. `scene_new` begins one, `scene_open` opens one that is there.';
  const unsaved = () => (page.state().unsaved ? `“${kit.f.doc.name}” has changes that aren’t saved, and they would be lost. Save it with \`scene_save\`, or ask the person to save it.` : null);
  const about = () => ({ f: kit.f, world: kit.world, unsaved: page.state().unsaved, mine: page.state().mine, seen: page.seen?.() ?? null });
  /** What a thing was made from isn't there any more: a draft that was deleted, or a model of the Library. */
  const goneFrom = (/** @type {any} */ made) => !kit.models().some((/** @type {any} */ m) => m.id === made.model);
  const sizeSaid = (/** @type {number[] | undefined} */ size) => (size ? ` It is ${size.map(said).join(' × ')} m (wide, high, deep).` : '');

  const tools = {
    async list({ filter = '', model } = {}) {
      await kit.refreshModels(); const models = kit.models();
      if (model) {
        const m = modelOf(models, String(model)), settings = await kit.settingsFor(m.id);
        return { text: `${m.name}${m.about ? `: ${m.about}${/[.!?]$/.test(m.about) ? '' : '.'}` : ''}${m.place ? ' It is a place: a scene begins with it.' : ''}\n${settings?.length ? `Its settings, for \`add\`, \`set\` and \`scene_new\`:\n${settings.map((/** @type {any} */ s) => `- ${settingSaid(s)}`).join('\n')}` : 'It has no settings.'}${sizeSaid(m.size)}` };
      }
      const s = page.state(), scenes = page.scenes(), of = (/** @type {string} */ k) => scenes.filter((/** @type {any} */ c) => String(c.id).startsWith(k)).map((/** @type {any} */ c) => c.name);
      return { text: [kit.f ? `Open: “${kit.f.doc.name}”${s.unsaved ? ', with changes that aren’t saved' : ''}, ${kit.world.things.length} things.` : nothing, '', '## Scenes', `- the person’s own: ${listed(of('yours:'))}`, `- ready-made: ${listed(of('ready:'))}`, '', `## Models that can be put in${filter ? `, with “${filter}”` : ''}`, modelsText(models, String(filter))].join('\n') };
    },
    async new({ name, place, settings } = {}) {
      const why = wait() ?? (kit.f ? unsaved() : null); if (why) return refuse(why);
      await kit.refreshModels(); const models = kit.models(), card = place ? modelOf(models, String(place)) : null;
      if (card && !card.place) return refuse(`${card.name} is no place to begin with. There are: ${listed(models.filter((/** @type {any} */ m) => m.place).map((/** @type {any} */ m) => m.name))}. Leave \`place\` out for bare ground`);
      if (card && settings) { const has = (await kit.settingsFor(card.id)) ?? [], odd = Object.keys(settings).find((k) => !has.some((/** @type {any} */ h) => h.name === k)); if (odd) return refuse(`${card.name} has no setting \`${odd}\`. It has: ${has.map(settingSaid).join('; ')}`); }
      const r = await page.begin(card?.id ?? null, texts(settings), String(name ?? '').trim().slice(0, 60) || undefined); if (!r?.ok) return refuse(r?.failed ?? 'It didn’t come up'); return { text: readText(about()) };
    },
    async open({ name } = {}) {
      const why = wait() ?? (kit.f ? unsaved() : null); if (why) return refuse(why); if (!name) return refuse('`name` says which scene');
      const all = page.scenes(), c = all.find((/** @type {any} */ s) => s.id === name) ?? all.find((/** @type {any} */ s) => same(s.name, String(name))); if (!c) return refuse(`There is no scene called ${JSON.stringify(name)}. There are: ${listed(all.map((/** @type {any} */ s) => s.name))}`);
      const r = await page.open(c.id); return r?.ok ? { text: readText(about()) } : refuse(r?.failed ?? 'It couldn’t be opened');
    },
    async read({ id } = {}) {
      if (!kit.f) return refuse(nothing); if (!id) return { text: readText(about()) };
      const n = find(kit.world, String(id)), made = kit.f.madeFrom(n.id); let settings = null; if (made && !made.piece) { await kit.refreshModels(); try { settings = goneFrom(made) ? 'gone' : await kit.settingsFor(made.model, made.settings, made.sliders ?? {}); } catch { /* it can’t be made just now: it stays as it is */ } }
      return { text: thingText(about(), n, settings) };
    },
    async build({ steps } = {}, who = 'Agent') {
      const why = !kit.f ? nothing : wait(); if (why) return refuse(why);
      if (!Array.isArray(steps) || !steps.length || steps.length > MOST) return refuse(`\`steps\` is a list of 1 to ${MOST} steps, each such as { "do": "add", "model": "Chair", "at": [1, 0.5], "turn": 90 }`);
      if (steps.some((s) => s?.do === 'undo')) {
        if (steps.length > 1) return refuse('`undo` goes alone in a call: it takes back your whole last call'); const last = kit.f.history.undo;
        if (!last?.startsWith(`${who}: `)) return refuse(last ? `the last step, “${last}”, is the person’s own: only they undo it` : 'there is nothing to undo');
        kit.f.undo(); return { text: `“${last.slice(who.length + 2)}” is undone.` };
      }
      if (steps.some((s) => s?.do === 'add')) await kit.refreshModels();
      const r = await runSteps(steps, kit, who); return { text: doneText(about(), r), ...(r.failed && !r.done.length ? { refused: true } : {}) };
    },
    async look({ views, look, size, marks } = {}) {
      const why = !kit.f ? nothing : wait(); if (why) return refuse(why); if (!kit.world.things.length) return refuse('there is nothing in the scene to look at yet');
      if (views !== undefined && (!Array.isArray(views) || !views.length || views.length > VIEWS)) return refuse(`\`views\` is a list of 1 to ${VIEWS} views`);
      if (look !== undefined && !LOOKS.includes(look)) return refuse(`there is no look ${JSON.stringify(look)}. There are: ${LOOKS.join(', ')}`);
      const asked = views ?? (roomOf(kit.world) ? ['above', 'entrance', 'front-left', 'back-right'] : ['above', 'outside']), width = Math.round(Math.min(1000, Math.max(240, Number(size) || (asked.length > 4 ? 480 : asked.length > 1 ? 640 : 900))));
      const all = asked.map((/** @type {any} */ v) => viewOf(kit.world, v, 1 / 0.72)), { picture, without } = await sheetOf(page.stage(), kit.world, all, { width, look, marks: marks !== false });
      return { picture, text: `${all.map((/** @type {any} */ v) => v.name).join(', ')}${all.some((/** @type {any} */ v) => v.above) && marks !== false ? '. From above: a line every meter, x in yellow along the front, z in blue at the left, an orange dot in the middle of every thing' + (without ? `. ${without} of them had no room for a name: a larger \`size\`, or one thing from close by` : '') : ''}` };
    },
    /** Under a new name, or over the scene it made itself (`agent` on its card): the host takes that mark away when somebody else saves it, and it isn't given to one that somebody else has worked on. */
    async save({ name } = {}, who = 'Agent') {
      const why = !kit.f ? nothing : wait(); if (why) return refuse(why); const given = String(name ?? '').trim(), all = page.scenes(), here = all.find((/** @type {any} */ s) => s.id === page.state().card), own = here?.agent === who;
      const theirs = (/** @type {any} */ c) => `“${c.name}” is ${c.agent ? `a scene ${c.agent} made` : 'the person’s: they saved it or worked on it themselves'}, so only they save over it. Ask them to press Save, or take another name`;
      if (!given && !own) return refuse(here?.kind === 'yours' ? theirs(here) : '`name` says what it is to be called, 1 to 60 letters');
      const over = own && (!given || same(given, here.name)), to = given || kit.f.doc.name; if (to.length > 60) return refuse('`name` has 60 letters at most');
      const there = all.find((/** @type {any} */ s) => same(s.name, to) && !(over && s === here));
      if (there) return refuse(there === here && here.kind === 'yours' ? theirs(here) : there.agent === who ? `there is a scene called “${to}” already. You made it, but it isn’t the one that is open: take another name, or \`scene_open\` it first`
        : `there is a scene called “${to}” already, and nothing of the person’s is saved over: take another name, or ask the person to save theirs`);
      const others = kit.f.othersThan(who), was = kit.f.doc.name; if (!over) kit.rename(to); const r = await page.save({ over, by: who, agent: others ? undefined : who });
      if (r?.saved) return { text: `${over ? `“${r.saved}” is saved again, over what you saved before` : `Saved in the person’s Library as “${r.saved}”, with a copy of everything in it`}. It stays open. ${others ? 'The person has worked on it by hand as well, so from now on it is theirs: only they save over it' : 'You can save it again, over itself, until the person works on it or saves it'}.` };
      kit.rename(was); return refuse(r?.failed ? `It wasn’t saved: ${r.failed}` : 'It wasn’t saved: the person hasn’t said who makes their models and scenes. They are asked when they save one themselves');
    },
    /** Whether a file of this name could be put in just now. */
    async may({ name = '' } = {}) {
      const ext = String(name).split('.').pop()?.toLowerCase() ?? '';
      if (ext === 'vrmxs') return refuse('that is a scene of its own. Ask the person to open it, with File › Open Scene File…');
      if ([...HEARD, 'mp3', 'm4a', 'aac', 'ogg'].includes(ext)) return refuse('a sound is something the person adds themselves, in Scenes under Light and Sound');
      if (!PLACED.includes(ext)) return refuse(`a scene takes ${PLACED.map((e) => `.${e}`).join(', ')}, not ${JSON.stringify(name)}`);
      const why = !kit.f ? nothing : wait(); return why ? refuse(why) : { text: '', endings: PLACED };
    },
    async bring({ name = '', url } = {}) {
      if (!kit.f) return refuse(nothing); const { card, manifest, plain } = await kit.bring(String(name), String(url)), by = [manifest?.meta?.authors ?? []].flat().map(String).join(', ');
      return { text: `“${card.name}” can be put in now: { "do": "add", "model": ${JSON.stringify(card.name)} }.${sizeSaid(card.size)}${plain ? ' It is a plain model: it has no collision shapes, so in a game one walks through it, and nobody can use it or sit on it.' : ''}${by ? ` It is by ${by}${manifest.meta.allowRedistribution === true ? ', and may be passed on' : '. They haven’t said that it may be passed on, which the person is told before an export'}.` : ' It doesn’t say whose it is or whether it may be passed on: the person has to know that before an export.'}` };
    },
    /** author: whose it is, for a file that goes out; picture: with one of it in the file */
    async pack({ author = null, picture = false } = {}) {
      const why = !kit.f ? nothing : wait(); if (why) return refuse(why); const { f, world } = kit, way = world.entrance(), authors = author ? kit.authorsWith(author) : f.doc.meta?.authors?.length ? f.doc.meta.authors : ['Preview'];
      const { bytes } = await f.pack({ name: f.doc.name, authors, thumbnail: picture ? await page.picture() : null }); return { name: f.doc.name, base64: await page.base64(bytes), from: way ? [way.at.x, way.at.z] : null, held: f.held(authors), wrong: troubles(world), text: '' };
    },
  };
  return async (/** @type {string} */ tool, /** @type {any} */ given, /** @type {string} */ who) => {
    const fn = tools[tool]; if (!fn) return refuse(`Scenes has no tool ${tool}`);
    try { return await fn(given ?? {}, who || 'Agent'); } catch (e) { const t = /** @type {any} */ (e)?.message ?? String(e); console.info('[scene] an agent’s', tool, e); return refuse(t.charAt(0).toUpperCase() + t.slice(1)); }
  };
}
