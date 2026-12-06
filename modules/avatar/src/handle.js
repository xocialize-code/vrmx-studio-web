// window.__avatarEditor: the Avatar Editor's handle for sessions, as the hair designer's window.__hairEditor is, and the
// stand-in for the Mac app's MCP (phase 1 plan §6; docs/avatar/DESIGN.md §8: everything a panel does goes through the
// handle, never through the panel itself). Set again on each page load.
//
//   ready           a promise: the first character (a new one from Spec) is in place; the commands wait for it
//   info            what it is and what it can do, in words
//   state           the open character (reactive: name, fileName, revision, edits, worn, lastSave, notice, error …)
//   stage           the stage (setView, setExpression, blink, appear({ autoplay: false }) → a reveal handle to seek …)
//   store           the character store (bundle(), doc(), specBytes() …)
//   commands        newCharacter({ name }), open(bytes, fileName), save({ download }) → { bytes, problems, … },
//                   setView(view), setExpression(name), blink(), appear(o)
export function installHandle({ store, stage, commands, ready = Promise.resolve() }) {
  if (typeof window === 'undefined') return null;
  const handle = {
    ready,
    info: {
      module: 'avatar',
      what: 'VRMX Studio for the web: the Avatar Editor (VRMX-A). A character made from Spec, opened from or saved to a .vrmxa.',
      step: 'phase 1 step 3: the frame, the stage with the appear animation, New / Open / Save. Editing the look comes in step 4.',
      save: 'commands.save({ download: false }) returns the bytes and vrmx-core\'s findings without a download.',
    },
    get state() { return store.state; },
    get stage() { return stage(); },
    store,
    commands,
  };
  window.__avatarEditor = handle;
  return handle;
}
