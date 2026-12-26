# Hair module: best practices (running notes)

| | |
|---|---|
| **Status** | Notes, started 2026-12-04. Added to as we find things; later turned into user and developer documentation. |
| **Evidence** | Each note points to where it was found, mostly `GAP-PLAN.md` (§2 Progress). |

How to add a note:
- One practice per bullet, said as what to do.
- Then why, with the number that showed it.
- Then how sure we are:
  - **measured**: tested, with controls;
  - **seen**: observed a few times, not controlled;
  - **rule**: a decision or a licence term, not a finding.
- When a later finding overturns a note, strike it through and add the new one beneath, so the history stays.

## Pictures for Gaea (HairDeck)

- **Draw the subject box around all of the hair and the face.** HairDeck squares it and adds its own margin, and
  that's how its reference boxes work, long hair included. A box off by about 10–15 % moves the hair less than another
  seed does (AB-R-0851). *Rule (HairDeck README), measured upstream.*
- **Get the box from `image.locate` when it's available, and let the user correct it.** Gaea 1.9.0 and later serve it
  through `gaea-plugin-locate`. *Rule; not yet tried here, since the plugin isn't installed on this Mac.*
- **Don't upscale a small picture to rescue it.** A 200 × 294 px picture gave the same cape of sheets upscaled ×2
  (8.5 against 9.2 m² of card). *Measured.*
- **Be wary of small, full-body, standing pictures.** HairDeck spreads their hair into a cape of wide sheets to the
  knees (6.5–9.2 m², against 0.6–4.4 m² for other pictures). A tight box doesn't fix it; a wig sheet does. *Measured.*
- **Don't pre-process with a background matte.** HairDeck removes the background with the same model:
  - an unboxed matte gave hair identical, to the vertex, to the opaque picture;
  - a boxed matte keeps one piece (a single ringlet) and loses the rest.

  *Measured.*
- **Use a front or three-quarter view with the head upright.** That is what HairDeck learned from; a back view or a
  strong tilt adds guesswork. Any box side over about 150 px is enough. *Rule (mlx-3d, from the training code,
  AB-A-0377).*
- **A hand-drawn box is as good as the original's own crop.** Same seed, within 7–14 mm, less than another seed moves
  it; the original's automatic crop once took people in the background for hair. *Measured by mlx-3d (AB-A-0377).*
- **Expect ringlets, ornaments, thick tails and two-colour hair to need the editor.** HairDeck makes no spirals, turns
  ribbons and bows into hair cards, makes a thick tail from a few thin cards, and puts a second colour at the roots
  instead of in whole streaks. Remove ornaments before HairDeck; fix the rest by hand. *Measured with the original
  model too (AB-A-0377, boundary AB-B-0043).*
- **Send HairDeck only the params it lists.** `subject_box`, `seed`, `quality`, `physics`, `texture`, `part`; Gaea
  refuses any other, `background` included (HairDeck decides that from the picture). The steps are in
  [GAEA-STEP.md](GAEA-STEP.md). *Measured (Gaea 1.14.0).*
- **Send Spec again with every job.** MES uploads are single use. In the app, keep Spec's bytes in memory.
  *Rule (MES base).*
- **A short bob from a front portrait is as easy for HairDeck as long straight hair.** Its four seeds were 6–9 mm
  apart, against run 1's 8–12 mm. HairDeck got the outline, the side parting and the side-swept fringe, but made
  pointed, ragged tips where the picture's ends are blunt, and left a few stray cards at ear level. Expect to blunt the
  ends in the editor. *Measured (challenge run 2).*
- **Hair blowing in the wind comes out blowing.** HairDeck builds the hair as the picture shows it, not as it hangs.
  A waist-up figure turning, with long hair flying out, gave hair 1.1–1.3 m wide reaching to Spec's knees or ankles
  (lowest tips 0.06–0.49 m above the ground) in three seeds of four. A wig sheet of the same picture gave 0.42–0.48 m
  wide, ending at the waist (0.87–1.03 m), in all four, but symmetric and without the braid round the crown. A messy
  dark hairstyle with strands flying sideways gave 0.6–1.0 m wide. Prefer a picture with the hair at rest; otherwise
  take the wig sheet and put the asymmetry back by hand. *Measured (three pictures, 2026-12-05).*
- **Braids need seeds.** Of four seeds of a picture with two braids, one gave two clean braids, plaited all the way
  down; the other three shredded them into small tufts or sheets. The good one made them too long: to Spec's thighs
  (0.68 m), where the picture's end near the waist (by eye).
  Make four seeds of a braided hairstyle. *Measured (one picture, 2026-12-05).*
- **For plaits, box the head and the plaits and skip the wig sheet.** A small full-body picture with two long plaits
  (324 × 866), boxed from the top of the head to just below the plaits' ties, kept both plaits in all four seeds. The
  wig sheet had lost the princess's crown plait. *Measured (one picture, four seeds, braids 2026-12-05).*
- **For a picture of our own, prompt the wig sheet directly.** Z-Image Turbo, asked for a wig alone from the front
  with the face area white, gave a faithful sheet in four seeds of four (straight, no ornaments; one drew a white
  mannequin head). HairDeck on it gave four seeds 5–6 mm apart, each starting with 37–50 % of its scalp inside the head
  and fitting to 8–14 %. The prompt is in `corpus/hair/bob-bangs-wig/steps.json`. *Measured (one hairstyle,
  2026-12-05).*
- **Expect HairDeck to even out a lopsided cut.** On our wig sheet with one side cut above the jaw and the other past
  the shoulder, all four seeds came out even: in front of the head the two sides end within 4 mm of each other.
  TRELLIS.2 kept it (4 mm against 254 mm). Trace the asymmetry from a hair-only TRELLIS.2 sculpt. *Measured (one
  picture, four seeds, 2026-12-05).*
- **Expect HairDeck to drop drill ringlets.** On our wig sheet with a drill ringlet each side, all four seeds gave long
  straight hair; TRELLIS.2 coiled both. Make the ringlets with Drill ringlet, tracing a TRELLIS.2 sculpt. *Seen (one
  picture, four seeds).*
- **HairDeck makes a high ponytail from a three-quarter wig sheet, as thin cards.** All four seeds had the tail; it
  fans out into thin cards at the ends, and the sides differ by 30–65 mm. *Seen (one picture).*
- ~~**Give TRELLIS.2 a front view.** From a three-quarter wig sheet the sculpt comes out turned, on a mannequin bust, and
  Fit to Head can't place it (it doesn't turn a mesh). *Seen (one sculpt).*~~ Wrong: judged from TRELLIS.2's preview,
  which is always drawn from three-quarter. Measured, the three-quarter sheet's sculpt faces front (below the chin its
  middle is behind the head, as a front view's is); it was placed wrongly, not turned (next note).
- **Don't judge a sculpt's facing from TRELLIS.2's `preview.png`.** It is always rendered from three-quarter, whatever
  view the picture had. Measure it placed: below the chin a hair's middle is behind the head bone (−100 to −195 mm on
  the corpus's four). *Measured (four sculpts).*
- **A high ponytail's top is its tie, so don't line it up by the crown.** Placed by its top 5 cm, the ponytail sculpt
  went about 110 mm too far forward, and the fit stopped at its width limit (180 %) with 32 % of the scalp inside, up to
  67 mm deep. Lined up by the front of its fringe (122 mm in front of the head bone, as on 16 HairDeck hairs,
  117–128), it ends 22 % inside, up to 15 mm. Fit to Head does this by itself, only when the crown's fit stops at a
  limit: the crown is the better anchor for the bob, the ringlets, the sweep and run 3's two meshes (8–14 % against
  12–22 %). *Measured (four corpus sculpts, run 3's TRELLIS.2 and Pixal3D meshes).*
- **A high ponytail still ends near 20 % inside, whatever the top is taken from.** Its tie stands 41 mm above the
  hair over the head (HairDeck's ponytail: 21 mm). Taking the top over the head fixes the height but lets the tail's
  start into the sizing band; neither way beat 22 % by more than 3 points. Clean the rest with Fit to Scalp.
  *Measured (one sculpt, three placings).*
- **A wider reach doesn't rescue a fit that stopped at its move limit.** Given 60 or 100 mm instead of 30, the
  ponytail placed by its crown stayed at 30 % inside; the whole sculpt found a lower share inside only by moving
  100 mm sideways and shrinking to 90 %, which is no fit. *Measured (one sculpt, two reaches).*
- **To get a lopsided picture from Z-Image, name the sides by the picture.** "Chin length on the left, long on the
  right" gave four even bobs; "on the left of the picture … above the jaw; on the right of the picture … past the
  shoulder" gave one lopsided sheet of four. *Seen (eight seeds).*
- **An ornament on black hair comes out as a grey streak.** A skull clip on long black hair became one pale card down
  the fringe in two seeds of four. *Seen (one picture).*

## Seeds

- **Make two or three seeds of a long hairstyle and choose.** Seed drift is small for short hair (7 mm mean distance)
  and large for long tails and ringlets (44–53 mm), with lengths as different as 388 and 657 mm. A single seed doesn't
  represent the picture. *Measured.*
- **One seed is enough for short hair.** *Measured, on one picture.*
- **Straight, single-colour long hair in a clean front portrait is steady too.** Four seeds of one such picture
  differed by only 8–12 mm, against 44–53 mm for long anime hair with tails and ringlets. *Measured, on one original
  picture (challenge run 1).*
- **Seeds are cheap, so make them side by side.** A warm HairDeck call takes about 0.8 s, so even four take about 3 s, and the
  original's own workflow makes one to four to choose from. *Measured by mlx-3d (AB-A-0377).*
- ~~**Don't choose between seeds from `preview.png`.** It renders the colours wrongly (blonde as olive), so look at the
  hair on the stage. *Seen on all hairs; filed as AB-A-0378.*~~ Fixed in Gaea 1.14.0.
- **On Gaea 1.14.0 or later, `preview.png` can be used to choose between seeds.**
  - Its colours now match the hair's texture: the same hue within 1–10°, at 85–102 % of the texture's brightness.
    On 1.13.0 it was 55–64 %, and 36–52 % of the hair's pixels were darker than half the texture.
  - The shadows are MToon's shade colour, a deeper tone of the same hue.
  - Still look at the shape on the stage: a preview is one view.

  *Measured: the six pictures, seed 42, the same GLBs re-run on 1.14.0.*

## Klein edits before HairDeck (`image.edit`, klein-4b)

- **Offer a "wig sheet" (the hair alone, from the front, face area empty) as a step, not as the default.**
  - It cures the cape from small standing pictures.
  - It cuts HairDeck's seed drift on long hair (53 → 14 mm, 44 → 9 mm).
  - But it redraws every hair as a symmetric front wig: three Klein seeds all gave a one-bun hairstyle two buns.
  - Show the sheet before running HairDeck, so the user can reject it.

  *Measured.*
- **Offer "remove ribbons and ornaments" as a step, with a colour check.**
  - On two pictures it removed the ornaments cleanly, and with them the tufts HairDeck makes from ribbons.
  - On two others it removed a bun with its ornament and recoloured the hair (light blue → orange, → green).
  - Compare the hair colour before and after; on a change, try another Klein seed or keep the original.
  - Tell Klein to keep buns and other shapes made of hair.

  *Measured on four pictures.*
- **Check the colour after every "remove ornaments", automatically.** On the HairDeck plugin's test picture, Klein
  seeds 1–4 (with the buns sentence and the picture's own size) turned the hair grey twice and duller twice. None kept
  it. `scripts/gaea-hair.mjs` measures it: the picture's main hue, its pixels, saturation and brightness, before and
  after. The same Klein seed gives the same picture, so a bad seed stays bad. *Measured on one picture: four runs, and three more with an earlier wording, of which one kept it.*
- **The colour check doesn't see black hair turned brown.** On a picture with black hair and a skull ornament, Klein
  (seed 1) took the ornament out and turned the hair a mid brown. The check reported the hue's pixels at 130 %,
  saturation ×0.89 and brightness ×1.05, and said nothing was wrong: black has no hue to compare, so it measured the
  picture's red accents instead. Look at the Klein picture yourself for dark or grey hair. *Measured (one picture,
  2026-12-05).*
- **Klein takes a hat off well: offer "remove the hat" as a step** (`--prep hat`, `HAT_INSTRUCTION` in
  `scripts/gaea.js`).
  - The picture was long silver hair under a wide hat that hid the crown.
  - Klein seeds 1–4 each drew a believable crown, two with a visible parting. All four kept the bangs, the side locks
    and the colour, and left the rest of the picture as it was. Each took about 15 s.
  - HairDeck on the hat-off picture (seed 42, one per Klein seed) gave hairs within 9–11 mm of each other on average.
    The Klein seed matters less than the HairDeck seed.

  *Measured (one picture, four Klein seeds, 2026-12-07).*
- **The colour check doesn't see silver or white hair either.** On the hat test it measured the hat and coat's purple
  (hue 265°) as "the hair", and called seed 4 "recoloured" when the hair was unchanged. Pale hair, like black, has too
  little hue. The check needs a lightness rule for pale and dark hair. Until then, look at the picture yourself.
  *Measured (2026-12-07).*
- **Hair blowing sideways still makes a cape after the hat is off.** The four HairDeck hairs of the hat test were
  82–94 cm across, with a lowest point 57–60 cm below the head bone. A wig sheet made from the hat-off picture
  (Klein seed 1) narrowed them to 46–53 cm, but they lost length, to a lowest point of 30–38 cm below the head bone. Klein
  also redrew the long blown hair as two front tails. Neither is the hair in the picture. Keep both pictures, and
  choose in the editor, where the cape's width can be pulled in and the length kept. Klein steps chain: a wig sheet
  made from a Klein picture works. *Measured (one picture, 2026-12-07).*
- **As a reference picture, clear the wig sheet's white from its edges inwards, not by colour.** A flood fill through
  near-white pixels from the picture's edges clears the background and keeps every white the hair encloses: the empty
  face, shine highlights, white hair. Clearing all white would hole the highlights. On our test picture the fill cleared
  65 % of the sheet. Klein kept the picture's hair clip, as the wig instruction asks. Each seed takes 11–15 s on this
  Mac. *Seen (one picture, two seeds, 2026-12-05).*
- **TRELLIS.2 on a wig sheet makes a sculpted shape, not a hair item.** Through Gaea's `mesh.generate`
  (`trellis2-512`, about 70 s), the princess wig sheet gave a good textured shape of the hairstyle: 286,000 triangles,
  solid strands, no bones or springs, about 1 m tall and centred on the origin. It came out a deeper orange than the
  picture. It opens as a generated hair, but Fit to Head can't find it there ("covers too little of the scalp"): scaled
  0.73 and moved onto the head by hand it fits, and it can then be drawn over. Pixal3D (`pixal3d-1024`, 213 s) made
  the hair gold, built a black and white shell where the sheet's face area was, and left loose fragments. Use TRELLIS.2
  as a shape to trace, not as the hair. *Measured (one picture, 2026-12-05).*
- **Send a transparent picture to Klein as it is, not flattened onto white.** Flattened, it lost the hair colour in
  three seeds of three (grey-green). As it is, the background comes back black, which HairDeck removes. *Measured on
  one picture.*
- **Don't redraw the hair onto a picture of Spec.**
  - HairDeck takes its scale from the body you send, not from the picture, so this can't fix the size, and the fit came
    out worse.
  - Klein also loses the style and carries over clothes and pose.

  *Measured.*
- **Never give Klein Spec's bare base body as a picture to edit.** It draws clothing onto it unpredictably. Use a
  clothed or head-only picture if Spec must appear. *Seen.*
- **Say what to keep, explicitly and by side.** Klein drifts toward symmetric, tidy hair; asymmetry, buns and colours
  need naming in the instruction. *Seen.*
- **Don't use the wig instruction on a plain hair; it invents ornaments.** On a portrait of our own with a straight bob
  and no ornaments, all three Klein seeds added ribbons or tasselled clips at the temples and made the straight ends
  wavy. The instruction asks Klein to keep "ribbons … and hair ornaments", which seems to invite them. *Measured (one
  picture, three seeds, 2026-12-05).*

## Fitting on Spec

- **Run Fit to head on every generated hair.** The size HairDeck gives varies from hair to hair, with no common lean
  (12 under 100 %, 15 over), so there is no fixed correction to build in. Fit to head brings the scalp shell from
  1–84 % inside to 6–26 %. *Measured.*
- **A mesh made off the body (TRELLIS.2, Pixal3D) goes straight to Fit to head.** It is moved and sized to where
  HairDeck puts a hair first, then fitted: run 3's TRELLIS.2 sculpt went to 51 %, then 70 % → 13 % of its scalp inside,
  as HairDeck's hairs end. Don't size it by its bounding box first: the box counts the long hair, and the script that
  did (73 %) left it too big for the fit to shrink. *Measured (run 3's TRELLIS.2 and Pixal3D meshes).*
- **HairDeck puts every hair on Spec in the same place:** its top 212–240 mm above the head bone, 5–8 cm below it
  about 200 mm wide and 235 mm deep, its crown centred. What varies is the cap's size against the head, which is
  what Fit to head corrects. *Measured (37 hairs).*
- **Check the eyes from the front and from each side: a thick side lock can sink into the eye socket.** Spec's eye
  whites sit a few millimetres back in their sockets, so a lock whose inner side passes just inside the face beside the
  eye shows only through the eye opening, as a wedge of hair-coloured eye white at the outer corner. Fit to Head, Fit to
  Scalp and Keep curves outside the body don't see it: their head field, measured by rays from outside, treats the
  socket as a dent and puts the surface at the eye white. On run 2's bob the two big profile locks framing the face
  (radii up to 33 mm) sat 1–5 mm in front of the eyeballs, 83 and 11 rays of the eye whites from the front, and up to
  30 from 25° to the side. Moving each lock's eye-height anchors out and back, tapered to nothing at root and tip, cleared
  every angle from −40° to 40°: 8 mm out and 8 mm back for one, 10 mm out and 12 mm back for the other. Near-black hair
  hides the wedge; a mid colour shows it. *Measured (run 2's bob, ray checks over seven angles, 2026-12-05).*
- **Thin the outline at the tips rather than narrowing it all over.** MToon's width texture works on both renderers,
  and Line at tips at 10 % took a 2 mm outline from 13,985 to 8,689 changed pixels from the front on run 2's bob (WebGL
  13,705 to 8,317); in screenshots the change falls at the lock tips. The heavy tip lines go, the line up each lock stays. A lighter weight
  for a whole group thins its line everywhere: every group at 25 % left 5,753. Edge lines sit at the tips and thin
  with them. *Measured (the pixel counts) and seen (where they fall), run 2's bob, 2026-12-05.*
- **Use the editor's eye check (Meshes › Check Hair in the Eyes), and move the lock past the eye's corner, not into
  it.** On run 2's bob, Move Hair Clear of the Eyes took the two side locks 12 and 14 mm out and back at eye height (two
  anchors each), and an independent ray test (perspective rays from the camera, its own code) then read zero at −40°,
  −25°, 0°, 25° and 40°, in front of the eyes and just behind them. The hand fix above (8–12 mm over seven anchors) left
  nothing visible in front of the eyes (one ray at −40°), but pushed part of both locks up to 6 mm behind the eye whites'
  outer corners, inside the head: hidden, yet hair inside the eyeball, which the check counts (5–27 rays at 0°, ±25° and
  ±40°). *Measured (run 2's bob, 2026-12-05).*
- **For a low-cost character, turn profile locks into hair cards rather than lowering their segments.** On run 2's
  bob, every lock as a card took 6,960 quads to 2,208 (vertices 7,224 to 3,969), and from the front it still read as
  the bob. A card has no thickness, so it shows edge-on from the side. *Measured (run 2's bob, 2026-12-05).*
- **Save a graph you tuned as a shape of your own before moving on** (Along the lock › Save Shape). It is kept in
  this browser only, not in the project, so it won't follow a project to another browser or to the Mac. *Rule
  (2026-12-05).*
- **Clear the eyes before Try On, because the eye colliders only keep swinging hair out.** Each eye's capsule fills the
  opening's middle and stays inside the skin round it (hair 2 mm off the face is outside it). A joint resting inside
  one at export is pushed out when worn. The sample and run 2's bob had none closer than 9.7 mm. *Measured (Spec,
  2026-12-05).*
- **Look before keeping a fit on a hair that already cleared the head.** The fit can make it worse (1 % → 9 % inside).
  *Measured, one case.*
- **Fit to head before Fit to scalp.** Fit to scalp pushes single vertices out and leaves anything deeper than 30 mm
  alone, so it tidies; it can't place. *Measured.*
- ~~**Read a fit that ends on a limit (90 % size, 30 mm move) as "wants more".** The limits should be relaxed (a gap-plan
  item). *Measured.*~~ Overturned: opened to 50–200 % and 100 mm, those hairs gained nothing.
- **Don't read a fit that ends on a limit as "wants more".** Of seven such hairs, two were fits that made the hair worse
  (Fit to head now leaves such a hair at its size and says so). Given more room, four of the others ended with more of
  the scalp inside, and one gained 2 points. *Measured, seven hairs.*
- **Keep the lengths on when fitting long hair.** A size about the head's centre swings the lengths out with it: the
  example's back went from 157 mm to 293 mm behind the head. With the lengths kept it reaches 240 mm, and over 59 hairs
  no more of the hair sits inside the head than after the plain fit. *Measured.*
- **To compare with the plain fit, use Undo hair change right after Fit to head.** It takes back the reshaping and leaves
  the fit's placement. Reset and a second Fit to head take the reshaping out too, keeping later Fit to scalp pushes and
  brush strokes. *Rule (how the editor works).*
- **Locks made from a generated hair's chains leave the top of the head bare.** The chains start below the crown,
  and Crown builds its mesh only for wall locks rooted on it, not for these. Keep the generated hair visible over the
  scalp, or draw wall locks from the crown, until there's an under-layer surface (B4). *Seen (challenge run 1).*
- **Add a scalp cover under locks made from chains** (Guides › Add Scalp Cover), instead of keeping the generated hair
  over the scalp. It covers the top of the head down to its hairline, with the defaults clear of the ears on Spec.
  *Seen (challenge run 1's project).*
- **Measure the head again after changing the body.** The cover keeps the head's shape it measured, so a stored
  project rebuilds the same; it doesn't follow a new head by itself. *Rule (how the editor works).*
- **Bring the cover's hairline behind down to where the back locks start.** With the default 105°, run 1's back locks
  left a band of bare head under the cover's edge; 140° covered it. *Seen (one hairstyle).*

- **Take the head out of a TRELLIS.2 wig before fitting or tracing it.** TRELLIS.2 models a wig on a head: seven runs
  of seven on our bob wig sheet had a mannequin inside the hair (97–170 cm² of surface in the face window, against
  0–0.6 cm² for HairDeck's hairs), whatever the sheet's face area was: white (three seeds), transparent (a dark head),
  or opened into the background by erasing the chin line (two seeds). The head skews the fit: the whole sculpt was
  widened to 121 % and reached 213 mm into Spec's head, the hair alone 110 % and 34 mm. The mannequin is light and the
  hair dark, so drop the triangles lighter than 0.5 in the base colour (`scripts/hair-only.mjs`): 15 % of them went and
  the face window was empty. That won't work for light hair. *Measured (one sheet, seven sculpts, 2026-12-05).*
- **A sculpt's points are enough to test its fit.** 40,000 of a TRELLIS.2 mesh's 230,000–310,000 vertices, every k-th,
  gave its placing scale within 0.3 % and its scalp inside after the fit within 1.5 points, in 455 KB instead of
  13 MB (`scripts/points-glb.mjs`). *Measured (two sculpts; the hair-only one: scale 0.4029 against 0.403, 16.5 %
  against 16 % after).*
- **TRELLIS.2 gives the same mesh for the same picture and seed.** Seed 42 run again, 114 s and not from a cache, gave
  the same file, sha256 equal; so did a HairDeck seed. Keep the record, and a mesh can be made again. *Measured (one
  each).*

- **A wig sheet doesn't start deep as such.** Three wig sheets of long hair (ringlets, a ponytail, a lopsided cut)
  started 6–28 % inside the head, against 37–50 % for a bob sheet and 54 % in challenge run 3. Short hair over the
  crown starts deep. And a hair that starts nearly clear can come out a little worse: 6 % → 10 % and 8 % → 12 % in two
  seeds of twelve. *Measured (four wig sheets, sixteen seeds, 2026-12-05).*

## Drawing

- **Plan a hairstyle with the Sketch tool over the pictures before drawing locks, one side at a time.** Rough the
  outline and the main locks from the front, then the side, each in its own colour; each side's lines show only from
  that side, so they never clutter the other views. Trace into locks from the side that faces the hair: a stroke
  along the head's outline as seen (the back, from the side) lands where the surface turns away. *Seen (the sample on
  5185, H2-31).*
- **A lock drawn too short: start drawing on its tip to carry it on, rather than moving its anchors.** The new
  anchors join the same lock and its wall, so the guide crossings and painted twist stay where they were; hold Shift
  for a new lock from the tip. Where locks overlap on screen, turn the view until the tip is clear of other anchors:
  the nearest anchor under the pointer is the one taken. *Measured (the sample's fringe, B2).*
- **For a lock that forks near its end, make it a flat lock and split its tip** (the flat lock's panel, Split tip),
  rather than drawing each point as a lock of its own: the points stay together on one spring chain and swing as one.
  Three points cost about twice an unsplit flat lock's triangles (47 against 23 on a 100 mm lock), all in the points.
  *Measured (B9); the one chain is how the rig works.*
- **Keep each point at least 1.3 mm wide where it splits** (the lock's width over the number of points). Narrower, the
  welds close the lower part of each point into a line: on a 4 mm lock, six points closed over their last 43 %, three
  only over their last 14 %. *Measured (B9).*
- **For a drill ringlet, use Drill ringlet on its curve; for an open, springy coil, a curl that lies flat.** A drill
  twists a ribbon about a straight-ish curve, so it wraps round itself with no hollow: draw the curve where the drill
  hangs, then set Turns (eight for a drill to the waist). *Seen (the walkthrough's two tries); B11 measured the twist.*
- **Keep Lie flat round the coil on for a flat profile on a curl** (on for new curls). Off, the profile is carried on
  the line's own frames and its width lies about 0.6 along the coil's radius, turning edge-on and back, so it stands
  out like a frill (the walkthrough's first drill), with "turns with the coil" or without; on, its width lies along
  the coil (0.001 along the radius) and the ribbon winds round it evenly, as a ribbon round a rod. Curls saved before
  it keep their old shape until it's turned on. *Measured (H2-8, a 29 cm lock, 15 mm coil); seen on 5185.*
- **Keep Smooth wraps on for a strong twist** (a drill has it on). Without it the
  loops follow the line's spacing, and eight turns on a 25 cm lock came to 103° a loop, which shows as facets; with it,
  under 30°, at about four times the loops. *Measured (B11).*
- **For a bun's ring or a band, close the curve rather than drawing two locks to meet.** Draw the ring with at least
  three anchors (six read round on a 70 mm ring), then Close the loop in its panel and add a profile: it goes round with
  no seam, no ends and no join to hide. Put the join where it shows least: the profile's start settings and the root
  colour sit there, the end's settings and the tip colour on the far side. A loop stays on the head without a spring chain. *Seen (a ring of six anchors on 5185); rule
  (how the editor works).*
- **For a coil wide at the root and tight at the tip, set the curl per place** (Curls › Per place) rather than drawing
  the taper into the curve. *Rule (how the editor works, B11).*
- **To bend a set of locks as one shape (a curtain swept to one side, a back panel curving in), use a lattice, not
  proportional editing.** Select them, Lattice, and drag a cage point, or Shift-click several and drag them together: the cage passes
  through its points, so the hair at a dragged point moves as far as the point and the hair two points away doesn't
  move. Keep the counts low (3 a side) for broad bends; more points bend in smaller pieces. The cage stays bent
  between drags; after Undo, or an edit with another tool, it comes back square round the hair. Locks rooted on a crown keep their roots
  whatever Hold roots says: a lattice never moves the crown. *Seen (the sample's back on 5185);
  measured (H2-21's tests).*
- **Start a part from an element, then reshape it, rather than drawing it from nothing.** The Preset Library's
  elements land where they were made on Spec, in the hairstyle's colour and selected, so the Move brush or
  Proportional editing can take them where they need to go straight away; Undo takes the whole element back. *Rule (how
  the editor works, B14).*
- **When a lock comes out right, save it as an element** (select it, Preset Library › Save Selection as Element)
  before moving on: the next hairstyle can start from it. Saved elements are kept in this browser only, so save the
  hairstyle or project too if it must move. *Rule (how the editor works, B14).*
- **Pick the picture's side to match where the element sits** (Back for a bun or a back panel, Side for a lock that
  stands up): the picture is framed on the hair alone, without the head, seen from that side, so it shows the element
  as it will be seen. *Seen (B14's pictures, one at full size).*
- **Turn on Edge lines for split tips seen flat.** Without it, a flat lock's points show no line along their sides or
  in their notches from the front, as any open sheet (B22); with it, every notch is lined. *Seen with it (B9); without
  it, B22's rule.*
- **Make a blunt fringe as a curtain from a hairline curve.** Draw a curve across the forehead where the hair starts,
  then Make Curtain with the length to the eyebrows (about 110 mm on Spec). Run 1's generated fringe was a few thin
  strands; the curtain is one solid sheet. *Seen (challenge run 1's project).*
- **Hang a back curtain from the crown's lower connector, not from a separate curve.** Its roots then go into the
  connector and the crown meets the curtain loop to loop. *Rule (how the editor works).*
- **Make a long curtain with Keep curves outside the body on, in the Clay look.** Its curves then go over the shoulders
  and fall behind them; with it off, a curtain wide enough to reach the sides falls straight through them (on Spec a
  40 cm curtain from the crown's connector: eight curves, 8–12 cm of each inside). A curtain only behind the ears needs
  nothing: on Spec the head stands out farther behind than the shoulders. *Measured (B18).*
- **After a long curtain goes over the shoulders, look at the shoulder tops in Mesh mode.** The curves stay out, but
  between side curves that both went over the sheet can cut the shoulder's corner (on Spec 25 of 2,270 vertices on a
  60 cm curtain, the median 13 mm in, the deepest 40). *Measured (B18).*
- **Hair resting on the shoulders or the nape can be judged in Try On.** The colliders sit inside the skin and each
  joint's hit radius is kept to its room at rest, so locks lying there stay put held still (a 60 cm curtain moves 8 mm
  at most, where it swung 36 cm). *Measured (colliders inside the skin).*
- **A collider must sit inside the skin, and no joint's hit sphere may start inside one.** Spring hair touching a
  collider at rest is thrown off it at the first frame, and the springs keep it swinging: a capsule 8 mm above the
  shoulders was enough to sprawl a curtain. Fit colliders a few millimetres under the skin and keep each hit radius
  under the gap between that joint's tail and the nearest collider. Place a capsule in the body's axes, not a bone's:
  a chest bone turned at rest (Spec's by 19°) tilts everything written in its space. *Measured (colliders inside the
  skin).*
- **A lock laid over strands made from a generated hair must clear them, not the head.** The strands' roots on top of
  a long hair stood 22 mm off the head (median, up to 29), so a plait drawn 10 mm out was buried; at 26 mm it showed.
  Measure where the strands are before drawing over them. *Measured (challenge run 3).*
- **Wave many strands at once, not one by one.** Select them (a group's Select the locks, or Shift-clicks) and use
  the Waves block under Tips: each gets a seed of its own, so they wave out of step, and one Depth sets them all.
  *Rule (waves on many locks).*
- ~~**A drill ringlet stands in for a plait only from above.** Ten turns, 10 mm wide and level, it reads as a twisted rope
  from above and behind, and as a crest standing up from the side. There is no braid yet (H2-20). *Seen (challenge
  run 3).*~~ Use a braid (H2-20), below.
- **Make a plait a braid on one curve down its middle.** Make Braid plaits three strands along the curve, each over
  and under in turn, gathered at a tie into a tuft. On run 3's princess, the crown plait made a braid lay in the hair
  as a plait from above and behind. *Seen (braids).*
- **Plait with wide, flat strands and short stitches.** Round strands, with a stitch as long as the plait was wide,
  read as a rope from the face, with gaps. Strands pressed to 0.43 of their width, overlapping, with a stitch half as
  long as the plait is wide, read as stacked V's. Those are the defaults; raise the Tightness to pack them closer.
  *Seen (braids, from the face in the browser).*
- **Replace a generated plait's strands with one braid.** Make Locks from Its Spring Chains cuts a generated plait into
  short strands of 5–11 cm (61 for two plaits). Delete them, draw one curve down each plait's middle, and make it a
  braid. Seed 11's plaits measured 35–45 mm wide, with a tuft about a fifth of their length, so Width 40 mm and Tuft 20 %
  are a start. *Measured (one hair, braids); not yet compared side by side.*
- **Draw a crown plait's curve above the hair by half the plait's depth.** The curve is the plait's middle, so half
  the plait lies below it. *Rule (how the braid is built).*
- **One spring chain carries a plait.** Twin plaits, each on its own chain, swung against the back in Try On's Sway
  without blowing up. A downloaded VRM character's plaits use one chain each as well. *Seen (braids).*
- **A plait can be built cheaper from overlapping pieces.** A downloaded VRM character's 70 cm plaits are pairs of
  separate closed pieces, about 10 cm long, one each side of the plait's line, a pair every 6–8 cm, leaning more toward
  the tie. That comes to about 1,850 vertices a plait, against about 3,000 for our continuous strands. *Measured (one
  model; its licence keeps it to our own reference).*
- **Keep a curtain in its own group, or in one with open tips.** Pointed or gradual tips gather the whole hem into one
  point. *Rule (how the conversion works).*
- **Draw the hairline in the group whose colour the curtain should take.** A new curtain takes the colour of the first
  group with hair in it; on run 1's project that was the group the hairline was drawn in. *Seen.*
- **To find a lock's row, click the lock in Mesh mode.** The outliner opens its group and scrolls to it; the "Curve N"
  names don't say which lock is which. Hide the generated hair first: a click passes through it, so it would pick a lock
  behind it you can't see. *Seen (challenge run 1's project).*
- **To find where a row's lock is, point at the row.** It lights in the viewport, on top of the other hair, in either
  mode. *Rule (how the editor works).*
- **Fit the generated hair to the head before making locks from it.** The locks are made where it is shown; the example
  hair as it opens has its scalp part inside Spec's head, and half the locks' anchors went inside with it (median 18 mm).
  After Fit to head and Fit to scalp, 7 of 670. *Measured (example hair, strands and one per chain alike).*
- **Delete stray cards of the generated hair before making locks from its chains.** A chain whose cards are all deleted
  then makes no lock. A stray usually shares its chain with other cards (run 1's hair: 5 of 24 chains carry one card),
  so its lock still comes: delete that lock in the outliner too. *Seen (the example hair, run 1's seed 42).*
- **Shorten a card rather than brushing its tip up.** Shorten keeps the card on its own line and its tip tapered; the
  move brush bends it. *Rule (how the editor works).*
- **Give a wide lock several spring chains: Curves per spring chain in its group's panel.** One chain across a wide lock
  runs along the middle of the sheet, which on a curved forehead is inside the head: for a fringe 100° wide, 10.1 mm
  inside, so in Try On the sheet is pulled into the head and moves as one plate. With a chain per three curves every
  joint sits outside (the deepest 2.4 mm out) and the sheet moves in clumps. A curtain starts at 3. *Measured (a 10 cm
  sphere head; 60° wide: 1.2 mm inside with one chain).*
- **Draw a lock over the shoulder from the side it should lie on.** Where the way between two points would cut through
  the body, Keep curves outside the body puts points on the surface facing the view: draw from the front for a lock
  over the front of the shoulder, from behind for one over the back. *Rule (how the editor works).*
- **Locks down Spec's back don't go into the body anyway.** Its head sticks out farther back than its shoulders, so the
  way from the back of the head to the back stays outside; the shoulders, from beside the ear to the chest, are where
  curves went in (nearly half the span, from 0.53 to 0.99 along it). *Measured (Spec).*
- **Use clumps with open tips, and draw the lock as one line of walls.** Pointed tips meet in one vertex, pinning the
  clumps together at the tip. A ring of walls, a lock that branches, and a lock that a fork joins keep one chain whatever
  the setting. *Rule (how the rig works).*
- **Make locks from a generated hair as strands, not one per chain.** A HairDeck chain carries up to 11 cards side by
  side, so one lock per chain is up to 8 cm wide and moves as one; as strands, a chain's nearby cards make a lock each
  (median half-width at the root 27 → 8.5 mm on run 1's s42), each on its own chain. *Measured (example hair, run 1's
  s42 and s7).*
- **A HairDeck chain starts below the crown; its cards start at the crown.** So the end of a card nearer the chain's
  first joint can be its tip: the root is the end farther from the chain's tip. Locks along the joints miss the top of
  the head; strands of cards don't. *Measured (example hair).*
- ~~**Blunting strands' tips is one lock at a time, for now.** A group's tip setting (Open) shapes wall locks only.
  Strands are profile locks, each with its own "Narrow the tip to a point" and "Tip length", and the panel can't edit
  several selected locks at once: run 2's bob had 43 (B19). *Seen (challenge run 2).*~~ B19 changed this (below).
- **Cut a bob's strands blunt by group:** the group's Tips to Open, then Select its locks and Tip width 100 %. Tip
  width is a share of each lock's own middle, so wide and narrow strands keep their sizes. Leave the fringe's points
  if the picture's fringe is wispy. *Seen (run 2's bob, B19).*
- **For one straight edge, use the group's Straight hem as well as blunt tips.** Open tips alone end each lock square to
  its own direction, so leaning locks end on slants and at different heights. Do both: Tips to Open with Tip width 100 %
  closes the gaps between the points, then the hem puts the ends on one line. With pointed tips left on, the hem gives a
  row of narrow, flat ends. *Seen (the bob corpus hair s42, 2026-12-22).*
- **Leave a new hem where it starts, then adjust.** It starts where the long locks end: 12–21 mm off the back of the four
  bob corpus hairs (about 390 mm long), reaching 17–19 of their 18–20 locks. In a Sides group it reaches only about a
  third; the short locks framing the face stay as they are. *Measured (`suggestCut`, 2026-12-22).*
- **Cut the hem before judging how the hair swings.** A cut lock's spring chain stops where the hair does: the long sweep
  cut to the chin went from 172 joints to 109. *Measured (corpus sweep s42, 2026-12-22).*
- **A wide profile lock starting near the crown needs Lie flat on the head.** With V1's frames its wide side stands up
  out of the head like a fin, and stays that way all the way down; half the strands of each generated hair did (median
  27–47°, against 89–90° lying flat). Locks made from a generated hair lie flat by themselves since B20; switch it on
  for a wide profile lock you draw from the top of the head (Profile panel, or several at once). A lock rooted on the side of
  the head lies flat either way. *Measured (example hair, run 1's s42 and s7, run 2's bob).*
- **Narrow strands' roots where they part at the crown:** Select its locks, then Root width (45 % on run 2's bob). The
  roots then go into the scalp rather than standing on it in blocks. *Seen (run 2's bob, B20).*
- **For a root narrow only at the scalp, use Along the lock › Width › Thin root, not Root width.** Root width eases
  over half the lock (at 40 % it is still 79 % wide 30 % of the way down); Thin root is full width by 12 %. Put Root
  width back to 100 % first: the graph multiplies it (45 % × 35 % on run 2's bob would leave 16 %). Pinch and Clump end
  gather a strand in the middle or near its end. *Measured (`tubeRadius`, `graphAt`; B10).*
- **For a flat lock that ends narrower but blunt, set its Tip to 0 % and use Along the lock › Width › Taper.** The
  graph narrows the strip before the tip does, and with Tip on the strip still comes to a point over its last quarter
  (the default 25 %); at Tip 0 %, Taper ends it at 35 % of its width. Twist on a flat lock turns it on top of its
  anchors' rotations: Half turn shows its back at the tip. *Rule (how the editor works, `ribFrame`; H2-17).*
- **Turn strand ends in with Inflate and Ctrl/⌘, in the Locks workspace.** A stroke along the hem from behind pulls
  the ends under it in towards the head, level and with the roots held; on run 2's bob one stroke moved 13 of its 22
  back ends, 17 mm in the middle. Start the stroke on a lock (off them it turns the view), go over the hem more than
  once for the ends it misses, and select locks first to keep the brush to them. Below the ears nothing keeps the ends
  out of the neck. *Measured (run 2's bob, B5).*
- **To turn one lock's end in exactly, move its tip with Proportional editing on (O).** Along the locks, the anchors
  before the tip follow less and less, so the lock bends smoothly instead of kinking at its last anchor, and the locks
  beside it stay (a wall lock's two curves move together). Set the reach to two or three anchor spans: run 2's strands have anchors about 38 mm apart, so 30 mm
  reached nothing and 120 mm bent the last four. *Measured (run 2's bob, B13).*
- **To lengthen many strands, select them and use Longer by, not a drag of their tips.** Each grows by the same
  amount along its own line, with its root and its first third kept, and the tip carries on along its own direction;
  on run 2's bob, +50 mm on all 43 strands came within 0.23 mm of 50 mm (median; 0.93 mm at worst). Keep proportional
  drag (above) for shaping one lock's end. Select both curves of a wall lock, or its wall goes uneven. *Measured (run
  2's bob).*
- **If the head shows between short strands at the sides, lower the cover before adding locks.** Hairline at the sides
  and Hairline behind take the cover down past the ears (on run 2's bob, 110° and 125° bring its lowest point from
  75 to 36 mm above the head bone at the sides). Lying flat, run 2's strands closed the gaps by themselves. *Measured
  (run 2's bob).*
- **Split a round lock only where it is seen up close.** Split ×4 on the sample's one round side lock (8 → 32 points
  round) more than doubled the whole hairstyle's vertices (1,671 → 3,791); with a 4 mm loop length as well, 5,295. A
  lock 9 mm wide looked the same in the viewport either way. Quads and other cornered profiles don't change. *Measured
  (the sample).*
- **Make the root area from the hairline, then paint or rub out what differs, and check before export.** From the
  hairline gives the area above the cover's hairline in one step (45% of Spec's head for the usual hairline); a lock
  drawn outside it says so at once, and Curves › Select Locks Rooted Outside finds the rest. Every lock of the sample
  roots inside the usual hairline's area. *Seen (the sample and the empty head, H2-28).*
- **Put an accessory on the lock it belongs to, and it goes out with the hair.** One put on the hair follows the
  lock under it (within 4 cm of a curve of it) and is skinned into the hair item with the weights the lock's hair has
  there, so it swings with that lock; a pinned item can only follow a humanoid bone (VRMX-W §5.4), so a separate
  accessory item can't. Keep an accessory meant to be worn with any hair on the head (Follow the lock off): only those
  go into the accessory item. A tie low on a tail swings with the tail; set the tail Fixed only if the tie should hold
  it still. *Rule (VRMX-W worn and pinned items, H2-14).*
- **Click a pair's accessory on the lock strip itself, and pair it after.** A click between two lock strips meets the
  head, and the accessory then follows the head (a first click low on Sides' far half did, 6 mm off the lock's line).
  In a group that isn't mirrored, Pair across the head gives the copy the lock nearest it on the other side (the
  sample's Back: c150 → c222), and the copy then follows that lock, not the first one's mirror image. *Seen (H2-14).*
- **Shape a widow's peak or drawn-back temples with the hairline's outline, not the three sliders.** The outline
  starts on the sliders' hairline, so turning it on changes nothing; then move only the points that differ (one
  point dragged down the forehead went from 56° to 73°, and the cover dipped there). *Seen (H2-28).*

### Whole hairstyles by numbers

Found while an agent built hairstyles from nothing on Spec (2026-12-25), each looked at from the front, the side and the back. `down` is degrees from the top of the head.

- **13 to 15 locks 5 cm wide go from one ear round the back to the other** without skin between them: neighbors then overlap by about a third. *Seen.*
- **A fringe that grows at `down` 10 is 20 cm long to the eyebrows and 25 cm to the eyes.** *Measured.*
- **A top layer and a fringe have to begin at `down` 5 to 12,** or a hole stays at the crown that only the scalp cover fills. *Seen.*
- **Waves lift the hair at its root as well.** On hair that begins near the top more than 0.6 cm of depth makes a cap that stands off. Deeper waves go on lower layers and tails. *Seen.*
- **Hair that grows at 45 to 65 degrees from the front falls before the shoulder,** from about 70 on behind it. *Seen.*
- **A braid wants one lock about 4 cm wide,** and the hair round it shorter, or it goes under. *Seen.*

## Keeping the work

- **Save Project (⌘S) at the end of a session, even though the browser keeps it.** The browser's copy holds one
  project, and New Project or clearing the site's data loses it. The ZIP is the copy that can move, and unzipped into
  `Library/Hair/` it's the Mac app's folder. *Rule (how the editor works).*
- **Test by link, not in the open project.** A visit opened by a link (`?guide=`, `?fit=1`, `?preset=` …) leaves the
  kept project and the kept hairstyle alone; nothing it shows is saved. Before 2026-12-04 it saved the hairstyle, and
  two test links replaced the open one. *Rule (how the editor works).*
- **Keep the generated hair as Gaea made it in the project, and the edits beside it.** Opening the edited GLB as if
  it were the generated hair makes the bake treat the edits as the original, so the bones and spring radii stop
  following them. The project does this for you. *Measured (the baked file is the same to the byte after a reload).*

## Export

- **Export Edited Hair writes the hair where it's shown.** It bakes the fit into the file and keeps the head bone,
  because the head bone is what merges onto the wearer. *Measured (`check-bake.mjs`).*
- **A HairDeck file is a fifth lighter after Export Edited Hair.** It has a wall inside every card at every ring, which
  the export leaves out. Budget with the exported file's count, not the stage's. Locks made from its chains never had
  them. *Measured (17 hairs, 19 to 20 %).*
- **Shape freely before exporting.** The chain bones follow the mesh where it was reshaped (the fit's lengths, Fit to
  scalp, the brushes), so the springs still sit inside their locks. Each spring's radius grows with its own piece of
  lock, so a length the fit kept keeps its spring's size. *Measured (`check-bake.mjs`); brushes not tested
  separately.*
- **Expect no colliders in a generated hair.** HairDeck writes none and Spec has none, so the hair passes through the
  body in motion. The VRMX-A editor must supply colliders for a body without them. *Seen; by design.*
- **Make a lock an editable mesh last, for the shape no lock setting gives.** The mesh keeps no link to the lock's
  settings: profile, tips, waves or length changed afterwards need Back to the lock, which drops the brushing. A lock
  rooted on the crown's anchor can be made a mesh; a fork or weld past the root can't. *Rule (H2-29, 2026-12-05).*
- **Make only the few locks that need it meshes.** A mesh keeps every vertex, about 125 characters each in every undo
  snapshot: run 2's 43 locks all made meshes came to 5,611 vertices and 1.25 MB of document, against 87 kB as locks.
  The hairstyle allows 24,000 mesh vertices in all, and a big one keeps fewer undo steps (down to 20) and no copy in
  the browser's localStorage (the project in IndexedDB still keeps it). *Measured (2026-12-05).*
- **Start a sheet of hair from New Hair Sheet in an empty spot, or drag its cage out over the hair.** It roots a 4 mm
  gap off the head, so in a hairstyle of strands from spring chains (about 22 mm off the head) it starts underneath
  them. Shape it with few cage points first (4 × 3), then more if a bend needs it; each cage point carries the sheet
  at it the whole way. *Seen (run 2's hairstyle, 2026-12-05).*
- **Don't write VRMC_springBone_limit into an item yet.** The engine's three-vrm (3.5.5) doesn't read it, so a cone or
  hinge limit would change nothing in Try On or the game. To keep a lock from swinging far, set it Stiff (a stiffer
  spring) or Fixed (no chain), or give it a larger root hold. *Seen (no reader in three-vrm's springbone package or
  the engine, 2026-12-05).*
- **Export the item with Spring Colliders on.** They are made on Spec but sit on humanoid bones, so vrmx-core's merge
  puts them on the wearer's own head, neck, chest and arms, and the springs hang under the wearer's head. *Measured
  (`check-item.mjs`, on Spec and on Spec made taller).*
- **The hair follows a taller character's head.** vrmx-core fits hair by the head, so on a taller body the hair rises
  with the head's top (195 and 188 mm against 189 mm). Check a very different head by eye. *Measured
  (`check-item.mjs`).*
- **Choose a dark grey or a coloured black for black hair, not near-black.** Unless you pick a root and a shade (B6),
  the item's colours are multiples of the group's colour: the root is 0.8 ×, and MToon's shade is about 0.68 × the
  texture. So `#1f1f1f`, which the editor
  read from run 2's generated hair, wears as one flat silhouette with no shading. A lighter, slightly blue black keeps
  some form ~~until the editor has a highlight band and a shade colour of its own (B12, B6)~~. B12's highlight and rim
  now give even near-black a shape. *Measured (run 2's item).*
- **For shading you can see on black hair, use a dark blue-grey with a darker shade of its own** (Materials › Root and
  shade colours), such as `#3a3f4f` with `#14161e`. Near-black has nothing to shade, and a shade lighter than it makes
  the shaded side the lighter one. Lit from the side, run 2's bob in `#3a3f4f` went from 1.6 to 1 (lit over shaded,
  median linear luminance) with the worked-out shade to 4.6 to 1 with `#14161e`. *Measured (run 2's bob, B6).*
- **Strand lines need a colour lighter than near-black to show.** They multiply the colour (to 75–84 % at the
  default Darkness), so on run 2's `#1f1f1f` bob they could not be told from it in Mesh mode, and on the same bob in
  `#a0683c` they read as fine strands in Mesh mode and Try On. The studio's hair colour keeps them: overlay keeps a
  line at 0.75–0.80 of the plain colour for dark, mid and light hair, except light hair recoloured to white, where
  overlay turns every light pixel white, lines included. *Measured (run 2's bob; overlay worked through vrmx-core's
  `overlayColour`, 2026-12-05).*
- **Don't plan clump or nape shading in vertex colours.** VRMC_materials_mtoon 1.0 says vertex colours are ignored
  (§ Vertex Colors), even though three-vrm happens to multiply them, so the game and other VRM apps would disagree.
  *Rule (the MToon 1.0 spec, 2026-12-05).*
- **Pick a root colour for dark roots, rather than darkening the whole lock.** The root is worked out as 0.8 × the
  colour; one of its own carries into the shade too, which darkens towards the root as the colour does. A scalp
  cover made afterwards takes the root; one made before needs its own Root set in Materials. *Rule (B6).*
- **The item's picture is drawn for you.** Export Hair Item draws the hair alone from the front; the closet shows it. If
  the editor says it exported without a picture, export again once the stage has drawn. *Rule (how the editor works).*

- **Leave Highlight and rim on for dark hair (Materials › Toon look, In the item).** MToon multiplies the light into the colour, so black hair
  stays black however it's lit, and the stage's tone mapping (three.js's neutral one, 6.25 × the square of a grey
  under 0.08) darkens it further: `#1f1f1f` renders at 2–3/255. The highlight and rim are added after the light, so
  they're what shows its shape. *Measured (run 2's bob in Try On).*
- **On light hair, lower Rim light if the shading looks flat.** The rim lifts the shaded side as well: on white the
  darkest 5 % went from 0.41 to 0.60 at the defaults, though only 1.3 % of it clipped, and the highlight alone doesn't
  do it. *Measured (the sample recoloured, each apart); which setting reads best not yet judged.*
- **Switch it on for a hairstyle saved before it existed.** Such a document has none, and its item is written as it
  was. *Rule (how the export works).*
- ~~**Judge the look in Try On, not Mesh mode.**~~ Overturned by B21: with Display › Item's look on, Mesh mode shows
  the item itself and keeps it up as you change it, matching Try On pixel for pixel at rest.
- **For a line round every lock, make the locks profile locks or strands.** MToon's outline shows where the hair turns
  away from the view, so a closed lock gets it all round, over the face too; a wall, a flat lock or the crown, an open
  sheet, gets it only where it curves away (the outer silhouette, an edge seen side-on), so a fringe of walls shows no
  line along its tips and a flat lock seen flat none along its sides, unless Edge lines is on (below). *Measured (run 2's
  bob, and the sample with a flat lock, B22).*
- **For a line along a fringe's tips, turn on Edge lines** (Materials › Toon look › Outline). It lines every free edge
  of walls and flat locks, seams and roots left out: from the front the sample's fringe tips and sides, about 9,000
  pixels of new line, while the hair itself changes by under 300. It costs six triangles an edge (1,398 on the sample's
  2,761), and a hairstyle of profile locks or strands has nothing for it to do. It doesn't reach the crown or a scalp
  cover, whose rims count as roots. *Measured (the sample, B24).*
- **Look over a hairstyle once with Edge lines on, from all round, before keeping it.** Where two walls part along a
  seam and meet again, the first rule drew a stray tick; that case is now left out, but only the sample and a curtain
  have been looked at. *Seen (the sample's back, B24).*
- **Keep the line colour low on dark hair.** The line is made from the hair's lit colour, rim and highlight included: at
  10 % nearly all of it stays darker than what it lies over on black hair (94 % from the side, all of it from behind), at 25 % up to an
  eighth comes out lighter. *Measured (run 2's bob, B22).*
- **Move Shade reach for more or less shade; move Shadow edge only for a softer or harder line.** Reach moves where
  the shade starts (from the left, 19 % of the sample's hair in shade at 0, 28 % at +20 %); the edge leaves that alone
  and only widens or narrows the band between. *Measured (the sample under a scene's sun, B23).*
- **For a shadow line like Spec's body, set a reach of +5 % and an edge of 95 %.** MToon's own line, which a hairstyle
  has until you move either, is within a few points of it. *Measured (the sample, B23).*
- **Judge the shade with the light kept still: Display › Light › Stays put, at Scene sun.** The stage's light follows
  the view, so from behind it lights what a scene leaves in shade: about 6 % of the sample's hair in shade from behind,
  against 76 % under the engine's sun. Turn back to Follows the view to draw. *Measured (the sample, B25).*
- **Near-black hair needs a shade colour of its own before its shadow line shows.** Both sides of black hair render
  under 1/255; a darker shade of a lighter colour, or a lighter shade on black, is what makes the line visible.
  *Measured (run 2's bob, B6).*
- **Judge colours, highlight and rim in Mesh mode; judge movement in Try On.** Mesh mode shows the item still, rebuilt
  a fifth of a second after each change, so a slider can be tuned by eye. Try On adds the springs and the body's
  motion. *Measured (run 2's bob, B21).*
- **For hair that trails less, raise Stiffness, not Drag** (Materials › Springs). Stiffness pulls each lock back to
  its drawn shape: under Sway the sample's tips moved 79, 44 and 25 mm at 0.2, 0.6 and 2. Drag is air holding the lock
  back, so more of it makes the hair trail further behind the head (20, 44 and 73 mm at 0.05, 0.4 and 1); what it
  does take away is the bounce after a quick move (1.2 s after a Shake, still up to 4.1 mm from rest at 0.05, 1.2 mm
  at 1). *Measured
  (the sample in Try On, B8).*
- **Keep Gravity low, and lift long locks to make up for it.** The views show the hair as drawn; worn, gravity pulls it
  away from there (at 1, the sample's tips settled 24 mm from their drawn places on average, up to 51 mm, about 8 mm of
  it down). *Measured (the sample at Still, B8).*
- **Try spring settings with Shake and Turn head, not only the motions.** A Shake shows how a lock settles after a quick
  move, which Sway's steady swing doesn't: at drag 0.05 and 1 the sample swung 20 and 73 mm under Sway, but 1.2 s
  after a Shake its tips were still up to 4.1 and 1.2 mm from rest. *Measured (the sample in Try On, B8).*

## Testing and measuring

- **Measure, don't eyeball, to compare hairs.**
  - `npm run fit-report HAIR.glb` says how much of a hair sits inside Spec's head and what fit it needs.
  - `npm run compare-hair A.glb B.glb …` gives the mean distance between hairs, their sizes and their chains.

  *Rule.*
- **Hold a key in the Browser pane by script, and point and pick for real.** Its key action presses and lets go at
  once, so a hold (a tool's settings at the pointer, the Q and E rings) can't be made with it: send keydown, then
  keyup, as events from the page, move the pointer with a real hover between them, and pick with a real click. *Seen
  (H2-30).*
- **Open a test hair in the editor by link:** `?guide=tests/NAME.glb`, with `&fit=1` to fit it and `&view=front` to
  set the view. *Rule.*
- **Change one thing at a time, and run a control.**
  - A finding that changes the picture and the box together tells you nothing about either.
  - Several first conclusions here were reversed or narrowed once a control ran: the box, the matte, Klein's own seed.

  *Rule, learned.*
- ~~**The first model run after Gaea starts a worker can crash it** (a GPU timeout). Gaea retries it once; check the
  job's `requeued` flag. The cause is filed as AB-A-0376. *Seen once.*~~ Fixed: gaea-plugin-forge 0.2.3 and
  gaea-plugin-trellis2 0.2.2 load BiRefNet's weights up front (AB-A-0376).
- **Read a job's `warnings` for `worker_restarted`** (Gaea 1.14.0 and later). It means the worker died during the job
  and Gaea ran it again on a new one; the result is still good. *Rule (Gaea 1.14.0).*
- **vrmx-core's `checkItem` returns the list of findings itself**, each with `severity`, `code` and `message`. It
  isn't an object with a `problems` field: `check-item.mjs` read `report.problems` until run 2, so its pass check
  couldn't fail. Run again, it still passes. *Measured (vrmx-core `checker.js`, `Report.done`).*
- **Read `npm run check`'s exit status, not only its output.** A script that throws prints no failing line: from the
  eye colliders (ec6dca4) until H2-31 check-generated threw before most checks ran, and a search of the output for
  `":false` found nothing to report. *Measured (2026-12-05).*

## Rights

- **Keep third-party pictures out of every repository.** They stay in `work/` (git-ignored). Notes describe them
  without naming the characters. Hair generated with Gaea from such a picture may be kept, even when the picture has
  restrictions of its own (the operator, 2026-12-05, G6). *Rule.*
- **Look at other hair tools as a user would; never open their files, presets or output.** *Rule (vrmx-studio
  `CLAUDE.md`).*
- **Keep HairDeck's licence record ("Built with DINOv3") in every hair it made**, through editing and export.
  *Rule (DINOv3 licence).* Since 2026-12-06 the hair item carries it as the item core's `madeWith` (the project's
  licence records, `madeWithOf`), and opening the item again takes it back into the project. *Measured (tests).*
- **A corpus hair taken through the link pipeline (`?guide=…&fit=1&scalp=1&locks=1`) plus a scalp cover looks like
  hair from the front without hand work**, enough for a preset: all four corpus hairs did (2026-12-06, the Avatar's
  presets). The sample hairstyle doesn't: its few locks leave the temples bare. *Seen.*
