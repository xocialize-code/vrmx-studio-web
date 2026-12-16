// window.__itemDesigner: the Item Designer's handle for sessions, as the hair designer's window.__hairEditor and the
// Avatar Editor's window.__avatarEditor are, and the stand-in for the Mac app's MCP until the host's item.commands /
// item.execute land (vrmx-studio Docs/plans/OUTFIT-PLAN.md step 3). Everything a panel does goes through these commands,
// never through the panel itself. Set again on each page load.
//
//   ready      a promise: Spec is on the stage and the outfit is shown; the commands wait for it
//   info       what it is and what it can do, in words
//   state      the outfit (reactive: name, garments [{ id, recipe }], selected, dirty, undoLabel, redoLabel)
//   stage      the stage (the Avatar Editor's: setView, model …);  preview  the garments on it (built(id), meshes(id),
//              baked(id), hidden)
//   bakePng(id, part)  the PNG a garment's part is baked to, as the item writes it (vrmx-core partLooks, bakePart,
//              encodePng), or null for a part whose look is flat: to check the page's engine paints the same bytes as Node
//   outfit     the outfit itself (src/outfit/doc.js): findings(id), pictures() → { id: PNG bytes } (the pictures the
//              looks repeat as their pattern, as kept), pictureUrl(id)
//   tailor     the Tailor panel's table (rowsFor(recipe), groupsFor(recipe), stylesOf(family))
//   commands   newOutfit({ name, presets }), add(presetOrFamily) → id, remove(id), select(id), move(id, by),
//              setValue(id, field, value), setStyle(id, style), setColour(id, key, '#rrggbb'), setShading(id, shading),
//              setTrimWidth(id, metres), setPattern(id, { type, scale }), setLining(id, on),
//              setPicture(id, picture, { scale }) → the picture's id: a picture as the cloth's pattern (a picture file
//              as a Blob, bytes or base64, or pixels { width, height, data }; it is kept at 256 pixels a side at most),
//              setTrimAt(id, [edges] | null), setStripes(id, { count, colour, at }), setClosure(id, { type, colour }),
//              setLace(id, { on, colour, width, at }), setBorder(id, { on, colour, width, motif, at }),
//              setCuffButtons(id, { on, colour, count }),
//              setBelt(id, { on, colour, width, buckle }), setBow(id, '#rrggbb' | null),
//              setBandColour(id, 'collar' | 'cuff' | 'hood' | 'frill' | 'petticoat', '#rrggbb' | true | null),
//              rename(id, name), setName(name), undo(), redo(), open(fileOrText), save({ download }) → the outfit file,
//              exportItems({ ids, download, meta }) → [{ id, name, fileName, bytes, findings }], setView(view), showPanel(id),
//              itemsForAvatar() → { ok, items, ids, drop } or { needsAuthor }, useOnAvatar() → { ok, ids, removed, left } (File › Use on Avatar),
//              pictures({ ids, size }) → { garmentId: PNG }: each garment's picture, as an item keeps it
//   and for a host (VRMX Studio on the Mac; docs/item/HOST.md): state(), onState(fn), menus(), onMenus(fn), catalog(),
//              onCatalog(fn), actions, do(name, …args), setHost(parts), host()
import { needsBake, partLooks, bakePart, encodePng } from '@vrmxa-core/outfit/index.js';

/**
 * @param {{ outfit: any, stage: () => any, preview: () => any, tailor: any, commands: Record<string, Function>, panel?: () => string | null, ready?: Promise<void>, host?: Record<string, any> }} o
 */
export function installHandle({ outfit, stage, preview, tailor, commands, panel = () => null, ready = Promise.resolve(), host = {} }) {
  if (typeof window === 'undefined') return null;
  const handle = {
    ready,
    info: {
      module: 'item',
      what: 'VRMX Studio for the web: the Item Designer. An outfit of garments on Spec, each a recipe (vrmx-core outfit), exported as .vrmxw items that keep their recipe.',
      step: 'outfit plan step 3 slices 4 and 5, and the host step: the shell, layers, and a host seam (Library projects, menus and the command catalog as data). Garments from our presets on Spec, live; the Tailor panel from one table; the base colour and shading; undo and redo; the outfit file; Export .vrmxw with vrmx-core\'s checks. And the texture bake: trim, pattern (stripes, plaid, dots, knit, denim, camo) baked into a texture per part, on the stage and in the item.',
      catalog: 'catalog() lists every control as a command (id, label, menu, kind, params, schema, value, display, enabled, disabledReason); do(\'runCommand\', id, { value }) runs one and answers { ran, why }. Garment rows are those of the selected garment: run garment.select first.',
      garments: 'commands.add(\'robe\') adds a garment from a preset (the list: PRESET_IDS in vrmx-core outfit) or a family (top, outer, dress, apron, skirt, legs, socks, footwear, gloves, headwear: a hat or a pair of ears, neckwear: a choker, a tie or a bow, wrap: a band round an arm, a leg or the waist, tail: a cat\'s, a fox\'s or a puff, pinned to the hips and built to come out over what is worn there; eyewear: glasses, round or square, pinned to the head, made to Spec\'s face, with solid lenses in the trim colour when values.lens is \'solid\') and selects it; commands.setValue(id, \'length\', 0.8) changes one value (the fields its style takes: tailor.rowsFor(recipe)); commands.setStyle(id, \'robe\') changes its style. Each change is one undo step; one value changed again within a second joins the step. state.garments reads them back.',
      picture: 'A picture as the cloth\'s pattern: commands.setPicture(id, picture, { scale }) → its id (picture: a PNG or JPEG file as a Blob, bytes or base64, or pixels { width, height, data }). It is kept in the outfit at 256 pixels a side at most, named by its bytes, and repeats across the cloth the right way up from every side: 10 cm across at scale 1, 5 cm at 2 (scale 0.25 to 4), its height by its shape; its clear places show the base colour. The outfit file carries it (pictures: { id: base64 }) and so does each item, beside its recipe. setPattern(id, { type: \'image\' }) takes up the picture the garment had before; outfit.findings(id) names a picture the outfit doesn\'t hold.',
      look: 'commands.setColour(id, key, \'#rrggbb\') for base, pattern, trim and lining; setTrimWidth(id, metres) (0 to 0.06); setPattern(id, { type, scale }) (type one of none, stripes, plaid, dots, knit, denim, camo; scale 0.25 to 4); setLining(id, true | false); setShading(id, \'toon\' | \'soft\'). A pattern, or trim of another colour than the base, is baked into a texture per part, the same on the stage and in the item; a flat look stays one colour. Print and an image pattern wait for pictures.',
      details: 'Painted details, baked with the look: commands.setClosure(id, { type, colour }) (type buttons, double, zip, lacing or braid, or null for none; tops, outer layers and dresses; along the edge of an open front. Braid is bars of cord across the chest with a button at each end; on an open front, a bar from each edge to its button. A boot takes lacing alone, up the front of each shaft: the catalog\'s garment.closure row lists a garment\'s kinds); setCuffButtons(id, { on, colour, count }) (count 1 to 3, 0 for none: buttons at each sleeve\'s end in a row up the arm, on the cuff where the garment has cuffs; garments with sleeves); setBelt(id, { on, colour, width, buckle }) (width in metres, 0.01 to 0.08; buckle a colour, true or false; tops, outer layers, dresses, skirts and legs); setBow(id, \'#rrggbb\' | null) (tops and dresses); setStripes(id, { count, colour, at }) (count 0 to 3, at the edges they follow); setTrimAt(id, [edges] | null) (the edges that take the trim band; null for every edge). A garment\'s edges are some of neck, cuff, front, waist, side, hem and sole (the catalog\'s garment.trimAt row lists them).',
      border: 'An ornamental border, painted: commands.setBorder(id, { on, colour, width, motif, at }) (motif diamonds, zigzag, waves or key; width in metres, 0.012 to 0.06, the motif\'s height; at the edges it follows). The motif repeats along the edge in whole repeats, in from any lace, trim and stripes on that edge. It follows the edges lace can (the catalog\'s garment.borderAt row lists a garment\'s); a collar\'s, a cuff\'s or a frill\'s edge is that part\'s, where the border is as wide as the part has room for and left out under 8 mm. Nothing of it is cut out.',
      lace: 'A lace edge, painted with its holes cut out (the part\'s texture has alpha and its material is cut out at one half): commands.setLace(id, { on, colour, width, at }) (width in metres, 0.012 to 0.03; at the edges it follows). It takes the outer band of the cloth along an edge: trim and stripes on that edge start where it ends, and the skin under it shows through. A garment\'s edges take it, except a sole, an open front, and the waist of a dress, a robe or an apron; a hat takes none (the catalog\'s garment.laceAt row lists a garment\'s). At a hem with a petticoat the lace is on the petticoat; with a frill and no petticoat, on the frill. A lined part\'s lining has the same holes.',
      bands: 'A collar and cuffs are values like any other: commands.setValue(id, \'collar\', \'flat\') (none, stand, flat, round; tops and dresses with sleeves, jackets and robes) and setValue(id, \'cuff\', \'band\') (none, band, turned; wherever there is a sleeve), each with a size (collarSize, cuffSize, 0 to 1). On a jacket or a robe with an open front (open over 0.02) a flat collar is a collar with lapels down the front and a round one a shawl collar: the Tailor panel names them Lapels and Shawl. Each is a part of its own (preview.built(id).parts, after the garment\'s). Put on, it takes a pale colour of its own where that shows on the cloth (a jacket\'s or a robe\'s collar starts as the cloth, its lapels being the coat\'s own cloth turned back); commands.setBandColour(id, \'collar\' | \'cuff\', \'#rrggbb\' | true | null) sets it, or gives it back the cloth\'s colour (null). A band takes the trim and the stripes of its own edge (neck for a collar, cuff for cuffs).',
      hood: 'A hood is a value too: commands.setValue(id, \'hood\', \'down\') (none, down; tops with shoulders: the regular and the loose style) with a size (hoodSize, 0 to 1: the pouch 16 to 27 cm down the back, the rim 5 to 8 cm above the neckline behind the neck). It is a part of its own (preview.built(id).parts, after the cuffs): one sheet sewn under the neck edge, over a rim behind the neck and into a pouch on the back. While it is on the garment builds no collar and shows no collar rows (the values stay in the recipe), and the neck edge\'s trim and stripes follow the hood\'s rim. It is the garment\'s cloth until commands.setBandColour(id, \'hood\', \'#rrggbb\' | true) gives it a colour of its own; with the lining on (setLining) the inside of its rim is painted in the lining\'s colour. A jacket or a robe worn over it is built as if it were not there, so the hood stays outside, its edge within the outer cloth.',
      pleats: 'A skirt\'s or a dress\'s pleats are values: commands.setValue(id, \'pleats\', 20) (0 to 24, even), commands.setValue(id, \'pleatShape\', \'knife\' | \'soft\') (knife pleats stand out across each pleat and fold back, deeper to the hem, with each fold painted so it shows in toon light), and a skirt\'s commands.setValue(id, \'waistband\', 0.5) (a band round its top, 2 to 5 cm to the nearest ring, a line painted at its foot; 0 for none)',
      hem: 'A frill and a petticoat are values too, numbers from 0 to 1 with 0 for none: commands.setValue(id, \'frill\', 0.5) (a gathered strip along the hem, 2 to 8 cm deep; dresses, skirts and aprons) and setValue(id, \'petticoat\', 0.5) (an under-skirt showing 1.5 to 6 cm below the hem, or below the frill; dresses and skirts). Each is a part of its own (preview.built(id).parts, after the collar and cuffs), with the shade of its folds painted, so it always has a texture. A petticoat put on takes a pale colour of its own where that shows; a frill is the garment\'s cloth until setBandColour(id, \'frill\', \'#rrggbb\' | true) gives it one. A frill takes the hem\'s trim and stripes along its lower edge; a petticoat takes none. A skirt takes a slit as well: commands.setValue(id, \'slit\', \'back\') (none, back, left, right, sides: both sides) with a height (slitSize, 0 to 1: from the hem up to 6 cm under the hips\' joint; 0.5 when it is not set). It is an opening in the skirt\'s own part, about 3 cm wide at the hem and closed at its top, and each edge moves with the cloth on its own side. A skirt with pleats, Swing above none, a frill or a petticoat is built with no slit, and its Tailor panel shows no Slit row.',
      legTuck: 'Trousers and leggings are worn with the shoes or boots they come down to by how loose each is, or over them: commands.setValue(id, \'legTuck\', \'out\') builds them over the footwear; \'auto\' leaves it to how loose each is (the footwear is built over them where they fit inside it); \'in\' is refused (AB-D-0328). Footwear is always built over socks, and socks always go under trousers, whatever their order; socks go under leggings too, but over tights (legwear of thickness 0.1 or less) when named after them.',
      overTop: 'A top can be made to go over another top, a cardigan or a hooded top over a shirt: commands.setValue(id, \'overTop\', \'yes\') writes its item in layer 1 (VRMX-A D49); it is worn with a top of layer 0, whatever their order, and built over it. Two tops of one layer still take each other\'s place. \'no\' is kept as no value at all.',
      cardigan: 'A cardigan is a style of top with an open front: commands.add(\'cardigan\') (made to go over another top, worn out), or commands.setStyle(id, \'cardigan\') on a top. commands.setValue(id, \'open\', 0.2) says how wide the front is open; at 0.02 or less it is shut, buttoned up. Its buttons (commands.setClosure) run down the front\'s edge, trim and stripes can follow that edge (front), and it takes no collar, no hood and, while it is open, no bow.',
      tuck: 'A top is worn tucked in or out: commands.setValue(id, \'tuck\', \'out\') builds it over the outfit\'s skirt or trousers (and under a tie, a belt, an apron and a jacket); \'in\' lets a skirt be built over it, as before, and is kept as no value at all, so the item is the one a top never touched makes. outfit.liesOf(id) says what is built: { lies: \'in\' | \'out\', by: \'tuck\' | \'order\' | null, over, name }. With trousers the outfit\'s order decides while the top is tucked in: a top listed after them lies over them, and setValue(id, \'tuck\', \'in\') then throws with the reason; commands.move(id, -1) puts it above them first.',
      avatar: 'commands.useOnAvatar() (File › Use on Avatar) makes every garment into an item, as Export would, and the Avatar Editor\'s character wears them as one undo step; it comes to the front. It answers { ok, ids, removed, left }: left lists the items the wearing rules left off, each { id, name, by: { id, name } } (a character wears one item in a slot, a dress takes the place of a top and of a skirt or trousers, and trousers and leggings take each other\'s place; the garment later in the list takes the earlier off), and the Avatar Editor\'s Clothes panel says so. A garment that would be left off has a warning before that (outfit.findings(id), code outfit.wear.left-off). Each garment keeps the identity of the item it was made into (state.items, in the outfit file), so wearing again after a change gives the same items a newer revision, and an item whose garment was taken out since is taken off (state.worn). commands.itemsForAvatar() gives the items without wearing them ({ ok, items, ids, drop }, or { needsAuthor } without export.author). Each item carries the stage\'s picture of its garment as its thumbnail (commands.pictures({ ids, size }) gives them: the garment alone, from the front, hats and shoes from a little above).',
      files: 'commands.save({ download: false }) returns the outfit file\'s object ({ format: \'vrmx-outfit\', version, name, garments: [recipe], items?, worn? }); commands.open(objectOrText) opens one. commands.exportItems({ ids, download: false, meta: { authors: [\'…\'], licenseUrl } }) writes each garment (all, or those ids) as a .vrmxw with its recipe kept inside and returns vrmx-core checkItem\'s findings for each (an empty list is clean).',
    },
    get state() { return outfit.state; },
    get panel() { return panel(); },
    get stage() { return stage(); },
    get preview() { return preview(); },
    bakePng(id, part = 0) {
      const g = outfit.state.garments.find((x) => x.id === id);
      const built = preview()?.built(id);
      if (!g || !built?.parts[part]) return null;
      // the part's own look: a collar or cuffs may be painted where the cloth is flat, or flat where it is painted
      let look = partLooks(JSON.parse(JSON.stringify(g.recipe.look)), built.parts)[part];
      // (a picture the outfit doesn't hold: the cloth without it, as the stage shows it)
      const tiles = outfit.tiles(), pic = look?.pattern?.type === 'image' ? look.pattern.image : null;
      if (pic && !tiles[pic]) look = { ...look, pattern: { ...look.pattern, type: 'none' } };
      if (!needsBake(look)) return null;
      const b = bakePart(built.parts[part], look, { pictures: tiles });
      // (with its alpha where a lace edge is cut out, as the item's picture)
      return encodePng(b.width, b.height, b.rgb, b.alpha);
    },
    tailor,
    outfit,
    commands,
    ...host,
  };
  window.__itemDesigner = handle;
  return handle;
}
