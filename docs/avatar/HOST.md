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
- **One hat, one pair of glasses and one bag at a time.** The format allows any number of accessories (VRMX-A §7.2), but two
  hats are a mistake far more often than a wish: the one she wears comes off, whoever made it, in the same undo step.

A Save that was cancelled or failed leaves the character as it was: not saved, at the same revision, its file name
unchanged. A browser's download never says how it ended, so on the web Save takes it as kept.
