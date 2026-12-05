# Hair corpus

Our own pictures, and what the local Gaea made from them, kept for testing and developing the hair module and the
VRMX-A module after it. Each item answers a development need, named in its `item.json`. The plan is in
`docs/hair/GAP-PLAN.md`, "Our own corpus".

| Item | Need | What's kept | Used by |
|---|---|---|---|
| [bob-bangs-wig](bob-bangs-wig/item.json) | Fit to Head on a mesh made off the body (run 3, gap 4); a wig sheet for gap 5 | The wig sheet (Z-Image Turbo), TRELLIS.2's sculpt as 38,725 points, its preview, the records for the sheet, the sculpt and four HairDeck seeds | `npm run check` (`scripts/check-sculpt.mjs`) |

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
- **Big files stay out of git.** A full mesh (TRELLIS.2: about 13 MB; HairDeck: 1–2 MB) is git-ignored and made again
  from its record (TRELLIS.2 gives the same file for the same seed, by Gaea's conformance report; a HairDeck seed
  remade gave the same file too; the record's sha256 says whether a remade file is the same). What a check needs from a sculpt is kept as a small points copy
  (`scripts/points-glb.mjs`, POSITION alone), measured against the full mesh in `item.json`.
- **Licence notices travel.** The meshes carry "Built with DINOv3" in their glTF asset record, and the points copy
  keeps it.

## Making an item

From `modules/hair`, with Gaea running:

```
node scripts/gaea-picture.mjs NAME --prompt "…" --negative "…" --seeds 1,2,3,4
node scripts/gaea-hair.mjs ../../work/corpus/NAME/NAME-sN.png --box 0.04,0,0.92,1 --seeds 42,7,3,11 --out ../../work/corpus/NAME/hairdeck
node scripts/gaea-sculpt.mjs ../../work/corpus/NAME/NAME-sN.png --model trellis2-512 --seed 42 --points 40000
```

The box above is for a wig sheet that fills the picture; a portrait needs its own. Then copy the picked picture, the
points copy, the previews worth keeping and the two `steps.json` into `corpus/hair/NAME/`, and write its `item.json`.
