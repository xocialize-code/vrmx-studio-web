# Avatar Editor: design pass 1

2026-12-05. The first design pass for the Avatar Editor (VRMX-A), the second module of VRMX Studio for the web. The
operator authorized it as "an initial design pass for something that will be suitable for eventual integration in the
macOS app" (phase 1 plan, decision 13: `vrmx-studio/Docs/plans/AVATAR-EDITOR-PHASE-1-PLAN.md`). It is a proposal to
build from in step 3 of that plan. **Step 3 built the frame on 2026-12-06, and step 4 the Body, Face and Skin panels
the same day** (`modules/avatar`, its README). Where the build differs from this pass, the section says so under
"Built".

- **The mockup:** `design/mockup.html`, a static page made with the studio's own tokens and icons. It opens from disk
  with no server. Click the rail to change panels. The sun/moon button switches the look. **Appear** replays the
  appear animation. With the Hair panel open, W, E and R change the gizmo's mode.
- **Pictures:** `design/face-light.png`, `design/hair-fit-dark.png`, `design/body-appear-dark.png` and
  `design/eyes-light.png`.
- **Rebuilding the mockup:** edit `design/mockup.template.html`, then run `node docs/avatar/design/make-mockup.mjs`
  from the repository root. It needs `npm install` at the root, because it reads the lucide icons (ISC licence) from the
  workspace and the tokens from the shell's `src/studio/styles/tokens.css` (moved there from `modules/hair` on
  2026-12-06).
- **The figure is a plain mannequin.** It is not Spec and not any character. The values on the panels are examples.

![The Face panel, light look](design/face-light.png)

## 1. The frame

The Avatar Editor uses the **hair designer's regions at the hair designer's sizes**, so switching modules never moves
the frame. The sizes below were measured from the hair designer's built page.

| Region | Size | Avatar Editor | Hair designer today |
|---|---|---|---|
| Top row | 36 px tall | the module's menus · the module selector · the shell's buttons | menus · title · keys, about |
| Options row | 38 px tall | what the stage shows, and the fit gizmo's modes | the tool's options |
| Rail | 44 px wide | one icon per panel | one icon per tool |
| Stage | the rest | Spec, live | the head and the hair |
| Edge | 5 px | drags the dock's width | the same |
| Dock | 300 px, resizable | the panel in front | the outliner and properties |
| Status bar | 24 px tall | saved state, edits, the worn hair and eyes | selection, counts, hints |

`tokens.css` still carries the old studio's `--w-rail: 68px`, `--w-left: 272px` and `--w-right: 320px`. The modules
use 44 / 300 instead, with no left panel. Three panels (68 + 272 + 320) would leave only 140 px of stage in an 800 px
window. The shell should change those tokens to what the modules use when it takes them over.

**Narrow windows (under 900 px):** the dock floats over the stage as a card, the stage keeps the full width, and the
menus shorten. The mockup does this.

**Built (step 3):**
- The Avatar Editor draws its frame with the hair designer's own stylesheet and menu bar, so the two modules share
  one frame exactly.
- Narrow windows therefore follow the hair designer's layout: under 860 px the dock goes under the stage. It does not
  float.
- The tokens' old `--w-rail` / `--w-left` / `--w-right` are left as they are: neither module reads them.

## 2. The top row is the NavBar

The plan's NavBar (decision 8) is **the top row itself**, not a second row above it:

- On the left are the module's own menus (File, Edit, View, Character, Help). They are the module's, and they change
  when the module changes.
- In the middle is **VRMX Studio** with the **module selector**: one icon per module. The module in front shows its
  name; the others show only their icon, with the name in a tooltip.
- On the right are undo and redo, the look, keyboard shortcuts and About. They are the shell's, and the same in every
  module.

**How the selector grows (decision 14).** Today there are two icons, Hair (`spline`) and Avatar (`user-round`).
Voice, personality and the other modules after phase 1 are each added as an icon on the day they are built. Nothing
is drawn for a module that doesn't exist yet: no greyed-out or "coming soon" icons. The order is the order the modules
were built, so a person's habits keep. ⌥1, ⌥2 and so on switch modules, in that order. Switching keeps each module's
work as it was.

**Changed on 2026-12-23 (the operator's design review of the clothes):** the selector's entries are words, not icons, and
they are places, not modules: Hair, Avatar and Clothes. Clothes is the Avatar Editor with its Clothes panel; the Item
Designer, and any other module that makes clothes, stands behind it and is opened from there, to make something new or to
edit what is worn. So ⌥3 is Clothes. A module that doesn't make clothes still gets an entry of its own on the day it is
built (`src/places.js`).

**The wardrobe (2026-12-23, stage 2 of the same review):** with the Clothes panel open, ready-made clothes stand beside the
stage: nine places at the left, their cards next to them, a search over all. A click wears the card's garment in the cut
chosen for it, in place of what it can't be worn with, as one undo step; a second cut is chosen in the dock, where the list
of what is worn is, with the chosen garment's buttons under it. The cards are a list of our own
(`modules/avatar/src/wardrobe/catalog.js`: the presets of vrmx-core's outfit builder have their places there, but for seven), and a
module that makes clothes can add cuts and cards (`docs/MORE-MODULES.md`). The puff-sleeve blouse, the cardigan and the apron
left our list on 2026-12-28, and so did the skirts, the sweatshirt, the jacket and the dress: sewn they come out far better,
so only a module that sews them brings their cards. The list alone has no skirt and nothing under Dresses & aprons since
then; such a place says so, and a module's cards go into it all the same. A ready-made
garment nobody changed leaves the closet when it comes off, for the wardrobe has it still; one that was edited, placed or
kept in an outfit stays as a spare, and so does one whose cut is no longer there. A page that
starts in Clothes starts with a Spec-F figure. Underwear and swimwear are drawn on their cards as flat shapes.

**Yours and outfits (2026-12-24, stage 3 of the same review):** in every place the person's own garments stand above the
ready-made ones: those in the host's Library, whichever module keeps them, and those in this character's closet that came
from a file or were changed. **Outfits** is the first of the places: the saved ones, the Library's projects of two garments
or more, and ready-made ones (two here, more from modules). An outfit takes the place of all the clothes she wears, the
hair stays, and it is one undo step. The dock names the outfit she wears, and saves, updates, renames and deletes one; a
card's small ✕ removes a spare garment from the closet. An outfit saved here belongs to the character; a project belongs to
the Library, and nothing here changes it. Their pictures are drawn in a worker when a card is first seen, and kept in the
browser. A figure in such a picture that isn't dressed above and below is drawn as a plain shape. On the web there is no
Library, so Yours holds the closet's only. What the module's own "From the Item Designer" button did is now the designer's
Use on Avatar.

**Changes beside her (2026-12-24, stage 4):** under the chosen garment's cuts are its fabric, color, length and size, so that
a small change needs no editor (`src/panels/GarmentRows.vue`; the module that made the garment does the work,
`docs/MORE-MODULES.md` `change`). A row that a garment has no use for isn't shown. Fabric has the cloth and the print it has
now, then the prints most asked for, and the rest under More…; a garment of several cloths, such as a jacket with its shirt
front, says first which one. Color has ten swatches and any other through the system's picker, which counts only where it
comes to rest. A slider changes the garment when it is let go. Each change is one undo step; asked faster than they can be
made, the latest is made next. A changed ready-made garment is the person's own from then on, and stays in the closet when it
comes off. **Sleeves (2026-12-28)** come first, on a garment whose maker says which it can have: Garment Studio's tops and
dresses share one armhole, so any of its sleeves fits any of them. So none of its cuts differ only in their sleeves.
**Hem (2027-01-01)** stands above Length, on a garment whose maker says where its hem can end: waist, hips, mid-thigh, knee,
mid-calf, ankle. It is kept there in another fabric or size, until Length is moved or reset. Agents say `length`: "knee".
**While a garment is edited in its module,** the clothes that aren't that module's hang on her in gray
(`src/studio/stage/rest.js`), see-through where they would hide it, and Rest of Outfit in the bar hides them.

**Hats, glasses and bags (2026-12-24, stage 5):** what a host's own designer makes for her to wear stands among the clothes, the
ready-made ones and the person's own, with that designer's name on the card (`docs/avatar/HOST.md`, `src/wardrobe/models.js`).
Edit opens it there. She wears one hat, one pair of glasses and one bag at a time. Bags are in the last place, which is
called Neck, waist & back since. On the web there is no such designer, and nothing of it shows.

**Hair under a hat (2026-12-25):** there is no setting. Any hat goes on any hairstyle: what closes over the head presses the hair
down under it, and the hair wells out again below the brim. The hat could have become an ornament made with one hairstyle, in
the hair designer; it would then be right with that one, and come through with the next. What it looks like while a hat is
dragged by the fit gizmo is what is saved.

**Built (step 4):** undo and redo are in the module's Edit menu, with the next step's name (⌘Z, ⇧⌘Z), and the status
bar names the step undo would take back. The undo and redo buttons at the right of the top row aren't drawn yet: that
end of the row is the shell's, and comes with the shell's buttons.

One row instead of two keeps the stage tall, and the frame stays the hair designer's (the 36 px top row). If the menus
and the selector ever crowd each other, the fallback is a separate 36 px NavBar row above the module's menus. It costs
36 px of stage.

## 3. The options row

The options row is always present:

- **View:** Front (full figure), Side, Face (head and shoulders, close up).
- **Expression:** a menu of the VRM expressions, Neutral first.
- **Blink:** blinks once.
- **Appear:** plays the appear animation again.

Each panel sets the view it opens with: Body opens Front; Face, Skin, Eyes and Hair open Face. The person can change
it, and the change holds until they pick another panel.

With the Hair panel in front, the options row also has **Fit**, a choice of Move (W), Turn (E) and Size (R) for the
gizmo (section 6).

**Built (step 3):**
- View (keys 1, 2, 3), Expression, Blink and Appear.
- Face frames the head and shoulders: the studio kit's `bust` framing, because its `face` framing cut off the crown on
  the tall stage.
- Each panel's own view comes with the panels: built in step 4 (Body opens Front, Face and Skin open Face).

## 4. The rail and the panels

| Panel | Icon | What it holds (plan §6; the groups are `look.js`'s) |
|---|---|---|
| Body | `person-standing` | starting figures (Spec, Spec-F, Spec-M, Slender, Tall, Petite; until 2026-12-23 Neutral, Female and Male in place of the first three). Groups: Height and build; Head and neck; Shoulders and arms; Chest and waist; Hips and legs. Then measurements (`measureEdits`) |
| Face | `scan-face` | head shape tiles (Spec, Blank egg, Round, Oval, Heart, Square). Groups: Head; Lower face; Nose; Cheeks. Then the resting face |
| Skin | `droplet` | skin tone; blush colour and strength; the colours of eyebrows, eyeline and mouth |
| Eyes | `eye` | "Same preset for both eyes" (off by default: each eye its own, as decided). A preset for each eye, the iris colour for each, and the strength of the shading and highlight |
| Hair | `waves` | the worn hair (with its accessories), **Edit in Hair Designer**, take it off. Change hair from presets, the hair designer's project, or a file. Then colour, the fit, and the clearance check |

- **The dock's head** shows the panel's name and a button that puts that panel back to Spec's values.
- **Groups are cards.** The two most used are open; the rest are rows that open on a click, each showing how many
  controls it holds.
- **Sliders** follow the hair designer's: the name on the left, the value on the right in the mono face, the track
  below. Typing into the value sets it exactly.
- **Each eye is named twice:** by the character's side ("Right eye") and by where it appears ("Seen on your left").
  The old studio did the same, because the two are easy to confuse.

**Built (step 3): a Character panel** (`id-card`), not in the table above.
- What it shows: the file, the character's name, revision and base; what its edits change; its sections and database;
  what it wears; the last save and its findings.
- What it does: New, Open and Save.
- Why: so the rail has a real panel before the look's panels are built (no placeholders). The panels above are added
  to the rail as they are built, from step 4. Whether Character stays a panel or moves to the File menu's dialogs is
  for the hand test.

**Built (step 4): Body, Face and Skin**, from one table (`modules/avatar/src/character/look.js`).
- **The rail:** Body, Face, Skin, then a hairline and Character at the end. The Avatar Editor opens on Body.
- **Groups** fold away under their headings, as the hair designer's do, rather than as cards. Each heading counts its
  controls ("5", or "1 of 5 changed"). Each fold is remembered on this computer.
- **Body:** six tiles of the starting figures (a plain figure, drawn wider or taller per figure), then the five groups.
  The first three are the published figures (VRMX-A D52), read from vrmx-core's list. The older Female and Male get a
  seventh tile only while the character stands on one (`offeredPresets`), so an older character still shows its figure.
  Then the measurements (built in step 7): a table of the character's figures beside Spec's in cm (stature, bust,
  underbust, waist, hip, shoulder breadth, crotch height), changed ones in the accent colour, and "Measuring…" while
  they are taken.
- **Face:** the head shape tiles (the old studio's outlines), Head, Lower face, Nose, Cheeks, and Resting face (43
  of Spec's face shapes, in Eyebrows, Eyes, Mouth, Teeth and Whole face). The blush moved to Skin.
- **Skin:** the skin tone, the blush's colour and strength (it shows once it has a colour), and the colours of the
  eyebrows, eyeline and mouth. White is Spec's own and is stored as no edit.
- **The dock's head** has the panel's name and **Reset**. Reset puts back only that panel's own edits, as one undo step.
  The Edit menu has a reset for each panel too.

**Built (step 5): Eyes** (`modules/avatar/src/panels/EyesPanel.vue`, over `modules/avatar/src/eyes/`).
- **The rail:** Body, Face, Skin, Eyes, then Character.
- **"Same preset for both eyes"** at the top, off by default. Off, the panel has a section for each eye, the right eye
  first ("Right eye", "Seen on your left"); on, one section for both.
- **Each section:** five round tiles (Spec and Preset 1 to 4, each drawn as its eye on Spec's eye white), then the
  iris colour and the Shading and Highlight strengths. A preset with no highlight of its own says the eye shows Spec's.
- **Size:** the iris size (the edit document's `face.bones.iris`) under both.
- **A file's own eyes:** no tile is shown chosen, and a note says a preset replaces its default eyes and keeps its
  other states. A locked document says why, and the tiles are off.
- **Reset** puts both eyes back to Spec's and the iris size back, as one step.
- **The eyebrow and eyeline colours stay on Skin** and tint the preset's art, as they tint Spec's.

## 5. The stage

The stage shows Spec, with the edits live (`createLiveEdits`), on the studio's stage gradient, with a faint floor.

- **On the stage itself:** the view's name at the top left, and the view box (FRONT) at the top right, as in the hair
  designer. At the bottom left are the gizmo's hints while a fit is being adjusted.
- **The appear animation** (decision 15) plays when the character first shows, and in and out when the hair is
  changed:
  - A glowing wireframe climbs from the floor (the first half of the time).
  - The solid model follows it, with a bright band at its edge (from 0.2 to 0.92).
  - The wire fades (the last fifth).

  That is `@xocialize/stage-effects`' own timeline. The mockup draws it in 2D with the reveal tokens
  (`--c-reveal-wire` and `--c-reveal-band`): accent on the light stage, a glow on the dark one. In the module it is the
  real package, brought over in step 3.

**Built (step 3):**
- The package is at `packages/stage-effects`, unchanged from the old studio's `ad3ac56`.
- It plays when the character first shows, on New and on Open, and on Appear. It was checked on WebGPU and WebGL.
- It plays in and out when the hair is changed from step 6.
- The view's name is at the top left. The view box is not built yet.

![One frame of the appear animation, dark look](design/body-appear-dark.png)

## 6. The fit gizmo

![The Hair panel with the fit gizmo, dark look](design/hair-fit-dark.png)

The hair's fit has two layers (decisions 11 and 12):

1. **Automatic.** The hair follows the head's size and shape (vrmx-core `5800b7b`, VRMX-W W35). Nothing to do; the
   panel says it is on.
2. **By hand, on top.** The person adjusts the closet's `fitting.adjust` (VRMX-A §7.5) with the gizmo or with the
   sliders in the dock. Both edit the same numbers, and the bake and the live view already apply them after the
   automatic fit.

| Gizmo | Handles | Edits | Range (vrmx-core `FIT_CONTROLS`) |
|---|---|---|---|
| Move (W) | three arrows: red left/right, green up/down, blue forward/back | `right`, `up`, `forward` | ±30 mm each |
| Size (R) | three axis handles and a centre box; every handle scales evenly | `size` | 0.9–1.15 × |
| Turn (E) | three rings | `tilt`, `turn`, `lean` (built in step 6, D41) | ±10° each |
| (dock only) | none | `loose` (Loose / Tight) | −5 to +20 mm |

- **The handles are drawn in the stage page** (three.js, in the engine's scene), around the hair's bounds, centred on
  its middle. The dock's sliders move as the handles are dragged, and the other way round. Each drag is one undo
  step.
- **Size has one value,** so all three size handles scale evenly. The axes only give the person a handle in any view.
- ~~**Turn is planned.**~~ Built in step 6 (below). The mockup still marks it "planned: fitting.adjust.turn".
- **Reset** clears `adjust` and goes back to the automatic fit.
- **The clearance check** runs after each fit change, with vrmx-core's measuring tools (`measure/meshIndex.js`). When
  some hair is inside the skin, a warning offers **Push it out** (to 1 mm outside) and **Show where** (marks the
  points on the stage). With nothing inside, it says nothing.
- **Esc** ends the fit and hides the handles. Picking another panel does too.

**Built (step 6): the Hair panel** (`modules/avatar/src/panels/HairPanel.vue`).
- **What it has:** the worn hair (Take Off, Edit in Hair Designer), its colour, the fit, the presets, the hair
  designer's hair, the closet's other hair and a file.
- **Turn is built** as three rings and three sliders, `tilt`, `turn` and `lean`, ±10° each (VRMX-A §7.5, D41). They
  apply after Size and before the moves. Kept small, as the hair's chain joints and colliders don't turn with it.
- **The gizmo** sits at the fine-tuning's centre, not the hair's bounds, so it turns and sizes about the point the
  formula does. For a very long hair that is near the chin.
- **The clearance check** shows its warning under the fit buttons, in the warning colours, only while something is
  more than 1 mm inside. Push It Out keeps the least change that clears (a move, a size, a looser fit, less of the
  fit or less of its turn), preferring those that keep the hair's size, and says which. Show Where marks the points in a warning red, drawn over everything. What
  a hair has inside the head as made is not counted.

## 7. Looks

Both looks come from `tokens.css` unchanged: the light and dark surfaces, the one accent, 13 px body and 11 px
captions, the 4–32 spacing, and 6 / 10 / 12 px radii. `html.dark` switches the look; with no class set, the system
decides. The gizmo's axis colours (red, green, blue) are the one exception to the one-accent rule, because every 3D
tool uses them.

**Built (step 3):** dark only, as the hair designer is: the shell sets the dark look, and the switch comes with the
frame drawn in both looks.

## 8. On the Mac

The Mac app is VRMX Studio (`vrmx-studio`). Its window has an Engine face (the web stage in `StageHost`) and a Pixel
Editor face, switched in the window toolbar (⌥⌘1, ⌥⌘2). How the web modules go into it is **not decided**. This design
keeps both ways open.

| Way | What it means | For | Against |
|---|---|---|---|
| A. The web module whole, in `StageHost` | the Engine face shows the shell's page; the page's own top row is hidden, and the window toolbar takes its place | one code for both; fast | panels are web controls, not native |
| B. Native panels around the web stage | the rail becomes a sidebar, the dock an `.inspector`, and the stage stays in `StageHost` | native feel; Mac-only panels are easy | two sets of panels to keep in step |

**Chosen for the Avatar Editor (the operator, 2026-12-06): A.** The hair designer goes B (the operator's notes of
2026-12-06). The decision is recorded in `vrmx-studio/Docs/plans/AVATAR-EDITOR-MAC-PLAN.md` §3 and §6 Q1.

Either way:

- **The module selector moves to the window toolbar,** as a segmented control of icons beside Engine / Pixel Editor
  (proposed: shown when the Engine face is in front). It grows by the same rule: an icon on the day a module is built.
- **The menus move to the Mac menu bar,** and change with the module in front.
- **The gizmo stays in the stage page,** because it is drawn in the 3D scene. On the Mac it is the same code.
- **Everything a panel does goes through the module's handle** (the plan's session handle, like `window.__hairEditor`),
  never through the panel itself. Way B's native panels call the same handle over the `StageHost` bridge, and the
  Mac app's MCP later does too.
- **The panels are data:** their groups, labels and ranges come from one table (ported from `look.js`). A native panel
  can then be built from the same table as the web one.
- **Mac-only features:** the disk Library, and pixel editing in the Eye Designer. On the web, the Eyes panel says that
  pixel editing is in the Mac app. On the Mac, the same place opens the eye in the Eye Designer.

## 9. Not in this pass, and open

- **Which Mac way (A or B).** Decide when the hair designer goes into the Mac app, since it faces the same choice.
- ~~**`turn`'s range and order.**~~ Settled in step 6: ±10° for each angle, after Size and before the moves (VRMX-A
  §7.5, D41).
- **The module icons** (`spline` for Hair, `user-round` for Avatar) are lucide's, for now. A set of our own can come
  later.
- ~~**The hair designer's top row** shows "VRMXA Hair Editor 2.0" where the selector goes.~~ Done in step 2: inside the
  shell its title gives way to the selector.
- **Not designed yet:** the File menu's dialogs (New, Open, Save `.vrmxa`, Export VRM: each is the browser's file
  picker or download for now), the empty state before Spec has loaded, and error states.
- **Not covered by the mockup:** dragging the handles (the mockup's gizmo is a picture), the dock's resize, and
  keyboard focus.
