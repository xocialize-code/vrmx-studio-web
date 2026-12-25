# Scenes and its host

Scenes (`modules/scene`) opens a scene, a whole place in one file (`.vrmxs`, VRMX-S in
[vrmx-specification](https://github.com/xocialize-code/vrmx-specification)), to look around in it, use what stands in it
and take pictures of it. It runs on its own in a browser, where a file is opened or dropped in, and inside VRMX Studio on
the Mac, which lends it the scenes it has, puts its menus in the Mac's menu bar and opens files from the Finder. This is
what the page offers that host.

Nothing is changed in a file. What somebody does with an object (a door opened, a lamp lit) lasts until the scene is
opened again or **Put Everything Back**.

## The handle

`window.__scenes` (`modules/scene/src/handle.js`):

| Member | What |
|---|---|
| `ready` | A promise: the view is there |
| `state()` / `onState(fn)` | A JSON-safe snapshot, and its changes at most once a frame: `ready`, `busy` (what it is doing, in words, or null), `error` (a sentence, or null), `open` (`name`, `id`, `card`: what the host calls it, `own`: a file that isn't in the host's Library yet, `authors`, `size` in metres, `triangles`, `things`, `notShown`), `chosen` (`id`, `name`, `state`, `states`, `uses`), `views`, `view`, `look`, `panel`, `hosted` |
| `menus()` / `onMenus(fn)` | The menu bar as data, in the hair designer's shape (`docs/hair/HOST.md`): `file`, `view`, `object` |
| `do(name, ...args)` | Runs an action (below); `actions` lists them |
| `about(id)` | One object: its name, what it is, its size, author, states, and `uses`: what a character could do with it now and would see happen |
| `setHost(parts)` | Replaces parts of the host (below); returns a function that puts back what was there |
| `stage()` | The view, for measurements: `measure(frames)` (milliseconds a picture takes, graphics card included, with still and with moving shadows) and `figures()` (drawing steps, triangles, pictures and their bytes on the graphics card). Once the card has the pictures the page lets go of its own copies, so a lost card means that the file is read again |

| Action | What |
|---|---|
| `openUrl({ url, name, id, own })` | Opens the scene's file from an address this page may read. `id`: what the host calls it; `own`: a person's own file that could be kept in the Library. → `{ ok, name }` or `{ failed }` |
| `openScene(id)` | One of the host's, through its `open` |
| `openFile(file)` | A `File` |
| `close()` | Closes it and shows the scenes there are |
| `choose(id \| null)`, `goTo(id)` | Chooses an object; comes close to it |
| `use(id, verb)`, `setState(id, state)`, `putBack()` | Does what it offers, as a character would, connections included; puts it into a state; everything as the scene has it |
| `setView(id)`, `setLook(look)` | `outside`, `above`, `entrance` or `camera:<node>`; `finished`, `evening`, `clay` or `wire` |
| `picture({ width, height })`, `savePicture()` | What is seen, as a PNG in base64; or as a download |
| `keep()`, `refresh()`, `runMenu(id)` | Keeps the open file in the host's Library; asks the host again which scenes there are; runs a menu item |

`?hosted=scene-top` (or `window.__studio.setHosted`) leaves out the page's menu row.

## The host

| Part | Without a host | What it's for |
|---|---|---|
| `scenes()` → `[{ id, name, author, picture, kind }]` | none are listed | The scenes there are: `kind` is `ready` (they come with the app) or `yours`; `picture` an address |
| `open(id)` → `{ url, name }` or `{ failed }` | | Where the page can read one of them |
| `keep({ name, id, authors, picture, base64 })` → `{ kept, id }`, `{ cancelled }` or `{ failed }` | no such button | Copies the open file into the Library. `picture` is what is seen now, as a PNG in base64; `base64` the file itself when the page was given it (chosen or dropped here), or null when the host opened it |

## What it does and doesn't do yet

It is the second step of VRMX Studio's plan for scenes: looking. There are no physics, so nobody walks in it, nothing falls
and a door has nothing to push against. Characters, sounds, effects, game rules and films in a scene aren't shown; the
page says what is missing, and it stays in the file. Walking through as Spec, furnishing by hand and agents' tools are the
later steps.
