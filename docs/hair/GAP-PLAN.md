# Hair module: gap plan (draft)

| | |
|---|---|
| **Status** | Draft 0.1, 2026-12-04. Nothing in it is built yet. The operator decides scope and order. |
| **Code** | `modules/hair/` at `721e750` (VRMXA Hair Editor 2.0-alpha.1 on the VRMX Engine `34590d8`) |
| **Requirements** | `vrmx-studio/Docs/HAIR-EDITOR-2.0-PRD.md` (H2-1 to H2-33); the full state of each is in §5 |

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
| A2 | **A hair project in the Library.** Proposed layout below (§3). The saved project keeps everything this session holds and Save now drops: the hairstyle document, the generated hair as it came from Gaea (with its licence record), the edited generated hair, the reference pictures, and the exported item | work in progress must survive a reload | H2-1 Q1 |
| A3 | **References kept with the project** (by file in the project, never inside the item). Settles Q1 | today they are lost on reload | H2-1 |
| A4 | **Export ready for VRMX-A**: a thumbnail, the item written into the project's `Output/`, and a check that vrmx-core's merge puts it on a character with its springs and colliders | the hand-off to the VRMX-A editor | H2-12 |
| A5 | **Tests back.** 1.0 had a vitest suite (`vrmxa-hair-editor/tests`, 15 files); 2.0 kept only `check-generated.mjs`. Bring the suite over for the code 2.0 kept unchanged, and add tests for fit, the project and export. Fix the README, which says colliders are still to come | so later changes don't break 1.0's tools | |
| A6 | **The Gaea step, by hand.** Write down the exact steps: the picture, `subject_box`, Spec as `body`, seed, `texture`; and where the GLB goes in the project. Nothing here calls Gaea yet; the app will | so the challenge can be repeated | |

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
  - spring and collider radii grow with the hair.

  `scripts/check-bake.mjs` checks all of that. Measured again on Spec, the baked example fits as promised (13 % of the
  scalp shell inside, against 14 %), and locks made from it match the fitted original to 1e-7 m.
- **Depth is limited to a 30 mm move.** The example reaches that limit.
- **A size about the head's centre stretches long locks.** At 168 % depth, the lengths swing outwards behind the head.
  A warp that grows the cap and keeps the lengths falling would be better.

**A1b, first findings.**
- The HairDeck port places hair exactly as HairDeck does: its README checks it against HairDeck's own Blender fit to
  1e-8 m. The scale is the face mesh's width, and on Spec (the whole head skin, 0.2176 m) it reads correctly.
- Spec's proportions match HairDeck's canonical head: head top to head joint is 0.915 face widths on Spec against
  0.917.
- So the tight cap comes from the generated shape itself. `node scripts/fit-report.mjs HAIR.glb` measures any hair in
  under 2 s.
- If several hairs from different pictures all need about the same correction (wider and deeper, the height kept),
  it belongs in the port, as a head-shape correction for VRoid-style bodies. If it varies, it stays in the editor.

## 3. The Library layout (proposed, for A2)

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

| # | What | State now | PRD | Priority |
|---|---|---|---|---|
| B1 | Drawing onto the body, kept outside it: points pushed out of the body, as well as strokes landing on it | lands on the body in the Clay look; no collision | H2-2 | P1 |
| B2 | Extend a curve from its end: drawing from an end anchor continues the same curve | starts a new curve from that anchor (a fork) | H2-3 | P2 |
| B3 | Curtain tool | missing | H2-4 | P2 |
| B4 | Under-layer surface over the scalp | only a group with that name | H2-5 | P2 |
| B5 | Sculpt brushes on locks (move, smooth, inflate) | on the generated hair only | H2-24 | P2* |
| B6 | Root and tip colours chosen per group | root is worked out as a darker tip | H2-10 | P2 |
| B7 | Several chains across a wide lock | one chain per lock | H2-13 | P2 |
| B8 | Physics preview controls: gravity, stiffness, damping, shake, drag the head | Try on with Still, Sway, Idle, Dance; fixed spring settings | H2-25 | P2 |
| B9 | Split tips | missing | H2-19 | P2 |
| B10 | Curves along the lock (width, depth, twist as graphs) | start, middle and end values only | H2-17 | P2 |
| B11 | Ringlet preset; curls set per place along the lock | made by hand; one radius and turns for all four places | H2-6, H2-7 | P2, P3 |
| B12 | The anime look in the preview, matching MToon in the item | standard material in the preview; MToon with a shade colour in the item | H2-27, H2-11 | P2 |
| B13 | Proportional editing of anchors | mirrored groups stay linked; no falloff | H2-23 | P2 |
| B14 | Preset library: single elements, thumbnails, your own saved | four whole presets | H2-16 | P2 |

\* B5 is P3 in the PRD. It moves up because it is the quickest way to fix a generated hair's locks after they're made.

**Later (P3, and anything the challenge doesn't ask for):** closed loops (H2-9), flat curls (H2-8), the profile
library and hair cards (H2-18), braids (H2-20), the lattice (H2-21), accessories (H2-14), bone controls (H2-26), the scalp
outline (H2-28), lock ↔ mesh (H2-29), the guide (H2-30), and sketching (H2-31).

### Running the challenge

1. **Pick a reference.** It must be a picture we may use: an original character of ours (as HairDeck's check uses), or
   one made for the purpose in Gaea. Character pictures used as inspiration stay out of the repositories and the
   Library's built-in content.
2. **From a generated hair:** make the hair in Gaea, open it, run A1, make locks from its chains (H2-33), refine, and export.
3. **From scratch:** put the reference on the planes (H2-1) and draw the same hairstyle.
4. **Write down every gap** as it happens, with a screenshot, in `docs/hair/challenge/`. Each gap becomes a row in §4.

## 5. Where every PRD item stands (2026-12-04)

Read from the code, not the README. **Done 8, partly done 13, missing 12.**

| ID | State | What's there / what's missing |
|---|---|---|
| H2-1 | Partial | Front, back, left and right planes, each with opacity, size and height. Kept for the session only; no Gaea `image.edit` step |
| H2-2 | Partial | Draw lands on the whole body in the Clay look. Nothing keeps points outside the body |
| H2-3 | Partial | Drawing from an anchor forks a new curve; it doesn't continue the old one |
| H2-4 | Missing | |
| H2-5 | Partial | An "Under-layer" group only; no surface |
| H2-6 | Missing | The sample builds one by hand |
| H2-7 | Partial | Four places in the model; one slider writes all four |
| H2-8 | Missing | |
| H2-9 | Missing | |
| H2-10 | Partial | One colour per group; the root is worked out from it |
| H2-11 | Missing | One small colour texture, one UV set |
| H2-12 | Done | Colliders fitted to the body, written into the item, used in Try on |
| H2-13 | Missing | One chain per lock |
| H2-14 | Missing | |
| H2-15 | Done | Bottom, Mid, Top and Accent layers |
| H2-16 | Partial | Block out, the sample, Empty, from the example generated hair; no elements, thumbnails or Custom |
| H2-17 | Missing | Start, middle and end only |
| H2-18 | Partial | Five fixed profiles; no editing, offset or hair cards |
| H2-19 | Missing | |
| H2-20 | Missing | |
| H2-21 | Missing | |
| H2-22 | Partial | Vertices, triangles and frame rate; wall segments and closer on bends; no radial segments per lock |
| H2-23 | Partial | Live mirrored groups; no proportional editing |
| H2-24 | Partial | Brushes on the generated hair only |
| H2-25 | Partial | Try on with motions and colliders; no physics settings, shake or head handle |
| H2-26 | Missing | |
| H2-27 | Missing | |
| H2-28 | Partial | Import Head (VRM); no scalp outline or root painting |
| H2-29 | Missing | |
| H2-30 | Missing | Keys dialog and status-bar hints only |
| H2-31 | Missing | The 2D plane draws real curves, not sketches |
| H2-32 | Done | Open, see-through or solid or wires, draw on it, fit, brushes, export it edited. **But see A1: the fit is wrong** |
| H2-33 | Done | Each chain becomes a profile lock, in groups marked "(generated)" |

**Save today** downloads `hair.vrmxa-hair.json` (the document only). **Export** writes a `.vrmxw` containing the
manifest, `model.glb` (MToon, springs, colliders) and the document in `extensions/x-xocialize.hair-editor/` (marked
provisional). Nothing calls Gaea.

## 6. Open questions

| # | Question |
|---|---|
| G1 | Order: Phase A in full before the challenge, or A1 (the fit) and A2 (the project), then a first challenge run to rank Phase B? (The second is suggested.) |
| G2 | The web project: the File System Access API where the browser has it, plus a ZIP elsewhere? Or a ZIP everywhere, for now? |
| G3 | The project file names: `hair.json` and `Design/hairstyle.json`, to match `eyes.json`? Does the VRMX-A editor want a Library index above the per-hair folders? |
| G4 | The extension that carries the document inside the item is provisional (`x-xocialize.hair-editor`). Propose it to `vrmx-specification` (VRMX-W) now, or once the app writes it? |
| G6 | The example hair (`public/samples/hair-mesh.glb`) was made from a third-party character picture. The picture is kept out, as the rules ask; should the hair made from it stay as the repository's sample, or be replaced by one made from an original picture before anything is published? |
| G5 | PRD Q2 and Q3 (body collision and colliders: Spec only, or the character being dressed?) matter for B1 and A4 |
