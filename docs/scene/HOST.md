# Scenes and its host

Scenes (`modules/scene`) opens a scene, a whole place in one file (`.vrmxs`, VRMX-S in
[vrmx-specification](https://github.com/xocialize-code/vrmx-specification)), to look around in it, walk through it as Spec or a character of one's own, furnish it, use what stands in it
and take pictures of it. It runs on its own in a browser, where a file is opened or dropped in, and inside VRMX Studio on
the Mac, which lends it the scenes and the models it has, saves what somebody furnishes, puts its menus in the Mac's menu bar and opens files from the Finder. This is
what the page offers that host.

A file is only written by Save and Export. What somebody does with an object (a door opened, a lamp lit) belongs to the scene from then on, and
is saved with it; **Put Everything Back** gives everything the state it began in. In somebody else's scene that alone doesn't count as a change to save.

## The handle

`window.__scenes` (`modules/scene/src/handle.js`):

| Member | What |
|---|---|
| `ready` | A promise: the view is there |
| `state()` / `onState(fn)` | A JSON-safe snapshot, and its changes at most once a frame: `ready`, `busy` (what it is doing, in words, or null), `error` (a sentence, or null), `open` (`name`, `id`, `card`: what the host calls it, `own`: a file that isn't in the host's Library yet, `authors`, `size` in metres, `triangles`, `things`, `notShown`), `chosen` (`id`, `name`, `kind`, `state`, `states`, `uses`, `at` in metres, `turn` in degrees, `own`: it can be moved and deleted), `furnish` (below), `notice` (what came of the last step, in words, or null), `asks` (the question the page waits for, or null), `walking` (below, or null), `views`, `view`, `look`, `panel`, `hosted` |
| `menus()` / `onMenus(fn)` | The menu bar as data, in the hair designer's shape (`docs/hair/HOST.md`): `file`, `edit`, `view`, `object` |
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
| `walk()`, `stopWalking()` | Whoever is chosen comes in at the scene's entrance; she goes, and everything is as it was. → whether somebody walks |
| `pickWho(id)`, `openPerson(file)`, `forgetWho(id)` | Who walks from now on: `spec`, `spec-f`, `spec-m`, or the id of a character; a character's file (`.vrmxa`); one of the last five goes. While somebody walks, the new one goes on from where she stands |
| `press(code, seconds)` | One of her keys, tapped or held for some seconds: `KeyW` `KeyA` `KeyS` `KeyD` or the arrows, `ShiftLeft` runs, `Space` jumps, `KeyE` does what she is offered, `KeyQ` goes on to the next thing offered. → `walking` afterwards, with `at` (metres) and `yaw` (radians) |
| `putDown(id)`, `setEyes(on)`, `toEntrance()` | Puts down what she took (the last thing, without an id); looks through her eyes or from behind her; brings her back to where she came in |
| `newScene(place, settings, name)` | A new scene: with a place of the host's in it (a room), or, without one, ground and daylight |
| `document()` | The scene's document as it is now (VRMX-S §4) |
| `addModel(id, { x, y }, settings)`, `addFile(file, { x, y })` | Puts one of the host's models, or a `.vrmxi`, `.vrmxw` or `.glb`, where the pointer is on the page, or two metres ahead. → its node's id |
| `put(id, { x, y, z, turn })` | Moves and turns it by numbers, whatever is given |
| `duplicate(id)`, `copy(id)`, `paste()`, `remove(id)`, `rename(id, name)` | The same as the Edit menu, for the chosen object when no id is given |
| `setSetting(id, name, value)` | A setting of a thing that the host made (a sofa's colour, a room's width): the host makes it anew, and it stays where it is |
| `addLight()`, `setHour(hour)`, `setSound(file)`, `addView()`, `addEntrance()`, `setName(name)` | A light; the time of day, 0 to 24; a sound in the background; what is seen now as a view; where one comes in; the scene's name |
| `undo()`, `redo()` | One step |
| `save({ asNew })`, `exportFile()` | Through the host's `save` and `export` |
| `setSnap(on)`, `setPanel(id)`, `answer('yes' \| 'no' \| 'cancel')` | Steps and touching while something is moved; the panel at the right; the answer to `asks` |
| `picture({ width, height })`, `savePicture()` | What is seen, as a PNG in base64; or as a download |
| `agent(tool, given, who, app, tell)` | One of the tools for an AI agent (below) |
| `take({ kind, name, url, model, settings })` | Puts something from another place of the host into the open scene, or into a new one: `kind` is `item`, `held`, `worn` or `model`. With `model`, an id of the host's `models()`, and its `settings`, it is one of those, whose settings can go on being changed here; without, the file at `url`. One step of undo. → `{ ok, name, place }` or `{ ok: false, message }` |
| `keep()`, `refresh()`, `runMenu(id)` | Keeps the open file in the host's Library; asks the host again which scenes there are; runs a menu item |

`state().furnish`: `undo` and `redo` (what each would do, or null), `unsaved`, `mine` (made here or in the Library), `making` (what the host is making, or null), `models` (how many
the host has), `light` (`hour`, `views`, `sound`, `entrance`), `settings` (of the chosen object, when the host made it), `snap`, `clipboard`.

`?hosted=scene-top` (or `window.__studio.setHosted`) leaves out the page's menu row.

## Walking

`state().walking` is there while somebody walks: `offer` (what `KeyE` would do now: `label`, `of`, and `more`, the labels
of what `KeyQ` goes on to; or null), `seated` (on what, or null), `driving`, `eyes`, `has` (`id`, `name` of what she took,
the last one first).

She walks in a copy of the scene, with the VRMX Engine's physics: walls stop her, loose things give way, doors open, seats can be
sat on, a vehicle can be driven, and what is wired up works as in a game. The open scene isn't touched, so nothing has to be put back
when she goes. Things begin in the state they are in when she comes in, not in the file's.

- **Who she is.** Spec, Spec-F or Spec-M in a blouse and trousers, or a character of one's own from the Avatar Editor, which hands her over (`docs/AGENTS.md`; the last five are kept for all modules, `src/studio/people.js`). `state().who` says who:
  `id`, `name`, `kind`, `coming` (the name of somebody who is on her way) and `kept`. She belongs to the page: nothing of her goes into a scene. Changed in the Avatar Editor, she is brought up to date when one comes back here.
- **What is read for it.** Spec is dressed when the page is built (`modules/scene/scripts/walker.mjs`, from vrmx-core's wardrobe and a hair of the library), and the motions are the engine's free ones (`content/starter`, CC0). Both are in `models/walker/`, 8 MB,
  read the first time somebody walks. A character's own motions go before the free ones. A page built without Spec's file has neither Spec nor the figures.
- **Her size.** The camera follows at 95 % of the height of her head's joint, so a small character is seen as closely as a tall one. The engine sees to the rest: she sits on the seat and stands on the floor whatever her size.
- **Without clothes** she walks in the plain grey suit (`src/studio/stage/suit.js`), as in the Animation Studio.
- **What she holds** stays in her hand while she walks, and is put away while she sits or carries something of the scene.
- **Where she comes in.** The scene's entrance (VRMX-S §9), else before the scene on its near side.
- **What stops her.** The collision shapes in the files. A model that has none stops her with its own surface.
- **What hangs overhead** (the tag `overhead`, VRMX-S §6), such as a ceiling, is left out of the picture while the camera is above it.
- **A thing with a way to be carried** (`carry`, VRMX-I §9) is shown in her hands. Anything else she takes is only listed.

## Furnishing

- **Dragging.** What is chosen is dragged across the floor, onto a table, along a wall, and what stands on it goes along. Near a wall or another object it touches it, and it
  is never put into one. The ring round it turns it in steps of 15 degrees. Option leaves out the steps and the touching.
- **What hangs** (`placement`, VRMX-I §4.1) goes onto the wall under the pointer or up to the ceiling.
- **A room is several objects:** its walls, a ceiling (`overhead`), and each door, so that a door opens on its own and the ceiling steps aside. They belong together: they are moved
  with numbers, never by a stray pull, and a setting of the room changes all of them.
- **What the host made** keeps from which model and with which settings in its node, `extensions["x-vrmx-studio.model"]` (VRMX-S §11, S11): `{ model, settings, sliders, pieces }`, or
  `{ model, piece }` for what belongs to it. `settings` is what somebody set about this one; `sliders`, only for a draft whose sliders had been moved, is where
  they stood when it was made. So a new color changes the color, and not the height as well because the draft is higher by now; an agent's `renew` takes the draft as it is.
  When its model is gone it stays as it is, and the page says that its settings can't be changed any more.
- **A lamp** gets a light of the scene's where it glows (VRMX-S S5), on in the states in which it does.
- **A new scene** has solid ground (a `Collider`), so nobody falls who goes out of the door in a game.
- **What the page doesn't show** (characters, rules, effects) stays in the document and is saved again as it was.
- **Whose it is.** Whoever saves is added to the authors that are there. Before an export the page says which things in it others haven't allowed to be passed on.

## For an AI agent

`docs/AGENTS.md` says what a host gives and gets: `agent(tool, given, who, app, tell)`, in the handle the module offers the others, and as `do('agent', …)` here. The code is in `modules/scene/src/agent/`. What an agent is told of the
tools is in `modules/scene/agent/module.json`, and what it reads first in `modules/scene/agent/furnishing-scenes/SKILL.md`.

| Tool | What |
|---|---|
| `list { filter }`, `list { name }` | What is open, the scenes, the models; or one model with its settings |
| `open { name }`, `open { new, name, start: { place, settings } }` | Opens a scene, or begins one. Refused while the open one has changes that aren't saved: the page asks nobody |
| `read { id }` | The scene in numbers: the room from wall to wall, measured with rays (`edit/room.js`), its doorways and windows, every object with its place, and what stands wrong, leaves that come through a wall as well; or one object |
| `do { steps }` | Up to 60 steps: `add`, `put`, `set`, `renew`, `remove`, `copy`, `rename`, `use`, `light`, `hour`, `name`, `entrance`, `view`, or `undo` alone |
| `look { views, look, size, marks, character }` | Up to 8 views in one picture. The person's own view stays as it is. `character { name, sit, seat }` or `{ name, at, turn, facing }`: somebody is in it, posed by a walk that nobody sees (`scene/somebody.js`), and gone afterwards |
| `check { walk, stop }` | The scene as a file for the host to try out (not compressed: it is read again at once), with where one comes in and what stands wrong |
| `import { name, url }` | From then on the file is a model like the others, for as long as the page is there. A character's (`.vrmxa`) is who walks here from then on |
| `save { name }` | Into the host's Library under a name that is free, or again over the open scene when this agent made it (its card's `agent`) |
| `export` | The scene as a file, with whose things may not be passed on |

- **One call is one step of undo**, with the agent's name in front: "Claude Code: Add Sofa and 5 more". The first step that fails stops the rest, and nothing of it stays; what came before it does. An
  agent undoes only its own calls. The name of the scene is no step.
- **A scene is an agent's own** for as long as nobody else has saved it or worked on it by hand. A lamp that somebody lit, or a door they opened, is no work (`Furnishing.othersThan`). Then it is the person's, and no
  agent saves over it.
- **It waits** while somebody walks through the scene, holds something or is being asked something.
- **Places are said in words** (`edit/standing.js`): `wall`, `on`, `beside`, `at`, and `turn` or `facing`. With a height in `at`, `on` finds the shelf that is there, and says at which heights there are some when none is. What then stands in something else is told, not mended: `edit/overlap.js` compares the
  collision shapes, so it says what a game would feel.
- **Heights are counted from 0**, in what is told and in what is given, and `at` is the thing's own origin.
- **What is loose is put down a tenth of a millimetre above** (`HAIR` in `edit/placing.js`), by hand as well. A cylinder that stands on a thin, wide cylinder at a distance of exactly 0 falls through it
  in Rapier 0.21: a round cup on a round table. The engine rounds the edges of loose cylinders since its commit e7ace76, so a scene from elsewhere with its cups at exactly 0 holds as well. What still falls is a small cup that stands
  0.31 mm inside the table, the size of that rounding, and the gap keeps clear of that too.
- **Nothing waits for a frame.** An agent's own window mostly covers the page, and then WebKit draws none: `stage.shots` draws by itself, and `stage/covered.js` gives three.js another way to pause.

## The host

| Part | Without a host | What it's for |
|---|---|---|
| `pictures`: `'half'` or `'full'` | full | How large a scene's pictures are shown. `half`, where memory is short: each half as wide and half as high, a quarter of the memory (`stage/pictures.js`). Say it before a scene is opened. The files keep their pictures as they are, and so does everything that is saved or exported |
| `scenes()` → `[{ id, name, author, picture, kind, agent }]` | none are listed | The scenes there are: `kind` is `ready` (they come with the app) or `yours`; `picture` an address; `agent` as the last `save` gave it, or left out |
| `open(id)` → `{ url, name }` or `{ failed }` | | Where the page can read one of them |
| `keep({ name, id, authors, picture, base64 })` → `{ kept, id }`, `{ cancelled }` or `{ failed }` | no such button | Copies the open file into the Library. `picture` is what is seen now, as a PNG in base64; `base64` the file itself when the page was given it (chosen or dropped here), or null when the host opened it |
| `models()` → `[{ id, name, about, group, picture, kind, place }]` | only files can be added | What somebody can put into a scene: `ready`, `yours`, or `agent`, a draft that an agent made and nobody has kept yet. `place`: a scene can begin with it, such as a room |
| `model({ id, settings, sliders })` → `{ name, pieces, settings, sliders }` or `{ failed }` | | Makes one with these settings. `sliders`: where a draft's sliders stood when the thing was made, as an earlier answer gave them; left out, they are taken as they stand now. The answer has those it was made with. `pieces`: `[{ url, ext, key, name, overhead }]`, the object itself first, then what belongs to it, by `key`, which stays the same whatever the settings. `settings`: `[{ name, label, kind, value, initial, number, least, most, choices, step }]`, where `kind` is `length`, `number`, `whole`, `choice`, `color`, `text` or `yes`, a length in metres |
| `author()` → a name, or null when somebody would rather not say | a field in the panel | Who saves it |
| `save({ name, over, authors, picture, base64, by, agent })` → `{ saved, id }`, `{ cancelled }` or `{ failed }` | a download | Writes it into the Library, over the scene `over` when there is one. `saved` is the name it got. `by`: the agent that saves it, left out for the person; refuse it when `over` is another's. `agent`: whose the scene is from now on, to be kept with it; left out: the person's, and an older mark goes |
| `export({ name, base64 })` → `{ exported }`, `{ cancelled }` or `{ failed }` | a download | One file for elsewhere |

## What it does and doesn't do yet

It has all five steps of VRMX Studio's plan for scenes: looking, walking through, furnishing by hand, and an agent that furnishes. While one furnishes there are no physics:
nothing falls, and a door has nothing to push against. Nothing is scaled, a room has one storey, and several objects can't be chosen at once. Characters, sounds, effects, game rules and films in a scene aren't shown; the
page says what is missing, and it stays in the file. Clothes and hats that lie about can be taken but not put on.
