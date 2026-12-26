// Scenes for an AI agent, through whoever shows the page (VRMX Studio's door for agents; docs/scene/HOST.md). It furnishes the scene that is open, beside the person, who sees everything as it happens:
// one call is one step of undo with the agent's name on it, it undoes only its own, and nothing is closed, saved over or asked. Nothing here waits for a frame: an agent's own window mostly covers this one.
//
//   createAgent({ kit, page }) → (tool, given, who, app, tell) => { text } | { picture: base64, text } | { refused: true, text } …: what every module of the page gives a host for agents (docs/AGENTS.md). It never throws: what
//   is wrong is told in words. How to furnish well is in ../../agent/furnishing-scenes, and what is told of the tools in ../../agent/module.json
//   the tools: status, list { filter, name, short }, open { name, new, start: { place, settings } }, read { id }, do { steps }, look { views, look, size, marks, character }, check { walk, stop }, save { name }, export
//   for a file the host asks the person for, or another module hands over: may { name } → { endings }, before anybody is asked, and import { name, url }: from then on it is a model like the others, or, a character's, who walks here
//   app: { author: who the person is to be named as, '' while they haven't said, library: whether there is one }; tell(done, of, words): how far it is
//   kit: useFurnish's; page: { scenes, state, who, bring, somebody, begin, open, stage, save, picture, base64 }
/** @typedef {(done: number, of: number | null, words: string) => void} Tell */
import { Vector3 } from 'three';
import { doneText, modelsText, readText, thingText, troubles } from './report.js';
import { find, listed, modelOf, runSteps, said, settingSaid } from './steps.js';
import { sheetOf, viewOf } from './views.js';
import { LOOKS } from '../stage/looks.js';
import { HEARD, PLACED } from '../edit/furnish.js';
import { roomOf } from '../edit/room.js';

/** So many steps in one call, and so many views in one picture. */
const MOST = 60, VIEWS = 8, WAYS = 12;
/** Those that only read: they wait for no other. */
export const BESIDE = ['status', 'list', 'read'];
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
  const nothing = 'No scene is open. `studio_open` opens one that is there, or begins one with `new`.';
  /** Told while there is time to ask, and not first when a finished scene is to be saved. A host that says nothing about it asks by itself. */
  const madeBy = 'The person hasn’t said yet who their scenes are by, which is written into each file. They say it once, with File › Made By… while Scenes is open.', unnamed = (/** @type {any} */ app) => (app?.author === '' ? `\n\n${madeBy} Until then nothing can be saved or exported, so tell them now.` : '');
  const unsaved = () => (page.state().unsaved ? `“${kit.f.doc.name}” has changes that aren’t saved, and they would be lost. Save it with \`studio_save\`, or ask the person to save it.` : null);
  const about = () => ({ f: kit.f, world: kit.world, unsaved: page.state().unsaved, mine: page.state().mine, seen: page.seen?.() ?? null });
  /** What a thing was made from isn't there any more: a draft that was deleted, or a model of the Library. */
  const goneFrom = (/** @type {any} */ made) => !kit.models().some((/** @type {any} */ m) => m.id === made.model);
  const sizeSaid = (/** @type {number[] | undefined} */ size) => (size ? ` It is ${size.map(said).join(' × ')} m (wide, high, deep).` : '');

  const packed = async (/** @type {string[]} */ authors, /** @type {Uint8Array | null} */ thumbnail, /** @type {boolean} */ small = true) => { const name = kit.f.doc.name, { bytes } = await kit.f.pack({ name, authors, thumbnail, packed: small }); return { file: { name: `${name.replace(/[/\\:*?"<>|]+/g, ' ').trim() || 'Scene'}.vrmxs`, base64: await page.base64(bytes) } }; };

  /** Somebody for a picture: { name, at, turn, facing, sit, seat }. What is wrong is told in words. */
  async function guestOf(/** @type {any} */ c) {
    const no = (/** @type {string} */ t) => { throw new Error(t); }, world = kit.world, KEYS = ['name', 'at', 'turn', 'facing', 'sit', 'seat'], who = page.who();
    if (!c || typeof c !== 'object' || Array.isArray(c)) no('`character` is such as { "sit": "sofa" } or { "at": [1, 0.5], "facing": "counter" }'); const odd = Object.keys(c).find((k) => !KEYS.includes(k)); if (odd) no(`\`character\` doesn’t take \`${odd}\`. It takes: ${KEYS.join(', ')}`);
    const id = who.byName(c.name === undefined ? undefined : String(c.name)); if (!id) no(`there is no character called ${JSON.stringify(c.name)} here. There are: ${listed(who.names)}. Another comes over from the Avatar with \`studio_send\``);
    const numbers = (/** @type {any} */ v, /** @type {number[]} */ of) => Array.isArray(v) && of.includes(v.length) && v.every((n) => Number.isFinite(n) && Math.abs(n) <= 1000);
    if (c.sit !== undefined) {
      if (c.at !== undefined || c.turn !== undefined || c.facing !== undefined) no('who sits looks where the seat does: `sit` goes without `at`, `turn` and `facing`');
      const n = find(world, String(c.sit)), many = n.manifest?.seat?.points?.length ?? 0, seat = c.seat ?? 1; if (!many) { const can = world.things.filter((/** @type {any} */ t) => t.manifest?.seat?.points?.length); no(`nobody can sit on ${n.id}. There are: ${listed(can.map((/** @type {any} */ t) => t.id))}`); }
      if (!Number.isInteger(seat) || seat < 1 || seat > many) no(`${n.id} has ${many === 1 ? 'one seat' : `${many} seats: \`seat\` is 1 to ${many}`}`);
      const g = await page.somebody(id, { sit: n.id, seat }); return { ...g, told: `${g.name} sits on ${n.id}${many > 1 ? `, seat ${seat} of ${many}` : ''}` };
    }
    if (c.seat !== undefined) no('`seat` goes with `sit`'); if (c.at === undefined && (c.turn !== undefined || c.facing !== undefined)) no('`turn` and `facing` go with `at`'); if (c.at !== undefined && !numbers(c.at, [2, 3])) no('`at` is [x, z] on the floor, or [x, y, z] in meters');
    if (c.turn !== undefined && c.facing !== undefined) no('it is `turn` or `facing`, not both'); if (c.turn !== undefined && !Number.isFinite(c.turn)) no('`turn` is a number of degrees'); let facing = null;
    if (c.turn !== undefined) { const a = (c.turn * Math.PI) / 180; facing = new Vector3(Math.sin(a), 0, Math.cos(a)); }
    if (c.facing !== undefined) { if (typeof c.facing !== 'string' && !numbers(c.facing, [2])) no('`facing` is something in the scene, or [x, z]'); const to = typeof c.facing === 'string' ? find(world, c.facing) : null, p = to ? (to.model ? world.boxOf(to).getCenter(new Vector3()) : to.object3d.getWorldPosition(new Vector3())) : new Vector3(c.facing[0], 0, c.facing[1]); facing = new Vector3(p.x - c.at[0], 0, p.z - c.at.at(-1)); }
    const g = await page.somebody(id, { at: c.at ?? null, facing }), [x, y, z] = g.stands;
    return { ...g, told: `${g.name} stands at ${said(x)}, ${said(y)}, ${said(z)}${g.off ? ', not where you wanted, for something was in the way there' : ''}${g.within.length ? `. That is inside of ${listed(g.within)}: take a place that is free` : g.off ? '. Take a place that is free' : ''}` };
  }

  const tools = /** @type {Record<string, Function>} */ ({
    /** What is open, in a line. */
    async status() { const s = page.state(); return { text: `${kit.f ? `“${kit.f.doc.name}” is open${s.unsaved ? ', with changes that aren’t saved' : ''}, ${kit.world.things.length} things` : 'no scene is open'}${s.busy ? `; still at it: ${s.busy}` : s.asks ? `; the person is asked “${s.asks}”` : s.walking ? `; the person walks through it as ${page.who().name}` : ''}` }; },
    /** short: without the models. name: one model closer */
    async list({ filter = '', name, short } = /** @type {any} */ ({}), _who, app) {
      await kit.refreshModels(); const models = kit.models();
      if (name) {
        const m = modelOf(models, String(name)), settings = await kit.settingsFor(m.id);
        return { text: `${m.name}${m.about ? `: ${m.about}${/[.!?]$/.test(m.about) ? '' : '.'}` : ''}${m.place ? ' It is a place: a scene begins with it.' : ''}\n${settings?.length ? `Its settings, for \`add\`, \`set\` and as \`start\` of a new scene:\n${settings.map((/** @type {any} */ s) => `- ${settingSaid(s)}`).join('\n')}` : 'It has no settings.'}${sizeSaid(m.size)}` };
      }
      const s = page.state(), scenes = page.scenes(), of = (/** @type {string} */ k) => scenes.filter((/** @type {any} */ c) => String(c.id).startsWith(k)).map((/** @type {any} */ c) => (c.about ? `${c.name} (${c.about})` : c.name)), there = [kit.f ? `Open: “${kit.f.doc.name}”${s.unsaved ? ', with changes that aren’t saved' : ''}, ${kit.world.things.length} things.` : nothing, '', `Scenes, the person’s own: ${listed(of('yours:'))}`, `Scenes, ready-made: ${listed(of('ready:'))}`, `Characters, for a picture with \`scene_look\`: ${listed(page.who().names)}. ${page.who().name} is the one who walks when the person does`];
      return { text: [...there, ...(short ? [`Models that can be put in: ${models.length}. With \`module\`: "scene" they are listed`] : ['', `## Models that can be put in${filter ? `, with “${filter}”` : ''}`, modelsText(models, String(filter))])].join('\n') + unnamed(app) };
    },
    async open({ name, new: fresh = false, start } = /** @type {any} */ ({}), _who, app) {
      const why = wait() ?? (kit.f ? unsaved() : null); if (why) return refuse(why);
      if (fresh) {
        const { place, settings } = start ?? {}; await kit.refreshModels(); const models = kit.models(), card = place ? modelOf(models, String(place)) : null;
        if (start && !place) return refuse('`start` is { "place": "Room", "settings": { … } }: a model that is a place, and its settings');
        if (card && !card.place) return refuse(`${card.name} is no place to begin with. There are: ${listed(models.filter((/** @type {any} */ m) => m.place).map((/** @type {any} */ m) => m.name))}. Leave \`start\` out for bare ground`);
        if (card && settings) { const has = (await kit.settingsFor(card.id)) ?? [], odd = Object.keys(settings).find((k) => !has.some((/** @type {any} */ h) => h.name === k)); if (odd) return refuse(`${card.name} has no setting \`${odd}\`. It has: ${has.map(settingSaid).join('; ')}`); }
        const r = await page.begin(card?.id ?? null, texts(settings), String(name ?? '').trim().slice(0, 60) || undefined); if (!r?.ok) return refuse(r?.failed ?? 'It didn’t come up'); return { text: readText(about()) + unnamed(app) };
      }
      if (!name) return refuse('`name` says which scene. With `new` it is a new one');
      const all = page.scenes(), by = all.filter((/** @type {any} */ s) => s.about && ` ${s.about} `.toLowerCase().includes(` ${String(name).toLowerCase()} `)), c = all.find((/** @type {any} */ s) => s.id === name) ?? all.find((/** @type {any} */ s) => same(s.name, String(name))) ?? (by.length === 1 ? by[0] : undefined); if (!c) return refuse(`There is no scene called ${JSON.stringify(name)}. There are: ${listed(all.map((/** @type {any} */ s) => s.name))}. With \`new\` it is a new one`);
      const r = await page.open(c.id); return r?.ok ? { text: readText(about()) + unnamed(app) } : refuse(r?.failed ?? 'It couldn’t be opened');
    },
    async read({ id } = {}) {
      if (!kit.f) return refuse(nothing); if (!id) return { text: readText(about()) };
      const n = find(kit.world, String(id)), made = kit.f.madeFrom(n.id); let settings = null; if (made && !made.piece) { await kit.refreshModels(); try { settings = goneFrom(made) ? 'gone' : await kit.settingsFor(made.model, made.settings, made.sliders ?? {}); } catch { /* it can’t be made just now: it stays as it is */ } }
      return { text: thingText(about(), n, settings) };
    },
    async do({ steps } = /** @type {any} */ ({}), who = 'Agent', _app, tell) {
      const why = !kit.f ? nothing : wait(); if (why) return refuse(why);
      if (!Array.isArray(steps) || !steps.length || steps.length > MOST) return refuse(`\`steps\` is a list of 1 to ${MOST} steps, each such as { "do": "add", "model": "Chair", "at": [1, 0.5], "turn": 90 }`);
      if (steps.some((s) => s?.do === 'undo')) {
        if (steps.length > 1) return refuse('`undo` goes alone in a call: it takes back your whole last call'); const last = kit.f.history.undo;
        if (!last?.startsWith(`${who}: `)) return refuse(last ? `the last step, “${last}”, is the person’s own: only they undo it` : 'there is nothing to undo');
        kit.f.undo(); return { text: `“${last.slice(who.length + 2)}” is undone.` };
      }
      if (steps.some((s) => s?.do === 'add')) await kit.refreshModels();
      const r = await runSteps(steps, kit, who, tell); return { text: doneText(about(), r), ...(r.failed && !r.done.length ? { refused: true } : {}) };
    },
    async look({ views, look, size, marks, character } = {}) {
      const why = !kit.f ? nothing : wait(); if (why) return refuse(why); if (!kit.world.things.length) return refuse('there is nothing in the scene to look at yet');
      if (views !== undefined && (!Array.isArray(views) || !views.length || views.length > VIEWS)) return refuse(`\`views\` is a list of 1 to ${VIEWS} views`);
      if (look !== undefined && !LOOKS.includes(look)) return refuse(`there is no look ${JSON.stringify(look)}. There are: ${LOOKS.join(', ')}`);
      const guest = character === undefined ? null : await guestOf(character);
      try {
      const asked = views ?? (guest ? ['character'] : roomOf(kit.world) ? ['above', 'entrance', 'front-left', 'back-right'] : ['above', 'outside']), width = Math.round(Math.min(1000, Math.max(240, Number(size) || (asked.length > 4 ? 480 : asked.length > 1 ? 640 : 900))));
      const all = asked.map((/** @type {any} */ v) => viewOf(kit.world, v, 1 / 0.72, guest)), { picture, without } = await sheetOf(page.stage(), kit.world, all, { width, look, marks: marks !== false, guest: guest?.object ?? null });
      return { picture, text: `${all.map((/** @type {any} */ v) => v.name).join(', ')}${all.some((/** @type {any} */ v) => v.above) && marks !== false ? '. From above: a line every meter, x in yellow along the front, z in blue at the left, an orange dot in the middle of every thing' + (without ? `. ${without} of them had no room for a name: a larger \`size\`, or one thing from close by` : '') : ''}${guest ? `. ${guest.told}` : ''}` };
      } finally { guest?.dispose(); }
    },
    /** Under a new name, or over the scene it made itself (`agent` on its card): the host takes that mark away when somebody else saves it, and it isn't given to one that somebody else has worked on. */
    async save({ name } = /** @type {any} */ ({}), who = 'Agent', app) {
      const why = !kit.f ? nothing : wait() ?? (app?.library === false ? 'The person hasn’t chosen a working folder yet, which is where the Library is (VRMX Studio › Settings…)' : app?.author === '' ? `${madeBy} Ask them to, and try again then` : null); if (why) return refuse(why); const given = String(name ?? '').trim(), all = page.scenes(), here = all.find((/** @type {any} */ s) => s.id === page.state().card), own = here?.agent === who;
      const theirs = (/** @type {any} */ c) => `“${c.name}” is ${c.agent ? `a scene ${c.agent} made` : 'the person’s: they saved it or worked on it themselves'}, so only they save over it. Ask them to press Save, or take another name`;
      if (!given && !own) return refuse(here?.kind === 'yours' ? theirs(here) : '`name` says what it is to be called, 1 to 60 letters');
      const over = own && (!given || same(given, here.name)), to = given || kit.f.doc.name; if (to.length > 60) return refuse('`name` has 60 letters at most');
      const there = all.find((/** @type {any} */ s) => same(s.name, to) && !(over && s === here));
      if (there) return refuse(there === here && here.kind === 'yours' ? theirs(here) : there.agent === who ? `there is a scene called “${to}” already. You made it, but it isn’t the one that is open: take another name, or open it first`
        : `there is a scene called “${to}” already, and nothing of the person’s is saved over: take another name, or ask the person to save theirs`);
      const others = kit.f.othersThan(who), was = kit.f.doc.name; if (!over) kit.rename(to); const r = await page.save({ over, by: who, agent: others ? undefined : who });
      if (r?.saved) return { text: `${over ? `“${r.saved}” is saved again, over what you saved before` : `Saved in the person’s Library as “${r.saved}”, with a copy of everything in it`}. It stays open. ${others ? 'The person has worked on it by hand as well, so from now on it is theirs: only they save over it' : 'You can save it again, over itself, until the person works on it or saves it'}.` };
      kit.rename(was); return refuse(r?.failed ? `It wasn’t saved: ${r.failed}` : 'It wasn’t saved: the person hasn’t said who makes their models and scenes. They are asked when they save one themselves');
    },
    /** Whether a file of this name could be put in just now. */
    async may({ name = '' } = {}) {
      const ext = String(name).split('.').pop()?.toLowerCase() ?? '';
      if (ext === 'vrmxa') { const why = wait(); return why ? refuse(why) : { text: '', endings: ['vrmxa'] }; }
      if (ext === 'vrmxs') return refuse('that is a scene of its own. Ask the person to open it, with File › Open Scene File…');
      if ([...HEARD, 'mp3', 'm4a', 'aac', 'ogg'].includes(ext)) return refuse('a sound is something the person adds themselves, in Scenes under Light and Sound');
      if (!PLACED.includes(ext)) return refuse(`a scene takes ${PLACED.map((e) => `.${e}`).join(', ')}, and a character as .vrmxa, not ${JSON.stringify(name)}`);
      const why = !kit.f ? nothing : wait(); return why ? refuse(why) : { text: '', endings: [...PLACED, 'vrmxa'] };
    },
    async import({ name = '', url } = /** @type {any} */ ({})) {
      if (/\.vrmxa$/i.test(String(name))) { const p = await page.bring(new Uint8Array(await (await fetch(String(url))).arrayBuffer()), String(name)); return { text: `${p.name} is the one who walks through the scenes from now on, and can be in your pictures: \`scene_look\` with { "character": { "sit": "sofa" } }. Nothing of her is saved into a scene.${p.note ? ` ${p.note}` : ''}` }; }
      if (!kit.f) return refuse(nothing); const { card, manifest, plain } = await kit.bring(String(name), String(url)), by = [manifest?.meta?.authors ?? []].flat().map(String).join(', ');
      return { text: `“${card.name}” can be put in now: { "do": "add", "model": ${JSON.stringify(card.name)} }.${sizeSaid(card.size)}${plain ? ' It is a plain model: it has no collision shapes, so in a game one walks through it, and nobody can use it or sit on it.' : ''}${by ? ` It is by ${by}${manifest.meta.allowRedistribution === true ? ', and may be passed on' : '. They haven’t said that it may be passed on, which the person is told before an export'}.` : ' It doesn’t say whose it is or whether it may be passed on: the person has to know that before an export.'}` };
    },
    /** The scene as a file, for the host to try out with a character: what it finds itself is told with it. */
    async check({ walk, stop } = /** @type {any} */ ({})) {
      const why = !kit.f ? nothing : wait(); if (why) return refuse(why); const asked = /** @type {any} */ ({});
      for (const [key, ways] of [['walk', walk], ['stop', stop]]) { if (ways === undefined) continue; if (!Array.isArray(ways) || ways.length > WAYS || ways.some((w) => typeof w !== 'string' || w.length > 1000)) return refuse(`\`${key}\` is a list of up to ${WAYS} ways, each a text such as "0,1.5/2,0"`); asked[key] = ways; }
      const way = kit.world.entrance(); if (!way) return refuse('Nobody has said where one comes in, so she can’t start. Say it with `scene_do` and `entrance`.');
      const { file } = await packed(kit.f.doc.meta?.authors?.length ? kit.f.doc.meta.authors : ['Preview'], null, false); return { file, try: { name: kit.f.doc.name, asked: { ...asked, from: [way.at.x, way.at.z] }, wrong: troubles(kit.world) }, text: '' };
    },
    /** As it is now, so that what the person agrees to is what is written. */
    async export(_given, _who, app) {
      const why = !kit.f ? nothing : wait() ?? (app?.author === '' ? `${madeBy} Ask them to, and try again then` : null); if (why) return refuse(why);
      const authors = app?.author ? kit.authorsWith(app.author) : kit.f.doc.meta?.authors ?? [], held = kit.f.held(authors), { file } = await packed(authors, await page.picture());
      return { file, words: `the scene “${kit.f.doc.name}” with everything in it`, note: held.length ? `It holds things whose makers haven’t said that they may be passed on: ${held.slice(0, 6).map((/** @type {any} */ h) => `${h.name} by ${h.by}`).join(', ')}.` : '', text: '' };
    },
  });
  return async (/** @type {string} */ tool, /** @type {any} */ given, /** @type {string} */ who, /** @type {any} */ app, /** @type {Tell | undefined} */ tell) => {
    const fn = tools[tool]; if (!fn) return refuse(`Scenes has no tool ${tool}`);
    try { return await fn(given ?? {}, who || 'Agent', app, tell); } catch (e) { const t = /** @type {any} */ (e)?.message ?? String(e); console.info('[scene] an agent’s', tool, e); return refuse(t.charAt(0).toUpperCase() + t.slice(1)); }
  };
}
