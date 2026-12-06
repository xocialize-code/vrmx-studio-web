# Hand test: the Avatar Editor, phase 1

The checklist for step 8 of the phase 1 plan (`vrmx-studio/Docs/plans/AVATAR-EDITOR-PHASE-1-PLAN.md`). It covers what
a person does that the tests and the sessions' handle checks didn't reach, riskiest first: saving and opening, Export
VRM, the hair with the hair designer, then the panels and the stage. The rows marked 👀 are for your eye.

**Build:** vrmx-studio-web main `2aa96b6` (step 7), with the hand test's fixes in `4967df9` and after.

## How to read it

| Mark | Meaning |
|---|---|
| [x] | Done. It passed, in the session's run or yours. |
| 🔁 **Re-check** | Something the run found is fixed. Try it again. |
| 👀 **Your eye** | The session checked part of it. The note says what's left for you. |
| ❓ **Your call** | It works as built, but whether it should is a decision. |
| [ ] with no mark | Not tried yet. |

## How to run it

- **Build** at the repository root with `npm run build`, then serve `dist/`. The launch entry `vrmx-studio-web` serves
  it on 127.0.0.1:5180. Open `?module=avatar`; add `&renderer=webgl` for the WebGL rows.
- **Your hair project lives on 5180.** The browser keeps the hair designer's project per origin. Row 3.2 opens a hair
  in the hair designer, which asks before it clears the open project: on 5180, save the project first or answer
  Cancel. On a spare port (any other) there's nothing to lose.
- **The Avatar Editor keeps nothing between visits.** Save the character to keep it.
- **Fixtures** are the specification's, as the tests read them, in `VRMX/vrmx-specification/fixtures/`:
  - `characters/full.vrmxa` (worn hair and four other items, skin layers, every section);
  - `characters/minimal.vrmxa`;
  - `invalid/hash-mismatch.vrmxa` and `invalid/unknown-base.vrmxa` (both refused).
- For anything wrong, note the row, what you saw, and the status bar's "Undo:" name.
- **There is no scenario file.** AppProbe drives Mac apps, not web pages. The session ran its rows in the app's
  built-in browser with real clicks, drags and keys, reading the page's state through `window.__avatarEditor` after
  each.

**The session's run:** 2026-12-06, on a spare port (5189), on WebGPU and WebGL. Downloads were caught in the page
rather than saved to disk, and files were opened through the page's own file input rather than the system's picker,
so both of those stay yours (rows 1.1, 1.2, 2.1).

---

## What's left at a glance

**❓ Your call: answered 2026-12-06** (both 🔁 below)
1. **Edit in Hair Designer, then Use on Avatar, dropped the fit** for a preset's hair (row 3.2). Answered: carry it
   over. The new item now takes the preset's fit in the same undo step, and the clearance check warns if the
   designer's changes no longer fit. A hair of your own already kept its fit (it comes back as a newer revision of
   itself).
2. **Push It Out after a big move** (row 3.4) made the hair 11.5 % larger rather than moving it back up. Answered:
   prefer keeping its size. It now moves the hair or takes back some of the fit first (the move reaches up to 6 cm),
   and grows or loosens it only when that moves the hair less than half as far.

**👀 Your eye**
- **The thumbnail's framing** (row 1.4): on the long presets the top of the hair touches the picture's top edge.
- The native file picker and a real download landing in `~/Downloads` (rows 1.1, 1.2, 2.1).
- The exported VRM in a VRM viewer outside this app (row 2.2).
- The appear animation, the look of each panel's changes on the stage, and the two known items in the README's
  "Not yet" (the skin tone in the dark look on WebGPU; drawn hair in the build-up on WebGPU).

**🔁 Re-check (fixed in `4967df9` and after)**
- **The fit through Edit in Hair Designer** (row 3.2) and **Push It Out after a big move** (row 3.4), as answered
  above.
- A new character's first Save is **revision 1** (it was 2). The status bar reads "Saved · revision 1".
- **Reloading or closing the tab with unsaved work asks first** (it lost the work without a word).
- The Skin panel's caption no longer says the Eyes panel "comes next".

---

## 1. Saving and opening

- [ ] **1.1 Save a new character and open the file again.** 👀 *Your eye: the system's download and picker.*
  New Character, change the body (a tile and a slider), put a preset on each eye, wear a hair preset, pick a head
  shape. Save (⌘S). The status bar reads "Saved · revision 1" and the file lands in `~/Downloads`. New Character, then
  Open… (⌘O) the downloaded file. Everything comes back: the body, both eyes, the hair and its fit, the head shape, and
  the status bar reads "Saved", not "Changed".
  *Session run:* passed through the page's file input with the saved bytes: edits, eyes and hair the same, not marked
  changed, no findings. The revision read 2, now fixed (🔁).
- [x] **1.2 Save straight after New, while the figure is still building up.** It saves with no findings, and the
  picture is vrmx-core's drawing from the file (the stage isn't finished). *Session run:* passed (a 26 KB picture, the
  fallback).
- [x] **1.3 Unsaved work is asked about.** Change something, then New Character, then ⌘O. Each asks "… has changes
  that are not saved. … anyway?". Cancel keeps the work. *Session run:* both asked; Cancel kept the edit.
- [ ] **1.4 The thumbnail.** 👀 Save a character wearing a hair preset, then open the file's `thumbnail.png` (unzip the
  `.vrmxa`). It is the stage's picture: a bust from the front, neutral face, eyes open, transparent background, 512 ×
  512. *Session run:* the saved picture was the stage's, byte for byte, on WebGPU and WebGL. On the long presets the
  top of the hair touches the top edge: is the framing right?
- [x] **1.5 A file the checker refuses keeps the character open.** Open `invalid/hash-mismatch.vrmxa`: "… was not
  opened: avatar.vrm: does not match the SHA-256 the manifest declares …", and the open character stays as it was,
  changes and all. Same for `invalid/unknown-base.vrmxa` ("… is not a published Spec"). *Session run:* passed.
- [ ] **1.6 A character with things the stage doesn't show.** Open `characters/full.vrmxa`. The Character panel says it
  wears 4 items the stage doesn't show yet. Change the height and Save: no findings, and the picture is vrmx-core's
  drawing (the stage can't show the clothes or the skin layers). *Session run:* passed on both, through the handle;
  not yet with real clicks.
- [ ] **1.7 Reload with unsaved work.** 🔁 Change something, then reload: the browser asks before leaving. With nothing
  changed since the last Save, it doesn't.
- **Not exercised:** a character on another base, or with an edit document newer than this editor reads. The Body
  panel then says it isn't measured. Every valid file today is on Spec (the unknown-base fixture is refused), and the
  locked document is covered by the store tests only.

## 2. Export VRM

- [ ] **2.1 Export from the menu and the keys.** 👀 *Your eye: the download.* File › Export VRM… (⇧⌘E) downloads
  `<name>.vrm`, and the Character panel says "Exported <name>.vrm.". The character is unchanged: still "Changed since
  saved" if it was, the same Undo. *Session run:* passed from the menu and from a real ⇧⌘E; the download was caught in
  the page.
- [ ] **2.2 The VRM opens elsewhere.** 👀 Open the exported file in a VRM viewer you use. It shows the character with
  its body, eyes and hair; the hair sways. *Session run:* it loads in plain three-vrm with no engine (54 bones, 14
  expressions, the hair's spring joints, MToon), and so does the saved file's `avatar.vrm`.

## 3. Hair

- [x] **3.1 Wear a preset.** Hair panel, click a preset: worn at once, "Undo: Hair: <name>". *Session run:* passed.
- [ ] **3.2 Edit in Hair Designer and bring it back.** 🔁 Wear a preset and fit it (row 3.3). Edit in Hair Designer: the
  hair designer opens with the hair (on 5180 it first asks before clearing your project: see "How to run it"). File ›
  Use on Avatar, fill in Made by, Use on Avatar: back in the Avatar Editor, wearing the hair "from the hair designer",
  and the body's unsaved changes are still there, and the hair keeps the fit you set. *Session run:* passed, but the fit
  set before was gone (❓ 1). *Re-run after the fix:* a new item, wearing the preset's fit (size 1.03, up 3 mm, turn
  1.5°), in one undo step; ⌘Z gives back the preset with its fit.
- [x] **3.3 The fit gizmo.** Move: drag an arrow on the stage. The hair moves; one drag is one Undo step. Esc ends the
  fit. *Session run:* passed.
- [ ] **3.4 The clearance check.** 🔁 Drag the hair down into the head: under the fit buttons, "Some of the hair is
  inside the head: … points, up to … mm.". Show Where marks them in red. Push It Out clears it in one step ("Hair fit:
  Push it out") and says what it changed, keeping the hair's size. *Session run:* passed, 1444 points, up to 28.1 mm;
  Push It Out "made a little larger" (❓ 2). *Re-run after the fix:* 1539 points, up to 28.3 mm; Push It Out "with
  less of its fit": back where it was made, the same size.
- [x] **3.5 The hair follows the head.** Face › a head shape (Square): the hair follows, no warning. *Session run:*
  passed.
- [ ] **3.6 Recolour, Take Off, a hair from a file.** Hair colour: pick a colour; the stage tints at once, then the new
  item is worn. Take Off. Open a Hair Item… (a `.vrmxw` the hair designer exported). *Not run with real clicks in this
  pass* (each was checked through the handle in step 6).

## 4. The panels

- [x] **4.1 Body.** A starting figure tile, then a slider drag: one drag, one Undo step ("Height"). The measurements
  table follows a moment later (the Character column; changed figures in the accent colour). *Session run:* passed
  (stature 173.0 against Spec's 157.8).
- [x] **4.2 Undo and Redo keys.** ⌘Z undoes, ⇧⌘Z redoes. *Session run:* passed.
- [x] **4.3 Eyes, each its own.** Right eye › Preset 2, Left eye › Preset 3: each eye shows its own; "Undo: Left eye:
  Preset 3". Choosing a preset opens its settings, which moves the left eye's row down. *Session run:* passed.
- [x] **4.4 Face.** A head shape tile: "Undo: Head shape". *Session run:* passed.
- [ ] **4.5 Skin.** 👀 Skin colour: the skin takes the colour. *Session run:* the edit and its Undo step ("Skin colour")
  passed; the system's colour picker and the look on the skin are yours.
- [ ] **4.6 Each panel's Reset.** The dock's Reset puts only that panel back to Spec's, in one step. *Not run.*

## 5. The stage

- [x] **5.1 Views.** 1, 2 and 3 (Front, Side, Face). *Session run:* 2 showed the side.
- [x] **5.2 Expressions and Blink.** Expression › Happy shows it; Blink once blinks. *Session run:* passed on WebGL.
- [ ] **5.3 Appear.** 👀 Appear replays the build-up from the floor; the figure never shows whole first. *Session
  run:* it started; the look is yours.
- [x] **5.4 The dock's width.** Drag the dock's edge: it widens. *Session run:* passed.

## 6. Moving between modules

- [x] **6.1 An unsaved character survives the Hair Designer.** Change the body, go to the Hair Designer and back (the
  selector, or Edit in Hair Designer and Use on Avatar): the change and its Undo are still there. *Session run:*
  passed.
