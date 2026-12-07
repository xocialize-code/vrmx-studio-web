# The Gaea step, by hand

How to make a generated hair from one character picture with the local Gaea and HairDeck, and bring it into the hair
editor's project (gap plan A6). The web editor took one of these steps itself from 2026-12-05 (the wig sheet as a hair-only reference picture, H2-1) until the operator took Gaea out of VRMX Studio for the web on 2026-12-06; every step is run by the script now, and the instructions are in `modules/hair/scripts/gaea.js`. On the Mac, VRMX Studio's Gaea Item Creator runs these steps (see the end of this file). The reasons
behind each choice are in [BEST-PRACTICES.md](BEST-PRACTICES.md) ("Pictures for Gaea", "Seeds") and in the gap plan
("A1b and A6").

Checked against Gaea 1.14.0 with HairDeck 0.1.2, 2026-12-04: run once by these steps with `curl` on a test picture
(short hair, seed 42), it gave the same GLB, byte for byte, as the earlier run of that picture, and a job with an extra
param (`background`) was refused (`unsupported_parameter`).

## 1. Before you start

- Gaea runs on this Mac at `http://127.0.0.1:17630`. Every request carries the header `MES-Version: 0.1`.
- HairDeck is installed. Check: `GET /mes/v0/operations` lists `mesh.generate_part` with the model `hairdeck`.
- Use Gaea 1.14.0 or later: earlier previews show the colours wrongly (AB-A-0378).
- Spec is at `VRMX/vrmx-specification/assets/spec/spec.vrm` (or `$VRMXA_SPEC_VRM`). It is the body every hair is made
  on, so the hair comes out in Spec's coordinates on Spec's head.

```bash
curl -s -H 'MES-Version: 0.1' http://127.0.0.1:17630/mes/v0/operations | grep -o '"id": *"hairdeck"'
```

## 2. The picture

- A front or three-quarter view, head upright. A back view or a strong tilt makes HairDeck guess more.
- Any size, as long as the box in step 3 is at least about 150 px on its side. Don't upscale: it buys nothing.
- PNG, JPEG, WebP, HEIC or TIFF, as it is. Don't cut it out first: HairDeck removes the background itself, with the same
  model `image.matte` uses, and a boxed cut-out loses hair.
- A third-party picture never goes into a repository or an item. Keep it, and the hairs made from it, on this Mac.

Two optional pre-steps with Klein (`image.edit`, `klein-4b`), each shown to the user before HairDeck runs, so they can
refuse it:

- **Remove ornaments**, when ribbons, bows, clips or a crown sit on the hair. HairDeck turns them into hair cards.
  Compare the hair's colour before and after; if it moved, try another Klein seed or keep the original. Instruction:

  > Remove every ribbon, bow, hair tie, hair clip, crown, bun cover and hair ornament from this character's hair, and
  > fill the hair in where they were with the same hair colours and strand direction. Keep the hair's shape, length,
  > parting, bangs, curls and colours exactly as they are. Keep buns and other shapes made of hair. Change nothing else
  > in the picture.

  Size: the picture's own aspect, about a megapixel, both sides a multiple of 16. The sentence about buns is new, from
  the tests where Klein took a bun away with its ornament.

  The colour check matters. On the HairDeck plugin's test picture, Klein seeds 1–4 with this instruction and size
  never kept the colour: two turned the teal hair grey, and two kept it but duller (gap plan, A6). Send a transparent
  picture as it is: flattened onto white it lost the colour in three seeds of three. Klein's own result is opaque, with
  a black background where the picture was transparent, which HairDeck removes.

- **A wig sheet**, for a full-length or small standing figure whose hair falls past the waist, which otherwise comes
  out as a cape of wide sheets. It also steadies long hair between seeds, but it redraws every hairstyle as a
  symmetric front wig, so it isn't the default. Instruction, at 768 × 1024:

  > Show only this character's hair, from the front, as a wig on an invisible head: keep the bangs, side locks,
  > ponytails or tails, curls, ribbons and hair ornaments exactly as they are, with the same colours, shapes and
  > lengths, hanging down naturally. Remove the body, the clothes and the background. Leave the face area empty white.
  > Plain white background.

  With a wig sheet, the box in step 3 is around the whole wig.

Don't redraw the hairstyle onto a picture of Spec: HairDeck takes its size from the body, not the picture, so it
doesn't help, and Klein loses the style.

## 3. The subject box

`subject_box` is required. It is the box around **all of the hair and the face**, in shares of the upright picture,
measured from its top-left corner:

```json
{ "x": 0.38, "y": 0.0, "width": 0.26, "height": 0.37 }
```

- From pixels: `x = left / picture width`, `y = top / picture height`, `width = box width / picture width`,
  `height = box height / picture height`. `x + width` and `y + height` are at most 1. Two decimals are plenty.
- Long hair goes in the box, to its tips, even when that takes in most of the figure. HairDeck squares the box and adds
  its own margin.
- The box is forgiving: 15 % larger, 10 % smaller or shifted 8 % changes the hair less than another seed does.
- `image.locate` (Gaea's `gaea-plugin-locate`) can find the head and hair; it isn't installed on this Mac, so for now
  the box is drawn by hand. The app will ask `image.locate` first and let the user correct the box.

## 4. Uploads

Each upload is used by one job only, so upload the picture **and Spec** again for every job (every seed). Over the
local socket Spec's 11 MB costs little.

```bash
H='MES-Version: 0.1'; G=http://127.0.0.1:17630
PIC=$(curl -s -H "$H" -H 'Content-Type: image/jpeg' --data-binary @picture.jpg $G/mes/v0/uploads | python3 -c 'import sys,json; print(json.load(sys.stdin)["upload_id"])')
BODY=$(curl -s -H "$H" -H 'Content-Type: model/gltf-binary' --data-binary @spec.vrm $G/mes/v0/uploads | python3 -c 'import sys,json; print(json.load(sys.stdin)["upload_id"])')
```

The `Content-Type` is the file's own: `image/png`, `image/jpeg`, `image/webp`; Spec is `model/gltf-binary`.

## 5. The job

```bash
curl -s -H "$H" -H 'Content-Type: application/json' $G/mes/v0/jobs -d '{
  "operation": "mesh.generate_part", "model": "hairdeck",
  "inputs": { "image": { "upload": "'$PIC'" }, "body": { "upload": "'$BODY'" } },
  "params": { "subject_box": { "x": 0.38, "y": 0.0, "width": 0.26, "height": 0.37 }, "seed": 42, "quality": "standard" }
}'
```

The params HairDeck takes (Gaea refuses any other):

| Param | Value | Why |
|---|---|---|
| `subject_box` | step 3 | required |
| `seed` | an integer; start with 42, then 7, … | the same picture, box, body and seed give the same GLB, byte for byte. Without one, Gaea picks one and reports it |
| `quality` | `standard` | the default; the one tested |
| `physics` | leave it out (true) | chain bones and `VRMC_springBone`; the editor's springs and Make Locks from Its Spring Chains need them |
| `texture` | leave it out (`atlas`) | per-card colours in a small texture; `none` gives a plain material |
| `part` | leave it out (`hair`) | HairDeck makes only hair |

There is no background param: HairDeck removes an opaque picture's background, and uses a transparent picture's alpha
as it is (the result says which, as `effective.background`).

Then ask for the job until it settles; it takes about 2 s once HairDeck is loaded:

```bash
curl -s -H "$H" $G/mes/v0/jobs/JOB_ID
```

- `holding` (or `succeeded`): done. `result.outputs` has the `mesh` (the GLB) and the `preview` (a PNG), each with an
  `href`. `result.effective` records what ran: the seed, the box, the lane and the plugin's version.
- `failed`, `cancelled` or `purged`: read `error`, fix and send a new job (with new uploads).

```bash
curl -s -H "$H" -o 2-s42.glb "$G/mes/v0/jobs/JOB_ID/outputs/0"
curl -s -H "$H" -o 2-s42-preview.png "$G/mes/v0/jobs/JOB_ID/outputs/1"
```

Name the files `<picture>-s<seed>.glb`: the name goes into the project and its licence record.

## 6. Seeds

- **Short hair:** one seed is enough.
- **Long hair, tails, ringlets:** make three or four seeds and choose. Long hair is a guess from one view, and seeds
  differ by 44–53 mm on average, with lengths as different as 388 and 657 mm. Four take about 3 s.
- Choose from the previews (Gaea 1.14.0 or later draws their colours right), then look at the one you choose on the
  stage: a preview is one view.

## 7. Into the editor and the project

1. **File › Open Generated Hair…** (or drop the `.glb` on the editor). The project keeps it untouched as
   `Design/generated.glb`, with its licence record (HairDeck's "Built with DINOv3") in `hair.json`. The record stays
   even if the hair is closed or replaced later.
2. **Fit Generated Hair to Head**, then, if needed, **Fit Generated Hair to Scalp** and the brushes. Their edits are
   kept beside the hair as `Design/edited.glb` and `Design/warp-N.bin`, never written over `generated.glb`.
3. Optionally put the picture in the References workspace (front). It stays in the project as `References/front.<ext>`,
   never in the item. Leave a third-party picture out of any project that will be shared.
4. **Make Locks from Its Spring Chains** to draw your own locks on the generated hair's chains, or keep it as it is.
5. **Save Project (⌘S)**. The ZIP unzipped into `Library/Hair/` is the Mac app's folder.

What to expect to fix by hand (HairDeck's model, not the steps; boundary AB-B-0043): ringlets come out flat, ornaments
as hair cards, a thick tail as a few thin cards, and a second colour at the roots instead of in whole streaks.

## The script

`modules/hair/scripts/gaea-hair.mjs` takes these steps against the local Gaea. Run it from `modules/hair`:

```bash
node scripts/gaea-hair.mjs PICTURE --box 0.38,0.0,0.26,0.37 --seeds 42,7
```

- `--box x,y,width,height`: step 3, as shares. `--locate` asks `image.locate` instead, when it is installed.
- `--prep clean`, `--prep hat` or `--prep wig`: the Klein step first, with `--prep-seed N`. `hat` takes a hat off and draws the
  hair under it (BEST-PRACTICES, "Klein takes a hat off well"). After "clean" the script checks the hair
  colour and says whether it was kept, made duller or recoloured. It finds the picture's main hue and compares that
  hue's pixels, saturation and brightness; the thresholds were set by eye and aren't calibrated.
- `--seeds`: one hair per seed, 1–4 by default.
- **What it writes** goes to the git-ignored `work/gaea-hair/<picture>/`, unless `--out` names another folder:
  - the picture as sent, and the Klein picture;
  - for each seed, `<picture>-s<seed>.glb`, its preview and its job record;
  - `steps.json`, every request as sent (without upload ids): the box, the instruction, the colour check, and each
    job's time and warnings.

## What the app does

The Mac's VRMX Studio runs these steps in its **Gaea Item Creator**, a module of its own (vrmx-studio
`Docs/plans/GAEA-ITEM-CREATOR-PLAN.md`; it replaced the hair designer's Gaea panel on 2026-12-07). The person decides at
each point:
- the picture, opened or made from a description;
- the Klein edits (Remove the Hat, Remove Ribbons and Ornaments, the wig sheet, or any instruction), each kept as a
  picture of its own;
- the box, drawn on the picture;
- one to four seeds side by side, worn on Spec in the engine view;
- the chosen hair opened in the hair designer as a new project (`openGenerated`, [HOST.md](HOST.md)), which saves it
  in the Library.

Its presets are copies of `scripts/gaea.js`: change them there first. VRMX Studio for the web calls no Gaea (the
operator's word, 2026-12-06): it opens a generated hair as a file. Challenge run 4 went through the app.
