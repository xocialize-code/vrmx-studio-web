# Avatar Editor

VRMX Studio's editor for characters (VRMX-A, `.vrmxa`), a module of VRMX Studio for the web. A character is Spec with
edits: its body and face, skin, eyes and hair. It is saved as a `.vrmxa` that vrmx-core's checker passes. The plan is
`vrmx-studio/Docs/plans/AVATAR-EDITOR-PHASE-1-PLAN.md`, and the design is `docs/avatar/DESIGN.md` at this repository's
root.

**How far it is:** phase 1 step 3, the frame (2026-12-06). It has the stage with the character and its appear
animation, the Character panel, New / Open / Save, and the session handle. The look's panels come next: Body and Face
with undo (step 4), Eyes (step 5), Hair (step 6), then the thumbnail, measurements and Export VRM on Save (step 7).

## Build and test

It is built only as part of the shell, from the repository's root:

```bash
npm install
npm run build        # dist/, served by any static server; ?module=avatar opens it in front
npm test -w modules/avatar
```

The tests run in Node: the store's New, Open and Save on the specification's own fixtures
(`VRMX/vrmx-specification/fixtures`), and the stage's plain parts. The drawing is checked in a browser.

## What is where

| Path | What |
|---|---|
| `src/module.ts` | The module's entry for the shell (`src/modules.ts`): the frame's stylesheet, sql.js for the browser, the root component |
| `src/App.vue` | The frame: the top row with the menus and the module selector, the options row (view, expression, Blink, Appear), the rail, the stage, the dock's edge, the dock (the Character panel) and the status bar |
| `src/character/store.js` | The open character: New (a copy of Spec), Open (vrmx-core's `readBundle`; a broken file is refused whole, with the checker's reason), Save. Runs in Node as in the browser |
| `src/character/sqljs.js` | sql.js for a bundle's `character.sqlite`, from vrmx-core's own copy, in the browser only |
| `src/stage/stage.js` | The stage on the VRMXG engine's render host: Spec with the edits live (vrmx-core `createLiveEdits`), the key light from the camera, floor rings, the views, expressions and Blink, the appear animation (`@xocialize/stage-effects`), GPU-loss recovery. Ported from VRMXA Avatar Studio's stage, cut down |
| `src/stage/views.js` | The stage's plain parts: the views and their framings, the expressions menu, the appear animation's look |
| `src/handle.js` | `window.__avatarEditor` |
| `src/styles/avatar.css` | The few rules of its own (`av-`) |

**Its frame is the hair designer's.** The Avatar Editor uses the hair designer's frame stylesheet and its menu bar as
they are (`@hair/styles/studio.css`, `@hair/components/MenuBar.vue`: the `.hs-` regions at their sizes), so switching
modules never moves the frame (DESIGN §1). When the frame is drawn in both looks, it moves into the studio kit
(`src/studio`) for both modules.

## How it works

- **The stage shows Spec with the character's edits applied live.** It never loads the bundle's `avatar.vrm`, which
  has the edits baked in. Opening a character applies its edits to Spec, which is already loaded, and plays the appear
  animation again. A character made on another base is shown on Spec, and the panel says so.
- **The appear animation** builds the figure up from the floor when it first shows, on New and on Open. **Appear**
  replays it. The model is compiled while hidden, then the paused animation is compiled, so the first frame never shows
  the figure whole (the old studio's order).
- **Save** writes the edit document only when it was edited here or the character is new. vrmx-core's `editsForSave`
  stamps the editor's name in the document, so writing an unedited document back would change its hash, which
  `avatar.of` and `measurements.of` record. `avatar.vrm` would then be drawn again and the measurements marked stale.
  So a file saved unedited keeps every entry byte for byte except its manifest: the tests check this on the full
  fixture. One exception: a character whose permissions are Spec's, never chosen, gets them written as shown, the
  strictest (vrmx-core `writeShownPermissions`, the old studio's LIC-3), so its `avatar.vrm` changes in its meta. The
  minimal fixture is such a file, and its test checks exactly that. `avatar.vrm` is
  drawn again (vrmx-core `redrawAvatar`) for a new character, or when it no longer matches its edits and closet. Then
  come the permissions as shown, a new revision, `writeBundle`, and `checkBundle` on the bytes written.
- **What it carries without editing yet:** the closet (worn hair and items), eyes, mouth, skin layers, animations,
  voices and the database. They are kept as they are. The stage doesn't show worn hair and clothes yet. It does show
  the edit document's drawn hair, which live edits draw.
- **Inside the shell** it takes keys only while it is in front, and its stage draws nothing while hidden.

| Keys | |
|---|---|
| 1, 2, 3 | Front, Side, Face |
| ⌘O | Open a `.vrmxa` (or drop one on the window) |
| ⌘S | Save |

## The handle

`window.__avatarEditor` is the stand-in for the Mac app's MCP, like the hair designer's `window.__hairEditor`:

- `ready`: a promise that settles once the first character (a new one from Spec) is in place. The commands wait for it.
- `state`: the open character (name, file name, revision, edits, what it wears, the last save and its findings).
- `stage`: `setView`, `setExpression`, `blink`, and `appear({ autoplay: false })`, which returns the animation paused
  so you can `seek(t)` it.
- `store`: `bundle()`, `doc()`, `specBytes()`.
- `commands`:
  - `newCharacter({ name })`;
  - `open(bytes, fileName)`;
  - `save({ download: false })`, which returns the bytes and vrmx-core's findings without a download;
  - `setView`, `setExpression`, `blink`, `appear`.

## Not yet

- **A new character's Save has one warning,** `bundle.thumbnail`. The thumbnail is made from the stage in step 7.
- **Drawn hair in the build-up, on WebGPU:** live edits draw a character's drawn hair (the edit document's
  `hairDesign`, a tuft on the full fixture) with a plain `MeshToonMaterial`. On WebGPU the appear animation can only
  cut node materials, so the drawn hair shows whole while the figure builds up. On WebGL it is cut. To settle with the
  Hair step (6).
- **Not built yet:**
  - the look's panels, undo, and the work kept in the browser between visits;
  - Export VRM;
  - worn hair and clothes on the stage;
  - the eyes' and skin's layered textures on the stage.
- **The shell's look switch:** the studio is dark only for now (the shell sets it), as the hair designer is.
- **The view box** at the stage's top right (DESIGN §5) isn't there yet; the view's name is.
