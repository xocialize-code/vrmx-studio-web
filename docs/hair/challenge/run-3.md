# Challenge run 3: three third-party pictures, and a princess's long hair cleaned up (2026-12-05)

The third run of the reference challenge (gap plan §4, "Running the challenge"). It asked two things: how close Gaea's
HairDeck gets from three more pictures, and how much clean-up the hardest of them needs in the editor before it
matches. The run was done on the spare origin (`127.0.0.1:5185`, served from `modules/hair/dist`).

**The pictures are third-party characters.** They, the hairs made from them, the Klein pictures, the TRELLIS.2 meshes
and the exported item stay in the git-ignored `work/` (`work/challenge-3/`, `work/gaea-hair/`, `work/trellis/`). Only
what was learned is written here, in our words, with no picture of them or of the hair made from them.

## The pictures

1. **Princess:** waist-up, turning, one arm held out, long peach-blonde hair blowing out to the side and reaching the
   thighs, a plait running from the top of the forehead back over the crown, a parted fringe with long locks framing
   the face. A busy outdoor background, another figure behind. 972 × 1407.
2. **Gothic:** a low-angle full figure, long messy black hair with strands flying sideways, a fringe across the eyes,
   a skull clip in the hair. 800 × 1200.
3. **Braids:** waist-up, looking down, blue hair with a fringe over the eyes and two loose plaits ending in ribbons near
   the waist, bare shoulders. 828 × 1200.

## Through Gaea

By [GAEA-STEP.md](../GAEA-STEP.md), with `scripts/gaea-hair.mjs`, Spec as the body, quality standard, seeds 42, 7, 3
and 11 (about 2 s each).

| Picture | Box | Width × height × depth of the hair (m), by seed 11, 3, 42, 7 | Lowest point (m above the ground) | Taken |
|---|---|---|---|---|
| Princess, as given | 0.22, 0.00, 0.68, 0.72 | 1.16×1.11×0.56, 0.60×1.28×0.68, 1.10×1.45×0.83, 1.31×1.55×1.02 | 0.49, 0.33, 0.17, 0.06 | none |
| Princess, wig sheet | the sheet | 0.42×0.58×0.42, 0.44×0.63×0.41, 0.47×0.63×0.44, 0.48×0.73×0.45 | 1.03, 0.98, 0.97, 0.87 | s7 |
| Gothic | 0.15, 0.04, 0.72, 0.33 | 0.96×0.72×0.70, 0.61×0.76×0.57, 1.01×0.62×0.59, 0.80×0.86×0.74 | 0.89, 0.85, 0.99, 0.75 | s3 |
| Gothic, ornament removed | as above | 0.85×0.70×0.63, 0.55×0.74×0.42, 1.06×0.64×0.57, 0.88×0.84×0.67 | 0.90, 0.86, 0.96, 0.75 | none (recoloured) |
| Braids | 0.24, 0.00, 0.58, 0.78 | 0.41×0.94×0.49, 0.32×0.70×0.32, 0.29×0.49×0.32, 0.30×0.79×0.54 | 0.68, 0.90, 1.11, 0.81 | s11 |

- **The princess as given came out blowing.** HairDeck builds the hair as the picture shows it, so three seeds of four
  spread 1.1–1.3 m wide and reached Spec's knees or ankles. The Klein wig sheet (the hair alone, from the front, face
  area empty) gave four tidy long hairs ending at the waist, but symmetric, without the plait over the crown, and
  shorter than the picture.
- **Gothic:** seed 3 is the most compact and keeps the fringe over the eyes. The skull clip became one pale card down
  the fringe in seeds 42 and 3. Klein's ornament removal (seed 1) took the clip out and turned the black hair a mid
  brown; the script's colour check passed it (black has no hue to compare). Not used.
- **Braids:** seed 11 gave two clean plaits; the other three shredded them into tufts or sheets. Seed 11's plaits run
  to the thighs (0.68 m), longer than the picture's.

## TRELLIS.2 on the princess wig sheet (an experiment)

The wig sheet through Gaea's `mesh.generate`:

| Model | Time | Result |
|---|---|---|
| `trellis2-512`, seed 42 | 71 s | A good sculpted shape of the hairstyle: 286,000 triangles, solid strands, textured a deeper orange than the picture. No bones, no springs, about 1 m tall, centred on the origin |
| `pixal3d-1024`, seed 42 | 213 s | Gold hair, a black and white shell where the sheet's face area was, loose fragments |

The TRELLIS.2 mesh opens as a generated hair (0 spring chains, 0 bones), but off the head, and Fit to Head then says it
"covers too little of the scalp to fit around it". Scaled 0.73 and moved to where HairDeck's hair sits (a script, by its
bounding box), Fit to Head fits it, and it can be drawn over. It is a shape to trace, not a hair item.

## Cleaning up the princess (wig sheet, seed 7)

Each step in the built editor, on a new project.

1. **Open Generated Hair:** 17,392 vertices, 42,712 triangles, 14 spring chains, 54 bones.
2. **Fit to head:** width 105 %, height 100 %, depth 101 %, moved 2 / 14 / 0 mm. Before, 54 % of its scalp lay inside
   the head, up to 54 mm (run 2's bob: 28 %, up to 18 mm); after, 17 %, up to 14 mm.
3. **Fit to scalp:** 1,065 vertices pushed out (up to 29.8 mm); 688 more over 30 mm under were left.
4. **Make Locks from Its Spring Chains**, as Strands: 62 locks (4 fringe, 20 sides, 38 back) on 303 joints. Only the
   new groups and one empty "Group 1" are in the outliner (run 2's gap 5, the template's six empty groups, is gone).
5. **Scalp cover**, default: 2 mm above the head.
6. **The plait over the crown:** the editor has no braid (H2-20, Missing). Drawn instead as one curve from the top of the
   forehead, 2 cm to her left of the middle, over the top to the back of the head, made a drill ringlet (B11), 10 mm
   wide all along with no point, ten turns. The strands' roots on top stand 22 mm off the head (median of 66, up to
   29), so at 10 mm out it was buried; it had to be lifted to 26 mm. From above and behind it reads as a twisted rope;
   from the side it stands up like a crest. A two-strand twist, not a three-strand plait.
7. **Length:** the 58 side and back strands drawn down 15 cm, gradually from a third of the way along each to its tip,
   as a proportional drag of their tips would (B13). The lowest tip went from 0.88 to 0.73 m above the ground, Spec's
   thigh. (The anchors were moved through the editor's own move, `setAnchors` and one undo step, by a script with its
   own falloff, not by dragging.)
8. **Waves:** the picture's ends wave gently. Waves are set per lock, so the 58 strands took 58 Add Waves (amplitude
   10 mm, 2.5 waves along the lock, side to side, 60 % pure, seeds 1–7 in turn).
9. **Colour:** the generated colour `#e99c82` is close to the picture's mid tones but reads orange-brown in Try On.
   Set to `#f4b496` with the shade `#c8705e`, both taken from the picture's hair, on the hair groups, the cover and the
   plait.
10. **Try On**, held still: "63 spring chains, 298 joints, 7 colliders on the head, neck, shoulders and arms". Long,
    gently waving peach hair to the thighs, the fringe parted over the forehead, the plait on top. The hair stays put
    held still (the colliders fix, a7e6de4).
11. **Export Hair Item:** `challenge-run-3-princess.vrmxw`, 574,827 bytes (`model.glb`, the thumbnail, `vrmxw.json`, and
    the editor's 123,514-byte document). vrmx-core's `checkItem`: no findings. The browser saved it to Downloads; the
    same bytes are in `work/challenge-3/`.

About ten editor actions in all, not counting the 58 wave edits.

## How close it came

Matches the picture: the length to the thighs, the long locks framing the face, the parted fringe, the colour, the
waves at the ends, a plait-like band over the crown.

Doesn't, yet:
- **The plait is a twist** standing up like a crest from the side, not a flat three-strand plait lying in the hair.
- **The asymmetry and the sweep** the wig sheet took away weren't put back: the hair hangs evenly both sides, where the
  picture's sweeps to one side (partly the wind). Not attempted.
- **A bow-like tuft** at the back of the head, from HairDeck's strand roots, was left.

## Gaps found

1. **No braid** (H2-20, P3, Missing). A drill stands in, poorly. Two of this run's three pictures have a plait. Worth
   moving up. (Since done: gap plan, "Braids". The crown plait, made a braid, lies in the hair.)
2. **Waves are one lock at a time.** As tips were before B19: many selected locks should share Add Waves and the wave
   sliders. (B19's pattern: `setLockTips` on many curve ids.) (Since done: gap plan, "Waves on many locks".)
3. **No way to lengthen many locks.** Proportional drag of the tips works but takes a careful pick of every tip anchor;
   a Length control on selected locks (scale from the root, or carry on along the tip's direction) would be one step.
   (Since done: gap plan, "Length on many locks". Longer by on the selected locks, the tip carried on along its own
   direction.)
4. **Fit to Head can't find a mesh that isn't on the head.** A TRELLIS.2 mesh (or any GLB made off the body) lands at
   the origin, 1 m tall; Fit to Head should first move and size it by its bounding box, as the script did.
   (Since done: gap plan, "Fit to Head for a hair made off the body". It is moved and sized to where HairDeck puts a
   hair first, by its top and the band below it.)
5. **The fit started deep**: 54 % of the wig hair's scalp inside the head, up to 54 mm, against 28 % for run 2's bob. Fit
   to Head and to Scalp coped, but the start is worse for a wig sheet; not looked into. (Since: four wig sheets of our
   own started 6–50 % inside, deepest for a bob; long hair started 6–28 %. Gap plan, "Three more corpus items".)

## Not exercised

- The gothic and braids hairs weren't cleaned up.
- Select Cards (B15) for the gothic hair's grey card and the princess's back tuft.
- Saving and reopening the project.
