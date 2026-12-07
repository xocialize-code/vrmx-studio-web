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
| `setHost(parts)` | Replaces parts of the host (below); returns a function that puts back what was there before |
| `host()` | `{ name, replaced }`: which parts a host has replaced |
| `setHosted(parts)` | Which parts of the page to leave out (below), without a reload |

**The state:** `module`, `tool`, `placeMode`, `rail` (each group's shown tool), `sculpt` (with its `target`),
`proportional`, `rootBrush`, `brush`, `sketch` (its settings and a stroke count), `display` (`mode`, `showWalls`,
`keepOut`, `layer`, `surface`), `rootArea` (the painted cells, the share of the head, how many locks are rooted
outside, whether anything is painted), `twistLock` (the profile lock whose twist the Twist brush paints, or null), `workspace`, `tabs` (`left`, `right`), `tryOn`, `selection` (counts per kind, the group, whether
the generated hair is selected), `generatedHair`, `undo`, `redo`, `revision`, `message`, `dialog`, `busy` and `hosted`.

**The actions:**
- tools: `pickTool`, `useBrush`, `setPlaceMode`;
- settings: `setSculpt`, `setProportional`, `setRootBrush`, `setBrush`, `setSketch`, `setDisplay`, `setWorkspace`,
  `setTabs`. Each takes the keys to change, and ignores keys the setting doesn't have;
- view and history: `viewFrom`, `toggleTryOn`, `undo`, `redo`;
- files: `newProject`, `saveProject`, `openFile(kind)`, `exportItem(kind)`;
- dialogs: `showDialog`, `startWalk`;
- menus: `runMenu(id)` runs a menu item as a click on it would, checking again that it isn't disabled
  (`{ ran: false, why: 'disabled' }` if it is);
- the tool options' buttons: `rootsFromHairline`, `selectRootsOutside`, `clearRoots` (Roots), `traceSketches`,
  `clearSketches` (Sketch, the sketches seen from here), `fitToHead`, `resetPlace` (Place).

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

## The host (`src/host.js`)

What a page can't do on its own goes through the host. Each part may be async, and the page awaits it:

| Part | The browser's | What it's for |
|---|---|---|
| `download(bytes, name, type)` | a download | Save Project, Export Hair Item, a hairstyle, a fitted generated hair |
| `confirm(text)` → boolean | `window.confirm` | before New Project, opening a hair from the Avatar Editor over work, deleting a preset or a profile |
| `openFile(kind, { accept, input, take })` | clicks the kind's file input | `doc`, `guide`, `head`, `reference`. A host that opens files itself calls `take(file)` with a `File`, or with `null` when the person cancels |

## Leaving parts out

`?hosted=top,options,rail,dock,status` (or `setHosted([...])`) leaves those parts of the page out, and the viewport
takes their room. The parts are:
- `top`: the menus;
- `options`: the tool's options row, which still opens at the pointer when a key is held;
- `rail`: the tools;
- `dock`: the Outliner and Attributes;
- `status`: the status bar.

`switcher` is the shell's module selector. The shell keeps the list (`window.__studio.hosted`, `setHosted`), so it
applies to every module. A host should leave a part out only when its own replacement is showing.

`hosted` is not a link option: a visit with it keeps and restores the project as any other does.

## The shell's handle

`window.__studio` is `{ modules, active, open(id), onModule(fn), hosted, setHosted(parts) }`. A host shows its own
module selector with it: `open(id)` brings a module to the front without a reload, and `onModule` hears every switch,
including those made with ⌥1 and ⌥2.

## Not yet

- The panels as data (§5.3 of the plan): the Attributes panel's groups, labels, ranges and units as tables. Deferred
  to step 7, where the native right panel is built from them.
