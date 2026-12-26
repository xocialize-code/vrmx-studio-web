# Hair module: gap plan (draft)

| | |
|---|---|
| **Status** | Draft 0.1, 2026-12-04. Nothing in it is built yet. The operator decides scope and order. |
| **Code** | `modules/hair/` at `721e750` (VRMXA Hair Editor 2.0-alpha.1 on the VRMX Engine `34590d8`) |
| **Requirements** | `vrmx-studio/Docs/HAIR-EDITOR-2.0-PRD.md` (H2-1 to H2-33); the full state of each is in §5 |
| **Best practices** | `BEST-PRACTICES.md`, running notes of what works, kept as we find it; later the documentation |

## 1. What this is for

The web hair module is finished first, before the hair designer is built in the macOS app. In the app, **Gaea and
HairDeck do the first pass** (a hair from a character picture, on Spec), and the tools fix how it fits on Spec and
refine it. People who want to can also build hair from scratch. The finished hair goes into the Library and is offered
in the VRMX-A editor, to put on a character.

Two goals for this work:

1. **The everyday path works by hand.** Make a hair in Gaea by hand (HairDeck, with Spec as the body), open it here,
   fit it, refine it, keep the work in progress, and export a hair item a VRMX-A character can wear.
2. **The challenge: a hairstyle from a reference.** Build one hairstyle from a reference picture twice: from a
   generated hair, and from scratch. Every place the tools fall short is written down (§4) and becomes a row here.

## 2. Phase A: the everyday path

These come first, because the reference challenge needs them too.

| # | What | Why | PRD |
|---|---|---|---|
| A1 | **Fit around the head.** Fit to head assumes the hair was made for Spec, so on Spec it does nothing ("width 100 %"), and the example hair stays too small, with the head showing through it. Measure the hair's own inner shell instead (the surface facing the head, from rays cast outwards from the head's centre), then find the move and size that wrap it round Spec's head with a set gap: one size for all three axes first, then width, height and depth apart. Fit to scalp then only tidies up what is left, rather than pushing half the hair out. Check it on the example hair and on a fresh HairDeck hair made on Spec | the failure seen on 2026-12-04 | H2-32 |
| A1b | **Compare with the source picture.** The example hair came from a picture of a character with waist-length hair falling outside the shoulders, a heavy fringe over the eyes and long locks in front of the shoulders. The example stops at about the shoulders. Once A1 is right, check how much of that is HairDeck's output and how much was the fit; anything HairDeck can't reach (length, volume) is what the tools have to add: extending locks (B2), drawing onto the body (B1) and the curtain (B3). This is the challenge's first data point | the first comparison of HairDeck's output with its source | H2-32, H2-33 |
| A2 | **A hair project in the Library.** Done 2026-12-04 (Progress, below). Proposed layout below (§3). The saved project keeps everything this session holds and Save now drops: the hairstyle document, the generated hair as it came from Gaea (with its licence record), the edited generated hair, the reference pictures, and the exported item | work in progress must survive a reload | H2-1 Q1 |
| A3 | ~~**References kept with the project** (by file in the project, never inside the item). Settles Q1~~ Done with A2 (2026-12-04) | today they are lost on reload | H2-1 |
| A4 | **Export ready for VRMX-A**. Done 2026-12-04 (Progress, below): a thumbnail, the item written into the project's `Output/`, and a check that vrmx-core's merge puts it on a character with its springs and colliders | the hand-off to the VRMX-A editor | H2-12 |
| A5 | ~~**Tests back.** 1.0 had a vitest suite (`vrmxa-hair-editor/tests`, 15 files); 2.0 kept only `check-generated.mjs`. Bring the suite over for the code 2.0 kept unchanged, and add tests for fit, the project and export. Fix the README, which says colliders are still to come~~ Done 2026-12-04: `npm test` runs 1.0's suite, 145 tests (Progress, below) | so later changes don't break 1.0's tools | |
| A6 | **The Gaea step, by hand.** Done 2026-12-04: [GAEA-STEP.md](GAEA-STEP.md). Write down the exact steps: the picture, `subject_box`, Spec as `body`, seed, `texture`; and where the GLB goes in the project. Nothing here calls Gaea yet; the app will | so the challenge can be repeated | |

### Progress

**A1, first version (2026-12-04).** Fit to head now works in two steps: it moves the hair from Spec onto the head on
stage (as before), then fits it around the head (`src/core/fitAround.js`). The fit:
- samples the hair's inner shell in each direction over the scalp, leaving out the face and the hanging lengths (the
  vertex at the 10 % quantile of distance in each direction);
- finds the move and size, one size or width, height and depth, that put that shell on the head's surface plus a gap
  (3 mm); sitting inside costs six times as much as floating;
- never makes a hair shorter unless the whole hair is shrinking, because squashing and lifting a hair also clears the
  scalp but loses its lengths;
- runs the per-axis search from three starts, because a single start can settle in that false fit.

Other changes:
- The head field is cast against plain copies of the meshes and kept per head: under 5 s, down from about a minute.
- Fit to scalp leaves vertices more than 30 mm under the surface alone: the field holds the outermost surface, so the
  open air beside a T-posed arm read as "inside". `?fit=1` now runs before `?scalp=1`.
- `npm run check` runs `scripts/check-fit.mjs`: known answers on a round head.

On the example hair (made on Spec):

| | Scalp shell inside the head | Deepest |
|---|---|---|
| As made | 90 % | 81 mm |
| After the fit (width 149 %, height 100 %, depth 168 %, moved 30 mm back) | 14 % | 15 mm |

Fit to scalp then pushes 1,399 of its 20,320 vertices out, by up to 28 mm.

Still to do in A1:
- ~~**Export Edited Hair doesn't carry the fit.**~~ Done the same day (`bakePlacement`). Export Edited Hair now writes
  the hair where it is shown, as `…-fitted.glb`:
  - positions and normals are moved;
  - the head bone stays, because it's what merges onto the wearer;
  - the chain bones move and keep their world rotations;
  - the inverse bind matrices are worked out again;
  - spring and collider radii grow with the hair (each spring with its own lock since 2026-12-04, below).

  `scripts/check-bake.mjs` checks all of that. Measured again on Spec, the baked example fits as promised (13 % of the
  scalp shell inside, against 14 %), and locks made from it match the fitted original to 1e-7 m.
- ~~**Depth is limited to a 30 mm move.** The example reaches that limit.~~ The limits stay (90–180 % size, 30 mm
  move): opened to 50–200 % and 100 mm, the fits that stopped at one mostly got worse (below).
- ~~**A size about the head's centre stretches long locks.**~~ Done the same day: the warp, below.

**A1, second version (2026-12-04): the lengths kept, and a guard.**
- **The guard.** If the fit would leave more of the scalp shell inside than before (by over half a point) without
  making it shallower (by 2 mm or more), the hair is left at its size and only moved onto the head. The editor says so.
- **The warp** (`warpFit` in `src/core/fitAround.js`; Fit to head's **Keep the lengths**, on by default):
  - each vertex gets a weight from its distance to the head's surface: 1 within 35 mm, 0 past 70 mm, smooth in
    between. It counts where the vertex is and where the fit takes it, whichever is closer;
  - the weight is measured over the scalp, the face and down to 115° from the top (10° past the scalp line), but not
    over the neck. A fringe left free over the forehead, or the nape left free below the scalp line, was carried into
    the head by its card's move; counting the neck as well took most of the lengths back into the size;
  - cards are the mesh's connected pieces. A card's free part moves by its anchor: the fit's mean move over its vertices
    in the band, else over its outermost scalp vertices, else the nearest anchored card's;
  - a vertex ends at its position plus weight × the fit's move plus (1 − weight) × the anchor.
- **The editor** applies it as one undo step: Undo hair change gives the plain fit. Reset and a second Fit to head take
  it out before changing the placement: whole if nothing has changed the hair since, else only its own move, so Fit to
  scalp's pushes and brush strokes stay (and their undo steps lose it too). Checked in the browser by the hair's extents:
  Fit → Fit and Fit → Fit to scalp → Fit land in the same place; Fit → Fit to scalp → Reset gives the hair as made.
- **The bake** moves each chain bone with the weighted mean move of the vertices it carries before applying the
  placement, so a chain stays inside its lock after the warp, Fit to scalp or a brush. A bone that carries no vertices
  follows its parent.
- **Checks.**
  - `check-fit.mjs`: a small cap with a lock hanging 25 cm. Where the lock hangs free it keeps its length and shape
    exactly (220 mm, against 283 mm after the plain fit); it stays out of the head; the cap fits as the plain fit does.
  - `check-bake.mjs`: with no edits, the same bytes as before. After the warp, each bone keeps its offset from its
    vertices under the matrix, the rest pose still gives the mesh back, and the example sits inside the head no more
    than after the plain fit (13.2 % both).

| | Scalp shell inside (measured on the written file) | Back of the hair (z) | Card area |
|---|---|---|---|
| Example, as made | 90 % | −157 mm | 1.19 m² |
| Plain fit | 13 % | −293 mm | 2.24 m² |
| Fit, lengths kept | 13 % | −240 mm | 1.90 m² |
| 6-s7 (long), as made | 36 % | −476 mm | 8.5 m² |
| Plain fit | 26 % | −677 mm | 10.6 m² |
| Fit, lengths kept | 26 % | −531 mm | 8.9 m² |

Over the 59 test hairs it fits (the guard leaves two more as made), the warp leaves the scalp shell inside the head no
more than the plain fit does: at most 0.5 points more, never deeper. Short hair barely changes: 3-matte-s42 keeps
876 of its 11,676 vertices free, and its extent is the plain fit's.

6-s7 measures 23 % inside by the fit's own count but 26 % measured again, and its deepest, 192 mm, is the same in both
fits. Not looked into: probably one direction at the bottom of the scalp where the field reads something other than the
head. *Seen.*

**The limits, tested.** Fits at 90–180 % size and a 30 mm move, against 50–200 % and 100 mm, on the seven hairs that
stopped at a limit:
- 3-s7 and 1-matte (the 90 % floor): the guard now leaves both as made; opened limits change nothing.
- 2-s7: depth 90 % either way, so the floor wasn't what held it.
- The one-size fits of 6-s7, 6-wig-s42, 6-wig-s7 and 6-up-s7 (the 30 mm move): opened, they move 32–46 mm and shrink
  to 89–98 %, and each ends with more of the scalp inside: 26 → 29 %, 26 → 29 %, 21 → 23 %, 22 → 25 %.
- Their per-axis fits: 6-wig-s42's depth falls from the 90 % floor to 73 % (18 → 20 % inside); 6-wig-s7 and 6-up-s7
  don't change; 6-s7 gains 2 points (23 → 21 %).

So the limits stay. A fit that stops at one isn't asking for more room: given more, it mostly gets worse.

~~Still open in A1:~~ Done, 2026-12-04 (below).
- ~~**Spring radii grow with the whole fit.** The bake grows every spring's hit radius by the fit's mean size (1.36× on the
  example), though with the lengths kept most chains keep their size. Grow each radius by how much its own chain grew.~~
  "Most chains keep their size" was a guess, and wrong for the example. Measured, the pieces of lock under its springs grew
  1.28× on average (0.98–2.03×): most of that hair lies within the band the warp fits in full.

**Spring radii follow their own lock (2026-12-04).** The bake now grows each spring joint's hit radius by the fit's mean
size times how much the piece of lock that joint carries grew or shrank under the vertex edits:
- **How it's measured:** the weighted spread of the joint's vertices (their RMS distance from their weighted centre),
  after the edits over before, both measured where the hair ends up. A piece the edits left alone reads exactly 1, so a
  plain fit still grows every radius by the fit's size, byte for byte.
- **Joints with no vertices** take the ratio of the joint before them in their spring, or else the one after.
- **Kept within ¼–4×.** Colliders still grow by the fit's size; generated hairs have none.
- **Measured on the example, with the lengths kept.** Each radius now lands within 6.4 % on average of how much its
  own piece grew; with the one size for all it was off by 16 %. What's left is the fit's per-axis size: a single
  number can't follow a piece's direction.
- **Checks (`check-bake.mjs`):**
  - `radiiFollowOwnLock`: widen one joint's vertices 2× and its radius doubles (2.716 = 2 × 1.358), while a spring
    that wasn't touched keeps the fit's size exactly.
  - `warpRadiiFollowLocks`: the 6.4 % against 16 % above.
- **Also covered:** brush strokes and Fit to scalp, since they are vertex edits too. An inflated lock should get wider springs; that isn't tested yet.

**A2 (2026-12-04): the hair project.** Decided with the operator: keep the open project in the browser and save it as
one ZIP (G2), using the names proposed in §3 (G3). The editor now:
- **Save Project (ZIP)**, ⌘S. Downloads `<Name>.zip` holding the folder `<Name>/` in the §3 layout, so unzipped into
  `Library/Hair/` it is the folder the Mac app keeps. The old document-only save is kept as **Save Hairstyle Only
  (JSON)**. ⌘S used to do that one.
- **Open…** and dropping a `.zip` open a project. `hair.json` may sit at the ZIP's root or in one folder.
- **New Project…** clears the hairstyle, the generated hair, the pictures and the item, after asking. New Hairstyle is
  unchanged.
- **Kept between visits.** The project's files are written to IndexedDB a moment after anything changes, writing only
  what changed. A reload takes the hairstyle from its own quicker copy in localStorage, and the rest from the project.
  A visit opened by a link (`?guide=`, `?fit=1` …) leaves the stored project alone, so test links never replace the
  work kept there.

What a project holds (`src/core/project.js`):
- `hair.json`, written as the Eye Designer writes `eyes.json` (sorted keys, ISO 8601 dates without fractions, an
  upper-case UUID) so the Mac app can read it with the same decoder. Format `vrmx-studio-hair-design`, version 1.
- `Design/generated.glb`: the hair as Gaea made it, untouched.
- `Design/edited.glb`: the vertex edits, not yet placed. `generated.placement` says where the hair sits (the editor's
  values and the matrix), and Export GLB still bakes it in. A reopened project loads `generated.glb` and copies the
  edited positions onto it. Loading `edited.glb` as the hair instead would make the bake treat the edits as the
  original, and the bones and spring radii would stop following them.
- `Design/warp-N.bin`: Fit to head's reshaping per mesh. A reopened project puts it back as one undo step, so As it
  was made and a second Fit to head still take it out. Without it, both would leave the reshaping on.
- `References/<side>.<ext>`: the pictures' own bytes, with opacity, size, height and visibility in `hair.json`. This
  settles A3 and Q1: references go with the project by file, never into the item.
- `Output/<Name>.vrmxw`: the last item exported, and `Output/thumbnail.png`, its picture (A4).
- `licences`: a record for every generated hair the design took from. It stays when that hair is closed or replaced,
  and `madeFrom: "generated"` marks the design (PRD Q7).

Checks:
- `scripts/check-project.mjs` (in `npm run check`, 22 checks):
  - every file comes back the same to the byte, and the same project gives the same ZIP twice;
  - `hair.json` is in the Mac app's format;
  - ZIPs that aren't projects, that are missing a file, that hold another format or that come from a newer version
    are refused with a message.
- In the browser, on the example hair:
  - Fit, then reload: the extents are the same, and Export GLB's baked file is the same to the byte (`af5c…`).
  - As it was made after the reload gives back the file's own positions, and the hair is no longer marked edited.
  - Fit again gives the same baked file as the first fit.
  - Save Project, New Project, then open the ZIP: the same baked file, the picture and its settings, and the
    hairstyle's nine groups.
  - The exported item lands in `Output/`.
  - A visit by `?example=1` left the stored project as it was.
- One fix came from these checks. Restored, the hair before the fit was off from the original by about one float's
  rounding (cur − delta), so a second fit baked slightly different bytes. Values within 1 µm of the original are now
  taken as the original.

Not done:
- The brush and Fit to scalp undo steps aren't kept; only the fit's reshaping is.
- Folder access in Chromium browsers (File System Access) is left for later, as decided.
- The Mac app doesn't read `hair.json` yet; that comes with the hair designer.

**A4 (2026-12-04): export ready for VRMX-A.**
- **A thumbnail.** Export Hair Item draws the hair alone, from the front, on the stage, and puts a 256 × 256 PNG in the item
  (`thumbnail.png`, named in the manifest, which is how vrmx-core's closet shows it) and in the project
  (`Output/thumbnail.png`). The stage sets aside the try-on, the guides, the handles and the pictures, frames the
  hair's box with a quarter's margin, and puts the camera back afterwards. If the stage can't draw, the item is still
  written, without a picture, and the editor says so.
- **The item in `Output/`.** Done with A2; the thumbnail now goes with it and comes back when the project is opened.
- **Checked against vrmx-core** (`scripts/check-item.mjs`, in `npm run check`). Two hairstyles, the sample and locks
  made from the example generated hair's spring chains, each exported on Spec with its colliders, then:
  - vrmx-core's `checkItem` passes it with no errors;
  - `addItem`, `changeHair` and `drawAvatar` put it on Spec, and on Spec made taller (`body.height` 1);
  - every spring comes along (15 for the sample, 29 for the generated locks), and the 7 colliders land on the
    character's own humanoid bones (head ×2, neck, upper chest ×2, both upper arms);
  - every chain hangs under the character's head, and the avatar passes vrmx-core's model check;
  - the closet shows the item's thumbnail;
  - on the taller body the head bone rose 164.6 mm and the head's top 189.4 mm; the hair's top rose 195.1 mm (sample)
    and 188.5 mm (generated), so the hair keeps to the head, within the 10 mm the check allows.
- **Links no longer save the hairstyle.** A visit opened by a link (`?preset=`, `?locks=`, `?guide=` …) already left
  the stored project alone; it now leaves the stored hairstyle alone too. Two test links replaced the open nine-group
  hairstyle in localStorage while A4 was checked (put back with Undo), which is how this was found.

Not done:
- The thumbnail is from the front only, on the stage's own lighting; no choice of angle yet.
- The check-item test needs vrmx-core and Spec beside the repository, and is skipped without them.

**A6 (2026-12-04): the Gaea step, written down.** [GAEA-STEP.md](GAEA-STEP.md) gives the steps from picture to project:
what Gaea and HairDeck must be, the picture and the two optional Klein pre-steps (ornaments out, wig sheet) with their
instructions, the subject box in shares, the uploads (picture and Spec for every job), the job and its params, the
seeds, and where the GLB goes in the project.
- Checked against Gaea 1.14.0's own list of operations: HairDeck takes `subject_box` (required), `seed`, `quality`,
  `physics`, `texture` and `part`, and nothing else. The plugin's README mentions `background`, but it isn't a param:
  Gaea refuses it, and HairDeck decides from the picture (reported as `effective.background`).
- Run once by the written steps with `curl` on test picture 2, seed 42: the same GLB, byte for byte, as the earlier
  1.14.0 run. The step into the editor (Open Generated Hair, kept as `Design/generated.glb`) is A2's, already checked.
- The ornament instruction now says to keep buns, as the tests asked; not tried yet.
- `image.locate` still isn't installed here, so the box is drawn by hand.
- **`scripts/gaea-hair.mjs` runs these steps** and writes `steps.json`, a record of every request as sent. Seed 1 made
  twice gave the same bytes. After "remove ornaments" it checks the hair colour itself: it finds the picture's main
  hue and compares that hue's pixels, saturation and brightness before and after.
- **The ornament step with the buns sentence, now tried:** on the HairDeck plugin's own test picture (an original
  character), Klein seeds 1–4 never kept the colour.
  - Seeds 2 and 3 turned the teal hair grey (5 % and 1 % of the hue's pixels kept).
  - Seeds 1 and 4 kept the teal but duller (saturation ×0.64 and ×0.69).
  - With an earlier wording (buns in the keep list, not a sentence of their own) and no size, one seed of three kept
    it (×0.88). So the wording or the size may matter; that isn't separated yet.
  - Klein is deterministic: the same seed gives the same picture.
  - Flattening the transparent picture onto white before Klein was worse: three seeds of three lost the colour. Send
    it as it is.
- So "remove ornaments" needs its colour check every time, and on this picture the original would be the better
  input.

**A5 (2026-12-04): tests back.** `npm test` runs 1.0's vitest suite (`tests/`, 14 files) on 2.0:
- 145 tests pass. 2.0 kept 14 of 1.0's 16 core files, `overlay.js` and `credit.js` byte for byte, and its additions to `document.js`,
  `editor.js` and `export.js` (layers, colliders, a thumbnail) leave 1.0's behaviour as it was.
- **Two tests changed with the app.** 2.0 shows the credit in About; 1.0 also had it at the foot of the display panel.
  2.0 has no `V1-INVENTORY.md`. 1.0's embedded mode (the avatar studio's Hair › Locks) isn't in 2.0, so its test
  is left out; the storage and revision tests next to it stay.
- **The merge onto Spec** (`rig.test.js`) uses vrmx-core's closet beside the repository, as `check-item.mjs` does, and
  is skipped without it.
- Fit, the project and export were already tested by `npm run check` (`check-fit`, `check-bake`, `check-project`,
  `check-item`), so A5 adds no new tests for them.
- The README's "spring colliders are still to come" is corrected.
- Not part of A5: `npm run typecheck` reports 14 errors in `App.vue`, all from before this change.

**A1b, first findings.**
- The HairDeck port places hair exactly as HairDeck does: its README checks it against HairDeck's own Blender fit to
  1e-8 m. The scale is the face mesh's width, and on Spec (the whole head skin, 0.2176 m) it reads correctly.
- Spec's proportions match HairDeck's canonical head: head top to head joint is 0.915 face widths on Spec against
  0.917.
- So the tight cap comes from the generated shape itself. `node scripts/fit-report.mjs HAIR.glb` measures any hair in
  under 2 s.
- If several hairs from different pictures all need about the same correction (wider and deeper, the height kept),
  it belongs in the port, as a head-shape correction for VRoid-style bodies. If it varies, it stays in the editor.

**A1b and A6: six pictures through Gaea (2026-12-04).** The pictures and the hairs made from them are third-party
characters, so they stay in `work/` (git-ignored); only what we learned is written here.

The six pictures:
1. Long twin tails, two colours, in a street scene.
2. Short hair, kneeling, with a sky behind.
3. Ringlets (drills), seated, in a room.
4. The same character as 3, full body, on white.
5. Long hair with one bun, looking back over the shoulder, on white.
6. The same character as 5, standing, only 200 × 294 px.

Each went through HairDeck (`mesh.generate_part`, Spec as the body, quality standard) with seeds 42 and 7, in four
forms:
- as given;
- as a Klein 4B "wig sheet": `image.edit` asked for the hair alone, from the front, on an invisible head with the face
  left empty;
- as a BiRefNet matte of the subject box;
- for 6 only, upscaled ×2 with Anime4K.

That made 32 hairs. Three controls added 22 more:
- a tight box (head and upper hair) on 1, 5 and 6;
- a matte with no box, on all six;
- two more Klein seeds for the wig sheets of 1 and 5.

Each hair takes about 2 s; a wig sheet takes 8–30 s.

The boxes follow HairDeck's rule: around all of the hair and the face. HairDeck squares the box and adds a margin, as
the reference's own boxes do for long hair (`mlx-hairdeck-swift` `Fixtures/p4b`). So for 5 and 6 the box takes in most
of the figure.

Two new tools measure them:
- `node scripts/compare-hair.mjs A.glb B.glb … [--pairs a:b,…]` reports each hair's cards, chains and extent about
  the head bone, and for each pair the mean distance between the surfaces and the space they share.
- The editor opens any hair from its own site with `?guide=PATH` (e.g. `?guide=tests/4-s42.glb&fit=1`).

What it showed:
- **There is no common size error, so no fixed correction belongs in the port.**
  - Fit to head's one size is under 100 % for 12 hairs and over for 15. The example hair's 149 % / 168 % stands alone.
  - The search limits clip some results. Nine hairs stop at a limit:
    - the 90 % floor: 3-s7 on every axis, 1-matte, and the depth of 1-wig-s7, 2-s7, 2-wig-s7 and 6-wig-s42;
    - the 30 mm move: four of the seven 6 hairs, all moving back. So the true spread is wider than 90–110 %, and some hairs come out too large.
  - Because the correction varies from hair to hair, it stays in the editor.
  - Fit to head brings the scalp shell from 1–84 % inside to 6–26 % inside. It can make a hair that already clears the
    head worse: 2-s42 goes from 1 % to 9 % inside.
  - ~~The 90 % floor and the 30 mm limit should be relaxed.~~ Tested: opened, six of the seven fits are no better or
    worse, and one gains 2 points (A1, second version, "The limits, tested").
- **Seed drift is large for long hair and small for short hair.** Mean distance between seed 42 and seed 7:
  - 2 (short): 7 mm;
  - 3: 14 mm;
  - 5: 20 mm;
  - 4: 44 mm;
  - 6: 49 mm;
  - 1: 53 mm.

  Lengths also change: 1 ends 388 mm below the head bone with one seed and 657 mm with the other.
- **Wig sheets steady long hair, partly by making every hair alike.**
  - With the sheet, HairDeck's seed drift for 1 falls from 53 to 14 mm, for 4 from 44 to 9 mm and for 6 from 49 to
    22 mm. For 2 (short, 7 → 10 mm) and 5 (20 → 17 mm) it makes little difference.
  - Klein's own seed matters less still: sheets from three Klein seeds give hairs within 7 mm of each other for 1 and
    7–12 mm for 5.
  - But Klein redraws the hair as a symmetric front-facing wig. All three of 5's sheets have two buns where the
    character has one, and 5's hair, swept to one side, becomes two even front panels.
  - So part of the lower drift is Klein drawing every hair the same way. How close a sheet stays to the picture isn't
    measured yet.
- **Two pictures of one character drift apart.** HairDeck makes 3 and 4 within 11 mm of each other, and wig sheets
  keep them there. 5 and 6 differ by 60 mm as given, 21 mm with tight boxes and 23 mm
  from wig sheets.
- **A small standing picture makes a cape.** 6 as given spreads into wide sheets that fall to the knees: 9.2 m² of
  card, against 0.6–4.4 m² for the others.
  - It is the picture, not the box: a tight box still gives 6.5–8.7 m² and lengths of 446–757 mm.
  - Upscaling doesn't help (8.5 m²).
  - The wig sheet does (2.9 m²), and gives separate strands.
- **The matte step does nothing, or harm, so drop it.**
  - With no box, BiRefNet's cut-out gives exactly the hair the picture gives, to the vertex, for all six. HairDeck
    removes backgrounds with the same model (`background: remove` for an opaque picture, `alpha` for a cut-out).
  - With a box, the matte keeps one segment (for 3, a single drill), and the hair loses what was cut away.
- **What HairDeck can't do with any input:**
  - ringlets come out as flat ribbons or big loops like horns, not hanging spirals, and short: 92–147 mm below the
    head bone for 4, where the picture reaches the waist;
  - ribbons and bows become hair cards: on 1 they turn into furry tufts that look like ears;
  - a thick tail becomes three or four thin strands;
  - two-colour hair (1's pink with blue streaks) comes out in one colour;
  - its `preview.png` shows blonde as olive with dark patches, while the texture is right on the stage. Fixed in Gaea 1.14.0 (AB-A-0378):
    re-run on 1.14.0, the six previews keep the texture's hue (within 1–10°) at 85–102 % of its brightness, with no
    dark patches; the GLBs are the same bytes as 1.13.0's.
- **The wig instruction is ours to improve.** It could, for example, ask Klein to keep asymmetry ("exactly as on
  the character, including which side…").
- **Every hair has spring chains (4–26 of them) and no colliders.** That is by design: the merge carries an item's
  colliders only when it has them. But Spec has none either, so on Spec the hair passes through the head and body in
  motion. Try On adds its own colliders. The VRMX-A editor will need colliders for a body that has none (A4).

**Two more Klein edits, tried on 1, 4, 5 and 6 (2026-12-04, asks AB-A-0376/0377/0378 filed the same day):**
- **The hairstyle redrawn on a picture of Spec ("onspec") doesn't help.** Spec's picture was rendered from the editor:
  textured, from the front, bald.
  - HairDeck takes its scale from the body (Spec's face mesh), not from the picture. So drawing the hair on Spec can't
    correct the size, and it didn't. As made, 39–59 % of the scalp shell is inside the head, worse than as given
    (14–42 %), and Fit to head still asks for 106–111 %.
  - Seed drift is low (6–7 mm on 1 and 5), because Klein loses the style:
    - ringlets became waves;
    - 5 and 6 became shoulder-length hair with two buns (5 ends 179 mm below the head bone instead of 505);
    - the clothes and pose came across with the hair.
  - On 1, Klein drew a revealing outfit over Spec's bare base body. A clothed or head-only Spec picture would be
    needed for any further try.
- **Taking out ribbons and ornaments ("clean") helps when it keeps the colours.**
  - 1: the ribbons went, and on the hair the ear-like tufts are gone. The tails come out as proper twin tails.
  - 4: the bows and crown went from the picture and the ringlets were drawn better. HairDeck still makes bow-like
    loops at the tail roots with one seed and loose, partly detached curls with the other.
  - 5 and 6: Klein took the bun away with its ornament and recoloured the hair (orange, green). Those runs are
    unusable.
  - The app would need a colour check before using a cleaned picture: compare the hair colour before and after, and try
    another seed or keep the original if it moved. The instruction should also say to keep buns and other shapes made
    of hair.

What this means for A6 and the app:
- **Offer "remove ornaments" as a step too, with the colour check.** Don't redraw onto Spec.
- **Offer the wig sheet as a step, not yet as the default.** It cures the cape and steadies long hair, but it can
  change the style. Show the sheet before HairDeck runs, so the user can reject it. For a clean portrait, use the
  picture as it is.
- **Show a few seeds side by side.** Long hair drifts too much for one seed to stand for the picture.
- **Subject boxes can come from Gaea.** Gaea has served `image.locate` since 1.9.0, through `gaea-plugin-locate`
  (Qwen3-VL-4B). That plugin isn't installed on this Mac, so these boxes were drawn by hand. The app should ask
  `image.locate` for the head and hair, and keep a box tool for correcting it.
- **Each upload can be used once** (MES base, "Single use"). So Spec (11 MB) goes with every job. Over a local socket
  that costs little, but the app should keep Spec's bytes in memory.
- **The matte crashed Gaea's forge worker once.** The first `image.matte` after the worker started hit a Metal GPU
  timeout in BiRefNet. Gaea started a new worker and ran the job again, and it succeeded. The job records the
  restart only as `requeued: true` inside `plan.effective…x-gaea.worker`. Its `warnings` list is empty, so a client
  that reads warnings never learns of the crash.

  This is AB-A-0266 again. BiRefNet loaded its weights lazily, which mlx-birefnet-swift 0.4.3 fixed, but
  gaea-plugin-forge 0.2.2 still uses 0.4.0, and gaea-plugin-trellis2 0.2.1 uses 0.4.2. HairDeck already has 0.4.3.

  Answered the same day (AB-A-0376): gaea-plugin-forge 0.2.3 and gaea-plugin-trellis2 0.2.2 are on 0.4.3, and both are
  installed on this Mac. Gaea 1.14.0 adds the warning `worker_restarted` to a job that ran again on a new worker. Gaea
  declined to keep a worker alive after a GPU failure: its device state isn't known to be sound, so a new process is
  the safe recovery. RealPLKSR (forge's `realplksr-upscale`) still loads lazily (AB-T-0492, mlx-image's).

**mlx-3d's answer on what HairDeck can't do (AB-A-0377, 2026-12-04; boundary AB-B-0043).** All six problems are the
model's, not the port's and not our Gaea step's. This was measured.
- **The test.** mlx-3d ran the original PyTorch HairDeck, with its own SAM 3 hair and face masks, on pictures 1, 3,
  4 and 6. It then put the original's crops through the port with seeds 42 and 7, on Spec, and compared the results
  with our hairs using `compare-hair.mjs`.
  - For the same seed, our hand-drawn box gives hair within 7–14 mm of the original's crop. That is less than the
    seed drift.
  - The one exception is 1 with seed 7. There, SAM 3 took pink-haired people in the background for hair, so our box
    was the better one.
  - Every failure shows up with the original's preprocessing too: 6 is still a cape (7.9–8.8 m²), 4 stops 97 or 488 mm
    below the head bone depending on the seed, and long hair drifts 36–77 mm between seeds.
- **Why.** HairDeck learned only from VRoid hair, which is made of flat cards, and VRoid ribbons are often made of
  hair cards. So these are what the released model does, and the editor has to fix them:
  - ringlets: no spirals, whatever the input;
  - ornaments: emitted as cards, by design;
  - thick tails: come out as a few thin cards.
- **Two-colour hair is partly there.** In 1-s42, 69 of 149 cards carry blue (22 % of texels). But the blue sits at
  the roots and fades by the tips, instead of forming whole streak cards, and the main colour turns violet instead
  of pink. The texture carries the colour model's 16 colours per card unchanged, so this is the model's choice of
  where to put the colour.
- **Seed drift is inherent.** The original's own workflow makes one to four variations to choose from. A warm call
  takes about 0.8 s, so four seeds take about 3 s. This confirms "show a few seeds side by side".
- **Picture conventions that match its training:** a front or three-quarter view with the head upright; a box around
  the hair and the face (hand-drawn or from `image.locate`); no minimum size beyond about 150 px for the box side
  (upscaling buys nothing); no matte.
- **Nothing changes in the port.** Retraining would need hair data with drills, real tails and separate ornaments.
  It is not planned, and it would be the operator's decision.

What this means for us:
- **The wig sheet and "remove ornaments" stay as the fixes before HairDeck**, as above.
- **These belong to Phase B, as tools the challenge will need on generated hair:**
  - a ringlet or drill tool (B11);
  - recolouring chosen cards or locks, and a streak tool (B6 gave each group a root and a shade colour; these remain);
  - widening a tail, or adding cards around it (with B5 and B7).

## 3. The Library layout (built in A2, 2026-12-04)

This follows the eye designer's folders (`Library/Eyes/<Name>/`, with `eyes.json` beside the pictures), so both
designers keep their work the same way:

```
Library/Hair/<Name>/
  hair.json            what is in the folder: name, version, licence records, which files are which
  Design/
    hairstyle.json     the editor's document (curves, locks, groups, layers)
    generated.glb      the hair as Gaea made it, untouched (keeps HairDeck's "Built with DINOv3" record)
    edited.glb         the generated hair after fitting and the brushes, when it was changed
  References/          front.png, side.png, back.png … (ours only; never travel inside an item)
  Output/
    <Name>.vrmxw       the hair item the VRMX-A editor offers
    thumbnail.png
```

- **On the web**, a browser can't write a folder freely. The Chromium-family browsers can, with the user's permission
  (the File System Access API); elsewhere the project is saved and opened as one ZIP with the same layout inside. The
  Mac app writes the folders directly.
- **The VRMX-A editor reads only `Output/`.** The rest is the designer's.
- **Licence records** go into `hair.json` and stay with every later edit (PRD Q7). Hair made from a generated hair is
  marked as such.

## 4. Phase B: tools for the reference challenge

These are ranked by what a hairstyle like the 2026-11 walkthrough's needed. The challenge (goal 2) reorders them: a
row moves up when it holds up the challenge.

**Challenge run 1 (2026-12-04, [challenge/run-1.md](challenge/run-1.md))**, long straight hair from a generated hair,
moved B3, B4 and B7 up to P1 and added B15 and B16. Rows it didn't exercise keep their place. Suggested order now:
B4 (done), B3 (done), B16 (done), B15 (done), B7 (done), B1 (done), B17 (done).

**Challenge run 2 (2026-12-04, [challenge/run-2.md](challenge/run-2.md))** was a side-parted black bob made from a
generated hair and taken all the way to an exported item, which vrmx-core's checker passed clean. It added B19 and B20,
moved B12 up to P1, and moved B5, B10, B6 and B13 ahead of the other P2 rows. Rows it didn't exercise keep their place.
A short bob couldn't speak to B11 or B18, so their place says nothing about it. Suggested order now:
- P1 (run 2): B19 (done), B20 (done), B12 (done).
- Then B5 (done), B10 (done), B6 (done), B13 (done), and B21 (done), B22 (done), B23 (done), B24 (done) and B25 (done).
- Then the rows run 2 didn't exercise: B2 (done), B8 (done), B9 (done), B14 (done), B11 (done), B18 (done).

| # | What | State now | PRD | Priority |
|---|---|---|---|---|
| B1 | Drawing onto the body, kept outside it: points pushed out of the body, as well as strokes landing on it | **done 2026-12-04**: Keep curves outside the body (below) | H2-2 | P1 |
| B2 | Extend a curve from its end: drawing from an end anchor continues the same curve | **done 2026-12-05**: drawing from a lock's tip, by clicks or a stroke, carries it on, one undo step; Shift forks from the tip as before; a root still forks (below) | H2-3 | P2 |
| B3 | Curtain tool | **done 2026-12-04**: Make Curtain (below) | H2-4 | P1 (run 1) |
| B4 | Under-layer surface over the scalp | **done 2026-12-04**: the scalp cover (below) | H2-5 | P1 (run 1) |
| B5 | Sculpt brushes on locks (move, smooth, inflate) | **done 2026-12-04**: in the Locks workspace the three brushes shape the locks' anchors, many locks a stroke, roots held, kept off the head (below) | H2-24 | P2* (run 2: first of the P2 rows) |
| B6 | Root and tip colours chosen per group, and a shade colour | **done 2026-12-04**: a root colour and a shade colour of its own per group, in the item's colour texture and a shade texture of its own (below) | H2-10 | P2 |
| B7 | Several chains across a wide lock | **done 2026-12-04**: Curves per spring chain (below), for locks drawn as one line of walls | H2-13 | P1 (run 1) |
| B8 | Physics preview controls: gravity, stiffness, damping, shake, drag the head | **done 2026-12-05**: Stiffness, Gravity and Drag for the hairstyle (Materials › Springs), written into every spring of the item and live in Try On; Shake and Turn head in the Try On bar (below) | H2-25 | P2 |
| B9 | Split tips | **done 2026-12-05**: a flat lock's tip split into 2–6 points, with Split depth and Spread; Edge lines lines every notch (below) | H2-19 | P2 |
| B10 | Curves along the lock (width, depth, twist as graphs) | **done 2026-12-04**: a profile lock's width, depth and twist as graphs root to tip, from named shapes, on one lock or several (below); a flat lock's width and twist since 2026-12-05 | H2-17 | P2 |
| B11 | Ringlet preset; curls set per place along the lock | **done 2026-12-05**: Drill ringlet (a flat ribbon twisted to eight turns, up to twelve, with smooth wraps); a curl's four places set one by one (below) | H2-6, H2-7 | P2, P3 |
| B12 | The anime look in the preview, matching MToon in the item; dark hair that still reads (a highlight band, a shade or rim colour of its own) | **done 2026-12-04**: a highlight and a rim light in the item, worn in Try On (below); the look while editing is B21, outlines B22 | H2-27, H2-11 | P1 (run 2) |
| B13 | Proportional editing of anchors | **done 2026-12-04**: a move drags the anchors near it with a falloff, along the locks or straight, roots held (below) | H2-23 | P2 |
| B14 | Preset library: single elements, thumbnails, your own saved | **done 2026-12-05**: seven built-in elements with pictures, added in one step; your own hairstyles and elements kept in the browser (below) | H2-16 | P2 |
| B15 | Select, delete and shorten cards of the generated hair | **done 2026-12-04**: Select Cards, Delete cards, Shorten (below) | (new) | P1 (run 1) |
| B16 | Pick a lock by clicking it in Mesh mode; the outliner's hovered lock lit in the viewport | **done 2026-12-04**: click to pick, hover to light (below) | (new) | P1 (run 1) |
| B17 | Locks from a generated hair's chains as strands, not slabs | **done 2026-12-04**: Strands (below) | H2-13, H2-29 | P1 (run 1) |
| B19 | One tip setting for many locks: the group's tip shape reaching its profile locks (strands), and a setting changed across selected locks | **done 2026-12-04**: the group's Tips set its profile locks too, several selected locks share Tips, Tip length and Tip width, and an open tip is closed (below) | H2-17, H2-23 | P1 (run 2) |
| B20 | Strands that start on the scalp: roots narrowing into it or starting on the cover, and the cover reaching down the sides and behind the ears | **done 2026-12-04**: strands lie flat on the head, Root width, closed roots (below) | H2-5, H2-29 | P1 (run 2) |
| B18 | A long curtain kept outside the shoulders | **done 2026-12-05**: with Keep curves outside the body on, a curtain's falling curves slide over the shoulders and fall behind them (in front for a curtain facing forward); the curves stay out, but 20–25 of the sheet's vertices still cut the shoulder's corner on a 40–60 cm curtain (below) | H2-2 | P2 |
| B21 | The hair's look while editing: Mesh mode drawn with the item's own MToon (highlight, rim, shade), live | **done 2026-12-05**: Mesh mode shows the item itself, kept up as the document changes, matching Try On pixel for pixel (below) | H2-27 | P2 (B12) |
| B22 | Outlines in the item: MToon's outline, its width and colour, kept to what reads on a character | **done 2026-12-05**: MToon's outline in new hairstyles, 0.8 mm as Spec's, a darker shade of each group's colour; all round profile locks and strands, only where open sheets curve away from the view (below) | H2-27 | P2 (B12) |
| B23 | The shadow line: where the shade starts and how hard its edge is (MToon's shading shift and toony), set for the hairstyle | **done 2026-12-05**: Shade reach and Shadow edge under Materials › Toon look, written into the item only when set; MToon's own 0 and 0.9 otherwise, which sit with Spec's body to within a few percent of the hair in shade (below) | H2-27 | P2 (B6) |
| B24 | Lines along the edges of walls, flat locks and the crown, which MToon's outline can't draw (an open sheet facing the view has no back to show) | **done 2026-12-05** for walls and flat locks: Edge lines under Materials › Toon look › Outline, a hem too thin to see along each free edge, which the outline lines (below); off unless set. The crown's and a scalp cover's rims are all root, so they get none | H2-27 | P2 (B22) |
| B25 | A preview light that stays put (turned round the head, or a scene's sun), so the shade is seen as a scene lights it: the stage's key light follows the camera | **done 2026-12-05**: Display › Light, Follows the view (as before, to start) or Stays put, turned and raised, the engine's scene sun by default (below); a view setting, never in the hairstyle | H2-27 | P3 (B23) |

\* B5 is P3 in the PRD. It moves up because it is the quickest way to fix a generated hair's locks after they're made.

### Progress

**B4 (2026-12-04): the scalp cover.** **Guides › Add Scalp Cover** (or **Scalp** under the outliner) adds a cap over the
head from its top down to a hairline, a little above the head's surface, in a group of its own ("Scalp 1"), coloured
like the hair. It is ours (`src/core/scalp.js`), not adapted from V1: V1's "skin" is Fill holes, a different tool that
fills between a group's wall curves (see "Later").
- **The head's shape** comes from the stage's head field, measured from the head's centre, resampled to 18 × 36
  directions and kept in the document with the cover, in millimetres. So the cover builds the same way without a stage
  (the checks, the export) and a stored project rebuilds as it was. **Measure the head again** in its panel after
  changing the body.
- **Its panel:** the gap above the head (0–10 mm, 2 by default) and the hairline in front, at the sides and behind
  (degrees from the top of the head: 50, 85 and 105 by default), joined smoothly round the head; **Measure the head
  again**; **Remove the cover** (its group stays, as an empty group does).
- **Rays that miss the head.** Below the ears and at the nape a ray from the head's centre can pass the head and land on
  the shoulders (190–680 mm on Spec, against a head of 90–120 mm). A radius over 1.4 × the head's size (the median of
  the upper half) is read as a miss, and a miss takes the mean of its ring. Before this, the side hairline at 120° threw
  a spike down to the shoulder; after it, on run 1's head the cover reaches at most 121.6 mm from the centre at every
  slider end.
- **In the item:** a mesh weighted wholly to the head bone, with no springs or joints of its own, in the root colour. In
  a mirrored group only half is built and the mirroring makes the other.
- **Checked:**
  - 10 unit tests on a sphere: the gap, the hairline, faces out, a missed direction filled from its ring, a body hit
    read as a miss, the document's round trip and refusals, adding, removing and undoing in the editor (the document
    stays valid, and a stored project opens with its cover), the rig, mirroring. A document without a cover saves as
    before.
  - `check-item.mjs` has a third case, the generated locks with a cover: the item passes vrmx-core's checker, the hair
    follows a taller head as before, and the item has the cover's 673 vertices on top of the locks', all weighted
    wholly to the head joint.
  - In the browser, on run 1's project. Front and side: the cover sits over the top of the head under the locks made
    from chains, and stops above the ears with the default hairline. Top: the crown's mesh and the cover lie close and
    show through each other in patches. Back: with the default 105° a band of bare head shows between the cover and the
    back locks, which start lower; 140° covers it. The cover and its settings survive a reload.
- **Not done:** the cover is a smooth cap 2 mm above the head, so it hides the root of any lock that starts closer to
  the head than that. There's no texture or strand detail on it, only the root colour. Run 1's back wants the hairline
  behind further down than the default (G7).

**B3 (2026-12-04): the curtain.** **Curves › Make Curtain**, or **Make curtain** in the panel of two or more selected
anchors or of one plain curve, makes one wide lock in one step (`src/core/curtain.js`, ours). The run is the selected
anchors or the curve's: a hairline drawn across the forehead, or a crown's lower connector.
- **Roots:** the run's anchors, and 0–3 more between each pair (1 by default, as the walkthrough's curtains had). When
  the run is consecutive anchors of one curve, the new roots go into that curve, on it (it moves by at most 0.9 mm, as
  the curve is smoothed through its anchors). So a curtain hung from the crown's lower connector starts on the crown,
  and the crown builds its loops to meet it.
- **Each curve hangs** from its root: it steps down, drifting away from the middle of the head while it touches the
  head, 4 mm off the head (above the scalp cover's 2 mm), then falls straight. The head is the one measured for the
  scalp cover, with the body's hits ignored. Anchors about 25 mm apart.
- **Its panel:** length (20–600 mm, 80 by default), hem (−150 to +300 mm: the middle longer or shorter), the hem's
  shape (Point, Round, or Alternate: every other curve shorter, so the hem breaks into points, as the walkthrough's back
  did), and the curves between each pair.
- **The lock:** the curves walled in a chain (2 segments, bulge 0.12, the walkthrough's), in a new group "Curtain N"
  with open tips and the hairstyle's colour. Pointed tips would gather the whole hem into one point.
- **A fix it needed:** a lock rooted in the middle of a curve was continued back along that curve when its curves'
  lengths differed (`extendAlongHost`, meant for Y forks). V1 leaves connectors out of this (`!h.conn`); the port had
  dropped that. Now only a curve of a lock (walled, profile or flat) is a host, so a hem keeps its lengths. The sample
  hairstyle's Back and Sides locks, rooted on its crown's connector, change with it: Back 353 → 336 vertices, Sides
  952 → 950, Fringe and the crown unchanged, every check passing.
- **Checked:**
  - 9 unit tests on a sphere: the hanging curve (never inside, its length exact, straight down once clear), the hem's
    shapes, the run's order (along its curve, or round the head past straight behind), the roots put into the
    hairline, each curve keeping its own root and tip under a pointed hem with no zero-area faces, faces away from the
    head on a shallow fringe and on a back wrapping 160°, a curtain on the crown's connector starting on it (the crown
    meets it), and one undo step in the editor.
  - `check-item.mjs` has a fourth case, a crown with a back curtain from its connector (28 curves): the item passes
    vrmx-core's checker, has every vertex the conversion makes (1152), and follows a taller head.
  - In the browser, on run 1's project: a hairline drawn across the forehead, then Make Curtain at 110 mm. 13 curves
    make one solid sheet from the hairline to the eyebrows, lying close to the forehead from the side. In Try On it
    stays on the forehead. Undo took it back in one step.
- **Not done:**
  - ~~One chain for the whole curtain (B7). For a fringe 100° wide the chain runs 10 mm inside the forehead, measured
    on a sphere (60° wide: within 1.2 mm; a back curtain's hangs clear below the head).~~ Done in B7: a curtain gets a
    chain per three curves (a new curtain: one made before stays at one chain until its group's slider is moved), and
    every joint of that fringe now sits outside the head.
  - ~~A long back curtain passes through the shoulders. B1 doesn't cover it: B1 keeps drawn curves out, and the curtain
    hangs its curves from the head's field, which leaves the body out.~~ Done in B18: its curves slide over the
    shoulders and fall behind them.
  - Moved into a group with pointed tips, a curtain's hem collapses to a point.
  - It's a one-off action: changing the length afterwards is Undo and make it again, or moving anchors.

**B16 (2026-12-04): picking a lock in the viewport.** In Mesh mode a click on the converted hair selects what made the
face under the pointer, and the outliner shows it; a row the pointer is over lights its lock in the viewport.
- **What made each face:** the conversion keeps a tag per face (`src` in `convertDocument`): the wall, for a walled
  lock; the curve, for a profile or flat lock; the crown or the scalp cover. The tags follow the faces through the welds,
  the stitching between locks and the mirror, so a face of a mirrored half names the original. `src/core/sources.js`
  turns a tag into a selection and a selection into the faces to light. The conversion's output is otherwise unchanged:
  the sample hairstyle converts as before.
- **The click:** a wall selects the wall, a profile or flat lock its curve, a crown or a scalp cover its group. The body
  hides what is behind it: a click on the face selects nothing, even with hair behind the head. A click on nothing clears
  the selection; Shift adds. The left panel switches to the locks, opens the group and scrolls to the row.
- **The light:** the selection in Mesh mode, and the row the pointer is over (a group, a curve or a wall, in both
  modes), drawn in the accent colour on top of everything, so a lock behind other hair still shows where it is. A curve
  of a walled lock lights its walls.
- **A fix it needed:** picking a curve or a wall now lets go of a selected group. Before, the group stayed selected (run
  1's "the crown stayed selected": the selection only dropped the group for curves, and a click on nothing kept it).
- **Checked:**
  - 6 unit tests: one tag per face, each naming an item of its own group, on the sample and on a document with every
    kind of lock (profile, flat, scalp cover, curtain, gradual tips, a mirrored group); mirrored faces naming the
    originals; what a tag selects; what a selection lights; the overlay's triangles back to faces; a pick replacing a
    selected group in the editor. 170 tests in all.
  - In the browser, on run 1's project, the generated hair hidden, in Mesh mode: the lock in front of the face selects
    Curve 15, opens Sides (generated) and shows its row; the curtain selects Wall 12; the top of the head selects the
    scalp cover's group, and from behind, Crown 1; a click on the face clears the selection; Shift adds a second lock;
    with Sides (generated) mirrored for the test (then undone), a click on a mirrored lock selects the original and lights
    both halves; after the crown, a lock click leaves the crown unselected.
  - The light, on the same project: in Mesh mode the pointer over the Curtain 1 group row lights the curtain, the
    Curve 15 row its lock, and a curtain curve's row (Curve 29) its two walls, seen through the generated hair; in Walls
    mode the Curve 15 row lights its curve, the Curve 29 row its curve and its two walls, the Wall 1 row that wall
    alone, and the Back (generated) group row its curves. Moving the pointer off each row takes the light away.
- **Not done:**
  - The generated hair, shown solid, doesn't hide what is behind it: a click passes through it to the locks.
  - The outliner still names locks "Curve N". The click finds the row instead; naming locks is left for later.
  - Walls mode picks as before (anchors, curves, walls by their drawn lines).

**B15 (2026-12-04): the generated hair's cards.** **Select Cards** (beside the brushes, and in the generated hair's
panel under **Cards**) picks cards of the generated hair by clicking them; **Delete cards** (or the Delete key) and
**Shorten** act on the picked ones (`src/core/cards.js`, ours).
- **A card** is one connected piece of the mesh (Fit to head's `cardsOf`). In a HairDeck hair it is a strand of rings of
  four vertices from root to tip, laid down one column of the texture, skinned to the head and one spring chain:
  measured on every card of the example hair (132) and run 1's seeds 42 and 7 (89, 49). Cards are numbered once, from
  the file's own mesh, so the numbers stay through the brushes, Fit to head and deletes.
- **Picking:** a click picks the card under the pointer (Shift adds, or lets a picked one go; Esc lets go), drawn as an
  orange wireframe on top. The head and the body hide what is behind them. A drag still turns the view.
- **Delete** takes the cards' triangles out and keeps their vertices, so the rest of the file (bones, weights, the
  other cards) keeps its numbering; it refuses to delete every card. The file written (the project, Export GLB) has the
  shorter index in place of the old, and a reloaded project opens with the cards still gone.
- **Shorten** slides each ring up the card's own line to the share set by **Keep** (10–95 %, 70 by default), turned with
  the line: the root stays, the card follows the path it had, and the tip keeps its taper. It changes positions only, so
  it travels like a brush stroke (Undo hair change, the project, Export GLB, and a baked export, where the bones follow
  the moved vertices as for the brushes). The root end is told by the skin (a chain's joints hang root first), else by
  the texture row; the two agree on every card measured.
- **Locks from its chains** now count only the vertices still drawn, and leave out a chain whose cards are all deleted.
  For a hair as made the output is unchanged (compared on the example and run 1's seeds 42, 7 and 3). Most chains carry
  several cards (run 1's seed 42: 24 chains for 89 cards, 5 of them with one card), so deleting one stray usually keeps
  its chain and its lock: delete that lock in the outliner.
- **Checked:**
  - 5 unit tests: rings and root on synthetic strands (by the skin, else by the texture rows; none without rows); delete
    keeping the index type, a second delete from the shorter index, never all cards; shorten (root fixed, length to the
    share, tip as narrow, every ring on the old line, other cards untouched); the shorter index written into the example
    hair's file; a chain whose cards are all deleted left out of the locks, one with a card left kept. 175 tests in all.
  - In Node: the example hair with ten cards shortened to half and two deleted, then baked under a placement: the file
    parses, its index is the shorter one, every index is in range, the positions are finite.
  - In the browser, on the example hair in a fresh browser store: two cards picked (the light shows them), shortened to
    70 % (the strand over the brow stops above the eye), then deleted with the Delete key (49,744 → 48,700 triangles);
    after a reload they are still gone; delete, Undo and Redo (48,148 ↔ 48,700); on the fitted hair, a card picked and
    deleted, then **As it was made**, then Undo: the card is back, no errors; locks from its chains after the deletes (30:
    each deleted card shared its chain). On run 1's project only a pick, a delete and Undo: the hair is back at 16,884
    vertices and 41,498 triangles.
- **Not done:**
  - A deleted chain's spring stays in the file, carrying no vertices; a game simulates it for nothing.
  - A shortened card's lock (from its chain) keeps the chain's length: the chain's bones aren't moved until a baked
    export.
  - Thin cards are hard to hit: no picking by a box or a brush, and no "pick the card's whole chain".
  - Undo history ends at a reload, as for the brushes: a card deleted before it comes back only by opening the hair
    again.

**B7 (2026-12-04): several chains across a wide lock.** **Curves per spring chain** in a group's Conversion panel
(One chain, or 1–8) gives each wide lock of the group a spring chain per that many curves, so it moves in clumps rather
than as one sheet (`clumpsOf` and the rig in `src/core/rig.js`; the group's `conv.clump`, 0 by default). A new curtain
starts at 3; a curtain made before (such as run 1's Curtain 1) keeps one chain until the slider is moved.

It does not touch run 1's broad slabs, the reason B7 was moved up: those are profile locks made from a generated hair's
chains, one chain each, not walled locks. They are now row B17.
- **Which locks:** a lock whose walls run in one open line of curves (a curtain, a wide fringe). Its curves are split
  into runs side by side, as even as can be: 9 curves at 3 make 3 runs of 3; 17 make 6. A ring of walls, a lock that
  branches, too few curves (fewer than one and a half runs), and any lock a fork joins, as host or branch, keep one
  chain: a fork's shared loops copy the host's skin by distance along it, which clumps would make differ across it.
- **Each chain** runs along the mean of its run's loops, planned by hair-locks as before (the root stretch held, a joint
  about every 4.5 cm), its hit radius covering half the gap to the next run. Named HairLock_03a, HairLock_03b…, mirrored
  as HairLock_03am.
- **Weights:** a vertex on a wall within a run follows that run's chain, by its own distance along it (a curtain's
  curves differ in length); across a wall between two runs it blends from one chain to the other, so the sheet bends
  between clumps rather than tearing. A lock's chains go into the skeleton together or not at all, so one clump is never
  fixed to the head while its neighbours swing.
- **What it fixes:** one chain across a wide lock runs along the middle of the sheet. On a curved forehead that is inside
  the head: for a fringe 100° wide its deepest joint was 10.1 mm inside a 10 cm sphere; with a chain per three curves
  every joint is outside (the deepest 2.4 mm out; at 2, 3.3 mm). 60° wide: 1.2 mm inside, now 3.4 mm out.
- **Checked:**
  - 6 unit tests: one chain by default; 9 curves at 3 give three chains in runs side by side, weights summing to one,
    nothing cracking, the tip's left, middle and right on their own chains, a wall between runs blended and blending the
    right way; a mirrored group's clumps, each side hanging only on its own side's joints; one chain for a ring, too few
    curves, and both locks of a fork, the wide lock being the host (the test fails without the fork rule: four chains);
    the setting kept through saving, a bad one refused, an older document reading as 0; a curtain hanging in three
    clumps with every joint outside the head, where one chain has a joint over 5 mm inside. 181 tests in all; the
    earlier 175 unchanged.
  - `check-item.mjs`: the crown and back curtain (17 curves) now carries 6 chains; the item passes vrmx-core's checker
    and its chains hang under the head.
  - In the browser, on a spare store (port 5184) with that crown and curtain: Try On says 6 spring chains, 18 joints;
    Curves per spring chain moved to One chain: 1 chain, 3 joints; Undo: 3 again, 6 chains. From behind, the hem swings
    unevenly. The camera turned during the shots, so whether each clump swings on its own was not judged by eye; the
    weights tests cover it.
- **Not done:**
  - ~~Locks made from a generated hair's chains are still one chain each, so run 1's broad slabs still move as one
    (B17).~~ Done in B17: they are strands now, each on its own chain.
  - The all-or-nothing rule at the bone budget (1024 joints) has no test: no test hair comes near the budget.
  - A clumped lock with pointed tips pins its clumps together at the tip.
  - Clumps are runs of neighbouring curves only: no picking which curves go together.

**B1 (2026-12-04): keeping drawn curves outside the body.** **Keep curves outside the body** (the figure button beside
Show walls under Draw on, and Settings; on by default): where the way between two drawn points cuts through the body,
points are put between on the body's surface on the side the view looks from, so a lock drawn from beside the ear to
the chest goes over the shoulder, not through it (`src/core/body.js`, adapted from V1's collideBetween; the stage's
`bodyHits` and `bodyFacing`).
- **The gap, measured first:** drawn points are outside already (a click or a stroke lands on the head or the body,
  lifted off it, or on the plane facing the view where the ray misses everything). The ways between them were not. On
  Spec, a click beside the ear then one on the chest made a curve inside the shoulder for nearly half the span (from
  0.53 to 0.99 along it); ways down
  the back stayed outside, because Spec's head sticks out farther back than its shoulders.
- **The body asked:** a posed copy of the character on the stage, made once per pose, with the skinning baked in, so
  rays see the arms where the stage shows them (relaxed; the head field's copies are in the bind pose). It matched the
  live body to 0 mm at 28 points across it, and again at 39 after Try on stopped (the bones are brought up to date
  before the copy is made: three.js skins with the last frame's bone matrices); a ray takes about 0.7 ms. The whole body counts in the Bust look too, as
  V1's collision meshes count while hidden. See-through parts (lashes, eye highlights) are left out; Spec's skin is
  cut-out and kept.
- **A click** going on from the curve being drawn gets points between first, where the way to it goes in. **A stroke**
  is kept out as drawn, then fitted with anchors, then the curve the document draws through them is checked too, as it
  samples it, and a point is put where it swings in (on a sphere the curve went 1.9 mm in where every straight way
  stayed out). A stroke along the body's outline flips between its front and its side: a point that is inside the body
  (the way to it crosses the surface an odd number of times) is moved forward along the view onto the surface, so it
  stays where it was drawn on screen; one the way to which still goes in where nothing can be put between is left out
  (never the last).
- **Checked:**
  - 7 unit tests on a sphere seen from the front: points on the side seen until no span goes in; the document's curve
    through them outside too (100.9 mm at the lowest on a 100 mm sphere; 29 mm from the centre without); a curve that
    swings in where no straight way does (98.1 → 100.35 mm); a line that stays outside unchanged; a body that always
    says "inside" still ending; a point inside moved forward along the view onto the surface, the last one too; a point
    the way to which can't be kept out left out, never the last. 188 tests in all.
  - In the browser on a spare store (port 5184), on Spec in the Clay look: from the front, a click beside the head then
    one on the front of the shoulder: 4 anchors, no span and none of the curve's 48 segments inside, one undo step;
    with the button off, 2 anchors and the curve going in and out. A freehand stroke the same way: 15 anchors, nothing
    inside (first it wasn't: anchors fitted on the stroke's jumps landed inside, so the stroke is now kept out before
    fitting). From the left side, a stroke from the back of the head over the shoulder to the chest: 20 anchors, nothing
    inside; off, the curve goes in and out. In the Bust look, a stroke over the shoulder: nothing inside, though the
    trimmed body isn't shown there. Keeping a stroke out took about 161 ms on letting go.
- **Not done:**
  - Dragging anchors (select or move) doesn't keep them out: the drag offset can push other selected anchors and their
    spans into the body.
  - Only the curve is kept out: a lock's width (walls between curves, a profile lock's tube) can still go in.
  - A clicked point on the 2D plane inside the body stays there (the way to it gets points up to the surface); a
    stroke's is moved forward onto the surface.
  - For clicks only the straight ways are kept out: the curve the document smooths through clicked points isn't
    checked as a stroke's is.
  - Starting a curve from an anchor (a fork) and clicking on an existing anchor go through the same code but weren't
    tried in the browser.
  - ~~A long curtain passes through the shoulders (B3's note; B18).~~ Done in B18.
  - While Try on plays, the copy follows the bones as they stand and the stage shows the last frame drawn, so the two
    can differ by a frame (2 of 57 points in the sway); after it stops they agree.

**B17 (2026-12-04): locks from a generated hair's chains as strands.** **Make locks from its spring chains** (the
Generated hair workspace, As locks) now makes **Strands** by default; **One per chain** makes the locks as before. As
strands, each chain's cards that lie close together make one profile lock along the mean of their centre lines, as wide
as those cards, with its own spring chain (`strandsFromGlb` and `chainsFromGlb(bytes, { strand })` in
`src/core/fromGenerated.js`; ours).
- **The gap, measured first:** every card of the example hair and of run 1's hairs (s42, s7) hangs on exactly one
  chain, and a chain carries 1 to 11 cards, side by side and layered. One lock per chain is as wide as all of them: on
  run 1's s42 the locks' half-width at the root had a median of 26.7 mm and reached the 40 mm limit; on the example,
  18.8 mm and 37.5 mm.
- **Which cards go together:** within a chain, cards whose centre lines (each resampled root to tip) lie within 15 mm of
  one another on average, every card of a strand within that of every other, nearest pairs first. Linking neighbours
  alone (A near B near C) made strands as wide as the chain again, so the cap holds for every pair.
- **Each strand:** its line is the mean of its cards' lines, with 3 to 10 anchors about every 4 cm; its width at the
  root, middle and tip is where most (80 %) of its cards' vertices lie from that line in each third. The root is the
  end farther from the chain's tip: HairDeck's chains start partway down, below the crown where the cards start, so
  "nearer the chain's first joint" picked the tip for every card. The strands start at the crown, which the locks along
  the joints never did (run 1's gap 2). A strand stays in its chain's group (Fringe, Sides or Back), named after it
  (`HairGen chain 0`, `HairGen chain 0.b` …).
- **The bone budget:** each lock gets a chain of up to 7 joints, and the rig fixes whole chains to the head past 1024.
  One lock per card would take 503 joints on the example (132 locks), 486 on s42 and 289 on s7: within the budget, but
  near half of it, with cards layered over one another getting a lock each. The 15 mm cap puts layered cards together,
  and the strands take at most half the budget (512, leaving the rest for drawn locks, crowns and curtains) and no more
  than 128 locks in a group (hair-locks' document limit; the editor's own documents don't check it): past either the
  cap widens by half again until they fit, and past 10 cm it falls back to one lock per chain. The estimate matched
  the rig to the joint.
- **Before and after (root half-width, median and widest):**

  | Hair | One per chain | Strands (15 mm) | Locks | Joints |
  |---|---|---|---|---|
  | Example (`hair-mesh.glb`) | 18.8 mm, 37.5 mm | 6.8 mm, 16 mm | 30 → 94 | 78 → 385 |
  | Run 1, s42 | 26.7 mm, 40 mm | 8.5 mm, 24.3 mm | 24 → 59 | 107 → 342 |
  | Run 1, s7 | 30.6 mm, 40 mm | 14 mm, 25.2 mm | 13 → 38 | 70 → 234 |

  Joints are the rig's count, with the head. The widest strands are single wide cards. Vertices go up four- to
  sixfold (example: 1750 → 11,254).
- **Checked:**
  - 7 unit tests on the example hair: one lock per chain unless asked; 94 strands using each of its 132 cards once,
    each from one chain, narrower, root above the tip, in head-bone space and in its chain's group; the cap held for
    every pair (three lines 10 mm apart: two strands at 15 mm, one at 25, three at 5); rigged with a chain each and the
    joints as estimated, none fixed for the budget; the cap widened for a smaller budget and one per chain at the last;
    a file without texture rows gives one lock per chain; a deleted card left out, and a chain whose cards are all
    deleted making nothing. 195 tests in all.
  - `check-item.mjs` has a strands case: the item passes vrmx-core's checker, its springs and colliders come with it,
    and it follows a taller character.
  - In the browser on a spare store (port 5184), the example hair: 94 locks (38 fringe, 29 sides, 27 back; 384 joints)
    reading as strands where the locks were panels; Try on with 95 chains (and Group 1's lock), 293 moving joints;
    one undo step takes them all back; One per chain still makes 30.
  - Inside the head, against the head's measured surface: the example hair as it opens has its scalp part inside
    Spec's head, so both kinds of locks made from it go in (strands: 341 of 680 anchors more than 2 mm inside, median
    18 mm; one per chain: 82 of 169, median 18 mm). After Fit to head and Fit to scalp, as run 1 did: 7 of 670 anchors,
    up to 28 mm, and ~~from the side the strands cover the head~~. (B20: half of them were on edge, their wide side
    standing out from the head like fins, so they covered it less than they seemed to. They lie flat since B20.)
- **Not done:**
  - Run 1's hairs (s42, s7) were measured by script only; the browser check was on the example hair.
  - Run 1's own project wasn't redone with strands (its locks are the operator's to keep or remake).
  - A strand's line is its cards' own, so along the scalp it lies on the surface and its tube sinks by its radius;
    a few anchors stay inside after fitting (7 of 670 on the example). Keep curves outside the body (B1) is for drawing,
    not for locks made this way.
  - A strand is a round profile lock as wide as its cards: a card is flat, so a strand of one wide card is thicker
    than the card was. A flat lock (ribbon) per card would match better.
  - The 15 mm cap is fixed: no setting for coarser or finer strands.
  - Cards whose rows can't be read (no texture coordinates) give their chain one lock along its joints, as before.

**B19 (2026-12-04): one tip setting for many locks.** Run 2's bob was 43 strands, each a profile lock with its own tip
settings, and selecting several cleared the panel; blunting them would have been 43 edits, and the group's Tips (Point,
Gradual, Open) shaped its wall locks only. Now (`src/core/tips.js`, ours):
- **The group's Tips set its profile locks too.** Open cuts them off; Point and Gradual narrow them to a point (a
  profile lock has no gradual of its own), each keeping its own tip length. The panel says how many it sets. When its
  locks differ from its Tips (some were set on their own, or the document is from before B19, such as run 2's, whose
  groups say Open over pointed locks), it says how many narrow to a point and offers **Apply … to its N profile
  locks**. **Select its locks** selects every curve of the group. A new profile lock in
  a group whose Tips are Open starts open.
- **Several selected curves get their own panel** ("17 curves selected", with how many are profile locks) instead of
  "No lock selected": **Tips** (Point, Open; neither lit when they differ, with "12 of 43 narrow to a point"), **Tip
  length**, and **Tip width**, the radius at the tip as a share of each lock's own radius in the middle, so wide and
  narrow strands keep their sizes (100 % for a blunt cut). "(mixed)" follows a setting's name when the locks differ.
  Also Move to a group and Delete. Each change is one undo step for all of them, and a slider changes them live.
- **An open tip is closed.** A profile lock was open at both ends, so a tip that didn't narrow showed a hole (the hair is
  double-sided). It's now closed with a fan of triangles over its last ring, facing on along the lock, using that
  ring's own vertices, so the skin and texture need nothing new.
- **Written through, not worked out when converting:** the group's choice is copied to its locks when it's made. A
  document saved before keeps its shape, even where a group's Tips and its locks' points differ, and each lock can
  still be set on its own afterwards. One exception: a profile lock saved with an open tip now gets its end closed.
  The shipped sample has none (its two profile locks are pointed).
- **Run 2's bob, in the browser** (a spare store on port 5185): Back's Tips to Open set its 22 strands in one step;
  Sides › Select its locks, Open and Tip width 100 % set its 17 (their tip widths had been 46–84 % of the middle).
  The fringe's four kept their points. From the front and the side the ends now read as a cut bob, not a fringe of
  points. A blunt bob took six actions instead of 43 edits for the points and 43 for the widths. Sides' Apply Point
  put its 17 back to points as one step, undone in one; a typed width ("90") reads as a percentage. Try On ran with
  the blunt ends (43 chains, 139 joints), its outline ending in a cut.
- **Checked:**
  - 6 unit tests (`tests/tips.test.js`): the cap (n − 2 triangles, no new vertices, facing on along the lock, every edge
    of the last ring used twice); reading and setting the tips of several locks, kept in range; a group's Tips written
    through to its own locks only, each keeping its tip length; a new lock in an Open group starting open; a saved
    document whose group Tips differ from its locks converting and rigging as before; the editor's live changes as
    one undo step, and the group's Tips as one. 201 tests in all.
  - `check-item.mjs` has a blunt case: the example's strands with every group Open and every tip at 100 %. The item
    passes vrmx-core's checker, carries every vertex the conversion makes, follows a taller character, and has more
    triangles than the pointed strands (22,524 against 21,950).
- **Not done:**
  - ~~The ends turning in, as run 2's picture does a little: a change of shape along each lock (B5 brushes on locks,
    B13 proportional editing).~~ Both done: the Inflate brush with Ctrl/⌘ (B5), or the ends moved with Proportional
    editing (B13).
  - Flat locks (ribbons) keep their own Tip; the group's Tips and the panel for several curves don't touch them.
  - Other settings across several locks (radius, rotation, profile, curls) aren't in the panel yet.
  - ~~The root end is still open, and starts at full width (B20).~~ Done in B20 for locks that lie flat: Root width,
    and the root closed.
  - Run 2's bob wasn't exported again with blunt ends; `check-item.mjs`'s blunt case covers the export on the example
    hair. The caps were checked by the tests and by eye only as far as Try On's black silhouette shows (B12).

**B20 (2026-12-04): strands that start on the scalp.** Run 2 saw the strands' roots stand out of the crown in square
steps, and the head show between strands at the sides. Measured first, the cause was mostly not the roots: the strands
stood on edge.
- **The fins.** A profile lock's frames are carried along its line from a first one, and V1 starts it from the
  horizontal direction away from the head's vertical axis. On the side of the head that lies across the scalp, so the
  profile's wide side lies along the head. A strand made from a generated hair starts near the crown, where that
  direction lies along the scalp instead, so its wide side stands up like a fin, and is carried that way all the way
  down. One lock per chain starts lower, below the crown, so it never showed. The angle between a strand's wide side and
  the way out from the head's centre, a quarter of the way down (90° lies flat, 0° is on edge), with V1's frames:

  | Hair | Strands | Median | Under 45° | One per chain, median |
  |---|---|---|---|---|
  | Example (`hair-mesh.glb`) | 94 | 47° | 46 | 87° |
  | Run 1, s42 | 59 | 27° | 44 | 89° |
  | Run 1, s7 | 38 | 30° | 21 | 86° |
  | Run 2, s7 (the bob) | 43 | 43° | 23 | 89° |

  Measured on each hair as it opens, before fitting. B17 had checked that the strands cover the head from the side;
  they did, but half of them did it edge-on.
- **Lie flat on the head.** A lock can start its frames facing out from the head's centre instead (the root's
  direction from the centre, made square to the line), so its wide side lies along the head from the crown down: the
  strands of all four hairs then lie at a median of 89–90°, none under 79° (the example's), and 85–88° at least on
  the other three. Where a lock leaves the head nearly straight out (within about 17° of that
  direction) it starts as V1's does. It's a lock's own setting, `face: "head"` in the document; without it a lock keeps
  V1's frames, so a document saved before converts exactly as it did (the shipped sample and run 2's saved document
  give the same vertices, faces, joints and positions as before). Locks made from a generated hair get it, strands and
  one per chain alike; a lock drawn by hand keeps V1's frames. **Lie flat on the head** is a switch in the Profile panel
  for one lock, and in the panel for several (with "k of n" when they differ), one undo step for all of them.
- **Root width**, in the panel for several curves beside Tip width: each lock's width at the root as a share of its
  own width in the middle, so strands can narrow into the scalp where they part at the crown. A single lock's root is
  set as before, with the Profile panel's Radius at the root.
- **The root is closed** on a lock that lies flat, as B19 closed an open tip: a fan of triangles over the first ring,
  facing back along the line, using that ring's own vertices. A lock with V1's frames keeps its open root.
- **The cover's hairline** was left as it was (50° in front, 85° at the sides, 105° behind). Lying flat, the strands
  overlap at the sides and the head no longer shows between them in the left and back views, which was most of run 2's
  gap. For a short hair whose strands still part, Hairline at the sides and Hairline behind reach the cover down past
  the ears: on run 2's bob its lowest point at the sides goes from 75 mm above the head bone at 85° to 36 mm at 110° and
  17 mm at 120° (behind: 65, 32 and 12 mm at 105°, 125° and 140°), and the stage's cover followed (32 mm at 125°).
- **Run 2's bob, in the browser** (the spare store on port 5185, its frames first set back to V1's): Back (generated) ›
  Select every curve › **Lie flat on the head** set its 22 strands in one step named for it; all 43 then lay flat.
  Root width typed as "45" set all 43 to 45 % as one step. One lock's own switch (Profile panel) turned it off as one step
  ("Frames as drawn", its closed root's two triangles gone), undone in one. From the side and behind, the strands form one smooth shell
  over the head with narrowed roots, where they had been a fan of fins. The settings came back after reloading.
- **Checked:**
  - 6 unit tests (`tests/flat.test.js`): a lock from near the crown on a slant is on edge with V1's frames (under 20°
    all the way down) and flat facing out (over 80°), while one rooted on the side lies flat either way; V1's start
    where the lock leaves the head straight out, and V1's frames unchanged without the setting; the setting kept
    through saving and mirroring, any other value refused, a document from before without it; every lock made from
    the example hair flat (all over 70°, strands and one per chain); several locks set flat and their root width, one
    undo step; the closed root (n − 2 triangles, no new vertices, facing back along the line) on a flat lock only.
    207 tests in all.
  - `check-item.mjs`: every case passes. Its strands and blunt cases now lie flat with closed roots: 22,138 triangles
    pointed and 22,708 blunt, against B19's 21,950 and 22,524. Pointed is 188 more (94 roots × 2). Blunt is 184: two
    strands about 15 mm wide, kept that wide to the tip, now pinch on their inner edge where they bend along the head
    near the tip, so a vertex of each welds and two quads become triangles. The roots are all closed; on edge, those
    two didn't pinch.
- **Not done:**
  - Roots starting *on* the cover: a strand still starts where its cards start. Seen from above (run 2's bob, Root
    width 45 %), the narrowed roots meet near the parting, but the strands lie over one another like shingles, so
    their edges still step at the crown.
  - From the front, the strands at the sides are now seen edge-on, so the bob's lower sides look thinner than with
    V1's frames, where they stood across the view. That is how they lie on the head; a fuller look is volume or more
    layers.
  - The tuck behind the ear (run 2's picture) wasn't attempted.
  - Locks drawn by hand keep V1's frames unless switched; flat locks (ribbons) have frames of their own and no switch.
  - Run 2's bob wasn't exported again; `check-item.mjs`'s strands case covers the export on the example hair.

**B12 (2026-12-04): dark hair that still reads.** Run 2's black bob wore as one flat silhouette. Measured first, worn
on Spec and seen from the front through the item's picture (`stage.thumbnail`, the same framing every time), with the
hair's own pixels picked out by a magenta copy of it: their linear luminance ran from 0.0006 (5th percentile) to 0.0009
(95th), against 0.024–0.085 for the brown sample.
- **Why light can't fix it.** MToon multiplies the light into the colour, lit and shaded alike, so a near-black colour
  stays near-black whatever lights it; and the stage's tone mapping darkens the darkest values further: it's three.js's
  neutral one, which maps a grey under 0.08 to 6.25 × its square, so a grey surface at 0.01 renders at 0.0006 (`#1f1f1f`
  comes out at 2–3/255). MToon's matcap and parametric rim are *added* after the light (VRMC_materials_mtoon 1.0, "Rim
  Lighting"), so they show on any colour. Both are in the item, so the game shows what the editor made.
- **A highlight band, as a matcap.** A band of light on the surfaces facing a little upwards as seen; on a head of hair
  that is a ring round its upper part, and it moves with the view as a shine does. Its edges are jagged (the band's
  centre wanders up and down in teeth) and it fades towards the sides. A band baked along each lock instead (the
  texture's V, root to tip) can't make a ring: on run 2's back strands most of one V (10th to 90th percentile) lands
  anywhere from 44° to 90° down the head, and from 28° to 77° at a lower V.
- **A rim light**, MToon's parametric rim along the outline. A first shape (falloff 4, no lift, dimmed half in shade)
  barely showed on the bob (99th percentile 0.03 with the rim alone at 35 %); a falloff of 2, a lift of 0.1 and
  dimming 0.3 in shade outline it. MToon's own defaults (falloff 5, no lift, dimmed fully) are narrower still and
  weren't measured.
- **Set per group, in grey.** Both are multiplied by a rim mask (`rimMultiplyTexture`), laid out as the colour atlas,
  each group's band a grey as light as its colour taken 45 % of the way to white (black shines mid grey, blonde nearly
  white). Grey, not a tint of the colour: the studio's hair colour (EDITS §3.2, vrmx-core's bake) repaints the base and
  shade textures and not the rim mask, so a tint would keep the old hue after a recolour. A group holding a scalp cover
  gets black, so the cover carries neither; the crown, which sits at the same place in the texture (the root), keeps
  both.
- **A hairstyle setting**, `look: { shine, rim }` in the document (0–1 each; 50 % and 50 % to start), in Materials ›
  **Highlight and rim**: a switch and two sliders, each change one undo step. A new hairstyle starts with it on; a
  document saved before has none, and its item is written byte for byte as before (the shipped sample and run 2's
  saved document give the same `model.glb` as at HEAD), until it's switched on. The group's colour is left as picked.
- **What the item gains:** two small PNGs (the rim mask and a 128 × 128 matcap) and five MToon fields
  (`matcapFactor`, `parametricRimColorFactor`, `parametricRimFresnelPowerFactor`, `parametricRimLiftFactor`,
  `rimLightingMixFactor`). VRMX-W keeps MToon as authored and allows embedded PNGs; vrmx-core's merge kept all of it on
  the worn character, re-indexed.
- **Measured** (linear luminance over the hair, 5th / 50th / 95th / 99th percentile):

  | | Run 2's bob | The sample (brown) |
  |---|---|---|
  | Before | 0.0006 / 0.0006 / 0.0009 / 0.0044 | 0.024 / 0.067 / 0.085 / 0.13 |
  | Highlight only (50 %) | 0.0006 / 0.0006 / 0.033 / 0.076 | |
  | Highlight and rim (50 %, 50 %) | 0.0009 / 0.0015 / 0.065 / 0.087 | 0.074 / 0.094 / 0.22 / 0.24 |

  The last row is on WebGPU, with the code as committed (grey mask, the bob's scalp cover left out). WebGL and WebGPU
  (two different MToon implementations in the engine) agreed within 0.001 on every figure of the first variants,
  measured on both (the first rim shape); the last row wasn't measured on WebGL. The bob's median stays dark, as black
  hair should; what changed is the band and the outline, which give it a shape.
- **Light hair** (the sample recoloured, every group one colour; 5th / 50th / 95th percentile, and the share of its
  pixels with a channel at 254–255):

  | Colour | Before | Highlight and rim (50 %, 50 %) | Clipped, before → with |
  |---|---|---|---|
  | `#1f1f1f` | 0.0003 / 0.0006 / 0.0018 | 0.0012 / 0.014 / 0.082 | 0 → 0 |
  | `#404040` | 0.0048 / 0.0091 / 0.014 | 0.012 / 0.047 / 0.14 | 0 → 0.07 % |
  | `#808080` | 0.073 / 0.12 / 0.15 | 0.13 / 0.18 / 0.35 | 0.08 → 0.31 % |
  | the sample's brown | 0.024 / 0.068 / 0.085 | 0.074 / 0.094 / 0.22 | 0.02 → 0.21 % |
  | blonde `#e8d29a` | 0.29 / 0.44 / 0.54 | 0.46 / 0.54 / 0.76 | 0.62 → 1.2 % |
  | pink `#f4b6c8` | 0.25 / 0.37 / 0.46 | 0.40 / 0.47 / 0.66 | 0.76 → 1.2 % |
  | white `#f2f2f2` | 0.41 / 0.60 / 0.75 | 0.60 / 0.73 / 0.90 | 0.76 → 1.3 % |

  Light hair doesn't blow out: at most 1.3 % of it clips, and the band still shows on white. But the look lifts all of
  it, the shaded side too (white's darkest 5 % from 0.41 to 0.60), so its shading reads flatter. All of that is the
  rim, whose lift spreads it over every surface at an angle to the view: with the highlight alone white's darkest 5 %
  stays at 0.41 and no more of it clips (0.76 %); with the rim alone it's 0.60 and 1.3 %. The defaults stay; Rim light
  can be lowered.
- **In the browser** (run 2's project on the spare store, port 5185): Materials › Highlight and rim switched on as one
  step ("Highlight and rim"), undone and redone; a typed "80" read as 80 %. Try On on the stage's dark background
  showed the bob with a jagged band of shine across the crown and a lighter outline against the background, where it
  had been one black shape.
- **Checked:**
  - 8 unit tests (`tests/look.test.js`): the highlight's grey (mid grey for black, lighter for lighter hair); the
    matcap's band (bright where the surface faces half up, dark facing the view or down, nothing outside the sphere);
    the rim mask's layout, a scalp cover's group black while the crown keeps its grey; a document's look kept in range, on in a new one, absent in the sample; saving and
    validating; an item without a look written exactly as before, and one with it carrying both images, the textures
    and the MToon fields; `hairGlb` taking the document's own look; the editor's change live and as one undo step,
    and taking it away. 215 tests in all.
  - `check-item.mjs`: every case passes. Its strands, blunt, covered and curtain cases now have the look (they start
    from a new document) and wear it on the character exactly as written, both images reaching real image data; the
    sample (saved before) wears neither.
- **Not done:**
  - ~~The look while editing (**B21**, new): Mesh mode still draws each group in one flat colour.~~ Done: Mesh mode
    shows the item itself, kept up (B21). Before it: Try On is the matching
    preview, since it wears the item itself, but it builds the item once when started, so it has to be run again
    after a change. A live MToon in Mesh mode needs
    the rig's mesh and texture coordinates rebuilt on each change (`rigDocument`: 38 ms for the sample, 92 ms for
    run 2's bob).
  - ~~Outlines (**B22**, new): the item's MToon has none.~~ Done in B22.
  - ~~A shade colour of its own, and its shadow line: the shade is still 0.68 × the texture (B6).~~ The shade colour is
    B6's (done); the shadow line is **B23** (done). For near-black hair the lit and shaded sides both come out at 2–3/255;
    the highlight and rim are what show its shape (B6 measured why: below).
  - Strand lines in the texture, and clump or nape shading (H2-11).
  - Seen only from the front (the item's picture, and Try On from the front): not from the sides, the back or above.
    The crown keeps the band by the tests and in the front picture; from above wasn't looked at.
  - Run 2's bob wasn't exported again from the browser; `check-item.mjs` covers the export with the look.

**B5 (2026-12-04): brushes on the locks.** The move, smooth and inflate brushes shaped only the generated hair shown as
a guide; once its chains were made into locks, a change of shape across many of them was a drag per anchor (or the
gizmo, which moves them all the same way). Run 2's bob wanted its 43 strand ends turned in a little.
- **The same three brushes, on the anchors** (`src/core/sculpt.js`): in the Locks workspace the Brush tool (B) and the
  brush bar act on the locks; in the Generated hair workspace, on the guide, as before (Select Cards stays there). The
  walls, profile and flat locks on the anchors follow, as when an anchor is dragged, and each stroke is one undo step,
  named for its brush. A stroke starts on a lock; one started off them turns the view, as the guide's brushes do off
  the hair.
  - **Move**: the anchors under the brush when the stroke starts follow the pointer, on a plane facing the view, each
    as far as its weight.
  - **Smooth**: each anchor goes part of the way to the middle of its neighbours along its curves; a curve's ends stay.
    Shift with Inflate smooths too (item-scene-tools' convention).
  - **Inflate**: out from the head's centre, and below the centre out from its upright line, so hanging hair keeps its
    length; Ctrl/⌘ pulls in (Alt, as on the guide, works once the stroke has started: Alt at the press turns the view).
    Pulled in towards the centre itself, run 2's back ends rose by about as much as they went in (11 mm up for 8 mm in,
    middle values), shortening the bob.
- **What it touches:** every lock under the brush, or only the selected ones when some are; never a root (each curve's
  first anchor) while **Hold the roots** is on, its default. The brush lands on the first anchor along the pointer's ray
  (the nearest the camera) of those within its size, so a stroke from behind stays on the back hair.
- **Kept off the head** when Keep curves outside the body is on: no brushed anchor goes nearer the head's surface than
  3 mm, the surface read from the same measured field as the scalp cover, but none is pushed out past where it was when
  the stroke began (run 2's strands lie 2 mm off the scalp, and the field is coarse). Where the field reads the body,
  below the ears, nothing is held: a hem pulled in hard can go into the neck.
- **Measured** (run 2's project on the spare store, port 5185; strokes sent as pointer events from a script, the Move
  stroke with the pointer itself):
  - Inflate with Ctrl/⌘, from behind along the hem, over and back and over again: 13 of the 22 back-strand ends pulled
    in towards the head's axis, by up to 30.5 mm (16.9 mm in the middle), none higher or lower. Every anchor it moved
    (21) was on a back strand, on the back of the head. One undo step, "Inflate Brush"; ⌘Z put them back.
  - Move from the right side, with the pointer: the three anchors under a 20 mm brush went 5.8 mm forward on average
    (17 mm the most), no roots, one step "Move Brush".
  - Smooth across the head from above: 8 anchors, up to 10 mm, none further from the head, no roots ("Smooth Brush").
    Shift with Inflate did the same. Inflate with Hold the roots off moved 4 roots out with the rest.
  - With one back strand selected, the same sweep along the hem moved only that strand's anchors.
  - After Select Cards in Generated hair, switching to Locks sets the Move brush, and B picks it.
- **Checked:** 6 unit tests (`tests/sculpt.test.js`): which anchors a brush may touch (the roots held, the selection
  kept to); where the brush is (on the back hair from behind, where a front anchor lies nearer the ray) and how it
  weighs anchors; each brush's change, Inflate level below the centre; keeping off the head without pushing out an
  anchor that already lay closer, and leaving a point where the surface isn't known; a stroke over four strand ends as
  one undo step. 221 tests in all.
- **Shared code:** item-scene-tools' sculptor (`vrmx-studio/Docs/code_reference/item-scene-tools`, to be brought in
  later) sculpts meshes: welded vertices, a BVH for the pointer, mirror symmetry, masks, and more brushes (draw,
  flatten, pinch, clay, crease). It's tied to its own editor's commands, so none of it fits the anchors here; its
  convention that Shift smooths is taken. When it comes in, it's the natural replacement for the guide's own brushes
  (`viewport/generated.js` `createBrush`, which welds and smooths the same way without the BVH), and its Pinch is worth
  having on the locks: drawing strand ends together into a clump.
- **Not done:**
  - Pinch, and pen pressure.
  - Kept off the head only, at the anchors: not off the neck or shoulders, and not along a lock between its anchors
    (B1's `outsideCurve` runs on drawn strokes, not brushed ones).
  - Mirrored groups follow (their mirror is worked out from them); the brush has no symmetry of its own for groups that
    aren't mirrored, as run 2's are not.
  - Run 2's bob wasn't exported again after brushing, and nothing was judged by eye in Try On.

### B10: Curves along the lock (done 2026-12-04)

- **The gap:** a profile lock's size came from three values (root, middle, tip radius) eased between, so a narrowed
  root took half the lock to widen: set to 40 %, it was still 46 % wide 10 % of the way down, 61 % at 20 % and 79 % at
  30 % (`tubeRadius`). Nothing could pinch or swell between the middle and an end, flatten one end, or twist a lock.
- **What it does:** a tube's `along: { width?, depth?, twist? }` (`core/along.js`), each a graph `[[t, v]…]` from the
  root (t 0) to the tip (t 1). Width and depth are factors on the profile's across and outward sides (0.05–2, 1
  leaves it; both at 0 in the middle of a lock made a vertex with no normal, so they stop at 5 %); twist is degrees added to its rotation (−720–720). Between points the value follows a monotone cubic
  (Fritsch–Carlson), so it never overshoots its points: a graph at or under 1 never widens the lock. They multiply the
  three values and the tip settings, not replace them. A tube without `along` builds exactly as before: the sample's
  and run 2's GLBs hash the same as before the change.
- **The panel:** Along the lock, in a profile lock's panel just above Curls, and on the many-locks panel for several selected
  (B19's), "set on all N locks (shown: the first)". Width, Depth and Twist tabs (a dot on the ones set), a shape menu
  (17 shapes, Even and None among them; "Your own shape" once a point is moved), and a 240 × 110 graph: drag a point (the ends stay at the root
  and tip; Shift snaps to 5 %, 15° for twist), click the line to add a point (up to 16), double-click to take one away.
  Even takes the channel away. A drag is live, its release one undo step (a press without a move adds none); a shape
  pick is one step named for it. The graph being dragged is kept in the panel, so a point dragged to the neutral value
  (which takes the channel out of the document) carries on.
- **Mirroring:** a baked mirror keeps width and depth and turns twist the other way, which builds the same mesh as
  the live mirror (its vertices within 1e-9 m; left the same way round, 11 mm off).
- **Measured** (run 2's project on the spare store, port 5185, Locks workspace): the 22 back strands selected, Pinch
  set all 22 in one step "Width: Pinch", kept through a reload; dragging the middle point with the pointer set all 22
  to `[[0, 1], [0.629, 0.231], [1, 1]]`, "Width along the lock", and undo put Pinch back. Converted, Pinch took the
  back strands from 6400 vertices to 6399. Traced in `check-item`'s case: near a closed tip a thinner ring brings a pair
  of vertices within the weld's 4 % of a step (0.38 mm), and the conversion makes them one, as it does at every closed
  tip; the run's 94 strands came to 11,251 vertices shaped against 11,249 plain.
- **Checked:** 10 unit tests (`tests/along.test.js`): no overshoot; Thin root against the three values; graphs checked
  and a drawn one made valid; neutral graphs build identical rings, and Taper, depth and twist each change only their
  own; one shape on several locks, Even taking it away; saving, mirroring and validation; a live mirror against its
  baked one; a normal at every vertex at the narrowest; the sample has none; live and one undo step in the editor. 231
  tests in all. `check-item.mjs`'s new case, the run's strands with Thin root, Soft depth and Half turn, makes a
  passing item with every vertex of the conversion, every root ring at 35 % of the plain strand's, and 11,085 of its
  11,251 vertices off every plain one.
- **Found on the way:** the guide panel (shown in the Generated hair workspace) hid the many-locks panel whenever
  several locks were selected over a guide; it now gives way to it.
- **Shared code:** item-scene-tools has no graph editor (its modifiers' falloff is one fixed smooth curve), so nothing
  was taken.
- **Not done:** wall locks and flat locks (their size comes from their walls and their own width); saving a drawn
  shape of your own; a graph along the group (each lock's is its own); nothing judged by eye in Try On.

### B6: Root and shade colours per group (done 2026-12-04)

- **The gap:** a group had one colour. The item's root was that colour × 0.8, and its shade MToon's shadeColorFactor
  (0.68, 0.64, 0.72) times the same texture, so dark roots on light hair, or a shade of another hue, couldn't be had.
- **What it does:** a group's `root` and `shade` (`#rrggbb`, both optional, `core/document.js`); `color` stays its tip.
  - The root goes into the colour texture's ramp (`rig.js colorRamp`) in place of the worked-out one.
  - A shade of its own gives the item's material a shade texture of its own (`hair-locks/glb.js shadeAtlas`, laid out
    as the colour texture, shadeColorFactor 1), written after the look's two images so their places stay. The group's
    band is its shade, darkened towards the root as its colour is (by the colour's linear luminance there over at the
    tip), so dark roots stay dark in the shade. Every other group's band is its colour times the old factor in linear
    light, as MToon multiplied it.
  - Without either on any group the item is written exactly as before: the sample's and run 2's GLBs hash the same.
- **Copied where a group's colour was:** a baked mirror, a scalp cover (which sits at the root end of its group's band,
  so it takes the hair's root), and a curtain's group.
- **The panel:** Materials › Root and shade colours (shown on asking, or when a group has either): under each group's
  colour, its Root and Shade, each showing the worked-out colour until one is picked; Reset takes it back. Live, kept
  with Keep colours; a reset is one step ("Root colour from the colour", "Shade from the colour"). Try On and the item
  show them, and Mesh mode since B21 (with Item's look on).
- **The studio's hair colour still reaches it:** vrmx-core's bake repaints the base and the shade texture each
  (`edit/bake.js` `repaint`), and the live view paints a shade texture that isn't the base on its own
  (`edit/three/live.js`).
- **Measured** (run 2's bob as items, rendered by the stage's thumbnail on WebGPU, linear luminance of the hair's pixels,
  look off):
  - With the stage's own light, which comes from the camera, almost nothing is in shade and the shade colour barely
    shows (5th / median / 95th percentile): black with a blue-grey shade `#3a4460` against black alone, 0.0006 / 0.0006 / 0.0015 against 0.0006 /
    0.0006 / 0.0009.
  - With the light from the right (pinned for the measurement), pixels sorted into lit and shaded by a mask made
    with the feature (every group green with a magenta shade): 27,294 lit and 3,947 shaded, about 13 % of the hair seen
    from the front. Median linear luminance, lit and shaded, and lit over shaded:

    | Colour, shade | Lit | Shaded | Lit ÷ shaded |
    |---|---|---|---|
    | `#1f1f1f`, worked out | 0.0006 | 0.0004 | 1.5 |
    | `#1f1f1f`, `#3a4460` | 0.0006 | 0.0165 | 0.04 |
    | `#3a3f4f` (blue-grey), worked out | 0.0119 | 0.0073 | 1.6 |
    | `#3a3f4f`, `#14161e` | 0.0115 | 0.0025 | 4.6 |
    | `#404040`, worked out | 0.0091 | 0.0056 | 1.6 |
    | `#404040`, `#181820` | 0.0091 | 0.0011 | 8.3 |
    | `#808080`, worked out | 0.1144 | 0.0764 | 1.5 |

    Near-black has nothing to shade: both sides render under 1/255, and a shade lighter than it makes the shaded side
    the lighter one (0.0165 against 0.0006 lit). With the colour kept, a darker shade of its own takes the sides from
    1.6 to 1 to 4.6 to 1 (blue-grey) and 8.3 to 1 (dark grey).
  - Control, mid grey (`#808080`) under the same light: a shade on the generated fringe only left the 3,001 shaded and
    18,719 lit pixels well inside the other groups within 1/255 of the plain render (one shaded pixel at 5/255), while
    giving those groups the shade changed all 3,001 shaded ones (up to 77/255): the other groups' bands, multiplied in
    linear light, shade as MToon's factor did.
- **In the browser** (spare store, port 5185, run 2's project): Root and shade colours shows a Root and a Shade under
  each of its 10 groups; a shade picked for Sides (generated) set it live, Keep colours made it a step ("Colour"), its
  Reset took it away as "Shade from the colour" and showed the worked-out `#181719` again; undo put each back.
- **Checked:** 6 unit tests (`tests/colours.test.js`): worked-out and own colours; the shade texture (own shade at the
  tip and darkened to the root as the colour is, other groups as MToon shaded them within a step of the PNG); the
  item as before without them, a shade texture of its own with one and the look's images in their places, the root in
  the rig's ramp; checked, saved, and kept by a baked mirror, a cover and the hairstyle's colours; live and undoable in
  the editor; none in the sample. 237 tests in all. `check-item.mjs`'s new case, the run's strands with dark roots and a
  blue-grey shade, passes and wears a shade texture of its own (factor 1) with the root and shade as chosen, to within
  3/255 (`[26, 20, 16]` at the root, `[58, 68, 96]` at the shade's tip), while the plain strands keep the shared one.
- **Not done:** ~~the shadow line (B23)~~ (done in B23); a root-to-tip blend of more than two colours, streaks or recolouring chosen locks
  (§2.5); ~~root and shade in Mesh mode (B21)~~ (done in B21); `fromGenerated` reads one colour from a generated hair, not its roots.

### B13: Proportional editing of anchors (done 2026-12-04)

- **The gap:** a move (the Select tool's drag, or the Move tool's handles) took only the anchors picked. Turning a
  lock's end in moved its last anchor alone, leaving a kink a span from the tip; bending a lock's lower half was an
  anchor at a time. B19 left the ends turning in to B5 and B13.
- **What it does** (`core/proportional.js`): with Proportional editing on (O, or the switch on the Main tab with the
  Select or Move tool), every other anchor within the reach of the moving ones moves too, as far as its weight: 1 next
  to them, 0 at the reach, by the falloff's shape (Smooth, Linear, Sharp, Round).
  - **Along the locks** (on by default): the distance runs along the curves, joined where curves share an anchor and
    across a wall between two curves (each anchor to the one as far along the other), so a wall lock moves as one and
    the lock beside it stays. Off, it's straight through space, so nearby locks move together.
  - The crown's curves (its parting, crown curves and connector) are never dragged along: the crown is placed with its
    own tool.
  - **Hold the roots** (on by default): each curve's first anchor stays, unless it's one of those moved, and the
    distance doesn't run through it, so a lock's move doesn't reach a hairline or parting it's rooted on, or the other
    locks rooted there.
  - A mirrored group's anchors on its middle plane keep to it, so the seam stays shut. The group's mirror follows, as
    with any move.
  - The anchors dragged along are kept off the head (with Keep curves outside the body), never pushed out past where
    they were at the press, as the brushes' are (`sculpt.js keepOff`). The anchors moved fully go where the move puts
    them, as before.
  - The reach shows as a circle round the pointer once the move starts (not on a click), and goes at the release. One undo step, named for both: "Move anchor and 3 near
    it". The reach starts at 60 mm: hand-drawn anchors lie about 25 mm apart, generated strands about 38 mm, so 30 mm
    reached nothing on run 2's. O is in the Keyboard shortcuts dialog.
- **What it gives that the Move brush doesn't:** the anchors that move fully are exactly the ones picked, by the
  handles' exact amounts or the pointer, and the falloff runs along the lock from them; the brush moves whatever lies
  under it, by its weight, on the plane facing the view.
- **Measured** (run 2's project on the spare store, port 5185, Locks workspace, back view; a back strand near the
  middle, eight anchors about 38 mm apart; the drags were pointer events sent from a script to the stage, the handles'
  moves their change handler called from a script, so neither was a hand on the mouse):
  - The Move tool's handles took its tip 25 mm towards the face. Without the falloff, only the tip moved (0 on the seven
    before it). With it (reach 120 mm, Smooth, along the locks), the last four anchors moved 0.06, 7.2, 18.8 and 25 mm,
    rising to the tip, the root and the anchors near it not at all, and no other lock: "Move anchor and 3 near it".
  - Dragging the tip with Select did the same (0.17, 20.1, 52.9 and 70.4 mm), the circle showing the reach while it
    moved (668 px across at that view) and gone after.
  - Along the locks off, the same drag moved 71 anchors on 24 strands, 23 of them neighbours (their tips up to 68 mm),
    and no root.
  - The fourth anchor pushed 60 mm into the head with the handles: with Keep curves outside the body on, the anchor
    before it stopped 118 mm from about the head's centre (0, 0.09, 0) and the one after at 106 mm; off, they went to 94 and 103 mm. The
    anchor moved fully went in, as any move does.
  - At the 60 mm default, after the ring change (the project then open on the spare store, a ten-anchor lock's tip
    dragged with Select): the anchor before the tip followed 7.1 mm, "Move anchor and 1 near it"; no ring on the press
    or on a click without moving, the ring once it moved, gone at the release; one undo put it back.
- **Checked:** 8 unit tests (`tests/proportional.test.js`): the falloffs; distance along the lock (the lock beside it
  untouched) and straight (it follows); a lock's end turned in rising from 0 at the held root to all of it at the tip;
  a held root neither moving nor passing the move on to a hairline and the locks rooted there, unless the roots are
  free; round a closed curve both ways; a mirrored group's middle anchors kept on the plane, and a move kept off a
  head; a wall lock in the shipped sample moving as one (the wall's other curve following, at the 60 mm default) and
  nothing of its crown moving, even straight through space from the lock anchor nearest it; the undo step's name and
  undo. 245 tests in all.
- **Shared code:** item-scene-tools has no proportional editing; its sculptor's brush falloff (`sculptor.js`) and its
  modifiers' fixed smooth falloff (`modifiers.js`) are for meshes. Nothing taken.
- **Not done:** the reach changed while moving (Blender's scroll wheel); the Move tool's turn and size; the dragged
  anchors highlighted before moving; groups that aren't mirrored get no paired edit (as B5 noted); the anchors moved
  fully aren't kept off the head (as before).

### B21: The item's look while editing (done 2026-12-05)

- **The gap:** Mesh mode drew each group in one flat colour on a standard material. Only Try On showed the item's look
  (its colours, root and shade, highlight and rim), and it builds the item once when started, so it had to be run again
  after every change. B12 and B6 left this open.
- **What it does:** Display › Item's look (on to start, kept between visits). In Mesh mode the item itself is built as
  Try On and the export build it (`hairGlb`, the same body and head box, without the colliders, which don't show), loaded
  with the stage's MToon loader, the one Try On uses (`stage.js loadItem`, shared now), and shown still on the head bone
  in place of the flat colours.
  - **Kept up:** built again 120 ms after a change, gathering the changes in between, one build at a time
    (`core/liveBuild.js`). The last look stays on screen until the next is ready, so a slider dragged shows a look every
    build or so.
  - **The flat meshes** stay for picking and the light (B16), not drawn; their white edges are left out while the look
    shows. The curves still show faint on top.
  - **Off** in Walls mode and while trying on; hidden for the item's picture (A4); dropped with the head when another is
    loaded, and built again for the new one. With nothing to build (no locks yet), Mesh mode draws the flat colours; a
    failed build does too, with the reason under the switch.
  - Marked as overlay, so nothing that looks for the head (drawing on it, keep-out, the head field) finds it.
- **Measured** (run 2's project on the spare store, port 5185, WebGPU unless said; changes made and pictures taken from a
  script, not by hand):
  - Switching to Mesh mode, the look showed 219 ms later: one mesh in the engine's MToon node material.
  - **In place:** every vertex of the look within 0.045 mm of the flat mesh's, and every flat vertex within 0.045 mm of
    the look's (6,400 each way, median 0.008 mm), the mirrored groups (Side Fringe, Sides) included. The same after a
    Try On with Sway, ended: the look is placed against the head bone when it loads, and it still lined up.
  - **The same as Try On:** pictured with the key light pinned, the head textured and the editor's lines hidden, the
    look and Try On's item (with its colliders, at its first frame) matched in every one of 407,512 hair pixels. As a
    control, Try On's hair moved 5 mm down changed 245,156 of them.
  - **Live:** Shine changed, the new look showed 190 ms later (30 changes: median 180 ms, longest 187). Over those 30
    the renderer's geometries, textures and programs stayed as they were (60, 23, 34). Shine dragged (60 changes 16 ms
    apart) showed 5 looks along the way. That drag took 3.0 s with the look and 2.9 s without, against 1.0 s for the same
    60 waits with nothing changed: each change costs Mesh mode about 32 ms of its own redraw, as before, and the look
    about 2 ms more. Which part of the redraw costs most wasn't measured.
  - The look taken away (Materials): the material lost its matcap and rim textures and kept its shade texture. To Walls
    mode: the look went and the flat colours came back; to Mesh mode again: the look came back.
  - A click on the hair with the look showing picked its lock, and the selection's light drew over the look.
  - **On the clay head** (Display › Clay head): the look was dropped with Spec and built again for the clay head
    160 ms later. There it sits up to 1.4 mm (median 0.25 mm) from the flat mesh. The look is the item: `hairGlb` builds
    against Spec's head (`rigDocument`'s `SPEC_HEAD`) whichever head is shown, while the flat mesh is converted against
    the head measured on the stage. So on another head the look shows what the export writes, and the flat preview was
    what differed (as before B21; picking, on the flat meshes, is out by as much).
  - **WebGL** (`?renderer=webgl`): three-vrm's MToon material, the flat meshes hidden, 10 rebuilds with the renderer's
    memory flat.
  - The sample's and run 2's items hash as before (the export is untouched).
- **Checked:** 5 unit tests (`tests/liveLook.test.js`): changes gathered into one build, and one more for changes made
  while it runs; a build in flight dropped once stopped, and what was shown cleared once; a slow load told it's out of
  date; nothing shown with nothing to build or a failed build; the item built without colliders the same as with them
  in its meshes, materials, textures, samplers and images, with the look and without (and differing in its nodes, so the
  colliders were fitted). 250 tests in all.
- **Shared code:** item-scene-tools has no MToon preview or build scheduling. Nothing taken.
- **Not done:** the look while drawing in Walls mode (the walls and profile locks still draw flat); a drag that keeps up
  frame by frame (a build of run 2's bob takes about 60 ms, plus loading); the faint curves on top could fade with the
  look. Outlines are B22 (done), the shadow line B23 (done).
  - Not run in the browser: an empty document (flat colours by the unit test of a build with nothing to show), and the
    item's picture taken while the look shows (hidden by the same flag as Try On's hair, in `stage.thumbnail`).

### B22: Outlines in the item (done 2026-12-05)

- **The gap:** the item's MToon had no outline, while Spec draws one round its face and body (0.8 mm, in world units).
  Hair without one sat on a lined character as a different style. B12 left it open.
- **What MToon's outline does** (measured first, on scratch items with the fields patched in, worn with Try On): the
  hair is pushed out along its normals and drawn from behind, so a line shows wherever the hair turns away from the
  view.
  - **Profile locks and strands** (closed): a line all round each lock, over the face and over the hair behind. On run
    2's bob from the front: round the fringe over the forehead, along the side locks, and between overlapping strands.
  - **Walls, flat locks and the crown** (open sheets): a line only where the sheet curves away from the view: the outer
    silhouette, and an edge seen side-on. A sheet seen flat has no back to show, so nothing along its edges: on the
    sample's fringe (walls), its tips over the forehead got no line at all. That gap is now **B24**.
  - **Where the lines fall, on the sample** with a flat lock added (the Fringe's profile lock made one, standing up
    from the crown), line pixels by what they cover (hair / face and body / background), each view's outline turned
    off and on with nothing else changed: front 1,304 / 781 / 2,427; left 4,406 / 1,775 / 4,041; behind 4,968 / 2,816 /
    3,214; above 2,720 / 134 / 3,660. Painted as maps, every line over the hair is a profile lock's (the side curls, all
    round) or a sheet's edge seen side-on (the side wall's front edge from the left); there are no dark patches where
    layers lie close (Back over the side walls, walls over the crown): no line pixel over the hair has a 7 × 7 block of
    line round it in any view, so the lines are at most a few pixels wide. The flat lock got a line along it seen
    edge-on (from the left) and none along its sides seen flat (front, behind, above; from the front a short one across
    its top end). From the front most of the line is over the
    face and the background, not the hair.
  - No stray line along the scalp cover's edge was seen, from the front or the side.
  - **On WebGPU too:** with Spec's own materials shown (Head look: Textured), Spec carries two outline materials on
    WebGPU as on WebGL, and the item's outline drew from the left and behind (10,808 and 11,353 pixels changed by
    turning it off, on the sample).
- **The colour:** the line is the hair's own lit colour times a tone (MToon's outlineLightingMixFactor 1), so each
  group's line is a darker shade of it, follows the studio's recolour, and darkens in shade with it. A fixed colour (as
  Spec's dark red) would be one colour for every group, and keep its hue after a recolour. MToon adds the rim and the
  highlight into that colour first, so a light tone can lift the line above black hair. Measured over the line's pixels
  on the character (over the hair or the face, not the background), the share darker than what it covers:
  - Run 2's black bob, front: 99.9 % at a tone of 0.1, 88.9 % at 0.25; a fixed near-black 98.9 %, Spec's dark red
    74.6 %. From the left: 93.6 % at 0.1, 86.8 % at 0.25. From behind: 100 % and 99.4 %.
  - The sample's brown, from the left and behind: 98.7–99 % at 0.1, 97.7–98.7 % at 0.25.
  - So the tone starts at 0.1.
- **What it does:** a hairstyle-wide outline in the look (`look.outline`, its width in metres, and `look.outlineTone`),
  written as MToon's outline in world units (`outlineWidthMode` worldCoordinates). A new hairstyle starts with Spec's
  0.8 mm and a tone of 0.1. A look without `outline` (every document saved before) is written as it was, and changing
  its highlight doesn't add one (the outline isn't in the look's defaults). Materials › Highlight, rim and outline:
  Outline on or off, Line width (0.2–3 mm), Line colour (0–50 % of the hair's colour), each one undo step, live in Mesh
  mode through B21.
- **Measured in the app** (run 2's project on the spare store, changes from a script):
  - Outline turned on: Mesh mode's look showed it 186 ms later, the mesh now drawn with MToon's outline material beside
    its own; Try On wore it with its springs.
  - Over 30 width changes the renderer's geometries, textures and programs stayed as they were (59, 23, 34). On WebGL
    (`?renderer=webgl`) three-vrm's outline material, 10 rebuilds with memory flat.
  - Line colour at 30 %: the material's outline colour 0.3.
  - `check-item.mjs`: its new hairstyles (strands, blunt, covered, curtain) now carry the outline, and wear it on the
    character through vrmx-core exactly as written, 0.8 mm (`outlineWorn`, new); the sample wears none. Every other check
    passes.
  - The sample's and run 2's items hash as before. Neither has a look, so the hashes show only that a document without
    one is written as it was; a look without an outline written as before is the unit test's.
- **Checked:** 5 unit tests (`tests/outline.test.js`): the outline only when the look has one, its tone filled in and
  kept in range; MToon's fields in world units; a new hairstyle's item carrying it, the sample's and a pre-B22 look's
  not, and the textures where they were; checked and saved; not added by changing an old look's highlight, and on, wider
  and off as undo steps. 255 tests in all.
- **Not done:** lines along open sheets' edges (B24); a thicker line at the silhouette than between locks (H2-27's
  "silhouette and overlap thickness": MToon's outline is one width, though a width texture could thin it at the tips;
  that width texture is done, 2026-12-05, "The line's thickness" below);
  a line colour per group beyond the hair's own shade. Not looked at: breaks in the line at tips, caps and a profile's
  corners (MToon pushes each vertex along its own normal, so a hard corner can open); Spec's line against the hair's in pixels (the
  same 0.8 mm by construction), and the line in the studio's live recolour (vrmx-core's live view maps outline
  materials to the file's, by name).

### B23: The shadow line (done 2026-12-05)

- **The gap:** the item's MToon wrote no shading shift or toony, so every hairstyle had MToon's own shadow line (shift
  0, toony 0.9), with no way to bring the shade further round or harden its edge. B6 gave the shade its colour, not
  its line.
- **How MToon draws it** (three-vrm's MToon on WebGL and its node material on WebGPU, read, the same in both): a pixel's
  share of the lit colour is linearstep(−(1 − toony), 1 − toony, N·L + shift). A negative shift brings the shade
  further round towards the light (Spec's face has +0.81, so it is almost never shaded; its body −0.05). The edge spans
  2 × (1 − toony) of N·L: 0.2 at 0.9, 0.1 at the body's 0.95; at toony 1 it would divide by nothing. Ambient light adds
  the lit colour on both sides.
- **Measured first** (the sample as items in Mesh mode on WebGL, every group green with a magenta shade of its own,
  the look off; each pixel's share of shade read from its red against the same view with everything lit (shift +2) and
  everything shaded (shift −2); the band is the pixels between a tenth and nine tenths):
  - "Not written" draws exactly as 0 / 0.9 written, on WebGL (the same counts) and WebGPU (no pixel different).
  - Under the sun of the engine's café scenes and its sample game level (45° up and 45° to the character's left, 2.4,
    the stage's own strength; the park's is a little lower and stronger), pinned for the measurement, share of the hair in shade and in the band:

    | Shift / toony | Front | From the left | From behind |
    |---|---|---|---|
    | 0 / 0.9 (MToon's, not written) | 9.8 % / 2.7 % | 19.4 % / 5.6 % | 76.4 % / 9.3 % |
    | −0.05 / 0.95 (Spec's body) | 10.6 % / 1.9 % | 21.3 % / 3.0 % | 79.9 % / 4.7 % |
    | −0.1 / 0.9 | 11.8 % / 4.4 % | 23.1 % / 6.2 % | 82.7 % / 8.4 % |
    | −0.2 / 0.9 | 15.3 % / 7.0 % | 27.5 % / 7.4 % | 87.5 % / 6.2 % |
    | +0.1 / 0.9 | 8.6 % / 1.9 % | 15.8 % / 5.3 % | 70.5 % / 8.7 % |
    | 0 / 0.95 | 9.8 % / 1.5 % | 19.5 % / 2.8 % | 76.6 % / 4.9 % |
    | 0 / 0.8 | 9.7 % / 5.3 % | 19.2 % / 11.2 % | 76.0 % / 17.7 % |
    | 0 / 0.6 | 9.6 % / 13.9 % | 18.8 % / 23.1 % | 75.3 % / 33.0 % |

    Shift moves how much is in shade; toony only how wide the band is.
  - Under the stage's own light (it follows the camera, from up and to the right of it): 7.7 % in shade from the front
    at 0 / 0.9, 9.2 % at −0.1, 10.5 % at −0.2, so the line moves where it can be seen while editing.
  - **So new hairstyles stay without it.** MToon's own line is within 1–3.5 points of Spec's body in shade, its edge
    twice as wide; seen side by side on the sample's brown (from the left and behind), the two are hard to tell apart.
    Writing nothing keeps every item as it was.
- **What it does:** `look.shadeShift` (MToon's shift, −1 to 1) and `look.shadeToony` (0 to 0.98), written as
  shadingShiftFactor and shadingToonyFactor only when the look has either (the other filled in from MToon's own).
  Materials › Toon look (renamed from Highlight, rim and outline) › Shadow line: **Shade reach** (−50 to +50 %, the
  shift turned round, so more reach is more shade) and **Shadow edge** (50–98 %), each one undo step, live in Mesh mode.
  A caption gives Spec's body (+5 %, 95 %) and says near-black hair needs a shade colour of its own to show a line.
- **Measured in the app** (the spare store, the sample with the look on, changes from a script):
  - Shade reach dragged to +20 % on WebGL (the outline on): the look's material had shift −0.2 183 ms after the drag
    began (four steps 30 ms apart, then let go), and 11,182 pixels changed from the left under the stage's own light.
  - On WebGPU (the outline off, set from a script): 11,214 pixels changed from the left at −0.2, under the stage's light.
  - Shadow edge to 95 %: its own step; two undos took the look back to no shadow line.
  - Typed into Shade reach's box: −20 gave a shift of +0.2 (shown −20 %), 20 and "+5 %" −0.2 and −0.05, 80 stopped at
    +50 %; each its own step. The slider fills from its middle, as the other signed ones do.
  - `check-item.mjs`: the coloured strands (dark roots, a blue-grey shade) now set a shadow line of their own, and wear
    it on the character through vrmx-core exactly as written (−0.2, 0.95; `shadowWorn`, new); the sample and the other
    new hairstyles wear none. Every other check passes.
  - The sample's and run 2's items hash as before (neither has a look).
- **Checked:** 5 unit tests (`tests/shadow.test.js`): in the look only when set, the other value filled in, both kept
  in range (0 a real shift, toony stopped at 0.98); MToon's fields written only then; not in a new hairstyle, and in
  one that sets it beside the outline with the textures where they were; checked and saved with a negative shift; not
  added by changing the highlight, and set and reset as undo steps. 260 tests in all.
- **Not done:** a preview light that stays put (B25, since done); MToon's shading shift texture (a shade that reaches further at
  the roots or under the top layers, from a texture); a shadow line per group.

### B24: Edge lines (done 2026-12-05)

- **The gap:** MToon's outline is the hair pushed out along its normals and drawn from behind (B22). A wall, a flat lock
  or the crown is one open sheet, with no back to show, so seen flat its edges got no line: the sample's fringe tips
  over the forehead had none.
- **How:** a hem along each free edge, added to the item's mesh after its own vertices and triangles (`src/core/hem.js`,
  called from rig.js's mesh stage). Round each edge vertex a ring of three vertices 0.01 mm out, square to the edge, their
  normals pointing out from it; neighbouring rings joined by two triangles a side, wound outwards. The bead is too thin
  to see, but closed, so the outline draws round it a line as wide as anywhere else. Each ring vertex copies its edge
  vertex's texture coordinates and skin, so it is coloured as the edge is, moves with it, and needs no second material.
- **Which edges:** an open edge (used by one face) except
  - a root: both ends at texture v 0 (each lock's root row, and the crown's and a scalp cover's rims, which are all
    root), on the head or under the hair;
  - a seam: another open edge within 0.5 mm, two sheets meeting unwelded;
  - a slit or small hole: a run of what's left whose two ends meet again within 1 mm, shorter than 40 mm in all.
    Before this rule a 20 mm run on the sample's back, where two walls part along a seam and meet again (ends 0.4 mm
    apart), drew a stray tick there; it and four like it are now left out. A first rule for closed loops only missed it.
- **Measured first** (a prototype in the page on the sample, WebGL, the outline at 0.8 mm, every open edge hemmed, before
  any were left out): the bead's radius against the pixels it changed with the outline hidden, from the front: 0.1 mm
  3,694, 0.03 mm 1,475, 0.01 mm 574, against about 11,000 of new line. Hence 0.01 mm.
- **Measured** (the sample as items in Mesh mode, the outline 0.8 mm, tone 10 %, Spec's textured head; pixels changed by
  turning Edge lines on):

  | | Front | Behind | From the left | Above |
  |---|---|---|---|---|
  | WebGL, outline on | 9,257 | 8,046 | 8,239 | 2,158 |
  | WebGL, outline hidden (the bead alone) | 185 | 271 | 286 | |
  | WebGPU, outline on | 9,285 | 8,067 | | |

  Seen side by side: the fringe's tips and sides lined from the front, the back walls' edges from behind, the side walls
  from above; no stray line on any of the four. On WebGPU from the front, at a line of 0.2 mm 3,651 pixels changed and
  at 3 mm 26,636, its corners clean.
  - A flat lock added to the sample (8 mm wide, in front of the right of the forehead, its own group): 24 of its 25 open
    edges hemmed, the root edge left out; from the front on WebGPU its sides and tip lined, 10,696 pixels changed with
    the fringe's.
  - Try On (Still, from the front): the worn hair has its outline on both backends (MToon plus its outline material),
    1,671 vertices without Edge lines and 2,415 with; 9,284 pixels changed on WebGL, 9,307 on WebGPU.
  - With Sway on WebGPU, 733 of the 744 hem vertices paired with their edge vertices by rest position: the widest gap
    between a pair, read twelve times over three seconds with three's own skinning, stayed 0.0101 mm while an edge
    swung 23 mm. The other 11 lie nearer some other vertex than their own, so weren't paired.
- **What it adds:** the sample 233 edges, 744 vertices and 1,398 triangles on its 1,671 and 2,761 (about 6 ms more to
  rig, 21 ms in all, M5 Max); check-item's curtain 82 edges, 249 vertices and 492 triangles on 2,136 triangles. Run 2's
  locks are all closed (profile locks and strands), so it has nothing to hem: its open edges are all roots.
- **What it does:** `look.edgeLines: true`, kept only with the outline on (alone it would add triangles and show
  nothing). Materials › Toon look › Outline › **Edge lines**, a switch, one undo step, live in Mesh mode. Off in a new
  hairstyle: it adds triangles, and only the sample and the curtain have been looked at for stray lines. Without it
  (or with the outline off) the item is written byte for byte as before; the stats keep counting the hair's own
  vertices and triangles, with what the hem adds in `stats.hem`.
- **Checked:**
  - `check-item.mjs`: the sample with the outline and edge lines, and the curtain with edge lines, pass vrmx-core's item
    checker with no warning the plain items lack, are worn on Spec and the taller body like the rest, and carry as many
    vertices as rig.js adds, in the item and on the character after vrmx-core's merge (sample 1,671 → 2,415, curtain
    1,152 → 1,401; `edgesInItem`, `edgesWorn`, `edgesNoNewWarnings`, `edgesOnlyWhenAsked`, new). Every other check passes.
  - 8 unit tests (`tests/edges.test.js`): a sheet's open edges and its root left out; a seam; a small hole and the slit
    in the sample's back; the bead closed, as thin as its radius, every triangle facing out; the item's own mesh
    unchanged with the hem after it, each ring vertex on its edge vertex's skin and texture; a flat lock's sides and tip
    hemmed, not its root, and two profile locks' item byte for byte the same with edge lines on (nothing to hem); in the
    item only when asked with the outline on, byte for byte as before otherwise; checked, saved and set as undo steps.
    268 tests in all.
  - The sample's and run 2's items hash as before (neither has a look).
- **Not done:** the crown's and a scalp cover's edges (all root, so never lined; the crown's front rim over the forehead
  is the one a viewer might miss); a thicker line at the silhouette than between locks; Edge lines on by default, until
  more hairstyles have been looked at; the seam test compares every open edge with every other in a group (about 6 ms
  on the sample's 571), untimed on a large hairstyle of many walls.

### B25: A preview light that stays put (done 2026-12-05)

- **The gap:** the stage's key light follows the camera (up and to the right of the view), so whatever is looked at is
  lit. From behind, the hair was lit where a scene's sun would leave it in shade, and the shadow line (B23) could be
  judged only under a light no scene has.
- **How:** Display › Light: **Follows the view** (as the stage always lit, and still the default) or **Stays put**,
  with **Turn** (round the character from in front, towards its left; ±180°) and **Height** (0–90° up from level), and
  **Scene sun**, which puts both back. The light is held in world space, not the head's: a scene's sun doesn't sway
  with the hair, so in Try On it stays put through Sway too. Scene sun is the sun of the engine's café scenes, its
  sample game level and both its scene templates: their DirectionalLight's quaternion turns +Z to (0.5, 0.707, 0.5),
  45° up and 45° to the character's left, at 2.4, the stage's own strength. The park's (47° up, 36° round, 2.6) and
  After Hours' moon are close but not offered. The setting is kept on this machine (`vrmxa-hair-editor:preview-light`),
  like the head's look, never in the hairstyle or its item; `?light=view|sun|turn,height` sets it for one visit without
  saving it. framing.js's `fixedLightDirection` and `previewLightOf`, the stage's `setPreviewLight`.
- **The closet picture** (the item's thumbnail at export, A4) is now lit from its own front camera whatever the view's
  light. Before, it took the light from wherever the view last pointed it. Measured: the picture is pixel for pixel
  the same with the light held behind the head, viewed from behind, or following a side view.
- **Measured in the app** (the spare store, the sample in Mesh mode with B23's green-and-magenta classifier, the light
  set from the panel, not a script):
  - Stays put at Scene sun, share of the hair in shade at shift 0 / −0.1 / −0.2: from the front 9.7 / 11.8 / 15.2 %, from
    the left 19.4 / 23.2 / 27.5 %, from behind 76.4 / 82.7 / 87.5 %. That is B23's table, taken with the light pinned by
    a script, to within 0.1 point, so the direction is right, its left included. On WebGPU, at 0: 9.8 / 19.3 / 76.4 %.
  - Follows the view: from the front 7.7 / 9.2 / 10.5 %, as B23 measured under the stage's light; the light that follows
    is as it was.
  - Held, the light's direction stayed (0.5, 0.707, 0.5) from the front, behind, the left and above, and through Try On
    with Sway while the view turned; following, it turned with the view.
  - Turn typed as 180: the light behind, 79.7 % of the hair in shade from the front and 7.2 % from behind.
  - The setting came back after a reload and a change of renderer. Link visits set it for that visit only, nothing
    stored changed: `?light=180,30` held the light at (0, 0.5, −0.866), `?light=sun` at (0.5, 0.707, 0.5), and
    `?light=view`, over a stored held light, made it follow the view again.
  - Walls mode, and Mesh mode in flat colours, from behind under Scene sun: the walls, curves, anchors and flat locks
    stay bright and readable (both are drawn nearly unshaded); only the item's look shows the shade.
  - The sample's and run 2's items hash as before; every item check passes.
- **Checked:** 5 unit tests (`tests/previewLight.test.js`): the default is the café's sun to 2 places and unit length,
  on Spec's left; the café's, the game level's and the templates' suns as written in the engine's scenes; turned to the
  front, either side, behind and overhead; the stored setting kept in range and following the view unless told; the
  light that follows unchanged, and no light in a new hairstyle's look. 273 tests in all.
- **Not done:** cast shadows (the hair's on the face and neck; the stage's light casts none, as before); a scene's
  ambient and sky (the park's differ from the stage's); a strength of its own; a choice of the engine's other scenes;
  dragging the light round in the view.

### B2: Carrying a curve on from its tip (done 2026-12-05)

- **The gap:** drawing from an existing anchor always started a new curve there (a fork), so a lock drawn too short
  could only be lengthened by moving its anchors or drawing a second lock from its tip.
- **How:** in the Draw tool, a click or a stroke that starts on a curve's tip (its last anchor) adds to that curve
  (`curveEndingAt` in document.js; the editor's drawPoint and addStroke). Clicks go on until Enter, Esc or a double
  click, one undo step named "Extend Curve N"; a stroke is one step by itself. Its wall, flat lock or profile lock goes
  on with it: no second flat lock is made, even when drawing flat locks. Shift at the press forks from the tip as before.
  Not a tip, so still a fork: a root, a middle anchor, an anchor where two curves end, a closed curve's, and any anchor
  of a crown, a lock run into one included (the draw tool roots locks on the crown's green anchors).
- **What stays put on a longer curve:** a guide's crossings (stored as shares of the curve's length) are moved back to
  where they crossed, and a profile lock's painted twist is spread over the longer lock by length, the new part
  unpainted. Shapes along the lock (along graphs, curl, wave, tip length) stretch with it, as when a lock is made
  longer by moving its anchors.
- **While carrying on:** the lock stays listed in the outliner (a new curve shows only once drawn), the ghost line runs
  from its tip, and Delete or ⌫ takes back the last anchor added, never below the lock's own (without this guard, Delete
  would take the whole selected lock). Finishing with nothing added makes no undo step.
- **Measured in the app** (the spare store, the sample, pointer events on the viewport):
  - Clicks from the Fringe's Curve 1 tip: 6 → 8 anchors, no new curve, "Extend Curve 1"; a drag from the new tip:
    8 → 10; Shift + click and Shift + drag from it: a new curve rooted on the tip each time, the old one unchanged, the
    view not panned.
  - From Curve 2's tip, seen from the front, Curve 3's middle anchor lay nearer under the pointer and was picked: a fork
    from that anchor, as before. Which anchor a click takes is unchanged; only a tip carries on.
  - Delete three times after two clicks: the two anchors back, the lock untouched, the anchor count as before; Esc then
    made no step. The outliner's Fringe count stayed 9 throughout. The ghost line was drawn from the tip.
  - Curve 1 runs a wall with Curve 2: carried on, the wall converts and shows in Mesh mode, a longer strand on that side.
  - The sample's and run 2's items hash as before; every item check passes.
- **Checked:** 11 unit tests (`tests/extend.test.js`): which anchors carry on (a tip; not a root, a shared tip, a closed
  curve, a crown curve, or a crown anchor a lock runs into); clicks as one undo step and nothing without clicks; a
  stroke; Shift and a root fork as before; a guide crossing kept within 0.5 mm; a flat lock and a profile lock carried
  on with no second one, both still valid and exporting, the flat lock's new anchors as wide as its old tip (no pinch:
  its taper is worked out at the new end) and the profile lock lying on the head (B20); a wall's curve in the sample
  carried on, which validates, converts, exports and saves; one of run 2's strands carried on and exported (where its
  file is, `work/challenge-2/run2-doc.json`, git-ignored); Delete taking back added anchors only, and the lock listed
  while it grows; painted twist kept where it was painted. 284 tests in all.
- **Other stored shares:** a zip's trunk and a wall cut keep no share of a curve's length, so neither needs moving.
- **Not done:** carrying a curve on from its root (backwards, a new root); a tip shared by two curves can't be carried on
  (which one?); a mirrored group's copy isn't drawn on (as before: the source is).

### B8: Spring settings, Shake and Turn head (done 2026-12-05)

- **The gap:** Try On swung the hair with fixed spring settings (stiffness 0.6, no gravity, drag 0.4, the hair-locks
  rig's), and the only ways to move the head were the four motions. Whether a lock was too loose or too stiff couldn't
  be tried, and the item always carried those settings.
- **How:** **Materials › Springs**: **Stiffness** (0.1–2), **Gravity** (0–1) and **Drag** (0.05–1), each one undo step
  on release, and **Defaults**, which takes them out. They are the hairstyle's (`springs` in the document, only the
  keys set; `src/core/springs.js`), and rigDocument writes them into every spring joint of the item, so the game swings
  the hair as Try On does. A hairstyle without them, or with the defaults written out, exports byte for byte as before;
  once one is moved, the item changes. In Try On they change the swinging springs as the slider moves (an undo or an
  opened file too), with no new rig. The Try On bar adds **Shake** (the head shaken once side to side, 1.6 s, dying
  away), **Turn head** (while on, a drag in the view turns the head, 0.6 of it in the head and 0.4 in the neck; let go
  and it eases back; Alt + drag still orbits, a right drag still pans) and **Springs**, which opens the panel. Both
  turn the head on top of the motion, and Stop puts the head back. The turn is undone before each frame's motion
  unless the motion wrote the bone since: Idle's clip moves the arms but not the head or neck, and a turn simply
  multiplied on each frame wound them round (−3 to +3 rad within a second, and stuck at −1.9 when let go).
- **Drag, not damping:** VRM's dragForce is air holding each joint back, not a damper on the swing. Measured below, more
  drag makes the hair trail further behind a moving head, and kills the bounce after a quick move. The slider was
  first called Damping, "higher swings less"; the measurements turned that over, so it is named and described as what
  it does.
- **Measured in the app** (the spare store, the sample, Try On on Spec, the ten profile locks' tips in the head's own
  space, so only the springs' movement counts):
  - The live settings equal those of a fresh Try On from the saved document, all 34 joints of the 15 chains; each
    joint's hit radius and gravity direction are left as they were.
  - The Stiffness slider dragged by the pointer: the document and all 34 joints at 1.55, one undo step "Spring
    stiffness"; undone in Try On, the swinging springs went back to 0.6, and redone, to 1.55. Defaults took the setting
    out ("Default springs") and the springs went back to the defaults. The bar's Springs button opened Materials with
    the panel in view; Shake, clicked, turned the head up to 0.24 rad.
  - How far the tips moved from their average place over 2.5 s of Sway, 1.2 s after the springs were reset (a longer
    window gave 40 mm for 44 at the defaults: the figures carry some of the start, the order doesn't change):
    - drag 0.4: up to 79 / 44 / 25 mm at stiffness 0.2 / 0.6 / 2;
    - stiffness 0.6: up to 20 / 44 / 73 mm at drag 0.05 / 0.4 / 1, the hair trailing further as drag rises.
  - Shake at Still, stiffness 0.6: at drag 0.05 the tips swung up to 112 mm from rest and were still up to 4.1 mm from
    it in the 1.2 s after; at drag 1, up to 51 mm, then 1.2 mm.
  - Still, gravity 1 against 0: the tips settled 23.5 mm from where they were on average, up to 51 mm, about 8 mm of it
    down on average; at gravity 0 they stayed within 0.02 mm.
  - Turn head held at 0.5 rad: at Still and under Idle the head stayed at 0.3 and the neck at 0.2 every frame, and
    both were back at rest 1.3 s after letting go; under Sway the turn rode on the sway. On the clay head, at Still, the
    head bone at 0.5. Dance's clip isn't in this build, so Dance wasn't tried.
  - Turn head by pointer: a 150-pixel drag turned the head 0.36 rad, the locks and the selection untouched; let go, it
    was back at rest within 1.5 s, let go over the menu bar too (a real drag). Alt + drag turned the view and a right
    drag panned it, the head left alone.
  - Stop after a Shake and a held turn, at Still, Idle and Sway on Spec and at Sway on the clay head: the head bone's
    world matrix and the head's and neck's turns were exactly as before Try On.
  - The sample's and run 2's items hash as before; every item check passes, a new one (`springsWorn`) reading the
    settings back from the worn character after vrmx-core's merge.
- **Checked:** 5 unit tests (`tests/springs.test.js`): the settings kept in range, defaults for the rest; not in a new
  hairstyle, and an item without them, with the defaults written out or with `{}` byte for byte as before; every moving
  joint carrying them, hit radius, gravity direction and node unchanged, an explicit setting winning; validated and
  saved; set, undone and taken out as undo steps. 289 tests in all.
- **Not done:** settings per group or per lock (a fringe stiffer than the back); moving the head, rather than turning
  it; a gravity direction other than down; wind.

### B9: Split tips (done 2026-12-05)

- **The gap:** a lock always ended in one tip. Anime hair often divides near its end into two or three points (a split
  fringe lock, a forked side lock); the only way was to draw each point as a lock of its own and line them up.
- **How:** a flat lock's panel has **Split tip** (Off, 2–6 points), and once split, **Split depth** (5–60 % of the
  lock's length, 20 % to start) and **Spread** (0–100 %, 20 % to start: how far the points fan out; at 0 they stay
  within the lock's width, at 100 % the outer tips lie twice as far out). Each point narrows in a straight line to its
  own tip, so V-shaped notches open between them; the points take the place of the lock's Tip setting, which is hidden
  while split. Stored as `split: { n, len, spread }` on the flat lock (`splitOf`, `splitAcross` and the mesh in
  ribbon.js), only when set: a flat lock without it, or with fewer than two points, exports byte for byte as before
  (five flat-lock documents, plain, a branch, a mirrored group, with volume and with Edge lines, hashed before and
  after). Curves and a wall makes curves of the unsplit lock, with its own pointed tip.
- **The mesh:** one strip down to the loop where the lock splits (a loop is put there and kept whatever its spacing,
  as a welded trunk's is: at the default step a split under 3.3 mm lost it to the tip and came out as one off-centre
  point), fanned out at that loop to the points (a split under a fiftieth of a step fans straight to the tips), then a pair of edge vertices per point on every loop, twice as many loops as the step gives, so the points
  have a shape. Each point's right edge starts on the next one's left, and the welds join them. Built first as n
  strips side by side all the way down, a three-point lock cost 81 triangles against an unsplit lock's 23; one strip
  above the split brings it to 47, all of it in the points.
- **Edge lines (B24):** a notch's two sides start closer together than B24's 0.5 mm seam rule, and a narrow point on a
  short split can be shorter than its slit rule, so with six long points (60 %, spread 100 %) those rules dropped 24 of
  156 edges. The rig marks a split lock's points (`split` on their vertices), and the hem keeps every edge between
  marked vertices whatever its neighbours; everything else is judged as before.
- **Measured in the app** (the spare store, a flat lock added down the sample's left side):
  - From the panel: Split tip › 3, three points with notches between in Walls mode, one undo step "Split tip: 3
    points"; the Tip slider hidden, Split depth and Spread shown with a caption. Split tip › 2, then 2 clicked again: no
    second step and the split kept. Split depth and Spread dragged by the pointer: 0.43 and 0.78, one step each ("Split
    depth", "Split spread"), undone and redone in order. Off: the split gone ("No split tip") and Tip back.
  - Mesh mode, the item's look, with an outline and Edge lines: three points with dark lines along them (seen at the
    view's size). Six points at 40 %, spread 60 % (set by script): six points fanned out. That every notch edge gets a
    hem is measured in the unit tests (six points at 60 %, spread 100 %: 156 hem edges, where B24's rules alone keep 132).
  - Try On: the six-point lock worn on Spec, 16 chains and 35 joints; the same lock unsplit, 16 and 35.
  - A mirrored group: the copy on the other side split as well. Curves and a wall: the lock became curves and a wall.
  - The sample's and run 2's items hash as before; every item check passes, three new ones putting a split lock's
    item through vrmx-core's checker and merge (1,720 vertices against 1,696 unsplit, no new warnings, as many springs).
- **Checked:** 10 unit tests (`tests/split.test.js`): in range, and none under two points; the points tiling the width
  above the split, a point each at the tip, fanned out by the spread; one strip above the split and a pair per point
  from it; sound for 2–6 points, short and long splits and a short lock (no edge in three faces, no degenerate face,
  as many tips as points); the cost; an unsplit lock byte for byte as before, a split one rigged with every vertex
  weighted and its texture across 0–1; Edge lines keeping every edge of the points, narrow and many included; a
  mirrored group, a baked mirror and volume; Curves and a wall; checked and saved; set, changed and taken away as undo
  steps, the document saving as before once taken away; a short split keeping its loop and its points, and the fan
  straight to the tips when the split is shorter than any loop. 300 tests in all.
- **Narrow points close up:** the welds join vertices nearer than 4 % of the loop step (0.38 mm at the default), so a
  point narrower than that becomes a line there. On a 4 mm lock with six points (0.67 mm each) the last 43 % of each
  point closes; with points 1.3 mm wide (4 mm and three points, or 8 mm and six) only the last 14 %, near the tip where
  they are that narrow anyway.
- **Not done:** split tips on profile locks and walled locks; points of different lengths, or a point that curls away;
  a split part way down the lock rather than at its tip.

### B14: The Preset Library's elements and your own presets (done 2026-12-05)

- **The gap:** the Preset Library offered four whole hairstyles and nothing else: no single elements, no pictures, and
  no way to keep a fringe or a lock you had tuned for the next hairstyle.
- **Elements** (core/element.js): an element is a hairstyle document holding only the groups it came from and what
  belongs to them: their curves (all, or the ones picked), the walls between those curves, the profile and flat locks
  on them, the guides wholly on them, and the anchors they use (a flat lock's width anchors and a branch's two root
  anchors included). So it is checked, saved and pictured as any hairstyle is. Anchors shared with curves left behind
  (the sample fringe's roots on the crown's lower connector) are copied, so an element stands alone. Crowns and scalp
  covers can't be elements: a second crown would lie on the first, and a cover's field is the head it was measured on.
- **Adding one** gives everything fresh ids (as Make mirror does), so an element can go in any number of times; a group
  whose name is taken becomes "Fringe 2". It lands where it was made, in head-bone space, and an element made on
  another head is refused. Its groups take the hairstyle's colours when it has hair already (as a curtain or a cover
  does): the colours of the hairstyle's first group with hair in it, so a fringe added to a black bob is black, and
  your own Back added back to the sample comes out in the sample Fringe's colour; into an empty hairstyle they keep
  their own. The hairstyle's look
  and springs stay its own. One undo step ("Add Bun"), what was added selected; if it can't go in (another head, past a
  limit) nothing changes and no step is added. The hairstyle's other locks convert exactly as before.
- **Seven built-in elements** (core/presets.js), all ours: lifted out of the sample hair, which generate.js made on
  Spec, or drawn there in numbers. Fringe (its four clumps, each a walled lock), Side locks (the mirrored pair), Back, Ringlet and Upturned
  strand (the sample's two profile locks, each alone and not mirrored), Flat lock (the sample's longest back curve as a
  flat lock) and Bun (one round lock, 11 mm in radius at the root, coiled two and a quarter turns high on the back of
  the head, standing off it towards the centre). Alone they cost 260, 344, 456, 688, 51, 67 and 584 triangles.
- **Pictures:** the stage's item picture (A4) taken from the front, the back or the side (the stage's thumbnail gained
  `from`; the front, which the exported item's picture uses, is unchanged). The built-in ones are drawn the first time
  the library opens in a visit, behind the dialog, and kept for the visit; the sample's goes beside it. A picture of
  nothing (no box) now fails and is left out. Pictures are taken one at a time (the viewport queues them): each sets
  the camera and what is shown aside and puts them back, so one begun during another would put back the first one's
  changes.
  A picture shows the hair alone on a clear background, without the head (seen at full size).
- **Your own** (Save Your Own): the selected locks (curves, or a wall's two curves) or the selected group as an
  element, or the whole hairstyle with its look and springs, under a name, with a picture from the front, back or
  side. Kept in this browser in a database of their own (presetStore.js), apart from the project's, which holds
  exactly the project's files and is cleared by New Project. Each keeps the licence records of the project it was
  saved from, and using it adds them to the project open then, so hair traced from a generated hair keeps its records
  wherever it goes (§3). Delete asks first. Save Selection as Element says what it would keep, or why not.
- **Measured in the app** (the spare store, the sample open): the seven pictures drawn on first opening; Bun added as
  one step "Add Bun", in the sample's fringe colour, selected, sitting high on the back of the head seen from behind;
  Undo took it away. The Back group saved as "My back" (picture from the back) and the whole hairstyle as "Sample
  copy", each listed with its picture; with the crown selected, Save Selection as Element was disabled with the reason
  as its tooltip. After a reload both were still there; My back added as "Back 2" ("Add My back"), Sample copy opened
  as a new hairstyle ("Open Sample copy"); both deleted.
  - Saving a hairstyle straight after opening the library, while its pictures were drawing, then closing: the camera
    and the drawing lines as before. With the item's look shown in Mesh mode, and again during Try On, the pictures
    drawn and the look and the worn hair back after.
- **The item:** the sample with all seven elements added passes vrmx-core's checker with no warnings and is worn with
  the added locks on top (3,204 vertices against the sample's 1,671, 31 spring chains against 15). The sample's and
  run 2's items hash as before.
- **Checked:** 12 unit tests (`tests/presets.test.js`): lifting groups out leaves the source as it was and the element
  saves and opens; picked curves keep only their walls and the guides wholly on them; a flat lock's widths and a
  branch's root anchors come with it; crowns, covers and nothing refused; fresh ids twice over, the other groups'
  meshes unchanged; colours taken or kept, another head refused; a mirrored group kept mirrored; one undo step with the
  text back exactly after Undo; past a limit nothing changes; saving the selected locks or group; every built-in valid,
  exporting alone and in the sample without warnings, the same each time. 312 tests in all.
- **Not done:** your own presets in the project's ZIP or the `Library/` folder, so they move between browsers and to
  the Mac app; placing an element somewhere other than where it was made (move it after with the Move tool or
  Proportional editing); elements fitted to another head's shape; pictures with the head behind the hair (the stage's
  item picture shows the hair alone); pictures for Block out, Empty and From the example generated hair, which keep
  their icons.

### B11: The drill ringlet and curls set per place (done 2026-12-05)

- **The gap:** the 2026-11 walkthrough's twin drills were built by hand: a Quad profile, wide and narrowing, with twist
  painted rising from root to tip, stopped at four turns by the twist cap where the drill wanted about eight (its gap
  11). The curl's four places (its gap 9) were in the document but one slider wrote all four.
- **Drill ringlet** (a curve's panel, or Make drill ringlet on a profile lock): the walkthrough's recipe as one step
  (tube.js makeDrill). Quad profiles, the half width from the lock's length (3.2 cm across on a 50 cm drill, as there;
  3 to 25 mm) narrowing to 3/8 of it at the tip, twist rising evenly from 0 at the root to eight full turns at the tip.
  Curls, waves, rotation and the graphs along the lock are taken off: they fight the wraps (the button's tooltip on a
  profile lock says so). Twist › **Turns at full weight** sets the turns, up to twelve (the twist cap is now 4320°; a
  document with more doesn't open in an editor, or any reader, that still has the 1440° cap; one within four turns
  opens there, its smooth wraps ignored, so it shows the coarser loops). A drill on a walled curve
  or a flat lock is refused. A drill carried on from its tip keeps its turns per metre: the twist grows with the length
  (capped at twelve turns) and still rises evenly root to tip, where another twisted lock keeps its turns and re-spreads
  them as before.
- **Smooth wraps** (`twist.smooth`, a toggle in Twist, on for a drill): the loops follow the line's own spacing, so
  eight turns on a 50 cm lock came to 53° of twist a loop, 240° on a 10 cm one, and the ribbon showed facets. With it,
  loops are put in wherever the twist turns more than 30° from one loop to the next, spaced by how far the twist has
  turned rather than by length, so a painted step gets its loops where it turns (about 27° a loop on drills 10, 25 and
  50 cm long, about 100 loops). Without it the loops are as before: a twisted and a curled document hash the same
  under the code before and after B11, as do the sample's and run 2's items.
- **Not a coil:** the walkthrough's first drill was a flat profile on a plain curl, and it rejected that as a frill. A
  first try here coiled the ribbon with its width turned out from the coil's axis instead; that is close to gap 12's own
  fix (H2-8, curls keeping a flat profile's width), was never looked at in the app, and was taken out: H2-8 stays in
  Later. Probed on a straight lock, a flat profile's width lined up with the coil's axis at 0.55 to 0.6 on average for a
  plain curl, with or without "turns with the coil", against 0.9 to 1.0 turned out.
- **Curls per place** (Curls › Per place): the coil radius (0–60 mm) and turns a quarter of the lock (0–8) at Start, a
  third, two thirds and the tip, smooth between, each slider one undo step ("Coil radius, tip"). Whole lock keeps the
  two sliders; when the places differ they scale every place together (the root's radius, the total turns; a root at 0
  is set alone), and when they are equal they set them exactly as before. "Wind the other way" now reads the first
  place that turns, so a place at 0 doesn't flip it.
- **Measured in the app** (the spare store, the sample open): the sample's ringlet made a drill with the button, one
  step "Make drill ringlet", 6.3 mm half width narrowing to 2.4 mm, 2880° and smooth wraps on; in Mesh mode and in Try
  On (Still) a twisted ribbon from the crown past the ear to the neck. Undo brought the round ringlet back. Per place
  showed the eight sliders; dragging the tip's coil radius with the pointer took it from 7 to 0.5 mm, one step "Coil
  radius, tip"; Whole lock then said the places differ. Drill ringlet on a newly drawn plain curve (from behind) gave
  8.2 mm narrowing to 3.1 mm and 2880°; dragging Turns took it to six turns, one step "Twist turns"; the Smooth wraps
  toggle was one step each way. From behind, the mirrored side of the sample's ringlet showed the same twisted ribbon.
- **The item:** the sample with a drill from behind the right ear to below the shoulder passes vrmx-core's checker with
  no new warnings, worn with its 419 vertices on top (831 triangles) and one more spring chain.
- **Checked:** 14 unit tests (`tests/drill.test.js`): the recipe and its limits; no loop turning over 30° at three
  lengths (the pointed tip, which has no direction, left out); loops added only with smooth, and where a painted step
  turns; past four turns at the tip; checked and saved, the new cap and flag refused out of range; a baked mirror the
  original turned over, loop by loop; a 50 cm drill exporting without warnings; the editor's step on a curve and on a
  profile lock, Undo back to the text, turns clamped to twelve, a drill carried on from its tip keeping its turns per
  metre, a walled curve refused with no step; places set alone, wound the lock's way and clamped; equal places set
  exactly as before and set places scaled together, a root at 0 alone; places as undo steps, saved. 326 tests in all.
- **Not done:** a drill that coils as well as twists, or one whose ribbon keeps its width round a coil (H2-8); the
  drill's width following its turns (changing Turns leaves the width; Radius sets it); a drill among the Preset
  Library's built-in elements.

### B18: A long curtain kept outside the shoulders (done 2026-12-05)

- **The gap, measured first:** on Spec, a 40 cm curtain hung from the sample's crown connector (17 curves): the four
  curves at either side, in front of the ear round to just behind it, fell straight through the shoulders, 82 to
  122 mm of each inside the body, and the hindmost of each four crossed the body again higher up, 18 mm of it, at the
  height of the ear (probably the ear; not looked at). The nine behind
  were clear: Spec's head stands out farther behind than its shoulders, so a curtain only behind the ears never meets
  them. Converted, 173 of the curtain's vertices were inside; at 60 cm with a round 10 cm hem, 292 (the deepest 177 mm).
- **Over the shoulders** (curtain.js drape, with the body): with Keep curves outside the body on (the button B1 added,
  on by default), Make Curtain asks the stage's posed body as drawing does (the body includes the head and ears). A
  curve leaving the head looks straight down once; where the body is below, it stops twice the gap (8 mm) above it and
  slides: each 6 mm step the way nearest straight down, turning towards the curtain's side, that doesn't go in and has
  the gap free below it, behind it and between the two. Once off, it looks down again, also from the gap towards the
  body, so it doesn't fall grazing a bulge lower down. Each curve keeps its length (what it spends going over, it
  doesn't hang below).
- **Which side:** behind, for a curtain whose roots face back on the whole, in front for one facing forward, leaning out
  a quarter of the curve's own way from the head. Five leans were tried on the 40 and 60 cm curtains, under an earlier
  form of the slide (stopping the gap above the body, room checked below and behind only, one fall ray): none (0) left
  one curve with no way out and 1–3 crossings; a quarter, no crossings and the fewest left inside (24 and 28 vertices,
  the deepest 23 and 48 mm); a half, no crossings (27 and 29, the deepest 41 and 50 mm); one and two, crossings again.
  The quarter was kept; the table below is the final form.
- **What it came to on Spec** (vertices inside: up an odd number of crossings and back an odd number):

  | Curtain | Without | With | Deepest | Curves crossing the body | No way round |
  |---|---|---|---|---|---|
  | 25 cm | — | 2 of 891 | 8 mm | 0 | 0 |
  | 40 cm | 173 | 20 of 1386 | 12 mm | 0 | 0 |
  | 60 cm, round hem | 292 of 2339 | 25 of 2270 | 40 mm | 0 (from 28) | 0 |

  The curves the document draws through their anchors stay out: no segment of any of them crosses. What is left inside
  is the sheet between neighbouring side curves that both went over (the vertices nearest curves 0–3 and 13–16 of the
  17), the deepest 12 and 40 mm. Probably the rows: they are paired by length along each curve, so where one curve
  has spent more of its length on the shoulder than its neighbour the rows meet at different heights and a quad cuts the
  shoulder's corner (not tried apart from the rest). Trying more room above the body (10 mm, under the earlier form) left
  four curves with no way out and 35 vertices inside, so the room stays at the gap.
- **Seen in the app** (the spare store, Clay look, the 60 cm curtain): from behind one column down the back, the sides
  going back over the shoulder tops; from the side the curve in front of the ear going down to the shoulder and back
  over it; from the front nothing in front of the shoulders. The button: on, "8 curves go over the body" in the message,
  one step "Make Curtain 1"; off, as before. A curtain takes about half a second more with the body (60 cm, once the
  head is measured).
- **Unchanged where the body isn't met:** an 11 cm fringe from the sample's fringe roots and a 50 cm curtain behind the
  ears only come out with the same anchors, to the micrometre, with the body and without it (none slid). A 30 cm fringe
  goes over: without the body two of its curves crossed it (2 vertices inside), with it three slid forward and none
  crossed. With the button off, or with no stage (the item checks), the curtain is built exactly as before: the curtain
  tests, check-item's curtain case and both items' hashes are as they were.
- **Checked:** 5 unit tests on the sphere head on two sphere shoulders: a falling curve slides off a shoulder, no step
  in, about the gap off it all the way (3.9 mm), its length kept, behind or in front by the curtain's side; a curve
  that falls clear unchanged, the body asked once; no way round falls straight on and is counted; the side from the
  roots; a wide back curtain from the editor, its drawn curves clear of the shoulders, the message, one undo step, and
  through them without the body. 331 tests in all.
- **Not done:** the sheet between curves that go over by different ways, 20–25 vertices on a 40–60 cm curtain (above);
  the sheet between the curves either side of the ear (the rungs there cross the body at the ear's height; not looked
  at closer); worn in Try On and held still, a 60 cm curtain sprawls in front of the chest, made with the body or
  without it. **The cause (looked into 2026-12-05): the spring colliders, not the curtain.** Fixed the same day: Colliders
  inside the skin, below.**
  - With every collider shrunk to nothing in Try On, no joint moves more than 17 mm held still. With them as they are,
    the two outer clumps' tips swing 309 and 358 mm forward over the shoulders and the next two 146 and 192 mm back.
  - One collider at a time: the capsule across the shoulders alone makes the whole sprawl (350 and 301 mm); each
    upper arm's alone swings the clump on its side 17–19 cm (Try On's arms hang relaxed, down where the curtain's
    sides are); the torso's alone about 4 cm; the neck's alone pushes the sample's own short back locks 2.5–4.6 cm.
  - The joints start inside them: the fit (colliders.js) is from the bones only and stands out of Spec's body (the
    shoulder capsule 8 mm above the shoulder's top and 22 mm behind its back, the neck capsule 14 mm behind the nape,
    the torso capsule about 5 cm behind the back at its top), and each joint's hit radius is its lock's half width
    (4–30 mm) while hair lies 4 mm off the skin. The sample alone has 5 joints whose centre is inside a collider at
    rest; with the curtain, 11.
  - The torso capsule is also tilted 19° forward: its offsets are written in the upper chest bone's own space, and
    Spec's upper chest bone is turned 19° at rest, so its foot sits 9 cm forward.
  - Gravity doesn't settle it (0.2: 266 mm still). Shrinking every collider by 25 mm, which stands in for small hit
    radii, settles the sample entirely and the curtain's middle, but the outer clumps still swing 12–13 cm.

**Later (P3, and anything the challenge doesn't ask for):** closed loops (H2-9), flat curls (H2-8), the profile
library and hair cards (H2-18), ~~braids (H2-20)~~ (done 2026-12-05), the lattice (H2-21), ~~accessories (H2-14)~~ (done 2026-12-05), bone controls (H2-26), the scalp
outline (H2-28), V1's Fill holes (a surface between a group's wall curves, which B4's cover is not), lock ↔ mesh
(H2-29), the guide (H2-30), and sketching (H2-31).

### Colliders inside the skin (done 2026-12-05)

Worn and held still, a 60 cm curtain sprawled over the shoulders and the sample's short back locks stood off the nape
(B18's Not done, above, for how it was traced). Two changes, both in `src/core/colliders.js`:

- **The fit inside Spec's skin.** Measured on Spec at rest (body coordinates, metres): the nape 29.5–34 mm behind the
  neck's axis, its side 33 mm; the back 68 mm behind the chest's axis at the shoulder blades (y 1.25) and 24 mm at the
  waist (y 1.06); the shoulders' top at y 1.289–1.303 from 5 to 11 cm out, their back at z −0.064 to −0.073; the upper
  arm 30 mm thick at the shoulder and 19 at the elbow. Now:

  | Collider | Before | Now |
  |---|---|---|
  | Neck capsule | radius 43 mm, 14 mm out of the nape | radius 28 mm |
  | Torso capsule | offsets in the upper chest bone's own space: tilted 19° with Spec's bone, about 5 cm out of the back at its top | placed in the body's axes from the chest bone's position (y 1.25 → 1.04, leaning as the back does), radius 55 mm, its back about 3 mm inside Spec's |
  | Across the shoulders | 8 mm above their top, 22 mm behind their back | between the upper arms at 0.8 of their spread, 8 mm lower, radius 35 mm, under the top and inside the back |
  | Upper arms | radius 34 mm | radius 20 mm |

  The head spheres are unchanged. Sizes still scale with the body (`size`), so a bigger or smaller body keeps them in
  proportion.
- **Each joint's hit radius kept to its room at rest.** VRMC_springBone tests a joint's hit sphere at its tail (the next
  joint), so a lock wider than the gap between its hair and the skin started inside a collider and was thrown off it
  at the first frame. `hitRoom` (called by `hairGlb` when it writes colliders) narrows each joint's hit radius to the
  distance from its tail to the nearest collider less 1 mm, never below 2 mm, never wider than it was; it measures
  against the arms out (the T-pose the item is written in) and hanging relaxed (as Try On and most motions hold them;
  `RELAXED_ARMS`, the same turn the stage uses). Locks clear of the body keep their half width.

  | Item | Joints with a hit radius | Narrowed | The most narrowed (mm) |
  |---|---|---|---|
  | The sample | 34 | 6 | 19.8 → 9.7, 16.3 → 6.9, 16.3 → 7.7, 11.2 → 6.0 |
  | Run 2's bob | 139 | 4 | 24.2 → 18.1, 28.3 → 23.5, 13.4 → 13.2, 27.3 → 27.2 |

**Seen in Try On (Spec, 5185):**

| Held still, 3 s | Before | Now |
|---|---|---|
| Where the colliders stand | the shoulder capsule 8 mm above the shoulders and 22 mm behind, the neck's 14 mm behind the nape, the torso's about 5 cm behind the back at its top | inside the skin: of 60 surface points each, none outside (the torso 2) |
| The sample: joints moving more than 20 mm | its short back locks pushed 2.5–4.6 cm off the nape (5 joints started inside a collider) | none (the most 0 mm) |
| A 60 cm round-hem curtain from the crown, with the sample: the most any joint moves | 358 mm (outer clumps forward over the shoulders) | 8 mm |

In a 4 s sway (the curtain and the sample), 81 of 1,296 joint readings were inside the body with the new colliders,
against 153 with the colliders turned off. The old colliders weren't measured in sway. The curtain hangs behind the
shoulders as drawn.

- **The items change:** the sample 152,492 bytes, `85afd55a6e9973e9` (was 152,572, `22e928df80cbdf20`); run 2's bob
  564,592, `faae8408c96325a1` (was 564,644, `92f56844d4d8cf26`). Only the colliders' shapes and the narrowed hit radii
  differ; the meshes and the rest of the rig are as they were.
- **Checked:** the two items written with the colliders off hash the same before and after (the sample 151,160 bytes,
  `c5f789daefe1ab23`; run 2's bob 562,636, `61bfa5222c22e985`). `check-generated` now finds the specification's copy
  of Spec when the reference copy isn't there, so its collider checks run; their least radius is 15 mm (was over
  20). 6 unit tests: the torso and shoulders placed the same whatever way the chest bone is turned; the fit's
  sizes and places on Spec as measured; a hit radius narrowed to its room, never widened, kept at 2 mm when its tail
  is inside, and narrowed for the arms hanging relaxed when they're clear held out; and the sample worn on Spec with no
  tail inside a collider and every hit radius within its room, arms out or relaxed. 337 tests in all; `npm run check`
  passes.
- **Not done:** the fit is still from the bones and measured on Spec; a body much unlike Spec's (broad shoulders, a
  thick neck) gets the same proportions, not its own skin. Three of the sample's joints sit inside the body itself at
  rest (01f_02, 07_01, 07m_01), which no collider can fix. A narrowed hit radius is the price: a lock 20 mm in half
  width that now collides at 9.7 mm can, in motion, sink about a centimetre into the body before it is stopped (the
  colliders sit a few millimetres under the skin). Hair that rests on a moving arm is still pushed by it, as it
  should be.

### Waves on many locks (done 2026-12-05)

Challenge run 3 waved the princess's 58 strands one Add Waves at a time (run 3's gap 2), as run 2 blunted its bob's tips
one lock at a time before B19. Now several selected locks take waves together, in the "N curves selected" panel under
Tips, the way B19 sets their tips (`src/core/waves.js`, the editor's `addLockWaves`, `setLockWaves`, `removeLockWaves`):

- **Add waves to N locks** gives every profile lock without waves Add Waves' own (its depth the lock's root radius,
  three waves, one plane, regular), each with a **seed of its own** (one past the highest in the hairstyle, and on),
  so they don't wave in step, nor with locks waved in another step. Run 3 had to set seeds 1–7 by hand for that. Locks that already wave keep theirs.
- **Depth, Waves, Plane and Regular** set every waving lock together, live, one undo step on release; a slider reads
  "(mixed)" where the locks differ. Locks without waves aren't given any by a slider.
- With some waving and some not, "*n* of *N* wave." and **Add waves to the other *n***, which gives them waves like the
  first of the selection that waves (in the outliner's order), not a mean: on run 3's princess a mean of the sides' and
  the back's settings gave the fringe a 31° plane and 2.8 waves, which matched neither.
- **Remove waves** takes them all off. Each of these is one undo step ("Add waves to 38 locks", "Wave depth", "Remove
  waves from 38 locks").

**Found on the way: a millimetre slider took typed metres.** Typing "10" into the Depth value box, shown "10.0 mm",
set 10 m and so the slider's top, 60 mm. Of the editor's 20 sliders shown in millimetres (with the new Depth), 18 keep
metres and had the same fault: depths, radii, gaps, brush sizes, the curtain's length and hem, the single lock's wave
Depth. The other two (the proportional radius and the outline width) keep millimetres themselves and were right. The
slider now reads a typed number as millimetres when it shows millimetres and keeps metres (its top at most 1), as it
already read a percentage when it shows one (`src/studio/components/Slider.vue`). **This changes what typing means on
those 18:** "0.01", typed as metres before, is now 0.01 mm.

- **Checked in the browser** (5185, run 3's princess project): the 38 back strands selected, Remove waves, Add waves to
  38 locks (38 seeds, depths 3.1–21 mm, "Depth (mixed)"), "10" typed into Depth → 10.0 mm on all 38; then all 62
  strands, the fringe's four without waves: "58 of 62 wave.", Add waves to the other 4 → 10 mm, 3 waves, 0°, regular,
  seeds 39–42. (That build started seeds past the selection's only; waving the sides and the back in two steps then
  repeated seeds 1–38, 42 seeds among 62 locks. Seeds now start past the whole hairstyle's.)
- **Checked:** 5 tests of the waves (given to the locks without, seeds out of step, two steps never repeating a seed, the
  waving left be; settings for the
  new ones; set together within the limits; the rest matched to the first; taken off; the converted hair back exactly
  as it was without them; the editor's three as one undo step each, undo giving back the text) and 2 of the slider
  (millimetres on one keeping metres and on one keeping millimetres, percentages, plain numbers). 344 tests in all; `npm run check` passes; the sample's and run
  2's items unchanged (`85afd55a6e9973e9`, `faae8408c96325a1`).
- **Not done:** where along the lock the waves start. They start at the root, eased in over its first part; run 3's
  picture waves only in the lower half. A "from" share would be a field of the wave and a change to the conversion.

### Braids (H2-20, done 2026-12-05)

Two of challenge run 3's three pictures have a plait, and the editor had none: run 3 drew the princess's crown plait as
a drill ringlet, a twist that stood up like a crest from the side (run 3's gap 1). A third plaited picture, two long
loose plaits ending in ribbons, was kept for this (`work/braid-refs/`, git-ignored, with run 3's two).

**A braid is a profile lock with `braid` set** (`src/core/braid.js`, our own geometry, from the shape of a plait):
`{ tight, depth, tail, hand }`. Its curve is the plait's middle, its radius (with the tip narrowing and the width
graph) the plait's half width, and its profile each strand's cross-section. `tubeMesh` makes the three strands in place
of the one sweep, so conversion, the live view, the rig and the export take it with no change of their own; any other
lock meshes byte for byte as before.

- **Three strands**, out of step by a third of a turn, swing side to side and in and out at twice the rate. So each
  passes over, then under, the strand it crosses, as a three-strand plait does. A stitch (one crossing of the middle)
  is half as long as the plait is wide at **Tightness** 1, from 0.25 to 4. It shortens as the plait narrows, so the
  plait keeps its look down to the tie.
- **Width** sets the root's and keeps the taper; **Depth** (in strand widths) is how far the strands go in and out
  where they cross. The default 0.8 clears the strands at every crossing; much below about half they pass through each
  other.
- **Tuft:** over the last share (default 10 %) the strands are gathered at a tie and come out as a loose tuft
  narrowing to points, as all three pictures' plaits end. At 0 it plaits to the tip.
- **Mirrored**, a plait plaits the other way round (`hand`), so a baked mirror is the exact mirror image and a mirrored
  group shows twin plaits.
- **Made** by **Make braid** (the profile panel, under Make drill ringlet) or **Braid** beside Drill ringlet for a
  plain curve; one undo step. It replaces the profile, radius, rotation, twist, curls, waves and graphs, as the drill
  does, and a drill and a braid replace each other. Rotation, twist, curls, waves and the graphs, set afterwards, act on
  the plait as a whole. **Remove braid** leaves the one sweep.
- **Strands made wide and flat.** The first build's strands were round, and a stitch as long as the plait was wide.
  From the face it read as a rope, with gaps between long diagonal strands. Wider, flatter strands (a circle pressed to
  0.43 of its width, each swinging 0.9 of its half width) and stitches half as long read as a plait: stacked V's that
  touch.
- **Loops:** at least four a stitch, and at least one a loop step, whatever the group's loop step. Four looked smooth
  close up on the crown plait; six had cost half as many triangles again. A 60 cm plait is about 3,000 vertices and
  6,000 triangles: the twin plaits in `npm run check` add 6,308 vertices and 12,620 triangles (with six a stitch,
  8,842 and 17,750).
- **A cap on stitches:** a plait gets at most 160 stitches (640 loops, about 15,000 vertices), whatever its settings.
  A 1 m plait 4 mm wide at tightness 4 would ask for 2,000, more loops than the samples carry. Past the cap its
  stitches lengthen to fit.
- **Lies flat:** at the defaults a plait is 0.65 as deep as it is wide (29.6 mm wide, 19.2 mm deep on a 50 cm plait).

**Gaea on the new picture** (`scripts/gaea-hair.mjs`, the head and both plaits boxed, 0.06, 0.00, 0.88, 0.70; no Klein
step; seeds 42, 7, 3, 11): all four kept both plaits. Seeds 42 and 11 are the cleanest, with stitched V's down each
plait and a tuft after the tie; seed 7 spread to 0.98 m below the head bone. Measured on seed 11 after Make Locks from
Its Spring Chains: the plaits are about 35–45 mm wide, tied about 0.6 m below the head bone, and their tufts are about a
fifth of their length.

**Make Locks from Its Spring Chains cuts a generated plait into short strands.** Seed 11's two plaits became 61 strands
of 5–11 cm (the cards within 15 mm put together), not one lock a plait. The way through, used here: delete those strands,
draw one curve down the middle of each plait, and make it a braid (on 5185 the curve was traced through the strands'
anchors, 5 cm apart).

- **Checked in the browser** (5185): seed 11's plaits replaced by two traced curves made braids, 40 mm wide, tuft 20 %.
  From the face the first build read as a rope. With the strands widened and the stitches halved (by hand on the page,
  the same as today's defaults) it read as stacked V's. (That project was lost on reload: a page opened by a link, such
  as `?guide=…`, doesn't autosave, by design, so a link shows a state without overwriting the saved project.)
- **Again at the defaults as built, through the panel:**
  - seed 11's plait strands deleted (61), a New group made mirrored with its Mirror button, and one curve traced down
    her left plait;
  - **Braid** (the plain curve's button) made it a plait, and the mirror showed the twin;
  - typed into the Braid block: Width 40 → 40.0 mm, Tuft 20 → 20 %, Tightness 1.5 and Depth 0.9, each one undo step
    ("Braid width", "Braid tuft", "Braid tightness", "Braid depth"); two undos took back depth and tightness;
  - a value typed again unchanged made no empty undo step.

  From behind, the twin plaits hang from the nape to the tufts. Try On: "36 spring chains, 115 joints, 7 colliders".
  In Sway each plait swings on its own chain against the back, without blowing up. The tuft at 20 % reads as a long
  taper more than a loose tuft. On run 3's princess, the crown
  plait (the drill) made a braid 26 mm wide with no tuft: from above and behind it lies in the hair as a three-strand
  plait. Try On: "63 spring chains, 307 joints, 7 colliders", the plait held.
- **Checked:** 14 tests of the braid:
  - at every crossing the strands clear each other, and each strand alternates over and under, at three tightnesses;
  - as wide as its radius, its depth under three quarters of its width (no crest), stitches as the tightness says;
  - at least four loops a stitch at a fine, the default and a coarse loop step;
  - the tuft no longer crosses and ends in points; no tuft plaits to the end;
  - limits; other locks unchanged; a drill takes the braid off;
  - within its loop budget at the sliders' extremes, still alternating (1 m, 4 mm wide, tightness 4);
  - rotation turning its width in and out, the width graph halving it, the depth graph flattening it, 0.5–0.75 as deep
    as wide;
  - waves, curls and twist acting on it with every point a number;
  - points with the tip narrowed and no tuft; a cap on each strand's root when it lies flat on the head;
  - kept by saving and opening; wrong settings named;
  - the baked mirror the exact mirror image, each point within 1 µm, off the middle and turned;
  - converted and rigged on one chain;
  - the editor's make, set and remove as one undo step each.

  `npm run check` now exports the sample with twin plaits (a mirrored group, 60 cm, tuft 15 %): the item passes
  vrmx-core's checker, is worn on Spec and a taller body, carries a chain for each plait, and gains no new warnings.
  358 tests in all; the sample's and run 2's items unchanged (`85afd55a6e9973e9`, `faae8408c96325a1`).
- **Another way to build a plait, seen in a downloaded VRM character** with twin plaits. It stays in `work/braid-refs/`
  because its licence record forbids redistribution and commercial use, so nothing of it goes into anything of ours;
  this is what its construction shows, in numbers:
  - each plait is 16 separate closed pieces of about 116 vertices, not continuous strands;
  - the pieces are in pairs at one height, one each side of the plait's line (5–10 mm off it), a pair every 6–8 cm;
  - each piece is 8–12 cm long, overlapping the next, leaning about 10° near the top to about 40° near the tie;
  - the last pair is the tuft;
  - about 1,850 vertices and 3,600 triangles for a 70 cm plait, against about 3,000 vertices for our 60 cm one;
  - the rig is one chain of 12 bones 5.7 cm apart, the mesh weighted across two or three of them, one spring group
    (stiffness 0.6, no gravity, drag 0.4, hit radius 2 cm) and no colliders;
  - the tie is a separate ring of 384 triangles.
- **Not done:**
  - **The tie** itself: a band or ribbon (H2-14, accessories; done 2026-12-05: the library's hair tie, scrunchie and bows).
  - **A plait lying on the head is centred on its curve:** draw the curve above the hair by half the plait's depth.
    Run 3's strands stand about 22 mm off the head, so the crown curve sits 26 mm out, and the plait's underside comes
    to about 18 mm.
  - **Plaits of more strands**, French plaits that take in hair as they go, and fishtails.
  - **Closed loops (H2-9),** which the PRD relates to braids (a plaited crown ring), are still missing.
  - **A way to make a braid straight from a generated plait's strands.**
  - **A cheaper plait of overlapping pieces**, as that model's: about half the vertices, at the cost of the strands'
    continuity.
  - **A tuft that splays** rather than tapers.

### Length on many locks (done 2026-12-05)

Challenge run 3 lengthened its strands with a proportional drag of the tip anchors (B13), which takes a careful pick of
every tip (run 3's gap 3). Now several selected curves change length together, in the "N curves selected" panel under
Waves (`src/core/length.js`, the editor's `lengthenLocks`):

- **Longer by** (centred, −400 to +400 mm, a typed number is millimetres) makes every selected lock that much longer, or
  shorter to the left. It is live while held, from where the locks were when the drag started (so a drag's steps don't
  add up), and one undo step on release ("Lengthen 22 locks", "Shorten 22 locks"); then it goes back to 0. A caption
  gives the locks' lengths (shortest to longest, and the average).
- **How a lock changes:** its root and the part before **From** (a share of its length, a third unless set) stay put.
  Past it, the anchors slide along the lock's own line, spread so that part grows or shrinks by the amount; an anchor
  that lands past the old tip carries on straight along the tip's direction (over its last centimetre). So a lock keeps
  its path and its shape near the head and grows only at the end, as more hair would, rather than scaling from the root,
  which would swing a curved lock away from the head.
- Shortening stops when the part past From is down to a tenth of itself.
- It works on any open curve: profile locks, flat locks, wall locks' curves and plain curves. Shapes along a profile
  lock (along graphs, curls, waves, tip length) stretch with it, as for a lock lengthened by moving its anchors.
- **Left alone:** closed curves, each curve's root, and any anchor another curve also uses (a branch's root on its host,
  a shared tip), which moving would pull the other curve with it.

- **How close it comes** (run 2's bob, all 43 strands, mean 292 mm): the curve through the moved anchors is within
  0.23 mm of the length asked at +50 mm (median; 0.93 mm at worst), 0.47 mm at +150 mm (3.2 mm at worst), and 0.24 mm
  at −30 mm. Working out the moves takes under 0.2 ms for the 43.
- **Checked in the browser** (5185, run 2's bob): the back's 22 strands, 20.6–37.3 cm; "50" typed into Longer by gave
  25.5–42.3 cm and "Lengthen 22 locks"; a drag to −30 mm gave 22.5–39.3 cm while held and "Shorten 22 locks" on
  release; undo and redo moved the converted hair's back ends up and down behind the shoulders. That build left a typed
  "50" in the box after the change (the value went to 0.05 and back to 0 in one tick, which the slider didn't see); it now
  goes back to 0.0 mm.
- **Checked:** 5 tests (straight locks longer and shorter by the amount, root and the part before From kept, the tip
  straight on, back to exactly where they were at 0; a bent lock kept on its own path and its tip carried on along its
  own direction; the share kept when shortening; closed curves, roots and shared anchors left alone; profile and flat
  locks alike, the converted hair following; the editor's live calls not adding up, one undo step each, undo giving back
  the text, a drag back to 0 leaving no step, a move made by other means starting a new change). 363 tests in all;
  `npm run check` passes; vue-tsc at the baseline of 13; the sample's and run 2's items unchanged
  (`85afd55a6e9973e9`, `faae8408c96325a1`).
- **Not done:**
  - **Lengths to a target** ("all to 35 cm") or a share ("10 % longer"), rather than the same amount on each.
  - **Lengthening a guide's crossings with the lock:** a guide's crossings keep their share of the length, as when
    anchors are moved; extending a curve from its tip (B2) is the way that keeps them in place.
  - **A wall lock lengthened on one curve only** leaves its wall uneven: select both its curves.
  - **Locks whose tips are shared** (two curves ending on one anchor) keep that tip.

### Fit to Head for a hair made off the body (done 2026-12-05)

Challenge run 3's TRELLIS.2 mesh (a sculpted shape from the princess wig sheet) opened centred on the origin and a metre
tall, and Fit to Head said it "covers too little of the scalp to fit around it" (run 3's gap 4). A script moved and
sized it by its bounding box before it could be fitted. Now Fit to Head does that first, for any hair that isn't where
HairDeck puts one (`src/core/fitAround.js` `sitsOnSpec`, `placeOnSpec`, `SPEC_HAIR`):

- **Where HairDeck puts a hair on Spec, measured over 37 of its hairs** (every seed of challenge runs 1–3, the example
  hair, run 2's bob): its top (99.5th percentile of heights) 212–240 mm above the head bone; its crown (the top 5 cm)
  within 4 mm of the middle and 34 mm behind to 37 mm in front of the bone; 5–8 cm below the top, 144–258 mm wide and
  154–297 mm deep (200 and 235 in the middle).
- **A hair counts as on the head** when its top is 150–350 mm above the bone, its crown within 60 mm of the middle and
  80 mm of where HairDeck's is front to back, and that band 120–400 mm wide. All 37 count, so none of HairDeck's hairs is
  moved; their fits are exactly as before.
- **One that isn't** is moved and sized, one size, so its top is 220 mm above the bone, its crown in the middle 12 mm in
  front, and the band (measured at its height after sizing, so found by going round a few times) as wide and deep as
  HairDeck's in the middle. The band, not the box, so long hair, a cape or plaits don't count. Then the fit does the real
  work, as for any hair; the message says it was moved first and to what size.
- **The TRELLIS.2 mesh:** sized to 51 % and moved up 1,107 mm, then fitted at 110 % wide, 105 % high and 104 % deep,
  70 % of its scalp inside the head before the fit and 13 % after, about as HairDeck's own hairs end (6–26 %). The
  script's placement (73 %) was too big: its fit stopped at the smallest size the fit allows (90 %). Pixal3D's mesh of
  the same sheet: 57 %, then 83 % → 13 %.
- **Checked in the browser** (5185, `?guide=` the TRELLIS mesh): Fit to Head gave the numbers above, the lengths kept
  (117,315 of 228,899 vertices only moved with their roots), and the mesh sits on the head. Run 2's bob: fitted as
  before (28 % → 11 %), with no word of moving it.
- **Checked:** 4 tests (a hair where HairDeck puts one left alone, with a 50 cm cape down its back; the same 4.2 times
  the size near the origin moved back to within 5 % of its size and 3 mm of its crown, and not moved again; Fit to
  Head finding no scalp before and fitting after; nothing to measure). 367 tests in all; `npm run check` and
  `check-fit` pass; vue-tsc at the baseline of 13; the sample's and run 2's items unchanged (`85afd55a6e9973e9`,
  `faae8408c96325a1`).
- **Not done:**
  - **A mesh lying down or facing the wrong way:** it is moved and sized, not turned. TRELLIS.2 and Pixal3D stand up
    and face front.
  - **A hair that is only partly off** (sunk 15 cm, or twice the size, but still around the head) counts as on it when
    its top is within 150–350 mm; the fit's limits (90–180 %, 30 mm) then decide.
  - **A test on a mesh of our own:** the check here uses a third-party sheet's mesh, which stays in `work/`. An original
    sculpt for `npm run check` is the first job for the corpus, below.

### Our own corpus (planned, 2026-12-05; started the same day, below)

The operator has authorized using any of our image models to make pictures for Gaea aimed at a particular development
need, and keeping those of good enough quality for testing and developing the VRMX-A module. Gaea here offers
`image.generate` with `z-image-turbo`, `z-image` and the Klein 4B models, `image.edit` with Klein and Z-Image, and
`mesh.generate` with TRELLIS.2 and Pixal3D. Being our own, the pictures and what is made from them can go into the
repository, unlike the challenge runs' third-party pictures. First needs:

- an original wig sheet and its TRELLIS.2 sculpt, to check Fit to Head on a mesh made off the body in `npm run check`;
- a wig sheet for run 3's gap 5 (the fit starting deep on a wig sheet's hair);
- pictures aimed at what HairDeck doesn't give (flat ringlets, a thick tail, sweep and asymmetry), and the hairstyles
  the editor is weakest at.

Where it lives, how each item records where it came from (model, prompt, seed, the Gaea job), and how big files are
kept are still to be settled.

### The corpus started: an original wig sheet and its sculpt (2026-12-05)

**What.** `corpus/hair/` at the repository's top (the VRMX-A module will use it too), with its rules in
`corpus/hair/README.md`, and its first item, `bob-bangs-wig`: a straight chestnut bob with blunt bangs, drawn by
Z-Image Turbo as a wig sheet, then HairDeck (four seeds) and TRELLIS.2 (512, seed 42) on it. `npm run check` now runs
`scripts/check-sculpt.mjs`, which takes every item with a sculpt and checks Fit to Head's placing and fit on it.

**How it is kept** (the three questions above, settled for now):
- **Where:** `corpus/hair/NAME/`, made first in the git-ignored `work/corpus/NAME/`, and only the picked files copied in.
- **Where it came from:** `steps.json`, written by the new `scripts/gaea-picture.mjs` (image.generate) and
  `scripts/gaea-sculpt.mjs` (mesh.generate) through `scripts/gaea-lib.mjs`: every request as sent, with the prompt,
  its Gaea job, its time and the sha256 of each file. `hairdeck/steps.json` comes from `gaea-hair.mjs`. `item.json`
  says what was kept, why, and what was measured. Gaea's own job records stay out: they carry this Mac's cache paths
  and engine name.
- **Big files:** git-ignored (`corpus/**/*.glb`, except `*-points.glb`) and made again from the records. HairDeck's
  seed 42, remade, gave the same file (sha256 equal; back in 2 s, so perhaps from Gaea's cache); TRELLIS.2 gives the
  same file for a seed by Gaea's conformance report. Each item adds about 1.4 MB to the repository (7.2 MB of history). A check gets
  a points copy: `scripts/points-glb.mjs` keeps every k-th vertex (POSITION alone, points, the asset record with its
  "Built with DINOv3" kept). Whether full meshes should go into Git LFS instead is the operator's call.

**Findings.**
- **Klein's wig instruction invents ornaments on a plain hair.** On our portrait of a straight bob, all three Klein
  seeds added ribbons or tasselled clips at the temples and turned the straight ends wavy. The instruction tells Klein
  to keep "ribbons … and hair ornaments", which seems to invite them.
- **Z-Image Turbo draws a faithful wig sheet from a prompt.** Four seeds of four: straight, no ornaments, the face area
  white (one with a white mannequin head). So for a picture of our own, prompt the wig sheet directly.
- **HairDeck on that sheet:** four seeds 5–6 mm apart; each sits on Spec (top 223–225 mm above the head bone, crown
  centred), starts with 37–50 % of its scalp inside the head and fits to 8–14 % (gap 5's wig sheet started at 54 %).
- **TRELLIS.2 on it:** 309,794 vertices, 108 s; upright and facing front, with a mannequin face of its own inside the
  wig. Placed at ×0.406 and fitted: 89 % → 13 % of its scalp inside, as HairDeck's hairs end. The inner surface the fit
  measures may be partly that face, so this sculpt is a test of placing and fitting, not evidence for gap 5 nor a
  clean shape to trace; a hair-only sculpt (another seed, or a sheet with the face area cut out) is to try.
- **The points copy stands in for the mesh:** 38,725 vertices in 455 KB: scale 0.4048 against 0.4059, 87 % → 13 %
  against 89 % → 13 %. On run 3's third-party sculpt: 0.5049 against 0.5058, 12.2 % against 11.6 % after.

**The check** (`check-sculpt.mjs`, on Spec when it is beside the repository): before placing, the sculpt is off Spec
and fitAroundHead finds nothing; after, it is on Spec at a scale in item.json's band (0.39–0.42), faces front (the
middle below the chin behind the head: −98 mm, checked only where item.json gives a band, since a short hair has
nothing there), and the fit leaves at most 20 % of its scalp inside. With placeOnSpec
stubbed out, `placed`, `facesFront` and `fits` fail.

**Checks.** vitest 367 pass; vue-tsc 13 (the baseline); `npm run check` no false. No source file changed, so the
sample's and run 2's exports are as before.

**Not done.** The check covers `core/`, not the editor's Fit to head button (App.vue `fitToHead`), which was checked
by hand in the browser with run 3's sculpt. Only one item: the ringlet, thick-tail, sweep and asymmetry pictures are
next. Gap 5 itself (a wig sheet's hair starting deep in the head) is not worked yet; this item's HairDeck hairs are
its data. The portrait the Klein trial started from (`work/corpus/bob-bangs-front`) isn't kept.

### A hair-only sculpt, and the corpus's meshes in Git LFS (2026-12-05)

**What.** The corpus item's TRELLIS.2 sculpt had a mannequin head inside the wig (above). `scripts/hair-only.mjs`
takes it out: the mannequin is light and the hair dark, so it keeps only the triangles whose three corners are darker
than 0.5 in the base colour texture, and drops the unused vertices; the material, textures and licence record stay.
`gaea-sculpt.mjs --hair-only` runs it after TRELLIS.2 and records it in `steps.json`. The check now reads the hair's
points, and has a new row, `noHead`: nothing in the face window. The corpus's full meshes go to Git LFS (the operator:
"We do the Git LFS on our next push and store the hair"; Cloudflare R2 later): the sculpt, the hair-only sculpt and the
four HairDeck hairs, about 36 MB. Points copies stay in plain git.

**Finding: TRELLIS.2 always puts a head inside.** Seven runs on the sheet, surface in the face window (the middle 6 cm,
17–24 cm below the hair's top, in front), against 0–0.6 cm² for HairDeck's four hairs:

| Sheet | Seeds | Face window | Seen |
|---|---|---|---|
| As drawn (face area white, chin line) | 42, 7, 3 | 98.5, 146.3, 97.2 cm² | A white mannequin face |
| Face area and background transparent | 42 | 168.5 cm² | A dark head of the same shape |
| Chin line erased, face area open to the background | 42, 7 | 103.4, 169.8 cm² | A white mannequin face |

The cut-out was tried with a throwaway script, not kept; the sheets' sha256 are in the item's `steps.json`. The
light-triangle cut, by threshold, on seeds 42 and 7: at 0.6, 0.45 and 0.35 the face window held 0–12 points of
260,000–270,000 and the fit moved by at most 2 points; 0.5 was taken.

**Finding: the head skewed the fit.** In the editor on the spare port, Fit to Head on the whole sculpt: sized to 41 %,
fitted 120/100/111 %, 88 % of the scalp inside up to 213 mm (the mannequin) → 12 %. On the hair alone: 40 %,
110/100/110 %, 76 % up to 34 mm → 16 %. The 12 % was partly the mannequin's surface; 16 % is the hair's.

**Finding: the same seed gives the same mesh.** TRELLIS.2 seed 42 run again (114 s, so not from a cache) gave the same
file, and hair-only the same hair; a HairDeck seed remade gave the same file too.

**Checks.** `check-sculpt.mjs` on the hair's points: placed at ×0.4029, faces front (−100 mm), nothing in the face
window, 76.5 % → 16.5 % inside. With the whole sculpt's points in its place, `noHead` fails.

**Not done.** Light hair (blond, white, pastel) can't be told from the mannequin by colour; it would need another
way (the head's shape, or a picture with a coloured stand-in head). Gap 5 isn't worked: the hair-only sculpt starts
76 % inside only because `placeOnSpec` sizes it by its band, so it says nothing about HairDeck's start on a wig
sheet.

### Three more corpus items: ringlets, a thick ponytail, a lopsided sweep (2026-12-05)

**What.** The corpus's next needs (above): what HairDeck doesn't give. Each item is a Z-Image Turbo wig sheet, four
HairDeck seeds and a TRELLIS.2 sculpt with its head taken out, all in `corpus/hair/` (meshes in Git LFS, about 80 MB).
`check-sculpt.mjs` checks the ringlets' and the sweep's sculpts as it does the bob's (placed, facing front, no head,
fitted to at most 20 % inside); a sculpt whose item gives no expectations is listed as not checked, with its reason.

**What HairDeck and TRELLIS.2 gave**, against the picture:

| Need | HairDeck (four seeds, 6–9 mm apart) | TRELLIS.2, hair-only |
|---|---|---|
| Drill ringlets | Long straight hair to Spec's waist; no coils in any seed | Both ringlets coiled |
| Thick high ponytail (three-quarter sheet) | The high tail, as thin cards fanning out at the ends; the sides differ by 30–65 mm | One solid tail, facing front, on a mannequin bust (~~turned with the picture~~: the preview misled, below) |
| Lopsided cut, swept fringe | Even: in front of the head the two sides end within 4 mm of each other (325–349 mm below the head bone) | Kept: in front, the character's right ends 4 mm below the head bone, the left 254 mm |

So for ringlets and asymmetry, TRELLIS.2's hair-only sculpt is the shape to trace, and HairDeck's hair the item to
clean up; for a tail, HairDeck's cards need thickening.

**Fits.** The hair-only sculpts, placed and fitted on Spec: ringlets ×0.518, 60 % → 12 % inside; sweep ×0.497,
73 % → 8 %. The ponytail's (three-quarter) hits the fit's width limit (180 %) and leaves 34 %: ~~placing doesn't turn a
mesh~~ placing by the crown put it about 110 mm too far forward (corrected below, "Placing a high ponytail"). HairDeck's hairs on these sheets start 6–28 % inside and end 7–16 %.

**For gap 5** (a wig sheet's hair starting deep): these three wig sheets started 6–28 % inside, against 37–50 % for the
bob sheet and run 3's 54 %. A wig sheet doesn't start deep as such; a short hair over the crown does (the bob, run 3's
hair). Twice the fit made a hair that started nearly clear a little worse: ponytail seed 3, 6 % → 10 %; sweep seed 3,
8 % → 12 %.

**Pictures.** Z-Image Turbo drew the ringlets and the ponytail at the first try. A lopsided cut needed the sides named
by the picture: "chin length on the left and long to the collarbone on the right" gave four even bobs; "on the left of
the picture … above the jaw; on the right of the picture … well past the shoulder" gave one clearly lopsided sheet of
four (seed 7, whose long side runs off the bottom edge).

**Checks.** vitest 367 pass; vue-tsc 13; `npm run check` no false. No source file changed.

**Not done.** ~~Turning a sculpt made from a three-quarter view to face front, so the ponytail's can be placed and
checked~~ (done the same day: it wasn't turned, below), and a bust under the hair is only partly dark enough to be
dropped. The ringlets' coils aren't measured,
only seen (an outline measure missed them: they hang inside the straight hair's outline). Light hair still can't be
told from the mannequin.

### Placing a high ponytail: by the front of its fringe when the crown fails (2026-12-05)

**What.** The ponytail sculpt (corpus `ponytail-wig`) was written up above as turned with its three-quarter picture,
which placing can't correct. That was wrong: it was judged from TRELLIS.2's preview, which is always drawn from
three-quarter. Measured placed, it faces front (below the chin its middle is 82 mm behind the head bone); it was
placed about 110 mm too far forward, because `placeOnSpec` lines a hair up by its crown (the mean of its top 5 cm), and
a high ponytail's top 5 cm are the tie.

**The finding.** The front of the fringe (the furthest-forward point, 99th percentile, of the middle 10 cm, 8–12 cm
below the top) sits 117–128 mm in front of the head bone on 16 HairDeck hairs. TRELLIS.2's sculpts, placed by the
crown, had it 15–35 mm too far forward and the ponytail 111 mm. Lined up by it instead (same size), on the points
the check reads:

| Sculpt | By the crown: fit, inside after | By the fringe |
|---|---|---|
| Bob | 111/100/108 %, 16.5 % | 18.9 % |
| Ponytail | 180/105/177 %, at the width limit; 32 %, up to 67 mm deep | 124/106/90 %, 22 %, up to 15 mm |
| Ringlets | 13 % | 16 % |
| Sweep | 9 % | 12 % |

Run 3's TRELLIS.2 and Pixal3D meshes: 12 % and 14 % by the crown, 13 % and 22 % by the fringe. So neither anchor wins
everywhere. A wider move limit (60 or 100 mm instead of 30) left the ponytail by the crown at 30 %, and on the whole
sculpt found a lower share only by moving 100 mm sideways and shrinking to 90 %, no fit. Picking by the share
inside alone could be gamed that way, and near ties flip between the full mesh and its points copy.

**The change** (`core/fitAround.js`):
- `placeOnSpec(points, { anchor: 'front' })` lines the band's middle and the front of the fringe up (122 mm, `SPEC_HAIR.frontZ`)
  instead of the crown. With no options it is unchanged.
- `sitsOnSpec` also reports the fringe's front, and counts a hair as on Spec when its crown or its fringe is where
  HairDeck's are, so a hair placed by its fringe isn't placed again.
- `fitAtLimit(fit)` and `betterPlacing(crownFit, frontFit)`: the fringe only when the crown's fit found no scalp, or
  stopped at a limit and the fringe's leaves at least 5 points less inside; otherwise the crown.
- `placeAndFit(points, field)` does both in Spec's coordinates (the check uses it). Fit to Head (`App.vue`) fits by the
  crown, and when it was placed off the body, by the fringe too, and keeps one by `betterPlacing`. Its message says
  "by the front of its fringe" when it took it.

**Checked.**
- `check-sculpt.mjs` checks the ponytail now: placed by the front (`expect.anchor`), ×0.517, 85 % → 22 % inside,
  facing front (−195 mm below the chin), 57 points in the face window (what is left of the bust, at most 70). The
  other three keep the crown and their numbers.
- In the built page (5185): the ponytail's hair-only sculpt was placed by its fringe, 87 % → 18 % inside (up to
  15 mm), the tail behind the head seen from the side. The sweep was placed by its crown, 70 % → 9 %.
- HairDeck's hairs still count as on Spec and aren't moved.
- 4 more tests (`tests/onSpec.test.js`: the fringe anchor and not placed again; a fit at a limit; the choice; the
  crown kept when it fits, and with no head). A synthetic tie took over the sizing band, so the real ponytail is
  covered by `npm run check`, not a unit test.
- 371 tests; `npm run check` no false; vue-tsc 13; the sample's and run 2's items unchanged (`85afd55a6e9973e9`,
  `faae8408c96325a1`).

**Not done.**
- The ponytail's depth ends at the fit's 90 % limit by the fringe too. The tie does raise the top: over the middle of
  the head the hair's top is 188 mm above the bone, the tie's 229 (HairDeck's ponytail: 222 and 243), so the head part
  sits about 32 mm low and the fit's 30 mm move up hits its limit. Taking the top over the head (a column 8–16 cm
  behind the fringe's front) fixes the height (the fit's move up 2 mm) but then the sizing band takes in the tail's
  start behind, so it comes out small (×0.443) and ends 23.5 % inside against 21.8 %; sized by width alone, 18.8 %
  with its depth and forward move at their limits, and the ringlets and sweep worse. At most 3 points on one sculpt,
  so not changed (2026-12-05, the same day).
- A bun or tie that isn't at the back (on top, or to one side) hasn't been tried.
- A mesh that really is turned is still not turned.

### A profile lock's mesh budget: points round it and its loop length (H2-22, 2026-12-05)

**What.** H2-22 asked for radial and along-the-curve segments per lock. A profile lock had neither: the points round
it were its profile's (Quad 4, Triangle 3, Circle 8, Half circle 6), so a round lock was as round as its octagon, and
its loops were as far apart as its group's loop length said (9.4 mm by default), for every lock in the group alike.
Now a profile lock can carry `seg: { split, step }` (`core/segments.js`), both optional; without it the lock meshes
exactly as before:
- **Split curved edges** (1–4): each curved edge of the profile is cut into that many along a cubic through its
  neighbouring points, so a round lock comes out rounder. A point where the outline turns more than 55° (in any of
  the three profiles) is a corner, and an edge between two corners stays straight and uncut: a Quad doesn't change.
  The drawn points are kept, so the three profiles stay in step, and a mirrored lock is the exact mirror image.
  Fewer points than drawn: remove them in the profile, which has been editable point by point since phase 4a (the
  Profile editor; §5's H2-18 row said otherwise and is corrected).
- **Loop length** (2–40 mm): this lock's own, in place of its group's (closer on bends, as before). Reset gives back
  the group's, which drops the setting.

Both are in the lock's panel, under **Mesh**, and in the many-locks panel (one undo step for all; braids, which make
their own strands, are left alone). Wall locks take their points across from their curves and walls (`segs`, as
before), flat locks from their own settings; neither changed.

**The finding.** A thin round lock split loses points when converted: the group's stitching (which joins the loops of
locks that meet) welds anything within 4 % of the loop length, 0.38 mm by default, and 32 points round a 1 mm lock
are 0.2 mm apart. The lock's own weld and the group's stitching now leave a budgeted lock's vertices alone (only its
point tip is welded, where they coincide); profile locks share loops with no other lock. Locks without a budget are
welded as before, which already merges a few points near the tip of a thin lock (129 → 125 on a 1 mm round lock).

**Checked.**
- 11 tests (`tests/segments.test.js`): corners and curves on the presets; the split keeps the drawn points and puts
  the new ones near the circle (over 0.95 of its radius); a Quad and the flat side of a Half circle uncut; a mirrored
  profile and a mirrored lock (baked) the exact mirror images; no `seg`, the mesh unchanged; split ×4, 8 → 32 points
  round with the same loops, half the loop length 1.6 times the loops; a thin lock keeps every vertex but its tip
  converted; many locks set and read together, the group's length dropping the setting, the limits; saved, opened
  and checked (`segProblem`); one undo step in the editor with a braid left alone; a mirrored, split lock exported as
  a `.vrmxw` the reference checker passes.
- In the built page (5185), on the sample: its round side lock split ×4 took the hairstyle from 1,671 to 3,791
  vertices, "×4 · 32 points round"; ×3 and a loop length typed as 4 (read as mm) to 5,295; two undos back to 1,671.
- 382 tests; `npm run check` no false; vue-tsc 13; the sample's and run 2's items unchanged (`85afd55a6e9973e9`,
  `faae8408c96325a1`).

**Not done.** Fewer points than drawn as a setting (the profile does it by hand); a budget per lock for wall and flat
locks; a mesh budget for the whole hairstyle that sets the locks to meet it.

### Graphs along a flat lock: width and twist (H2-17, 2026-12-05)

**What.** H2-17 asks for width, depth and twist as curves along a lock. Profile locks have had them since B10; a flat
lock (a ribbon) had only its anchors' widths and rotations, eased between anchors, and its tip narrowing. Now a flat
lock can carry `along: { width, twist }`, the same graphs and named shapes as a profile lock's (`core/along.js`):
`ribFrame` (`core/ribbon.js`) multiplies the width at each point by the width graph and adds the twist graph's
degrees to the rotation, after the anchors' values are eased and smoothed and before the tip narrows. A flat strip
has no depth, so it takes no depth graph: the document check refuses one, and the panel shows Width and Twist only.
Everything built from the strip follows, because it all goes through `ribFrame`: the mesh, split tips (B9), and
**Curves and a wall** (the converted curves keep the taper). A mirrored group's flat locks twist the other way round,
as profile locks do.

- **One lock:** Along the lock in the flat lock's panel, above Curves and a wall.
- **Several:** the many-locks panel's Along reaches the flat locks among the selected locks too (width and twist; depth
  reaches the profile locks only, which its caption says), in one undo step; with only flat locks selected it shows
  for them alone.

**Checked.**
- 8 tests (`tests/flatAlong.test.js`): no graph, the mesh unchanged; Taper, the root as it was and the end at 35 %,
  the mesh's last row under 40 % of its first; Half turn, the root as it was, the end turned 180° and about 90°
  halfway; split tips narrowed by Taper; Curves and a wall keep the taper; a baked mirror copies the width and
  negates the twist; saved and opened, a depth graph and a one-point graph refused; in the editor, a width shape on a
  flat and a profile lock together (2), depth on the profile lock only (1), each one undo step.
- In the built page (5185), on the sample: a crown curve made a flat lock showed Along the lock with Width and Twist
  tabs and no Depth; Width › Taper and Twist › Half turn set `along` ("Width: Taper", "Twist: Half turn"), and two undos
  took them away and two redos back. With that flat lock and a profile lock selected, the many-locks panel showed
  Width, Depth and Twist and "The 1 flat lock takes width and twist; a flat strip has no depth.", and Width › Swell
  set both locks in one step.
- 390 tests; `npm run check` no false; vue-tsc 13; the sample's and run 2's items unchanged (`85afd55a6e9973e9`,
  `faae8408c96325a1`).

**Not done.** Graphs on wall locks (their width is the gap between two curves, so a graph would move the curves);
saved shapes of your own.

### The design pass: VRMX Studio's layout (2026-12-05)

**What.** The hair editor moves into VRMX Studio, so it now has Studio's workspace instead of the floating glass
panels it had taken from the example tool. The measurements come from `VRMXStudioKit` (`WorkspaceTheme`, `ContentView`,
`ToolRail`), and the operator chose the layout ("Studio: rail left, panels right", as the Hair Designer note in
VRMX Studio Notes says):

- **Tool rail**, 44 px at the left edge, with 30 × 28 slots in Studio's selected blue-grey. Each slot is a group showing
  the tool in use or last used: Select/Move, Draw, Loop guide/Scissors, Brush/Twist and Place. A slot with more than one
  tool has a corner mark, and a hold or right-click opens its flyout, as in Studio. Keys are unchanged. Wall, Weld and
  Crown were actions, not tools, and have left the rail.
- **Options bar** across the top, with the active tool's settings:
  - Draw: Draw on, Layer, Keep outside the body.
  - Select and Move: Proportional editing, Reach, Falloff, Along the locks, Hold the roots.
  - Brush: Move, Smooth, Inflate (and Select Cards on a generated hair), Size, Strength, Hold the roots.
  - Twist: Weight and Size.
  - Place: Move, Turn and Size handles, Fit to head, As it was made.

  The view's controls sit at its end: Workspace, Walls/Mesh, Show walls, Try on. Below 860 px they come first instead.
- **Viewport** in its own place between the rail and the dock, so the head no longer has to be shifted to sit between
  two panels (`--hs-left`/`--hs-right` are now 0). The view cube is at its top right.
- **Dock** on the right: the outliner over the properties.
  - The left edge drags the dock's width (222–420 px), and the line between the two drags the outliner's height.
  - The outliner folds away with its chevron, which gives the properties the whole height.
  - All three are remembered on this computer.
- **Task bar** at the viewport's foot (Studio's contextual task bar). It says what is selected and offers Wall, Weld,
  Mirror, Delete and Select none; in Try on it is Try on's bar, as before.
- **Status bar**, 24 px: the tool and selection, the workspace and display, the mesh budget (which was a floating
  readout), and the hint or message on the right.
- **Colours:** Studio's neutral greys and the system blue (`#0a84ff`) replace the purple greys and the cyan. Studio's
  AccentColor asset sets no colour, so its accent is the system's. The system font replaces Inter.

**Recommended changes, each from this module's sessions.**
- **Fewer duplicate controls:**
  - Wall, Weld and Crown were each in two or three places (rail, icon row, outliner).
  - The Walls/Mesh switch was in two places (Edit mode and the icon row).
  - Mirror was in three (outliner, icon row, group panel).

  The floating icon row is gone. What it held is in the menus, the outliner and the task bar.
- **The Brush tool no longer hides the selection.** Brushing locks used to replace the whole properties panel with
  "Brushes on locks". Its settings are now in the options bar, so the lock being shaped stays in view.
- **Parts of long panels fold away.** Choosing a width shape for a flat lock (H2-17) meant scrolling past the Profile,
  Mesh, Braid, Curls and Waves controls. These now fold away under their headings:
  - one lock: Profile, Along the lock, Mesh, Braid, Curls, Waves, Twist;
  - many locks: Tips, Mesh, Waves, Length;
  - the generated hair: Look, Fit, Fit to scalp, As locks, Brushes, Cards, What it holds.

  A folded part stays folded on every lock. Its controls stay in the page, so their ids still answer.
- **The split tip row has a name.** The row "Off 2 3 4 5 6" under a flat lock's Tip had none, and was misread as the
  Tip itself in the H2-17 check. It is now headed "Split tip".

**Checked.**
- In the built page (5185), the layout looked at 1440 × 900, 1024 × 768, 800 × 900 and 375 × 812. The controls were
  exercised at 1440 and at the pane's own size:
  - the rail's flyout picks Move, and the slot then shows it;
  - a hold of 450 ms opens a flyout too, and a click outside closes it;
  - X picks Scissors, a tool behind a flyout;
  - each tool's options appear in the bar, and Reach typed as 50 reads back as "50 mm";
  - with Brush on the locks, the properties still showed the selected lock;
  - folding Curls kept it folded on another lock;
  - Along the lock folds away, with its shape list still in the page;
  - one lock lists seven folds (Profile, Along, Mesh, Braid, Curls, Waves, Twist) and two locks list five (Tips, Along,
    Mesh, Waves, Length);
  - folding the outliner gave the properties 214 px more;
  - opening an outliner tab unfolds it;
  - the edge drag widened the dock 300 → 362 px and the split drag lengthened the outliner 240 → 320 px, both remembered;
  - the task bar showed Wall, Delete and Select none for two curves, and Mirror for a group, which set "Mirror on";
  - Try on's bar replaced the task bar;
  - the generated hair showed its seven folds, its brushes with Cards, and the Place handles.
- 390 tests; `npm run check` no false; vue-tsc 13; the sample's and run 2's items unchanged (`85afd55a6e9973e9`,
  `faae8408c96325a1`). No change in `core/` or `editor.js`.

**Not done.**
- The Mac app's own SwiftUI rail and options bar: this is the web module following them.
- Light mode, which Studio's workspace doesn't have either.
- A flyout for the options bar's overflow on narrow screens: it scrolls instead.

### The hair-only reference through Gaea (H2-1, 2026-12-05)

**What.** The last part of H2-1: a one-step "hair-only reference". Reference › Hair-Only Picture through Gaea, or the
block under the drops in the outliner's Ref tab, sends the front picture to the local Gaea's `image.edit` with Klein 4B
and the wig instruction that `scripts/gaea-hair.mjs --prep wig` uses (768 × 1024, seed 1). The wig sheet that comes back
replaces the front picture, with its white background cleared, so the plane shows the hair and not a white card. With
no front picture the button picks one first. Then:

- **Another seed** draws it again from the same picture with the next seed.
- **As it was** puts the picture it came from back.
- **Cancel** stops the job in Gaea (a DELETE; the job shows as purged).

The picture it came from is kept for this session only. The hair-only picture is an ordinary front picture, so the
project keeps it. Gaea's address (default `http://127.0.0.1:17630`) is kept on this computer, never in the project.

**Gaea's side.** A page could not call Gaea until Gaea 1.15.0 (asked as AB-A-0384, answered the same day on
media-engine-spec 0.18.0's CORS, AB-A-0385). The operator allows a page's origin in Gaea › Settings › General › Browser
origins, or with `gaea origins add <origin>`. Native callers such as the scripts send no origin and are unaffected. On
this Mac `http://127.0.0.1:5185` was allowed and `http://127.0.0.1:5180` was not.

**The code.**
- **`src/gaea.js`** holds the MES client, the step and both Klein instructions. The client does the upload, the job,
  the polling, the output and the cancel. The script now imports the instructions from there, so the page and the
  script send the same words. `fetch` is passed in, so the tests stand in for Gaea.
- **Before sending,** it checks that `image.edit` offers `klein-4b`, and refuses a picture over the engine's
  `max_upload_bytes` or one that isn't PNG, JPEG or WebP.
- **Refused or not running.** In a page, a refused origin and a Gaea that isn't running fail alike, as a
  `TypeError`. A `no-cors` request to `/mes/v0/engine` tells them apart, because it resolves whenever anything
  answers. So the message says either "start Gaea" or "add this origin in Browser origins".
- **`clearBackground`** is a flood fill from the picture's edges through near-white pixels, with a soft fringe. White
  enclosed by the hair (the empty face, shine, white hair) is kept.

**Checked, in the built page on 5185 against the operator's Gaea 1.15.0.** The test picture was one of our own, made
with Z-Image Turbo for the test and kept in the git-ignored `work/gaea-page/`. Its subject is a waist-up figure in a
park with long wavy auburn hair and a hair clip.

| Check | Result |
|---|---|
| Upload, job, polls and output, from the page | 15 s the first time, 11 s after |
| The wig sheet | 768 × 1024; 65 % of it cleared, the face area kept white, the hair clip kept (the instruction keeps ornaments) |
| Another seed | gave seed 2 |
| Cancel during a run | the front plane unchanged, the job purged in Gaea |
| As it was | put the original back |
| Pick a picture… (no front picture) | ran on the picked file |
| Address with nothing listening | "Nothing answers at …" |
| Address of a server without CORS (5180's static server) | "add it in Gaea › Settings › General › Browser origins" |
| A bad address | refused |
| Address emptied | went back to the default |

**Tests.** `tests/gaea.test.js` (5) covers:
- what is sent: the headers, the upload, the job exactly;
- the job followed to its end;
- not offered, too big, not a picture, and a failed job;
- refused and unreachable told apart;
- the cancel's DELETE;
- the background clearing.

The full checks: vitest 395 passed, vue-tsc 13 (the baseline), `npm run check` with no false checks, the sample hashes
unchanged (`85afd55a6e9973e9`, `faae8408c96325a1`).

**Not done.**
- An https page (vrmxstudio.com) calling 127.0.0.1.
- Safari.
- Other Klein steps from the page: the clean step with its colour check.
- HairDeck itself from the page: the picture, the box and four seeds, then Open Generated Hair. That is the step
  GAEA-STEP.md's "What the app will do" describes.
- The source picture is not kept across a reload, so Another Seed starts again from the hair-only picture after one.

### Strand lines in the item's texture (H2-11, 2026-12-05)

**What.** Materials › Toon look › **Strand lines** (off to start) draws darker lines along every lock, in the item's
colour texture and, when a group has a shade of its own, in its shade texture. Two settings:
- **Lines** (1–12, 5 to start): how many lines across each lock.
- **Darkness** (5–60 %, 25 % to start): how dark the darkest line is.

They are saved as `look.strandLines` and `look.strandDepth`. With no lines the item is written as before, so the
sample hashes hold.

**Why the texture.**
- **It survives a recolour.** The studio recolours hair by blending onto its textures by overlay (EDITS §3.2), so the
  lines keep their contrast.
- **Every MToon app shows it**, and Try On and Mesh mode with the item's look use the same GLB as the export.
- **Vertex colours were the route for clump and nape shading, and they're out.** VRMC_materials_mtoon 1.0 says
  "vertex colors are ignored". three-vrm multiplies them anyway, so our engine and other apps would disagree.

**How.**
- **The band.** With strand lines on, each group's band in the colour atlas is 32 columns wide instead of 8. The
  columns carry the lines (`strandColumns` in hair-locks' `glb.js`): evenly spread, each nudged and darkened by a fixed
  pattern, so an item is the same every time it is written.
- **The middle stays plain.** The band's two middle columns stay at full colour, because the crown and the scalp cover
  sample there.
- **The shade texture** takes each column's line by the same share. The rim texture widens to match but carries no
  lines.
- **Where U runs.** A wall lock's U runs across the whole lock and a flat lock's across its width, so the lines lie
  along them. A profile lock's U runs round its ring, and the seam's strip ran from 7/8 back to 0, which would squash
  every line into one strip. With strand lines on, its U folds 0 → 1 → 0 round the ring (rig.js): no strip is wider
  than its neighbours, and the lines show mirrored on the two halves.
- **Tips.** A welded tip fans from one point, and its lines meet there.

**Checked.**

| What | How | Result |
|---|---|---|
| Recolour | vrmx-core's `overlayColour` on the atlas, hair `#1f1f1f`, `#5a4036` and `#e8d6a0`, each recoloured to `#202020`, `#808080`, `#ff4060` and white | a line stays at 0.75–0.80 of the plain colour, except light hair recoloured to white, which turns every light pixel white, lines included |
| Item size | the sample hairstyle and run 2's | +48 KB (+22 % and +8 %): `encodePng` stores without compression |
| Built page, on 5185 | run 2's bob in Mesh mode with the item's look | invisible at `#1f1f1f`, fine strands at `#a0683c`, and the same in Try On; the test changes undone afterwards |

**Tests.** `tests/strandLines.test.js` (7):
- the columns (fixed, middle plain, the darkest at 75–84 %);
- the look only with a line or more;
- the item unchanged with none;
- the colour and shade textures darkened by the same share;
- the profile lock's seam folded (7/8 → 2/8);
- validation (a whole number, at most 12), and an item the reference checker passes;
- the crown's and scalp cover's sample plain.

The full checks: vitest 402 passed, vue-tsc 13 (the baseline), `npm run check` with no false checks, the sample hashes
unchanged.

**Not done.**
- Clump shading (darker where a lock is covered) and nape shading: not in vertex colours (above), and the atlas gives
  every lock of a group the same texels, so there is no place to bake them per lock. It needs a texture laid out per
  lock.
- Compressing the item's textures.
- Lines on a wall lock are spread over the whole lock, so a wide curtain's lines are far apart. A count per wall is
  the next step if that shows.
- Found while looking at the lines in a mid colour: run 2's two face-framing side locks sank into the eye sockets,
  showing as hair-coloured wedges in the eye whites (BEST-PRACTICES, "Check the eyes"). They were moved out and back by
  hand in that project. The editor has no check for it: the head field sees the socket as a dent, so Fit and Keep
  outside miss it. An eye check (rays over the eye whites from several angles, as used to find and clear these two) is
  to do. *Done the same day: the eye check, below.*

### The eye check: hair inside the eye sockets (2026-12-05)

**What.** Meshes › **Check Hair in the Eyes** names and selects the locks lying inside an eye socket. **Move Hair Clear
of the Eyes** moves them out, as one undo step ("Move Hair Clear of the Eyes").

**Why.** The strand lines showed run 2's face-framing side locks inside the eye sockets (above). Nothing in the editor
could see it: the head field puts the head's surface at the eye white, so Fit to Head, Fit to Scalp and Keep outside
take the socket for a dent.

**How** (`src/core/eyes.js`, plain maths):
- **The eyes.** `stage.eyeParts()` hands over the eye whites, irises and face skin as triangles in head-bone space,
  found by their materials' names (VRoid's EyeWhite, EyeIris, Face_00_SKIN). It is null for a head without them (the
  clay head), and the page says the check can't run.
- **The check** (`eyeCheck`). From seven angles round the head (−40° to 40°), parallel rays 0.5 mm apart cover each eye.
  A ray that reaches an eye white or iris the skin doesn't hide counts every hair face within 6 mm of the eye along it:
  in front, the lock is inside the socket (legitimate fringe lies 14–18 mm in front); just behind, it is inside the
  eyeball, which no hair should be either. Counting behind too means sinking a lock into the eye can't read as clear.
  Every face in that band counts, not only the nearest, so a fringe in front doesn't hide a lock in the socket. Each
  face says what made it (convertDocument's `src`): a curve, a wall's two curves (named by both), a crown or a scalp
  cover (named, can't be moved). A mirrored group's faces name the original curve. A lock counts when it meets 2 rays
  or more at some angle.
- **Move clear** (`clearEyes`). Each named lock's anchors at eye height (the eye whites' height, 4 mm more each way,
  tapering to nothing over 20 mm; never a curve's root) move out to the side and back, 2 mm more each round while the
  lock still meets an eye, at most 20 mm. A lock that going back hasn't helped after three rounds goes forward instead.
  Moved anchors are kept 2 mm off the head (the scalp field, as the brushes use). Locks a move uncovers join in. The
  whole document is converted and checked again each round, so a shared anchor's effect on a neighbour is seen.

**Checked**, on run 2's bob on 5185. Reloaded, the project had the two side locks where they were before the hand fix
(above): in the same places, and the same counts from the front.

| What | Result |
|---|---|
| The check | Curve 16 and Curve 40 (the two side locks), from all 7 angles, 2–5 mm in front of the eyes' outer corners. It took 0.2 s |
| The hand fix applied again, for comparison | nothing in front of the eyes (one ray at −40°), but both locks up to 6 mm behind the eye whites' outer corners, inside the head: the check names both (5–27 rays at 0°, ±25°, ±40°). Undone |
| An independent test (perspective rays from the camera at front, triangle by triangle in world space, its own code) | agreed: 105 rays of the right eye and 10 of the left from the front, the skin open over them |
| Move clear | Curve 16 12 mm out and back, Curve 40 14 mm, 4 anchors; the check clear at every angle. 0.7 s once the head is measured; 9 s the first time, which measures the head |
| The independent test after | 0 rays at −40°, −25°, 0°, 25° and 40°, both eyes |
| Screenshots, front and 35° | both eyes whole, the outer corners and eyelines showing |
| Undo, then move clear again | the same moves, the same message |
| Reload | the move kept (autosaved); the check clear |
| A head without eye whites (`eyeParts` stood in as null) | the message says the check needs a head with eye whites |
| From the side | the locks' line smooth; the side silhouette unchanged to the eye |

**Tests.** `tests/eyes.test.js` (8), on a made-up face (a skin plane with two openings, the eye whites 5 mm behind):
- a lock 3 mm in front of an eye is named, with its curve, the eye and the gap;
- hair 2 mm behind the eye white is named too;
- a fringe 15 mm in front, and locks on the temples beside the eyes, read clear from every angle;
- a mirrored profile lock (convertDocument's faces) names its own curve for both eyes;
- a wall lock is named by both its curves, and move clear moves both;
- a scalp cover in a socket is named, can't be moved, and move clear says so;
- move clear moves the eye-height anchors (out, kept off the head, tapered), leaves the root and the document alone, and
  the check agrees afterwards;
- move clear says so when it can't clear within its reach.

The full checks: vitest 410 passed, vue-tsc 13 (the baseline), `npm run check` with no false checks, the sample hashes
unchanged.

**Not done.**
- Only yaw angles: no look from above or below, where a fringe over the eyes might show differently.
- The 6 mm band was measured on Spec. A head whose eyes sit deeper or shallower may want another.
- Moves are straight out to the side and back. A lock that clips from in front of the face goes forward instead, which
  can't be right for every hairstyle, so it says what it did and undo takes it back.
- The check runs on demand, not while editing or before export.
- The taper goes by height (20 mm). Where a lock's anchors lie further apart than that, only the anchors at eye height
  move (two on run 2's side locks), so the bend is shorter than a hand move over more anchors would give.
- `eyeParts` leaves out materials named for an outline (Spec's skin carries an outline pass over the same triangles,
  which counted the skin twice).

### The line's thickness: thinner at the tips and by group (H2-27, 2026-12-05)

**What.** Materials › Toon look › Outline gains **Line at tips** (10–100 %, 100 % to start): how wide the line is at each
lock's tip against its root, thinning from 30 % of the way along. **Line weight by group** shows a slider per group
(25–100 %), for a lighter line on whole groups. Both are undo steps ("Line at tips", "Line weight").

**Why.** H2-27 asks for "silhouette and overlap thickness". MToon draws its outline one width everywhere, and B22 left
this open.

**What MToon can carry.** MToon can't tell a silhouette from one lock lying over another as the view turns. What it
has is `outlineWidthMultiplyTexture`: a texture that scales the line, read in the vertex shader through the item's own
UVs (three-vrm on WebGL and on WebGPU, the green channel). Those UVs are the colour atlas's: a band per group, V from
each lock's root (0) to its tip (1). So the line can thin along every lock, and per group, but not per lock and not per
view. The two together stand in for the requirement: tips thin like an inked line, and the groups that lie in front
(a fringe, accents) can be set lighter than the outer layers that make the silhouette. **H2-27 stays Partly.**

**How.**
- `look.outlineTip` (0.1–1) and `group.line` (0.25–1, lighter only). The outline's width stays the widest line.
- `lookForItem` gives the writer a `lineWidth` (the weight by group, `lineAlong` for the taper) only when the outline is
  on and something thins. hair-locks' `writeHairGlb` then writes a `_line` image laid out as the colour atlas
  (`bandAtlas`, linear bytes, `atlas.band` wide, so strand lines' 32-column bands line up), after every other texture,
  so the others keep their indices.
- Without either setting, the item is written byte for byte as before.
- A baked mirror keeps its group's weight; elements copy the whole group.
- Edge lines (B24) sit at the tips, so a strong taper thins them too.

**Checked**, on run 2's bob on 5185, a 2 mm outline from the front, pixels changed against no outline:

| What | WebGPU | WebGL (`?renderer=webgl`) |
|---|---|---|
| Full width | 13,985 | 13,705 |
| Line at tips 10 % | 8,689 | 8,317 |
| The generated fringe at 25 % | 12,543 | |
| Every hair group at 25 % | 5,753 | 5,388 |

- **30 changes of Line at tips** in Mesh mode: the renderer's geometries and textures stayed at 58 and 24.
- **Screenshots** with the hair briefly coloured light: at 20 %, the heavy black lines at the lock tips thin to
  hairlines while the line up each lock stays.
- **The page:** both controls typed into, and each read back as one undo step; a group's reset clears its weight.
- **Worn by VRMX Core** (`check-item.mjs`, `lineWidthWorn`, new): the coloured strands, with the tips at 30 % and the
  first group at half weight, wear the width texture on the character. Its first band reads 128 at the root and falls to
  38 at the tip. The outline is still 0.8 mm wide, and the other items wear no width texture. `checkItem` finds nothing.
- The test project was put back as it was (no look, its colours).

**Tests.** `tests/lineWidth.test.js` (7):
- the look's value only with the outline on and below 100 %;
- the taper's shape;
- the texture laid out band by band and row by row, last among the textures;
- nothing new written without the outline or with nothing thinned, and the shade, rim and matcap indices unchanged;
- the same layout as the colour atlas's 32-column bands with strand lines on;
- both values kept through saving and opening;
- validation, the weight kept by a baked mirror, and an item the checker passes.

The full checks: vitest 417 passed, vue-tsc 13 (the baseline), `npm run check` with no false checks (`lineWidthWorn`
new), the sample hashes unchanged.

**Not done.**
- A line per lock: the atlas gives every lock of a group the same texels, the same block clump shading hit (H2-11).
- A line that thickens at the silhouette as the view turns: not something MToon carries.
- A starting weight per group (lighter for a fringe by default), and a line weight per layer (H2-15).

### Colliders in the eyes (H2-12, 2026-12-05)

**What.** The spring colliders gain a short capsule lying in each eye opening, on the head's collider set, so a lock that
swings across the face is pushed off the eye rather than through it. Try On reads 9 colliders where it read 7; the
Colliders button and the Export dialog's switch turn them on and off with the rest.

**Why.** The user asked for one after the eye check (above). Springs only move hair, so the check and Move clear deal
with hair that rests in an eye; the capsules are for hair that swings there.

**How.**
- `EYE_CAPSULE` in `src/core/colliders.js`: Spec's left eye in head-bone space, the axis from 34 to 52 mm out at the
  opening's height (1.430 m up worn), sloping 11 mm back as the face turns, 12 mm round; the right eye's is its mirror.
- Fitted by a search over the axis and radius on Spec's mesh (the eye white and the face skin round the eyes): the
  widest capsule for which hair 2 mm off the skin, anywhere round the eyes, stays outside it. It covers the middle of the
  opening (1.418–1.442 m), and points 3 mm in front of the white there are inside it. The corners are left to each
  joint's own hit radius (2–6 mm on a lock), which adds to the capsule's.
- Another head takes it by its box, each axis scaled with the head along it, as the head's spheres are.
- `hitRoom` already counts every collider, so a joint resting in an eye has its radius cut to the least (2 mm) and is
  pushed out of the capsule when worn. Clear the eyes first.

**Checked.**
- Try On on 5185, held still: the two capsules are where they were fitted, (±34, 1430, 50) to (±52, 1430, 39) mm,
  12 mm round, read back from three-vrm's own colliders. Show Colliders drew nothing at all, for any collider: its
  wire lines don't test depth, and among the opaque meshes the head and body were drawn over them. They are now drawn
  last (`stage.js` showColliders), and from the front each eye's capsule rings its eye (WebGPU and WebGL; 35,053 pixels
  changed against the helpers hidden, on WebGL).
- The sample and run 2's bob worn on Spec: no joint inside an eye capsule (the nearest 27.1 and 9.7 mm off it), and
  none of their hit radii set by the eyes.
- Bytes: the sample's export changes only by the two colliders. With `eyes: false` it is byte for byte as before
  (85afd55a6e9973e9 and faae8408c96325a1). With the eyes it is 39ad51481be06810 and 23867ee918cc472c, 220 bytes more.

**Tests.** `tests/colliders.test.js` (5 more):
- two capsules on the head, mirrored, short, none with `eyes: false`;
- a bigger head's box carries them with it;
- on Spec, hair 2 mm off the face is outside both, and 3 mm in front of the middle of each eye white is inside one;
- a joint resting in an eye narrowed to the least, a fringe 15 mm in front left alone;
- in the item on the head node, every spring colliding with them, and VRMX Core's `checkItem` passing it.

The full checks: vitest 422 passed, vue-tsc 13, `npm run check` with no false checks.

**Not done.**
- Fitted on Spec and scaled by the head's box: a head whose eyes sit otherwise (wider, higher, rounder) isn't measured,
  though the eye check's own eye parts could place them.
- Swinging hair kept out of the eyes wasn't measured in Try On; three-vrm's capsule collision is taken as it is.
- A setting to leave the eyes out on their own (hair meant to swing across the eyes).

### Graph shapes of your own (H2-17, 2026-12-05)

**What.** Along the lock gains **Save Shape**, with a name box beside it, and **Delete Shape**. Save Shape keeps the
graph shown (width, depth or twist) under a name. It is listed under **Your own**, below the built-in shapes of that
channel, in every Along the lock panel: one lock's, several locks', and a flat lock's. Picking it puts it on the
selected locks as one undo step ("Width: My clump"), as a built-in shape does. Delete Shape asks first and takes the
shape shown away; locks that use it keep their graph.

**Why.** H2-17 asks for "named shapes … to start from". The built-in ones were all there was, so a graph tuned on one
lock had to be drawn again on the next hairstyle.

**How.**
- `core/along.js`: `withOwnShape`, `withoutOwnShape`, `cleanOwnShapes`, `ownNameProblem` and `OWN_SHAPES` (24 per
  channel, names up to 40 letters). The shapes are kept as `{ width, depth, twist }`, each `{ name: graph }`.
- A saved graph is tidied as `setAlong` tidies one. A name the channel's built-in shapes use is refused, so a built-in
  shape always reads as itself. "Taper" is free for depth, since it is width's. Saving a name again replaces its shape.
- `src/ownShapes.js` keeps them in this browser's local storage (`vrmxa-hair-editor:along-shapes`), shared by every
  panel open. Read back, anything that isn't a valid graph or name is dropped, not repaired. Blocked storage keeps them
  for the visit and says so.
- They are kept apart from the hairstyle and the project, as your own presets are (B14). The item and the sample hash
  as before.

**Checked**, on 5185:
- A four-point width graph on one lock saved as "Test clump": listed under Your own and shown as the lock's shape.
- Picked on another lock: one undo step, "Width: Test clump", the same graph.
- After a reload it was still listed. Picked again, then Delete Shape: gone from the list and from storage, while the
  lock kept its graph.
- Undo put the test project back.
- Laid out at the panel's width: Even and Delete Shape on a row, the name box and Save Shape below.

**Tests.** `tests/ownShapes.test.js` (6):
- saved tidied, without changing what it was given;
- replaced under the same name; built-in names, blanks, long names and unknown channels refused;
- the number per channel, a replacement still allowed when full;
- only valid shapes read back, and deleting by name;
- put on a lock and kept there after the shape is deleted;
- read back on the next visit, and kept for the visit when storage is blocked.

The full checks: vitest 428 passed, vue-tsc 13, `npm run check` with no false checks, the sample hashes unchanged
(39ad51481be06810 and 23867ee918cc472c, since the eye colliders).

**Also fixed: Show Colliders** (H2-12) drew nothing. The helpers' lines don't test depth, so among the opaque meshes
the head and body were drawn over them. They are now drawn last, in `stage.js` showColliders. See "Colliders in the
eyes" above.

**Not done.**
- Your own shapes in the project's ZIP or the `Library/` folder, so they move between browsers and to the Mac app (as
  B14's presets don't yet).
- Renaming a shape (save it under the new name, then delete the old one).
- Graphs on wall locks: their width is the gap between two curves, so a graph would move the curves (above).

### The profile library: offset, your own profiles and hair cards (H2-18, 2026-12-05)

**What.** The profile lock's Profile panel gains three things:
- **Your own profiles.** Save Profile keeps the profile shown (start, middle or end) under a name, in this browser. It
  is listed under **Your own** in the preset list and put on all three profiles as a built-in preset is, one undo step
  ("Profile Crease"). Delete takes the one shown away; locks that use it keep their shape.
- **Offset from the curve** (−100 to 100 %, 0 to start): the profile moved out from its curve or in towards the head,
  a share of the lock's depth, so a lock can sit off the line it was drawn on. One undo step ("Profile offset").
- **Hair card**: the lock built as one flat strip as wide as the profile, lying along the head as a flat profile does,
  with no ends: two vertices a row instead of the profile's four or more. The profile is kept, so turning it off gives
  the lock back. One undo step ("Hair card").

**Why.** H2-18 asks for named cross-sections that can be edited, a vertical offset, and a hair-card switch for
low-cost characters. Only the five built-in profiles and the point editor were done.

**How.**
- `tube.lift` (−1 to 1) is added to each profile point's outward value, so it scales with the depth and the depth
  graph.
- `tube.card`: `tubeRings` uses the profile [−1, 0] to [1, 0]. `tubeMesh` makes one quad a row, with no face from the
  last vertex back to the first and no end caps, facing away from the head's centre: the centre line lies in the card,
  so the ring's centre can't say which way is out. Its colour atlas U runs from 0 to 1 across the card (rig.js).
- `core/profiles.js` (`withOwnProfile`, `withoutOwnProfile`, `cleanOwnProfiles`, 24 profiles, names up to 40 letters,
  3–32 points within ±2, as the editor keeps them) and `src/ownProfiles.js` (`vrmxa-hair-editor:profiles`), the same
  pattern as the graph shapes. `editor.setProfilePoints` puts one on a lock.
- Validation: `lift` within −1 to 1, `card` true or false. A baked mirror keeps both.

**Checked**, on run 2's bob on 5185, all 43 locks profile locks:
- One lock as a card: 6,960 quads to 6,816, 7,224 vertices to 7,126.
- Every lock as a card: 2,208 quads and 3,969 vertices, about a third of the quads. In Mesh mode from the front the
  bob still reads as a bob, its locks thin flat strips.
- Offset typed as 50: 0.5 in the document, one undo step.
- A profile with a point moved saved as "Test crease": listed under Your own. Put on another lock: all three of its
  profiles took it, "Profile Test crease". Deleted: gone from the list and from storage, the lock kept its shape.
- Undo put the test project back.

**Tests.** `tests/profileLibrary.test.js` (8):
- the offset moves every point of a ring the same way, out from the head (in when negative), by the share of the depth
  (0.5 / 0.7 of the Quad's thickness), kept in range;
- a card is one open strip facing away from the head, with no ends whatever its tip and root settings;
- a card is as wide as the profile, with under half the vertices and a third of the faces;
- turning it off gives the same mesh back;
- validation, a baked mirror keeping both, and an item VRMX Core passes;
- your own profiles: rounding, refused names and profiles, replacement, the number, reading back, deleting, and storage
  kept on the next visit or for the visit when blocked.

The full checks: vitest 436 passed, vue-tsc 13, `npm run check` with no false checks, the sample hashes unchanged
(39ad51481be06810 and 23867ee918cc472c).

**Not done.**
- A hair card's texture: it takes the colour atlas as any lock does, not a picture of strands with see-through edges
  (an alpha card), which would need a texture of its own and MToon's cutout.
- Edge lines (B24) along a card's free edges; the outline lines it only where it curves away, as other open sheets.
- Cards for wall and flat locks (a flat lock is already a strip), and one switch for a whole group.
- Your own profiles in the project's ZIP or `Library/` (as your own presets and graph shapes aren't yet).

### Closed loops: a profile lock round a closed curve (H2-9, 2026-12-05)

**What.** A curve's panel has **Close the loop**: the curve's last anchor joins back to its first, and a profile lock on
it goes round with no seam and no ends, such as the ring round a bun or a band across the head. One undo step ("Close
the Loop", "Open the Loop"). It needs at least three anchors, and the switch is greyed out, its reason in its tooltip,
for a curve with a wall, a flat lock or a braid, or one of a crown's curves: those need ends. A loop that loses
anchors below three is opened again, and an anchor welded onto its first is dropped, so an edit can't leave a
hairstyle that won't open.

**Why.** H2-9 asks for closed curves, which V1 had for rings. The document has carried `closed` on every curve since
the start, and the curve code already drew a closing segment, but nothing could set it and a profile lock along one
ended in a cut at the join.

**How.**
- `framesAlong(P, center, { closed })`: the ends' tangent is the one across the join, and the frames are carried round
  as before. Carried round a loop that isn't flat, the frame comes back turned about the tangent (the loop's holonomy:
  3° on the test loop); that turn is taken back evenly along the loop, so the last frame is the first.
- `tubeRings(…, { closed })`: only when the curve's samples come back to their start. The last row (the first again) is
  left out, and `tubeMesh` joins the last ring to the first. The loop has no caps and no tip to narrow.
- Its shape runs out from the join and back: the profiles, radius, rotation, twist weights and along graphs follow the
  share `1 − |2t − 1|`, so the start's settings sit at the join, the end's on the far side, and nothing steps at the
  join.
- A twist follows the same share: Smooth wraps puts its extra loops where the loop turns (`twistRows` with the
  share), and each twist weight lies at two places, out from the join and back (`maskPlaces`), where the Twist brush
  paints it and its dots are drawn. So a twist on a loop turns one way out to the far side and back the other way.
- A loop neither curls nor waves; the panel says so when the lock has curls or waves, which come back when it's opened.
- The group's volume lifts a loop fully all round (it has no root on the head to ramp up from).
- `rig.js`: a loop has no root to hang from, so it is weighted to the head with no spring chain. Its texture V runs from
  0 at the join to 1 on the far side, and back, so the ring is the root colour at the join and the tip colour on the
  far side, and with a thinner line at the tips (H2-27) its outline thins on the far side too.
- `loopProblem(doc, curveId)` says why a curve can't be a loop; `addWall`, `addRibbon` and `splitCurve` refuse a closed
  curve, and so does Make braid. `removeItems` opens a loop left with under three anchors. A disabled switch is drawn
  at 45 % as a disabled button is (`studio.css`). Validation: a loop needs 3 anchors, and a wall, flat lock, crown or braid on a closed
  curve is an error.

**Checked**, on the sample with a ring of six anchors on top of the head on 5185: the switch is on in the curve's
panel with its tooltip; clicked, the curve is closed and Undo reads "Close the Loop". From the top the ring is round,
with no gap or step at the join. On a walled curve the switch is greyed out, "A curve with a wall can't be a loop". In
Try On, seen from above, the ring sits on the crown with no seam, shaded from the root colour at the join to the tip
colour across it, and stays put while the locks sway: the rig has 15 chains and 50 joints with it closed, as the
sample alone, against 16 and 53 with it open.

**Tests.** `tests/closedLoop.test.js` (11):
- the frames come back to the first (under 0.0001° against 3° without), tangent across the join;
- the ring: every edge shared by two faces, no caps, the join's step within the other steps, the first and last rings
  as alike as neighbours, the far side as thick as the join, every face facing out;
- the shape out and back: the start's radius at the join, the end's on the far side, rings at the same share on either
  side the same size;
- an open lock without `closed`, or on a curve that isn't closed;
- a twist by the same share: weights at two places, Smooth wraps' loops only where the far side turns;
- a loop opened when it loses anchors below three, and an anchor welded onto its first dropped;
- on the head without a chain (the open lock beside it keeps its own), V from 0 to 1, an item VRMX Core passes;
- full volume at the join and the far side;
- what a loop can carry, validation, and the editor's switch with Undo and its messages.

The full checks: vitest 447 passed, vue-tsc 13, `npm run check` with no false checks, the sample hashes unchanged
(39ad51481be06810 and 23867ee918cc472c).

**Not done.**
- A twist that turns one way all round (a rope-twisted ring): a loop's twist goes out and back.
- One colour all round: the ring takes the root-to-tip ramp out from the join.
- Closed loops for walls (a closed lock of walls, as V1's rings of curves) and flat locks.
- A braid round a loop (the plaited crown ring the PRD relates to H2-9).
- Curls and waves on a loop, which would have to come round to their start.
- A loop that swings: it is fixed to the head, as a bun is; a ring hanging off the head would need chains.
- Drawing a loop in one go: draw the curve, then close it.

### Curls that lie flat (H2-8, 2026-12-05)

**What.** Curls gain **Lie flat round the coil** (on for new curls): the profile lies flat round the coil, its width
along the coil and its depth out from the coil's middle, as a ribbon wound round a rod. A flat ribbon can coil without
standing out like a frill. One undo step ("Curl lies flat", "Curl not flat"). While it's on, "Profile turns with the
coil" is greyed out: lying flat already turns the profile with the coil.

**Why.** H2-8 asks for curls that keep a flat profile's width along the lock. The walkthrough's first drill was a flat
profile on a plain curl, rejected as a frill (gap 12, under B11), and a first try then was taken out unseen.

**Finding.** On a straight 29 cm lock with a Quad profile and a 15 mm coil, the profile's width lay on average 0.62
along the coil's radius and 0.58 along its axis without "turns with the coil", 0.63 and 0.57 with it (B11 had 0.55 to
0.6 along the axis): the line's own frames, carried along the coiled path, turn the profile every way round. Lying
flat, 0.001 along the radius and 0.89 along the axis (the rest is the coil's pitch).

**How.** `applyCurlWave` returns, with `curl.flat`, the direction out from the coil's axis at each sample (the base
frame's N and B turned by the coil's angle) and the coil's radius there. `flatTurn` gives each sample the angle about
the line from the carried frame's normal to that direction, unwound so it never jumps a whole turn, eased in by the
coil's radius against the lock's own (none at radius 0, all of it from the lock's radius up). `tubeRings` adds it as it
added "turns with the coil", so rotation, twist and the along graphs still turn the profile on top. Where the coil's
radius is 0 (the root before the coil opens, or a place set to 0) the profile isn't turned at all, so it doesn't spin
where nothing coils. The coil's path and the profile's size are unchanged. A curl saved without `flat` keeps its old shape, so the
sample (whose ringlet has a curl) and run 2's items hash the same; the offset is worked out in the same order as before,
since regrouping it changed the sample's floats.

**Checked** on 5185, a flat ribbon lock (9 mm Quad, 16 mm coil, five turns) beside the head in Mesh mode: lying flat,
the ribbon winds evenly round the coil; turned off ("Curl not flat"), it turns edge-on in places and its width comes
and goes. The follow switch is greyed out at 45 % while it lies flat. With Start and a third set to radius 0, the top
third hangs as a plain flat ribbon, unturned, and the coil below lies flat.

**Tests.** `tests/flatCurls.test.js` (7):
- the width along the coil (under 0.005 along its radius, over 0.85 along its axis) where a plain curl and a following
  one stand out (over 0.5);
- no turn where the coil's radius is 0 (those rings are the plain curl's), flat once it has opened;
- the depth out from the coil's axis, the profile's top side outside;
- the same path and profile size, only the facing changed;
- on for new curls, and a curl saved without it the same as one with it off;
- validation, saving, a baked mirror, and an item VRMX Core passes;
- the editor's switch, one undo step.

`src/samples/generate.js` (Remake the Sample) makes the sample's ringlet without `flat`, as it was made, so the remade
sample matches the one shipped.

The full checks: vitest 454 passed, vue-tsc 13, `npm run check` with no false checks, the sample hashes unchanged
(39ad51481be06810 and 23867ee918cc472c).

**Not done.**
- Flat waves: a wave stays on the line's frames.
- A ribbon wider than the coil's pitch overlaps itself; nothing warns of it.

### The lattice: a cage to bend several locks together (H2-21, 2026-12-05)

**What.** **Lattice** (the selection bar's button, or Curves › Lattice Around Selection) puts a cage round the
selected locks: 3 × 3 × 3 points to start, 2 to 6 on each axis (Across, Down, Deep in its bar). Drag a cage point with
Select or Move and the locks inside bend with it; Shift picks more points, which move together; a click on empty space
lets go of them. Each drag is one undo step ("Bend with Lattice", "Bend with Lattice (2 points)"). **Hold roots** (on)
keeps the locks' roots where they are; a crown's curves and anchors shared with a lock outside the selection always
stay. **Done** or Esc ends it, and so does Try On; the bends stay.

**Why.** H2-21 asks for a cage round several locks to bend them together, its points kept apart from the mesh's
density. Proportional editing (B13) and the Move brush (B5) bend locks by distance from one point; nothing bent a set
of locks as one shape.

**How.**
- `core/lattice.js`: the box round the anchors in head space, padded 12 % (at least 4 mm) and at least 20 mm across
  each way, so a flat row of locks still gets depth; each anchor keeps where it lies in the box.
- An anchor's new place blends the cage points by Catmull-Rom weights on each axis, the ends carried on straight: they
  pass through the points, so a point dragged 20 mm carries the hair at it 20 mm, the hair towards its neighbours
  less, and nothing two points away; between cells it bends smoothly. (Bernstein weights, the usual free-form
  deformation, would move the hair at the cage's centre point only an eighth as far as the point, at 3 × 3 × 3.)
- Only anchors follow the cage: curves, walls and profiles are made through them as ever, so the cage's density has
  nothing to do with the mesh's.
- Each anchor moves by how far the cage moves its place from where the rest cage puts it, so at rest it is exactly
  where it was (the blend alone gives it back only to rounding, which a click without a move would have written).
- The cage is the editor's, not the document's: nothing is saved, validated or converted, and the sample hashes can't
  change. Where the cage last put each anchor is kept; when one is found elsewhere (Undo, a delete, another tool) a
  rest cage is fitted round where they are now, so the next drag starts there with no jump. Opening a file ends it.
- Anchors go through `setAnchors`' path, so a flat lock started between two anchors keeps its root between them, and
  the viewport keeps them off the head as the brushes do, never pushing one out past where it was when the drag began.
- `Viewport.vue` tries the cage's points before the anchors under them; a drag runs on the plane through the grabbed
  point facing the view. A press that misses the cage turns the view as before.

**Checked** on 5185 with real pointer clicks and drags, the sample from the back, the Back group's 8 locks selected
(75 anchors): the bar's Lattice button put the cage round them; dragging its bottom middle point
moved the locks' tips, one step "Bend with Lattice"; a click on empty space let go of the picked point and kept the cage; Esc ended it, the bend kept. Again with the two bottom corners, Shift-picked: dragged up,
both moved 55.3 mm, "Bend with Lattice (2 points)". A drag that missed the cage turned the view. Then, with those two
points still picked, the three counts set to 2 in the bar: the picked points were let go, the cage went to 8 points at
rest, and no undo step was added. ⌘Z with the cage showing took back the two-point bend, and the cage came back as a
square box round the hair (2 × 2 × 2 kept). Hold roots switched off, then a drag of the top corner: one step, and the
roots stayed, since every lock of the sample has its root on the crown's curves, which a lattice never moves. Done
ended it with the bends kept; Curves › Lattice Around Selection on the Fringe's 9 locks put a 3 × 3 × 3 cage round
57 anchors; starting Try On ended it.

**Tests.** `tests/lattice.test.js` (8):
- the weights pass through their points, add to one and give a straight line back, for 2 to 6 points;
- the cage at rest changes nothing, for several counts, a flat row of locks included, and counts kept within 2–6;
- a dragged point carries the hair at it all the way, halfway to its neighbour less, two points away none;
- the editor: fitted round the selected locks, roots held, the tips bent back, one undo step, Undo gives the start back;
- after Undo the cage is at rest round the hair, the rest cage moves nothing, the same drag again gives the same hair;
- a crown's curves and shared anchors held, roots moving with Hold roots off;
- a deleted lock dropped, a file opened ending it, a flat lock's root kept between its ends;
- not saved, new counts at rest, picking.

The full checks: vitest 462 passed, vue-tsc 13, `npm run check` with no false checks, the sample hashes unchanged
(39ad51481be06810 and 23867ee918cc472c).

**Not done.**
- A blank cage that is itself a sheet of hair (the PRD's second kind).
- A cage turned to the locks (it is square to the head), and one kept in the document to come back to.
- Picking a row or a face of points at once, and the move gizmo on cage points: Shift-click each.
- Undo within the cage's own history: Undo takes back the last drag, and the cage comes back at rest round the hair.

### Sketching on references (H2-31, 2026-12-05)

**What.** A **Sketch** tool (K; in the rail's Draw slot, and Reference › Sketch) draws freehand lines in the viewport
to plan a hairstyle before any lock is made. A stroke belongs to the side the view looks from most nearly (front,
back, left, right, top or bottom) and lies on that side's plane through the head's middle, so seen from its side it is
where it was drawn, over the picture and the head. With **Own view only** (on) each side's strokes show only while
that side is the one the view looks from most nearly: the rule drawing uses, so a stroke always shows where it is
drawn, at a three-quarter view too. The options bar has Pen and Eraser (Shift with the pen rubs out too), five colours, three
widths, Show, **Trace into locks** and a clear button for the strokes seen from here. ⌘Z with the Sketch tool takes
back strokes and rub-outs. Trace into locks turns each stroke seen from here into a lock on the head in one undo step,
selects them and goes to Select; the strokes stay, to compare.

**Why.** H2-31 asks for strokes drawn over the front and side pictures to plan the hairstyle before locks are made.
The 2D plane in Draw makes real curves, which the outliner, the rig and the item all take up; a plan has to stay
apart from the hairstyle.

**How.**
- `core/sketch.js`: the sides and their planes, `sideOfView`, `sketchShows` (its side is the view's nearest: one rule
  for drawing and showing; a first version used the pictures' 40° cone, and a stroke drawn at 45° was kept but never
  shown; the plane is never more than 55° off the view, so never edge-on), `simplifyStroke` (Ramer–Douglas–Peucker to 0.6 mm), `makeStroke` (rounded to 0.01 mm, side, colour and
  width checked; a click is no stroke), `readSketches` and `writeSketches`, `strokesAt` for the eraser, `traceStroke`.
- The strokes are the project's: hair.json keeps them as `sketches: { ownView, strokes }` (small, so in the manifest
  itself, not a file of their own); Save Project, the autosave, Open and New Project carry them. They are never in the
  hairstyle document or the item, so neither changes and the sample hashes can't.
- `viewport/sketches.js` draws each stroke as a fat line on the overlay, after the editor's own lines and walls (at
  first a stroke ran under the hair's walls), and checks each frame which strokes face the view. The overlay is hidden in Try On and in the item's picture, so the sketches are too.
- The undo of the strokes is their own, as the generated hair's brush strokes are: ⌘Z takes back strokes while the
  Sketch tool is in use, the hairstyle's steps otherwise. That is why a trace goes on to Select: there ⌘Z takes the
  trace back.
- Tracing: each point is carried along the side's direction to the first surface of the body it meets (`bodyFacing`,
  lifted off it as drawing is); points that miss the body stay on the plane, as the 2D plane's drawing does. The
  points are kept outside the body (B1's `outsidePath` and `outsideCurve`) where Keep outside the body is on, fitted
  with anchors about every 2.5 cm, and added by `editor.addStrokes`: one step, in the drawing layer and group, flat
  locks while Draw makes them.

**Checked** on 5185 with real clicks and drags, the sample from the front:
- the rail's Draw slot (right-click) showed Draw and Sketch; picking Sketch gave its options bar;
- two drags made two strokes (red, then yellow at 8 px), drawn over the head; the hairstyle had no new step;
- from the left (Preview › Left View) neither showed. A blue stroke drawn there and traced made one lock, "Trace a
  sketch into Curve 23", selected, its upper anchors on the back of the head and its lower ones, past the head, on
  the plane behind the neck;
- K picked the tool after a reload. ⌘Z twice took back two strokes. The Eraser dragged across a stroke rubbed it out
  ("Rubbed out 1 stroke"), and ⌘Z brought it back;
- Trace into locks from the front made two locks in one step and went to Select; ⌘Z there gave the hairstyle back as
  it was;
- Reference › Sketch, two strokes, `commands.projectFiles()`: hair.json had both, at 0.01 mm. Reference › Clear All
  Sketches left none, and opening the saved project brought both back;
- turned 44° from the front by a drag: a stroke drawn there was kept as the front's, shown, over the hair, its ends
  projecting back to the drag's ends to the pixel. From below (the view cube's bottom view): kept as the bottom's, on
  its plane, shown; the front's stroke hidden there, shown with Own view only off, and none with Show off;
- with Show off, Trace said the sketches are hidden and made nothing; the bar's clear button took only the stroke seen
  from below ("Cleared a sketch").

Shift with the pen couldn't be checked by hand: the Browser pane's drags arrive without Shift (pointerdown's shiftKey
was false with the modifier given); the Eraser button was checked instead.

**Found on the way.** `npm run check` had stopped at check-generated since the eye colliders (ec6dca4): its
head-inside-the-scalp check read every head shape as a sphere, and the eye capsules have none, so the script threw
before any of the later checks ran. Earlier entries' "no false checks" read its output for `":false`, which a crash
doesn't print. The check now takes the capsules' ends, and the radius check allows the eye capsules' 12 mm. With the
script running again every check is true; `npm run check` exits 0 again, and that exit is what to read.

**Tests.** `tests/sketch.test.js` (9):
- the side of a view (six sides), and showing from it (34° shown, 46° not; drawn at any view, shown there; always with Own view only off);
- the plane and the pointer's ray (meets it, runs along it, meets it behind);
- simplified to within 0.6 mm, ends kept, a straight run to two points;
- kept rounded with a known side, colour and width; a click is no stroke;
- read back without the unreadable ones, ids made unique, written and read the same;
- the eraser's reach (8 px, past an end, only strokes shown);
- traced onto a ball standing in for the head from the front and the left, a point past it kept on the plane;
- kept in hair.json with Own view only, read back the same, none when there are none, never in the hairstyle;
- traced into locks in one step, all selected, undone together, flat locks while Draw makes them.

The full checks: vitest 471 passed, vue-tsc 13, `npm run check` exits 0, the sample hashes unchanged
(39ad51481be06810 and 23867ee918cc472c).

**Not done.**
- Sketching on a reference plane set apart from the head's middle, or on the head's surface itself.
- Picking a stroke to recolour, move or trace alone: Trace takes every stroke seen from here.
- A stroke traced along the head's outline as seen (the back of the head from the side) lands where the surface turns
  away, between the side and the middle; trace from the side that faces the hair.

### The head and scalp: the hairline's outline and the root area (H2-28, 2026-12-05)

**What.** Two ways to say where hair grows on the head.
- **The hairline as an outline of points.** A scalp cover's panel has **Shape the outline point by point**: its three
  hairline sliders (in front, at the sides, behind) become 12 points round the head, every 30°, and a smooth closed
  line through them. With Select, drag a point over the head to move the hairline there; the cover follows. The
  selection bar's Mirror moves the point's mirror with it. Each drag is one undo step ("Move a hairline point").
  **Back to the sliders** drops the outline. The line shows through the head, faint; the points behind the head are
  hidden and can't be picked.
- **The root area.** A **Paint Roots** brush (R; in the rail's brushes slot, and Curves › Paint Roots) paints on the
  head where hair may root; Ctrl/⌘ or the bar's Rub out takes it away. The options bar has Size (3–60 mm), Both sides,
  **From the hairline** (the area above the cover's hairline, or the usual one when there is no cover), **Rooted
  outside (N)**, a clear button, and how much of the head is painted. The area shows as small green dots on the head
  while Paint Roots or Draw is in use, or always with Curves › Show Root Area. Drawing a lock that starts outside it
  says so; **Select Locks Rooted Outside** selects every such lock. The cover's panel has **Root area from this
  hairline** too.

**Why.** H2-28 asks for the head to draw on (done since A1: the Spec head, or a VRM of your own), the scalp's outline
edited, and the places hair may root painted. Three numbers give a hairline that is round and even; a widow's peak, a
side parting's dip or a hairline drawn back at the temples needed more.

**How.**
- `core/scalp.js`: a cover may keep `line`, 12 angles in degrees from the top of the head, the first straight ahead,
  then every 30° to the left. `hairlineAt` runs a closed Catmull-Rom curve through them when they are there, the
  three-number hairline otherwise, so a cover without `line` is made exactly as before. `outlineOf` gives the 12
  points of the three-number hairline (the outline starts where the sliders were), `outlinePoints` and `outlineCurve`
  the points and the line on the cover, `outlineAngle` the angle for a point dragged on the head (10–150°).
  `scalpProblem` checks `line`.
- `core/roots.js`: the area is a grid of directions seen from the head's middle, 36 rows from the top of the head
  down and 72 round (5° each), a cell in or out, kept as hex in the document's `rootArea` (`{ centre, rows, cols, on }`,
  648 characters). `paintArea` sets every cell whose middle lies within the brush's radius on the head, and always the
  cell under the brush, so a small brush still paints. `areaFromHairline`, `mirroredArea`, `rootsHere`, and
  `rootsOutside`, which leaves out a crown's curves (the parting line, the lower connector and the curves between are
  a surface, not locks) and returns nothing while the area is empty.
- The area is the hairstyle's, so it undoes with it and goes into the saved document and the item's copy of it, but
  nothing the locks make reads it: the converted hair is unchanged, and so are the sample hashes. It guides drawing;
  it doesn't stop it.
- A browser drag sends few pointer moves, and the first version painted only the ends of a stroke across the forehead.
  The brush now paints along the way between two moves, every half radius. Those points lie on the chord between the
  two hits, inside the head, and the brush's reach is an angle (its radius over the distance from the middle), so the
  first version of that painted wider the deeper the chord ran; each is put back out at the head's distance (found in
  review after 6ed205c, fixed in the next commit).

**Checked** on 5185 with real clicks and drags:
- the sample, R: the Paint Roots bar ("Nothing painted: everywhere may root"); a drag across the forehead painted a
  band on both sides in one step ("Paint Roots", "1% of the head"); with Rub out, a drag across its middle took that
  part away ("Rub Out Roots");
- From the hairline: "Root Area from the Hairline", 45% of the head; Rooted outside: "Every lock roots inside the root
  area";
- the empty head: From the hairline showed the dots over the top of the head down to the hairline. A lock drawn from
  the cheek said "Curve 1 roots outside the root area …"; Curves › Select Locks Rooted Outside selected it ("1 lock
  rooted outside the root area, selected …");
- a scalp cover, Shape the outline point by point: 12 points on the hairline, a smooth line through them, the back
  ones hidden. One point dragged down the forehead went from 55.6° to 72.7° ("Move a hairline point"); in Mesh mode
  the cover's edge dipped there. With Mirror on in the selection bar, a point on the other side dragged up the head
  went to 39.7° and took its mirror with it (72.7° → 39.7°).
- after the fix for the chord, with Size at 60 mm one drag from temple to temple painted a band about 12 cm wide over
  the front of the head (24% of it), not the whole head; ⌘Z took the stroke back and ⌘⇧Z brought it again;
- Save Project, New, Open: the outline and the area came back the same, and R showed the dots again;
- the bar's clear button ("Clear Root Area"; ⌘Z brought it back), Curves › Show Root Area (the dots stayed with
  Select), Curves › Clear Root Area, the cover's Root area from this hairline ("Root Area from the Hairline") and Back
  to the sliders ("Scalp cover 1's hairline from the sliders", the outline gone and the sliders back).

Ctrl/⌘ with the brush couldn't be checked by hand: the Browser pane's drags arrive without modifiers (as with Shift in
H2-31); the bar's Rub out was checked instead.

**Tests.** `tests/roots.test.js` (12):
- the outline starts from the three numbers and passes through its points, smooth between them, wrapping round;
- the cover's edge follows it; the points and the line on the cover; a point dragged on the head and its limits;
- `line` checked;
- shaped in the editor, a point and its mirror, kept and read back, back to the sliders, all undone;
- the area's hex and cells; the cell a point lies in;
- painted within the brush's reach, rubbed out, a brush smaller than a cell;
- from a hairline, mirrored, everywhere when nothing is painted;
- the locks rooted outside, a crown left out, none when nothing is painted; shown as dots;
- painted in the editor, both sides, kept, rubbed out, undone; from the hairline; cleared; a broken area refused;
- Select Locks Rooted Outside, and the message when a lock is drawn off it;
- nothing the locks make changes.

The full checks: vitest 483 passed, vue-tsc 13, `npm run check` exits 0, the sample hashes unchanged
(39ad51481be06810 and 23867ee918cc472c).

**Not done.**
- Importing a full body to draw on is the VRM head A1 already opens; nothing new here.
- The area doesn't stop a lock being drawn outside it, or move a lock's root onto it: it warns and selects.
- The outline has 12 points, no more; a point can't be added where the hairline needs a sharper turn.
- The root area isn't used by the generated hair's Fit to Scalp, or by Make Locks from Its Spring Chains.

### Learning the tool: Help, the walkthrough, settings at the pointer and radial menus (H2-30, 2026-12-05)

**What.**
- **Help**, a fourth tab beside Main, Display and Materials (and Help › Help, which focuses its search): 21 topics in
  our own words, from getting started to saving and exporting. The search box filters them as you type (every word
  must be found; a title match ranks first, then keywords, then the text), and a single match opens by itself. A topic
  can **Show me** (a ring round its control and a small card) and **Use** its tool; a tool's key is shown beside its
  topic, read from the tool list. A pick in the viewport or a change of workspace no longer takes a reader out of
  Help.
- **The walkthrough**: eight steps, each a card beside one control with a ring round it (File, the tool rail, the
  options bar, the outliner, the properties, Walls and Mesh, Try on). Back, Next, End or Esc; Help › Walkthrough or the
  Help tab's button starts it again. On a first visit a small card offers it (Start / Not now); it never starts by
  itself, and isn't offered when the address opens a state (`?preset=`, `?guide=`, …) or the browser is driven by
  automation. It only points: it changes nothing in the hairstyle, makes no undo step and blocks nothing. At most it
  brings the outliner's Locks tab forward and unfolds it.
- **A tool's settings at the pointer**: hold a tool's key (V, G, D, K, U, X, T, R, B, P) for 0.3 s and the options bar
  comes to the pointer, wrapped and kept inside the window, with only the tool's own settings (the workspace and view
  controls stay out). Let go away from it and it goes back; let go over it and it stays until the pointer leaves it, so
  its controls can be used.
- **Radial menus**: hold **Q** for the ten tools in a ring round the pointer, **E** for the six views. The item
  pointed at is lit, and letting go of the key picks it; a click on an item picks it too; Esc, or a click elsewhere,
  closes the ring. The ring grows with its items, so ten don't overlap, and is kept inside the window.
- The Keys dialog lists K, R, holding a tool's key, Q and E (K and R were missing).

**Why.** H2-30 asks for a searchable guide in the side panel, a guided first walkthrough that points at the
controls, a tool's settings shown at the pointer while its key is held, and radial menus. Until now there was the
Keys dialog and the status bar's hints.

**How.**
- `help/topics.js` holds the topics and the walkthrough's steps; each points at a control by an id the page gives it.
  `help/search.js` (`searchTopics`) and `help/radial.js` (`slotAt`, `sliceAt`, `radiusFor`, `ringInside`) are plain
  JS. `components/HelpPanel.vue`, `Walkthrough.vue` and `RadialMenu.vue` draw them.
- One keydown listener in the capture phase runs before the menus', the viewport's and `onKey`: it takes the
  walkthrough's Esc (so Esc there doesn't also clear the selection), the radial menus' Q and E, and the held key's
  repeats (so they don't type into a focused field). A hold is a timer from the first keydown to its keyup; the keyup
  listener has no field guard, so a key let go while a slider has focus still closes what it opened. Window blur closes
  everything.
- The settings at the pointer are the options bar itself, lifted out of its row while the key is held (the row keeps
  its height), not a second copy: a copy would give every control's id twice.

**Checked** on 5185:
- `/` with nothing in the address: the offer card. Start, then Next through all eight steps by real clicks: each card
  beside its control with the ring round it (the outliner's step brought its Locks tab forward from Meshes); Done
  stored it as seen, and the hairstyle had no undo step. Seen in review afterwards: step 7 ringed the Show walls
  button beside the Walls | Mesh switch, not the switch; the switch now has an id of its own (`display-mode`), and the
  step and the topic point at it;
- the sample: the Help tab, "hairline" typed in its search: two topics (the scalp cover's and Where hair roots, with
  R). Show me put the ring round the brushes slot with a card; a lock clicked in the viewport was selected and Help
  stayed in front; Esc closed the card and kept the selection. Use Paint Roots took up the tool;
- held D (keydown by script, the pointer moved by a real hover): after 0.3 s the Draw settings at the pointer; the
  keyup away from them put them back. Held R, hovered onto them, let go: they stayed; a real click on Rub out there
  set it; moving away closed them;
- held Q: the ten tools in a ring; hovering towards Sketch lit it, and the keyup took up Sketch. Held E: the six
  views; a real click on Back turned the view to the back. A missed click (beside an item) closed the ring; Esc with
  it open closed it, and the keyup after that picked nothing;
- after review (the next commit): with nothing selected and the Meshes tab in front, every control a topic or step
  points at had a size on screen except the outliner and its Crown and Scalp buttons, which those topics now bring
  forward (Show me on The crown put the Locks tab in front and ringed Crown). The two topics that pointed at the
  selection bar's buttons (there only with a selection) point at the Curves menu instead; a step whose control isn't on
  screen says so instead of "Here.";
- two keys at once, by script: Q held, D pressed, Q let go left no ring and no settings (the tool stayed Select); D
  held, Q tapped, D let go after 0.16 s left nothing open (the tool Draw). While a ring is open or a key is held,
  other plain keys are taken; no hold or ring opens while a dialog is up;
- in a kept-open bar: a real drag of the root brush's Size past the bar's edge went to 60 mm, and the bar closed when
  the drag ended outside it; Draw's Layer select, focused by a real click, kept the bar open with the pointer outside
  it, and a choice there (Top, set through the pane's form tool: its native list can't be driven) took; a click
  elsewhere then closed the bar without drawing;
- Help › Help brought the tab forward with the search box focused.

The Browser pane's `key` action presses and lets go at once, so it can't hold a key: the holds were made with keydown
and keyup sent by script, the pointer moved with real hovers and the picks made with real clicks. Nothing checks
whether an event is trusted.

**Tests.** `tests/help.test.js` (7):
- every topic has an id, a title and text; every control a topic points at is an id the page has (written out in
  App.vue, or made from its lists: the rail's slots, the tabs, the menus); every tool a topic uses exists; each main
  tool has a topic;
- the search: everything for an empty query, the title first, every word needed, keywords above text, word starts,
  accents folded;
- the walkthrough's steps point at controls the page has and tabs that exist, and the welcome says how many;
- it is only offered, and never on an address that opens a state;
- the radial: first item up and the rest clockwise, wider for more items; the item pointed at, none in the dead zone,
  every item picked by pointing at it; the ring kept inside the window.

The full checks: vitest 490 passed, vue-tsc 13, `npm run check` exits 0, the sample hashes unchanged
(39ad51481be06810 and 23867ee918cc472c).

**Not done.**
- Radial menus for more than the tools and the views (a selection's commands, the layers).
- The walkthrough is one tour; there is none per tool or per workspace (the generated hair's, the references').
- Help's text is written by hand and can fall behind the editor; only the ids it points at are checked.
- The settings at the pointer are the options bar's; a tool with nothing in the bar (Select without Proportional
  editing on) shows little.

### Bone controls per lock: swing and root hold (H2-26, 2026-12-05)

**What.**
- A **Bones** fold on the Main tab, for one curve (its whole lock) or many selected together (the many-locks panel
  counts locks, not curves):
  - **Swing**: Free (the hairstyle's springs), **Stiff** (the chain's stiffness three times the hairstyle's, at least
    2, at most 4) or **Fixed** (no spring chain: the lock moves with the head; a fork's branch, with the joint it
    leaves its host from).
  - **Own root hold**: a slider of 0–90 % of the lock, from the root, held by the head; the rest swings. Off, hair-locks'
    own: half the lock, at most 20 cm.
- Each choice is one undo step; the slider is live and its release one step. Loops (which stay on the head) and bare
  curves (no lock yet) say why they take none. Try On says to start it again to see a change (it shows the hair as it
  started, as for any change).
- A Help topic, Bones: how each lock swings.

**Why.** H2-26 asks for bone controls. What the item's spring bones can carry is per-chain springs and where a chain
starts, and that is what was built.

**How.**
- `core/bones.js`: a curve's `swing` ('stiff' | 'fixed') and `hold` (0–0.9), kept out of `CURVE_DEFAULTS` as `layer`
  is, so a document that sets neither reads, writes and rigs as before (the sample hashes are unchanged). A walled lock
  takes the strictest swing and the largest hold of its curves, and the setter writes every curve of the lock, so they
  agree. Profile and flat locks read their one curve.
- `rig.js` reads them on every path: the trunk (`lockAttr`), a lock in clumps (every clump the same; Fixed makes no
  clump chains), a fork's branch (held 0 at the fork unless it has a hold of its own, which is then a share of the
  branch), and profile and flat locks (`alongChain`). A fixed lock makes no chain; it is not one dropped for the bone
  budget, so `fixedForBudget` doesn't count it.
- The fields are checked when a document is read (`swing` free, stiff or fixed; `hold` 0–0.9), and carried by a split
  wall's middle curve, a flat lock turned into walls, a baked mirror, elements, and the document inside an exported
  item.

**What the PRD's words come to here.**
- *Rotation limits per bone (free, limited, locked)*: VRMC_springBone_limit (cone, hinge, spherical) exists, but the
  engine's three-vrm (3.5.5) doesn't read it, so a limit written into the item would do nothing in Try On or the game.
  Stiff stands in for "limited" (a stiffer spring swings less and comes back sooner, but has no hard angle), and the
  panel says so; Fixed is "locked".
- *Physics on or off per bone*: a spring chain is one run of joints from root to tip, so physics can be off only along
  a root stretch: that is the root hold.

**Checked** on 5185, the sample:
- a Fringe curve selected: Bones under Group; a real click on Fixed wrote both curves of its lock ("Swing: Fixed");
  Stiff then Free by click and by the handle;
- Try On with the lock Free: 15 spring chains, 34 joints; Fixed: 14 and 33. Shake with it fixed: no tearing at its
  edges (a look at the screenshot, not a measurement);
- the Back group's locks selected (8 curves): "4 locks"; Own root hold on by click set 30 % on all eight curves, and a
  real drag of the slider to 61 % was one undo step ("Root hold"); undo took it back to 30 %, again took the hold away,
  and again the Fixed.

**Fixed after review** (the next commit):
- Try On's spring sliders (B8) wrote one stiffness to every swinging joint, so a Stiff lock dropped to the
  hairstyle's value the moment Try On started (the exported item kept it). The stage now marks the joints loaded
  stiffer than the hairstyle's when Try On starts and keeps them at `stiffOf(the new value)`. Checked on 5185: one lock
  Stiff, Try On read 0.6 on 43 joints and 2 on one; Stiffness set to 1.2 gave 1.2 and 3.6.
- A crown's curves said "Not a lock yet"; they now say they are part of the crown, which moves with the head.
- With the Back locks' hold at 0 (moving joints from the scalp), Try On had 44 joints; held Still, the sides and
  hairline stayed as drawn from the front. The back wasn't seen from behind: Try On turns the view with Alt + drag
  (its button says so), and the Browser pane's drags drop Alt.

**Tests.** `tests/bones.test.js` (10; the tenth after review, Stiff kept raised as the hairstyle's stiffness changes): a document without the fields keeps its rig and writes no new fields; Fixed
(no chain, its hair on the head, not counted for the budget, the neighbour still free); Stiff (2 from 0.6, 3 from 1,
4 at most); a hold moves the first joint, 0 holds nothing, the largest governs, null takes it away; profile and flat
locks; clumps; a fork (fixed branch, fixed host, a branch's own hold); why a loop or bare curve takes none, and the
panel's summary; checking, a split wall, a baked mirror and an exported item (checkItem: no findings). 500 tests in all;
vue-tsc 13 (the baseline); the sample hashes unchanged (39ad51481be06810, 23867ee918cc472c).

**Not done.** A chain shared by several locks (their mean path; B7's clumps do that inside one wide lock), child chains
under a hair root (forks give a tree already), rotation limits the game reads (wait for three-vrm to read
VRMC_springBone_limit, then write it), the bone weights shown, a pose preview, and a Show Bones view of the chains.

### A lock as an editable mesh, and back (H2-29, 2026-12-05)

**What.**
- **Editable mesh** (a profile or flat lock's panel, Curves › Make Editable Mesh, or the many-locks panel for several):
  the lock becomes a mesh item in its group, listed in the outliner (a box), drawn in Walls mode, picked there and in
  Mesh mode. The **Brush** tool's Move, Smooth and Inflate act on its vertices (with the brushes' own rules: Hold
  roots keeps its root row, nothing goes into the head); with meshes selected, only theirs; with nothing selected,
  every lock and mesh under the brush. Each stroke is one undo step.
- It goes into the item as it is shaped, with one spring chain along it whose line follows the brushed rows; its
  lock's bone controls (H2-26) come with it and can be set on it.
- **Back to the lock** (its panel, or Curves › Back to the Lock) puts the lock back as it was before, in the mesh's
  group, with fresh ids; the brushing is lost (Undo brings it back). A lock rooted on the crown's anchor (as both of the
  sample's profile locks are) keeps that root: the anchor stays the crown's, and the lock roots on it again.
- A Help topic, A lock as an editable mesh.

**Why.** H2-29 asks to turn a lock into an editable mesh, keeping the lock hidden to go back to, and to make a lock
from a mesh's shape. Locks from a generated mesh's chains (B17) were the second half; nothing gave the first.

**How.**
- `core/meshItem.js`: `doc.meshes` (left out when empty). A mesh keeps the lock's converted mesh, welded as conversion
  welds it, with each vertex's row and column (its U as its lock's: profile, hair card, folded strand lines, flat
  lock, a split flat lock's own), the chain's line and the rows' means when it was made, and the lock itself
  (anchors, curve, profile or flat lock) to go back to. The lock is taken out of the document rather than hidden, so
  nothing that walks the curves had to learn about hidden ones.
- `convert.js` adds a mesh's vertices and faces to its group as kept (its faces say `{ mesh }`); `rig.js` gives it a
  chain (kind `m`, `HairMesh_NN`, mirrored like the rest). Unbrushed, the line and half width are exactly the lock's,
  so turning a lock into a mesh moves no vertex, skin or joint of the item; brushed, each point of the line moves with
  its row's mean.
- The brushes (sculpt.js) work on anchors; `brushDoc` answers a mesh vertex's key (`m:<mesh>:<index>`) as an anchor,
  `meshNeighbours` gives smoothing the faces' edges, and the editor's `setAnchors` sends those keys to the mesh. A
  brushed vertex is kept to a micrometre (undo keeps whole snapshots); a mesh made from a lock keeps its positions
  exact.
- Checked when read (indices in range, a row and column for each vertex, points within the anchors' 2 m, sizes: 8,000
  vertices a mesh, 24,000 in all, 200 meshes), removed with the selection, moved between groups, and copied reflected
  by Bake Mirror (that copy has no lock to go back to).
- **Elements** (B14) carry the meshes of the groups or locks picked; a mesh's kept lock comes with it, rooted on its
  shared root only when the curve that shares it comes too (otherwise on a root of its own, where it was). Back to
  the lock works on a copy that is checked first, since the lock may come from someone else's element.
- The eye check names a mesh it finds in the eyes and leaves it to be brushed (it has no anchors to move).
- **Size.** A mesh costs about 125 characters a vertex in each undo snapshot (measured: all 43 locks of run 2's
  hairstyle made meshes, 5,611 vertices, 1.25 MB of document against 87 kB). So the undo list is now held to 64
  million characters in all as well as 200 steps, dropping its oldest steps past that but never below 20, and the
  total is 24,000 vertices (some 3 MB a step). A hairstyle too big for the browser's kept copy (localStorage) takes
  that copy away, so a reload opens the project kept in IndexedDB instead of an older copy.

**Checked** on 5185, the sample: Profile 2 (rooted on the crown) selected; a real click on Editable mesh made "Profile
2 mesh" (28 vertices), selected, with its panel; the strand lit in Walls mode. The Brush tool, Move: a real drag on its
tip moved 6 vertices up to 32 mm ("Move Brush"), the root row not at all; Mesh mode showed the item's look with the
strand bent, and a click on it there selected the mesh. A real click on Back to the lock put Profile 2 back ("Back to
the Lock"), selected; two undos gave the unbrushed mesh again, exactly.

**Tests.** `tests/meshItem.test.js` (8): the item unchanged by turning a profile or a flat lock (every vertex with its
skin's joints, joints, springs, triangles); back to the lock gives the same item, a flat lock's per-anchor settings on
the new anchors; a brush stroke reaches the item and moves its chain's last joint, the root row held, smoothing along
the faces, kept through text; in a mirrored group the brushed vertex and its chain on both sides, the item passing
checkItem and opening again with the mesh; a baked mirror's reflected copy without a lock; refusals (walled locks, bare
curves, a fork past the root, a guide) and removal; a lock rooted on the crown; the checks when read; bone controls
carried and set on a mesh; a flat lock started between its anchors refused; an item of meshes only passing checkItem;
a mesh in an element, with and without the curve sharing its root, going back to its lock in the new hairstyle. Also
`tests/history.test.js` (the undo list's size) and the editor's kept copy taken away when the browser refuses it. 513
tests in all; vue-tsc 13; the sample hashes unchanged.

**Not done.** Walled locks (their meshes are welded across walls and forks), loops, braids, locks sharing anchors past
their root or crossed by guides, and flat locks started between two anchors; editing a mesh's vertices one by one with
Select (only the brushes); a baked mirror's copy going back to a lock; a mesh's vertex count and triangles in the per-lock budget (H2-22).

### A blank cage that is a sheet of hair (H2-21, 2026-12-05)

**What.** **Curves › New Hair Sheet** hangs a sheet of hair from the head on the side the view looks at, with a flat
cage on it: 4 points across and 3 down to start (2–6 each, Across and Down in its bar, which reads Hair sheet). Drag
the cage's points with Select or Move and the whole sheet bends with them, one undo step a drag; Shift picks more
points; Hold roots keeps the sheet's roots on the head. Done or Esc ends it and leaves the sheet as ordinary walled
locks in a group of its own (Sheet 1, Sheet 2…), with the hairstyle's colours when it has hair.

**Why.** H2-21 asks for a cage round locks (done earlier today) or a blank one that is itself a sheet of hair, its
control points kept apart from the mesh's density. The cage round locks needed locks first; nothing started a sheet
from a cage.

**How.**
- `core/sheet.js`: seven roots a 4 mm gap off the head, 30° up from its centre, spread 12 cm along it, facing the
  view (from above or below, the front); a curtain (B3) hung from them, 18 cm long, kept off the body as a curtain is,
  so the sheet follows the head down and falls straight past it; its frame (across from first root to last, down the
  curves' mean way made square to it, and out of the sheet).
- `core/lattice.js` takes a frame: the box lies along the sheet's axes instead of head space's, unpadded across and
  down so its edge points are the sheet's edges, and one point deep, so each point carries the sheet at it all the way
  (an axis of one point weighs 1). With no frame, every number is as before.
- The editor keeps the frame in the lattice session, so the cage made again (new counts, or after Undo) is still the
  sheet's, one deep. The sheet's curves have about eight anchors each against the cage's three rows: the cage is apart
  from the mesh's density, and the walls make the mesh through the anchors as any lock's.

**Checked** on 5185 with real clicks: an empty hairstyle from the front, Curves › New Hair Sheet: "Sheet 1", 7 curves,
56 anchors, the 4 × 3 cage on it, the bar reading Hair sheet with Across and Down only. A real drag of a bottom cage
point down and left bent the sheet's lower corner smoothly ("Bend with Lattice"); Done kept it; Mesh mode showed it
converted (252 quads, 286 vertices). From the back, on run 2's hairstyle: the sheet hung at the back of the head in
the hairstyle's black.

**Tests.** `tests/sheet.test.js` (5): a lattice in a turned frame is one point deep and gives every point back at rest
(only out of the sheet, to its plane); a dragged point carries the sheet at it all the way; the roots on the side
looked at (front, back, from above), the gap off the head, spread the width; the sheet one lock of seven walled curves,
off the head, checked, with more anchors down each curve than the cage has rows and a square frame; the editor: one
undo step, the cage on the sheet, its bottom row dragged out 3 cm carrying the tips (the lowest the whole way), roots
held, the frame kept when the counts change, Undo back to the start. 518 tests in all; vue-tsc 13; the sample hashes
unchanged.

**Not done.** A sheet's size and roots are set (12 cm, 18 cm, 30° up): shape it with the cage, or with the curtain's
own settings by hand afterwards. In a full hairstyle the sheet roots on the head, under strands that stand off it;
drag its cage out over them. The cage still isn't kept in the document: Done ends it, and Lattice Around Selection on
the sheet's locks gives a cage round them (head space, two deep), not the flat one.

### Hair accessories and their library (H2-14, 2026-12-05)

**What.** Under the outliner on the Locks tab, **Accessories** holds a small library of our own: a small ball, a bun
ball, a small bow, a ribbon bow, a big ribbon, a hair pin, crossed pins, three pins, a hair tie, a scrunchie and a small
crown (five kinds: ball, ribbon bow, hair pin, band, crown). Click one, then click on the hair: it sits on the surface
there, facing out, selected. Drag it with Select or Move to slide it over the hair. Its panel sets name, colour, size,
the detail its kind has (a ball's height, a bow's tails, the number of pins, a band's gathers, a crown's points), spin,
tilt and lift; Pair across the head adds its mirror image. Each change is one undo step. **File › Export Accessories
Item…** writes them as a `.vrmxw` of their own. Try On shows them on the head.

**Why.** PRD Q4, settled today by the operator: accessories are made in the hair editor, with a small library (balls,
ribbons, hair pins…), and go out as an item of their own, as H2-14's second choice says.

**How.**
- `core/accessory.js`: the kinds, the library, each shape built in its own frame (z out of the surface) as a plain
  mesh, the frame on the surface (z along the normal, y as near the head's up as it goes), spin about the normal and
  tilt about the frame's x; the document's accessories, validated (at most 64, sizes 5 mm–30 cm) by `validateDocument`
  and cleared with the items they belong to.
- The document keeps them in `accessories` (left out when there are none), so the hair item's document brings them
  back to edit; the hair item itself stays hair only.
- The item: a pinned accessory item (VRMX-W §5.4), type `x-xocialize.hairAccessory`, slot `accessory`, kind `pin`,
  attach `head`; its GLB has the head node at the root with the body's head transform and one mesh node per accessory
  under it, in head space, with an MToon material per colour; no skin. vrmx-core's `checkItem` finds nothing.
- The viewport draws them in both modes, picks them before anchors, and places and slides them on whatever is under
  the pointer (hair, the generated guide or the body; never the accessories themselves); the overlay hangs under the
  head bone, so in Try On the accessories stay shown, without the selection's glow, and move with the head.

**Checked** on 5185 with real clicks, on the sample hair: Ribbon bow from the library, a click on the hair top ("Add
Ribbon bow", selected, on the surface); a real drag slid it across ("Move Ribbon bow"); Pair across the head drew the
faint mirror copy; Spin typed as 45 ("Spin accessory"); Try On showed the bow on the head in its own red, the lines
hidden; Stop brought every line back. File › Export Accessories Item… and its Export button: the file the button made
(caught in the page before the browser's Save, 7,654 bytes) passes vrmx-core's `checkItem` with no findings, type
`x-xocialize.hairAccessory`, slot `accessory`, attach `head`, the bow under Spec's head node (1.372 m up). A bun ball put
at the back of the head is hidden from the front and shows from the back. No console errors from the page.

**Tests.** `tests/accessory.test.js` (6): every library shape finite, its indices valid, the right size and on the
surface; the frame faces out and spin turns about it; validation and the mirror copy; the exported item passes
`checkItem` with no findings; on a body whose head is moved and turned, the head node carries the transform and the
vertices are the document's; saved and opened in another editor, through Delete, Undo and Redo, and inside the hair
item's document they come back the same, while the hair item's model has no accessory in it. The help topic is checked
by `tests/help.test.js`. 524 tests in all; vue-tsc 13; the
sample hashes unchanged.

**Not done.** Accessories follow the head, not a lock: one placed on a swinging tail stays where it was put while the
tail swings (the help and the panel say to put them where the head holds the hair). No accessory item of the studio's
can be placed yet, and the library has no picture per entry, only a colour swatch. An accessory on the hair item isn't
part of its thumbnail.

### Accessories that follow their lock (H2-14, 2026-12-05)

**What.** An accessory put on the hair now follows the lock under it. It moves when the lock is edited (an anchor
drag, a brush, the lattice), keeps to it through Make Editable Mesh and Back to the Lock, and stays where it was last
seen, on the head, when the lock is deleted (Undo puts it back on the lock). In the hair item it is skinned to the lock's
chain, so it swings with the lock when worn. Its panel says what it follows ("on a lock of Back…") and has **Follow the
lock** (off: it stays with the head where it is). Sliding it ends on whatever lock it is let go on. One put on the
head, or with nothing near, follows the head as before.

**Why.** The operator asked for it, after the first cut followed the head only. This changes where such an accessory
goes: a pinned item can only follow a humanoid bone (VRMX-W §5.4), and hair is a worn item whose meshes are skinned to
humanoid bones or its own spring chains (§5.3), so an accessory that swings with a lock has to be in the hair item.
Only accessories that follow the head go into the accessory item now. PRD Q4's wording is updated to match.

**How.**
- `core/accessoryFollow.js`: an accessory may carry `on` { ref, at, p, q, flip? }: the curve it sits on (a lock turned into a
  mesh keeps its curve's place under the mesh's id, handed over both ways), how far along it (a share), and the lock's
  frame there when last settled. Where it is now is its stored place carried from that frame to the lock's frame now
  (`placeOf`); drawing, picking, the panel and both exports read it. The frame: along the curve, out of the head square
  to it, across. The editor settles every following accessory at each step (`syncAccessories`), so a lock gone leaves
  it as last seen. A lock is a walled lock's curve, a profile or flat lock, or a mesh lock; the crown, loops and bare
  curves aren't (they stay on the head). It attaches only when the click met the hair, to the lock nearest within 4 cm.
- The mirrored half: a mirrored group draws its other half from no curves of its own, so a lock's mirror image is a
  line too (the lock's reflected across x = 0). An accessory put there carries `flip`: it follows the lock's reflection
  in the editor (the lock moved +x, it moves −x), its panel says "(its mirrored side)", and in the item it takes the
  lock's mirrored chain.
- `core/rig.js` keeps each lock's weights at a point by curve or mesh id (a clumped lock by the clump of the curve, a
  forked lock through its trunk), and with `accessories` gives each following accessory as a mesh skinned with the
  lock's weights where it sits, the same on every vertex, so it moves as one piece. A paired copy takes the mirrored
  chain when the lock's group is mirrored, else the lock nearest the copy, else the head. A Fixed lock, or one with no
  chain, gives the head (or its parent joint).
- `hair-locks/glb.js`: each such accessory is another primitive of the hair's mesh, on its skin, with a plain MToon
  material in its own colour. Without accessories on locks the file is byte for byte as before (the sample hashes
  unchanged).
- Try On wears them in the hair item; the editor's still copies of those are hidden there, and those on the head stay
  shown under the head bone.

**Checked** on 5185 with real clicks, on the sample from the right: Big ribbon put low on the back hair: on c150
(Back) 70 % down, the panel reading "on a lock of Back". A proportional drag of an anchor above it carried the lock back
and the ribbon with it (stored z −0.077 → −0.084 m, turned with the lock). Try On: the ribbon is the worn hair's own
primitive (`Big ribbon_MToon`, on the hair's 50-bone skin), the editor's copy hidden; in Sway a ribbon vertex measured
in the head bone's frame moved up to 8 cm over 1.5 s, so it swings with the lock, not the head. Stop showed every line.
Follow the lock off ("Follow the head": the caption reads on the head, Export accessories shows) and on again (back on
c150). The mirrored half: a small ball put on the drawn other half of Sides attached to c232 with `flip`, 43 % down,
the caption reading "on a lock of Sides (its mirrored side)". A first click low on that half met the head between two
lock strips and stayed on the head, as it should. No console errors from the page. `scripts/check-item.mjs` now puts a
Big ribbon on a Fringe lock (c241, 85 %), exports the hair item, checks it (no findings) and wears it on Spec through the
closet: the ribbon stays a primitive on its spring joint (`HairProfile_02_00`) after the merge
(`accessoryOnLockItem`, `accessoryOnLockWorn`).

**Tests.** `tests/accessoryFollow.test.js` (7): put on the lock it is put on and how far along (and none on the head);
moves with its lock while edited (a whole-lock shift carries it exactly; a bend of the tip half leaves one near the
root within 5 mm) and is settled at the step; deleted lock: stays as last seen, Undo puts it back on the lock; to an
editable mesh and back, where it was; Follow the lock off and on; skinned to its lock's profile chain, the head for a
Fixed lock, and a pair in the mirrored Sides on the mirrored chain, reflected; one put on Sides' other half follows
the lock's mirror image and takes the mirrored chain. `tests/accessory.test.js` adds the item:
an accessory on a sample lock gives the hair GLB a second primitive and material, every vertex on the same joints, a
chain's, the hair item passing `checkItem` with no findings, and the accessory item refusing with nothing on the head.
532 tests in all; vue-tsc 13; `npm run check` passes; the sample hashes unchanged.

**Not done.** Done since (next entry): cut, carried-on and baked locks, curls and waves, pairs in groups that aren't
mirrored, and the accessory item's picture.

### Accessories through cuts, coils and pairs (H2-14, 2026-12-05)

**What.** Four gaps left by the entry above, closed. (1) An accessory stays where it is when its lock's curve is cut,
carried on from its tip, or given anchors, and is put back on the lock nearest there (the part of a cut curve it was on);
one on a mirrored group's other half goes onto the baked curves when the group's mirror is baked. Before, a cut left a
share of a shorter curve, so it jumped along the lock, and a bake left it on the head. (The entry above also named
joining and cut-and-paste; the editor has neither: joining locks is done at conversion and changes no curve.) (2) On a
profile lock that curls or waves it sits on the coil, and keeps to it as the curl changes, not on the curve the coil
winds round. (3) A paired accessory on a lock of a group that isn't mirrored: its copy follows a lock of its own, the one
nearest the copy, in the editor as in the item; its panel says "Its copy follows the lock of Back nearest it". (4)
Export Accessories Item puts a picture in the item (`thumbnail.png`), the accessories worn on the head at rest from the
front, as the hair item has.

**How.**
- `on.run`: the curve's first and last anchors and how many it has, when last settled (`runOf`). When it differs,
  `placeOf` keeps the accessory where it was (as a curve grows from its tip, between steps), and `syncAccessories` puts
  it back on the lock nearest its stored place. One with `flip` whose group is no longer mirrored is put back the same
  way, which takes it onto the baked curves.
- `tube.js centreLine`: a profile lock's centre line as its rings are carried on (curled and waved with the same samples
  and frames as `tubeRings`); `lineOf` uses it for profile locks. `tubeRings`' sample count is now `samplesOf`, shared.
- `on.pair` { ref, at, p, q, flip?, run?, pos, rot }: the copy's own lock and its settled place as a mirror image, made
  when the accessory is attached or paired (the lock nearest its mirror image), carried and settled as the accessory is,
  put back on the nearest lock when its curve's run changes, made afresh when its lock is gone, and handed over with
  Make Editable Mesh and Back. `copyPlaceOf` gives where it is now; `accessoryMeshes({ copy })` draws it there (the
  accessory's shape turned over: placed at the mirror image of the copy's place, then reflected), and the rig skins it to
  its own lock. A mirrored group's copy needs none: it is on the lock's other half.
- The validator checks `run` and `pair`. App.vue: `accPairLock` for the caption; the accessory item's picture is
  `view.thumbnail(accessoryGlb(doc, { body }))`.

**Checked** on 5185 with real clicks, the sample from the back: a small ball on c150 (Back), Pair across the head: the
copy on c222 (root x +0.064) and the caption saying so; c222 moved 15 mm back: the drawn copy moved 15.6 mm with it, the
ball didn't. Export Accessories Item with a ball on the head (download caught in the page): `thumbnail.png`, 256 × 256,
the ball in the middle on a clear ground with a corner of the head. A ball on the far half of Sides attached with
`flip` (the entry above). No errors from this page load.

**Tests.** `tests/accessoryFollow.test.js` (11): the four above as tests: on c232's coil (off the curve by the coil's
radius) and on the new coil after two more turns; a cut of c232 leaves balls at 20 % and 85 % where they were, the root
one still on c232 at a new share; a ball on Sides' other half goes onto the baked curve, without `flip`, where it was;
a pair on c150 has its copy on a lock across the head, which moves with that lock (the ball doesn't), skinned to other
joints than the ball's in the item, and the document valid. The flip test's tolerance is 1 mm now: c232 curls, and its
coil's frames face out from the head's centre, which doesn't move with the lock. 536 tests in all; vue-tsc 13; `npm run
check` passes; the sample hashes unchanged.

**Not done.** A copy whose lock is deleted becomes the accessory's mirror image again (the accessory itself stays as
last seen). The accessory item's picture is framed on the accessories alone, so one small ball fills it. Flat locks'
waves are not followed (flat locks have none so far).

### Inside VRMX Studio for the web, and on vrmx-core (2026-12-06)

**What.** The hair designer moved into the shell, the one app at the repository's root (phase 1 step 2 of
`vrmx-studio/Docs/plans/AVATAR-EDITOR-PHASE-1-PLAN.md`), and reads vrmx-core by path in place of its vendored copy.
Nothing it does changed, with one exception: opening a `.vrmxw` now runs vrmx-core's full item checker.

**How.**
- **The shell** (root `src/`, `vite.config.ts`, `package.json`): an npm workspace over `modules/*`, at the hair module's
  exact versions and with its `overrides`; one build into the root's `dist/` with this module's engine, one-copy check
  and Spec. `src/module.ts` is this module's entry for the shell (`main.ts` stays its page when built alone).
- **The title gives way to the module selector** inside the shell (`inject('vrmx-studio-shell')`; `.hs-modules` in
  `studio.css`). Built alone, the title is as before. The About panel still carries the credit.
- **vrmx-core by path.** The vendored files were identical to vrmx-core's, except the checker, which was a stand-in
  (a ZIP with a manifest). App files that plain Node also runs in `npm run check` (`generated.js`, `project.js`,
  `fromGenerated.js`) import vrmx-core by relative path; the rest by the `@vrmxa-core` alias, now
  `../../../vrmx-core/src`. `fflate` is deduped. `src/vendor/` is gone.
- **Storage:** no names changed (`projectStore.js`, `presetStore.js`, the `vrmxa-hair-editor:*` keys), so a project
  kept on 127.0.0.1:5180 is still there when the shell is served on the same address.

**Checked.** Before and after, from `modules/hair`: vitest 536 passed; vue-tsc 13; `npm run check` exit 0 with output
identical line for line; the sample hash `39ad51481be06810`. The shell's build bundles the same engine packages from the
engine, one copy each, and the same files plus the module's own chunk; the shell's own type check adds no errors. On
5187 (the shell's `dist/`): the sample opens, Try On swings, the selector shows in the top row, and a `.vrmxw` exported
from the sample opens through File › Open (4 groups, 33 curves), loading the checker chunk then (156 KB, with its
schema check; no sql.js). No console errors. Built alone into a scratch folder, the module still builds.

**Tests.** The four tests that call `checkItem` now get vrmx-core's real checker. Three find nothing, as before. The
accessory item gets one info note, `item.type-vendor` (its type `x-xocialize.hairAccessory` read as an accessory, VRMX-W
W15): `tests/accessory.test.js` now expects exactly that note.

**Not done.** The engine's pin is still `modules/hair/vrmxg.json`, and the shell shares `src/studio` from here; both
move to the shell when the Avatar Editor needs them. A module behind another keeps its window key handlers; the shell
offers `active` for that, and this module doesn't read it yet (it is the only module so far). Not checked by me: the
operator's own project on 5180, which shows once the launch entry is restarted.

### The studio kit at the shell, and the hair designer behind another module (2026-12-06)

**What.** Step 3 of the phase 1 plan (the Avatar Editor's frame) added a second module, so this module now shares the
window:
- **The studio kit** (`src/studio`: components, icons, tokens, the stage's framing and tone helpers) moved to the
  repository's root `src/studio`, shared by every module. It is still the `@` alias here (`vite.config.ts`,
  `tsconfig.json`, `scripts/alias.mjs`).
- **Keys:** inside the shell, the window key handlers (`App.vue` `onKey`, `onKeyCapture`, `onKeyUp`; `Viewport.vue`
  `onKey`) act only while this module is in front. They read the shell's `active`.
- **The stage** draws nothing while its host is hidden (the Avatar Editor in front).

The Avatar Editor draws its frame with this module's `styles/studio.css` and `components/MenuBar.vue`, as they are, so
the two modules share one frame.

**Checked.** From `modules/hair`, before and after: vitest 536 passed; vue-tsc 13; `npm run check` exit 0, its output
the same line for line; the sample hash `39ad51481be06810`. In the shell's build (5188):
- With Hair in front, D picks Draw and 1 leaves the Avatar Editor's view alone. With the Avatar Editor in front, D
  leaves the hair tool alone and 1 sets its view.
- The hidden module's stage draws 0 frames a second.
- Switching back and forth keeps each module's work. Hair comes back at its full size: its drawing buffer goes to 1×1
  while hidden and is restored on return. No console errors.
- Built on its own into a scratch folder, this module still builds. The root's `npm test` passes as a whole.

**Not done.**
- The engine's pin is still `modules/hair/vrmxg.json`. Nothing yet needs it moved: the Avatar Editor builds with the
  same engine through the root's build.
- The frame's stylesheet and menu bar stay in this module until the frame is drawn in both looks. Then they move into
  the kit for both modules.
- The window's pointer and blur listeners (`onPointerTrack`, `onPointerDownAnywhere`, `onBlurAll`, `closeFlyout`) are
  not gated. They only track the pointer and close this module's own pop-ups, which is harmless while it is hidden.

### A straight hem (2026-12-22)

**What.** A group's ends can be cut on one straight line: **Straight hem › Cut the ends straight** in the group's
properties, below Tips. Height sets the line; Higher at the back slopes it front to back, and Higher at the left (or at
the sides, in a mirrored group) slopes it across, 60° each way. An orange grid shows the line while the group is
selected.
- **It is a setting, not an edit.** The document keeps `group.cut = { y, back, side }` (metres and degrees, head-bone
  space); the curves stay whole, so the line can be moved or switched off later. A group without one has no `cut`, and
  converts as before.
- **`core/straightCut.js`** cuts the converted mesh, last in `convertDocument`, after stitching and mirroring. New
  corners take their weights and UVs from the edge they lie on. A closed lock gets a flat cap that shares its rim's
  corners, and an open sheet stays open. Pieces no longer joined to a root fall off. A scalp cover is never cut.
- **`shortenCutChains` (`core/rig.js`)** ends a lock's spring chain one joint past the last one its hair still uses.
  Otherwise unseen joints would go on hitting the shoulders.
- **A new cut starts** at the highest of the long locks' ends, those within 3 cm of the longest (`suggestCut`).

**The finding.** HairDeck's locks end at different heights, each in a point; evening them out by hand was one of the jobs
left after generating. Trimming the curves can't do it: a lock is cut square to its own direction, so a leaning lock ends
on a slant. The 3D engine's hair trial (AB-R-1316) made a clean hem with a boolean kernel. The editor doesn't need one: a
flat cut is a clip and a cap.

**Checked.**
- From `modules/hair`: vitest 581 passed (15 new, `tests/straightCut.test.js`; 566 before); vue-tsc 4, as before the
  change; `npm run check` exit 0, no check false.
- **Without a cut, nothing changes:** mesh, bones and saved document hash the same as the committed code on 24 hairs (the
  library's four, the sample, two older hair tests, the sixteen HairDeck corpus hairs and the example hair).
- **Cut a little above their tips, those 24:** nothing left below the line, and every closed lock closed again, but for
  one open edge in the example hair, at a sliver missing from its uncut mesh too. Under 0.1 s more per conversion.
- **Exported** (`hairItem`, on Spec): vrmx-core's `checkItem` finds nothing in the bob, the long sweep and the sample, cut
  or not. The sweep cut to the chin goes from 172 joints to 109 and 13,747 triangles to 8,178.
- **In the built page** (a copy on its own port): switching it on, the Height slider, one undo step a drag, redo, the
  cut in Mesh mode, and Try On in Still and Sway. On the sample, a sloped hem on the back and one on the mirrored sides,
  which rises towards both ears. No console errors.

**Seen on the way, older than the hem, mended the same day.** The Khronos validator gave two errors on each of the seven
hair GLBs checked, cut or not: the upper arms' collider nodes had a rotation whose w was 1.0000002, and glTF allows no
number past 1. Each rotation in Spec's file is up to 6e-8 off length 1, and they add up from bone to bone.
`core/colliders.js` now makes them unit length before it rounds them. The same seven, made again: 0 errors, the geometry
the same byte for byte, and only four numbers changed, all in the seventh decimal (the arms, the neck and the upper chest).
One test more, so 582 pass. The head's own rotation is added up the same way in `hair-locks/body.js` and is left as it was:
it stays under 1 in the seven VRM 1.0 files tried (five different bodies), but on a body whose head doesn't lean at all it
could pass 1.

**Not done.**
- In Walls mode the locks are drawn whole; only the grid shows the line.
- One flat line per group: no curved, stepped or feathered hem, and none across several groups at once (give each the
  same height).
- Edge lines treat an open sheet's cut like any other free edge. Exported with them, not looked at.

### Export Edited Hair leaves out HairDeck's inner walls (2026-12-22)

**What.** HairDeck builds a card as a closed tube of four-cornered rings with a wall across the inside at every ring.
Nobody sees them, and they are 19 to 20 % of its triangles. File › Export Edited Hair (GLB) now leaves them out
(`core/cards.js` `withoutInnerWalls`, `exportGlb({ walls: false })`) and says how many went. The rule: a triangle with
all its corners on one ring, neither the card's first nor its last, goes only if the card is closed without it, every
edge between exactly two triangles.

**Where it applies.** Only where HairDeck's own mesh is written out to be used. Export Hair Item never had the walls: its
mesh is made from the editor's locks. The project's own copy (`Design/edited.glb`) keeps them, so the cards' numbers and
Undo work as before. The guide on the stage keeps them too, so its triangle count is higher than the exported file's.

**Checked.**
- From `modules/hair`: vitest 585 passed (3 new, `tests/cards.test.js`); vue-tsc 4, as before; `npm run check` exit 0, no
  check false.
- **On all 16 HairDeck corpus hairs and the example hair:** 19 to 20 % fewer triangles, and every edge left has exactly
  two (before, three in ten had three). A second time takes nothing. The eight TRELLIS sculpts keep every triangle; a
  rule that went by the rings alone would have taken 36 real ones from the bob's.
- **Can a wall be seen?** Painted red on those 17: no pixel at rest from 12 directions. With every joint bent 12 or 20
  degrees the same way, which folds the strands over themselves, 242 pixels of 409,600 in the worst view. No hole opens
  there, as the card is closed.
- **In the built page** (a copy on its own port): the ponytail (seed 42), Fit to Head, Export GLB: 12,936 to 10,464
  triangles. Against the same export with its walls, the bones, springs, positions, normals and licence record are the
  same, and so are the 34 locks made from it.

**Seen on the way, not from this change.** The Khronos validator gives 12 errors on that fitted file, walls or not: normals
of no length. HairDeck left one card of three rings with no size at all; Fit to Head works the normals out again, and a
triangle without an area gives none. The file as HairDeck made it has a normal there, and no errors. (Fixed: next entry.)

**Not done.** The file isn't smaller by the walls' bytes: the shorter index is written over the old one, and the rest of
its room stays unused (`patchGlb`). Skin hidden inside other locks still goes out with both exports.

### No empty normals in an edited hair (2026-12-22)

**The finding.** glTF allows only normals of length 1. When a generated hair's normals are worked out again (Fit to Head,
Fit to Scalp, the brushes, shortening cards), a vertex that no triangle with an area uses gets one of no length, and the
Khronos validator refuses the file. Two things leave such vertices: a card HairDeck made with no size (12 of the 16
corpus hairs have some, 4 to 28 vertices), and deleted cards, whose vertices stay in the file. Nothing looks wrong, since
nothing is drawn there.

**The fix.** `patchGlb` (`viewport/generated.js`), which every edited hair is written through, doesn't write a normal of no
length: the file's own stays, or up if that has none either. So a project saved earlier is mended when its hair is written again.

**Checked.**
- From `modules/hair`: vitest 586 passed (1 new, `tests/cards.test.js`, which fails without the fix); vue-tsc 4, as before;
  `npm run check` exit 0, no check false.
- **21 hairs (16 HairDeck, 4 TRELLIS sculpts, the example),** reshaped, once whole and once with every fourth card
  deleted: HairDeck's had up to 28 empty normals whole and 1,100 to 4,936 with cards deleted, now none. No other byte of
  the 42 files changed. The validator's errors on the HairDeck and example files went from 50,244 to 0.
- **In the built page** (a copy on its own port): the ponytail (seed 42), Fit to Head, two cards deleted, one shortened,
  Export GLB: 0 errors, with 188 empty normals on the stage.

**Not done.** The stage's own copy keeps its empty normals until the hair is written. Deleted cards' vertices still go
out with the file, unused.

### three.js r188 and three-vrm 3.7.0 (2026-12-22)

**What.** The three modules and the engine they are built on moved together: three 0.187.0 to 0.188.0, `@pixiv/three-vrm`
3.5.5 to 3.7.0, the engine from `8ab19b8` to `f229050` (`vrmxg.json`). The engine's own MToon patch is gone, since 3.7.0
has our fixes. So `scripts/engine.mjs` no longer looks for the patch: it checks that the engine's installed three and
three-vrm are the versions this module's `package.json` names, and refuses an engine with others.

**What it looks like.** Pictures of the built app, old and new, in headless Chromium at 1280 x 860, on WebGL and WebGPU:
- The avatar: the same but for 2 levels of 255 on WebGPU. Try On: the same but for the frame counter.
- The hair in Mesh mode, and a generated hair on the head: 5 and 10 % of the picture's pixels moved, by at most 8 levels.
  On WebGPU some 80 pixels moved by more: the frame counter's digits, and a few on the hair's edges.
- The garments: no more than between two pictures of the same version.
- Metal is brighter on r188 (the engine's trial measured it, AB-R-1319). The materials the hair designer draws and
  writes have a metalness of 0.

**Checked.**
- Tests, all passing: hair 586, avatar 126, item 104, stage effects 15, the same counts as before. vue-tsc 4 in the hair
  module and 16 at the root, as before. `npm run check` exit 0, no check false.
- vrmx-core at `3f88d2a` (three 0.188.0, no other change) passes its own 734.
- The engine: its suite passes, and its acceptance matrix is re-blessed on r188 in all six cells (AB-R-1320).

**Not done.** The engine reads characters with its own copy of three-vrm, which stays at 3.5.5 (AB-T-0715), so what this
plan and BEST-PRACTICES say of its spring bones still holds.

### Drawn when something changed (2026-12-26)

- **What:** the stage drew 60 pictures a second, also while nobody touched anything. It now draws when something is different from the last picture (`@/stage/still.js`, shared with the Avatar Editor's stage), and once a second in any case. three.js' own clock is stopped, and the stage begins each frame itself.
- **The finding:** at rest the hair designer took 14 to 20 % of a processor core in VRMX Studio on the Mac, and takes about 2.5 % now.
- **The check:** in the Mac app, with the picture once a second taken away, 20 changes that show: the sample made anew, colors, shade, highlight, choosing a group, hiding, the converted mesh, the views, undo, a guide, wires. After each, the picture on the screen was compared with one drawn on purpose: no difference. A change that the stage was kept from noticing was found by the same comparison, so it can fail.
- **Tests:** 89 in `modules/avatar/tests/still.test.js`, for both stages.
- **Changed with it:** the frame rate in the status bar is measured while something moves, and stays as it was at rest.

### The stage rests when nobody looks (2026-12-26)

- **What:** out of sight for 10 minutes, or at once when the Mac runs short of memory, the hair designer gives back its graphics (`@/stage/nap.js`, `src/naps.js` in the shell). The hair, the steps to undo, what is chosen and the camera stay as they are. It never rests with something unsaved, with steps to undo, while a hair is loading or generated, or while an agent works in it.
- **The finding:** 100 to 170 MB come back. The first version came back slightly darker: the light of the room around had been painted by the old renderer, and the materials were made before the new one had painted it again.
- **The check:** in the Mac app, with a red sample, a group chosen and the view from the left: after a rest the picture has no differing point, and the state is the same. It draws again after about 0.25 s.
- **Tests:** 16 in `modules/avatar/tests/nap.test.js`, for all stages.

### Running the challenge

1. **Pick a reference.** It must be a picture we may use: an original character of ours (as HairDeck's check uses), or
   one made for the purpose in Gaea. Character pictures used as inspiration stay out of the repositories and the
   Library's built-in content.
2. **From a generated hair:** make the hair in Gaea, open it, run A1, make locks from its chains (H2-33), refine, and export.
3. **From scratch:** put the reference on the planes (H2-1) and draw the same hairstyle.
4. **Write down every gap** as it happens, with a screenshot, in `docs/hair/challenge/`. Each gap becomes a row in §4.

## 5. Where every PRD item stands (2026-12-05)

Read from the code, not the README. **Done 28, partly done 5, missing 0.**

| ID | State | What's there / what's missing |
|---|---|---|
| H2-1 | Done (2026-12-05) | Front, back, left and right planes, each with opacity, size and height, kept with the hair project (A3, with A2). The hair-only reference through Gaea: Klein 4B's wig sheet of the front picture, its background cleared, on the front plane, with Another Seed, As It Was and Cancel (`src/gaea.js`). Needs the page's origin in Gaea's Browser origins (Gaea 1.15.0, AB-A-0384) |
| H2-2 | Done | Draw lands on the whole body in the Clay look; Keep curves outside the body (B1, 2026-12-04) puts points on the surface where a drawn curve would cut through the body, on the side the view looks from. A curtain's curves go over the shoulders (B18). Not for dragged anchors or lock widths |
| H2-3 | Done (tip) | Drawing from a curve's tip carries it on, by clicks or a stroke (B2); Shift, a root, a middle anchor or a crown's still start a new curve there. Carrying on from the root is not done |
| H2-4 | Done | Make Curtain (B3, 2026-12-04): from a run of anchors or a hairline curve, a curve from each and from points between, walled in a chain, with a pointed, round or alternating hem, moving in clumps (H2-13) |
| H2-5 | Done | Met by our own scalp cover (B4, 2026-12-04), not a port of V1's "skin" fill: a cap under the locks, from the measured head, with its own hairline and gap. Strands made from a generated hair lie flat on it (B20) |
| H2-6 | Done (B11) | Drill ringlet: a flat Quad ribbon twisted evenly to eight turns (Twist › Turns, up to twelve), wide at the root and narrowing, smooth wraps; on a curve or a profile lock, one step |
| H2-7 | Done (B11) | Curls › Per place: the coil radius and turns at Start, a third, two thirds and the tip; the whole-lock sliders scale them together |
| H2-8 | Done (2026-12-05) | Curls › Lie flat round the coil (on for new curls): a flat profile's width along the coil and its depth out from it, with no frill. Not for waves |
| H2-9 | Done (2026-12-05) | Close the loop on a curve: a profile lock round it with no seam and no ends, on the head without a chain. Not for wall or flat locks, braids, curls or waves |
| H2-10 | Done | A tip colour per group, and a root colour and a shade colour of its own when chosen (B6), written into the item's colour and shade textures |
| H2-11 | Partly | Strand lines in the colour and shade textures, opt in (2026-12-05: Materials › Toon look › Strand lines); the highlight band as a matcap set per group (B12), not a second UV set, since a band along each lock can't make a ring. No clump or nape shading: MToon 1.0 ignores vertex colours, and the band atlas has no place per lock to bake it |
| H2-12 | Done | Colliders fitted to the body inside its skin, and each joint's hit radius kept to its room at rest (2026-12-05), written into the item, used in Try on; a capsule in each eye (2026-12-05) |
| H2-13 | Done | Curves per spring chain (B7, 2026-12-04): a wide lock in one line of walls gets a chain per few curves, blended between them; a curtain starts at 3. Locks from a generated hair's chains: a strand of cards each, on its own chain (B17) |
| H2-14 | Done (2026-12-05) | Accessories in the editor (Q4 settled): a library of 11 of our own (balls, bows, pins, bands, a crown) placed on the hair, slid, sized, turned, paired. One on the hair follows its lock, while edited and swinging, and goes out in the hair item skinned to the lock's chain; one on the head goes out as a pinned accessory item of its own |
| H2-15 | Done | Bottom, Mid, Top and Accent layers |
| H2-16 | Done (B14) | Whole hairstyles (Block out, the sample, Empty, from the example generated hair, your own) and seven built-in elements (fringe, side locks, back, ringlet, upturned strand, flat lock, bun) with pictures, added in one step; your own saved as hairstyles or elements in the browser. Not yet in the project's ZIP or shared between browsers |
| H2-17 | Partly | Width, depth and twist graphs on profile locks, from named shapes (B10), and width and twist on flat locks (2026-12-05); graph shapes of your own, kept in this browser (2026-12-05); not on wall locks (a graph would move their curves) |
| H2-18 | Done (2026-12-05) | Five preset profiles, each editable point by point (the Profile editor); profiles of your own, kept in this browser; an offset from the curve; a hair-card switch (one flat strip). Not alpha-textured cards |
| H2-19 | Done (B9) | Flat locks split into 2–6 points, with depth and spread. Not profile or walled locks |
| H2-20 | Done | Braids (2026-12-05): three strands plaited along a curve, with tightness, width, depth and a tuft after the tie; mirrored; one spring chain. Not the tie itself, plaits of more strands or French plaits |
| H2-21 | Done (2026-12-05) | Lattice: a cage of 2–6 points a side round the selected locks; dragging its points bends them together, one undo step a drag; roots held. New Hair Sheet: a blank cage that is itself a sheet of hair, flat, one point deep, with fewer points than the sheet's anchors. The cage isn't kept in the document |
| H2-22 | Done (2026-12-05) | Vertices, triangles and frame rate; wall segments and closer on bends; per profile lock, its curved edges split 1–4 and a loop length of its own (`core/segments.js`). Not for wall or flat locks, and no budget for the whole hairstyle |
| H2-23 | Done | Live mirrored groups; proportional editing of anchors, along the locks or straight (B13). Groups that aren't mirrored get no paired edit |
| H2-24 | Done | Move, smooth and inflate on the locks' anchors, many locks a stroke (B5), as well as on the generated hair |
| H2-25 | Done (B8) | Try on with motions and colliders; Stiffness, Gravity and Drag for the hairstyle, in the item; Shake; Turn head by dragging. Not per group |
| H2-26 | Partly | Bone controls per lock (2026-12-05): swing Free, Stiff (a stiffer spring, standing in for angle limits the engine doesn't read) or Fixed (no chain), and a root hold of the lock's own, on one lock or many. Forks (child chains) and B7's clumps (chains across curves) were there already. Not a chain shared by several locks, real rotation limits, weights shown or a pose preview |
| H2-27 | Partly | A highlight band with jagged edges and a rim light, carried by the item's MToon, so Try On shows what the game will (B12), and Mesh mode too, kept up while editing (B21); an outline as wide as Spec's (B22); a shadow line set for the hairstyle (B23); lines along open sheets' free edges (B24); a preview light that stays put, as a scene's sun does (B25); the line thinner at the tips and lighter by group (2026-12-05), which stands in for silhouette and overlap thickness. Not yet: a line per lock, or one that thickens at the silhouette as the view turns (MToon can't); a shade colour per group is B6's (done) |
| H2-28 | Done (2026-12-05) | Import Head (VRM); the scalp cover's hairline as 12 points dragged on the head; the root area painted with Paint Roots (R), from the hairline, mirrored, kept in the hairstyle, a warning when a lock is drawn outside it and Select Locks Rooted Outside. A guide only: nothing stops or moves a lock |
| H2-29 | Partly | Locks from a generated mesh's cards (B17): a strand of nearby cards becomes a profile lock along their mean line, lying flat on the head (B20). A profile or flat lock turned into an editable mesh (2026-12-05), shaped with the brushes, in the item as shaped, with the lock kept inside it to go back to. Not walled locks, loops or braids, and no vertex-by-vertex editing with Select |
| H2-30 | Done (2026-12-05) | Help tab (23 topics, with Bones and editable meshes, searched, Show me and Use); a first walkthrough of eight steps, offered once, pointing at the controls; a tool's settings at the pointer while its key is held; radial menus for the tools (Q) and the views (E). Not radial menus for other commands, or a tour per tool |
| H2-31 | Done (2026-12-05) | The Sketch tool (K): freehand strokes on the plane of the side the view looks from (six sides), each shown from its side; eraser, colours, widths; kept with the project, never in the hairstyle; Trace into locks makes a lock of each stroke seen, in one step. Not on the head's surface, and no picking one stroke |
| H2-32 | Done | Open, see-through or solid or wires, draw on it, fit, brushes, export it edited. **But see A1: the fit is wrong** |
| H2-33 | Done | Each chain becomes profile locks, in groups marked "(generated)": a lock per strand of its cards (B17, the default) or one along its joints |

~~**Save today** downloads `hair.vrmxa-hair.json` (the document only).~~ Since A2, Save Project writes the whole project
(§3) and Save Hairstyle Only writes the document. **Export** writes a `.vrmxw` containing the
manifest, `model.glb` (MToon, springs, colliders) and the document in `extensions/x-xocialize.hair-editor/` (marked
provisional). The editor calls Gaea for one step, the hair-only reference picture (H2-1); HairDeck is still run by `scripts/gaea-hair.mjs`.

## 6. Open questions

| # | Question |
|---|---|
| G1 | Order: Phase A in full before the challenge, or A1 (the fit) and A2 (the project), then a first challenge run to rank Phase B? (The second is suggested.) |
| G2 | ~~The web project: the File System Access API where the browser has it, plus a ZIP elsewhere? Or a ZIP everywhere, for now?~~ Decided 2026-12-04: kept in the browser between visits, saved and opened as one ZIP; folder access later |
| G3 | ~~The project file names: `hair.json` and `Design/hairstyle.json`, to match `eyes.json`?~~ Decided 2026-12-04: yes. ~~Does the VRMX-A editor want a Library index above the per-hair folders?~~ Answered 2026-12-05: worked out with the VRMX-A editor, the next module, along with how hair is chosen there; the operator sees a library of hairs to pick from, perhaps with their colours changeable |
| G4 | The extension that carries the document inside the item is provisional (`x-xocialize.hair-editor`). Propose it to `vrmx-specification` (VRMX-W) now, or once the app writes it? |
| G6 | ~~The example hair (`public/samples/hair-mesh.glb`) was made from a third-party character picture. The picture is kept out, as the rules ask; should the hair made from it stay as the repository's sample, or be replaced by one made from an original picture before anything is published?~~ Decided 2026-12-05: it stays. Hair generated with Gaea may be kept even when the picture it came from has restrictions of its own; the picture itself still stays out |
| G5 | PRD Q2 and Q3 (body collision and colliders: Spec only, or the character being dressed?) matter for B1 and A4. Partly answered by A4 (2026-12-04): the colliders are made on Spec but sit on humanoid bones, and vrmx-core's merge puts them on the character's own bones, so they follow a taller or wider character. B1 keeps curves outside whichever body is on the stage (Spec unless another is loaded). ~~Their sizes are Spec's.~~ Answered 2026-12-05: Spec can be changed to suit how we do hair, as long as it stays compatible with VRM export, which we will still support |
| G7 | The scalp cover's default hairline behind is 105°. Run 1's back locks start lower and leave a band of bare head that 140° covers. Lower the default, or wait for more hairstyles (one isn't enough)? Answered 2026-12-05: wait until there is enough data to do it properly. The aim stands: no scalp should show through the hair |
