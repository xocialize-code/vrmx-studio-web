# Hair corpus

Our own pictures, and what the local Gaea made from them, kept for testing and developing the hair module and the
VRMX-A module after it. Each item answers a development need, named in its `item.json`. The plan is in
`docs/hair/GAP-PLAN.md`, "Our own corpus".

| Item | Need | What's kept | Used by |
|---|---|---|---|
| [bob-bangs-wig](bob-bangs-wig/item.json) | Fit to Head on a mesh made off the body (run 3, gap 4); a wig sheet for gap 5 | The wig sheet (Z-Image Turbo); TRELLIS.2's sculpt, whole and with its mannequin head taken out, and the hair as 38,001 points; four HairDeck hairs; the records for all of them | `npm run check` (`scripts/check-sculpt.mjs`) |
| [ringlets-wig](ringlets-wig/item.json) | Drill ringlets (HairDeck makes no spirals) | The wig sheet; TRELLIS.2's sculpt whole and hair-only, with the ringlets coiled, and its points; four HairDeck hairs, all straight | `npm run check` |
| [ponytail-wig](ponytail-wig/item.json) | A thick high ponytail (HairDeck: thin cards) | The wig sheet in three-quarter view; four HairDeck hairs, with the tail; TRELLIS.2's sculpt whole and hair-only (some of the bust left), facing front, and its points | `npm run check`, placed by the front of its fringe (its top is the tie) |
| [sweep-wig](sweep-wig/item.json) | Asymmetry and sweep (HairDeck evens them out) | The wig sheet; TRELLIS.2's sculpt whole and hair-only, keeping the lopsided cut, and its points; four HairDeck hairs, even | `npm run check` |

## The rules

- **Only our own pictures.** Made with our image models from a prompt of our own, which describes the hair, the
  framing and the light, and never names a character, a franchise, an artist or a studio. Third-party pictures and
  what is made from them stay in the git-ignored `work/`, as the challenge runs do.
- **Make in `work/corpus/`, keep only what passes.** Look at every picture before spending a mesh on it, and keep only
  the one picked. The other seeds stay in the records, not in the folder.
- **Every file has its record.** `steps.json` (written by `modules/hair/scripts/gaea-picture.mjs` and
  `gaea-sculpt.mjs`) holds each request as sent, its Gaea job, how long it took and the sha256 of each file written;
  `hairdeck/steps.json` (from `gaea-hair.mjs`) holds the HairDeck requests. `item.json` says what was kept and why,
  and what was measured. Gaea's own job records stay out: they hold this machine's paths.
- **Full meshes go to Git LFS** (`.gitattributes`: `corpus/**/*.glb`; the operator, 2026-12-05, until assets move to
  Cloudflare R2). Clone with Git LFS installed to get them. The small points copies a check reads
  (`scripts/points-glb.mjs`, POSITION alone, `*-points.glb`) stay in plain git, so `npm run check` needs no LFS
  download. The records still say how to make each mesh again: TRELLIS.2 and HairDeck gave the same file for the
  same seed when run again, and the sha256 in the record says whether a remade file matches.
- **Take the head out of a TRELLIS.2 wig.** TRELLIS.2 models a wig on a mannequin head, so keep the sculpt as it came
  and a hair-only copy (`gaea-sculpt.mjs --hair-only`, `scripts/hair-only.mjs`), and give the check the hair.
- **Licence notices travel.** The meshes carry "Built with DINOv3" in their glTF asset record, and the points copy
  keeps it.

## Making an item

From `modules/hair`, with Gaea running:

```
node scripts/gaea-picture.mjs NAME --prompt "…" --negative "…" --seeds 1,2,3,4
node scripts/gaea-hair.mjs ../../work/corpus/NAME/NAME-sN.png --box 0.04,0,0.92,1 --seeds 42,7,3,11 --out ../../work/corpus/NAME/hairdeck
node scripts/gaea-sculpt.mjs ../../work/corpus/NAME/NAME-sN.png --model trellis2-512 --seed 42 --hair-only --points 40000
```

The box above is for a wig sheet that fills the picture; a portrait needs its own. Then copy the picked picture, the
meshes, the points copy, the previews worth keeping and the two `steps.json` into `corpus/hair/NAME/`, and write its
`item.json`. Gaea's own job files (`hairdeck/*.json`) stay out.
