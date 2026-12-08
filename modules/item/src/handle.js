// window.__itemDesigner: the Item Designer's handle for sessions, as the hair designer's window.__hairEditor and the
// Avatar Editor's window.__avatarEditor are, and the stand-in for the Mac app's MCP until the host's item.commands /
// item.execute land (vrmx-studio Docs/plans/OUTFIT-PLAN.md step 3). Everything a panel does goes through these commands,
// never through the panel itself. Set again on each page load.
//
//   ready      a promise: Spec is on the stage and the outfit is shown; the commands wait for it
//   info       what it is and what it can do, in words
//   state      the outfit (reactive: name, garments [{ id, recipe }], selected, dirty, undoLabel, redoLabel)
//   stage      the stage (the Avatar Editor's: setView, model …);  preview  the garments on it (built(id), meshes(id), hidden)
//   tailor     the Tailor panel's table (rowsFor(recipe), groupsFor(recipe), stylesOf(family))
//   commands   newOutfit({ name, presets }), add(presetOrFamily) → id, remove(id), select(id), move(id, by),
//              setValue(id, field, value), setStyle(id, style), setColour(id, key, '#rrggbb'), setShading(id, shading),
//              rename(id, name), setName(name), undo(), redo(), open(fileOrText), save({ download }) → the outfit file,
//              exportItems({ ids, download, meta }) → [{ id, name, fileName, bytes, findings }], setView(view), showPanel(id)
/**
 * @param {{ outfit: any, stage: () => any, preview: () => any, tailor: any, commands: Record<string, Function>, panel?: () => string | null, ready?: Promise<void> }} o
 */
export function installHandle({ outfit, stage, preview, tailor, commands, panel = () => null, ready = Promise.resolve() }) {
  if (typeof window === 'undefined') return null;
  const handle = {
    ready,
    info: {
      module: 'item',
      what: 'VRMX Studio for the web: the Item Designer. An outfit of garments on Spec, each a recipe (vrmx-core outfit), exported as .vrmxw items that keep their recipe.',
      step: 'outfit plan step 3 slice 4: the shell. Garments from our presets on Spec, live; the Tailor panel from one table; the base colour and shading; undo and redo; the outfit file; Export .vrmxw with vrmx-core\'s checks. Trim, pattern and print wait for the texture bake; Library/Clothing and item.commands for the Mac app\'s host step.',
      garments: 'commands.add(\'robe\') adds a garment from a preset (the list: PRESET_IDS in vrmx-core outfit) or a family (top, outer, dress, apron, skirt, legs, socks, footwear, gloves, headwear) and selects it; commands.setValue(id, \'length\', 0.8) changes one value (the fields its style takes: tailor.rowsFor(recipe)); commands.setStyle(id, \'robe\') changes its style. Each change is one undo step; one value changed again within a second joins the step. state.garments reads them back.',
      look: 'commands.setColour(id, \'base\', \'#rrggbb\') and setShading(id, \'toon\' | \'soft\'). Only the base colour shows on the stage and in the item for now: trim, pattern, print and lining are kept in the recipe and wait for the texture bake.',
      files: 'commands.save({ download: false }) returns the outfit file\'s object ({ format: \'vrmx-outfit\', version, name, garments: [recipe] }); commands.open(objectOrText) opens one. commands.exportItems({ ids, download: false, meta: { authors: [\'…\'], licenseUrl } }) writes each garment (all, or those ids) as a .vrmxw with its recipe kept inside and returns vrmx-core checkItem\'s findings for each (an empty list is clean).',
    },
    get state() { return outfit.state; },
    get panel() { return panel(); },
    get stage() { return stage(); },
    get preview() { return preview(); },
    tailor,
    outfit,
    commands,
  };
  window.__itemDesigner = handle;
  return handle;
}
