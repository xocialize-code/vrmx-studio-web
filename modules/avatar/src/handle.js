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
//   panel           the panel in front ('body', 'face', 'skin', 'eyes', 'character')
//   commands        newCharacter({ name }), open(bytes, fileName), save({ download }) → { bytes, problems, … },
//                   exportVrm({ download, forSharing }) → { bytes, fileName, notes, leavesOut }, measure(), thumbnail(),
//                   vrmLoads(bytes) (plain three-vrm, no engine),
//                   setEdit(path, value, { label, coalesce }), setEdits([[path, value], …], label), undo(), redo(),
//                   bodyPreset(id), resetPanel(id), showPanel(id), eyePreset(side, id), eyeSettings(side, changes),
//                   setView(view), setExpression(name), blink(), appear(o)
/**
 * @param {{ store: any, stage: () => any, commands: Record<string, Function>, look?: any, panel?: () => string | null, ready?: Promise<void> }} o
 */
export function installHandle({ store, stage, commands, look = null, panel = () => null, ready = Promise.resolve() }) {
  if (typeof window === 'undefined') return null;
  const handle = {
    ready,
    info: {
      module: 'avatar',
      what: 'VRMX Studio for the web: the Avatar Editor (VRMX-A). A character made from Spec, opened from or saved to a .vrmxa.',
      step: 'phase 1 step 7: Save with the thumbnail and the body\'s measurements, Export VRM; the Hair, Body, Face, Skin and Eyes panels with undo and redo, on the step 3 frame.',
      hair: 'commands.hairPreset(id) wears a bundled preset; commands.hairFromDesigner() wears the hair designer\'s hairstyle with its accessories; commands.editHairInDesigner() opens the worn hair there; commands.wearHair(bytes, source) a .vrmxw; commands.recolourHair(\'#rrggbb\') makes it again in one colour (commands.hairColour() reads it); commands.startHairFit(mode) opens the fit gizmo, commands.setHairFit(adjust) sets the fit; commands.hairClearance() measures how much of the hair is inside the head, commands.pushHairOut() fixes it, commands.showWhere() marks it on the stage. Each change is one undo step. state.hair reads it back.',
      eyes: 'commands.eyePreset(side, id) puts a bundled preset (store.presets.list) on the left, right or both eyes (null: Spec\'s own); commands.eyeSettings(side, { colour: [r, g, b], overlay, highlight }) changes one eye. state.eyes reads them back.',
      edits: 'commands.setEdit(path, value) changes one edit (paths as in look.panelPaths: body.height, face.shapes.noseSize, face.colors.skin, face.headShape, face.morphs.KEY); null puts it back to Spec\'s. Each is one undo step; one path changed again within a second joins the step.',
      save: 'commands.save({ download: false }) returns the bytes and vrmx-core\'s findings without a download; it writes the thumbnail (the stage\'s when it shows everything worn, else vrmx-core\'s drawing) and the measurements when they are missing or stale. commands.exportVrm({ download: false }) returns a plain VRM of the character as it is now, unsaved edits included, and changes nothing; commands.vrmLoads(bytes) loads it in plain three-vrm. commands.measure() measures now; state.measurements and state.specMeasurements read them.',
    },
    get state() { return store.state; },
    get panel() { return panel(); },
    look,
    get stage() { return stage(); },
    store,
    commands,
  };
  window.__avatarEditor = handle;
  return handle;
}
