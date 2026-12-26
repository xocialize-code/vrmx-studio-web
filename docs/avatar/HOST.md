# The Avatar Editor's host

The Avatar Editor runs on its own in a browser and inside VRMX Studio on the Mac. With no host the page works as on the
web. `window.__avatarEditor.host` is what it offers a host:

| Member | What |
|---|---|
| `state()` | `{ module, name, fileName, unsaved, busy }`. `unsaved` is true when closing would lose work: a saved character changed since, or a new one edited |
| `onState(fn)` | Calls `fn(state)` when it changes; returns a function that stops it |
| `menus()`, `onMenus(fn)` | File, Edit and View as `[{ id, label, items: [{ id, label, key, disabled, checked } or { sep }] }]`, now and after each change, for a host with a menu bar of its own. It says that it shows them with the shell's part `avatar-top` (`window.__studio.setHosted`), and the page leaves its top row out |
| `runMenu(id)` | Runs one of their items, if it may run now → whether it did |
| `save()` | Save, as ⌘S does → `{ saved: true, name }`, `{ cancelled: true }` or `{ failed: why }`. Plain values: the bytes went to `saveFile` |
| `refresh()` | Asks the host again for what the panel in front shows of its Library, clothes or eye designs. For a host that comes back to the page from somewhere else; the page does it itself when its window gets the focus |
| `setHost(parts)` | Replaces parts of the host (below); returns a function that puts back what was there |
| `parts()` | The parts a host has replaced |

| Part | Without a host | What it's for |
|---|---|---|
| `saveFile({ name, base64, type })` → `{ saved, name }`, `{ cancelled }` or `{ failed }` | the browser's download | Save, Export VRM and an item's export: the host puts the file where the person chooses and says what became of it. `name` is the name the file got. Any other answer is taken as failed |
| `clothes()` → `{ projects: [{ format, id, name, modified, word? }] }` | no Library | The outfits and garments a person keeps in the host's Library, for the Clothes panel's "Yours". `format` says whose project it is (`docs/MORE-MODULES.md`, `yours`); one that no module knows is left out. The format `vrmxw` is a finished item (below), and `word` is what its maker is called there. Asked when the panel comes up and when the window gets the focus |
| `clothesFiles({ format, id })` → `{ files: { path: base64 } }` or `{ failed }` | | One project's files, read when its card is first needed. The page never writes to a project: what is worn is made from it |
| `readyClothes()` → `{ word, cards: [{ id, name, type, words, picture?, cuts: [{ id, name, picture? }] }] }` | none | Ready-made things of the host's own that are worn: hats, glasses, bags. `word` names the designer that makes them and stands on their cards, `type` is VRMX-W's, `words` are more to search by, a picture is a PNG in base64. Asked once |
| `makeReady({ id, cut })` → `{ file: base64 }` or `{ failed }` | | One of them as a `.vrmxw`, made when somebody puts it on |
| `editClothes({ format, id })` or `editClothes({ ready, cut })` → anything, or `{ failed }` | no Edit | Opens the Library's project, or the ready-made one, in the host's own designer and brings that to the front. Without this part those items have no Edit button |
| `eyes()` → `{ designs: [{ id, name, icon }] }` | none | The eye designs a person keeps in the host's Library, for the Eyes panel, beside the bundled presets. `icon` is a PNG in base64. Asked when the panel comes up, as the clothes are |
| `eyeFiles({ id })` → `{ template, files: { name: base64 } }` or `{ failed }` | | One of them: its `template.json` as an object, and the pictures it names (below). Read each time somebody chooses it, since it may have been painted on |
| `editEyes({ id })` | no Edit | Opens the design where it is painted |

An item that was made from a project says so: `origin.library` is `{ project, made }`, the project's id and a print of what
the garment was there. One of the wardrobe's says `origin.wardrobe`, its cut's key (VRMX-W §11).

## Finished things of the host's own

A host can have a designer that isn't a module of the page, for solid things a character wears. The page can't change what
they look like, so it wears them as they come and leaves the changing to the host (`src/wardrobe/models.js`).

- **A person's own** are projects of the format `vrmxw`: their files are the one `.vrmxw` and, if there is one, `icon.png`, a
  picture with a clear background. They stand under Yours. What is held (`handR`, `handL`) and hair are left out.
- **Ready-made ones** come from `readyClothes`, on cards behind the page's own of the same place. Their key is
  `models:<id>/<cut>`.
- **Edit** calls `editClothes`. When the person is done there, the host asks the page for the way back:
  `(await window.__studio.handle('avatar')).wearHostClothes({ id })`, or `{ ready, cut }` for a ready-made one that nobody
  changed. She puts it on, in place of the older version if she wears that, and the Clothes panel comes up →
  `{ ok: true, name }` or `{ ok: false, message }`. A page without an open character starts a new one.
- **A file somebody opened with the host** goes the same way: `wearHostClothes({ file: base64, name })`. A hair item is worn as her hair.
- **The character for another place** is a copy as Save would write it, and saves nothing: `personFile()` of the handle → `{ id, name, bytes, picture, mark }`, and `person()` → `{ id, mark }` of the one that is open, or null. The File menu has "Use in Animation" and the like for every module that takes a character (`docs/AGENTS.md`).
- **Something finished in another place of the app** can come through `take({ kind, … })` as well (`docs/AGENTS.md`): `worn` with the `id` of its project or a `url`, and `eyes`.
- **One hat, one pair of glasses and one bag at a time.** The format allows any number of accessories (VRMX-A §7.2), but two
  hats are a mistake far more often than a wish: the one she wears comes off, whoever made it, in the same undo step.

## AI agents

The handle has `agent(tool, given, who, app, tell)`, as every module that agents work in (`docs/AGENTS.md`). It covers the character and her clothes. What it offers is declared in `modules/avatar/agent/module.json`, how to use it is in `modules/avatar/agent/dressing-characters/`, and the code is `modules/avatar/src/agent/`.

- One call is one step of Undo with the agent's name on it. While it works the panels keep still, and what the person sends her from another place waits.
- A character is a file of the person's, so there is no `save`. `export` hands the `.vrmxa` over with `kept: true`, and once the host says `kept`, she counts as saved, if nobody changed her meanwhile.
- `import` takes a `.vrmxa` and a `.vrmxw`, and eyes that the host hands on as they are (`kind: 'eyes'`).
- `list` names who is open and the characters that were sent from here to other places (`src/studio/people.js`), and `open` with such a `name` opens that copy. She counts as not saved then, since nobody here knows whether there is a file of her too.
- `check` measures the finished file: skin that is seen outside a garment (`skinOutside`, vrmx-core), and hair through a hat.
- While she wears nothing over chest or hips, the pictures for an agent show her body as a plain mannequin's.

## Eyes of a person's own

A host with an Eye Designer hands over a design with `take({ kind: 'eyes', id, name, icon, data: { template, files } })` of the handle, as it is there now, saved or not. One that is a bundled preset here says so with `preset`, and is worn as that if it still looks the same. It goes on both eyes as one undo step, and the Eyes panel comes up.

- The template is the one the bundled presets have (`vrmx-studio-eye-template`, version 1; `src/eyes/eyes.js`): layers for the eye white, the iris and the highlight, each with a role, and the brow, eyeline and eyelash as finished pictures. Its colour, shading and highlight can be changed in the panel as those of a preset.
- An eye white in greys has its colour multiplied in when it comes in. Then it is a picture like any other.
- The character keeps the pictures and where they came from: `source` is `{ kind: 'preset', preset: 'design:<id>', name }`. So a file opened where nobody has the design shows the same eyes, and changing one eye leaves the other as it is.
- A design that was painted on since is put on again by choosing it, or with Use on Avatar.

A Save that was cancelled or failed leaves the character as it was: not saved, at the same revision, its file name
unchanged. A browser's download never says how it ended, so on the web Save takes it as kept.
