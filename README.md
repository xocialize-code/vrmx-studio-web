# VRMX Studio Web

The web version of VRMX Studio, the editor that makes the VRMX containers (VRMX-A characters, VRMX-W worn items,
VRMX-I world items, VRMX-S scenes). It follows the macOS app (`../vrmx-studio`), which is built first: a module is
worked out here in the browser, used as the reference while the Mac app's version is made, and later becomes part of
one web app for vrmxstudio.com.

Private for now. Making it public, and the licence of the whole, are the operator's decisions; each module carries its
own licence and notices.

## Modules

| Folder | What | Licence |
|---|---|---|
| `modules/hair/` | The hair designer: VRMXA Hair Editor 2.0 (alpha), on the VRMXG engine. Hair editor based on Stylized HairMesh Creator / HairHarpy by catarackta | Apache-2.0, with its [NOTICE](modules/hair/NOTICE) |

Each module is its own Vite project for now (`npm ci`, `npm run build`, serve its `dist/`). A shared shell that puts
the modules in one app comes later, when there is a second module.

## Where the hair module came from

- **1.0** is [xocialize-code/vrmxa-hair-editor](https://github.com/xocialize-code/vrmxa-hair-editor) (1.0.0,
  2026-11-28), with its history, tests and `HAND-TEST.md`.
- **2.0-alpha.1** was made from it in a new studio frame (2026-12-01/02) and kept as a copy in
  `vrmx-studio/Docs/code_reference/vrmx-hair-studio`. It was imported here unchanged on 2026-12-04, except that Spec
  is now read from `../vrmx-specification`. 1.0's history stays in the 1.0 repository.
- Requirements: `vrmx-studio/Docs/HAIR-EDITOR-2.0-PRD.md`.

## Rules

- Other tools are looked at only the way a user would (menus, panels, help); their code, files, presets and output
  never come here. Screenshots of them stay out of this repository.
- Nothing is published (a tag, a release, a public repository) without the operator's word.
