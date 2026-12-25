# Scenes

A module of VRMX Studio for the web: opens a scene (VRMX-S, one `.vrmxs` file with everything in it) with the VRMX
Engine, to look around in it, step inside, use what stands in it and take pictures of it. The host's side of it is in
[`docs/scene/HOST.md`](../../docs/scene/HOST.md).

| File | What |
|---|---|
| `src/scene/world.js` | A scene as the engine has it: the file read and held to its own list (`@vrmxg/scene/container`), its objects placed, their states and connections working. No page and no graphics card, so the tests run it as the page does |
| `src/scene/joints.js` | Doors and drawers that hang on a joint, moved without physics |
| `src/scene/words.js` | What the page says: names, sizes, what went wrong, what isn't shown |
| `src/stage/stage.js` | The view. It draws only when something changed, and the shadows only when something moved: a room at rest costs nothing |
| `src/stage/views.js`, `lookRound.js`, `looks.js` | Where the camera stands; looking around from there; clay, edges and evening |
| `src/App.vue`, `src/panels/` | The page, in the hair designer's frame |
| `src/handle.js` | `window.__scenes`, for a host and for sessions |

**Objects** in the page are the scene's Item and Model nodes. Clicking one through a window means what is behind the
glass. A double click does the first thing it offers.

**Two traps.** `RenderHost` sets a light's values from its node's `props`, so the evening changes the live nodes' props and
keeps the scene's own beside them (`dayProps`). And the shadows are frozen (`shadowUpdate: 'once'`): whoever changes
something that throws a shadow has to call `changed()`.

```
npm test -w modules/scene        # the specification's sample scenes, from ../vrmx-specification
```
