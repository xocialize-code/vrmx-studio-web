# VRMXA Hair Editor 2.0 (web, first port)

> Hair editor based on Stylized HairMesh Creator / HairHarpy by catarackta — <https://catarackta.netlify.app/>

The 1.0 hair editor (curves, walls, guides, crowns, profile locks, flat locks, curls, waves, twist, conversion, rigging
and the `.vrmxw` export) in a new dark studio frame for the web, with the first 2.0 features from the PRD. Licence:
Apache-2.0 with the credit and terms in [NOTICE](NOTICE).

## Build and run

Inside VRMX Studio for the web, the hair designer is built with the shell from the repository's root (its README):
that is the page the launch entry serves. Built on its own, from this folder:

```bash
npm install          # at the repository's root: the modules are one npm workspace
npm run build        # fetches the VRMXG engine first if it isn't there, then writes dist/
npx serve dist       # or any static web server pointed at dist/
```

Open the address the server prints. Opening `dist/index.html` straight from the disk won't work: the page loads its
models and modules from the site's root.

Two sets of checks run without a browser:
- `npm test` runs 1.0's vitest suite (`tests/`, 145 tests) on the code 2.0 kept from it: the document, conversion,
  crowns, curls, joins, ribbons, tubes, volume, the rig, export and the credit. The two merges onto Spec in
  `tests/rig.test.js` run where Spec and vrmx-core sit beside this repository (`VRMX/vrmx-specification`,
  `VRMX/vrmx-core`), or `$VRMXA_SPEC_VRM` names Spec; otherwise they are skipped.
- `npm run check` runs 2.0's own checks: the example generated hair read and edited (bones, spring chains, material and
  licence record kept, its 30 chains made into valid locks), Fit to head, Fit to head on the corpus's sculpts
  (`../../corpus/hair`, placed and fitted on Spec), the bake, the hair project and the exported item merged onto Spec
  with its springs and colliders.
- **The corpus** (`../../corpus/hair`, its rules in its README) holds our own pictures and what Gaea made from them.
  `scripts/gaea-picture.mjs` makes a picture with Gaea's image.generate, `scripts/gaea-sculpt.mjs` a TRELLIS.2 or
  Pixal3D mesh, with `--hair-only` the mannequin head TRELLIS.2 puts inside a wig taken out (`scripts/hair-only.mjs`),
  and a small points copy; both write a `steps.json` record of every request and file. Its meshes are in Git LFS.

## The engine

The 3D view draws through the **VRMXG engine's render host**, as 1.0 did: its room environment and Neutral tone mapping,
a key light that follows the camera, WebGPU where the browser has it (with the engine's patched MToonNodeMaterial), else
WebGL. `?renderer=webgpu` or `?renderer=webgl` forces one (Display › Renderer). The engine is pinned by commit in
`vrmxg.json`; `node scripts/engine.mjs fetch` clones it into `.engine/` (git-ignored) and installs it, and `npm run
build` does that by itself when it's missing. Set `VRMXG_ENGINE` to use your own checkout. The build takes three.js,
three-vrm and `@vrmxg/*` from the engine only, and writes `dist/engine.json` saying what it bundled.

## The head

The editor draws on **Spec**. The build puts it into `dist/models/spec.vrm` from `$VRMXA_SPEC_VRM`, else from the
specification's copy beside this repository (`../../../vrmx-specification/assets/spec/spec.vrm`), else `public/models/`; Try on's idle clip comes from beside it or from the engine's sample clips. Spec
is under the VRM Public License 1.0. Display › Head look shows it as a **Bust** (matte grey, the body trimmed below the neck on a small base: the
default), **Clay** (the whole body in matte grey, to draw long hair onto the shoulders and back) or **Textured** (its
own MToon materials). Without Spec the editor starts on a clay head whose head bone is where Spec's is.
**File › Import Head (VRM)** loads any VRM.

## What is new in 2.0 here

| PRD | What |
|---|---|
| H2-32 | **A generated hair as a 3D guide**: File › Open Generated Hair (GLB/VRM), or Open Example Hair (`public/samples/hair-mesh.glb`, a HairDeck hair). See-through, solid or wires, with opacity; hidden and shown like a reference; never written into the hair item. **Draw on › Head + generated hair** lands anchors on it, to trace locks over it. |
| H2-24 | **Move, Smooth and Inflate brushes** (B, `[` `]` for size): on the locks' anchors in the Locks workspace (B5: many locks a stroke, roots held, Ctrl/⌘ with Inflate pulls in), and on the generated hair in its workspace, with undo. **File › Export Edited Hair (GLB)** writes it back with only its positions and normals changed: its 170 bones, 30 spring chains, MToon material and its “Built with DINOv3” licence record are kept. |
| H2-2 | **Curtains kept outside the body**: with Keep curves outside the body on, Make Curtain's long curves slide over the shoulders and fall behind them (in front for a curtain facing forward), each keeping its length; the message says how many went over |
| H2-3 | **Carry a lock on from its tip**: in the Draw tool, clicks or a stroke started on a lock's tip add to that lock (its wall, flat lock or profile going on with it, guide crossings and painted twist kept in place), one undo step; ⌫ takes back the last point. Shift starts a new lock from the tip instead; roots, middle anchors and the crown's anchors still start a new lock. |
| H2-1 | **Reference pictures**: front, back, left and right, on planes behind the head, each shown only in its own view (or always), with opacity, size and height. Dropped on the outliner's Ref tab or loaded from the Reference menu, and kept with the hair project. **Hair only, through Gaea** (Ref tab, or Reference › Hair-Only Picture through Gaea): Klein 4B redraws the front picture's hair alone as a wig sheet, its background cleared, on the front plane; Another Seed, As It Was, Cancel (`src/gaea.js`). Needs the page's origin in Gaea › Settings › General › Browser origins (Gaea 1.15.0). |
| H2-6 | **Drill ringlet** (a curve's panel, or the profile lock's Make drill ringlet): a flat ribbon twisted about the curve so it wraps like a drill, wide at the root and narrowing, eight turns; Twist › Turns at full weight goes to twelve, and Smooth wraps puts in loops so none turns over 30°. One undo step. |
| H2-7 | **Curls per place** (Curls › Per place): the coil radius and turns at Start, a third, two thirds and the tip, for a coil wide at the root and tight at the tip; Whole lock's sliders scale them together. |
| H2-8 | **Curls that lie flat** (Curls › Lie flat round the coil, on for new curls): the profile lies flat round the coil, its width along it and its depth out from the coil's middle, so a flat ribbon coils like a ribbon wound round a rod instead of standing out like a frill. Curls saved before it keep their old shape until it's turned on. One undo step |
| Many locks (waves) | **Waves on several locks at once**: with several curves selected, the Waves block under Tips gives every profile lock without waves its own (Add waves to N locks), each with a seed of its own so they wave out of step; Depth, Waves, Plane and Regular set them all together ("(mixed)" where they differ); Add waves to the other N gives the rest waves like the first that waves; Remove waves takes them off. One undo step each. |
| Many locks (length) | **Several locks longer or shorter at once**: with several curves selected, Longer by under Waves adds (or takes off) the same length on each, from From (a third of each lock unless set): the root and the part before it stay, the rest stretches along the lock's own line, and the tip carries on straight. A typed number is millimetres; the caption gives their lengths. One undo step. |
| Hairs made off the body | **Fit to Head places a mesh made elsewhere first**: a hair that isn't where HairDeck puts one on Spec (a TRELLIS.2 sculpt, centred on the origin and a metre tall) is moved and sized to where HairDeck's hairs sit, by its top and the width and depth of the band 5–8 cm below it, lined up by its crown, or by the front of its fringe when the crown's fit stops at a limit (a high ponytail, whose top is the tie), then fitted as any hair is; the message says which. HairDeck's own hairs aren't moved. |
| The corpus | **Our own pictures for testing** (`corpus/hair/`): four original wig sheets drawn by Z-Image Turbo (a bob, drill ringlets, a thick ponytail, a lopsided sweep), their HairDeck seeds and TRELLIS.2 sculpts with the head taken out, each with the record of how it was made; `npm run check` places and fits all four sculpts on Spec. |
| Braids (H2-20) | **A plait of three strands along a curve**: Make braid (or Braid on a plain curve) makes a profile lock a braid, each strand passing over and under in turn; Width, Tightness (1: a stitch half as long as the plait is wide), Depth, and a Tuft after the tie; the radius narrows it and the profile is each strand's. A mirrored group gives twin plaits, each on its own spring chain. One undo step. |
| H2-9 | **Closed loops** (a curve's panel, Close the loop): the curve's last anchor joined back to its first, so a profile lock on it goes round with no seam and no ends, such as a bun's ring; its shape runs from the join out to the far side and back. It stays on the head without a spring chain, and neither curls nor waves. Needs three anchors; not for a curve with a wall, a flat lock or a braid, or a crown's curves. One undo step |
| H2-17 | **Along the lock**: a profile lock's width, depth and twist as graphs from root to tip, in the profile lock's panel just above Curls (or for several selected locks at once). Start from a named shape (Thin root, Taper, Late taper, Swell, Pinch, Clump end; Soft depth, Flat root, Flat end, Thin; Half turn, Full turn, Turn at the tip, S turn), then drag its points (Shift snaps), click the line to add one, double-click one to take it away; Even takes the graph away. A drag is live and one undo step. Kept through saving, mirrored groups turn the other way. A flat lock has the same panel with Width and Twist (no depth for a flat strip), above Curves and a wall, which keeps the shape. **Your own shapes:** Save Shape keeps the graph shown under a name, in this browser, listed under Your own beside the built-in shapes of its channel in every Along the lock panel; Delete Shape takes the one shown away (locks keep their graph). Built-in names are refused; a name saved again replaces its shape. |
| H2-18 | **The profile library** (a profile lock's Profile panel): the five built-in profiles and **your own**: Save Profile keeps the profile shown under a name, in this browser, listed under Your own in the preset list, put on all three profiles as a preset is; Delete takes the one shown away. **Offset from the curve** moves the profile out from its curve or in towards the head (a share of the lock's depth, −100 to 100 %). **Hair card** builds the lock as one flat strip as wide as the profile, lying along the head, with no ends: two vertices a row, for characters that must cost little; the profile is kept for when it's off. |
| H2-31 | **Sketching** (the Sketch tool, K, in the rail's Draw slot; Reference › Sketch): drag to draw freehand lines over the pictures and the head to plan a hairstyle. A stroke lies on the plane of the side you look from most nearly (front, back, left, right, top or bottom) and shows while you look from that side (Own view only, on). Pen and Eraser (Shift rubs out too), five colours, 2, 4 or 8 px; ⌘Z with the tool undoes strokes. **Trace into locks** makes a lock on the head of each stroke seen, in one step. Kept with the project (hair.json's `sketches`), never in the hairstyle or the item |
| H2-21 | **Lattice** (the selection bar's Lattice, or Curves › Lattice Around Selection): a cage round the selected locks, 3 × 3 × 3 points to start (2–6 a side: Across, Down, Deep). Drag a cage point with Select or Move to bend the locks inside together; Shift picks more points to move at once. Each drag is one undo step. Hold roots keeps the roots in place; a crown's curves and anchors shared with other locks stay. Done or Esc ends it; the cage isn't saved. **Curves › New Hair Sheet**: a blank cage that is itself a sheet of hair, hung from the head where the view looks (seven walled curves in a group of their own) with a flat cage of 4 × 3 points on it (Across and Down, 2–6); each cage point carries the sheet at it all the way. Done leaves it as walled locks |
| H2-28 | **Head and scalp**: the scalp cover's panel can **Shape the outline point by point**: 12 points round the head on the hairline, dragged over the head with Select (Mirror moves the pair); Back to the sliders drops it. **Paint Roots** (R, or Curves › Paint Roots) paints where hair may root (Ctrl/⌘ or Rub out takes it away; Size, Both sides, From the hairline, Rooted outside, clear). The area is kept in the hairstyle and shows as green dots while painting or drawing (Curves › Show Root Area: always). Drawing a lock outside it says so; Curves › Select Locks Rooted Outside selects such locks. It changes nothing the locks make |
| H2-30 | **Learning the tool**: the **Help** tab (or Help › Help) lists the guide's topics, searched as you type; a topic's **Show me** rings its control and **Use** takes up its tool. **Help › Walkthrough**: eight steps, a card beside each main control (offered once on a first visit, never started by itself; Esc ends it). **Hold a tool's key** for its settings at the pointer (let go over them to keep them open). **Hold Q** for the tools in a ring round the pointer, **E** for the views: point at one and let go, or click it |
| H2-26 | **Bones** (Main tab, a lock or many selected): **Swing** Free, Stiff (a stiffer spring; VRM's spring bones carry no angle limits the engine reads, so it stands in for them) or Fixed (no spring chain: moves with the head); **Own root hold**, how much of the lock from the root moves with the head only. On the whole lock, one undo step each; kept in the item |
| H2-29 | **Editable mesh** (a profile or flat lock's panel, or Curves › Make Editable Mesh): the lock becomes a mesh you shape with the Brush tool (Move, Smooth, Inflate on its vertices; its root row held), listed in the outliner and exported as shaped; **Back to the lock** puts the lock back as it was (the brushing lost; Undo brings it back). Not walled locks, loops or braids |
| H2-22 | **Mesh budget** in the status bar: vertices and triangles for the selection and the whole hairstyle (converted locks plus the generated hair), and the frame rate. **Per profile lock** (its panel's Mesh, or many locks at once): Split curved edges (1–4, so a round lock comes out rounder; edges between corners stay straight, the drawn points kept) and a Loop length of its own in place of its group's (`core/segments.js`). |
| H2-14 | **Hair accessories** (Locks tab, Accessories under the outliner): a library of our own (small ball, bun ball, small bow, ribbon bow, big ribbon, hair pin, crossed pins, three pins, hair tie, scrunchie, small crown). Click one, then click on the hair: it sits on the surface, facing out, and **follows the lock under it**: it moves when the lock is edited (a drag, a brush, a lattice), keeps to it through Make Editable Mesh and Back to the Lock, stays where it was last seen if the lock is deleted, and goes out **in the hair item**, skinned to the lock's chain so it swings with it (a paired copy, or one put on a mirrored group's drawn other half, on the mirrored chain; in a group that isn't mirrored, the copy follows the lock nearest it). On a curled or waved profile lock it sits on the coil; when its curve is cut, carried on or baked from a mirror, it stays where it was, on the lock nearest there. Drag it with Select or Move to slide it over the hair (it follows the lock it ends on); its panel sets name, colour, size, the detail its kind has (height, tails, pins, gathers, points), spin, tilt and lift, **Follow the lock** (off: it stays with the head), and Pair across the head. One put on the head, or with Follow the lock off, follows the head: **File › Export Accessories Item…** writes those as a `.vrmxw` of their own, a pinned accessory item on the head bone (VRMX-W §5.4, type `x-xocialize.hairAccessory`), with a picture of them worn for closet lists. Try On shows both. |
| Layout | **VRMX Studio's workspace** (the design pass, 2026-12-05): a tool rail at the left edge (Select/Move, Draw, Loop guide/Scissors, Brush/Twist, Place; hold or right-click a slot with a corner mark for the rest, keys as before), the active tool's settings in an options bar across the top with the workspace, Walls/Mesh, Show walls and Try on at its end, the viewport in its own place, a dock on the right with the outliner over the properties (drag its left edge and the line between them; fold the outliner away with its chevron), the selection's actions (Wall, Weld, Mirror, Delete, Select none) at the viewport's foot, and a 24 px status bar. The long panels' parts fold away under their headings and stay folded on every lock. |
| Fit (next in the queue, first version) | **Move and resize the generated hair to fit the head**: Fit to head (Meshes menu, the hair's panel, Display › Transform) moves it from Spec's head bone to the head on the stage and sizes it by width, height and depth to that head's box against Spec's; the Place tool (P) adds handles to move, turn and resize it (1, 2, 3), and Display › Transform has sliders for each. Locks made from its chains land where it is shown. |
| Fit to scalp | **The generated hair fitted to the head**: measures the head's outer surface all round from its centre (rays from outside, the whole body even in the Bust look), pushes every vertex of the hair that sits inside the head or touches it out to the surface plus a Gap, and with Snug draws in hair floating just above. On the hair's panel and in the Meshes menu; one undo step; the exported GLB keeps its rig and licence record. `?example=1&scalp=1` (or `scalp=snug`) runs it from the address. |
| H2-12 | **Spring colliders**: a set fitted to the body (Spec has none of its own): two spheres in the head (sized from the measured head, inside the scalp), a neck capsule, a torso capsule and one across the shoulders on the upper chest, one along each upper arm, and a short capsule lying in each eye opening (filling it, its surface inside the skin round it), all inside Spec's skin as measured (the torso placed in the body's axes, not the chest bone's). Each joint's hit radius is kept to its room at rest, arms out or hanging, so no lock starts inside a collider. Written into the hair (VRMC_springBone colliders, every spring colliding with them); the item carries their bones as nodes mapped by role in rig.humanBones, so vrmxa-core's merge puts them on the wearer's bones. Try on uses them (Colliders, and the eye button to show them); they can be turned off there or in the Export dialog. |
| H2-25 | **Spring settings, Shake and Turn head**: Stiffness, Gravity and Drag for the hairstyle (Materials › Springs), written into every spring of the item, so the game swings the hair as Try On does; without them, or at the defaults, the item is as before. In Try On they change as the slider moves. The Try On bar's Shake shakes the head once; Turn head lets a drag in the view turn it (Alt + drag still orbits), easing back when let go. Drag is air holding the hair back: more of it trails further and bounces less. |
| H2-19 | **Split tips** (the flat lock's panel, Split tip): a flat lock divides into 2–6 points near its tip, each narrowing to its own point, with Split depth (how far up they start) and Spread (how far they fan out). The points take the place of its Tip; one strip above the split keeps the cost to the points (three points: 47 triangles against 23). Edge lines lines every notch. Without it, the item is as before. |
| H2-16 | **The Preset Library** (File › New Hairstyle…): start from a whole hairstyle, or add an element to the one open now in one step, with its picture: Fringe, Side locks, Back, Ringlet, Upturned strand, Flat lock and Bun, all ours. An element lands where it was made, in the hairstyle's colour, selected, and Undo takes it back. Save Your Own keeps the selected locks or group as an element, or the whole hairstyle, in this browser with a picture and the project's licence records. Crowns and scalp covers aren't elements. |
| H2-33 | **A generated hair as locks**: Meshes › Make Locks from Its Spring Chains (or the button on the generated hair's panel, or the Preset Library's "From the example generated hair"). Each spring chain becomes a profile lock: its line from the chain's joints, its width at the root, middle and tip from the vertices those joints move most. They go into Fringe, Sides and Back groups marked "(generated)", in the hair's average colour, as one undo step. The example gives 30 locks (13 fringe, 8 sides, 9 back). |
| H2-23 | **Proportional editing** (O, or the switch on the Main tab with Select or Move): moving anchors drags those near them, less the farther they are, with a reach, a falloff (Smooth, Linear, Sharp, Round), measured along the locks (across a wall too, so a wall lock moves as one) or straight through space, the roots and the crown held; the reach shows round the pointer while moving. Mirrored groups follow their original live. |
| H2-10 | **Root and shade colours** (Materials › Root and shade colours): each group's colour is its tips; a root colour and a shade colour of its own can be picked under it, and Reset goes back to the worked-out ones. Written into the item's colour texture and a shade texture of its own; Try On shows them, and Mesh mode with Item's look on. |
| H2-27 (outline) | **An outline in the item** (Materials › Toon look): MToon's own, as wide as Spec's line (0.8 mm to start) and a darker shade of each group's colour (Line colour, 10 % to start); in a new hairstyle, not in one saved before. Profile locks and strands get it all round, over the face too; walls, flat locks and the crown only where they curve away from the view (the silhouette, an edge seen side-on), unless Edge lines is on. |
| H2-27 (edge lines) | **Edge lines** (Materials › Toon look › Outline, off to start): a hem too thin to see along each free edge of walls and flat locks (not roots, seams or slits), which the outline lines, so a fringe of walls gets its line along the tips. The crown's and a scalp cover's rims are all root and get none. Six triangles an edge; the item is as before without it. |
| H2-27 (line thickness) | **The line thinner at the tips and by group** (Materials › Toon look › Outline): Line at tips, the line's width at each lock's tip against its root (100 % to start), thinning from 30 % of the way along; Line weight by group, a lighter line for whole groups such as a fringe over the face. Carried in the item as MToon's outline width texture; written only when it thins something. Not per lock, and not per view. |
| H2-27 (shadow line) | **A shadow line set for the hairstyle** (Materials › Toon look › Shadow line): Shade reach, how far round the shade comes, and Shadow edge, how hard its line is; MToon's shading shift and toony, written into the item only when set (MToon's own 0 and 0.9 otherwise, close to Spec's body). |
| H2-27 (light) | **A light that stays put** (Display › Light): Follows the view, as the stage always lit, or Stays put, turned round the character and raised, so the shade falls as a scene's sun puts it whichever way you look; Scene sun is the engine's sample scenes' (45° up, to the character's left). Kept on this machine, never in the hairstyle. |
| H2-27 (look) | **The item's look while editing** (Display › Item's look, on to start): Mesh mode shows the item itself, as Try On and the export make it (colours, root and shade, highlight and rim), still on the head, built again a moment after each change; the last look stays until the next is ready. Off, or with nothing to build, each group in one flat colour. |
| H2-11 (strand lines) | **Strand lines** (Materials › Toon look, off to start): darker lines along every lock in the item's colour and shade textures, Lines 1–12 across each lock and their Darkness; the studio's hair colour keeps them (it blends by overlay). Profile locks' texture U folds round the ring with them on, so the seam shows no strip. Not on near-black hair, where a darker line can't show. |
| Eye check | **Hair in the eyes** (Meshes › Check Hair in the Eyes): looks at the head's eye whites from seven angles, −40° to 40°, and names and selects every lock lying inside an eye socket (within 6 mm of the eye white along the view, where the skin doesn't cover it). **Move Hair Clear of the Eyes** moves those locks' anchors at eye height out to the side and back (forward if back doesn't help), tapered above and below and never the root, 2 mm a round until every angle reads clear, as one undo step; it says so when it can't. Needs a head whose eye whites it can find (Spec, VRoid models); a crown or scalp cover in a socket is named but not moved. |
| H2-15 | **Layers inside a group**: Bottom, Mid, Top and Accent. New curves go into the layer chosen in the Draw tool's options bar (Layer); the outliner lists each group's curves under its four layers (clicking a layer draws into it and selects its curves); a curve's Layer can be changed in its properties; Bottom, Top and Accent curves are drawn in their layer's colour. A 1.0 document's curves are all Mid. |
| H2-15 (start) | A fresh hairstyle starts with Fringe, Side Fringe and Sides (mirrored), Back, Under-layer and Accents groups. |

## How it differs from 1.0

- **The 3D view** (`src/viewport/stage.js`) is a smaller stage than the studio's `engine.js`: the same render host,
  scene tree and MToon loading, without the studio's motion, reveal, live edits and heat maps.
- **Try on** is back (Preview › Try On, the shirt button, or Y), in the viewport itself rather than 1.0's dialog: the hair
  rigged exactly as it is exported, worn on the head (its head node follows the head bone), its spring chains stepped
  each frame while the head sways or the body plays vrmxa-core's idle or dance clip. 1.0 merged the item into Spec's VRM
  with vrmxa-core's mergeWorn; that code isn't in this build. It collides with the spring colliders fitted to Spec
  (H2-12) and swings with the hairstyle's spring settings (H2-25).
- **Opening a `.vrmxw`** reads it with vrmx-core's `readItem`, which runs vrmx-core's full item checker and refuses an
  item with errors. The checker is loaded only when an item is opened (a 156 KB chunk with its schema check; no
  character database, no sql.js). vrmx-core is read by path from `VRMX/vrmx-core` (the `@vrmxa-core` alias, or a
  relative path where plain Node runs a file), as the specification is. Until 2026-12-06 a copy of its item files was
  kept in `src/vendor/vrmxa-core`, with a light stand-in for the checker.
- The editor's model and maths (`src/editor.js`, `src/core`, `src/hair-locks`) are 1.0's. 2.0 adds to them without
  changing 1.0's behaviour (layers in the document, colliders and a thumbnail in the export, and new files for the fit,
  the project and generated hair), which 1.0's tests confirm.
- `src/hair-locks` came from the avatar studio's `hair-editor/packages/hair-locks/src` (`@xocialize/hair-locks`) and
  matched it until B12 (2026-12-04), which added the hair's look to `glb.js` (`bandAtlas`, and the `look` option of
  `writeHairGlb`, with its export in `index.js`). Without a look it writes the same bytes as before. The avatar studio's
  copy doesn't have it.

## Links to a state

The address can open the editor in a given state, which helps show a step in a browser that can't click, or share it:
`?example=1` (the example generated hair), `?locks=1` (its spring chains made into locks), `?fit=1` (fitted to the head),
`?look=bust|clay|textured`, `?mode=mesh`, `?tool=place|sculpt|draw`, `?tab=main|display|materials`,
`?tryon=1` (with `?motion=still|sway|idle|dance`), `?left=locks|meshes|guides|ref`, `?preset=blockout|sample|empty`, `?view=front|back|left|right|top`, `?expand=1` (every group open in
the outliner), `?layer=bottom|mid|top|accent`, `?renderer=webgpu|webgl`.
Making locks or a preset is a step in the hairstyle like any other (Undo takes it back).

## Keys

V select · G move · D draw · U loop guide · X scissors · T twist · B brushes (locks, or the generated hair in its workspace) · P place the generated hair · W wall · J weld · C walls or mesh ·
F front view · ⌫ delete · ⌘Z / ⇧⌘Z undo and redo · ⌘S save · Alt + drag orbit · right drag pan · wheel zoom.

## Where things are

| Folder | What |
|---|---|
| `src/App.vue` | The screen: menus, tool options bar, tool rail, viewport, the dock (outliner over the properties), task bar, status bar |
| `src/folds.js`, `src/components/Fold.vue` | What the layout remembers on this computer: folded parts of the properties, the dock's width, the outliner's height |
| `src/components/` | The menu bar and the view cube |
| `src/viewport/` | `stage.js` (the 3D stage and the clay head), `Viewport.vue` (tools and picking), `generated.js` (the generated hair, its brushes and its GLB writer), `references.js`, `hairView.js` and `overlay.js` (1.0's drawing of the document) |
| `src/core/`, `src/editor.js`, `src/hair-locks/` | 1.0's document, maths, rig and export |
| `../../src/studio/` | The studio kit, the shell's since 2026-12-06 and shared by every module: components, icons, tokens and stage helpers (the `@` alias). `src/styles/studio.css` is this module's 2.0 frame |
