# The Item Designer's host

The Item Designer runs on its own in a browser and inside VRMX Studio on the Mac, which keeps outfits in its Library
(`Library/Clothing/<Name>/`), puts the designer's menus in the Mac's menu bar and lets an agent run its controls
(`vrmx-studio/Docs/plans/OUTFIT-PLAN.md` step 3, the host step). This is what the page offers that host. With no host
the page works as on the web.

## The handle

`window.__itemDesigner` (`modules/item/src/handle.js`) adds these to its `commands`, `state` and the rest:

| Member | What |
|---|---|
| `state()` | A JSON-safe snapshot: `module`, `name`, `project` (`id`, `name`), `unsaved`, `garments` (a count), `selected` (`id`, `name`, `family`, or null), `undo`, `redo` (labels or null), `panel`, `view`, `motion` (what the body on the stage does: `still`, `walk`, `dance`, `turn` or `sit`), `busy`, `ready` (Spec is on the stage), `hosted` |
| `onState(fn)` | Calls `fn(state)` when the snapshot changes, at most once a frame, also while the window is covered and no frame is drawn; returns a function that stops it |
| `menus()` / `onMenus(fn)` | The menu bar as data: `[{ id, label, items }]`, an item `{ sep: true }` or `{ id, label, key, disabled, checked }`, the hair designer's shape (`docs/hair/HOST.md`) |
| `catalog()` / `onCatalog(fn)` | Every control as a command (below) |
| `do(name, ...args)` | Runs an action: `runMenu(id)`, `runCommand(id, params)`, `saveProject(asNew)`, `projectSnapshot({ name, asNew })`, `markSaved(mark)`, `openProjectFiles(files, { copy })`, `newOutfit({ name, presets })`, `paintSheet(id, base64)` and `lookAtSheet(id, side)` ("Painting", below) |
| `actions` | The actions' names |
| `setHost(parts)` | Replaces parts of the host (below); returns a function that puts back what was there |
| `host()` | `{ parts }`: the parts a host has replaced |

A session gives a garment its picture with `commands.setPicture(id, picture, { scale })` (a file as a Blob, bytes or
base64, or pixels); a host does it through the catalog's `garment.picture`, below. A picture on one place of the cloth is
`commands.addPicture(id, picture, { side, width, turn })`, and a garment's sheet to paint on `commands.saveSheet(id)` →
`{ name, png }` and `commands.openSheet(id, png)`.

## The host

| Part | Without a host | What it's for |
|---|---|---|
| `save({ asNew })` → `{ saved, name }`, `{ cancelled }` or `{ failed }` | none: Save writes the outfit file | Save (⌘S) and Save As… (⇧⌘S) into a Library. With it the File menu offers Save, Save As… and Save Outfit File…, and unsaved means "not in the Library": a downloaded outfit file no longer marks it saved |
| `exportItems(items)` → `{ saved, folder }`, `{ cancelled }` or `{ failed }` | one download for each item | Export: every item at once (`items`: `{ name, base64 }`), so a host asks for one folder, not one place for each |
| `confirm(text)` → boolean | `window.confirm` | Before New Outfit or Open Outfit File over unsaved changes |
| `saveFile({ name, base64, type })` → `{ saved, name }`, `{ cancelled }` or `{ failed }` | the browser's download, which counts as saved | Save Outfit File… and Save the Sheet…: the host puts the file where the person chooses and says what became of it, so a cancelled one isn't called saved |
| `paint({ module, id, title, paint, guide })` → `{ painting: true }` or `{ failed }` | no Paint Details button | A garment's sheet for the host's own picture editor ("Painting", below) |

## Painting

A host with a picture editor of its own can open a garment's sheet in it (`src/outfit/work.js`, `startPainting` and `paintSheet`):

1. **Paint Details** in the Look panel (`garment.paintDetails` in the catalog, listed only with a `paint` part) hands over two PNGs of the same square, as base64:
   `paint`, what is painted so far, clear everywhere else; and `guide`, the parts filled in the cloth's color with their lines and names, to show beneath it. `id` names the sheet.
2. After each change the host gives the whole painted picture back: `do('paintSheet', id, base64)`. The garment wears it at once. What lies outside the parts is dropped, and an empty sheet takes the paint off.
3. The answer is `{ ok: true, parts }`, `{ failed: why }` for a picture that can't be used (one that isn't square), or `{ stopped: why }` when the sheet belongs to nothing any more: its garment is gone, another
   sheet took its place, or the page was loaded again. The host then sends no more of it.

`do('lookAtSheet', id, 'front' or 'back')` shows the sheet's garment whole and near on the stage, until a view is chosen or `all-but-stage` ends.

All of one painting is one undo step, until something else is changed in between. Choosing Paint Details again goes on with the same `id` while the parts lie as they did and the garment wears what was
painted there last; else it is a new sheet. A garment that is cut otherwise meanwhile keeps its paint on the same cloth. The page keeps only paint that the garment or an undo step still names.

## Projects

An outfit project is a folder (`modules/item/src/outfit/project.js`):

    outfit.json                       format vrmx-studio-outfit-design, version, id, name, created, modified, files
    Design/outfit.vrmxoutfit.json     the outfit file, byte for byte what Save Outfit File writes

A project is known by the id in `outfit.json`. A host moves the files as `{ path: base64 }`:

- `projectSnapshot({ name, asNew })` → `{ id, name, mark, files }`. `name` names the outfit, and `asNew` gives it a new
  id. The open outfit takes the name and id only at `markSaved(mark)`, so a save that fails or is cancelled leaves it
  as it was. `mark` is the change count the snapshot was taken at: a change made while the host writes stays unsaved,
  and a name given meanwhile stays. If another outfit is open by then, `markSaved` leaves it alone.
- `openProjectFiles(files, { copy })` → `{ ok, id, name }` or `{ ok: false, message }` opens a project in place of the
  open outfit without asking (the host asks). `copy` makes it a new project, with a new id, unsaved.

The outfit kept in this browser between visits keeps its project id, so a reload carries on with the same project.
Opening an outfit file or starting a new outfit starts a new project.

**Pictures.** A picture a garment repeats as its pattern, one put on a place of it, and its paint are in the outfit file itself (`pictures: { id: base64 of the
kept PNG }`, beside `garments`), so a project needs no file of its own for it and a host has nothing to add: the
picture travels in `Design/outfit.vrmxoutfit.json`. A file's entry that is not a kept picture (an id of another
shape, bytes that don't read, more than a kept picture's size) is left out on opening, and the garment that names it
says its picture is missing.

## The Avatar Editor

Inside the shell the Item Designer offers the Avatar Editor its outfit (`shell.provide('item', …)`), as the hair
designer offers its hair: `itemsForAvatar()` → `{ ok, items, ids, drop }` (each garment made into a `.vrmxw` as Export
would; `drop`, the items last worn there whose garments have since been taken out), or `{ needsAuthor }` without an
author; `askAuthor()` shows the Export panel; `worn(ids)` records what the character wore. File › Use on Avatar
(`it-use-avatar`, so `menu.it-use-avatar` in the catalog) runs it from this side and brings the Avatar Editor to the
front (the command `useOnAvatar()` answers `{ ok, ids, removed, left }`: `left`, the items the wearing rules left off, each
`{ id, name, by: { id, name } }`, which the Avatar Editor's Clothes panel says in words). A new outfit of two garments or more takes the place of all the clothes she wears; one she already wears part of is brought up to date, and what else she wears stays. Each garment keeps the identity of the item it was made
into (`items` and `worn` in the outfit file), so wearing again after a change updates the same items.

**Edit, from the Clothes panel.** `editFromAvatar({ id, items, rest })` opens every worn garment that was made here (`{ id, bytes }`
each) with the chosen one selected, and puts the open outfit aside, its undo steps with it. A bar over the stage names the
garment. **Done** makes the garments that changed anew, each the next revision of its own item with its own maker and
terms, and what lies over one of them too; it puts them on the character, brings the outfit back, and makes the same change
in it where it holds the same garment. **Cancel** drops the change. What else she wears, which wasn't made here, hangs on her in gray, and Rest of Outfit in the bar hides it. Meanwhile `state().editing` is `{ name, changed, rest }` (else null; `rest`: the names of what is gray), `name`, `project` and `unsaved` are those of the outfit put aside (so a host that asks before closing asks about
`editing.changed` too), and New, Open, Save, Export and Use on Avatar
wait: they are off in the menus and the catalog, with the reason. A project that a host saves then is the one put aside.

## A reading

A host with a picture reader (VRMX Studio on the Mac asks one in its Gaea Item Creator) gets an outfit from a picture
in three steps (`modules/item/src/outfit/reading.js`); the web has no reader of its own:

- `readingQuestion()` → the question to ask the reader about a picture of one figure. It is vrmx-core's
  `READING_QUESTION`, the text the reader's scores were measured with, so a host asks it as it is and holds no copy.
- `reading(reply, { name })` → what the reader's reply (its text, or its JSON) gives, with nothing opened:
  `{ ok, garments, aside, notes, triggers, findings, file }`. `garments` is what is made, in the reply's order (`name`,
  `family`, `preset`, `colour`, `pattern`); `aside`, what was read and cannot be worn with the rest (`name`, `said`,
  `with`: the names it clashes with); `notes`, what else a person should know, in words; `triggers` and `findings`, as
  vrmx-core's `fromReading` gives them; `file`, the outfit file. With no garment made: `{ ok: false, message, … }`.
- `openReading(reply, { name })` → opens that outfit in place of the open one, without asking (the host asks): a new
  project with changes that nothing keeps yet. → the same answer without `file`, with the project's `id` and `name`,
  or `{ ok: false, message, … }` with the open outfit untouched. What was left aside and what was not understood is
  said under the garments in the Outfit panel (`it-from-picture`) until another outfit takes its place.

A host keeps the reader's reply, not the outfit: what a reply gives changes as vrmx-core learns to read more.

The three are host actions (`do('reading', reply)`), and the module offers them to the shell too, so a host reaches
them before the Item Designer has been opened: `await window.__studio.handle('item')` mounts the module hidden and
answers `{ readingQuestion, reading, openReading, … }`.

## Leaving parts out

`all-but-stage` leaves everything out but the stage, for a host that shows the character small, beside something of its own. The Item Designer follows it; another module does when it reads the list for it.
`item-top` in the shell's hosted list (`?hosted=` or `window.__studio.setHosted`) leaves the page's menu row out, for a
host that shows the menus itself. The shell's list applies to every module, so the Item Designer's parts are named
`item-…`, apart from the hair designer's.

## Commands for an agent

`catalog()` gives a row for each control in the pixel engine's command shape, as the Mac app's hair catalog lists the
hair designer's: `id`, `label`, `menu`, `kind` (`setting`, `instant`, `dialog`), `params` (a short notation), `schema`
(JSON Schema of the params object), `enabled`, `available`, `value`, `display`, `step`, `help`, and `disabledReason`
when it is off. Params are always an object of named fields: a setting takes `{ "value": … }`, an action `{}`.

- The outfit: `outfit.name`, `outfit.add` (a preset or a family), `outfit.new` (`presets`, `name`, and `discard`, which
  it needs over unsaved changes), `garment.select`.
- The selected garment (select first, then list again): `garment.name`, `garment.moveUp`, `garment.moveDown`,
  `garment.remove`, `garment.style`, a row for each value its style takes (`garment.length`, `garment.fit` …, from 0 to
  1, or the field's choices; a band round an arm or a leg has `garment.side`: both, left, right; a skirt, a dress, a robe
  and an apron have `garment.swing`: 0 is a cloth the legs carry, and above it the cloth below the hips hangs from
  chains of the item's own bones, the number being how soft their springs are; a cat's and a fox's tail have it too:
  above 0 the tail bends along one chain rooted on the hips and is exported as a worn accessory, not a pin), `garment.colour.base`, `pattern`, `trim` (and `lining` while the lining is on),
  `garment.trimWidth` (metres, 0 to 0.06), `garment.pattern` (none, stripes, plaid, dots, knit, denim, camo; and
  `image`, the garment's own picture, once it has one),
  `garment.picture` (`{ "value": base64 of a PNG or JPEG file }`, 8,000,000 characters at most: a picture repeated
  across the cloth as its pattern. The page decodes it and keeps it at 256 pixels a side at most; the answer's `value`
  is the kept picture's id, which the row then reads back. This one command answers after the picture is decoded, so
  `do('runCommand', …)` is awaited, as the host already does),
  `garment.patternScale` (0.25 to 4, off without a pattern; how often the pattern repeats, so 2 is half the size. A
  picture is 10 cm across at 1, and the row's `display` says its width in mm), `garment.lining` (true or false),
  `garment.shading`.
- The selected garment's painted details: `garment.trimAt` (a list of the garment's edges that take the trim; the
  row's schema names them, some of neck, cuff, front, waist, side, hem, sole; a band's are upper and lower), `garment.stripes` (0 to 3 lines),
  `garment.stripesColour` and `garment.stripesAt` (a list of edges; both off without stripes). Where the garment's
  family takes them: `garment.closure` (none, buttons, double, zip, lacing, braid) and `garment.closureColour`;
  `garment.cuffButtons` (0 to 3 buttons at each sleeve's end; a garment with sleeves) and `garment.cuffButtonsColour`
  (off without buttons); `garment.belt`
  (true or false), `garment.beltColour`, `garment.beltWidth` (metres, 0.01 to 0.08), `garment.buckle` (true or false)
  and `garment.buckleColour`; `garment.bow` (true or false) and `garment.bowColour`. A row a garment doesn't take is
  not listed for it. A boot's `garment.closure` is labelled Lacing and takes none or lacing alone: the row's schema
  names a garment's kinds, and a kind it does not take is refused.
- The selected garment's stitches: `garment.stitchEdges` and `garment.stitchSeams` (none, single, double, zigzag; listed
  where the garment has such edges or seams), `garment.stitchLength` (metres, 0.002 to 0.012) and `garment.stitchColour`,
  both off without stitches.
- Pictures put on one place of its cloth: `garment.addPicture` (`{ "value": base64, "side": front|back|left|right,
  "width": metres, "turn": degrees }`, all but the picture optional; it answers the picture's number, and the row's
  `display` lists those there are), and with one on it `garment.changePicture` (`{ "index", … }`: the same, `across` and
  `up` in metres over the cloth, and `value` for another picture) and `garment.removePicture` (`{ "index" }`).
- Its paint: `garment.paintDetails` (with a host that has a picture editor), `garment.saveSheet` (a dialog: the browser, or the host, saves the PNG), `garment.paint` (`{ "value": base64
  of the painted PNG }`) and `garment.paintOff`. `addPicture`, `changePicture` and `paint` answer after the picture is
  decoded, as `garment.picture` does.
- The selected garment's ornamental border, where it has an edge that takes one (the edges lace takes): `garment.border`
  (true or false), `garment.borderMotif` (diamonds, zigzag, waves, key), `garment.borderColour`, `garment.borderWidth`
  (metres, 0.012 to 0.06: the motif's height) and `garment.borderAt` (a list of edges; the row's schema names the
  garment's). The last four are off without a border.
- The selected garment's lace edge, where it has an edge that takes one (a hat has none): `garment.lace` (true or
  false), `garment.laceColour`, `garment.laceWidth` (metres, 0.012 to 0.03) and `garment.laceAt` (a list of edges; the
  row's schema names the ones the garment has for lace: its own but a sole, an open front and the neckline that runs
  into it, a hood's rim, and the waist of a dress, a robe or an apron). The last three are off without lace. The lace
  is painted with its holes cut out, and the skin under it stays drawn.
- The selected garment's collar and cuffs, where its style takes them: `garment.collar` (none, stand, flat, round) and
  `garment.cuff` (none, band, turned) are among its values, with `garment.collarSize` and `garment.cuffSize` (0 to 1).
  While it has one: `garment.collarOwn` and `garment.cuffOwn` (true or false: a colour of its own, or the cloth's) and
  `garment.collarColour` and `garment.cuffColour`. Putting a collar or cuffs on gives them a pale colour of their own
  where that shows on the cloth, in the same undo step. A jacket and a robe take a collar too: on an open front
  (`garment.open` over 0.02) `flat` is a collar with lapels and `round` a shawl collar, and the row's `display` reads
  Lapels or Shawl; such a collar starts as the cloth (`garment.collarOwn` false).
- The selected garment's frill and petticoat, where its style takes them (Tailor › Hem): `garment.frill` (dresses,
  skirts and aprons) and `garment.petticoat` (dresses and skirts), each a number from 0 to 1 with 0 for none; the row's
  `display` reads in centimetres (a frill 2 to 8 cm deep, a petticoat showing 1.5 to 6 cm). While it has one:
  `garment.frillOwn` and `garment.petticoatOwn` (true or false) and `garment.frillColour` and
  `garment.petticoatColour`. A petticoat put on takes a pale colour of its own where that shows, in the same undo step;
  a frill is the garment's cloth until `garment.frillOwn` is set.
- A skirt's slit (Tailor › Hem; 2026-12-11): `garment.slit` (none, back, left, right, sides) and, while it has one,
  `garment.slitSize` (0 to 1: how far up, from the hem to 6 cm under the hips' joint). Both rows are listed only while a
  slit would be built: a skirt with pleats, with `garment.swing` above none, or with a frill or a petticoat takes none,
  and a value it held is kept in the outfit and comes back with the row.
- A top worn tucked in or out (Tailor › Shape, the Worn row; 2026-12-11): `garment.tuck` (in, out). Its value is what
  is built, which is `out` where the top lies over the outfit's skirt or trousers, by its own choice or by the outfit's
  order (a top listed after trousers). While the order alone puts it over trousers, `in` is not among its choices and
  the row's help says why; `garment.moveUp` above them brings it back. `in` leaves no value in the recipe.
- The selected garment's hood, where its style takes one (Tailor › Neckline; tops in the regular and the loose
  style): `garment.hood` (none, down) and, while it is on, `garment.hoodSize` (0 to 1), `garment.hoodOwn` (true or
  false) and `garment.hoodColour`. A hood is the garment's cloth until `garment.hoodOwn` is set. While the hood is on
  the garment builds no collar: `garment.collar`, `garment.collarSize`, `garment.collarOwn` and `garment.collarColour`
  are not listed, and come back, with the values they had, when the hood is set to none.
- `export.author` and `export.licence`, the Export panel's form: Export stays off until the author is set.
- `motion` (`still`, `walk`, `dance`, `turn`, `sit`): what the body on the stage does, so a garment is seen moving.
  `turn` is a quarter turn made in a quarter of a second, and back; `sit` raises the thighs and bends the knees. It is
  the stage's only, never the outfit's: nothing of it is kept or exported, and a picture of a garment is taken standing
  still. The motions run on a fixed step of a sixtieth of a second, as the engine steps a character, so cloth that
  swings moves on the stage as it does in a game.
- `view`, `panel`, `edit.undo`, `edit.redo`, and the menus' other items as `menu.<id>` (Save, Export, Use on Avatar …). A menu item
  that is off says why in `disabledReason` when the page knows (Export without an author).

`do('runCommand', id, params)` runs one through the outfit's commands, as the panels do, and answers `{ ran: true }`
or `{ ran: false, why }`.
