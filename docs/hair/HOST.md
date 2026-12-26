# The hair designer's host

The hair designer runs in two places: on its own in a browser, and inside VRMX Studio on the Mac, where native tools
and panels take over parts of the page one at a time (`vrmx-studio/Docs/plans/HAIR-DESIGNER-MAC-PLAN.md`, steps 3–7).
This document describes what the page offers that host. Step 3 built it (2026-12-06). With no host, the page works
exactly as before.

## The handle

`window.__hairEditor` adds these members to `{ info, editor, tool, view, guide, commands }`:

| Member | What |
|---|---|
| `state()` | A small JSON-safe snapshot of what the panels show (below). It never holds the document |
| `onState(fn)` | Calls `fn(state)` after a change, at most once per frame and only when the snapshot differs; returns a function that stops it. A drag sends one state per frame, not one per pointer move (measured: 120 moves over about 30 frames sent 16) |
| `do(name, ...args)` | Runs an action by name. These are the functions the page's own buttons and keys run, so a native control and the page can't drift apart |
| `actions` | The actions' names |
| `layout` | What doesn't change: the tools (value, icon, key, name, title), the rail's groups, the Place modes, the workspaces, the parts a host can leave out, and `options`: what the tool options offer (below) |
| `menus()` | The menu bar as data (below) |
| `onMenus(fn)` | Calls `fn(menus)` when the menus change (an item's label, key, disabled or checked state), at most once per frame and apart from `onState`, so a drag sends states without menus; returns a function that stops it |
| `outline()` | The Outliner as data (below) |
| `onOutline(fn)` | Calls `fn(outline)` when the Outliner changes, at most once per frame and on a signal of its own; returns a function that stops it. The page builds the outline only once a host has asked for it. A drag of an anchor sends no outline (measured: 30 frames of moving sent none, and about 28 states) |
| `attributes()` | The Attributes tabs a host can draw itself, as tables (below): `{ main: { sections }, display: { sections }, materials: { sections }, help: { sections } }` |
| `onAttributes(fn)` | Calls `fn(attributes)` when a table changes, at most once per frame and on a signal of its own, built only once a host listens; returns a function that stops it. A slider dragged for 30 frames sent 29 tables and no state |
| `walk()` | The walkthrough's step, or Help's Show me (a walkthrough of one step), or null: `{ at, count, title, text, show, tab, hosted }`. `show` is the id of the control it points at (`src/help/topics.js`); `hosted` is true when a host listens and that control isn't on the page (the host draws it), and then the page leaves the card to the host |
| `onWalk(fn)` | Calls `fn(walk)` when the step changes, and with null when the walkthrough ends, on a signal of its own; returns a function that stops it. A page with a host listening draws its own card only for a step whose control is on the page |
| `setHost(parts)` | Replaces parts of the host (below); returns a function that puts back what was there before |
| `host()` | `{ name, replaced }`: which parts a host has replaced |
| `setHosted(parts)` | Which parts of the page to leave out (below), without a reload |

**The state:** `module`, `tool`, `placeMode`, `rail` (each group's shown tool), `sculpt` (with its `target`),
`proportional`, `rootBrush`, `brush`, `sketch` (its settings and a stroke count), `display` (`mode`, `showWalls`,
`keepOut`, `layer`, `surface`), `rootArea` (the painted cells, the share of the head, how many locks are rooted
outside, whether anything is painted), `twistLock` (the profile lock whose twist the Twist brush paints, or null), `workspace`, `tabs` (`left`, `right`), `tryOn`, `selection` (counts per kind, the group, whether
the generated hair is selected), `generatedHair`, `undo`, `redo`, `revision`, `message`, `dialog`, `busy`, `hosted`,
`project` (`id`, `name`) and `unsaved` (below).

**The actions:**
- tools: `pickTool`, `useBrush`, `setPlaceMode`;
- settings: `setSculpt`, `setProportional`, `setRootBrush`, `setBrush`, `setSketch`, `setDisplay`, `setWorkspace`,
  `setTabs`. Each takes the keys to change, and ignores keys the setting doesn't have;
- view and history: `viewFrom`, `toggleTryOn`, `undo`, `redo`;
- files: `newProject` (asks first only when the project is unsaved), `saveProject(asNew)` (Save, or Save As…: the
  host's `save` when it has one, else the ZIP), `saveZip`, `openFile(kind)`, `exportItem(kind)`; and for a host that
  keeps projects, `projectSnapshot`, `openProjectFiles` and `markSaved` (below);
- dialogs: `showDialog`, `startWalk`; the walkthrough's card when a host draws it: `walkGo(i)` (Back and Next) and
  `walkEnd(done)` (End, and Done or Got it on the last step; Esc in the page ends it too);
- menus: `runMenu(id)` runs a menu item as a click on it would, checking again that it isn't disabled
  (`{ ran: false, why: 'disabled' }` if it is);
- the tool options' buttons: `rootsFromHairline`, `selectRootsOutside`, `clearRoots` (Roots), `traceSketches`,
  `clearSketches` (Sketch, the sketches seen from here), `fitToHead`, `resetPlace` (Place);
- the Outliner's rows, as a click on them would: `selectItem(kind, id, add)` (a lock or a wall; `add` as Shift),
  `selectGroup(id)`, `selectGuide`, `pickLayer(groupId, layerId, add)`, `toggleGroup(id)` (open or close),
  `toggleMirror(groupId)`, `hover(kind, id)` (lights the row's lock in the viewport; `hover(null)` lets go),
  `startPlacing(libraryId)` (an accessory, placed with the next click on the hair), `setGeneratedVisible(on)`,
  `newGroup`, `addCrown`, `addScalpCover`, `openExampleGuide`;
- reference pictures: `pickReference(side)` (opens the file, through the host), `clearReference(side)`,
  `setReferenceBytes(side, base64, type, name)` (a picture the host was given, such as one dropped on its panel),
  `referenceThumb(side, size = 240)` (a JPEG data URL at most `size` pixels across, or null: the page's pictures are
  blob URLs a host can't open), `setOwnView(on)`;
- the Attributes tables' rows: `setField(tab, id, value, done)` sets a control's row (a toggle's boolean, a segmented
  row's choice, a slider's number in the row's own units, a colour row's `#rrggbb`), and `pressField(tab, id)` presses
  a button of a buttons row, or a colour row's Reset by the id `<id>-reset`. `done` is true when the drag that set a
  slider has ended: a slider with an undo step of its own (Materials') makes it then, as the page's does when the knob
  is let go, so a host sends each move with `done` false and the last with `done` true. Both run the function the
  page's own control runs, and answer `{ ran: true }`, or `{ ran: false, why }` (`no such row`,
  `not a control`, `not a button`, `disabled`).

**`layout.options`**, so a host's options bar offers what the page's does: `surfaces` (Draw on), `falloffs`, `layers`
(id, name, colour), `brushes` (kind, label), `sketch` (`colours`, `widths`), and `ranges` (`min`, `max`, `step`, and
`reset` where the page's slider has one) for `proportionalRadius`, `rootBrush`, `sculptRadius`, `sculptStrength`,
`brushStrength` (lengths in metres, strengths 0 to 1) and `brushRadius` (pixels).

The tool letters go through `pickTool` too, as the rail does.

**The menus:** `[{ id, label, items }]`, the page's own menus in their order (`file`, `edit`, `curves`, `meshes`,
`guides`, `reference`, `preview`, `settings`, `debug`, `help`). An item is `{ sep: true }` or `{ id, label, key,
disabled, checked }`: `key` as the page shows it (`⌘S`, `⇧⌘Z`, `W`) or null, `checked` true or false for an item with a
tick and null otherwise. The id is the item's own where it has one (`undo-menu`, `redo-menu`, `try-on-menu`, …) and
otherwise the menu's id and the label as a slug (`file.open`, `preview.front-view`); it stays the same while the label
does. A host that lays the menus out as its platform does (VRMX Studio on the Mac puts File, Edit and Help into its own)
runs an item with `do('runMenu', id)`.

**The outline:** `tab` (`locks`, `meshes`, `guides`, `ref`) and `activeLayer`; `groups`, each with `id`, `rowId`,
`name`, `colour`, `label`, `sym` (mirrored), `open`, `on` (selected), `count`, its `layers` (`id`, `name`, `colour`,
`count`, and their `curves`: `id`, `rowId`, `name`, `kind`, `cap`, `on`), its `walls` and its converted `meshes` (Mesh
mode); `accessories`, `library` and `placing` / `placingName`; `noCurves`; `generated` (the generated hair: `name`,
`visible`, `on`, `springs`, `joints`, `verts`, `tris`, `edited`, `placing`) and `converted`; `guides` and `crowns`;
`refs` (per side: `has`, `name`, and `key`, which changes with the picture); `refOwnView`; and `reveal` (`id`, `n`):
the row to bring into view, with a count that goes up each time a lock is picked in the viewport in Mesh mode, as the
page's own Outliner opens the lock's group and scrolls to it.

**The Attributes tables:** each tab is `{ sections: [{ id, rows }] }`, the same table the page draws its own tab from
(`src/components/FormRows.vue`), so the two can't drift apart. A row has a `kind`:
- `heading` (`text`, `level` 2 or 3);
- `toggle` (`id`, `label`, `aria`, `value`: true or false, `help`);
- `segmented` (`id`, `label`, `value`, `options`: `{ value, label }`);
- `slider` (`id`, `label`, `value`, `min`, `max`, `step`, `centred`, `reset` where it has a default, `display`: the
  value as the page shows it, `unit` for a value a drag has moved ahead of the page: `pct` (0 to 1 shown as a
  percentage), `spct` (the same, signed), `mm` (metres shown in millimetres), `smm` (the same, signed), `deg`, `x` (a
  factor), or none: the number times `scale` (1 unless given) with `digits` places (2 unless given) and its `suffix`;
  and `help`). A number typed into it is taken as the page's slider takes it: on one shown in % of 0…1, "60" is 0.6;
  on one shown in mm that keeps metres (`max` at most 1), "10" is 0.01; otherwise as it is, inside the range;
- `colour` (`id`, `label`, `value`: `#rrggbb`, `caption`, `changed` where it can follow another colour, `indent` for a
  group's root and shade under its own colour). Moving the picker sets the colour as it goes; Keep colours (a button,
  `group-colour-done`) makes the undo step;
- `label` (`text`, `help`): a setting's name with no control of its own, over the sliders that follow it;
- `buttons` (`items`: `{ id, label, icon, primary, on, disabled, help, fit }`; `icon` is the page's Lucide name; `fit`:
  its own width, not a share of the row's; an item with `text` and no id is words between the buttons);
- `select` (`id`, `label` above it or `aria`, `value`, `options`: `{ value, label, group }` listed under their groups,
  `placeholder`: shown when no option is the value, as on a list that names an action such as Move to a group…);
- `field` (`id`, `label`, `aria`, `value`, `placeholder`, `maxlength`, `live`: set as it is typed, else when Return is
  pressed or the box is left; `items`: buttons beside it, the first of which Return presses, as Save Shape; `search`: a
  search box, which Escape empties; `focus`: a count that goes up when the page asks for the box to take the keyboard,
  as Help › Help does for Help's search box);
- `fold` (`id` `fold-<key>`, `title`, `open`, `rows`): rows that fold away under a title, remembered on this computer.
  `setField('main', 'fold-<key>', open)` opens or shuts it; folded, its rows are still in the table and still answer;
- `topic` (`id` `help-<topic>`, `title`, `hint`: the key of the topic's tool, `open`, `rows`): a Help topic, opened with
  `setField('help', id, true)`. One is open at a time, and only it carries its rows (its text, Show me and Use); with
  one topic found by the search it is open by itself;
- `graph` (`id`, `aria`, `points`: `[t, value]` from root (t 0) to tip (1), `lo`, `hi`, `neutral`, `unit` `pct` or
  `deg`, `snap` `[t, value]` for Shift): Along the lock. The line through the points is `core/along.js`'s `graphAt`.
  `set({ op: 'move', points })` as a point is dragged, with `done` when it is let go (the undo step);
  `set({ op: 'insert', t })` and `set({ op: 'remove', j })` are a step each;
- `profile` (`id`, `points`: `[x, y]` around the profile, y outward, in −1.25…1.25; `ghost`: the profile before it, or
  null): `set({ op: 'move', j, xy })` with `done` when let go, `set({ op: 'insert', j })` (on the edge after point j),
  `set({ op: 'remove', j })`;
- `para` (`text`, and `id` on one a test finds, as `help-none`), `licence` (`title`, `text`, `detail`, `foot`: a generated hair's licence record);
- `kv` (`id`, `items`: `{ k, v }`), `caption` (`id`, `text`), `subhead` (`text`, `detail`), `note` (`text`, `tone`).

`gap` (points above) and `mt` are the page's spacing. Rows come and go with what they describe (the light's sliders
only while it stays put, the generated hair's section only while one is open, one subhead and three sliders per
picture), and a caption's text changes with it, so a host draws whatever the table holds now. The state's `tabs.right`
says which Attributes tab is in front.

## The host (`src/host.js`)

What a page can't do on its own goes through the host. Each part may be async, and the page awaits it:

| Part | The browser's | What it's for |
|---|---|---|
| `download(bytes, name, type)` | a download | Save Project, Export Hair Item, a hairstyle, a fitted generated hair |
| `confirm(text)` → boolean | `window.confirm` | before New Project, opening a hair from the Avatar Editor over work, deleting a preset or a profile |
| `openFile(kind, { accept, input, take })` | clicks the kind's file input | `doc`, `guide`, `head`, `reference`. A host that opens files itself calls `take(file)` with a `File`, or with `null` when the person cancels |
| `save({ asNew })` → `{ saved, name }`, `{ cancelled }` or `{ failed }` | none: Save is the ZIP download | Save and Save As… in a host that keeps projects (VRMX Studio's Library). With it the File menu offers Save (⌘S), Save As… (⇧⌘S) and Save Project as ZIP…; a host that throws or says nothing is taken as failed, never saved |

## Projects a host keeps

A hair project is a folder of files (`src/core/project.js`; on the Mac, `Library/Hair/<Name>/`). A host that keeps
projects moves them as `{ path: base64 }`:

- `projectSnapshot({ name, asNew })` → `{ id, name, mark, files }`: the project's files, once the icon shows the
  hairstyle as it is. `name` renames the project; `asNew` (Save As…) gives it a new id, and its next item is a new item
  (the old item's reference goes; `item.source`, what it started from, stays).
- `markSaved(mark)`: the files of that snapshot are kept. The open project takes the snapshot's name, id and item
  only now, so a save that fails or is cancelled leaves it as it was; it is saved again unless it changed after the
  snapshot (`mark` is the change count it was taken at). A name given meanwhile stays, and if another project is open
  by then, it is left alone.
- `openProjectFiles(files, { copy })` → `{ ok, id, name }` or `{ ok: false, message }`: opens a project in place of
  the open one, without asking (the host asks). `copy` makes a new project from it (a built-in one), with a new id,
  unsaved.
- `openGenerated(glb, { file, name, reference })` → `{ ok, id, name }` or `{ ok: false, message }`: a generated hair
  (a GLB, base64) as a new project, in place of the open one, without asking (the host asks). The hair is kept as
  `Design/generated.glb` with its licence record, under `file` (its name in the record); `reference`
  (`{ base64, type, name }`) becomes the front reference picture; `name` names the project. Unsaved. The Mac's Gaea
  Item Creator opens its hairs this way.

Both opens wait for the page's restore of the project it kept: called right after launch, the restore would otherwise
land after the open and put the old project back.

**Unsaved** means the project has changes not yet kept where the person keeps projects (the Mac app's Library; on the
web, a ZIP download). The page counts the changes the autosave sees, never those made while a project is opened,
restored or cleared; selecting isn't a change. It is kept in this browser's storage, so a reload of unsaved work still
says so. An empty new project and a visit opened by a link start saved; a project kept before the page counted changes reads as unsaved, and with a host that saves, so does a ZIP opened through Open…. A host shows it (the window's dot) and asks
before closing.

## Leaving parts out

`?hosted=top,options,rail,dock,status` (or `setHosted([...])`) leaves those parts of the page out, and the viewport
takes their room. The parts are:
- `top`: the menus;
- `options`: the tool's options row, which still opens at the pointer when a key is held;
- `rail`: the tools;
- `dock`: the Outliner and Attributes;
- `outliner`: the Outliner alone; the Attributes keep the dock and take its whole height;
- `main`, `display`, `materials`, `help`: the Attributes' tab of that name, once a host draws it from its table. The dock's tab row leaves it out, and the
  page never shows an empty panel while it has a tab of its own (with Main hosted it shows Help); a host that draws all four and the Outliner
  leaves out the `dock` as well: when something brings Display forward (a picture opened, Ref chosen in the
  Outliner, the address; Try On's Springs brings Materials), the page goes on showing its own last tab and the state's
  `tabs.right` names the hosted one, for the host to show;
- `status`: the status bar.

`switcher` is the shell's module selector. The shell keeps the list (`window.__studio.hosted`, `setHosted`), so it
applies to every module. A host should leave a part out only when its own replacement is showing.

`hosted` is not a link option: a visit with it keeps and restores the project as any other does.

## The shell's handle

`window.__studio` is `{ modules, active, open(id), onModule(fn), places, place, go(id), onPlace(fn), hosted, setHosted(parts), handle(id) }`
(`handle(id)`: what a module offers the others, mounting it hidden first if it has not been opened; null if it offers
nothing). A host shows its own module selector with it: `open(id)` brings a module to the front without a reload, and
`onModule` hears every switch, including those made with ⌥1 and ⌥2.

The selector's entries are `places` (`{ id, name, title, module }`: Hair, Avatar, Clothes and what a host adds), not
modules: a module that makes clothes stands behind Clothes. `go(id)` goes to one, `place` is the one that is lit, and
`onPlace` hears it change.

## AI agents

The handle has `agent(tool, given, who, app, tell)`, as every module that agents work in (`docs/AGENTS.md`). What it offers is declared in `modules/hair/agent/module.json`, how to use it is in `modules/hair/agent/designing-hair/`, and the code is `modules/hair/src/agent/`.

- One call is one step of Undo with the agent's name on it, and an agent takes back only its own.
- It waits while the person draws a lock, tries the hair on, or has a window open there.
- The hairstyles are the host's: `list`, `open` by name and `save` never reach the page. `open` with `new` does.
- `state().touched` is true when there are changes since the hairstyle was opened. A host asks it before it opens another one for an agent.
- Pictures (`hair_look`), the thumbnail and the project's picture come out also while the page is covered.

## Not yet

- A host that doesn't listen to `onWalk` leaves the walkthrough to the page, whose card says a control the host draws
  isn't on screen just now.
- Try On's Springs scrolls the page's Materials to its Springs section (the section's `anchor`); a host drawing
  Materials brings the tab forward but doesn't scroll to it.
- Renderer (Display) reloads the page with the choice in its address, so a host hears everything again from the new
  page and must hide its parts again (VRMX Studio does, when a navigation commits).
