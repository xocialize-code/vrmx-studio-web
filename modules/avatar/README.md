# Avatar Editor

VRMX Studio's editor for characters (VRMX-A, `.vrmxa`), a module of VRMX Studio for the web. A character is Spec with
edits: its body and face, skin, eyes and hair. It is saved as a `.vrmxa` that vrmx-core's checker passes. The plan is
`vrmx-studio/Docs/plans/AVATAR-EDITOR-PHASE-1-PLAN.md`, and the design is `docs/avatar/DESIGN.md` at this repository's
root.

**How far it is:** phase 1 built (steps 3–7, 2026-12-06); step 8's hand test is under way
(`docs/avatar/HAND-TEST-PHASE-1.md`).

## What it does

| Feature | What |
|---|---|
| The stage | **Spec with the character's edits, live**: Front, Side and Face views (1, 2, 3), the expressions, Blink, and the appear animation (the figure built up from the floor) on New, Open and Appear. Shows the worn hair and what is pinned to the head; clothes wait for the Item Designer. WebGPU, or WebGL with `?renderer=webgl` |
| New, Open, Save | **A character as a `.vrmxa`**: New makes one from Spec; Open… (⌘O) takes a file vrmx-core's checker passes and refuses any other whole, saying why, with the open character kept; Save (⌘S) downloads it with no findings. New, Open and a reload ask first when there is unsaved work |
| The thumbnail | **The character's picture, on Save**: the stage's (a 512 px bust, neutral, transparent) when the stage shows the character as its file is, else vrmx-core's drawing from `avatar.vrm` |
| Export VRM | **A plain VRM of the character as it is now** (File, ⇧⌘E), unsaved edits included, through vrmx-core's `exportVrm`; it opens in plain three-vrm. The character doesn't change |
| Body | **Six starting figures and 20 sliders in five groups**: the published Spec, Spec-F and Spec-M (VRMX-A D52, their values read from vrmx-core's `FIGURES`), then Slender, Tall and Petite. Female and Male are from before Spec-F and Spec-M: shown only while a character stands on one. Each drag is one Undo step, and the stage is framed again after a size change. **Measurements**: stature, bust, underbust, waist, hip, shoulder breadth and crotch height in cm beside Spec's, taken again a moment after the body changes and saved with the character |
| Face | **Head shape tiles** (Spec, egg, round, oval, heart, square), head, lower face, nose and cheek sliders, and Spec's brow, eye and whole-face shapes as a resting face (the mouth's are in the Mouth panel) |
| Skin | **Colours that tint Spec's art**: skin, blush and its strength, eyebrows, eyeline |
| Mouth | **The resting mouth**: Spec's 14 mouth shapes and 13 teeth shapes that no expression moves, and the mouth's colour. With a state in Edit for, **that state's own mouth**: all 19 mouth shapes (the five speech shapes too) and the teeth, kept as a mouth document in its folder (D44) |
| Eyes | **A preset on each eye, or one for both**: Preset 1–4 (the Mac Eye Designer's first four designs), the iris colour, shading and highlight, the iris size; seamed into Spec's eye textures on Save |
| Hair | **A hair item worn from the closet**: four presets of our own, the hair designer's hair (Use on Avatar there, or Wear the Hair Designer's Hair here, under a tile with the designer's project icon, name and lock count), a `.vrmxw` file, the closet's other hair; Edit in Hair Designer (a preset's hair comes back as a new item with the preset's fit); one colour for the whole hair (a new item); the hair follows the head's shape |
| Clothes | An entry of its own in the selector since 2026-12-23. **The wardrobe** beside the stage has the ready-made clothes on 42 cards in nine places (44 where a module adds its own), with a search; a click wears one (`src/wardrobe/`, `src/panels/WardrobeShelf.vue`; how it behaves: `docs/avatar/DESIGN.md` §2). Their pictures are drawn by `scripts/make-wardrobe-pictures.mjs`. The dock lists what is worn; the chosen garment has its cuts, **its sleeves, fabric, color, length and size to change on the spot** (`src/panels/GarmentRows.vue`), **Place**, **Take Off** and, when a module here can open it, **Edit**: the module opens it with what else is worn of its making, and Done puts the change back on the character (one Undo step). **New** starts one of those modules. **Worn items from the closet, shown as a save draws them**: the Item Designer's outfit (Use on Avatar there, or Wear the Item Designer's Outfit here; one Undo step, and wearing again after a change updates the same items and takes off a garment since taken out; when the wearing rules leave one of the items given off, the panel says which and what took its place, while that is so), a `.vrmxw` file, Take off, and the closet's spares to put on, each with the item's own picture. Clothes made on Spec are fitted live to an edited body by vrmx-core's Spec-fit (about 100 ms in the browser, a moment after the edit); the Item Designer's garments, which keep their recipe, are built again from it on the edited body instead (adaptive recipes, vrmx-core `fitWorn` with `specModel`: layers stay clear, as the save draws them; about 220–280 ms), and so are its accessories worn over other clothes (a tie, a bow, a belt, an apron: vrmx-core `rebuilds`, FITTING.md §5.8 rule 6; carried by their bones they sank into the cloth under them on a thin or full-bust body). **What lies over other clothes is built over what is worn** (2026-12-08; vrmx-core `wornPlan`, FITTING.md §5.8 rule 7): an accessory, a tail, a jacket or a robe made in one outfit and worn with another's clothes is built over those, each as its own recipe builds it, on a body left as Spec's too (there only those items are fitted, `fitWorn`'s `moved`; the rest are shown as written), and again when one of them is taken off or put on, by Undo too. Seen in a browser and in the Mac app's page (both WebGPU), with the same numbers as the library's tests: a cat's tail made alone, worn with another outfit's top and skirt, had 94 of the 145 vertices past its root under the cloth as written and none built over it, on Spec, thin and heavy (and tall, in the browser); with the skirt and top off it is the item as written to the vertex; a tie made alone had 144 of its 165 vertices behind a sweatshirt's cloth, and none (browser). **A jacket or a robe** built so is the one the Item Designer makes with those clothes, to the vertex (seen in a browser and, since 2026-12-09, in the Mac app's page, both WebGPU: a jacket made alone, worn with another outfit's sweatshirt and skirt, is 0 mm from the jacket made with them on Spec, a heavy and a thin body, as written again with the clothes off, and built again after Undo; one made over a T-shirt is the same 0 mm on Spec). It takes that look too: it comes out over the sweatshirt, its hem goes out over the skirt and its two front edges stay apart, as they were cut (vrmx-core's outfit builder 4, 2026-12-09: with builder 3 the hem went down rather than out and the front edges went toward each other and crossed, in the Item Designer's own outfits too). An item made by an earlier builder is not built again by this one: on a changed body it is fitted as any item made on Spec is, and what is worn over it stays as it was made, until it is worn again from the Item Designer. Among items of one layer the one put on later is on top: wearing the Item Designer's outfit again after its garments were reordered follows the new order, and a belt taken off and put on again here is then over the tie (both seen). Not so built: an item with the automatic fit off; an accessory or a tail adjusted by hand (a jacket or a robe adjusted by hand is, and the adjustment is made after); any of them while a worn garment that keeps no recipe (an imported top, say) could lie under it, which stays as it was made; a skirt, a dress or a top from one outfit worn with another's clothes. A hand adjustment of the item under is not seen. A pinned item (a hat, glasses, ears, a tail, a held thing) takes its bone's size in the saved `avatar.vrm` as it does here (vrmx-core `bakeBody`; until 2026-12-08 the saved file kept it the size it was made; now glasses are 214.2 mm wide and a beanie 248.3 at Head Size +1 in this view and in the file); shoes lift the figure by their soles (2.8 cm for our shoes). **An item whose own bones are not its recipe's** (one made before a chain's plan changed: the first tails that swing) is shown and saved on the bones its recipe builds now, in its own look, and so is built for an edited body and over what is worn as an item made now is; the closet keeps the item as it was made (`shownModel` gives vrmx-core's `wornPieces` Spec and the live fit's cache; FITTING.md §5.8 rule 8; on by the operator's decision of 2026-12-10). **The live fit's cache holds no item's bones or their nodes** (fixed in vrmx-core): before, on an edited body, a swinging skirt worn alone and then with another item merged before it was hung one node off, since the cache kept the skirt's nodes from the first model (`tests/clothes.test.js`, two tests) **Saved outfits** (2026-12-10): what is worn can be kept under a name in the character's closet and put on again (Save Outfit, Wear, Update, rename, delete; each one Undo step), on vrmx-core's own closet operations (`saveOutfit`, `applyOutfit`, `renameOutfit`, `deleteOutfit`, `outfitStatus`; CLOSET.md §5.12). An outfit is the clothes: the hair, what goes with it and its fit are not part of it and stay as they are when an outfit is put on. Since 2026-12-11 that rule is vrmx-core's own (VRMX-A §7.3, D47; `inOutfits`), not something this editor adds after the closet's operations. The row says which outfit is worn and whether what is worn has changed since, as vrmx-core's `outfitStatus` reads it: the clothes and their states. So a garment taken off and put on again in another state than the outfit's (a stowed sword, put on again in the hand) reads as changed since, until the outfit is worn again or updated; changing the hair or what goes with it does not. Handle: `saveOutfit(name, {over})`, `applyOutfit(id)`, `renameOutfit(id, name)`, `deleteOutfit(id)`, and `state.outfits`. **Hair goes under a hat** (2026-12-25; VRMX-A D53): it is pressed down there, on the stage as in the saved file, and comes out below the brim; nothing is cut off, and it is whole again when the hat comes off (`store.shownPress`, the stage's `load({ press })`, vrmx-core `closet/hats.js`) |
| States | **The seven expression states** (VRMX-A §6.4: default, happy, angry, sad, confused, love, scared), each shown on the stage at an intensity from the panel or the Expression menu. Each state's face (VRM presets and face shapes with weights), eyes (an eye state, a kind, or its own eyes, made in the Eyes panel), mouth (a mouth state, or its own mouth, made in the Mouth panel), blush, voice and moment, for the state itself or its low or high band; each change is one Undo step. Save writes only the states that differ from their fallback. **Edit for** in the options row (or the panel's "Make its own eyes" and "Make its own mouth" buttons) gives the Face, Skin, Mouth and Eyes panels a state: the Face panel then edits that state's face, the Skin panel its blush strength, the Mouth panel its own mouth and the Eyes panel's tools its own eyes, the last two saved into its folder |
| The fit | **Move, Size and Turn** (`fitting.adjust`, VRMX-A §7.5), a gizmo on the stage and exact sliders, each drag one Undo step. **The clearance check**: a warning when hair is more than 1 mm inside the head, Push It Out (the least change that clears, keeping the hair's size where it can) and Show Where |
| Undo and Redo | **Every change is one step** (⌘Z, ⇧⌘Z, Edit menu), named in the status bar; each panel's Reset puts only its own edits back |
| For AI agents | **An agent makes and dresses a character beside the person** (`src/agent/`, `agent/`): figure, body, face, colors, hair, eyes, clothes, changes to a garment and the seven expressions, up to 40 steps in one call and one step of Undo; pictures from all sides and close up; a check for what comes through her clothes. The host asks for it through the handle (`docs/avatar/HOST.md`, "AI agents") |
| The handle | **`window.__avatarEditor`** for sessions, the stand-in for the Mac app's MCP (below) |

## Build and test

It is built only as part of the shell, from the repository's root:

```bash
npm install
npm run build        # dist/, served by any static server; ?module=avatar opens it in front
npm test -w modules/avatar
```

The tests run in Node:

- the store's New, Open and Save on the specification's own fixtures (`VRMX/vrmx-specification/fixtures`);
- editing, undo and redo, and Save after editing;
- the look table: every control is an edit vrmx-core takes, and each panel owns only its own;
- the eyes: each bundled preset drawn as the Mac's Eye Designer drew it (its finished textures are the reference),
  a different preset on each eye, Save, undo, and a file's own eye states kept;
- state context: what the Face and Skin panels show for a state, a face drag as one step, the eyes document kept;
- a state's own mouth (D44): where it starts (its face's mouth part, a mouth state it names), its document in the
  folder, shown above 0.5 with the face's mouth part dropped, one step a drag, saved, read back, kept byte for byte;
- a state's own eyes (D43): its eyes document in the state's folder, one undo step, baked on Save, read back, and
  left byte for byte when another key changes;
- the stage's plain parts.

The drawing is checked in a browser.

## What is where

| Path | What |
|---|---|
| `src/module.ts` | The module's entry for the shell (`src/modules.ts`): the frame's stylesheet, sql.js for the browser, the root component |
| `src/App.vue` | The frame: the top row with the menus and the module selector, the options row (view, expression, Blink, Appear), the rail, the stage, the dock's edge, the dock (the panel in front) and the status bar |
| `src/character/store.js` | The open character: New (a copy of Spec), Open (vrmx-core's `readBundle`; a broken file is refused whole, with the checker's reason), Save, and the edit document changed with undo and redo. Runs in Node as in the browser |
| `src/character/look.js` | The look panels' table: the body sliders in groups, the starting figures, the head shapes, the face's groups, the resting face, the skin's colours, and the paths each panel owns. Plain data, so a native panel can be built from it too (DESIGN §8). Ported from the old studio's `look.js` |
| `src/panels/` | `BodyPanel`, `FacePanel`, `SkinPanel`, `MouthPanel`, `EyesPanel`, `HairPanel`, `StatesPanel`, and `Group` (a group that folds away under its heading, remembered on this computer) |
| `src/eyes/eyes.js` | The eyes from presets (plan §4): a preset's template made into the eyes document's layers, each eye its own and seamed at the texture's middle, read back per eye, and each eye's settings changed. Plain functions, in Node as in the browser |
| `src/eyes/presets.js`, `presets-browser.js` | The bundled presets, each loaded once when first chosen; in the browser from the build's URLs |
| `src/eyes/show.js` | What the stage puts on the eye materials for the eyes' default state, each texture flattened again only when its layers change |
| `scripts/make-eye-preset.mjs` | Bundles a design made in the Mac app's Eye Designer as a preset: its template and pictures (no metadata), a pick picture, and the Mac's finished textures as the test's reference |
| `src/character/sqljs.js` | sql.js for a bundle's `character.sqlite`, from vrmx-core's own copy, in the browser only |
| `src/states/show.js` | What the stage shows of a state at an intensity, over vrmx-core's `states` module: the face as morph binds on the model shown, the eye state (by name, by kind, or the state's own art) and its finished textures, the mouth state, the blush. Plain functions, in Node as in the browser |
| `../../src/studio/stage/stage.js` | The stage, shared with the Item Designer, Garment Studio and the Animation Studio, on the VRMXG engine's render host: Spec with the edits live (vrmx-core `createLiveEdits`), the key light from the camera, floor rings, the views, expressions and Blink, the appear animation (`@xocialize/stage-effects`), GPU-loss recovery. Ported from VRMXA Avatar Studio's stage, cut down |
| `../../src/studio/stage/views.js`, `placing.js`, `rest.js` | The stage's plain parts: the views and their framings, the expressions menu, the appear animation's look; moving, turning and bending a thing, which `src/clothes/place.js` then writes into the item; and the clothes that are shown in gray |
| `src/handle.js` | `window.__avatarEditor` |
| `src/styles/avatar.css` | The few rules of its own (`av-`) |

**Its frame is every module's:** the stylesheet `@/styles/studio.css` (the `.hs-` regions at their sizes) and the menu bar
`@/components/MenuBar.vue`, so switching modules never moves the frame (DESIGN §1). They were the hair designer's until
2026-12-26.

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
- **Editing.** Every control changes one path of the edit document through the store's `setEdit` (several at once
  through `setEdits`: a starting figure, a reset). The stage shows it at once, at most once a frame, with no appear
  animation.
  - **Undo and redo:** each change is one step. Changes of the same path within a second join one step, so one drag of
    a slider is one step. The list keeps 200 steps, and starts afresh on New and Open.
  - **Saved or not** is told by the document itself: it is "changed" only while it differs from the one opened or last
    saved. An edit undone is not a change, so such a file still saves with only its manifest changed.
  - **A panel's reset** puts back only that panel's own paths (`look.panelPaths`). Resetting the face never touches the
    skin's colours, the eyes' or the drawn hair.
  - **An edit document newer than vrmx-core reads** is skipped by `readBundle`. Such a character opens without its edits
    and can't be edited, so Save keeps that document byte for byte.
  - **After a change of the body's or the head's size,** the stage measures the figure again once the change rests and
    frames it again, unless the view was turned or zoomed. The floor rings follow.
- **The eyes** come from bundled presets, the four first ones as Preset 1 to 4 (`src/assets/library/eyes/` at the
  repository's root). Each is a template from the Mac app's Eye Designer: the iris colour, the iris shading, the
  overlays, and the finished brow, eyeline and eyelash. Each eye takes its own preset (or one for both), its own iris
  colour and the strength of its shading and highlight.
  - **In the file** they are the eyes document's `default` state (`appearance/eyes/eyes.json`): the iris colour a fill
    masked by the preset's picture, the shading a multiply layer, the overlays image layers, each layer marked with its
    eye and its preset (`source`); the finished pictures are seamed at the middle (the character's left eye is the
    texture's right half) and kept in `baked`. A texture no preset makes stays Spec's.
  - **The pictures go in only on Save,** so a preset chosen and undone leaves the file as it was. Save puts them in,
    makes the finished textures again (vrmx-core `refreshBakedEyes`), draws `avatar.vrm` again (vrmx-core can't tell
    a change of the eyes, so the store does), and takes out pictures nothing names any more.
  - **A file's own eyes** (made elsewhere) show as they are. A preset replaces only their `default` state; their other
    states (`confused`, `squint` and so on) stay.
  - **The eye tints** (`face.colors.irisL`, `irisR`, `eyeWhite`) go back to white in the same step as a preset: with
    layered eyes the colour is the preset's. The eyebrow and eyeline colours stay the person's, and tint the preset's
    art as they tint Spec's.
  - **Locked:** an eyes document newer than vrmx-core reads, or one whose textures aren't the presets' sizes, opens
    as it is, can't take a preset, and is saved back byte for byte.
- **The hair** (step 6) is a hair item (`.vrmxw`) worn through vrmx-core's closet: added to the closet,
  then worn (`changeHair`), each change one undo step. The undo list keeps the closet's snapshot (vrmx-core
  `closetSnapshot`, `restoreCloset`), so a change of hair undone saves with only the manifest changed. A hair this
  session brought goes when it is replaced or taken off; one the file brought stays in its closet as a spare, and the
  panel lists it to wear again. The panel has the hair worn (Take off; Edit in Hair Designer), the presets, the hair
  designer's hair, the closet's other hair pieces and a hair item from a file.
  - **Hair presets** (`src/assets/library/hair/`, `src/hair/presets-browser.js`): four hair items of our own, made by
    `scripts/make-hair-presets.mjs` from our corpus hairs (`corpus/hair`: our own pictures through the local Gaea's
    HairDeck). Each was taken through the hair designer as the hair pipeline does (Open Generated Hair, Fit to Head,
    Fit to Scalp, Make Locks from Its Spring Chains as strands, a scalp cover) and kept as its hairstyle in
    `sources/`; the script exports each with the designer's own `hairItem`, keeps only what vrmx-core's checker passes,
    and gives each a fixed item id. HairDeck's licence record goes in each as `madeWith` ("Built with DINOv3"). Their
    licence is the export dialog's first, VRM Public License 1.0, until the operator settles it. To make them again:
    run the script with `--glb DIR`, draw each GLB with the hair designer's stage on a served build
    (`__hairEditor.view().thumbnail(glb, { size: 256 })`), save the pictures as `DIR2/<id>.png`, and run it again with
    `--thumbs DIR2`. It needs the corpus's HairDeck meshes from Git LFS.
  - **The hair designer** (the shell's other module, through its handle, `src/shell.ts`): "Wear the Hair Designer's
    Hair" makes the designer's hairstyle into a hair item as Export does (its thumbnail, head box, colliders, licence
    records), mounting the designer hidden if it hasn't been opened; with no author set yet it brings the designer
    forward with its Use on Avatar dialog. The designer's File › Use on Avatar does the same from its side. "Edit in
    Hair Designer" opens the worn hair there, asking before it replaces the designer's project; the designer keeps the
    item's id (`project.item`), so its next Use on Avatar updates the same item at its next revision. A preset is
    shared by every character, so an edited preset becomes a new item whose `origin.source` names the preset.
  - **Accessories come with the hair.** The designer's head accessories go as their own item, its `origin.withHair`
    naming the hair (VRMX-W §11, W36, proposed). The store wears, updates, takes off and drops them with their hair, in
    the same undo step (`wearHair(bytes, { accessories })`, `swapLinked`).
  - **Hair colour** (plan §5, decided: one colour for the whole hair; `src/hair/recolour.js`). A pick tints the stage
    at once (`stage.tintHair(from, to)`: the hair pieces' materials, marked `vrmxaHair` 'piece' by vrmx-core's merge,
    have their colour and shade factors multiplied by the ratio of the colours in linear light). When the picking rests
    (0.7 s) the hair is made again in that colour as a new item, one undo step (`store.recolourHair`), and the model
    loads again in place, without the build-up and without a gap (`load(…, { keepShown })`). A hair the designer made
    has its groups' colours moved by the Lab difference and is exported again by the designer's own `hairItem`;
    any other has its PNG colour textures moved as VRMX-A's `adjust` `tone` moves a texture (vrmx-core `adjuster`).
    The new item is named with its colour, its `origin.source` names the hair it came from and `origin.recolourOf`
    that hair's id: a second colour starts from the same hair (colours never pile up), the recolour it replaces is
    dropped, the head accessories stay worn, and Reset wears the source again. Its picture is drawn by the hair
    designer's stage (its handle's `thumbnail`); outside the shell it has none.
  - **The fit** (plan §5; decision 11): Move, Size and Turn for the worn hair, a gizmo on the stage
    (`stage.startFit`, three's TransformControls on a proxy) and a slider for each control under "Fit, exactly". Both
    edit the closet's `fitting.adjust` (VRMX-A §7.5: `loose`, `size`, `up`, `forward`, `right`, and the turn `tilt`,
    `turn`, `lean` added for it, D41), which vrmx-core applies after the automatic fit in the bake and the live view
    alike. The gizmo sits at the fine-tuning's centre (vrmx-core's `extras.vrmxaFit` mark, carried by the head from
    Spec's rest to where the edits put it), so it turns and sizes about the point the formula does; for a very long hair
    that is near the chin. A drag shows live (`applyFitting`, no reload) and its end is one undo step
    (`store.setHairFit`), stopped at each control's limit; the size handle moves at a quarter of its own rate, as the
    range is small. The head accessories take the hair's moves in the same step (not its size or turn: they have their
    own centre). The fit stays with the hair through a recolour and its Reset. Esc, Done or another panel ends it.
  - **The clearance check** (plan §5, decision 10; `src/hair/clearance.js`, `store.hairClearance`, `store.pushHairOut`).
    While the Hair panel is open, the worn hair is measured after each fit, hair or edit change: the character drawn
    with only the hair (vrmx-core's `bakeAvatar`, its fit then tried in memory as the bake writes it, after the head
    follow), each hair vertex against the head's skin with vrmx-core's `TriangleIndex`. A vertex is inside when the
    nearest skin triangle has it on its inner side and the ray out from the head's centre crosses the skin an odd
    number of times beyond it (so hair between an ear and the head isn't). Not counted: the neck and shoulders, the
    inner wall of a strand's tube (it faces the skin and the strand hides it), and anything inside the head as the hair
    was made (a lock's root, a ponytail's tie: each vertex is held to where it was on Spec as made). With more than
    1 mm inside, the panel says how much and offers **Push It Out** and **Show Where** (marks on the stage, carried by
    the head bone, drawn over everything). Push It Out tries each way out (a move along the buried points' direction,
    a larger size, a looser fit, less of the whole fit, less of its turn), each by the least amount that leaves nothing
    within 1 mm of the skin (found by halving), and sets one as one undo step. Of those that clear it keeps the one that
    moves the hair least (the 95th percentile of its vertices' moves) among the ways that keep the hair's size (a move,
    reaching up to 6 cm along the way out; less of the fit; less of its turn), unless a larger or looser hair moves it
    less than half as far (the operator's word after the hand test: a hair moved 3 cm down had come back 11.5 % larger).
    When none clears, the one that leaves least, and it says so.
    Loose alone rarely clears: it swells each strand's tube, so the inner wall goes in. Measuring takes about 200 ms
    the first time for a hair and an edit, then about 12 ms; a push 100 to 350 ms.
  - **On the stage** the model is Spec with the hair merged (vrmx-core `mergeWorn`), loaded again only when what it
    shows changes, with the build-up. It shows the hair and items pinned to the head (the hair designer's
    accessories); clothes and other accessories stay in the file, not shown, until the Item Designer. The hair follows
    the head's size and shape live (vrmx-core's head fit), and its fine-tuning is applied live.
  - **Skeletons are not combined** on the stage (no `VRMUtils.combineSkeletons`): the live head fit writes the hair's
    new inverse binds into its own skin's skeleton by index, and in a combined skeleton they landed on the body's bones
    (the body vanished as soon as a face shape changed).
- **New and Open ask first** when they would lose unsaved work: a saved character changed since, or a new one edited.
  The handle's commands never ask.
- **What it carries without editing yet:** the closet (worn hair and items), mouth, skin layers, animations,
  voices and the database. They are kept as they are. The stage doesn't show worn hair and clothes yet. It does show
  the edit document's drawn hair, which live edits draw.
- **An expression state is shown, never baked.** The stage loads Spec, not `avatar.vrm`, so a state's face is two
  runtime VRM expressions of the stage's own, registered on the model only while a state is shown: the face at the
  intensity, and the eye and mouth states' shapes at 1 while they are switched on (above 0.5, or within a band that
  names them; VRM's `isBinary`). A mouth state takes the mouth: the face's mouth shapes are dropped and `Fcl_ALL_*` is
  split into its brow and eye parts (vrmx-core `faceBinds`). The eye state's finished textures go over the eyes' own,
  and the blush over the edit document's (a pink when the character has no blush colour), going from the character's
  own to the state's with the intensity, as the colour bind Save writes into `avatar.vrm` does (VRMX-A 0.43 D45: the
  blush there is a primitive of the face mesh, so plain VRM apps show a state's blush too). The thumbnail drops all of
  it, so the saved picture is the neutral face.
- **A state's own eyes are made with the Eyes panel's tools** (VRMX-A 0.41 §6.4, D43). Edit for (the options row,
  beside Expression; it follows the Expression menu, and Default puts it back to Character) picks the state the Eyes
  panel edits, and the States panel's band picks its low or high band. The panel then says whose eyes it is editing,
  hides the iris size (the character's, in every state), and its presets, colours, shading and highlight go into the
  state's own eyes document: `appearance/states/<state>/eyes.json` (`eyes-low.json`, `eyes-high.json` for a band),
  format `vrmxa-eyes` with one state, `default`, and its pictures beside it in the state's folder. The state names it as
  `eyes: { "file": … }`. It starts as a copy of the character's eyes, so an eye left alone stays the character's, and it
  is a snapshot: the character's eyes changing later don't change it. Brows, eyeline and lashes come with the preset, as
  on the character. It never touches the character's eyes or edit document. In memory it is kept inline
  (`{ file, document }`), so undo, dirty and Save handle it with the state; Save hands changed documents and missing
  pictures to vrmx-core's `setState(…, { files })`, which flattens and bakes the document beside it. "As the character"
  takes it out again.
- **The Face and Skin panels in state context.** With a state in Edit for, the Face panel shows that state's face: VRM's
  expressions and the face shapes, each a slider at its weight, starting from what the state shows now (its own face, a
  band's, the state's for a band, or §6.4's table: `stateKeyOf` in `src/states/show.js`). A change writes the whole face
  into the state's document (or its band's), one undo step a drag; every weight at 0 is kept as a face of its own (no
  shapes), not the fallback. The Skin panel shows the state's blush strength (its own, else the character's), in the
  character's blush colour. The head shape, proportions, skin tone and colours stay the character's, and the Body and
  Hair panels say so. "Back to its fallback" and "As the character" take the state's own out again. A state edit keeps
  its own eyes document as it was (`cloneState`), so the stage never flattens it again for a face or blush change.
- **A state's own mouth is shaped in the Mouth panel** (VRMX-A 0.42 §6.4, D44). With a state in Edit for, the panel's
  sliders are every mouth and teeth shape Spec has, the five speech shapes too (a mouth state may hold an open mouth;
  speech still puts the mouth back first). They start from what the state shows of the mouth now
  (`store.stateMouthStart`): its own mouth, a mouth state it names when that is made of shapes, else the mouth part of
  its face (vrmx-core `mouthPartOf`: `Fcl_ALL_Angry` gives `MTH_Angry`), so the first change doesn't make the mouth jump.
  The first change makes its mouth document, `appearance/states/<state>/mouth.json` (`mouth-low.json`, `mouth-high.json`
  for a band): `default`, then the state's mouth, named by the state as `mouth: { file }`. It is kept inline like the
  eyes document (`{ file, document }`), and vrmx-core's `setState(…, { files })` writes it. Above 0.5 it takes the mouth
  (D42d): the face shows only its brow and eye parts. A sculpted shape or pictures one from a file already has are kept,
  the sliders adding to them. Every shape at 0 is still its own mouth (Spec's default mouth); "Back to its face's mouth"
  takes it out. The character's own Mouth panel has the resting mouth and teeth shapes and the mouth's colour, which
  the Face and Skin panels had before.
- **A state keeps what the file had.** A state the editor didn't touch is written back byte for byte; an edit of one
  key keeps the pictures the state still names (its own eye art). A state set back to its fallback is taken out of the
  file. A file whose states are newer than version 1, or opened without its appearance section, keeps them locked.
- **Inside the shell** it takes keys only while it is in front, and its stage draws nothing while hidden.

| Keys | |
|---|---|
| 1, 2, 3 | Front, Side, Face |
| ⌘Z, ⇧⌘Z (or ⌘Y) | Undo, Redo |
| ⌘O | Open a `.vrmxa` (or drop one on the window) |
| ⌘S | Save |

## The handle

`window.__avatarEditor` is the stand-in for the Mac app's MCP, like the hair designer's `window.__hairEditor`:

- `ready`: a promise that settles once the first character (a new one from Spec) is in place. The commands wait for it.
- `panel`: the panel in front. `look`: the panels' table (`character/look.js`).
- `state`: the open character (name, file name, revision, edits, what it wears, the last save and its findings).
- `stage`: `setView`, `setExpression`, `blink`, and `appear({ autoplay: false })`, which returns the animation paused
  so you can `seek(t)` it.
- `store`: `bundle()`, `doc()`, `specBytes()`.
- `commands`:
  - `newCharacter({ name })`;
  - `open(bytes, fileName)`;
  - `save({ download: false })`, which returns the bytes and vrmx-core's findings without a download;
  - `exportVrm({ download: false, forSharing })`, which returns `{ bytes, fileName, size, notes, leavesOut }`;
    `vrmLoads(bytes)` loads a VRM in plain three-vrm; `measure()` measures the body now (`state.measurements`,
    `state.specMeasurements`); `thumbnail()` is the stage's picture;
  - `setEdit(path, value, { label, coalesce })` and `setEdits([[path, value], …], label)`. Paths are
    `body.height`, `face.shapes.noseSize`, `face.colors.skin`, `face.headShape`, `face.morphs.KEY`. A value of null
    puts the edit back to Spec's;
  - `undo()`, `redo()`, `bodyPreset(id)`, `resetPanel(id)`, `showPanel(id)`;
  - `eyePreset(side, id)`: `'left'`, `'right'` or `'both'`, a preset id (`store.presets.list`) or null for Spec's own;
  - `eyeSettings(side, { colour: [r, g, b], overlay, highlight })`, the strengths from 0 to 1. `state.eyes` reads
    each eye back (`kind`: `spec`, `presets` or `own`);
  - `wearHair(bytes, source)`, `wearClosetHair(id)`, `takeOffHair()`, `hairPreset(id)`, `hairFromDesigner()`,
    `editHairInDesigner()`, `hairColour()`, `recolourHair('#rrggbb')`, `setHairFit(adjust)`, `startHairFit(mode)`
    (`'translate'`, `'scale'`, `'rotate'`), `endHairFit()`. `state.hair` is the hair worn (with the
    accessories worn with it and `recolourOf`), `state.hairs` the closet's hair pieces;
  - `showState(name, intensity)` shows a state (null: none) and returns what it shows; `setExpression('state:NAME')`
    does the same from the Expression menu;
  - `editState(name, { face, eyes, mouth, blush, voice, slot }, { band: 'low' | 'high' })`: `undefined` takes a key out,
    `null` removes a part within a band; `setStateDoc(name, doc)`, null for the fallback. `state.states` reads them;
  - `editFor(name)` picks the state the Face, Skin, Mouth and Eyes panels edit (null: the character); the Face and
    Skin panels then write through `editState`; `stateEyePreset(name, side, presetId, { band })` and
    `stateEyeSettings(name, side, { colour, overlay, highlight }, { band })` make a state's own eyes (not `default`),
    `resetStateEyes(name, { band })` takes them out; `store.stateEyes(name, band)` reads them back;
  - `stateMouth(name, { MTH_Angry: 1, … }, { band })` makes a state's own mouth (not `default`), `resetStateMouth(name,
    { band })` takes it out; `store.stateMouth(name, band)` and `store.stateMouthStart(name, band)` read it;
  - `setView`, `setExpression`, `blink`, `appear`.

## Save and Export VRM (step 7)

- **Save** writes the look (the edits, when edited; the eyes), then:
  - **the thumbnail,** when the look changed or the file has none: the stage's picture (a bust from the front, neutral,
    eyes open, 512 px, transparent, the rings, gizmo and marks hidden) when the stage shows the character as its
    `avatar.vrm` is (everything worn shown, Spec as its base, its edits read, no skin layers) and is visible and not
    building up; otherwise vrmx-core's `drawThumbnail` from `avatar.vrm` (plain JavaScript, transparent too, and what
    the tests use). A picture that fails never fails the Save;
  - **the measurements** (`appearance/measurements.json`, vrmx-core `measureEdits`), when the file has none or theirs
    are of another base or edit document (`of.edits` is the hash of the edit document as stored). Not for a locked
    edit document or another base.
  So a new or edited character saves with no findings. Same inputs give the same bytes: the tests write a scripted
  character twice and compare.
- **The Body panel's measurements** are Spec with these body edits, measured 0.6 s after the body changes (about
  0.2 s), beside Spec's own: stature, bust, underbust, waist, hip, shoulder breadth and crotch height, in cm. A
  character on another base or with a locked edit document isn't measured, and the panel says so.
- **Export VRM** (File, ⇧⌘E) writes a plain VRM of the character as it is now, unsaved edits included, through
  vrmx-core's `exportVrm` on a copy of the bundle: the character, its revision, its undo list and whether it is saved
  don't change. What a VRM leaves out (the eyes' and mouth's other states, the closet beyond what is worn) is listed in
  the result. The handle's `vrmLoads(bytes)` loads it in plain three-vrm (GLTFLoader and VRMLoaderPlugin, no engine),
  the plan's §7 check.

## Not yet

- **The skin tone tints the lit skin.** In the dark look on WebGPU the shaded parts of the shoulders stayed pinker than
  the lit skin. Seen, not looked into yet.
- **Drawn hair in the build-up, on WebGPU:** live edits draw a character's drawn hair (the edit document's
  `hairDesign`, a tuft on the full fixture) with a plain `MeshToonMaterial`. On WebGPU the appear animation can only
  cut node materials, so the drawn hair shows whole while the figure builds up. On WebGL it is cut. Still so after
  step 6: vrmx-core's live view (`edit/three/live.js`) draws it.
- **Not built yet:**
  - the work kept in the browser between visits;
  - clothes and other worn items on the stage (the hair and what is pinned to the head are shown);
  - the skin's layered textures on the stage;
  - **mouth states on the stage when they are made of offsets** (the panel lists them and says so), and starter mouth
    states (vrmx-core has none, so a new character has no mouth state to pick);
  - **a mouth by sculpting or drawing:** the Mouth panel makes mouths of Spec's shapes only. Sculpted shapes (offsets)
    and lips pictures from a file are kept, never edited, and the stage can't show offsets yet. The character's own
    library of named mouth states (`mouth.json`) can be picked in the States panel but not made here. There are no
    starter eye states of the kinds (a love or angry look), so a kind on a new character shows the default eyes;
  - a template with a sclera colour role (none of the four has one), which the script refuses.
- **The shell's look switch:** the studio is dark only for now (the shell sets it), as the hair designer is.
- **The view box** at the stage's top right (DESIGN §5) isn't there yet; the view's name is.
