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

A build stops and says what is wrong when a folder has no such file, a path leads out of the folder, or an id is taken.

## What it gets

- **The packages of this repository.** `vue`, the icons, `fflate` and the rest are looked up here, so the folder needs no `node_modules` and there is one copy of each.
- **Workers.** They are built as ES modules: `new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })`.
- **The Avatar Editor's clothes,** as the Item Designer has them: `(await shell.handle('avatar')).wearOutfitItems({ items, drop, source })`, where `source` is the module's title. An item with a new revision takes the place of the one that is worn; one with the same or an older revision is left out, so ask `itemRevisions()` first: `{ id: revision }`, of the whole closet.
- **A way in and back.** Edit calls the module's handle: `editFromAvatar({ id, items })`, with every worn item of its making (`{ id, bytes }`) and the chosen one's id. It opens them, keeps aside what was open, and answers `{ ok }`, or `{ ok: false, message }`. While somebody edits, it shows `shell.visitBar` over its stage: `<component :is="shell.visitBar" what="Notes of" :name="…" :changed="…" @done="…" @cancel="…" />`, with `busy`, `note` and `error` as lines of text. Done puts on what changed (`wearOutfitItems`), Cancel nothing; both bring back what was kept aside and go to `shell.go('clothes')`. `modules/item/src/App.vue` does all of this.

The build writes `more-modules.json` beside `index.html`: the added rows, for a host that lists the modules before the page is up. `window.__studio.modules` has them all, and `window.__studio.places` the selector's entries.

The code is in `scripts/more-modules.mjs`; `npm run test:shell` tests it.
