// VRMXA Hair Editor 2.0 (web), built on the VRMXG engine as 1.0 was (vrmxg.json pins it by commit):
// - fromEngine: three, three/*, @pixiv/* and @vrmxg/* resolve in the engine's workspace (three r187, three-vrm 3.5.5 with
//   the engine's MToonNodeMaterial patch), from every importer, so there is one copy of each.
// - oneCopy: after a build, checks that, and writes engine.json into dist/.
// - specModel: Spec, the head the editor draws on, goes into dist/models/spec.vrm from $VRMXA_SPEC_VRM, else the
//   specification's copy (VRMX/vrmx-specification), else public/models.
// The editor's own aliases are 1.0's:
//   @            ../../src/studio  the studio's components, icons, styles and stage helpers (the shell's since 2026-12-06)
//   @editor      src             this app
//   @hair-locks  src/hair-locks  locks and strokes to rigged hair (Apache-2.0)
//   @vrmxa-core  ../../../vrmx-core/src  vrmx-core (VRMX/vrmx-core), read by path as the specification is: the item's
//                writer and reader (vrmxw.js, glb.js, zip.js) in the app, its full checker in the tests
/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
// @ts-ignore: plain JavaScript build scripts (1.0's)
import { fromEngine, oneCopy } from './scripts/vite-engine.mjs';
// @ts-ignore
import { enginePath } from './scripts/engine.mjs';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const engine = enginePath();

function specModel(): Plugin {
  const home = (p?: string) => (p && p.startsWith('~/') ? `${process.env.HOME || ''}${p.slice(1)}` : p);
  // Spec: $VRMXA_SPEC_VRM, else the specification's copy beside this repository (VRMX/vrmx-specification)
  const places = [home(process.env.VRMXA_SPEC_VRM), here('../../../vrmx-specification/assets/spec/spec.vrm')];
  // Try on's clips: beside Spec, else the engine's sample clips
  const clipPlaces = (name: string, from: string) => [
    fileURLToPath(new URL(`clips/${name}.vrma`, `file://${from.replace(/[^/]+$/, '')}`)),
    `${engine}/content/sample/animations/clips/${name}.vrma`,
  ];
  return {
    name: 'vrmxa-hair-editor:spec',
    apply: 'build',
    generateBundle() {
      if (fs.existsSync(here('./public/models/spec.vrm'))) return; // already in public/: Vite copies it
      const from = places.find((p) => p && fs.existsSync(p));
      if (!from) { this.warn('Spec (spec.vrm) not found: the editor will start on its clay head (set VRMXA_SPEC_VRM)'); return; }
      this.emitFile({ type: 'asset', fileName: 'models/spec.vrm', source: fs.readFileSync(from) });
      // and vrmxa-core's two starter clips (Apache-2.0) for Try on, from beside it, as 1.0's npm run spec copied them
      for (const name of ['idle', 'dance']) {
        const clip = clipPlaces(name, from).find((p) => fs.existsSync(p));
        if (clip) this.emitFile({ type: 'asset', fileName: `models/clips/${name}.vrma`, source: fs.readFileSync(clip) });
      }
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [fromEngine({ engine, without: ['@vrmxg/post'] }), vue(), specModel(), oneCopy({ engine })],
  resolve: {
    alias: {
      '@editor': here('./src'),
      '@hair-locks': here('./src/hair-locks/index.js'),
      '@vrmxa-core': here('../../../vrmx-core/src'),
      '@': here('../../src/studio'),
    },
    dedupe: ['vue', 'fflate'],
  },
  server: { fs: { allow: [here('../..'), here('../../../vrmx-core')] } },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 2500 },
  // 1.0's vitest suite (tests/), brought over for the code 2.0 kept (gap plan A5); the check-*.mjs scripts cover the rest
  // vrmx-core (beside the repository, for the merge test in rig.test.js) is loaded by Node as it is, not transformed
  test: { environment: 'happy-dom', include: ['tests/**/*.test.js'], server: { deps: { external: [/\/vrmx-core\//] } } },
});
