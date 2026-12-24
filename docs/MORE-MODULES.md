# More modules

The shell shows the modules of this repository. A host that has more of its own can build them in, without a change here: VRMX Studio on the Mac does.

```bash
VRMX_STUDIO_MODULES=/path/to/notes npm run build
```

`VRMX_STUDIO_MODULES` lists folders, separated by `:`. Their modules come after this repository's, in that order, each with the next ⌥ number. Without it the page is as it always was.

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

A build stops and says what is wrong when a folder has no such file, a path leads out of the folder, or an id is taken.

## What it gets

- **The packages of this repository.** `vue`, the icons, `fflate` and the rest are looked up here, so the folder needs no `node_modules` and there is one copy of each.
- **Workers.** They are built as ES modules: `new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })`.
- **The Avatar Editor's clothes,** as the Item Designer has them: `(await shell.handle('avatar')).wearOutfitItems({ items, drop, source })`, where `source` is the module's title.

The build writes `more-modules.json` beside `index.html`: the added rows, for a host that lists the modules before the page is up. `window.__studio.modules` has them all.

The code is in `scripts/more-modules.mjs`; `npm run test:shell` tests it.
