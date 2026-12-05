# Challenge run 2: a side-parted bob, from a generated hair, to export (2026-12-04)

The second run of the reference challenge (gap plan §4, "Running the challenge"). It used a hairstyle unlike run 1's: short instead of long, a side parting
instead of a blunt fringe, black instead of brown. It went down the "from a generated hair" path all the way to an
exported item, this time using the P1 tools run 1 asked for: Fit to head, Strands (B17), the scalp cover (B4), Try On
and export. The aim was to rank what's left of Phase B (the P2 rows) before the Mac designer. The run was done in the built web editor on a spare origin
(`127.0.0.1:5185`, served from `modules/hair/dist`), so neither run 1's project nor the one at `localhost` was touched.

## The reference

An original character made for the purpose in Gaea: `image.generate`, Z-Image Turbo, 864 × 1152, seed 202, count 4,
the fourth picture. The prompt is ours and names no character, franchise or artist:

> Anime-style illustration of an original young woman character, waist-up, facing the viewer, head upright, neutral
> friendly expression, plain light grey studio background. Her hair is one even jet black colour: a shoulder-length bob
> with a deep side parting on her right, a long side-swept fringe falling across her forehead to one side, the ends
> turning softly inward at the jaw and shoulders, and the hair on one side tucked behind her ear. No hair accessories,
> no ribbons, no clips. Simple navy sweater. Clean cel shading, crisp line art, full head and all of the hair in frame.

What the picture shows, which isn't quite what the prompt asked for:
- A black bob to the shoulders, with the parting a little to her right.
- A fringe swept across her forehead to her left, over one eyebrow.
- The hair on her left tucked behind the ear, so that ear shows.
- The ends cut nearly straight and blunt, only slightly turned in, and longer and fuller on her right.
- The black reads through the cel shading's glossy highlight streaks across the crown and fringe.

The picture is kept in `work/challenge-2/` (git-ignored). It can be made again from the prompt and seed.

## The hair

By [GAEA-STEP.md](../GAEA-STEP.md), with `scripts/gaea-hair.mjs`:
- Box `{x 0.14, y 0.03, width 0.72, height 0.63}`: the hair and the face, down to the ends at the shoulders.
- Spec as the body, quality standard.
- Seeds 42, 7, 3 and 11, about 4 s each.

| Seed | Cards | Chains | Bones | Height of the hair, top to lowest point |
|---|---|---|---|---|
| 42 | 52 | 11 | 30 | 310 mm |
| 7 | 54 | 14 | 65 | 314 mm |
| 3 | 27 | 7 | 31 | 324 mm |
| 11 | 46 | 20 | 101 | 302 mm |

- The seeds differ by 6–9 mm on average (`compare-hair.mjs`), close to run 1's 8–12 mm. A clean front portrait is still the easy case.
- Seed 7 was taken because it has the most cards. HairDeck got the shape right: the side-swept fringe, the parting and
  the bob's outline. The parts it got wrong are the model's, not the editor's:
  - The tips are pointed and ragged, not blunt.
  - A few spiky stray cards stick out at ear level.
  - The black is one flat colour, with no highlight.

![HairDeck's preview of seed 7](run-2/hairdeck-s7-preview.png)

## In the editor

1. **Open Generated Hair** (the file input): opened on Spec with its licence record. The groups take the hair's own
   colour, `#1f1f1f`.
2. **Fit to head:** width 102 %, height 100 %, depth 103 %, moved 1 / 3 / −5 mm. The share of the scalp inside the head
   went from 28 % (up to 18 mm deep) to 11 % (up to 11 mm).
3. **Fit to scalp:** pushed out 365 vertices (up to 29.3 mm). It then reported that "396 more lie over 30 mm under the
   surface" (gap 6).
4. **Make Locks from Its Spring Chains**, as **Strands** (the default since B17): 43 locks (4 fringe, 17 sides, 22
   back) on 182 spring joints.
5. **Scalp cover**, with its default hairline.
6. **Try On**, Sway: "43 spring chains, 139 joints, 7 colliders". Each chain's tail is one of the 182 joints and isn't
   counted as moving, so 182 − 43 = 139.
7. **Export Hair Item…** (File menu): name, Made by, licence (VRM 1.0), and spring colliders on. Out came
   `challenge-run-2-bob.vrmxw`, a 259,536-byte zip holding `model.glb`, the thumbnail and the editor's document.
   - vrmx-core's `checkItem` found nothing: no errors, warnings or notes.
   - The item has 43 springs, 182 spring joints, a skin of 183 joints (the 182 and the head) and 7 colliders. Its 188
     nodes are those 183 and the five body bones the colliders hang on.
   - The manifest carries the editor's credit line.

There was no refining step between 5 and 7. The gaps below are why: each would take a tool the editor lacks, or one
edit per lock.

![The fitted generated hair, from the front](run-2/generated-fitted-front.jpg)

![The 43 strands, in Mesh mode, from the front](run-2/strands-front.jpg)

![The strands and the scalp cover (blue), from the left](run-2/cover-left.jpg)

## Gaps found

For each: what was tried, what the editor did, and the Phase B row it belongs to.

1. **Blunt ends take one edit per lock.** The picture's ends are cut blunt. The strands end in points, as HairDeck's
   cards do.
   - The strand groups' tip setting is already Open, but it only shapes wall locks; strands are profile locks.
   - Each profile lock has its own "Narrow the tip to a point" and "Tip length".
   - Selecting several locks shows "No lock selected", so a blunt bob is 43 separate edits.
   - Turning the ends in, as the picture does a little, is a change of shape on every strand, and nothing does that
     across many locks.
   - New row **B19**: the group's tip setting reaching its profile locks, and one setting changed across selected locks.
     The inward turn bears on **B5** (brushes on locks) and **B13** (proportional editing). (B19 since does the first
     part: the group's Tips set its profile locks, several selected locks share Tips, Tip length and Tip width, and
     an open tip is closed; run 2's bob cut blunt in six actions. B5 since brushes the locks: one Inflate stroke with
     Ctrl/⌘ along the hem turned 13 of the 22 back ends in, level.)
2. **Strand roots at the crown end in square blocks.** Seen from the side, the strands' roots stand out of the scalp in
   stair-steps: the strands look to start at full width with a flat end, at their cards' roots. The scalp cover sits under them
   but doesn't hide them, and between strands the head shows through at the sides, below the cover's default hairline,
   which ends above the ears.
   - Not tried: whether a lock's own root settings round them off.
   - New row **B20**: strands that start on the scalp. Their roots should narrow into it, or start on the cover, and the
     cover should reach down the sides and behind the ears. (B20 since found that most of this was the strands standing
     on edge: started near the crown, V1's frames stand a strand's wide side up like a fin, as 23 of these 43 were. They
     now lie flat on the head, their roots can be narrowed together and are closed, and the cover's own sliders take it
     down past the ears; with the strands flat, the head no longer shows between them at the sides.)
3. **Black hair renders as a silhouette.** In Try On the hair is one flat black shape with no shading. The cause is in
   the item, not only the preview:
   - The colour is read from the generated hair (`#1f1f1f`).
   - The ramp darkens the root to 0.8 × that colour.
   - MToon's shade is 0.68 × the texture (`shadeColorFactor` 0.68 / 0.64 / 0.72).
   - So lit, shaded and root are all near-black. The picture reads its black through highlight streaks, and the editor
     has no highlight band and no shade or rim colour of its own.
   - This bears on **B12** (the anime look, matching MToon), which moves up to P1, and on **B6** (colours per group: a
     shade colour as well as a root).
     (B12 since adds a highlight band and a rim light to the item's MToon. They are added after the light, so they show
     on black; the bob in Try On now has a band of shine across the crown and a lighter outline. The lit and shaded
     sides stay near-black, and the stage's tone mapping, three.js's neutral one, darkens them to 2–3/255.)
4. **The outliner names strands "Curve 10 … Curve 43".** It doesn't name them by the chain or strand they came from
   (`chain`, `chain.b`, …, the names B17 gives them), so a strand can't be found from the list. B16's click-to-pick
   helps in the viewport only.
5. **A hairstyle made from a generated hair keeps the template's six empty groups.** Fringe, Side Fringe, Sides, Back,
   Under-layer and Accents stay in the outliner, carry the template's brown colours, and go into the exported document.
6. **Fit to scalp's message reads wrong for a short hair.** The message "396 more lie over 30 mm under the surface"
   reads as though a quarter of the hair is buried. Not checked: which vertices it counts. If they're the bob's lower
   half hanging below the scalp's edge, they're where they should be, and the message should count only vertices that
   lie over the scalp. This is the fit (A1), not Phase B.

Gaps 4–6 are small and have no rows of their own, as run 1's small things didn't.

## Not exercised

- **Taking out the strays (B15):** the stray cards at ear level weren't removed with Select Cards. That was left for
  a refining step, which wasn't done.
- **Other rows:** drawing onto the body (B1), extending a curve (B2), physics controls (B8), split tips (B9), width
  along the lock (B10), presets (B14) and the curtain (B3).
- **Rows a short bob can't speak to:**
  - Ringlets (B11): this bob has no curls.
  - A long curtain outside the shoulders (B18): its ends stop at the shoulders.

  These rows keep their place because this run had nothing to say about them, not because it ranked them low.
- **The tuck behind the ear:** not attempted. The generated hair and the strands leave both ears covered.
- **Saving and reopening the project:** not done this run. A4's checks cover the round trip.
- **The from-scratch path:** drawing the hairstyle over the reference on the planes is still for a later run.

## Found along the way

`scripts/check-item.mjs` read `report.problems` from vrmx-core's `checkItem`, which returns the list itself, so its
"item passes" checks could never fail. It now reads the list. Run again with the fix, all five of its item cases
(sample, generated, strands, covered, curtain) pass with no errors or warnings, so A4 and the rows checked since still
stand.
