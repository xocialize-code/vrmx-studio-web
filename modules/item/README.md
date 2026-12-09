# Item Designer

VRMX Studio's designer for worn items (VRMX-W, `.vrmxw`), a module of VRMX Studio for the web. Its first offering is
clothing: an outfit of garments on Spec, each one a recipe from vrmx-core's outfit builders (`@xocialize/vrmxa-core/outfit`),
exported as `.vrmxw` items that keep their recipe inside. The plan is `vrmx-studio/Docs/plans/OUTFIT-PLAN.md`; this
module is its step 3 slice 4.

**How far it is** (2026-12-08): our own presets, their layers, the look with its texture bake and lining, painted
details (a closure with braid among its kinds, lacing up a boot, buttons at the sleeves' ends, a belt, a bow, stripes, trim on named edges, an ornamental
border, a lace edge with its holes cut out), built details (a collar, cuffs, lapels and a shawl
collar on jackets and robes, a hood worn down, a frill along the hem, a petticoat), Export, Use on Avatar, and the Mac
host. Not yet:

- print and an image pattern (they wait for pictures);
- built details still to come: a hood worn up, a hood on a jacket or a robe;
- loose cloth (strips with chains), the Gaea Item Creator's Outfit kind (Open in Item Designer), Ask Claude.

## What it does

| Feature | What |
|---|---|
| The stage | **Spec wearing the outfit, live**, on the Avatar Editor's stage (Front, Side and Face: 1, 2, 3). Each garment is built by vrmx-core's `makeGarment` and drawn on Spec's own skeleton, so it moves with the body as the exported item does. The skin a garment covers is hidden while it is worn. A rebuild takes about 30–100 ms, so a slider redraws as it moves. WebGPU, or WebGL with `?renderer=webgl` |
| Outfit | **The garments in order**: select one to tailor it, move it up or down, take it off; Add from our 29 presets, by family. **Layers**: socks, legs and tops, then skirts and dresses, then aprons, then coats and robes (shoes, gloves and hats stand apart); in one layer a garment lower in the list is worn over those above it. **Bands** (2026-12-08; vrmx-core's `neckwear` and `wrap` families): a choker, wristbands, arm covers, a garter and a belt, each a ring round the neck, an arm, a leg or the waist; a band round a leg goes over socks and leggings and under a skirt, the others over tops and dresses and under an apron or a coat, and each is pushed out only by the cloth it is over. Each is its own item, a body accessory, of which a character wears any number. Each outer garment is built to clear the cloth under it (vrmx-core `buildOutfit`), on the stage and in the item, and an apron or a robe also clears the widest skirt or dress under it. Changing a garment rebuilds it and everything worn over it |
| Tailor | **The selected garment's values as sliders, from one table** (`src/outfit/tailor.js`: the rows its style takes, in groups), its style and its name. Changed and Reset are against the garment's preset. A witch hat's brim and crown read in metres. **A tie's and a bow's** rows too: a tie's Length (12 to 44 cm from its knot) and Width (40 to 90 mm), a bow's Size (7 to 20 cm wide), Loops and Tails (none, or 3 to 14 cm). Neither has an edge: the Look panel offers no trim place, lace or border for them; they take a colour and a pattern. They are made on what is listed under them (a top, a dress), their knot at its neckline. **A band's** rows are named for it: Width (a choker's and a belt's in millimetres), Place along the arm or the leg (a choker's Height, a belt's Rise), and Side (both, left, right) for a limb's; its Style is what it goes round (Arm, Leg, Waist). **A collar and cuffs** are values too, on the garments that take them (vrmx-core `COLLARS`, `CUFFS`): a collar (none, stand, flat, round) on tops, dresses, jackets and robes, cuffs (none, band, turned back) wherever there is a sleeve, each with a size once it is on. **On a jacket or a robe with an open front** (vrmx-core `opensFront`) the collar runs on down the front's edge, and the choices are named for what they give: Lapels (a flat one: a collar and two lapels with a notch between them) and Shawl (a round one: one band from the neck down to where the front closes); with the front shut they are a top's Flat and Round again. A coat's collar starts as the cloth, its lapels being the coat's own cloth turned back; its own colour is a switch in Look, as any collar's. They are optional values: a recipe holds one only once it is set. Each is built as a part of its own on the garment's edge. **A frill and a petticoat** (the Hem group, closed until opened): a gathered strip along the hem of a dress, a skirt or an apron, 2 to 8 cm deep, and an under-skirt showing 1.5 to 6 cm below a dress's or a skirt's hem, or below its frill; each a slider reading in centimetres, with none at its left end, and each a part of its own hung from the hem. **A hood** (the Neckline group; vrmx-core `HOODS`): None or Down on a top with shoulders (the regular and the loose style), with a size once it is on (the pouch 16 to 27 cm down the back, the rim 5 to 8 cm above the neckline behind the neck). Worn down, it is a part of its own: sewn under the neck edge, over a rim behind the neck, into a pouch on the back. While it is on the garment builds no collar and the two collar rows are not shown; the collar's values stay in the recipe and come back with the hood off. A jacket or a robe worn over it is built as if the hood were not there, so the hood stays outside it |
| Look | **Colours, trim, stripes, pattern, details and shading.** A flat look is the item's flat MToon (vrmx-core `lookColours`). A pattern (stripes, plaid, dots, knit, denim, camo, with its colour and scale), or trim of another colour (its width in mm), is baked into a texture per part by vrmx-core `bakePart`, the same pixels the item gets: again on a change of look or of the garment's own shape (2–46 ms), kept when only the cloth under it moved. A lining (on or off, its colour) draws the cloth one-sided and its inside as a second mesh in the lining colour (vrmx-core `liningOf`), as the item's lining primitive. **Painted details** are baked with the look, at twice the detail (a part 1024 px wide, 20–60 ms): the trim on the edges named (a garment's edges are some of neck, cuffs, front, waist, sides, hem and sole), 1 to 3 stripes along named edges, a closure down the front (buttons, two rows, a zip, lacing or braid; along the edge of an open front), buttons at the sleeves' ends, a belt at the waist with a buckle, and a bow at the collar. **Braid** is bars of cord across a shut front, 44 mm apart down the bodice and shorter towards the waist, with a button at each end; on an open front a bar 45 mm long runs from each edge of the opening to its button. **A boot** has one closure, lacing (the row is named Lacing): eyelets up the front of each shaft with a lace crossing between them, from above the ankle to under the top's trim; a shoe has none. **Cuff buttons** (None, 1, 2 or 3, and their colour) are a row up the arm at each sleeve's end, on the side that shows from the front with the arms down; on a cuff they sit in the middle of it, smaller on a short cuff, and on plain cloth past the edge's lace, trim and stripes. They start in the closure's colour where the garment has a closure. A garment without sleeves (a strap top, a sleeve of length 0) is not offered them, and a sleeve too short for the count asked takes fewer. Each starts in a colour that shows on its cloth (`detailColour`: the trim's where it differs, else the detail's usual colour, or a dark or a light one), and Reset goes back to it. A garment is offered only what its family takes (vrmx-core `detailsOf`, `edgesOf`): a closure, buttons at the sleeves' ends and a belt on tops, outer layers and dresses, a bow on tops and dresses, a belt on skirts and legs, lacing on a boot. **A collar or cuffs** take a colour of their own (Collar colour, Cuff colour: on or off, and the colour): put on in the Tailor panel, one starts in a pale colour where that shows on the cloth, in the same undo step (a jacket's or a robe's collar starts as the cloth: its lapels are the coat's own cloth turned back); turned off, it is the cloth's. A band is a flat material where its colour is plain, and takes the trim and stripes of its own edge (the collar's are the neck's, the cuffs' the cuffs'), which the cloth under it then leaves out. A bow is painted across a flat or round collar as well as on the cloth, so it lies on the collar. **A frill and a petticoat** have the same two rows (Frill colour, Petticoat colour): a petticoat starts pale where that shows, a frill as the cloth it is sewn to. The shade of their folds is painted, so each is a texture even in a plain colour; a frill takes the hem's trim and stripes along its lower edge, which the skirt's hem then leaves out, and a petticoat takes none. **A hood** has the same two rows (Hood colour) and starts as the cloth it is sewn to; it takes the neck edge's trim and stripes along its rim, and with the lining on the inside of its rim is painted in the lining's colour (then it is a texture; otherwise a hood in plain cloth is a flat material). **A lace edge** (Lace edge: on or off, its colour, its width from 12 to 30 mm, and the edges it follows) is the outer band of the cloth along an edge painted as lace, with its holes cut out: scallops with an eyelet in each, whole scallops all the way round. The part's texture then has alpha and its material cuts the holes out (`alphaTest` one half; the item's material is `MASK`), and the skin under the lace stays drawn (vrmx-core `coveredWith`), on the stage and worn. It starts pale, 20 mm wide, at the hem (else the cuffs). The edges offered are the garment's own but a sole, an open front and the neckline that runs into it, a hood's rim, and the waist of a dress, a robe or an apron (vrmx-core `laceEdgesOf`); a hat has no Lace group. At a hem with a petticoat the lace is on the petticoat, with a frill alone on the frill; trim and stripes on the same edge start where the lace ends; a belt or a bow painted over lace covers it. With the lining on, the lining has the same holes. A part with lace is a texture up to 2048 px wide (11 to 170 ms a garment). On loose cloth (a jacket's hem, a robe's cuffs, a boot's top, a hoodie) the texture is coarser and the holes read less cleanly. **An ornamental border** (Ornamental border: on or off, its motif, its colour, its width from 12 to 60 mm, and the edges it follows) is a motif repeated along an edge, in whole repeats all the way round: diamonds, a zigzag, waves or a key. Where a neckline comes to a point (a V's point in front, and the back of the neck where a deep V comes to a point there too) the repeats run from point to point with a motif's middle on each, the two arms meeting as a mitred border's do; over the shoulders, round a round neckline and along a hem it runs straight on (one repeat stretches where a neckline's front and back meet over the shoulder; the key, which is not alike about its middle, shows its two arms differently at a point; and on a jacket's or a hoodie's loose hem the repeats sit less evenly than on a skirt's). It starts 6 mm in from whatever the edge already has (lace, the trim band, stripes), as diamonds 30 mm tall along the hem (else the cuffs), in the trim's colour where that differs from the cloth, else brass. It is offered the edges lace is, and goes as trim does: a collar's, a cuff's or a frill's edge is that part's, where the border is as tall as the part has room for and left out under 8 mm; a petticoat takes none (the hem's border stays on the skirt). Nothing of it is cut out. Print and an image pattern wait for pictures |
| Export | **Each garment, or all, as a `.vrmxw`** with its recipe kept in it, named for the author and a licence (VRMX-W §11; the author is the one the hair designer's export remembers), each checked with vrmx-core's `checkItem` and its findings listed. Each item keeps a picture of its garment as its thumbnail: the stage draws the garment alone, from the front (hats and shoes from a little above), on a clear background (the shared stage's `pictureOf`, about 25 ms a garment) |
| Use on Avatar | **The outfit on the Avatar Editor's character** (File › Use on Avatar, or the Avatar Editor's Clothes panel): every garment made into an item as Export would and worn as one Undo step there. Each garment keeps the identity of its item, so wearing again after a change gives the same items a newer revision |
| The outfit file | **Save and Open** a `.vrmxoutfit.json` (`{ format: 'vrmx-outfit', version: 1, name, garments: [recipe …], items?, worn? }`), the designer's own working file. The outfit is also kept on this computer as it changes and comes back on the next visit, still marked unsaved if it was |
| Undo and Redo | **Every change is one step** (⌘Z, ⇧⌘Z, the Edit menu and the options row), named in the status bar; a slider's drag is one step |
| The handle | **`window.__itemDesigner`** for sessions (`src/handle.js`): everything a panel does goes through its commands |
| The host | **VRMX Studio on the Mac** hosts the designer (`docs/item/HOST.md`): Save and Save As keep the outfit in its Library (`Library/Clothing/<Name>/`: `outfit.json` and the outfit file, `src/outfit/project.js`), Export writes every item into one folder, the menus go to the Mac's menu bar (`item-top`), and every control is a command for an agent (`src/outfit/catalog.js`, the Mac's `item.commands` / `item.execute`) |

## Build and test

It is built only as part of the shell, from the repository's root:

```bash
npm install
npm run build        # dist/, served by any static server; ?module=item opens it in front
npm test -w modules/item
```

The tests run in Node:

- the outfit: add, remove, move, each one named undo step; a slider's drag joined into one step; values kept in range
  and refused where a style doesn't take them; restyle, recolour, rename; the outfit file saved, opened, and refused
  when it isn't one or a recipe has errors; kept between visits with its unsaved changes still marked;
- the look's details: a closure, a belt and a bow only on the garments that take them, each one undo step, their
  starting colours, the belt's width kept in range; trim and stripes only on the edges a garment has, every look
  clean against the recipe's schema;
- a lace edge: on the edges that take one and refused elsewhere (a hat, an open front and its neckline, a seam at the
  waist, a neckline under a hood), its width kept in range, off and back by undo, kept in the outfit file; an exported
  T-shirt with lace and a lining checks clean, both its materials cut out, each picture with its alpha the one the
  stage draws, the lining's holes the cloth's;
- braid, a boot's lacing and cuff buttons: braid among a front's closures, a boot taking lacing and refusing every
  other kind, a shoe none; buttons at the sleeves' ends only with sleeves, 1 to 3, in the closure's colour, off and
  back by undo, kept in the outfit file; an ornamental border on the edges lace takes and refused elsewhere, its
  motif from the four, its width kept in range; a braided jacket with buttons on its turned cuffs, a bordered skirt
  and laced boots export clean, every picture in each item the bake the stage draws, nothing cut out;
- the tailor table: every style shows exactly the values it takes, every field has a row, headwear's names; a
  collar's and cuffs' size shown only while one is on;
- collars and cuffs: put on and taken off as one undo step each, with a colour of their own where it shows, turned
  off and on again, refused on a garment that takes none; an exported dress with both checks clean, with a flat
  material for each and no texture;
- lapels: a jacket's and a robe's collar named Lapels and Shawl on an open front and Flat and Round on a shut one,
  starting as the cloth; an exported jacket with lapels and a robe with a shawl collar check clean, the collar a part of
  its own that comes down the front to the break;
- a frill and a petticoat: a petticoat put on with its pale colour as one undo step however far the slider is dragged,
  a frill starting as the cloth, each taken off at 0 with its colour kept, refused on a garment that takes none, their
  rows under Hem reading in centimetres; an exported dress with both checks clean, the two parts textures (their folds'
  shade) on flat cloth, the frill's picture in the item the bake the stage draws;
- a hood: put on and taken off as one undo step each, starting as the cloth, its size and its own colour, the collar
  rows gone while it is on and back after with their values kept, refused on a garment that takes none; an exported
  lined sweatshirt with one checks clean, the hood's the only texture (the lining inside its rim), and under a jacket;
- Export: every garment of an outfit checks clean with an apron clearing the dress, only the garments asked for, file
  names kept apart, refused without an author; a jacket built over the T-shirt under it, keeping its recipe, and built
  again the same from what it keeps;
- skin hiding: covered triangles left out, copied from a renumbered index as the stage's is;
- the host: an outfit as a project's files and back (the outfit file byte for byte), files outside it refused, a save
  marking only what it wrote; the catalog's rows (the selected garment's fields with their ranges, the menus) and its
  commands run as the panels would, refused when off or unknown.

The drawing is checked in a browser:

- the garments on both backends;
- posed (legs, spine, chest, head, a foot, both arms and a hand turned), the shell parts of all 21 presets keep their
  distance to the nearest skin within 6.5 mm. The largest gaps are trousers at the crotch, where the leg weights blend.
  The swept parts (skirts, the apron's panel) carry their own weights by design;
- switching modules: a hidden stage stops drawing and the keys stay with the module in front;
- the Export buttons offer each item and the outfit file. Whether a browser lets several downloads through in a row
  is not checked yet.
