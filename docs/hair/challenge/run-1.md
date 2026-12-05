# Challenge run 1: long straight hair, from a generated hair (2026-12-04)

The first run of the reference challenge (gap plan §4, "Running the challenge"), on the "from a generated hair" path,
to rank Phase B. Done in the web editor at `127.0.0.1:5180`, a separate origin, so the project kept at `localhost`
wasn't touched.

## The reference

An original character made for the purpose in Gaea: `image.generate`, Z-Image Turbo (Apache-2.0, commercial use
allowed), 864 × 1152, seed 101, count 4, the third picture. The prompt is ours and names no character, franchise or
artist:

> Anime-style illustration of an original young woman character, waist-up, facing the viewer, head upright, neutral
> friendly expression, plain light grey studio background. Her hair is one even dark chestnut brown colour: long,
> straight and layered, falling well past her shoulders to the middle of her back, with a full straight fringe to her
> eyebrows and two long front locks framing her face and resting on her chest. No hair accessories, no ribbons, no
> clips. Simple white blouse. Clean cel shading, crisp line art, full head and all of the hair in frame.

The four pictures came out alike: a full blunt fringe to the eyebrows, straight hair running past the bottom of the
frame, front locks on the chest. The hairstyle was chosen to stay clear of what HairDeck is already known not to make
(ringlets, ornaments, thick tails, two colours: AB-A-0377), so the run finds the editor's gaps rather than the model's.
The picture is kept in `work/challenge-1/` (git-ignored); it can be made again from the prompt and seed.

## The hair

By [GAEA-STEP.md](../GAEA-STEP.md), with `curl`: box `{x 0.16, y 0.02, width 0.68, height 0.98}` (all of the hair and
the face, to the bottom of the frame), Spec as the body, quality standard, seeds 42, 7, 3 and 11, about 2 s each.

| Seed | Cards | Chains | Bones | Lowest point below the head bone |
|---|---|---|---|---|
| 42 | 89 | 24 | 96 | 381 mm |
| 7 | 49 | 13 | 70 | 400 mm |
| 3 | 38 | 12 | 59 | 362 mm |
| 11 | 42 | 12 | 59 | 383 mm |

- The seeds differ by 8–12 mm on average (`compare-hair.mjs`): much less than the 44–53 mm of the long anime hairs
  in A1b. A clean front portrait of straight hair is the easy case.
- Seed 42 was taken: the most cards, and front locks over the chest as in the picture.

![HairDeck's preview of seed 42](run-1/hairdeck-s42-preview.png)

## In the editor

1. **Open Generated Hair** (the file input, as a user would): opened on Spec with its licence record.
2. **Fit to head:** width 100 %, height 96 %, depth 101 %, moved 0 / −2 / 4 mm. The scalp inside the head went from
   3 % (up to 113 mm deep) to 10 % (up to 4 mm), and the lengths were kept.
3. **Fit to scalp:** 327 vertices pushed out (up to 28.7 mm); 117 left that lie over 30 mm under the surface.
4. **Make Locks from Its Spring Chains:** 24 locks, 7 fringe, 11 sides, 6 back.
5. **Crown**, to cover the top of the head.

![The fitted generated hair, from the front](run-1/generated-fitted-front.png)

![The locks made from its chains, in Mesh mode, from the front](run-1/locks-mesh-front.jpg)

## Gaps found

Each says what was tried, what the editor did, and the Phase B row it bears on.

1. **No blunt fringe.** The picture has a solid fringe to the eyebrows; HairDeck gave a few thin strands with the
   forehead showing, and two long strands hanging across the face to the chin. The locks made from them are the same:
   short separate fringe locks, and one wide lock in front of the face. Making a solid fringe needs a curtain (**B3**),
   and there's no quick way to take the stray strands out (gap 4). (B3's Make Curtain since makes it, from a hairline
   drawn across the forehead.)
2. **The top of the head is bare once the generated hair is hidden.** The chains start below the crown, so the locks
   made from them do too. **Crown** added only its curves (the parting and nine crown curves, `Locks 0` in the panel):
   a crown builds its mesh where wall locks root on its connector, and locks made from chains are profile locks that
   don't. Covering the scalp needs the under-layer surface (**B4**), or locks from chains that can root on the crown. (B4's scalp cover since does this.)
3. **Wide flat slabs.** Each chain becomes one profile lock as wide as the hair its bones move, so the side and back
   locks are broad panels rather than strands. Several chains across a wide lock (**B7**), or splitting a lock into
   strands, would read closer to the picture; width along the lock (**B10**) would let the tips narrow. (B7 since gives
   a wide lock drawn as one line of walls, such as a curtain, a chain per few curves; these profile locks from chains
   are still one chain each: row B17. B17 since makes them strands: a chain's nearby cards as one lock each, on its own
   chain, starting at the crown.)
4. **Taking out or trimming part of the generated hair.** The two strands over the face are cards of the generated
   mesh; the brushes can move them, but nothing selects and deletes cards, or shortens them. New row (**B15**). (B15
   since does this: Select Cards, then Delete cards or Shorten.)
5. **Picking a lock in the viewport.** In Mesh mode, clicking a converted lock didn't select it (the crown stayed
   selected). The outliner lists the locks by group as "Curve 1 … Curve 24", so the lock in front of the face can't be
   told from the list. New row (**B16**): click to select in Mesh mode, and the hovered row lit in the viewport. (B16 since does this: a click selects the lock's
   curve or wall and shows its row, and the crown no longer stays selected.)
6. **Small things.**
   - The crown's group takes a green colour (`#2f5d50`) instead of the hairstyle's.
   - "Look from the top" is covered by "Look from the front" in the view buttons, so a click on it lands on the front
     view.
   - Hiding the generated hair from the Locks workspace takes the Meshes menu; the eye is in the Generated hair panel.

## Not exercised

Drawing onto the body (B1), extending a curve (B2), sculpt brushes on locks (B5), root and tip colours (B6), physics
controls (B8), split tips (B9), ringlets (B11), the preview look (B12), proportional editing (B13) and presets (B14).
The run stopped before refining and exporting: the gaps above stand in the way of a result worth exporting, and the
hand-off of locks made from generated hair is already checked by `check-item.mjs` (A4). The from-scratch path
(drawing the same hairstyle over the reference on the planes) is for a later run.
