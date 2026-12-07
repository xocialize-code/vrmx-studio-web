# Challenge run 4: a hat taken off, through the Mac app's Gaea Item Creator (2026-12-07)

The fourth run of the reference challenge, and the first through the Mac app. VRMX Studio's Gaea Item Creator
(vrmx-studio `Docs/plans/GAEA-ITEM-CREATOR-PLAN.md`) took the picture through Klein and HairDeck and opened the chosen
hair in the hair designer, which saved it in the Library. The question was whether a hair hidden under a hat can be
made at all, and whether the app's pipeline carries it from the picture to the Library.

**The picture is a third-party character.** It, the Klein pictures and the hairs made from them stay on this Mac: the
script runs in the git-ignored `work/challenge-4/`, the app's run in the working folder's `Gaea/`. Only what was learned
is written here, in our words, with no picture of them or of the hair made from them.

## The picture

A kneeling figure, seen a little from below, leaning forward, in a field under a blue sky. Long silver hair reaches
past the waist and blows out to both sides. A wide pointed hat sits over the head and hides the crown, the parting and
the top of the fringe. 1024 × 1536.

## By script first

`node scripts/gaea-hair.mjs picture.jpg --prep hat --prep-seed N --box 0.03,0.05,0.80,0.66 --seeds 42` for Klein
seeds 1–4, and then a wig sheet of the hat-off picture (Klein seed 1) with HairDeck seeds 42 and 7.

| Step | What came out |
|---|---|
| Remove the hat (Klein, seeds 1–4, about 15 s each) | Each run took the hat and its shadow off and drew a believable crown, two with a visible parting. Each kept the bangs, the side locks, the length and the colour, and left the rest of the picture as it was |
| HairDeck on each hat-off picture (seed 42) | Hairs 0.82–0.94 m across, with a lowest point 0.57–0.60 m below the head bone: a cape, because the hair blows sideways. 9–11 mm apart from each other on average |
| A wig sheet of the hat-off picture, then HairDeck (seeds 42, 7) | 0.46–0.53 m across, but with a lowest point only 0.30–0.38 m below the head bone, and redrawn as two front tails |
| The colour check after each edit | Read the hat and coat's purple as "the hair" (hue 265°), and called an unchanged picture "recoloured": it can't see silver hair |

## Through the app

1. **Open Picture** (the run is named after the file) → **Remove the Hat** from the instruction presets (Klein seed 3,
   19 s). The edit sits beside the picture in the right panel; the picture is kept.
2. **The box** round all of the hair and the face, down to the tips: 0.03, 0.05, 0.80, 0.66.
3. **Make Hairs**, four of them: seeds 42, 7, 3 and 11, about 1.6 s each. Seed 42 matched the script's hair for the
   same picture, box and seed. The hair in front was worn on Spec in the engine view.
4. **Choosing by measuring** (`npm run compare-hair`): seed 3 was the narrowest, 0.65 m across against 0.82–0.94, with
   the fewest cards (51), and still 0.48 m long below the head bone. Chosen.
5. **Open in Hair Designer**, with the reference picture left out (it is someone else's character): a new, unsaved
   hair project, the hair as `Design/generated.glb` with HairDeck's licence record. 41 ms.
6. **Fit Generated Hair to Head**, then **to Scalp**: 271 of 9,908 vertices pushed out of the head, by up to 29.9 mm.
7. **Save** as "Long Silver Hair": a folder in the Library in 11 ms, its `hair.json` carrying "Built with DINOv3".

## How close it came

The silhouette is right from the front: long straight silver hair, a full fringe, side locks framing the face. The
crown Klein drew is plausible, and seed 3 keeps the hair falling rather than fanning out. The sideways blow of the
picture is mostly gone, which is what a hair to wear wants. The cape of the other seeds would have needed pulling in by
hand.

## Gaps found

- **The colour check** needs a lightness rule for white, silver and black hair. The app doesn't show it yet.
- **Choosing a seed** still means running `compare-hair` outside the app. The app could show each hair's width and
  length under its preview.
- **The box** is drawn by hand: `image.locate` isn't installed.
- **In the engine view the hair doesn't move:** its springs aren't run there. Try On in the hair designer has them.

## Not exercised

Locks from the spring chains, refining, colour, Try On and export were not run on this hair: the run stopped at the
Library, which was its question. A picture made from a description (`image.generate`) wasn't tried in this run.
