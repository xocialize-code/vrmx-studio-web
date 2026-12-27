# VRMX Studio Web

> **Alpha: a work in progress.** Everything here is still being built and changes often. Features may be missing,
> unfinished or broken, files saved today may not open in a later version, and the formats it writes (VRMX-A, VRMX-W)
> are drafts that are still changing. Use it to try things out and keep copies of anything you care about; don't rely
> on it for finished work yet.

The web version of VRMX Studio, the editor that makes the VRMX containers (VRMX-A characters, VRMX-W worn items,
VRMX-I world items, VRMX-S scenes). It follows the macOS app (`../vrmx-studio`), which is built first: a module is
worked out here in the browser, used as the reference while the Mac app's version is made, and later becomes part of
one web app for vrmxstudio.com.

Public since 2026-12-06, so that the Mac app can take it as a submodule without a token. The whole repository is under the
[Apache License 2.0](LICENSE), with the notices in [NOTICE](NOTICE) (since 2026-12-06, the operator's choice). The bundled hair presets
(`src/assets/library/hair/`) are the exception: hair items, each under the VRM Public License 1.0 its record names. The hair
designer keeps its own [NOTICE](modules/hair/NOTICE) too, and hairs made with HairDeck keep their "Built with DINOv3"
attribution.

## Modules

| Folder | What | Licence |
|---|---|---|
| `src/` | The shell: the module selector and switching (`Shell.vue`, `ModuleSwitch.vue`, `modules.ts`) | Apache-2.0 |
| `src/studio/` | The studio kit every module shares (the `@` alias): components (the menu bar and the walkthrough among them), icons, tokens, the frame's stylesheet, and the stage a character stands on with its helpers. Some files come from VRMXA Avatar Studio (Xocialize's own) | Apache-2.0 |
| `packages/stage-effects/` | `@xocialize/stage-effects`: the appear animation (the build-up reveal), from VRMXA Avatar Studio | Apache-2.0 |
| `modules/hair/` | The hair designer: VRMXA Hair Editor 2.0 (alpha), on the VRMXG engine. Hair editor based on Stylized HairMesh Creator / HairHarpy by catarackta | Apache-2.0, with its [NOTICE](modules/hair/NOTICE) |
| `modules/avatar/` | The Avatar Editor (VRMX-A): a character made from Spec, opened from and saved to a `.vrmxa`. Being built (phase 1); its [README](modules/avatar/README.md) says how far it is | Apache-2.0 |
| `modules/item/` | The Item Designer (VRMX-W): an outfit of garments on Spec from vrmx-core's outfit recipes, exported as `.vrmxw` items. The shell is built; its [README](modules/item/README.md) says how far it is | Apache-2.0 |
| `modules/scene/` | Scenes (VRMX-S): a whole place in one `.vrmxs` file, opened to look around in it, walk through it as Spec, furnish it, by hand or through an AI agent, use what stands in it and take pictures of it; its [README](modules/scene/README.md) says how it is built | Apache-2.0 |

## One app: the shell

Since 2026-12-06 (phase 1 step 2 of `vrmx-studio/Docs/plans/AVATAR-EDITOR-PHASE-1-PLAN.md`) the modules are one app,
built from this folder:

```bash
npm install          # here, once: the modules are one npm workspace (modules/*), one node_modules, one lock
npm run build        # fetches the VRMXG engine first if it isn't there, then writes dist/
python3 -m http.server 5180 --bind 127.0.0.1 --directory dist   # or any static server pointed at dist/
```

- **The shell** (`src/`) shows one module at a time, each drawing the whole window, with the **module selector** in
  the module's top row: **Hair**, **Avatar** and **Clothes** (⌥1, ⌥2 … switch). Clothes is what the character wears, in
  the Avatar Editor; the modules that make clothes, such as the Item Designer, are reached from there (`src/places.js`).
  A module is mounted when it is first opened and kept as it was while another is in front, and stops drawing and taking
  keys while hidden. `?module=hair`, `?module=avatar`, `?module=clothes` or `?module=item` opens one directly. The modules are listed in `src/modules.ts`,
  each on the day it is built (no placeholders). The design: `docs/avatar/DESIGN.md`. A host can build in more of its
  own, from outside this repository: [docs/MORE-MODULES.md](docs/MORE-MODULES.md).
- **One origin.** The modules share the browser's storage, so the Avatar Editor can reach the hair designer's project.
  The hair designer's storage names are unchanged, so a project kept by its old page on the same address (host and
  port) is still there.
- **Work by others** in the build is named, with its licences, in `THIRD-PARTY-LICENCES.txt` beside the page
  (`scripts/notices.mjs`, written by the engine's own `@vrmxg/bundle/notices`); the hair designer's About links to it. A
  package without a licence text stops the build. The page loads nothing from any other site.
- **Beside this repository** the build reads `VRMX/vrmx-specification` (Spec), `VRMX/vrmx-core` (read by path, never
  copied) and the engine (`modules/hair/vrmxg.json` pins it).
- `npm test` runs the tests of the shell's build, `packages/stage-effects`, the Avatar Editor, the Item Designer, Scenes and the hair module; `npm run check` runs the
  hair module's checks; `npm run typecheck` checks the shell and what it loads (the hair module's 13 known errors
  included). The hair module can still be built on its own from its folder; the Avatar Editor, the Item Designer and Scenes are built only here.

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
