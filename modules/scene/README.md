# Scenes

A module of VRMX Studio for the web: opens a scene (VRMX-S, one `.vrmxs` file with everything in it) with the VRMX
Engine, to look around in it, step inside, walk through it as Spec or a character of one's own, furnish it, use what stands in it and take pictures of it. The host's side of it is in
[`docs/scene/HOST.md`](../../docs/scene/HOST.md).

| File | What |
|---|---|
| `src/scene/world.js` | A scene as the engine has it: the file read and held to its own list (`@vrmxg/scene/container`), its objects placed, their states and connections working. No page and no graphics card, so the tests run it as the page does |
| `src/scene/walk.js` | Somebody walks through it: a second tree made from the files that are open already, with physics, whoever is chosen, a camera behind her and the engine's interaction. No picture, so the tests walk as the page does. Loaded only when somebody walks: the physics alone are 4 MB |
| `src/useWho.ts`, `src/scene/who.js` | Who walks: Spec, the other figures, or one of the last five characters that came from the Avatar Editor, brought up to date when she was changed there; and what makes a character's file ready to walk |
| `src/scene/somebody.js` | Somebody who stands or sits in the scene for one picture, posed by a walk that nobody sees, with the side from which one sees her best |
| `src/stage/walkKit.js`, `scripts/walker.mjs` | What a walk needs besides the scene; and the build step that dresses her (5 seconds the first time, then from `node_modules/.cache`) |
| `src/edit/furnish.js`, `follow.js` | Furnishing: the scene's document in an `EditorSession` of `@vrmxg/editor-core`, which has the undo and the clipboard, and the steps on top of it. `follow.js` brings the open scene in line with the document after each, so that the page never edits the picture by itself. No page needed: the tests furnish too |
| `src/edit/placing.js` | Where a thing may stand: on a floor, on a table, against a wall or on one, under the ceiling |
| `src/edit/daylight.js`, `glow.js`, `sound.js` | The hour as sun and sky; the light of a lamp; a sound made into a WAV |
| `src/edit/standing.js`, `room.js`, `overlap.js` | For whoever furnishes without seeing it: a place said in words ("against the back wall", "on the table"), the room in numbers, and what stands in what |
| `src/agent/` | The tools for an AI agent: `agent.js` (what there is, and when it has to wait), `steps.js` (what it does), `report.js` (the scene in words), `views.js` (what it looks at). No page needed but for pictures: `tests/agent.test.js` furnishes through them |
| `agent/furnishing-scenes/` | How to furnish well, for an AI agent: a skill in the Agent Skills format. A host serves it (VRMX Studio on the Mac does, over MCP), and a test holds it to the steps there are |
| `src/useFurnish.ts` | What the panels and menus do with them, and the host's models, saving and exporting |
| `src/stage/hands.js` | Dragging and the ring, and the signs of lights and of the entrance |
| `src/scene/joints.js` | Doors and drawers that hang on a joint, moved without physics |
| `src/scene/words.js` | What the page says: names, sizes, what went wrong, what isn't shown |
| `src/stage/stage.js` | The view. It draws only when something changed, and the shadows only when something moved: a room at rest costs nothing |
| `src/stage/covered.js` | What three.js waits for while the window is behind another |
| `src/stage/views.js`, `lookRound.js`, `looks.js` | Where the camera stands; looking around from there; clay, edges and evening |
| `src/App.vue`, `src/panels/` | The page, in the hair designer's frame |
| `src/handle.js` | `window.__scenes`, for a host and for sessions |

**Objects** in the page are the scene's Item and Model nodes. Clicking one through a window means what is behind the
glass. A double click does the first thing it offers.

**Four traps.** The clipboard and the document are plain data that gets copied with `structuredClone`: Vue's deep `reactive` wraps them and the copy fails, so they
are kept in `shallowReactive` and `shallowRef` (`tests/steps.test.js`). The walk shares the open scene's geometry, materials and pictures, whose copies in memory are gone once the card has them
(`pictures.js`): whatever ends a walk must free only what is hers. `RenderHost` sets a light's values from its node's `props`, so the evening changes the live nodes' props and
keeps the scene's own beside them (`dayProps`). And the shadows are frozen (`shadowUpdate: 'once'`): whoever changes
something that throws a shadow has to call `changed()`.

```
npm test -w modules/scene        # the specification's sample scenes, from ../vrmx-specification
```
