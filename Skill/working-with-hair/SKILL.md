---
name: working-with-hair
description: Working with VRMX hair, in the web hair module (VRMXA Hair Editor 2.0, vrmx-studio-web `modules/hair`) and later in VRMX Studio on the Mac. Covers the pipeline that turns a picture into a worn hair item (Gaea's HairDeck, seeds, the Klein wig or clean step, Open Generated Hair, Fit to Head and Scalp, locks from spring chains, refining many locks at once, colour, Try On, export to `.vrmxw`, vrmx-core's checkItem), how a session drives the editor (build, serve, the `window.__hairEditor` handle, links, the traps), the model facts that have bitten, the checks before a commit, and the rights rules. Use it whenever a task touches the hair editor or a hair item, even when the user only says "the hair", "the locks", "strands", "a generated hair", "HairDeck", "Gaea hair", "Try On", "a challenge run", "`.vrmxw`", or "make this hair match the picture".
---

# Working with hair

The hair module is `VRMX/vrmx-studio-web/modules/hair` (private repository xocialize-code/vrmx-studio-web). It is the
web hair designer, which will move into VRMX Studio on the Mac. Driving it from a browser handle, as set out below, is
the stopgap until the Mac app's MCP covers it. When that MCP lands, the "Driving the editor" section gets rewritten
around it.

**This skill holds the workflow, and the documents hold the knowledge.** Read them; don't rely on a copy here. Every
finding goes into BEST-PRACTICES, not into this file:

| Document | What it holds |
|---|---|
| `/Volumes/Satechi/Development/VRMX/vrmx-studio-web/docs/hair/BEST-PRACTICES.md` | Every practice found so far: pictures for HairDeck, seeds, Klein, fitting, drawing, export, testing, rights. Each marked measured, seen or rule. **Add each new hair finding here, as you find it, in its format** |
| `…/docs/hair/GAEA-STEP.md` | The Gaea step by hand, and `scripts/gaea-hair.mjs` |
| `…/docs/hair/GAP-PLAN.md` | What the editor does and lacks, each row with its evidence; the latest work is at the end |
| `…/docs/hair/challenge/run-N.md` | The challenge runs: a picture, through Gaea, cleaned up in the editor, exported, with the gaps found. Run 3 is the latest and the longest |
| `…/modules/hair/README.md` | Build, the engine, the head, the checks, and a row for every feature |
| `VRMX/vrmx-studio/Docs/HAIR-EDITOR-2.0-PRD.md` | The requirements (H2-1…H2-31) |

## The pipeline (runs 2 and 3)

1. **The picture.** Follow BEST-PRACTICES "Pictures for Gaea". The operator has authorized using any of our image
   models to make pictures of our own for Gaea that aim at a particular development need (a plait, a ringlet, a
   sweep): an original picture has none of a third-party picture's limits. Hair that blows sideways, or a small full-body standing
   picture, spreads into a wide cape. The Klein **wig sheet** (`--prep wig`, which needs `--box`) gives a tidy hair,
   but it comes out symmetric and loses plaits. `--prep clean` can recolour very dark hair, and the colour check can't
   see it (black has no hue). For a picture to trace, not a hair item, make the wig sheet with the script and drop
   it on the front plane: the web editor has no Gaea step of its own since 2026-12-06 (the operator's word). On the
   Mac the Gaea Item Creator does these steps (below). A hat over the hair: `--prep hat` (Klein seed 3 was the
   cleanest in run 4).
2. **Through Gaea:** from `modules/hair`, run
   `node scripts/gaea-hair.mjs PICTURE --box x,y,w,h --seeds 42,7,3,11 [--prep wig|clean|hat]`. Output goes to the
   git-ignored `work/gaea-hair/`.
3. **Pick the seed by measuring, not by eye.** Seeds differ more than small box changes do. Compare the hairs with
   `npm run fit-report HAIR.glb` and `npm run compare-hair A.glb B.glb …` (size, depth, lowest point).
4. **In the editor:**
   1. Open Generated Hair.
   2. **Fit to Head**, then **Fit to Scalp**. Read how much of the scalp started inside the head: 28 % for a bob, 54 %
      for a wig sheet.
   3. **Make Locks from Its Spring Chains**, as Strands.
   4. **Scalp cover.**
5. **Refine many locks at once.** Select a group's locks (the outliner, or `selectGroupLocks`). Then use the
   many-locks panel:
   - Tips (B19): blunt, width, length.
   - Along (B10): width, depth and twist; the flat locks among them take width and twist.
   - Mesh (H2-22): Split curved edges (rounder round locks) and a Loop length of their own. Split ×N multiplies a
     round lock's points by N, so keep it for locks seen up close.
   - **Waves:** add to the rest, set Depth, Waves, Plane and Regular together. Each lock gets a seed of its own.

   - **Length:** Longer by adds (or takes off) the same length on each, from From (a third of each lock); the tip
     carries on along its own direction.

   - **A straight hem:** in the group's properties, Straight hem › Cut the ends straight, for a bob or a blunt fringe. Set
     the tips blunt first. It is a setting, so it can be moved or taken off later, and it shows in Mesh mode and Try On.

   Shape one lock's end with a proportional drag of its tip (B13). Dead space between strands is not a gap; tufts and
   strands standing off the head are.
6. **Colour:** set the base and shade from the picture's hair, on every hair group, the cover and any extra lock. Then
   check it in Try On's light.
7. **Check the eyes:** Meshes › Check Hair in the Eyes looks from seven angles and selects any lock inside an eye
   socket; Move Hair Clear of the Eyes moves them out (one undo step). From a session: `commands.eyeCheck()` for the
   raw result, `commands.checkEyes(true)` to move.
8. **Try On**, held still and in Sway. Strands must stay put held still. The fix for sprawl is colliders inside the
   skin (a7e6de4).
9. **Export Hair Item…** to `.vrmxw`. Run vrmx-core's `checkItem`; expect no findings. The browser download needs the
   user to click Save, after which the file is in `~/Downloads`.
10. **Write the run up** (if it's a challenge run) in `docs/hair/challenge/run-N.md`: steps with numbers, how close it
   came, gaps found, not exercised. Add the findings to BEST-PRACTICES.

What HairDeck can't give, so expect to make it by hand: flat ringlets, ornaments that come out as cards, a thick tail
that comes out as a few thin cards, and asymmetry and sweep (it drops drill ringlets and evens a lopsided cut). A
TRELLIS.2 sculpt with its head taken out keeps ringlets and asymmetry: trace those from it. Its `preview.png` is
always drawn from three-quarter, so don't judge which way the sculpt faces from it. The corpus has
one of each (`corpus/hair/ringlets-wig`, `sweep-wig`, `ponytail-wig`). HairDeck can give plaits, but Make Locks from Its Spring
Chains cuts each into short strands. Delete them, draw one curve down the plait's middle, and **Make braid** on it
(H2-20, `core/braid.js`): three strands over and under, Width, Tightness, Depth, and a Tuft after the tie. A crown
plait's curve goes above the hair by half the plait's depth.

TRELLIS.2 (`mesh.generate`, `trellis2-512`) on a wig sheet gives a good sculpted shape to trace, once its mannequin
head is taken out (`scripts/hair-only.mjs`). It is a shape, not an item: it has no bones, and it lands at the origin
about 1 m tall. Open it as a generated hair and Fit to Head: a hair
that isn't where HairDeck puts one is moved and sized there first (`placeOnSpec`), then fitted. It is lined up by its
crown, or by the front of its fringe when that fit stops at a limit (a high ponytail's top is the tie: `betterPlacing`);
the message says which.

**Our own corpus** (`VRMX/vrmx-studio-web/corpus/hair/`; its rules and the commands are in its README). Gaea's image
models (`image.generate`: `z-image-turbo`, `z-image`, the Klein 4B models; `image.edit`: Klein, Z-Image) can make
original pictures aimed at a development need, and the operator has authorized it. Keep those of good enough quality
for the VRMX-A module's testing and development; being ours, they and what is made from them may go into the
repository. The steps:
1. `node scripts/gaea-picture.mjs NAME --prompt … --seeds 1,2,3,4` into `work/corpus/NAME/`. The prompt describes the
   hair, the framing and the light, never a character, franchise, artist or studio. For a wig sheet, ask Z-Image for
   the wig alone with the face area white: Klein's `--prep wig` invents ornaments on a plain hair.
2. Look at every picture, pick one, then `gaea-hair.mjs` (HairDeck, `--out work/corpus/NAME/hairdeck`) and
   `gaea-sculpt.mjs --hair-only --points 40000` (TRELLIS.2, which always puts a mannequin head inside a wig; the
   hair with it taken out; and a points copy of the hair).
3. Copy the picked picture, the meshes, the points copy and the `steps.json` records into `corpus/hair/NAME/` and
   write its `item.json`. Meshes go to Git LFS (`.gitattributes`), points copies to plain git; Gaea's own job records
   stay out (they hold this Mac's paths).
   `npm run check` (`check-sculpt.mjs`) fits every item's sculpt on Spec.

## The Gaea Item Creator on the Mac (run 4)

VRMX Studio's native Gaea module (the module selector's third choice) does the pipeline's steps 1–4 with the app's
own engine connection; `docs/hair/challenge/run-4.md` is the run through it. Runs are kept in the working folder's
`Gaea/`, one folder each with `run.json`, `pictures/` and `hairs/`. An agent drives it through the app's probe
(AppProbe `probe_command`), and reads state `gaea`:

1. `gaea.show`, then `gaea.engine {url}` (Gaea's MES address) if no engine is chosen. It chooses Gaea in the
   person's own settings: say so.
2. `gaea.newRun {name}` or `gaea.openRun {path}`, then `gaea.picture {path}`.
3. `gaea.edit {preset: hat|clean|wig, seed}` (the presets are `gaea.js`'s) or `{instruction, seed}`, or
   `gaea.generate {prompt, seed}`. Jobs run in the background: poll state `gaea` until `busy` is empty.
4. `gaea.box {x, y, width, height}` on the picture in front (fractions), `gaea.hairs {seeds}`, then compare the
   hairs with `compare-hair` before choosing.
5. `gaea.open {hair, reference?, discard?}` opens the hair in the hair designer as a new unsaved project; the picture
   goes in as the front reference only when asked. From there the hair designer's own probe commands
   (`hair.execute {command}`) do Fit to Head and the rest.

## Driving the editor from a session

**Build and serve.** Since 2026-12-06 the hair designer runs inside VRMX Studio for the web, the shell at the
repository's root. From the root, run `npm install` once (one npm workspace) and `npm run build`; it fetches the engine
the first time and writes the root's `dist/`. The build **empties `dist/`**, so anything you put there for the browser
(a test GLB, a document) has to be copied in again after each build. Serve `dist/` with any static server, started in
the background. The user's own launch entry (`VRMX/vrmx-studio/.claude/launch.json`, `vrmx-studio-web`) serves the
root's `dist/` on 127.0.0.1:5180. `modules/hair` still builds on its own (`npm run build` there, into its `dist/`),
but that is no longer the page the operator uses. The tests and checks still run from `modules/hair`.
- **Inside the shell** the editor's title gives way to the module selector; `?module=hair` opens it directly, and the
  handle and links below are unchanged.

- **The user's origin holds their work.** Projects autosave to IndexedDB, and IndexedDB is kept per origin (host and
  port). Use only non-destructive actions there.
- **A page opened by a link doesn't autosave** (any query but `renderer`: `?guide=…`, `?locks=1`). That is by design: a
  link shows a state without overwriting the saved project. Work done there is lost on reload. To keep it, start from
  the bare address, or save the project.
- **Run tests that change or replace the project on another port.** The built-in browser keeps that origin's project
  between sessions. Check what is open before replacing it.

**The handle.** `window.__hairEditor` is `{ info, editor, tool, view(), guide(), commands }`. It is set again on each
page load, and anything you added to `window` is lost on a reload.

- `editor` holds the document (`editor.document`), the selection (`editor.sel.curves`) and
  `editor.ui` (`undoName`, `message`, `revision`). Its methods are the same ones the panels call. Among them:
  - selection: `select`, `selectGroup`, `selectGroupLocks`, `clearSelection`;
  - anchors: `setAnchors` / `commitMove` (one undo step);
  - many locks: `setGroupTips`, `setLockTips`, `addLockWaves`, `setLockWaves`, `removeLockWaves`, `setLockAlong`,
    `lengthenLocks(ids, by, { from }, name)` (live from where they were when the change started; `name` `true` makes the
    undo step "Lengthen N locks");
  - single locks: `addWaveTo`, `setWave`, `addCurlTo`, `addTwistTo`, `makeDrill`, `makeBraid` / `setBraid` /
    `removeBraid`, `setProfilePreset`;
  - a group's straight hem: `setCut(groupId, { y, back, side }, name)`, `y` in metres from the head bone and the slopes in
    degrees. `{}` starts one where the long locks end; `false` takes it off;
  - groups and look: `setGroupColour`, `setLook`, `setSprings`, `newGroup`, `moveToGroup`;
  - scalp: `addScalp`, `makeCurtain`;
  - history and files: `undo`, `redo`, `saveText`, `open`.

  Prefer them over synthetic clicks, and read `ui.undoName` / `ui.message` afterwards to confirm what happened.
- `commands` holds `newDocument`, `openExampleGuide`, `convert`, `saveProject`, `openProject`, `projectFiles`,
  `eyeCheck` and `checkEyes`.
- **The host's way in** (`docs/hair/HOST.md`): `state()` reads the tool, the settings, the selection and Undo as JSON,
  and `do(name, …)` runs an action the way the page's buttons do (`actions` lists them). For example,
  `do('pickTool', 'draw')`, `do('setWorkspace', 'generated')` or `do('setSculpt', { radius: 0.03 })`. Prefer these to
  setting refs or clicking. `setHost({ confirm: async () => true })` answers the confirms without a dialog, and
  `setHosted([...])` leaves parts of the page out.
- **Switching the workspace:** `do('setWorkspace', 'locks' | 'generated' | 'references')`, or set the `<select>` whose
  options include `locks` and dispatch `change`.
- **No Gaea from the page.** The web build calls no Gaea since 2026-12-06 (the operator took it out of VRMX Studio
  for the web); the scripts in `modules/hair/scripts/` call it from Node, which needs no browser origin.
- **Links that open a state:** `?guide=PATH.glb` (a generated hair from the same site), `&fit=1`, `&locks=1`,
  `&view=front|back|left|right|top`, `&mode=mesh`, `&preset=blockout|sample|empty`, `&left=locks|meshes|guides|ref`.
  The full list is in `App.vue`, above `openFromAddress`.
- **Sliders** are a range input inside a component that also has a text box. Type into the text box (dispatch `input`,
  then `change`) to set an exact value.
- **The layout (VRMX Studio's, since the design pass):**
  - The rail shows one slot per group of tools (`slot-*`), and a hold or right-click opens its flyout. Each tool is also a plain hidden button, `tool-<name>`; clicking it picks the tool.
  - The tool's settings are in the options bar across the top. That covers Draw on, Layer and Keep outside for Draw; Proportional editing and Reach for Select and Move; and the brushes with their Size and Strength for Brush.
  - The properties show the selection even while you brush.
  - Folded parts of the properties keep their controls in the page (`fold-<key>` toggles them), so ids such as `along-shape` still answer.
  - The dock's width, the outliner's height and the folds are kept in localStorage (`vrmxa-hair-layout`, `vrmxa-hair-folds`), per origin.
- **Dialogs:** the browser pane suppresses `confirm()`. Set `window.confirm = () => true` before an action that asks.
- **The walkthrough's offer:** a first visit to an origin with nothing in the address shows a small card (Start /
  Not now) over the viewport's corner. Any link parameter (`?preset=…`) skips it; Not now stores that it was seen.
- **Third-party pictures, and hairs made from them,** go to the browser from `work/`, copied into the served `dist/` for the run.
  They never go into the repository.

## Model facts that have bitten

- **Lengths are kept in metres and shown in millimetres.** A slider shown in mm whose top is at most 1 keeps metres,
  and typing "10" into it means 10 mm. The proportional radius and the outline width keep mm themselves.
- **Each lock's wave is its own:** `{ amp, freq, rot, pure, seed }`, with Add Waves' depth equal to the lock's root
  radius. Seeds must differ between locks, or they wave in step.
- **vrmx-core's `checkItem` returns the list of findings itself**, not an object with `.problems`.
- **Generated hairs carry HairDeck's licence record ("Built with DINOv3").** It must survive editing and export.
- **Strands made from spring chains stand off the head** (about 22 mm at the crown). Anything drawn on top has to
  clear them, or it is buried.

## Before a commit

From `modules/hair`:

- `npx vitest run`: all pass.
- `npx vue-tsc --noEmit -p .`: no more errors than the baseline. Take the baseline from the last GAP-PLAN entry; it
  has been 13.
- `npm run check`: it exits 0 (a script that throws prints no failing line), and no `":false` in its `checks:` lines.
- **If the change could touch conversion or export:** the converted hair of the sample document
  (`src/samples/sample-hair.json`) must not change. Hash its export before and after.
- **For UI changes,** check in the built page.
- **Docs:**
  - a GAP-PLAN entry (what, the finding, the check, the tests, what's not done);
  - the README feature row;
  - BEST-PRACTICES for anything learned.
- **Committing:** commit by path, never `git add -A`. Commit and push only on the user's word. Publishing (a tag, a
  release, a public repository) is always the operator's decision.

## Rights (rules, not findings)

- **Third-party pictures** stay in the git-ignored `work/`. Notes describe them in our words, without naming the
  characters and without any picture of them. Hair generated with Gaea from such a picture may be kept, even when the
  picture has restrictions of its own (the operator, 2026-12-05, GAP-PLAN G6); the picture still stays out.
- **Other hair tools are looked at as a user would** (menus, help, release notes). Their code, project files, presets
  and output are never opened, copied or imported. Anime Hair Studio material never goes into any repository.
- **Hair editor lineage:** adapted from Stylized HairMesh Creator **V1** only, with its author's agreement. Never open
  V2 or later, HairHarpy, or the GPL Blender port. The credit "Hair editor based on Stylized HairMesh Creator /
  HairHarpy by catarackta" goes with it everywhere.
- **Built-in presets** are our own content.
- **Paid compute** (cloud GPUs, paid CI minutes) needs the user's word each time. Gaea on this Mac is local.

## Growing this skill

Add workflow and session-driving knowledge here: steps, handles, traps, checks. Add hair knowledge (what works, with
its number) to BEST-PRACTICES. Before adding a path or a command, check that it exists in the repository: nothing
from a session's scratchpad.
