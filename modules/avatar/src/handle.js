// window.__avatarEditor: the Avatar Editor's handle for sessions, as the hair designer's window.__hairEditor is, and the
// stand-in for the Mac app's MCP (phase 1 plan §6; docs/avatar/DESIGN.md §8: everything a panel does goes through the
// handle, never through the panel itself). Set again on each page load.
//
//   ready           a promise: the first character (a new one from Spec) is in place; the commands wait for it
//   info            what it is and what it can do, in words
//   state           the open character (reactive: name, fileName, revision, edits, worn, lastSave, notice, error …)
//   stage           the stage (setView, setExpression, blink, appear({ autoplay: false }) → a reveal handle to seek …)
//   store           the character store (bundle(), doc(), specBytes() …)
//   look            the panels' table (character/look.js: BODY_GROUPS, BODY_PRESETS, FACE_GROUPS, HEAD_PICKS, panelPaths …)
//   panel           the panel in front ('body', 'face', 'skin', 'eyes', 'hair', 'states', 'character')
//   commands        newCharacter({ name }), open(bytes, fileName), save({ download }) → { bytes, problems, … },
//                   exportVrm({ download, forSharing }) → { bytes, fileName, notes, leavesOut }, measure(), thumbnail(),
//                   vrmLoads(bytes) (plain three-vrm, no engine),
//                   setEdit(path, value, { label, coalesce }), setEdits([[path, value], …], label), undo(), redo(),
//                   bodyPreset(id), resetPanel(id), rename(name), showPanel(id), eyePreset(side, id), eyeSettings(side, changes),
//                   setView(view), setExpression(name), blink(), appear(o),
//                   showState(name, intensity) → what the stage shows of it, editState(name, changes, { band }),
//                   setStateDoc(name, doc | null), editFor(state | null), stateEyePreset(name, side, presetId | null,
//                   { band }), stateEyeSettings(name, side, changes, { band }), resetStateEyes(name, { band }),
//                   stateMouth(name, morphs, { band }), resetStateMouth(name, { band })
//   host            for a host (docs/avatar/HOST.md): state() → { module, name, fileName, unsaved, busy }, onState(fn),
//                   menus(), onMenus(fn), runMenu(id): File, Edit and View, for a host with a menu bar of its own,
//                   save() → { saved, name }, { cancelled } or { failed },
//                   setHost({ saveFile }), parts()
/**
 * @param {{ host?: any, store: any, stage: () => any, commands: Record<string, Function>, look?: any, panel?: () => string | null, ready?: Promise<void> }} o
 */
export function installHandle({ store, stage, commands, host = null, look = null, panel = () => null, ready = Promise.resolve() }) {
  if (typeof window === 'undefined') return null;
  const handle = {
    ready,
    info: {
      module: 'avatar',
      what: 'VRMX Studio for the web: the Avatar Editor (VRMX-A). A character made from Spec, opened from or saved to a .vrmxa.',
      step: 'phase 1 step 7: Save with the thumbnail and the body\'s measurements, Export VRM; the Hair, Body, Face, Skin and Eyes panels with undo and redo, on the step 3 frame; the States panel (expression states plan step 3).',
      hair: 'commands.hairPreset(id) wears a bundled preset; commands.hairFromDesigner() wears the hair designer\'s hairstyle with its accessories; commands.editHairInDesigner() opens the worn hair there; commands.wearHair(bytes, source) a .vrmxw; commands.recolourHair(\'#rrggbb\') makes it again in one colour (commands.hairColour() reads it); commands.startHairFit(mode) opens the fit gizmo, commands.setHairFit(adjust) sets the fit; commands.hairClearance() measures how much of the hair is inside the head, commands.pushHairOut() fixes it, commands.showWhere() marks it on the stage. Each change is one undo step. state.hair reads it back.',
      clothes: 'state.clothes lists the closet\'s other items ({ id, name, type, slot, worn }); commands.editItem(id) opens a worn one in the module that made it, with what else is worn of its making (its Done puts it back); commands.outfitFromDesigner() wears the Item Designer\'s outfit; commands.wearItems([bytes], { source, drop }) wears .vrmxw items (one undo step; drop: ids to take off); commands.takeOffItem(id) and putOnItem(id). state.outfits lists the closet\'s saved outfits ({ id, name, items, names, worn, changed }): commands.saveOutfit(name, { over }) saves the clothes worn as one (over: an outfit\'s id, to make it what is worn now), applyOutfit(id) puts one on (the hair and what goes with it stay), renameOutfit(id, name), deleteOutfit(id); each one undo step. The stage shows everything worn: Spec-fitted clothes fitted to the edited body (commands.refit() runs it now and answers its ms), shoes lifting the figure (state.lift).',
      wardrobe: 'The ready-made clothes beside the stage (wardrobe/catalog.js; panel "clothes"): await commands.wardrobe() lists the cards ({ id, name, place, chosen, cuts: [{ key, name }], worn: { item, cut } | null }), those that modules of the shell bring among them; await commands.wearCut(key) makes that cut for this figure and puts it on, one undo step, and returns { id (the item\'s), removed, left }. A key is "socks/knee", or "<module>:<cut>" for a module\'s. Beside them the person\'s own: await commands.ownClothes() lists the garments in their Library (a host\'s; none on the web) and those only in this character\'s closet ({ key, name, place, type, word, sub, item: the closet item or null, worn, picture }); await commands.wearOwn(key) puts one on; commands.removeSpare(id) takes a closet item out that is neither worn nor in an outfit. await commands.outfits() → { own, ready }, the saved ones, the Library\'s projects of several garments and the ready-made ones ({ key, name, sub, names, worn, changed }); await commands.wearOutfit(key) puts one on in place of all her clothes, one undo step; the hair stays. What can be changed about the chosen worn garment beside her: commands.garmentChoices() → { id, parts: [{ id, name, cloth, print, colors: [{ id, name, hex }] }], cloths, prints, length, size, sleeves } or null (the one put on last is chosen; commands.chooseGarment(id) chooses another); await commands.changeGarment(id, { part, cloth, print, color: { id, hex }, length, size, sleeves }) changes a worn garment, what is given only, one undo step, and returns { changed, ids }.',
      place: 'Placing an item on Spec, written into the item (vrmxa-studio\'s importer gizmo; clothes/place.js): commands.placeInfo(id) → { box, pair, left, right, lift, revision } (model space, metres; pair: shoes, gloves, socks); commands.placeItem(id, { move: [x, y, z] m (+x her left, +y up, +z forward), turn: [x, y, z] degrees, size }, { eachSide }) moves, turns or sizes it; commands.shapeItem(id, { grid: [3, 3, 3], points: [{ at: [a, b, c], move: [dx, dy, dz] m }] }, { eachSide }) bends it with a lattice (points from the box\'s min corner: a along x, b up, c forward). eachSide (on by default for a pair) changes each half about its own middle, the right mirrored. Each is the item\'s next revision, one undo step → { changed, revision, travel, lift, info }; shoes\' lift follows their soles. commands.startPlace(id, mode) shows the gizmo (translate, rotate, scale, or shape: the lattice\'s points; commands.pickPlacePoint([a, b, c]) picks one), endPlace() ends it; stage.placing reads it. commands.itemFile(id) → the item\'s .vrmxw bytes as it stands; commands.exportItem(id, { download }) → { bytes, fileName }.',
      eyes: 'commands.eyePreset(side, id) puts a preset (store.presets.list, or a design that a host handed over, design:<its id>) on the left, right or both eyes (null: Spec\'s own); commands.eyeSettings(side, { colour: [r, g, b], overlay, highlight }) changes one eye. state.eyes reads them back.',
      edits: 'commands.setEdit(path, value) changes one edit (paths as in look.panelPaths: body.height, face.shapes.noseSize, face.colors.skin, face.headShape, face.morphs.KEY); null puts it back to Spec\'s. Each is one undo step; one path changed again within a second joins the step.',
      states: 'The seven expression states (VRMX-A §6.4): default, happy, angry, sad, confused, love, scared. commands.showState(name, intensity) shows one on the stage (its face, eye state, mouth shapes and blush) and returns what it shows; setExpression(\'state:<name>\') does the same from the Expression menu. commands.editState(name, { face, eyes, mouth, blush, voice, slot }, { band: \'low\' | \'high\' }) changes a state (undefined takes a key out; null removes a part within a band), commands.setStateDoc(name, null) puts it back to its fallback; commands.editFor(name) picks the state the Face, Skin, Mouth and Eyes panels edit (null: the character), as the options row\'s Edit for does: the Face panel then edits the state\'s face (VRM expressions and face shapes with weights) and the Skin panel its blush strength, both through editState, and the Mouth panel its own mouth: commands.stateMouth(name, { MTH_Angry: 1, … }, { band }) writes the state\'s mouth document in its folder (appearance/states/<state>/mouth.json, mouth-low.json or mouth-high.json; VRMX-A §6.4, D44), default then the state\'s mouth, and resetStateMouth(name, { band }) takes it out; store.stateMouth(name, band) and store.stateMouthStart(name, band) read it; commands.stateEyePreset(name, side, presetId, { band }) and stateEyeSettings(name, side, { colour, overlay, highlight }, { band }) make a state\'s own eyes with the Eyes panel\'s tools, an eyes document in its folder (appearance/states/<state>/eyes.json, eyes-low.json or eyes-high.json for a band; VRMX-A §6.4, D43) that starts as a copy of the character\'s eyes; resetStateEyes(name, { band }) takes them out. store.stateEyes(name, band) reads them back. Each is one undo step, and Save writes only the states that differ from their fallback. state.states reads them back.',
      save: 'commands.save({ download: false }) returns the bytes and vrmx-core\'s findings without a download; it writes the thumbnail (the stage\'s when it shows everything worn, else vrmx-core\'s drawing) and the measurements when they are missing or stale. commands.exportVrm({ download: false }) returns a plain VRM of the character as it is now, unsaved edits included, and changes nothing; commands.vrmLoads(bytes) loads it in plain three-vrm. commands.measure() measures now; state.measurements and state.specMeasurements read them.',
    },
    get state() { return store.state; },
    get panel() { return panel(); },
    look,
    get stage() { return stage(); },
    store,
    commands,
    host,
  };
  window.__avatarEditor = handle;
  return handle;
}
