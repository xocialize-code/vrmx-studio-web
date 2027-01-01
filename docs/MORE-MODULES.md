# More modules

The shell shows the modules of this repository. A host that has more of its own can build them in, without a change here: VRMX Studio on the Mac does.

```bash
VRMX_STUDIO_MODULES=/path/to/notes npm run build
```

`VRMX_STUDIO_MODULES` lists folders, separated by `:`. Their modules come after this repository's, in that order, each with an entry in the selector and the next ⌥ number, unless it stands behind Clothes (below). Without it the page is as it always was.

## What such a folder has

A `studio-module.json` at its top:

```json
{
  "id": "notes",
  "name": "Notes",
  "title": "Notes",
  "icon": "file-text",
  "entry": "src/module.ts",
  "alias": { "@notes": "src" }
}
```

- `id`, `name`, `title` and `icon` are a row of `src/modules.ts`. The icon is one of `src/studio/icons.js`.
- `entry` is a file whose default export is the module's root component, as in `modules/item/src/module.ts`. It draws the whole window and shows the shell's selector in its top row (`src/shell.ts`).
- `alias` is optional: names its own files use for its folders. The names of this repository (`@`, `@hair`, `@avatar`, `@item`, `@vrmxa-core` …) work in it too.

### Files beside the page

A module can bring files that aren't built, such as a program it loads only when it is wanted:

```json
{ "files": { "notes-data": "vendor/data" } }
```

The files of its folder `vendor/data` are then at `notes-data/` next to `index.html`, in the build and in the dev server. The module finds them with `new URL('notes-data/', document.baseURI)`. A folder that isn't there is left out and the build says so, so the module should say what is missing. Hidden files stay out.

### A module that makes clothes

It can stand behind the selector's **Clothes** entry, as the Item Designer does, instead of having one of its own:

```json
{
  "place": "clothes",
  "edits": { "holds": "x-example.notes", "verb": "Edit Notes", "make": "From Notes", "about": "What for, in one line." }
}
```

- `place` is an entry of `src/places.js`; `clothes` is the only one that takes modules.
- `edits` gives the Avatar Editor's Clothes panel a button that starts the module (`make`, with `about` beneath it), and an **Edit** button on each worn item of its making. An item is known by the manifest extension `holds`, in which the module keeps what it needs to open the item again.

### Ready-made clothes for the wardrobe

The Clothes panel shows ready-made garments on cards, by place: tops, skirts, gloves and so on (`modules/avatar/src/wardrobe/catalog.js`). A card can have several cuts. A module adds cuts, and cards of its own, by naming one more file:

```json
{ "wardrobe": "src/wardrobe.js" }
```

Its default export is a list and a maker (`ModuleWardrobe` in `src/modules.ts`):

```js
export default {
  cards: [{ id: 'cape', name: 'Cape', place: 'jackets', after: 'robe', words: 'cloak' }],
  cuts: [{ id: 'long', card: 'cape', name: 'Long', first: true, picture: new URL('./long.png', import.meta.url).href }],
  async make(id, { name, body, worn }) { return { items: [bytes] }; },
};
```

- The file is loaded when the Clothes panel is first shown, and the module itself isn't started. So keep it small and load the maker's code when the first garment is made.
- `make` answers with the finished garment, a `.vrmxw` for the figure that `body` describes, called `name`. What somebody wears of the module's own making comes in `worn`; those that lie otherwise under or over the new garment go back with it, each as its next revision. The panel puts them on together, as one step of Undo.
- The garment's manifest says which cut it is, so that the panel knows it again: `origin.wardrobe` is `"notes:long"`, the module's id and the cut's.
- A cut may say `instead: ['short']`: those cuts of the module come off when it is put on, though both could be worn. For two that hold the same thing, such as a corset and a skirt with a corset.

Five more parts are optional:

- **`outfits`**: ready-made outfits, `{ id, name, wear, picture, words }`. `wear` names the cuts, of the wardrobe's own (`"socks/knee"`) and of the module's (`"notes:long"`).
- **`makeAll(some, { body })`** makes several of its garments at once, for an outfit. Without it `make` is asked for one after another.
- **`again(worn, { body })`** is asked when items of its making are about to be worn together: it answers with the next revision of those that lie otherwise then, or with none.
- **`yours`**: for a module whose projects the host keeps in its Library (`docs/avatar/HOST.md`, `clothes`). The garments in them stand on cards of their own, above the ready-made ones, and a project of several is an outfit too. `format` is what its project files say, `read(files)` lists a project's garments, `make(files, …)` makes new items from it, and `madeOf(bytes)` gives an item's print, by which the panel tells a garment that was changed since. A project is only ever read.
- **`change`** lets somebody change a worn garment of its making in the Clothes panel, without opening the module:

  ```js
  change: {
    async choices(bytes) { return { parts, cloths, prints, length, size, sleeves }; },
    async make(id, set, { body, worn, spec }) { return { items: [bytes] }; },
  }
  ```

  `choices` says what there is to change and how it is now (`GarmentChoices` in `src/modules.ts`). `parts` are the cloths the garment is made of, the main one first, each with its cloth, its print and its colors. `length` and `size` are sliders in per cent or in centimetres, or null. `length` may also say where on her the hem can be asked to end: `hems`, a list of `{ id, name, at }` from above ("knee", "Knee", "the knee"), and `hem`, the one it is kept at now, or null. `sleeves` are those a top can have, `{ value, start, list: [{ id, name, about }] }`, or null. The panel shows a row for each and nothing for what isn't there. `make` gets only what somebody changed (`{ part, cloth, print, color: { id, hex }, length, hem, size, sleeves }`; of `length` and `hem` only one) and answers with the garment's next revision first, then that of each other one in `worn` that lies otherwise now. Keep its id, and keep `origin.wardrobe`, by which the panel knows its card. A slider asks once, when it is let go; while one change is made, later ones wait and are asked for together.

Calls can come while another is still running: a picture may be drawn for a card while somebody puts something on. Let them wait for each other when they share anything.

A build stops and says what is wrong when a folder has no such file, a path leads out of the folder, or an id is taken.

## What it gets

- **The shared parts,** as `@/…` (`src/studio`): the frame (`@/styles/studio.css`), the menu bar, the walkthrough and the smaller controls (`@/components/`), the stage a character stands on (`createStage` in `@/stage/stage.js`, its views in `views.js`, what else she wears in `rest.js`), `@/base64.js` for what goes to a host, `@/saving.js` for what a save that ends later may change, `@/listen.js` to tell a host of changes also while the window is covered, and `@/licences.js`. A module takes these and not another module's files: what two of them need belongs here. `scripts/borders.test.mjs` lists the few places where one still reaches into another.
- **The packages of this repository.** `vue`, the icons, `fflate` and the rest are looked up here, so the folder needs no `node_modules` and there is one copy of each.
- **Workers.** They are built as ES modules: `new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })`. Let a worker's file load its code with `await import(…)` and hold only the message handler. If a build puts shared code into the worker's own file, other files import that file, and WebKit (the Mac app) then runs it a second time, with a new handler that knows nothing of what the first was told.
- **The Avatar Editor's clothes,** as the Item Designer has them: `(await shell.handle('avatar')).wearOutfitItems({ items, drop, follow, source, outfit })`, where `source` is the module's title, and `follow` the ids of items that nobody changed and that come only because they lie by one that was: a ready-made garment among them stays ready-made. `outfit: true` says that this is everything she is to wear, as "Use on Avatar" means it: two garments or more, none of which she has on, take the place of all her clothes; otherwise those she has on are brought up to date and the rest stays. An item with a new revision takes the place of the one that is worn; one with the same or an older revision is left out, so ask `itemRevisions()` first: `{ id: revision }`, of the whole closet. The answer has `ids`, `removed` with `cameOff`, the names of what came off for it, and `left`, what wasn't put on.
- **A way in and back.** Edit calls the module's handle: `editFromAvatar({ id, items, rest })`, with every worn item of its making (`{ id, bytes }`) and the chosen one's id. It opens them, keeps aside what was open, and answers `{ ok }`, or `{ ok: false, message }`. While somebody edits, it shows `shell.visitBar` over its stage: `<component :is="shell.visitBar" what="Notes of" :name="…" :changed="…" @done="…" @cancel="…" />`, with `busy`, `note` and `error` as lines of text. Done puts on what changed (`wearOutfitItems`), Cancel nothing; both bring back what was kept aside and go to `shell.go('clothes')`. `modules/item/src/App.vue` does all of this.
- **What else she wears, in gray.** `await rest({ body })` gives the shapes of the clothes that aren't among `items`, fitted to the figure your stage shows (`body`: its body values, `{}` for Spec). On the Avatar Editor's stage, `createRest(() => stage.model)` from `@/stage/rest.js` draws them: `show(shapes, slots)` with the slots of what is being edited, so that a coat over it is see-through (and `true` as a third value when it is worn over a top, as a corset is: the top is then drawn beneath it, if your stage draws its own garment in a `THREE.Group` with a `renderOrder` of 1); `place()` once a frame; `clear()` at the end. Give the bar their names (`:rest`), whether they are shown (`:rest-shown`), and hide or show them at its `rest` event.

What a module takes from the others (`takes` and `use` in its `agent/module.json`, [AGENTS.md](AGENTS.md)) is in its row too: with `character` it is in the Avatar Editor's File menu.

**Work by others in your module.** The build writes `THIRD-PARTY-LICENCES.txt` beside `index.html`: the licence of every package in it, workers included, and the `LICENSE` and `NOTICE` files that lie beside your code, from its folder up to your `package.json`. So a `NOTICE.md` in your folder is read by everybody who uses the page: keep notes to yourselves out of it. Work that isn't code (a model, a clip loaded by address) has to be named there by you (`scripts/notices.mjs`).

The build writes `more-modules.json` beside `index.html`: the added rows, for a host that lists the modules before the page is up. `window.__studio.modules` has them all, and `window.__studio.places` the selector's entries.

The code is in `scripts/more-modules.mjs`; `npm run test:shell` tests it.

### A stage draws when something changed

The Avatar Editor's stage, which the Item Designer, the Animation Studio and Garment Studio show as well, and the hair designer's draw a picture only when something is different from the last one (`src/studio/stage/still.js`). Nobody has to say that they changed something: before each picture the stage looks at everything that shows and compares places, shapes, materials, pictures, lights and the camera. A module only has to know this:

- **A buffer or a picture that is written to** needs `needsUpdate = true`, as three.js asks anyway. **Say it only when a number did change:** a line whose `needsUpdate` is set every frame keeps the whole stage drawing.
- **What changes on the graphics card alone** (a shader with a clock of its own, a compute pass) can't be seen by looking. Then call `stage.still.touch()` for as long as it runs.
- **Work once a frame** goes through `pace.each(job)` (`src/studio/stage/pace.js`) and not a `requestAnimationFrame` of one's own. The job returns whether anything moved. While nothing does, the page looks 20 times a second and asks the display for nothing. What goes on moving is drawn 60 times a second as before, and only looked at every 8th time.
- **Whoever draws a picture themselves** calls `renderer.updateFrame?.()` before it, since the renderers have no clock of their own any more (`ownFrames`). Without it the picture shows the light and the camera of the one before.
- **When a stage doesn't rest,** `stage.still.why` says what the last pictures were drawn for. When something doesn't show, set `stage.still.every = 0`: that takes away the one picture a second which it draws in any case, as a net under all this.

### A place at rest

A module that nobody has seen for 10 minutes gives back its graphics memory, a few hundred MB, or at once when the computer runs short of memory. Its page stays as it is, with the work, the steps to undo, what is chosen and the camera. Only the renderer goes, and it is made anew when somebody looks, in about a quarter of a second (`src/studio/stage/nap.js`; the rule is in `src/naps.js`). A module takes part by offering `nap` with its handle:

```js
import { napOf } from '@/stage/nap.js';
provide(MODULE_ID, { /* … */ nap: napOf(() => stage, () => ({ unsaved, steps, busy })) });
```

- **It rests only when all three are false:** `unsaved` (something the person could lose), `steps` (there is something to undo or redo) and `busy` (work under way: loading, sewing, exporting, a question that is open). A module without `nap` never rests.
- **Nor does it rest** in front of somebody, or within 10 minutes after another place, the app or an agent asked for its handle. Asking for the handle wakes it first, so whoever has it can go on as always.
- **With the Avatar Editor's stage there is nothing else to do.** Things hung into `stage.scene` stay there. Materials made for the old renderer are made anew by three.js. Don't keep `stage.host` or its renderer in a variable, since both are others after a rest: ask the stage for them each time.
- **What was painted by the renderer itself** (a render target, the light of the room) is gone with it. Paint it again when the stage wakes. The light of the room is done for you.
- **To try it:** `window.__studio.naps.check({ short: true })` lets everything rest that may, and says for each place why not. `spikes/perf/napping.py` in the 3D-build-engine repository gives each place some work, lets it rest and compares picture and state.

## For AI agents

A module can let agents work in it, by a declaration and one function: `docs/AGENTS.md`. `docs/example-module` is a small module with everything on this page that it needs, and on that one.
